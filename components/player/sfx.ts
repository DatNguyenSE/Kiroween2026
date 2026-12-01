"use client";

/**
 * Short sound effects for the Player (Requirement 39.2): the envelope opening, the card flying in, the
 * burn and the card jumpscare. The Ritual sounds (Requirement 41.16): the gift paper tearing, one knock
 * on the door (played once per knock), the door creaking open, the party popper, the reward chime and the
 * popper fizzling. Files come from `npm run sfx:generate` and are measured there against the Peak_Cap and
 * the Short_Term_Limit; every Ritual sound is under 3 s.
 *
 * One AudioContext is created and resumed inside the Open Letter tap, so later effects can play without
 * another gesture (iOS). Mute silences every effect through one master gain.
 */
export type SfxName = "open" | "whoosh" | "burn" | "sting" | "tear" | "knock" | "creak" | "pop" | "chime" | "fizzle";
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
};

export interface Sfx {
  /** Call inside the user gesture. Safe to call more than once. */
  unlock(): void;
  play(name: SfxName): void;
  setMuted(muted: boolean): void;
  close(): void;
}

export function createSfx(): Sfx {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let muted = false;
  const buffers = new Map<SfxName, Promise<AudioBuffer | null>>();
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
    setMuted(m) {
      muted = m;
      if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.02);
    },
    close() {
      void ctx?.close();
      ctx = null;
    },
  };
}
