/**
 * Builds the Congrats Template clips from real footage (Pexels License) with an original sound track.
 *
 *   npm run templates:congrats
 *
 * Greeting ("Sparkler toast"): a hand holds a lit sparkler at an evening party, warm lights behind.
 * Scare ("The mask in the dark"): the same kind of sparkler, now held below a blank white mask in total
 * darkness. The party gone dark. The frame starts dim, the mask lights up as the camera lunges at it, then
 * it creeps closer and fades out. No gore, no real face as the monster, one brightness change (no strobe).
 *
 * Steps: download the sources into `.local-shots/photo-src/congrats/` (ignored by Git) if missing, crop to
 * 9:16, trim, grade (warm greeting, cold and dark scare), add an original music bed and sting synthesized
 * here (stock audio licenses are unclear), then run each clip through `processClip`, the only path to
 * playable media, so the audio limits hold. The measured values are written into the Congrats entries of
 * templates/manifest.json. Afterwards run `npm run check:templates`.
 */
import fs from "node:fs";
import path from "node:path";
import { ffmpeg } from "../lib/media/ffmpeg";
import { processClip, type ClipSlot } from "../lib/media/process";

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, ".local-shots", "photo-src", "congrats");
const TMP = path.join(ROOT, ".tmp", "congrats");
const OUT_DIR = path.join(ROOT, "public", "templates");
const SR = 44100;
const W = 720;
const H = 1280;

interface Source {
  id: number;
  page: string;
  file: string;
}

const GREETING_SRC: Source = {
  id: 3402381,
  page: "https://www.pexels.com/video/woman-holding-a-lights-sparkle-in-a-party-3402381/",
  file: "pexels-3402381.mp4",
};
const SCARE_SRC: Source = {
  id: 6589023,
  page: "https://www.pexels.com/video/person-wearing-mask-holding-sparkler-in-the-dark-6589023/",
  file: "pexels-6589023.mp4",
};

const GREETING_START_S = 0.4;
const GREETING_S = 7.0;
const SCARE_START_S = 6.0;
const SCARE_S = 4.0;
/** The lunge: the mask lights up and the camera rushes in at this time into the scare clip. */
const HIT_S = 0.12;

// ---------- sources ----------

async function ensureSource(s: Source): Promise<string> {
  const file = path.join(SRC_DIR, s.file);
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return file;
  fs.mkdirSync(SRC_DIR, { recursive: true });
  console.log(`Downloading ${s.page}`);
  const res = await fetch(`https://www.pexels.com/download/video/${s.id}/`, {
    headers: { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36" },
  });
  if (!res.ok) throw new Error(`Download of Pexels video ${s.id} failed with HTTP ${res.status}. Download it by hand from ${s.page} into ${SRC_DIR}.`);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
  return file;
}

// ---------- audio synthesis (original, MIT) ----------

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

type Stereo = [Float32Array, Float32Array];

function stereo(seconds: number): Stereo {
  const n = Math.round(seconds * SR);
  return [new Float32Array(n), new Float32Array(n)];
}

function wav([l, r]: Stereo): Buffer {
  const data = Buffer.alloc(l.length * 4);
  for (let i = 0; i < l.length; i++) {
    data.writeInt16LE(Math.round(clamp(l[i], -1, 1) * 32767), i * 4);
    data.writeInt16LE(Math.round(clamp(r[i], -1, 1) * 32767), i * 4 + 2);
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(2, 22);
  h.writeUInt32LE(SR, 24);
  h.writeUInt32LE(SR * 4, 28);
  h.writeUInt16LE(4, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

/** Adds a mono voice at a stereo position (-1 left, +1 right). */
function addVoice(out: Stereo, start: number, len: number, pan: number, voice: (t: number) => number) {
  const s0 = Math.round(start * SR);
  const gl = Math.cos(((pan + 1) * Math.PI) / 4);
  const gr = Math.sin(((pan + 1) * Math.PI) / 4);
  const n = Math.round(len * SR);
  for (let i = 0; i < n && s0 + i < out[0].length; i++) {
    if (s0 + i < 0) continue;
    const v = voice(i / SR);
    out[0][s0 + i] += v * gl;
    out[1][s0 + i] += v * gr;
  }
}

/** A celesta-like bell: a bright attack, a soft inharmonic shimmer, a long warm decay. */
function bell(f: number, amp: number) {
  return (t: number) => {
    const env = Math.min(1, t * 600) * Math.exp(-t * 3.2);
    const shimmer = Math.exp(-t * 9);
    return amp * env * (Math.sin(2 * Math.PI * f * t) + 0.32 * Math.sin(4 * Math.PI * f * t) + 0.12 * shimmer * Math.sin(2 * Math.PI * f * 3.01 * t));
  };
}

/**
 * Greeting: an original, cheerful music-box waltz in D major over a soft pad and bass, with the crackle of
 * a sparkler. It ends on a held D chord that fades just before the popper ritual.
 */
function greetingAudio(seconds: number): Stereo {
  const out = stereo(seconds);
  const r = rng(2026);
  const beat = 0.42;
  // D, Bm, G, A, D: two bars of 3/4 per chord would be too slow for 7 s; one bar each.
  const chords = [
    [62, 66, 69, 74],
    [59, 62, 66, 71],
    [55, 59, 62, 67],
    [57, 61, 64, 69],
    [62, 66, 69, 74],
  ];
  const tune = [
    [74, 78, 81, 78, 76, 74],
    [71, 74, 78, 76, 74, 71],
    [67, 71, 74, 79, 78, 76],
    [73, 76, 81, 79, 78, 76],
  ];
  const barLen = beat * 3;
  const start = 0.18;
  for (let b = 0; b < 4; b++) {
    const t0 = start + b * barLen;
    // Melody in eighth notes.
    tune[b].forEach((n, k) => addVoice(out, t0 + k * (beat / 2), 1.6, 0.25 - (k % 2) * 0.5, bell(midi(n), 0.12)));
    // Oom-pah-pah accompaniment.
    const c = chords[b];
    addVoice(out, t0, 1.2, -0.1, bell(midi(c[0] - 12), 0.1));
    addVoice(out, t0 + beat, 0.9, -0.35, bell(midi(c[1]), 0.05));
    addVoice(out, t0 + beat, 0.9, 0.35, bell(midi(c[2]), 0.05));
    addVoice(out, t0 + beat * 2, 0.9, -0.35, bell(midi(c[1]), 0.045));
    addVoice(out, t0 + beat * 2, 0.9, 0.35, bell(midi(c[2]), 0.045));
  }
  // The final chord, rolled from the bottom like a happy sigh.
  const end = start + 4 * barLen;
  chords[4].forEach((n, k) => addVoice(out, end + k * 0.06, seconds - end, -0.45 + k * 0.3, bell(midi(n), 0.1)));
  addVoice(out, end, seconds - end, 0, bell(midi(86), 0.06));
  // Soft pad: detuned sines that follow the chords, slow attack.
  for (let b = 0; b < 5; b++) {
    const t0 = start + b * barLen;
    const len = b < 4 ? barLen + 0.3 : seconds - t0;
    for (const n of chords[b].slice(0, 3)) {
      const f = midi(n - 12);
      addVoice(out, t0, len, (n % 3) - 1, (t) => {
        const env = Math.min(1, t / 0.35) * Math.min(1, (len - t) / 0.3);
        return 0.018 * env * (Math.sin(2 * Math.PI * f * t) + Math.sin(2 * Math.PI * f * 1.004 * t));
      });
    }
  }
  // Sparkler crackle: tiny random clicks with a short bright decay, and a faint hiss.
  let hp = 0;
  let prev = 0;
  for (let i = 0; i < out[0].length; i++) {
    const n = r() * 2 - 1;
    hp = 0.92 * (hp + n - prev);
    prev = n;
    const hiss = 0.006 * hp;
    out[0][i] += hiss;
    out[1][i] += hiss;
  }
  for (let t = 0.05; t < seconds - 0.2; t += 0.006 + r() * 0.05) {
    const amp = 0.02 + r() * 0.05;
    const pan = r() * 1.4 - 0.7;
    const f = 2500 + r() * 4500;
    addVoice(out, t, 0.03, pan, (tt) => amp * Math.exp(-tt * 260) * Math.sin(2 * Math.PI * f * tt) * (r() * 0.6 + 0.7));
  }
  fadeEdges(out, 0.05, 0.25);
  // About -19 LUFS, near the scare, so the Player's pair rule (lib/audio-rules.ts) barely touches either.
  gain(out, 1.45);
  return out;
}

function gain(out: Stereo, g: number) {
  for (const ch of out) for (let i = 0; i < ch.length; i++) ch[i] *= g;
}

/**
 * Scare: the sparkler hiss under a cold low drone, then at HIT_S a sub drop, a dissonant string cluster and
 * a breathy rush as the mask lunges, then a low tail that dies out with the picture.
 */
function scareAudio(seconds: number): Stereo {
  const out = stereo(seconds);
  const r = rng(13);
  let lp = 0;
  let lp2 = 0;
  for (let i = 0; i < out[0].length; i++) {
    const t = i / SR;
    const n = r() * 2 - 1;
    lp += 0.05 * (n - lp);
    lp2 += 0.008 * (n - lp2);
    // Cold drone and a muffled sparkler hiss all the way through.
    let v = 0.06 * Math.sin(2 * Math.PI * 49 * t) * Math.min(1, t * 8) + 0.08 * lp + 0.5 * lp2;
    if (t >= HIT_S) {
      const d = t - HIT_S;
      const env = Math.min(1, d * 240) * Math.exp(-d * 1.6);
      const saw = (f: number) => 2 * ((f * d) % 1) - 1;
      // Minor seconds and a tritone: A2, Bb2, Eb3, plus a high glassy pair that fades fast.
      v += env * 0.14 * (saw(110) + saw(116.54) + saw(155.56) + 0.6 * saw(233.08));
      v += Math.exp(-d * 4) * 0.06 * (Math.sin(2 * Math.PI * 1760 * d) + Math.sin(2 * Math.PI * 1864.7 * d));
      // Sub drop from 72 Hz down to 34 Hz.
      const f = 34 + 38 * Math.exp(-d * 3);
      v += Math.min(1, d * 200) * Math.exp(-d * 1.2) * 0.55 * Math.sin(2 * Math.PI * f * d);
      // A breathy rush with the camera move.
      v += Math.exp(-d * 6) * 0.5 * lp;
    }
    // Slow breathing in the tail.
    if (t > 1.6) v += 0.12 * lp2 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 0.6 * (t - 1.6)));
    out[0][i] += v;
    out[1][i] += v * 0.96 + 0.04 * lp;
  }
  fadeEdges(out, 0.005, 0.38);
  return out;
}

function fadeEdges(out: Stereo, inS: number, outS: number) {
  const n = out[0].length;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const g = Math.min(1, t / inS, (n / SR - t) / outS);
    out[0][i] *= Math.max(0, g);
    out[1][i] *= Math.max(0, g);
  }
}

// ---------- video ----------

async function encode(name: string, src: string, seekS: number, seconds: number, vf: string, audio: Stereo, extra: string[] = []): Promise<string> {
  fs.mkdirSync(TMP, { recursive: true });
  const wavPath = path.join(TMP, `${name}.wav`);
  fs.writeFileSync(wavPath, wav(audio));
  const raw = path.join(TMP, `${name}-raw.mp4`);
  const res = await ffmpeg(
    [
      "-loglevel", "error", "-y",
      "-ss", String(seekS), "-t", String(seconds), "-i", src,
      "-i", wavPath,
      "-map", "0:v:0", "-map", "1:a:0",
      "-vf", vf,
      ...extra,
      "-c:v", "libx264", "-preset", "slow", "-crf", "21", "-pix_fmt", "yuv420p", "-profile:v", "high",
      "-c:a", "aac", "-b:a", "160k",
      "-t", String(seconds), "-movflags", "+faststart", raw,
    ],
    900_000,
  );
  if (res.code !== 0) throw new Error(`ffmpeg failed for ${name}: ${res.stderr.slice(-2000)}`);
  return raw;
}

/** Warm, gentle and clean: a touch of contrast and gold, a soft vignette, a fade in from black. */
function greetingFilter(): string {
  return [
    `scale=${W}:${H}:flags=lanczos`,
    "eq=contrast=1.06:saturation=1.06:gamma=1.02",
    "colorbalance=rm=0.03:bm=-0.03:rh=0.04:gh=0.01:bh=-0.04",
    "vignette=angle=PI/5",
    "fade=t=in:st=0:d=0.45",
    "format=yuv420p",
  ].join(",");
}

/**
 * Crop the 4096 x 2160 source to 9:16 around the mask, then: dim until HIT_S, the lunge (an ease-out zoom
 * from 1.0 to 1.5 in 0.45 s with a short decaying shake), a slow creep, and a fade to black. The grade is
 * cold and dark: low saturation, navy shadows, a vignette and fine grain. The sparkler stays the one warm
 * accent, like the red moon on the landing hero.
 */
function scareFilter(): string {
  const t = "(on/30)";
  const p = `clip((${t}-${HIT_S})/0.45,0,1)`;
  const z = `1+0.22*(1-pow(1-${p},3))+0.05*clip((${t}-${HIT_S + 0.45})/3.4,0,1)`;
  const shake = `if(gte(${t},${HIT_S}),min(12,(zoom-1)*90)*sin(on*2.1)*exp(-(${t}-${HIT_S})*5),0)`;
  // The point the lunge rushes toward: between the eye holes and the mouth of the mask.
  const focusX = 0.52;
  const focusY = 0.3;
  const b = `-0.16+0.19*clip((t-${HIT_S})/0.22,0,1)`;
  return [
    "crop=1216:2160:1660:0",
    "scale=1440:2560:flags=lanczos",
    `zoompan=z='${z}':x='${focusX}*(iw-iw/zoom)+${shake}':y='${focusY}*(ih-ih/zoom)':d=1:s=${W}x${H}:fps=30`,
    `eq=brightness='${b}':contrast=1.12:saturation=0.52:eval=frame`,
    "colorbalance=rs=-0.05:gs=0.0:bs=0.07:rm=-0.05:bm=0.02:rh=-0.01:bh=0.01",
    "curves=b='0/0.03 0.5/0.52 1/1'",
    "vignette=angle=PI/4",
    "noise=alls=5:allf=t",
    `fade=t=out:st=${SCARE_S - 0.38}:d=0.38`,
    "format=yuv420p",
  ].join(",");
}

// ---------- main ----------

interface ClipPlan {
  slot: ClipSlot;
  file: string;
  label: string;
  build: () => Promise<string>;
}

async function main() {
  const greetingSrc = await ensureSource(GREETING_SRC);
  const scareSrc = await ensureSource(SCARE_SRC);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const plans: ClipPlan[] = [
    {
      slot: "greeting",
      file: "congrats-greeting.mp4",
      label: "Sparkler toast",
      build: () => encode("congrats-greeting", greetingSrc, GREETING_START_S, GREETING_S, greetingFilter(), greetingAudio(GREETING_S), ["-r", "25"]),
    },
    {
      slot: "scare",
      file: "congrats-scare.mp4",
      label: "The mask in the dark",
      build: () => encode("congrats-scare", scareSrc, SCARE_START_S, SCARE_S, scareFilter(), scareAudio(SCARE_S)),
    },
  ];

  const manifestPath = path.join(ROOT, "templates", "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
    templates: Array<{ id: string; occasion: string; kind: string; license: string; greeting?: unknown; scare?: unknown }>;
  };
  const fresh: Partial<Record<ClipSlot, Record<string, unknown>>> = {};
  for (const plan of plans) {
    const raw = await plan.build();
    const out = path.join(OUT_DIR, plan.file);
    const res = await processClip(raw, out, plan.slot);
    if (!res.hasAudio || res.audioSilent) throw new Error(`${plan.file}: the sound track did not pass the audio limits (${res.notes.join("; ")}).`);
    fresh[plan.slot] = {
      label: plan.label,
      file: `public/templates/${plan.file}`,
      src: `/templates/${plan.file}`,
      durationMs: res.probe.durationMs,
      hasAudio: res.hasAudio,
      integratedLufs: res.output?.integratedLufs ?? null,
      truePeakDbtp: res.output?.truePeakDbtp ?? null,
      shortTermMaxLufs: res.output?.shortTermMaxLufs ?? null,
      momentaryMaxLufs: res.output?.momentaryMaxLufs ?? null,
    };
    console.log(`${plan.slot}: ${plan.file} ${res.probe.durationMs} ms, ${(res.probe.sizeBytes / 1024).toFixed(0)} KB, gain ${res.appliedGainDb.toFixed(1)} dB`);
    console.log("  before", res.input);
    console.log("  after ", res.output);
  }

  const license = `Footage: Pexels License (${GREETING_SRC.page} and ${SCARE_SRC.page}), cropped, trimmed and graded. Sound: MIT (original, generated by scripts/build-congrats-clips.ts)`;
  for (const entry of manifest.templates) {
    if (entry.occasion !== "congrats" || entry.kind !== "video") continue;
    entry.greeting = fresh.greeting;
    if (entry.id.endsWith("dread")) entry.scare = fresh.scare;
    entry.license = license;
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log("Updated the Congrats entries in templates/manifest.json. Now run: npm run check:templates");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
