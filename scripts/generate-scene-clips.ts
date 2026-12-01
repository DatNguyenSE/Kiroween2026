/**
 * npm run templates:scenes [scene ...]
 * Builds the video Templates (Requirement 37.3, 37.4) from the team's Canva plates in public/mood/scene:
 * the Wish greeting, the Dread greeting (same shot, the lights die at the end) and the Dread jumpscare
 * (the same place at night, a figure lunges). Motion is layered, not AI video: a slow camera push on the
 * plate (ffmpeg zoompan on an upscaled crop), a particle and fog layer drawn here frame by frame, light
 * grading, vignette and film grain. Every clip goes through processClip (audio limits) and the manifest
 * entries of that scene are updated. Then run: npm run check:templates
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import { ffmpegPath } from "../lib/media/ffmpeg";
import { processClip, type ClipSlot } from "../lib/media/process";
import { FIGURES, type FigureName } from "./scare-figures";

const W = 720;
const H = 1280;
const FPS = 30;
const ROOT = process.cwd();
const TMP = path.join(ROOT, ".tmp", "scenes");
const OUT = path.join(ROOT, "public", "templates");
const PLATES = path.join(ROOT, "public", "mood", "scene");

type Particles = "bokeh" | "confetti" | "fireflies" | "sparkle";
interface Scene {
  id: "anniversary" | "birthday" | "halloween" | "congrats";
  /** Plate file stem: ex-<plate>-wish.webp and ex-<plate>-dread.webp. */
  plate: string;
  /** Horizontal center of the props in the plate, 0..1, where the portrait shot is framed. */
  cx: number;
  particles: Particles;
  figure: FigureName;
  wish: boolean;
  labels: { wish: string; dread: string; scare: string };
  /** Music box notes (Hz) for the greeting. */
  notes: number[];
}

const SCENES: Scene[] = [
  {
    id: "anniversary",
    plate: "anniv",
    cx: 0.77,
    particles: "bokeh",
    figure: "veilBride",
    wish: true,
    labels: { wish: "Tea under the lights", dread: "Tea under the lights", scare: "The bride at the table" },
    notes: [659, 784, 988, 784, 880, 1047, 880, 784],
  },
  {
    id: "birthday",
    plate: "bday",
    cx: 0.72,
    particles: "confetti",
    figure: "partyGuest",
    wish: true,
    labels: { wish: "Cake in the garden", dread: "Cake in the garden", scare: "The last guest" },
    notes: [523, 523, 587, 523, 698, 659, 523, 587],
  },
  {
    id: "halloween",
    plate: "hallo",
    cx: 0.74,
    particles: "fireflies",
    figure: "lanternDemon",
    wish: false,
    labels: { wish: "", dread: "Lanterns at dusk", scare: "The lantern wakes" },
    notes: [587, 698, 880, 698, 659, 784, 659, 523],
  },
  {
    id: "congrats",
    plate: "congrats",
    cx: 0.74,
    particles: "sparkle",
    figure: "grinningGhost",
    wish: true,
    labels: { wish: "A toast in the garden", dread: "A toast in the garden", scare: "An uninvited guest" },
    notes: [784, 988, 1175, 988, 1047, 1319, 1175, 988],
  },
];

const GREET_S = 8;
const SCARE_S = 4.6;
const HIT_S = 1.7;
/** Camera push: the Dread greeting ends where the jumpscare starts, so the cut reads as one shot. */
const Z0 = 1.0;
const Z1 = 1.09;
const Z2 = 1.2;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function run(args: string[], stdinFrames?: (write: (b: Buffer) => Promise<void>) => Promise<void>): Promise<void> {
  const bin = ffmpegPath();
  if (!bin) throw new Error("ffmpeg-static is not installed. Run npm install.");
  return new Promise((resolve, reject) => {
    const child = spawn(bin, ["-hide_banner", "-loglevel", "error", "-y", ...args], { stdio: [stdinFrames ? "pipe" : "ignore", "inherit", "inherit"] });
    child.on("error", reject);
    child.on("close", (c) => (c === 0 ? resolve() : reject(new Error(`ffmpeg exited ${c}`))));
    if (stdinFrames) {
      const write = (b: Buffer) => new Promise<void>((res) => (child.stdin!.write(b) ? res() : child.stdin!.once("drain", () => res())));
      stdinFrames(write)
        .then(() => child.stdin!.end())
        .catch(reject);
    }
  });
}

// ---------- the fx layer: particles, fog, embers and the lunging figure, drawn as RGBA ----------

/** Straight-alpha "over" of one pixel. */
function over(buf: Buffer, i: number, r: number, g: number, b: number, a: number) {
  if (a <= 0) return;
  const da = buf[i + 3] / 255;
  const oa = a + da * (1 - a);
  buf[i] = (r * a + buf[i] * da * (1 - a)) / oa;
  buf[i + 1] = (g * a + buf[i + 1] * da * (1 - a)) / oa;
  buf[i + 2] = (b * a + buf[i + 2] * da * (1 - a)) / oa;
  buf[i + 3] = oa * 255;
}
function blob(buf: Buffer, cx: number, cy: number, rad: number, c: [number, number, number], alpha: number, core = 0.2) {
  const x0 = Math.max(0, Math.floor(cx - rad));
  const x1 = Math.min(W - 1, Math.ceil(cx + rad));
  const y0 = Math.max(0, Math.floor(cy - rad));
  const y1 = Math.min(H - 1, Math.ceil(cy + rad));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x - cx, y - cy) / rad;
      if (d >= 1) continue;
      const k = d < core ? 1 : 1 - (d - core) / (1 - core);
      over(buf, (y * W + x) * 4, c[0], c[1], c[2], alpha * k * k);
    }
  }
}
function quad(buf: Buffer, cx: number, cy: number, w: number, h: number, ang: number, c: [number, number, number], alpha: number) {
  const r = Math.hypot(w, h) / 2 + 1;
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, cy + r); y++) {
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      const u = dx * ca + dy * sa;
      const v = -dx * sa + dy * ca;
      if (Math.abs(u) <= w / 2 && Math.abs(v) <= h / 2) over(buf, (y * W + x) * 4, c[0], c[1], c[2], alpha);
    }
  }
}

interface P {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  ph: number;
  c: [number, number, number];
}
function seedParticles(kind: Particles | "fog" | "ash", n: number, seed: number): P[] {
  const rand = rng(seed);
  const palettes: Record<string, Array<[number, number, number]>> = {
    bokeh: [[255, 226, 160], [255, 240, 205], [255, 205, 150]],
    confetti: [[242, 167, 181], [246, 208, 107], [143, 209, 176], [140, 190, 240], [255, 255, 255]],
    fireflies: [[255, 220, 120], [255, 190, 90]],
    sparkle: [[255, 236, 170], [255, 255, 255], [246, 208, 107]],
    fog: [[200, 210, 220]],
    ash: [[150, 140, 132], [210, 90, 40]],
  };
  const pal = palettes[kind];
  return Array.from({ length: n }, () => ({
    x: rand() * W,
    y: rand() * H,
    r: kind === "fog" ? 180 + rand() * 220 : kind === "bokeh" ? 10 + rand() * 26 : kind === "confetti" ? 6 + rand() * 7 : 2 + rand() * 4,
    vx: (rand() - 0.5) * (kind === "fog" ? 40 : 30),
    vy: kind === "confetti" || kind === "ash" ? 60 + rand() * 90 : kind === "fog" ? 0 : -(8 + rand() * 30),
    ph: rand() * Math.PI * 2,
    c: pal[Math.floor(rand() * pal.length)],
  }));
}
function drawParticles(buf: Buffer, kind: Particles | "fog" | "ash", ps: P[], t: number, strength = 1) {
  for (const p of ps) {
    const x = (((p.x + p.vx * t) % (W + 200)) + W + 200) % (W + 200) - 100;
    const y = (((p.y + p.vy * t) % (H + 200)) + H + 200) % (H + 200) - 100;
    const tw = 0.5 + 0.5 * Math.sin(t * 2.2 + p.ph);
    if (kind === "bokeh") blob(buf, x, y, p.r, p.c, 0.22 * strength * (0.5 + 0.5 * tw), 0.55);
    else if (kind === "confetti") quad(buf, x + Math.sin(t * 3 + p.ph) * 14, y, p.r, p.r * 0.55, t * 4 + p.ph, p.c, 0.95 * strength * (0.4 + 0.6 * Math.abs(Math.cos(t * 5 + p.ph))));
    else if (kind === "fireflies") blob(buf, x + Math.sin(t + p.ph) * 20, y, p.r * 3, p.c, 0.6 * strength * tw * tw, 0.18);
    else if (kind === "sparkle") {
      const a = 0.85 * strength * Math.max(0, Math.sin(t * 3 + p.ph)) ** 3;
      quad(buf, x, y, p.r * 5, 1.4, 0, p.c, a);
      quad(buf, x, y, 1.4, p.r * 5, 0, p.c, a);
      blob(buf, x, y, p.r * 1.6, p.c, a, 0.3);
    } else if (kind === "fog") blob(buf, x, H * 0.62 + (p.y % 420), p.r, p.c, 0.1 * strength, 0.1);
    else blob(buf, x + Math.sin(t * 2 + p.ph) * 10, y, p.r, p.c, 0.7 * strength, 0.4);
  }
}

/** Bilinear draw of an RGBA image scaled around (cx, cy). */
function drawImage(buf: Buffer, img: { w: number; h: number; d: Buffer }, cx: number, cy: number, scale: number, alpha: number, tint = 1) {
  const dw = img.w * scale;
  const dh = img.h * scale;
  const x0 = Math.max(0, Math.floor(cx - dw / 2));
  const x1 = Math.min(W - 1, Math.ceil(cx + dw / 2));
  const y0 = Math.max(0, Math.floor(cy - dh / 2));
  const y1 = Math.min(H - 1, Math.ceil(cy + dh / 2));
  for (let y = y0; y <= y1; y++) {
    const sy = (y - (cy - dh / 2)) / scale;
    const iy = Math.floor(sy);
    if (iy < 0 || iy >= img.h - 1) continue;
    const fy = sy - iy;
    for (let x = x0; x <= x1; x++) {
      const sx = (x - (cx - dw / 2)) / scale;
      const ix = Math.floor(sx);
      if (ix < 0 || ix >= img.w - 1) continue;
      const fx = sx - ix;
      const s = (k: number) => {
        const a = (iy * img.w + ix) * 4 + k;
        const b = a + 4;
        const c = a + img.w * 4;
        const d = c + 4;
        return (img.d[a] * (1 - fx) + img.d[b] * fx) * (1 - fy) + (img.d[c] * (1 - fx) + img.d[d] * fx) * fy;
      };
      const a = (s(3) / 255) * alpha;
      if (a > 0.003) over(buf, (y * W + x) * 4, s(0) * tint, s(1) * tint, s(2) * tint, a);
    }
  }
}

async function rasterizeFigures(): Promise<Record<FigureName, string>> {
  fs.mkdirSync(TMP, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 800, height: 1040 } });
  const out = {} as Record<FigureName, string>;
  for (const [name, svg] of Object.entries(FIGURES) as Array<[FigureName, string]>) {
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace("<svg ", '<svg width="800" height="1040" ')}</body></html>`);
    const file = path.join(TMP, `fig-${name}.png`);
    await page.screenshot({ path: file, omitBackground: true, clip: { x: 0, y: 0, width: 800, height: 1040 } });
    out[name] = file;
  }
  await browser.close();
  return out;
}

async function readRgba(file: string, w: number, h: number) {
  const raw = path.join(TMP, `${path.basename(file)}.rgba`);
  await run(["-i", file, "-vf", `scale=${w}:${h}`, "-f", "rawvideo", "-pix_fmt", "rgba", raw]);
  return { w, h, d: fs.readFileSync(raw) };
}

/** Encode an RGBA fx layer to a PNG-in-MOV file (keeps alpha for the overlay). */
async function fxLayer(name: string, seconds: number, draw: (buf: Buffer, t: number) => void): Promise<string> {
  const file = path.join(TMP, `${name}-fx.mov`);
  const frames = Math.round(seconds * FPS);
  const buf = Buffer.alloc(W * H * 4);
  await run(["-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-r", String(FPS), "-i", "pipe:0", "-c:v", "png", "-pix_fmt", "rgba", file], async (write) => {
    for (let f = 0; f < frames; f++) {
      buf.fill(0);
      draw(buf, f / FPS);
      await write(buf);
      if (f % 30 === 0) process.stdout.write(`  ${name}: fx ${f}/${frames}\r`);
    }
  });
  return file;
}

// ---------- audio ----------

/** A music box: one plucked note every 0.5 s with a soft room tone. `windDown` slows and detunes it. */
function musicBox(notes: number[], seconds: number, windDown: boolean): string {
  const step = 0.5;
  let f = String(notes[notes.length - 1]);
  for (let i = notes.length - 1; i >= 0; i--) f = `if(lt(mod(t,${notes.length * step}),${(i + 1) * step}),${notes[i]},${f})`;
  const bend = windDown ? `*(1-0.22*clip((t-${seconds - 2.2})/2.2,0,1))` : "";
  const env = `exp(-5*mod(t,${step}))`;
  const fade = windDown ? `*(1-0.85*clip((t-${seconds - 1.4})/1.4,0,1))` : `*min(1,(${seconds}-t)/0.8)`;
  return `aevalsrc='(0.32*sin(2*PI*(${f})${bend}*t)+0.08*sin(4*PI*(${f})${bend}*t))*${env}*min(1,t*4)${fade}':d=${seconds}:s=48000`;
}
function scareTone(seconds: number): string {
  const h = HIT_S;
  return `aevalsrc='0.10*sin(2*PI*(46+6*t)*t)*min(1,t*2)*lt(t,${h})+0.18*sin(2*PI*1.6*t)^8*sin(2*PI*52*t)*lt(t,${h})+gte(t,${h})*(0.7*sin(2*PI*(58-24*(t-${h}))*(t-${h}))*exp(-2.4*(t-${h}))+0.2*(sin(2*PI*(720+120*(t-${h}))*t)+sin(2*PI*(763+90*(t-${h}))*t+2.5*sin(2*PI*7*t)))*exp(-2*(t-${h}))*(1-exp(-40*(t-${h}))))*min(1,(${seconds}-t)/0.5)':d=${seconds}:s=48000`;
}

// ---------- one clip ----------

interface ClipSpec {
  name: string;
  slot: ClipSlot;
  plate: string;
  cx: number;
  seconds: number;
  z: [number, number];
  fx: string;
  /** Extra ffmpeg filters on the plate (grading, light changes). */
  grade: string;
  audio: string;
}
async function encodeClip(c: ClipSpec): Promise<string> {
  const raw = path.join(TMP, `${c.name}-raw.mp4`);
  const frames = Math.round(c.seconds * FPS);
  const crop = `scale=-2:2560:flags=lanczos,crop=1440:2560:'max(0,min(iw-1440,iw*${c.cx}-720))':0`;
  const zoom = `zoompan=z='${c.z[0]}+(${c.z[1] - c.z[0]})*on/${frames}':x='iw/2-iw/zoom/2':y='ih*0.55-ih/zoom*0.55':d=1:s=${W}x${H}:fps=${FPS}`;
  const graph = [
    `[0:v]${crop},${zoom},${c.grade},format=yuv420p[bg]`,
    `[bg][1:v]overlay=0:0:format=auto,vignette=angle=PI/4.2,noise=alls=4:allf=t,format=yuv420p[v]`,
  ].join(";");
  await run([
    "-loop", "1", "-framerate", String(FPS), "-t", String(c.seconds), "-i", c.plate,
    "-i", c.fx,
    "-f", "lavfi", "-i", c.audio,
    "-filter_complex", graph,
    "-map", "[v]", "-map", "2:a",
    "-t", String(c.seconds),
    "-c:v", "libx264", "-preset", "slow", "-crf", "24", "-pix_fmt", "yuv420p", "-profile:v", "main",
    "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", raw,
  ]);
  return raw;
}

async function buildScene(s: Scene, figs: Record<FigureName, string>) {
  const wishPlate = path.join(PLATES, `ex-${s.plate}-wish.webp`);
  const dreadPlate = path.join(PLATES, `ex-${s.plate}-dread.webp`);
  for (const f of [wishPlate, dreadPlate]) if (!fs.existsSync(f)) throw new Error(`Missing plate ${path.relative(ROOT, f)}. Run npm run mood:assets first.`);
  const ps = seedParticles(s.particles, s.particles === "confetti" ? 70 : 46, s.id.length * 97);
  const greetFx = await fxLayer(`${s.id}-greet`, GREET_S, (b, t) => drawParticles(b, s.particles, ps, t));
  // The Dread greeting: the particles fade and drift down as the light dies.
  const dreadFx = await fxLayer(`${s.id}-greet-dread`, GREET_S, (b, t) => drawParticles(b, s.particles, ps, t, 1 - Math.min(1, Math.max(0, (t - 6) / 1.6))));
  const fog = seedParticles("fog", 7, 5);
  const ash = seedParticles("ash", 40, 9);
  const fig = await readRgba(figs[s.figure], 600, 780);
  const scareFx = await fxLayer(`${s.id}-scare`, SCARE_S, (b, t) => {
    drawParticles(b, "fog", fog, t + 3);
    drawParticles(b, "ash", ash, t, 0.7);
    const d = t - HIT_S;
    // A red cast floods in with the hit and fades (one pulse, no flashing).
    if (d >= 0) {
      const a = 0.32 * Math.exp(-d * 1.4);
      for (let i = 0; i < b.length; i += 4) over(b, i, 120, 0, 6, a);
    }
    if (d < -0.5) return;
    if (d < 0) {
      // A shape stirs far back in the dark before it comes.
      drawImage(b, fig, W * 0.5, H * 0.52, 0.16, 0.35 * (1 + d / 0.5), 0.45);
      return;
    }
    const lunge = Math.min(1, d / 0.28);
    const e = lunge * lunge * (3 - 2 * lunge);
    const scale = 0.16 + (1.45 - 0.16) * e;
    const shake = d > 0.28 && d < 0.8 ? Math.sin(d * 70) * 14 * (1 - (d - 0.28) / 0.52) : 0;
    const fadeOut = 1 - Math.min(1, Math.max(0, (t - (SCARE_S - 0.6)) / 0.5));
    drawImage(b, fig, W * 0.5 + shake, H * 0.52 + shake * 0.6, scale, Math.min(1, 0.4 + e) * fadeOut);
  });

  const clips: Array<{ templateId: string; slot: ClipSlot; label: string; spec: ClipSpec }> = [];
  if (s.wish) {
    clips.push({
      templateId: `${s.id}-wish`,
      slot: "greeting",
      label: s.labels.wish,
      spec: { name: `${s.id}-wish`, slot: "greeting", plate: wishPlate, cx: s.cx, seconds: GREET_S, z: [Z0, Z1], fx: greetFx, grade: "eq=saturation=1.05,fade=t=in:d=0.6", audio: musicBox(s.notes, GREET_S, false) },
    });
  }
  // The lights die over the last 1.6 s with two short dips (well under 3 per second).
  const dim = `eq=brightness='-0.42*clip((t-6.2)/1.6,0,1)-0.1*between(t,6.55,6.68)-0.12*between(t,7.05,7.2)':saturation='1-0.6*clip((t-6.2)/1.6,0,1)':eval=frame`;
  clips.push({
    templateId: `${s.id}-dread`,
    slot: "greeting",
    label: s.labels.dread,
    spec: { name: `${s.id}-dread-greeting`, slot: "greeting", plate: wishPlate, cx: s.cx, seconds: GREET_S, z: [Z0, Z1], fx: dreadFx, grade: `fade=t=in:d=0.6,${dim}`, audio: musicBox(s.notes, GREET_S, true) },
  });
  clips.push({
    templateId: `${s.id}-dread`,
    slot: "scare",
    label: s.labels.scare,
    spec: {
      name: `${s.id}-dread-scare`,
      slot: "scare",
      plate: dreadPlate,
      cx: s.cx,
      seconds: SCARE_S,
      z: [Z1, Z2],
      fx: scareFx,
      grade: `fade=t=in:d=0.5,eq=brightness='0.03*sin(2*PI*0.7*t)-0.1*gte(t,${HIT_S})':contrast='1+0.15*gte(t,${HIT_S})':eval=frame,colorbalance=rs=0.06:gs=-0.04:bs=0.05,fade=t=out:st=${SCARE_S - 0.5}:d=0.5`,
      audio: scareTone(SCARE_S),
    },
  });

  const manifestPath = path.join(ROOT, "templates", "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as { templates: Array<Record<string, unknown>> };
  for (const c of clips) {
    const raw = await encodeClip(c.spec);
    const file = `${c.spec.name}.mp4`;
    const res = await processClip(raw, path.join(OUT, file), c.slot);
    const entry = manifest.templates.find((t) => t.id === c.templateId);
    if (!entry) throw new Error(`No manifest entry ${c.templateId}`);
    entry.kind = "video";
    entry.license = "Original (Canva plates by the team, motion by scripts/generate-scene-clips.ts); see docs/ATTRIBUTIONS.md";
    entry[c.slot] = {
      label: c.label,
      file: `public/templates/${file}`,
      src: `/templates/${file}`,
      durationMs: res.probe.durationMs,
      hasAudio: res.hasAudio,
      integratedLufs: res.output?.integratedLufs ?? null,
      truePeakDbtp: res.output?.truePeakDbtp ?? null,
      shortTermMaxLufs: res.output?.shortTermMaxLufs ?? null,
      momentaryMaxLufs: res.output?.momentaryMaxLufs ?? null,
    };
    console.log(`${file}: ${res.probe.durationMs} ms, ${(res.probe.sizeBytes / 1024).toFixed(0)} KB`, res.output);
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const want = process.argv.slice(2);
  const figs = await rasterizeFigures();
  for (const s of SCENES) {
    if (want.length && !want.includes(s.id)) continue;
    console.log(`Scene ${s.id}`);
    await buildScene(s, figs);
  }
  console.log("Updated templates/manifest.json. Now run: npm run check:templates");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
