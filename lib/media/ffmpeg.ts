import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

// Resolve from the project root so this works in Next.js, Vitest and tsx scripts.
const require_ = createRequire(path.join(process.cwd(), "package.json"));

/** Absolute path to the bundled ffmpeg binary, or null when unavailable. */
export function ffmpegPath(): string | null {
  const override = process.env.FFMPEG_PATH;
  if (override && fs.existsSync(override)) return override;
  try {
    const p = require_("ffmpeg-static") as string | null;
    return p && fs.existsSync(p) ? p : null;
  } catch {
    return null;
  }
}

export function ffprobePath(): string | null {
  const override = process.env.FFPROBE_PATH;
  if (override && fs.existsSync(override)) return override;
  try {
    const p = (require_("ffprobe-static") as { path: string }).path;
    return p && fs.existsSync(p) ? p : null;
  } catch {
    return null;
  }
}

export interface RunResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

export class MediaToolMissingError extends Error {
  constructor(tool: string) {
    super(`${tool} is not available on this server.`);
  }
}

/** Run a binary with arguments (never through a shell) and capture output. */
export function run(bin: string, args: string[], opts: { timeoutMs?: number; input?: Buffer } = {}): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    let errBytes = 0;
    child.stdout.on("data", (d: Buffer) => out.push(d));
    child.stderr.on("data", (d: Buffer) => {
      // Keep memory bounded on very chatty runs.
      if (errBytes < 32 * 1024 * 1024) {
        err.push(d);
        errBytes += d.length;
      }
    });
    const timer = setTimeout(() => child.kill("SIGKILL"), opts.timeoutMs ?? 120_000);
    child.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout: Buffer.concat(out).toString("utf8"), stderr: Buffer.concat(err).toString("utf8") });
    });
    if (opts.input) child.stdin.end(opts.input);
    else child.stdin.end();
  });
}

export async function ffmpeg(args: string[], timeoutMs?: number): Promise<RunResult> {
  const bin = ffmpegPath();
  if (!bin) throw new MediaToolMissingError("ffmpeg");
  return run(bin, ["-hide_banner", "-nostdin", ...args], { timeoutMs });
}

export async function ffprobe(args: string[], timeoutMs?: number): Promise<RunResult> {
  const bin = ffprobePath();
  if (!bin) throw new MediaToolMissingError("ffprobe");
  return run(bin, args, { timeoutMs });
}
