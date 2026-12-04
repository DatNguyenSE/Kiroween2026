"use client";

/**
 * Short sound effects for the Player (Requirement 39.2): the envelope opening, the card flying in, the
 * burn and the card jumpscare. The Ritual sounds (Requirement 41.16): the gift paper tearing, one knock
 * on the door (played once per knock), the door creaking open, the party popper, the reward chime and the
 * popper fizzling. The spirit board and Hand_Scare sounds: whispers and a heartbeat (both loopable), the
 * planchette scraping, a candle snuffed, the hand crawling, the palm slamming the glass and a shriek. The
 * gift box sounds: nails scratching and a thud inside the box, the box rattling, the lock clicking, the
 * lid lifting and the wrapping paper peeling away. The carton greeting card lifted and turned over, and the
 * low boom of "Summon the demon".
 * Files come from `npm run sfx:generate` and are measured there against the Peak_Cap and the
 * Short_Term_Limit.
 *
 * One AudioContext is created and resumed inside the Open Letter tap, so later effects can play without
 * another gesture (iOS). Mute silences every effect and every loop through one master gain.
 */
export type SfxName =
  | "open"
  | "whoosh"
  | "burn"
  | "sting"
  | "tear"
  | "knock"
  | "creak"
  | "pop"
  | "chime"
  | "fizzle"
  | "whisper"
  | "heartbeat"
  | "scrape"
  | "candleout"
  | "crawl"
  | "slam"
  | "scream"
  | "scratch"
  | "thud"
  | "rattle"
  | "lockclick"
  | "lidlift"
  | "paperpeel"
  | "cardlift"
  | "cardflip"
  | "summon"
  | "giftopen"
  | "wishboom";
const FILES: Record<SfxName, string> = {
  open: "/sfx/open.m4a",
  whoosh: "/sfx/whoosh.m4a",
  burn: "/sfx/burn.m4a",
  sting: "/sfx/sting.m4a",
  tear: "/sfx/tear.m4a",
  knock: "/sfx/knock.m4a",
  creak: "/sfx/creak.m4a",
  pop: "/sfx/pop.m4a",
  chime: "/sfx/chime.m4a",
  fizzle: "/sfx/fizzle.m4a",
  whisper: "/sfx/whisper.m4a",
  heartbeat: "/sfx/heartbeat.m4a",
  scrape: "/sfx/scrape.m4a",
  candleout: "/sfx/candleout.m4a",
  crawl: "/sfx/crawl.m4a",
  slam: "/sfx/slam.m4a",
  scream: "/sfx/scream.m4a",
  scratch: "/sfx/scratch.m4a",
  thud: "/sfx/thud.m4a",
  rattle: "/sfx/rattle.m4a",
  lockclick: "/sfx/lockclick.m4a",
  lidlift: "/sfx/lidlift.m4a",
  paperpeel: "/sfx/paperpeel.m4a",
  cardlift: "/sfx/cardlift.m4a",
  cardflip: "/sfx/cardflip.m4a",
  summon: "/sfx/summon.m4a",
  giftopen: "/sfx/giftopen.m4a",
  wishboom: "/sfx/wishboom.m4a",
};

export function isSfxName(name: string): name is SfxName {
  return Object.prototype.hasOwnProperty.call(FILES, name);
}

/** A running loop. Matches `SpiritLoop` in components/player/spirit/SpiritBoard.tsx. */
export interface SfxLoop {
  /** Fades out over `fadeMs` (default 250) and stops. Safe to call more than once. */
  stop(fadeMs?: number): void;
  /** 0 is silent, 1 is the file's full level. Ramped, so changes never click. */
  setLevel(level: number): void;
}

export interface Sfx {
  /** Call inside the user gesture. Safe to call more than once. */
  unlock(): void;
  play(name: SfxName): void;
  /** Starts `name` looping through the master gain (mute applies). Starts once the file is decoded. */
  loop(name: SfxName, level?: number): SfxLoop;
  setMuted(muted: boolean): void;
  close(): void;
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

export function createSfx(): Sfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let muted = false;
  const buffers = new Map<SfxName, Promise<AudioBuffer | null>>();
  const loops = new Set<SfxLoop>();
  // Effects asked for before their file is decoded play once it is ready, if it is still timely.
  const load = (name: SfxName) => {
    if (!ctx) return Promise.resolve(null);
    if (!buffers.has(name)) {
      const c = ctx;
      buffers.set(
        name,
        fetch(FILES[name])
          .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("missing"))))
          .then((b) => new Promise<AudioBuffer>((res, rej) => c.decodeAudioData(b, res, rej)))
          .catch(() => null),
      );
    }
    return buffers.get(name)!;
  };
  return {
    unlock() {
      try {
        if (!ctx) {
          const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (!Ctx) return;
          ctx = new Ctx();
          master = ctx.createGain();
          master.gain.value = muted ? 0 : 1;
          master.connect(ctx.destination);
          (Object.keys(FILES) as SfxName[]).forEach(load);
        }
        void ctx.resume();
      } catch {
        ctx = null;
      }
    },
    play(name) {
      const asked = performance.now();
      void load(name).then((buf) => {
        if (!buf || !ctx || !master) return;
        // A late effect would land out of sync with the picture; drop it.
        if (performance.now() - asked > 400) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(master);
        src.start();
      });
    },
    loop(name, level = 1) {
      let target = clamp01(level);
      let stopped = false;
      let src: AudioBufferSourceNode | null = null;
      let gain: GainNode | null = null;
      const handle: SfxLoop = {
        setLevel(l) {
          target = clamp01(l);
          if (gain && ctx) gain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
        },
        stop(fadeMs = 250) {
          if (stopped) return;
          stopped = true;
          loops.delete(handle);
          if (!src || !gain || !ctx) return;
          const s = src;
          const end = ctx.currentTime + Math.max(0, fadeMs) / 1000;
          gain.gain.cancelScheduledValues(ctx.currentTime);
          gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
          gain.gain.linearRampToValueAtTime(0, end);
          try {
            s.stop(end + 0.02);
          } catch {
            /* already stopped */
          }
        },
      };
      loops.add(handle);
      void load(name).then((buf) => {
        if (stopped || !buf || !ctx || !master) return;
        gain = ctx.createGain();
        gain.gain.value = 0;
        gain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
        gain.connect(master);
        src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.connect(gain);
        src.onended = () => gain?.disconnect();
        src.start();
      });
      return handle;
    },
    setMuted(m) {
      muted = m;
      if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.02);
    },
    close() {
      for (const l of [...loops]) l.stop(0);
      void ctx?.close();
      ctx = null;
      master = null;
    },
  };
}
