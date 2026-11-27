import { ALLOWED_FORMATS, LIMITS } from "../config";
import { ffmpeg, ffprobe } from "./ffmpeg";

export interface ProbeResult {
  container: "mp4" | "webm";
  videoCodec: string;
  audioCodec: string | null;
  width: number;
  height: number;
  durationMs: number;
  sizeBytes: number;
}

export class MediaRejection extends Error {
  constructor(
    readonly code: "unsupported_type" | "malformed" | "too_large" | "too_long" | "no_video" | "tool_missing",
    message: string,
  ) {
    super(message);
  }
}

const FORMAT_HELP = `Export the clip as ${ALLOWED_FORMATS.map((f) => f.label).join(" or ")} and try again.`;

interface FfprobeJson {
  format?: { format_name?: string; duration?: string; size?: string };
  streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number; duration?: string }>;
}

/**
 * Identify the file from its bytes, ignoring the file name and declared MIME
 * type (Requirement 12.1), then gate on format, size and duration (12.3).
 */
export async function probeMedia(filePath: string, sizeBytes: number): Promise<ProbeResult> {
  if (sizeBytes > LIMITS.maxUploadBytes) {
    throw new MediaRejection("too_large", `This file is ${(sizeBytes / 1048576).toFixed(1)} MB. The limit is ${LIMITS.maxUploadBytes / 1048576} MB per clip. Trim or compress it and try again.`);
  }
  const res = await ffprobe(["-v", "error", "-print_format", "json", "-show_format", "-show_streams", filePath], 30_000);
  let json: FfprobeJson;
  try {
    json = JSON.parse(res.stdout) as FfprobeJson;
  } catch {
    json = {};
  }
  if (res.code !== 0 || !json.format) {
    throw new MediaRejection("malformed", `We could not read this file as a video. It may be damaged or not a video at all. ${FORMAT_HELP}`);
  }
  const formatName = json.format.format_name ?? "";
  const video = json.streams?.find((s) => s.codec_type === "video");
  const audio = json.streams?.find((s) => s.codec_type === "audio");
  if (!video) throw new MediaRejection("no_video", `This file has no video track. ${FORMAT_HELP}`);

  let container: "mp4" | "webm" | null = null;
  if (formatName.includes("mp4") || formatName.includes("mov")) container = "mp4";
  else if (formatName.includes("webm") || formatName.includes("matroska")) container = "webm";
  const spec = ALLOWED_FORMATS.find((f) => f.container === container);
  const videoCodec = video.codec_name ?? "unknown";
  const audioCodec = audio?.codec_name ?? null;
  if (!spec || !(spec.video as readonly string[]).includes(videoCodec) || (audioCodec && !(spec.audio as readonly string[]).includes(audioCodec))) {
    throw new MediaRejection(
      "unsupported_type",
      `This video uses ${formatName || "an unknown container"} with ${videoCodec} video${audioCodec ? ` and ${audioCodec} audio` : ""}, which not every browser can play. ${FORMAT_HELP}`,
    );
  }
  const durations = [json.format.duration, video.duration, audio?.duration].map((d) => Number(d)).filter((d) => Number.isFinite(d) && d > 0);
  if (durations.length === 0) throw new MediaRejection("malformed", `We could not read the length of this video. ${FORMAT_HELP}`);
  const durationMs = Math.round(Math.max(...durations) * 1000);
  if (durationMs > LIMITS.maxTimedDurationMs) {
    throw new MediaRejection("too_long", `This clip is ${(durationMs / 1000).toFixed(1)} seconds long. Both clips together must fit in ${LIMITS.maxTimedDurationMs / 1000} seconds. Trim it and try again.`);
  }
  return { container: container!, videoCodec, audioCodec, width: video.width ?? 0, height: video.height ?? 0, durationMs, sizeBytes };
}

/** Full decode pass: any decode error rejects the upload (Requirement 12.2). */
export async function assertDecodable(filePath: string): Promise<void> {
  const res = await ffmpeg(["-v", "error", "-xerror", "-i", filePath, "-f", "null", "-"], 120_000);
  const errors = res.stderr.trim();
  if (res.code !== 0 || errors.length > 0) {
    throw new MediaRejection("malformed", `This video could not be decoded from start to finish, so it may be damaged or cut off. Re-export it and try again.`);
  }
}
