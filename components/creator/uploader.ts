"use client";

import type { Slot } from "@/lib/cards/types";

export interface ServerUploadStatus {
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

export interface SignedUpload {
  assetId: string;
  secret: string;
  upload: { method: "PUT"; url: string; headers: Record<string, string> };
}

export class UploadError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
  }
}

async function errorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    return body.error?.message ?? fallback;
  } catch {
    return fallback;
  }
}

export async function signUpload(slot: Slot, file: File): Promise<SignedUpload> {
  const res = await fetch("/api/uploads/sign", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ slot, mime: file.type, bytes: file.size }),
  });
  if (!res.ok) throw new UploadError(await errorMessage(res, "We could not start the upload."), res.status >= 500 || res.status === 429);
  return (await res.json()) as SignedUpload;
}

/** PUT straight to storage with progress (XMLHttpRequest exposes upload progress; fetch does not). */
export function putFile(target: SignedUpload["upload"], file: File, onProgress: (fraction: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(target.method, target.url);
    for (const [k, v] of Object.entries(target.headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new UploadError(`The upload stopped (status ${xhr.status}). Select Retry.`, true));
    };
    xhr.onerror = () => reject(new UploadError("The upload lost its connection. Check your network and select Retry.", true));
    xhr.send(file);
  });
}

export async function completeUpload(assetId: string, secret: string): Promise<ServerUploadStatus> {
  const res = await fetch("/api/uploads/complete", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ assetId, secret }),
  });
  if (!res.ok) throw new UploadError(await errorMessage(res, "Processing failed. Select Retry."), res.status !== 404);
  return (await res.json()) as ServerUploadStatus;
}

/** Read the duration the browser sees, for an early warning only. The server re-measures. */
export function readLocalDuration(url: string): Promise<number | null> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    const done = (d: number | null) => {
      v.removeAttribute("src");
      v.load();
      resolve(d);
    };
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? Math.round(v.duration * 1000) : null);
    v.onerror = () => done(null);
    setTimeout(() => done(null), 8000);
    v.src = url;
  });
}
