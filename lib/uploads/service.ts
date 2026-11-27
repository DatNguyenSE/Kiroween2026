import "server-only";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { and, eq, isNull, lt, or } from "drizzle-orm";
import { getDb } from "@/db/client";
import { mediaAssets, type MediaAssetRow } from "@/db/schema";
import { now } from "../clock";
import { ALLOWED_FORMATS, ALLOWED_UPLOAD_MIME, LIMITS, RATE_LIMITS } from "../config";
import { AppError } from "../errors";
import { MediaToolMissingError } from "../media/ffmpeg";
import { processClip } from "../media/process";
import { MediaRejection } from "../media/probe";
import { enforce, HOUR } from "../ratelimit";
import { getStorage } from "../storage/adapter";
import { newSecret, sha256 } from "../cards/token";
import type { Slot } from "../cards/types";

/** Longer than the 300 s function limit, so a live run is never reclaimed. */
const STALE_PROCESSING_MS = 6 * 60 * 1000;

export interface UploadStatus {
  assetId: string;
  slot: Slot;
  status: "uploading" | "processing" | "safe" | "rejected";
  message: string | null;
  durationMs: number | null;
  hasAudio: boolean;
  audioSilent: boolean;
  integratedLufs: number | null;
  measurements: {
    before: { integratedLufs: number | null; truePeakDbtp: number | null; shortTermMaxLufs: number | null };
    after: { integratedLufs: number | null; truePeakDbtp: number | null; shortTermMaxLufs: number | null };
    appliedGainDb: number | null;
  } | null;
  previewSrc: string | null;
}

export function toStatus(a: MediaAssetRow, secret: string): UploadStatus {
  const status = a.status as UploadStatus["status"];
  return {
    assetId: a.id,
    slot: a.slot as Slot,
    status,
    message:
      status === "rejected"
        ? a.rejectionReason
        : status === "safe" && a.audioSilent
          ? "We could not verify this clip's sound levels, so it will play silently."
          : null,
    durationMs: a.durationMs,
    hasAudio: a.hasAudio,
    audioSilent: a.audioSilent,
    integratedLufs: a.integratedLufs,
    measurements:
      status === "safe"
        ? {
            before: { integratedLufs: a.inputIntegratedLufs, truePeakDbtp: a.inputTruePeakDbtp, shortTermMaxLufs: a.inputShortTermMaxLufs },
            after: { integratedLufs: a.integratedLufs, truePeakDbtp: a.truePeakDbtp, shortTermMaxLufs: a.shortTermMaxLufs },
            appliedGainDb: a.appliedGainDb,
          }
        : null,
    previewSrc: status === "safe" ? `/api/uploads/${a.id}/media?secret=${encodeURIComponent(secret)}` : null,
  };
}

export async function signUpload(body: unknown, client: string) {
  const b = (body ?? {}) as Record<string, unknown>;
  const slot = b.slot === "greeting" || b.slot === "scare" ? (b.slot as Slot) : null;
  if (!slot) throw new AppError(400, "invalid_slot", "Choose whether this upload is the greeting or the jumpscare clip.");
  const mime = typeof b.mime === "string" ? b.mime.toLowerCase().split(";")[0].trim() : "";
  const bytes = typeof b.bytes === "number" ? Math.floor(b.bytes) : NaN;
  if (!(ALLOWED_UPLOAD_MIME as readonly string[]).includes(mime)) {
    throw new AppError(400, "unsupported_type", `This file type is not supported. Use ${ALLOWED_FORMATS.map((f) => f.label).join(" or ")}.`);
  }
  if (!Number.isFinite(bytes) || bytes <= 0) throw new AppError(400, "empty_file", "This file is empty. Choose a different video.");
  if (bytes > LIMITS.maxUploadBytes) {
    throw new AppError(400, "too_large", `This file is ${(bytes / 1048576).toFixed(1)} MB. The limit is ${LIMITS.maxUploadBytes / 1048576} MB per clip.`);
  }
  await enforce("upload", client, RATE_LIMITS.uploadSignPerClientPerHour, HOUR, "uploads");
  const secret = newSecret();
  const db = await getDb();
  const created = now();
  const [row] = await db
    .insert(mediaAssets)
    .values({
      slot,
      uploadSecretHash: sha256(secret),
      declaredMime: mime,
      declaredBytes: bytes,
      originalPathname: "pending",
      status: "uploading",
      createdAt: created,
      abandonedCutoffAt: new Date(created.getTime() + LIMITS.abandonedUploadMs),
    })
    .returning();
  const originalPathname = `uploads/${row.id}/original`;
  await db.update(mediaAssets).set({ originalPathname }).where(eq(mediaAssets.id, row.id));
  const storage = await getStorage();
  const upload = await storage.createUploadTarget({ pathname: originalPathname, contentType: mime, assetId: row.id, secret });
  return { assetId: row.id, secret, upload, maxBytes: LIMITS.maxUploadBytes };
}

export async function getAssetForSecret(assetId: string, secret: string): Promise<MediaAssetRow> {
  if (!/^[0-9a-f-]{36}$/.test(assetId) || !secret) throw new AppError(404, "not_found", "We could not find this upload. Upload the file again.");
  const db = await getDb();
  const [a] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, assetId)).limit(1);
  if (!a || a.uploadSecretHash !== sha256(secret)) throw new AppError(404, "not_found", "We could not find this upload. Upload the file again.");
  return a;
}

/**
 * Validate and process an upload (Requirement 12, 13, 14). The asset becomes
 * `safe` in one update together with all measurements; any unexpected failure
 * puts it back to `uploading` so the client can retry (14.6, 14.7).
 */
export async function completeUpload(body: unknown): Promise<UploadStatus> {
  const b = (body ?? {}) as Record<string, unknown>;
  const secret = typeof b.secret === "string" ? b.secret : "";
  const asset = await getAssetForSecret(typeof b.assetId === "string" ? b.assetId : "", secret);
  if (asset.status === "safe" || asset.status === "rejected") return toStatus(asset, secret);
  const db = await getDb();
  // Claim the row. A row stuck in `processing` (function timed out or crashed) is reclaimable after 6 minutes.
  const t = now();
  const staleBefore = new Date(t.getTime() - STALE_PROCESSING_MS);
  const claimed = await db
    .update(mediaAssets)
    .set({ status: "processing", processingAttempts: asset.processingAttempts + 1, processingStartedAt: t })
    .where(
      and(
        eq(mediaAssets.id, asset.id),
        or(eq(mediaAssets.status, "uploading"), and(eq(mediaAssets.status, "processing"), or(isNull(mediaAssets.processingStartedAt), lt(mediaAssets.processingStartedAt, staleBefore)))),
      ),
    )
    .returning();
  if (claimed.length === 0) return toStatus(asset, secret); // already processing in another request

  const storage = await getStorage();
  const work = await fs.mkdtemp(path.join(os.tmpdir(), "wd-"));
  const inPath = path.join(work, "in");
  try {
    const size = await storage.stat(asset.originalPathname);
    if (size === null || size === 0) {
      await db.update(mediaAssets).set({ status: "uploading" }).where(eq(mediaAssets.id, asset.id));
      throw new AppError(409, "upload_missing", "The upload did not finish. Try uploading the file again.");
    }
    // The signed URL does not bound size, so check the stored object before reading it.
    if (size > LIMITS.maxUploadBytes) {
      throw new MediaRejection("too_large", `This file is ${(size / 1048576).toFixed(1)} MB. The limit is ${LIMITS.maxUploadBytes / 1048576} MB per clip. Trim or compress it and try again.`);
    }
    await storage.download(asset.originalPathname, inPath);
    const outPath = path.join(work, "out");
    const result = await processClip(inPath, outPath, asset.slot as Slot);
    const ext = "mp4";
    const processedPathname = `uploads/${asset.id}/playback.${ext}`;
    await storage.uploadFile(processedPathname, outPath, ext === "mp4" ? "video/mp4" : "video/webm");
    const [updated] = await db
      .update(mediaAssets)
      .set({
        status: "safe",
        processedPathname,
        containerFormat: result.outputContainer,
        videoCodec: result.probe.videoCodec,
        audioCodec: result.hasAudio ? result.probe.audioCodec : null,
        width: result.probe.width,
        height: result.probe.height,
        durationMs: result.probe.durationMs,
        sizeBytes: result.probe.sizeBytes,
        hasAudio: result.hasAudio,
        audioSilent: result.audioSilent,
        inputIntegratedLufs: result.input?.integratedLufs ?? null,
        inputTruePeakDbtp: result.input?.truePeakDbtp ?? null,
        inputShortTermMaxLufs: result.input?.shortTermMaxLufs ?? null,
        integratedLufs: result.output?.integratedLufs ?? null,
        truePeakDbtp: result.output?.truePeakDbtp ?? null,
        shortTermMaxLufs: result.output?.shortTermMaxLufs ?? null,
        appliedGainDb: result.hasAudio ? result.appliedGainDb : null,
        rejectionReason: null,
      })
      .where(and(eq(mediaAssets.id, asset.id), eq(mediaAssets.status, "processing")))
      .returning();
    // The original is no longer needed once a safe playback copy exists.
    await storage.delete([asset.originalPathname]).catch(() => undefined);
    return toStatus(updated, secret);
  } catch (e) {
    if (e instanceof MediaRejection && e.code !== "tool_missing") {
      const [rejected] = await db.update(mediaAssets).set({ status: "rejected", rejectionReason: e.message }).where(eq(mediaAssets.id, asset.id)).returning();
      await storage.delete([asset.originalPathname]).catch(() => undefined);
      return toStatus(rejected, secret);
    }
    await db.update(mediaAssets).set({ status: "uploading" }).where(and(eq(mediaAssets.id, asset.id), eq(mediaAssets.status, "processing")));
    if (e instanceof AppError) throw e;
    if (e instanceof MediaToolMissingError) {
      throw new AppError(503, "processing_unavailable", "Video processing is not available on this server right now. Try again later or use the built-in clip.");
    }
    console.error("upload processing failed", { assetId: asset.id, error: (e as Error).message });
    throw new AppError(500, "processing_failed", "Processing failed before your clip was ready. Select Retry to try again.");
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function uploadStatus(assetId: string, secret: string): Promise<UploadStatus> {
  return toStatus(await getAssetForSecret(assetId, secret), secret);
}
