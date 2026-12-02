/**
 * Generates the bundled template clip pair from code, so the footage and
 * sound are original works of this repository (MIT, see docs/ATTRIBUTIONS.md).
 *
 *   npm run templates:generate
 *
 * Frames are drawn in Node and piped to the bundled ffmpeg as raw RGB. Audio
 * is synthesized to WAV. Both clips then go through the same media pipeline
 * as uploads, and templates/manifest.json is rewritten with the measured
 * values. Afterwards run `npm run check:templates`.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ffmpegPath } from "../lib/media/ffmpeg";
import { processClip, type ClipSlot } from "../lib/media/process";

const W = 720;
const H = 1280;
const FPS = 30;
const SR = 44100;
const ROOT = process.cwd();
const TMP = path.join(ROOT, ".tmp", "templates");
const OUT_DIR = path.join(ROOT, "public", "templates");

// ---------- tiny deterministic RNG ----------
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const clamp = (v: number, a = 0, b = 255) => (v < a ? a : v > b ? b : v);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function blend(buf: Buffer, x: number, y: number, c: RGB, alpha: number) {
  if (x < 0 || y < 0 || x >= W || y >= H || alpha <= 0) return;
  const i = (y * W + x) * 3;
  const a = alpha > 1 ? 1 : alpha;
  buf[i] = buf[i] + (c[0] - buf[i]) * a;
  buf[i + 1] = buf[i + 1] + (c[1] - buf[i + 1]) * a;
  buf[i + 2] = buf[i + 2] + (c[2] - buf[i + 2]) * a;
}

function disc(buf: Buffer, cx: number, cy: number, rx: number, ry: number, c: RGB, alpha: number, soft = 1.5) {
  const x0 = Math.floor(cx - rx - 2), x1 = Math.ceil(cx + rx + 2);
  const y0 = Math.floor(cy - ry - 2), y1 = Math.ceil(cy + ry + 2);
  for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) {
      const dx = (x - cx) / rx, dy = (y - cy) / ry;
      const d = Math.sqrt(dx * dx + dy * dy);
      const edge = (1 - d) * Math.min(rx, ry) / soft;
      if (edge <= 0) continue;
      blend(buf, x, y, c, alpha * Math.min(1, edge));
    }
  }
}

function rect(buf: Buffer, cx: number, cy: number, w: number, h: number, c: RGB, alpha: number) {
  for (let y = Math.round(cy - h / 2); y < cy + h / 2; y++) for (let x = Math.round(cx - w / 2); x < cx + w / 2; x++) blend(buf, x, y, c, alpha);
}

// ---------- greeting: warm party scene ----------
function renderGreeting() {
  const r = rng(7);
  const palette = ["#e63946", "#2a9d8f", "#8e44ad", "#f4a261", "#3a86ff", "#ffbe0b"].map(hex);
  const bokeh = Array.from({ length: 16 }, () => ({ x: r() * W, y: r() * H, rad: 30 + r() * 70, sp: 12 + r() * 25, ph: r() * 6 }));
  const balloons = Array.from({ length: 6 }, (_, k) => ({ x: 80 + k * 115 + r() * 30, y: H + 120 + r() * 500, sp: 55 + r() * 45, c: palette[k % palette.length], ph: r() * 6 }));
  const confetti = Array.from({ length: 90 }, () => ({ x: r() * W, y: -r() * H, sp: 90 + r() * 120, c: palette[Math.floor(r() * palette.length)], ph: r() * 6, w: 8 + r() * 6 }));
  const top = hex("#ffc4d0"), bottom = hex("#ffdf91");
  return (f: number, buf: Buffer) => {
    const t = f / FPS;
    const shift = 0.5 + 0.5 * Math.sin(t * 0.6);
    for (let y = 0; y < H; y++) {
      const k = y / H;
      const cr = mix(top[0], bottom[0], k) - 10 * shift, cg = mix(top[1], bottom[1], k), cb = mix(top[2], bottom[2], k) + 12 * shift;
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 3;
        const vx = (x - W / 2) / W, vy = (y - H / 2) / H;
        const v = 1 - 0.35 * (vx * vx + vy * vy) * 2;
        buf[i] = clamp(cr * v); buf[i + 1] = clamp(cg * v); buf[i + 2] = clamp(cb * v);
      }
    }
    for (const b of bokeh) {
      const y = ((b.y - b.sp * t) % (H + 200) + H + 200) % (H + 200) - 100;
      disc(buf, b.x + 20 * Math.sin(t + b.ph), y, b.rad, b.rad, [255, 255, 255], 0.16, 20);
    }
    for (const b of balloons) {
      const y = b.y - b.sp * t;
      const x = b.x + 14 * Math.sin(t * 1.3 + b.ph);
      for (let s = 0; s < 150; s += 2) rect(buf, x + 4 * Math.sin(s / 20 + t * 2), y + 62 + s, 2, 2, [120, 90, 80], 0.8);
      disc(buf, x, y, 46, 58, b.c, 0.95, 2);
      disc(buf, x - 15, y - 22, 9, 14, [255, 255, 255], 0.45, 6);
      rect(buf, x, y + 60, 10, 6, b.c, 1);
    }
    for (const c of confetti) {
      const y = c.y + c.sp * t;
      if (y < -20 || y > H + 20) continue;
      const flip = Math.abs(Math.cos(t * 4 + c.ph));
      rect(buf, c.x + 25 * Math.sin(t * 2 + c.ph), y, Math.max(2, c.w * flip), 14, c.c, 0.95);
    }
  };
}

// ---------- jumpscare: stylized face, no gore, no strobing ----------
function renderScare(durationS: number) {
  const r = rng(13);
  const noise = Buffer.alloc(W * H);
  return (f: number, buf: Buffer) => {
    const t = f / FPS;
    // Grain changes slowly (every 3 frames) and stays low-contrast to avoid flicker.
    if (f % 3 === 0) for (let i = 0; i < noise.length; i++) noise[i] = Math.floor(r() * 18);
    const appear = t < 0.3 ? 0 : Math.min(1, (t - 0.3) / 0.25);
    const lunge = t < 0.3 ? 0.55 : 0.55 + 0.4 * (1 - Math.exp(-(t - 0.3) * 6)) + 0.06 * Math.max(0, t - 0.8);
    const fade = t > durationS - 0.45 ? Math.max(0, (durationS - t) / 0.45) : 1;
    const shakeX = appear * 5 * Math.sin(t * 23), shakeY = appear * 4 * Math.sin(t * 17 + 1);
    const cx = W / 2 + shakeX, cy = H * 0.47 + shakeY;
    const s = lunge * 1.25;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 3;
        const vx = (x - W / 2) / (W * 0.7), vy = (y - H / 2) / (H * 0.7);
        const vig = Math.max(0, 1 - (vx * vx + vy * vy));
        const g = noise[y * W + x];
        buf[i] = 16 * vig + 30 * vig * appear + g;
        buf[i + 1] = 3 + g * 0.6;
        buf[i + 2] = 5 + g * 0.6;
      }
    }
    if (appear > 0) {
      const a = appear * fade;
      // pale face with soft shading
      disc(buf, cx, cy, 230 * s, 300 * s, [176, 186, 170], a * 0.95, 30);
      disc(buf, cx, cy - 40 * s, 170 * s, 200 * s, [205, 212, 196], a * 0.5, 60);
      // hollow eyes with ember pupils
      for (const side of [-1, 1]) {
        const ex = cx + side * 85 * s, ey = cy - 60 * s;
        disc(buf, ex, ey, 62 * s, 48 * s, [10, 6, 8], a, 6);
        disc(buf, ex, ey, 34 * s, 26 * s, [140, 10, 14], a * 0.5, 20);
        disc(buf, ex, ey, 12 * s, 12 * s, [255, 60, 40], a, 4);
      }
      // stretched mouth with jagged teeth
      const mx = cx, my = cy + 140 * s, mw = 120 * s, mh = 70 * s * (0.6 + 0.4 * Math.min(1, (t - 0.3) * 2));
      disc(buf, mx, my, mw, mh, [12, 4, 6], a, 5);
      for (let k = -5; k <= 5; k++) {
        const tx = mx + k * mw * 0.17;
        for (let d = 0; d < 26 * s; d++) {
          const half = (1 - d / (26 * s)) * 9 * s;
          rect(buf, tx, my - mh * 0.78 + d, half * 2, 1, [226, 222, 205], a);
          rect(buf, tx + mw * 0.085, my + mh * 0.78 - d, half * 1.6, 1, [210, 205, 190], a * 0.9);
        }
      }
    }
    if (fade < 1) for (let i = 0; i < buf.length; i++) buf[i] = buf[i] * fade;
  };
}

// ---------- audio ----------
function wav(samples: Float32Array): Buffer {
  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) data.writeInt16LE(Math.round(clamp(samples[i], -1, 1) * 32767), i * 2);
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + data.length, 4); h.write("WAVE", 8); h.write("fmt ", 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

/** Original music-box arpeggio that winds down at the end (the mood change). */
function greetingAudio(durationS: number): Float32Array {
  const out = new Float32Array(Math.round(durationS * SR));
  const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);
  const chords = [[60, 64, 67, 72], [57, 60, 64, 69], [65, 69, 72, 77], [67, 71, 74, 79]];
  const pattern = [0, 1, 2, 3, 2, 1, 2, 3];
  const step = 0.25;
  const wind = (t: number) => (t > durationS - 1.6 ? 1 - 0.28 * ((t - (durationS - 1.6)) / 1.6) : 1);
  let noteIndex = 0;
  for (let start = 0; start < durationS - 0.3; start += step * (t0(start))) {
    const chord = chords[Math.floor(noteIndex / 8) % chords.length];
    const f = midi(chord[pattern[noteIndex % 8]]) * wind(start);
    noteIndex++;
    const len = Math.round(0.9 * SR);
    const s0 = Math.round(start * SR);
    for (let i = 0; i < len && s0 + i < out.length; i++) {
      const tt = i / SR;
      const env = Math.exp(-tt * 4.5) * Math.min(1, tt * 400);
      out[s0 + i] += env * 0.22 * (Math.sin(2 * Math.PI * f * tt) + 0.25 * Math.sin(4 * Math.PI * f * tt));
    }
  }
  function t0(start: number) { return start > durationS - 1.6 ? 1.35 : 1; }
  // soft pad
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const chord = chords[Math.floor(t / 2) % chords.length];
    let pad = 0;
    for (const n of chord.slice(0, 3)) pad += Math.sin(2 * Math.PI * midi(n - 12) * t * wind(t));
    const fadeOut = Math.min(1, (durationS - t) / 0.4);
    out[i] = (out[i] + pad * 0.03) * Math.min(1, t * 8) * Math.max(0, fadeOut);
  }
  return out;
}

/** Low rumble, one sting, breathy tail. Normalized later by the pipeline. */
function scareAudio(durationS: number): Float32Array {
  const r = rng(99);
  const out = new Float32Array(Math.round(durationS * SR));
  let lp = 0;
  const hit = 0.3;
  for (let i = 0; i < out.length; i++) {
    const t = i / SR;
    const n = r() * 2 - 1;
    lp += 0.04 * (n - lp);
    let v = 0.12 * Math.sin(2 * Math.PI * 41 * t) * Math.min(1, t * 3) + 0.25 * lp;
    if (t >= hit) {
      const d = t - hit;
      const env = Math.min(1, d * 300) * Math.exp(-d * 2.2);
      const saw = (f: number) => 2 * ((f * d) % 1) - 1;
      v += env * 0.22 * (saw(110) + saw(116.5) + saw(155.6) + saw(233));
      v += env * 0.5 * Math.sin(2 * Math.PI * (60 - 20 * Math.min(1, d)) * d);
      v += Math.exp(-d * 9) * 0.6 * n;
    }
    const fadeOut = Math.min(1, (durationS - t) / 0.45);
    out[i] = v * 0.6 * Math.max(0, fadeOut);
  }
  return out;
}

// ---------- encode ----------
async function encode(name: string, durationS: number, render: (f: number, buf: Buffer) => void, audio: Float32Array): Promise<string> {
  const bin = ffmpegPath();
  if (!bin) throw new Error("ffmpeg-static is not installed. Run npm install.");
  fs.mkdirSync(TMP, { recursive: true });
  const wavPath = path.join(TMP, `${name}.wav`);
  fs.writeFileSync(wavPath, wav(audio));
  const rawOut = path.join(TMP, `${name}-raw.mp4`);
  const args = [
    "-hide_banner", "-loglevel", "error", "-y",
    "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W}x${H}`, "-r", String(FPS), "-i", "pipe:0",
    "-i", wavPath,
    "-c:v", "libx264", "-preset", "slow", "-crf", "25", "-pix_fmt", "yuv420p", "-profile:v", "main",
    "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", rawOut,
  ];
  const child = spawn(bin, args, { stdio: ["pipe", "inherit", "inherit"] });
  const frames = Math.round(durationS * FPS);
  const buf = Buffer.alloc(W * H * 3);
  for (let f = 0; f < frames; f++) {
    render(f, buf);
    if (!child.stdin.write(buf)) await new Promise((res) => child.stdin.once("drain", res));
    if (f % 30 === 0) process.stdout.write(`  ${name}: frame ${f}/${frames}\r`);
  }
  child.stdin.end();
  await new Promise<void>((res, rej) => child.on("close", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))));
  process.stdout.write(`  ${name}: ${frames} frames encoded      \n`);
  return rawOut;
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const clips: Array<{ slot: ClipSlot; file: string; durationS: number; render: (f: number, b: Buffer) => void; audio: Float32Array }> = [
    { slot: "greeting", file: "greeting-default.mp4", durationS: 9, render: renderGreeting(), audio: greetingAudio(9) },
    { slot: "scare", file: "scare-default.mp4", durationS: 4, render: renderScare(4), audio: scareAudio(4) },
  ];
  const manifestPath = path.join(ROOT, "templates", "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  for (const c of clips) {
    const raw = await encode(c.slot, c.durationS, c.render, c.audio);
    const out = path.join(OUT_DIR, c.file);
    const res = await processClip(raw, out, c.slot);
    // Every video Template that uses this file gets the measured metadata.
    const fresh = {
      file: `public/templates/${c.file}`,
      src: `/templates/${c.file}`,
      durationMs: res.probe.durationMs,
      hasAudio: res.hasAudio,
      integratedLufs: res.output?.integratedLufs ?? null,
      truePeakDbtp: res.output?.truePeakDbtp ?? null,
      shortTermMaxLufs: res.output?.shortTermMaxLufs ?? null,
      momentaryMaxLufs: res.output?.momentaryMaxLufs ?? null,
    };
    for (const entry of manifest.templates as Array<Record<string, { file?: string; label?: string } | undefined>>) {
      const clip = entry[c.slot];
      if (clip?.file === fresh.file) entry[c.slot] = { ...clip, ...fresh };
    }
    console.log(`${c.slot}: ${res.probe.durationMs} ms, ${(res.probe.sizeBytes / 1024).toFixed(0)} KB`, res.input, "->", res.output);
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log("Updated templates/manifest.json. Now run: npm run check:templates");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
