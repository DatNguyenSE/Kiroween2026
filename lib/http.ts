import "server-only";
import fs from "node:fs";
import { Readable } from "node:stream";
import { AppError, errorBody } from "./errors";
import type { ReadTarget } from "./storage/adapter";

export function json(data: unknown, init: ResponseInit = {}): Response {
  return Response.json(data, { ...init, headers: { "cache-control": "no-store", ...(init.headers ?? {}) } });
}

/** Turn any thrown value into an English JSON error without leaking internals or PII. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AppError) {
      const headers: Record<string, string> = {};
      if (typeof e.extra.retryAfterSeconds === "number") headers["retry-after"] = String(e.extra.retryAfterSeconds);
      return json(errorBody(e), { status: e.status, headers });
    }
    console.error("unhandled route error", (e as Error)?.message);
    return json({ error: { code: "server_error", message: "Something went wrong on our side. Try again in a moment." } }, { status: 500 });
  }
}

export async function readJson(req: Request, maxBytes = 32 * 1024): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new AppError(413, "too_large", "The request is too large.");
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError(400, "invalid_json", "The request could not be read. Reload the page and try again.");
  }
}

/** Serve private media: redirect to a short-lived signed URL, or stream a local file with Range support (Safari needs it). */
export async function serveMedia(req: Request, target: ReadTarget, contentType: string): Promise<Response> {
  const baseHeaders = { "cache-control": "private, no-store", "x-robots-tag": "noindex" };
  if (target.kind === "redirect") {
    return new Response(null, { status: 302, headers: { ...baseHeaders, location: target.url } });
  }
  let size: number;
  try {
    size = fs.statSync(target.filePath).size;
  } catch {
    return new Response("Not found", { status: 404, headers: baseHeaders });
  }
  const range = req.headers.get("range");
  const m = range ? /bytes=(\d*)-(\d*)/.exec(range) : null;
  if (m) {
    let start = m[1] ? Number(m[1]) : NaN;
    let end = m[2] ? Number(m[2]) : size - 1;
    if (Number.isNaN(start)) {
      start = Math.max(0, size - end);
      end = size - 1;
    }
    end = Math.min(end, size - 1);
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { ...baseHeaders, "content-range": `bytes */${size}` } });
    }
    const stream = Readable.toWeb(fs.createReadStream(target.filePath, { start, end })) as ReadableStream;
    return new Response(stream, {
      status: 206,
      headers: { ...baseHeaders, "content-type": contentType, "accept-ranges": "bytes", "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1) },
    });
  }
  const stream = Readable.toWeb(fs.createReadStream(target.filePath)) as ReadableStream;
  return new Response(stream, { status: 200, headers: { ...baseHeaders, "content-type": contentType, "accept-ranges": "bytes", "content-length": String(size) } });
}
