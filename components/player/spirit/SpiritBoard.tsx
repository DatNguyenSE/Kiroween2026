"use client";

/**
 * SpiritBoard: the Dread gate before the letter opens (rituals-contract.md, "Spirit board sprint").
 *
 *   <SpiritBoard word="MIA" clue="Spell the name of the one who sent this." reduced={false}
 *                sfx={(name) => sfx.play(name)} sfxLoop={optional} onResult={(r) => ...} />
 *
 * The recipient spells `word` with a heavy wooden planchette on an old board, by any of three inputs:
 *   - drag the planchette (pointer capture, a weighted spring with friction) and rest its glass eye on a
 *     letter for SPIRIT.dwellMs;
 *   - tap or click a letter button (the planchette glides there);
 *   - type the letter (a visually hidden text input, focused on mount on devices with a fine pointer).
 * The board is possessed: every SPIRIT.driftEveryMs after the first move it pulls the planchette toward a
 * wrong letter for about 1.6 s (the user has to resist), whispers rise with each right letter, the flames
 * lean toward the planchette and the heartbeat speeds up.
 *
 * A wrong letter: data-state="wrong", the planchette slams onto it, the candles die (sfx "candleout"), and
 * onResult("wrong") fires in the same handler, so the Player can start its silence and scare inside the
 * user's gesture. The whole word: data-state="right", the planchette slides to GOODBYE, then
 * onResult("right"). onResult fires once.
 *
 * Sounds used through `sfx(name)`: "scrape" (while the planchette moves, at most every 650 ms), "knock"
 * (each selection), "whisper" (each right letter and each drift), "heartbeat" (repeating, faster as the word
 * fills), "candleout" (a wrong letter). When `sfxLoop(name)` is given, "whisper" and "heartbeat" run as
 * loops instead and receive `setLevel(0..1)` as the word fills; the one-shots above still play.
 *
 * Reduced motion: no drift, no spring or glide (the planchette jumps), opacity-only feedback.
 * Flashing: the candle flare is one soft swell per selection, at most one every 400 ms (under 3 per second).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { SPIRIT } from "@/lib/config";
import { BoardFace } from "./BoardFace";
import { candleOverhang, glyphOf, letterAt, pickLayout, wrongNear, type BoardLayout, type Spot } from "./layout";
import "@fontsource/im-fell-english/400-italic.css";
import "./spirit.css";


const DRIFT_MS = 1600;
const LENS_ZOOM = 1.75;
const STRIP_H = 64;
const FLARE_GAP_MS = 400;
const SCRAPE_GAP_MS = 650;

export type SpiritResult = "right" | "wrong";
export type SpiritState = "asking" | "drifting" | "right" | "wrong";

/** A running loop from the Player's sound engine. */
export interface SpiritLoop {
  stop(): void;
  /** 0 when the board appears, 1 on the last letter. */
  setLevel?(level: number): void;
}

export interface SpiritBoardProps {
  word: string;
  clue: string;
  reduced: boolean;
  sfx?: (name: string) => void;
  /** Optional loop support for "whisper" and "heartbeat". */
  sfxLoop?: (name: string) => SpiritLoop | null;
  onResult: (result: SpiritResult) => void;
}

type Mode = "rest" | "drag" | "glide" | "slam" | "goodbye";

interface Drift {
  start: number;
  toward: Spot;
  strength: number;
}

/** A–Z only, uppercase. The server already normalizes; this keeps the board safe with any input. */
export function normalizeSpiritWord(word: string): string {
  return word
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
}

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

export function SpiritBoard({ word, clue, reduced, sfx, sfxLoop, onResult }: SpiritBoardProps) {
  const target = useMemo(() => normalizeSpiritWord(word) || "BOO", [word]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [state, setState] = useState<SpiritState>("asking");
  const [progress, setProgress] = useState(0);
  const [flare, setFlare] = useState(0);
  const [lifted, setLifted] = useState(false);
  const [message, setMessage] = useState("");
  const [wrongAt, setWrongAt] = useState<string | null>(null);
  /** The wrong letter the board is pulling toward: it smolders while the pull lasts. */
  const [pullAt, setPullAt] = useState<string | null>(null);

  const layout: BoardLayout = pickLayout(size.w, size.h);
  const boardW = useMemo(() => {
    // The wide layout stands its candles on the table beside the board: leave room for them.
    const over = candleOverhang(layout) * 2;
    const avail = size.w > 0 ? Math.min(((size.w - 12) * 1000) / (1000 + over), 1000) : 340;
    if (size.h <= 0) return avail;
    return Math.max(240, Math.min(avail, ((size.h - STRIP_H - 28) * 1000) / layout.h));
  }, [size, layout]);
  const scale = boardW / 1000;
  const boardH = layout.h * scale;
  const pw = layout.planchetteW * scale;
  const lensR = pw * 0.2;

  const rootRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const planchetteRef = useRef<HTMLDivElement>(null);
  const lensRef = useRef<HTMLDivElement>(null);
  const typeRef = useRef<HTMLInputElement>(null);

  // Live simulation state, read and written by the frame loop and the handlers (never during render).
  const sim = useRef({
    pos: { x: 0, y: 0 },
    vel: { x: 0, y: 0 },
    target: { x: 0, y: 0 },
    mode: "rest" as Mode,
    grab: { x: 0, y: 0 },
    pointer: -1,
    drift: null as Drift | null,
    awake: false,
    dwell: { ch: "", ms: 0 },
    lock: null as { ch: string; ms: number } | null,
    lastScrape: 0,
    lastFlare: -1e9,
    progress: 0,
    done: false,
    sent: false,
    placed: false,
    /** The board moved the planchette by itself since the recipient last held it. */
    crept: false,
  });
  const layoutRef = useRef(layout);
  const scaleRef = useRef(scale);
  const props = useRef({ sfx, onResult, reduced, target });
  useEffect(() => {
    props.current = { sfx, onResult, reduced, target };
    scaleRef.current = scale;
    // A layout switch keeps the planchette on the same letter region: map it to the new start.
    if (layoutRef.current !== layout) {
      const s = sim.current;
      layoutRef.current = layout;
      if (!s.done) {
        s.pos = { ...layout.start };
        s.target = { ...layout.start };
        s.vel = { x: 0, y: 0 };
      }
    }
  });

  // Measure the space the Player gives us.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const measure = () => setSize((p) => (Math.abs(p.w - el.clientWidth) < 1 && Math.abs(p.h - el.clientHeight) < 1 ? p : { w: el.clientWidth, h: el.clientHeight }));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keyboard users type the letters; touch devices are not handed a keyboard they did not ask for.
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) typeRef.current?.focus({ preventScroll: true });
  }, []);

  const send = useCallback((r: SpiritResult) => {
    const s = sim.current;
    if (s.sent) return;
    s.sent = true;
    props.current.onResult(r);
  }, []);

  const select = useCallback(
    (ch: string, how: "dwell" | "tap" | "type") => {
      const s = sim.current;
      if (s.done) return;
      const lay = layoutRef.current;
      const g = glyphOf(lay, ch);
      if (!g) return;
      const { sfx: play, reduced: red, target: wordNow } = props.current;
      s.awake = true;
      s.lock = { ch, ms: 0 };
      s.dwell = { ch: "", ms: 0 };
      s.drift = null;
      setPullAt(null);
      if (how !== "dwell") {
        s.crept = false;
        s.target = { x: g.x, y: g.y };
        s.mode = "glide";
        if (red) s.pos = { x: g.x, y: g.y };
      }
      play?.("knock");
      const expected = wordNow[s.progress];
      if (ch !== expected) {
        s.done = true;
        s.mode = "slam";
        s.target = { x: g.x, y: g.y };
        if (!red) {
          // The board yanks it the last stretch.
          s.vel = { x: (g.x - s.pos.x) * 0.5, y: (g.y - s.pos.y) * 0.5 };
        } else s.pos = { x: g.x, y: g.y };
        play?.("candleout");
        setWrongAt(ch);
        setState("wrong");
        setMessage(`${ch}. The candles went out.`);
        send("wrong");
        return;
      }
      s.progress += 1;
      setProgress(s.progress);
      const now = performance.now();
      if (now - s.lastFlare > FLARE_GAP_MS) {
        s.lastFlare = now;
        setFlare((n) => n + 1);
      }
      play?.("whisper");
      if (s.progress >= wordNow.length) {
        s.done = true;
        setState("right");
        setMessage(`${wordNow}. The spirits say goodbye.`);
        window.setTimeout(
          () => {
            s.mode = "goodbye";
            s.target = { ...layoutRef.current.goodbye };
            if (props.current.reduced) s.pos = { ...s.target };
            else props.current.sfx?.("scrape");
          },
          red ? 200 : 550,
        );
        // The frame loop sends on arrival; this is the fallback.
        window.setTimeout(() => send("right"), red ? 900 : 2600);
      } else {
        setState("asking");
        setMessage(`${ch}. ${s.progress} of ${wordNow.length}.`);
      }
    },
    [send],
  );

  // The frame loop: weight, friction, the possession, dwell selection and the candle lean.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const s = sim.current;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      const lay = layoutRef.current;
      if (!s.placed) {
        s.pos = { ...lay.start };
        s.target = { ...lay.start };
        s.placed = true;
      }
      const dt = Math.min(50, t - last);
      last = t;
      const f = dt / 16.67;
      const red = props.current.reduced;

      let tx = s.target.x;
      let ty = s.target.y;
      const d = s.drift;
      let tremble = 0;
      if (d && !s.done) {
        const k = (t - d.start) / DRIFT_MS;
        if (k >= 1) {
          s.drift = null;
          setPullAt(null);
          // Where the board left it, it stays; a held planchette goes back to the hand.
          if (s.mode !== "drag") {
            s.target = { ...s.pos };
            s.crept = true;
          }
          setState((st) => (st === "drifting" ? "asking" : st));
        } else {
          const pull = smooth(k / 0.35) * (1 - smooth((k - 0.82) / 0.18)) * d.strength;
          tx += (d.toward.x - tx) * pull;
          ty += (d.toward.y - ty) * pull;
          tremble = pull;
        }
      }

      if (red) {
        s.pos = { x: tx, y: ty };
        s.vel = { x: 0, y: 0 };
      } else {
        const stiff = s.mode === "slam" ? 0.4 : s.mode === "drag" ? 0.15 : s.mode === "goodbye" ? 0.035 : s.mode === "glide" ? 0.07 : 0.09;
        const damp = s.mode === "slam" ? 0.6 : s.mode === "goodbye" ? 0.86 : s.mode === "drag" ? 0.72 : 0.8;
        s.vel.x = (s.vel.x + (tx - s.pos.x) * stiff * f) * Math.pow(damp, f);
        s.vel.y = (s.vel.y + (ty - s.pos.y) * stiff * f) * Math.pow(damp, f);
        s.pos.x += s.vel.x * f;
        s.pos.y += s.vel.y * f;
      }
      const speed = Math.hypot(s.vel.x, s.vel.y);
      const dist = Math.hypot(s.target.x - s.pos.x, s.target.y - s.pos.y);
      if (s.mode === "glide" && dist < 2 && speed < 0.4) s.mode = "rest";
      if (s.mode === "goodbye" && dist < 3 && speed < 0.5) send("right");

      // Draw: the lens center sits at (0.5, 0.62) of the planchette.
      const sc = scaleRef.current;
      const jx = tremble > 0 && !red ? Math.sin(t / 23) * 1.6 * tremble + Math.sin(t / 61) * 1.2 * tremble : 0;
      const jy = tremble > 0 && !red ? Math.cos(t / 29) * 1.4 * tremble : 0;
      const px = (s.pos.x + jx) * sc;
      const py = (s.pos.y + jy) * sc;
      const pwNow = lay.planchetteW * sc;
      const tilt = red ? 0 : Math.max(-9, Math.min(9, s.vel.x * 0.9));
      const pl = planchetteRef.current;
      if (pl) pl.style.transform = `translate3d(${(px - pwNow * 0.5).toFixed(1)}px, ${(py - pwNow * 0.62).toFixed(1)}px, 0) rotate(${tilt.toFixed(2)}deg)`;
      const lens = lensRef.current;
      if (lens) {
        const lr = pwNow * 0.2;
        lens.style.transform = `translate3d(${(lr - px * LENS_ZOOM).toFixed(1)}px, ${(lr - py * LENS_ZOOM).toFixed(1)}px, 0) scale(${LENS_ZOOM})`;
      }
      const root = rootRef.current;
      if (root) {
        const lean = (cx: number) => Math.max(-1, Math.min(1, (s.pos.x - cx) / 420));
        const amount = 10 + 16 * (s.progress / Math.max(1, props.current.target.length)) + 18 * tremble;
        root.style.setProperty("--lean-l", `${(lean(lay.candles.left.x) * amount + s.vel.x * 0.8).toFixed(2)}deg`);
        root.style.setProperty("--lean-r", `${(lean(lay.candles.right.x) * amount + s.vel.x * 0.8).toFixed(2)}deg`);
      }

      // The scrape of wood on wood.
      if (speed > 1.3 && t - s.lastScrape > SCRAPE_GAP_MS && s.mode !== "slam") {
        s.lastScrape = t;
        props.current.sfx?.("scrape");
      }

      // Dwell: resting the eye on a letter selects it. The letter just chosen needs a move away first,
      // or a longer rest, so a double letter can still be spelled.
      // Only the recipient's hand selects by resting: a held planchette, or one they let go of. Where the
      // board crept by itself, nothing is chosen until they take hold again.
      if (!s.done && (s.mode === "drag" || (s.mode === "rest" && !s.crept && !s.drift))) {
        const g = speed < 1.2 ? letterAt(lay, s.pos.x, s.pos.y) : null;
        if (s.lock) {
          const lg = glyphOf(lay, s.lock.ch);
          if (!lg || Math.hypot(lg.x - s.pos.x, lg.y - s.pos.y) > lay.selectR * 1.3) s.lock = null;
          else if (g?.ch === s.lock.ch) s.lock.ms += dt;
        }
        const blocked = s.lock && g?.ch === s.lock.ch && s.lock.ms < SPIRIT.dwellMs * 1.5;
        if (g && !blocked) {
          s.dwell = s.dwell.ch === g.ch ? { ch: g.ch, ms: s.dwell.ms + dt } : { ch: g.ch, ms: 0 };
          if (s.dwell.ms >= SPIRIT.dwellMs) select(g.ch, "dwell");
        } else s.dwell = { ch: "", ms: 0 };
        if (root) root.style.setProperty("--dwell", (s.dwell.ch ? Math.min(1, s.dwell.ms / SPIRIT.dwellMs) : 0).toFixed(3));
      } else if (root) root.style.setProperty("--dwell", "0");
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [select, send]);

  // The possession: after the first move, every SPIRIT.driftEveryMs the board pulls toward a wrong letter.
  useEffect(() => {
    if (reduced) return;
    const s = sim.current;
    const id = window.setInterval(() => {
      if (s.done || !s.awake || s.drift) return;
      const lay = layoutRef.current;
      const right = props.current.target[s.progress] ?? "";
      const near = wrongNear(lay, s.pos.x, s.pos.y, right, 4);
      const toward = near[Math.floor(Math.random() * Math.min(3, near.length))];
      if (!toward) return;
      s.drift = { start: performance.now(), toward: { x: toward.x, y: toward.y }, strength: s.mode === "drag" ? 0.5 : 0.4 };
      setPullAt(toward.ch);
      setState((st) => (st === "asking" ? "drifting" : st));
      props.current.sfx?.("whisper");
    }, SPIRIT.driftEveryMs);
    return () => window.clearInterval(id);
  }, [reduced]);

  // The heartbeat, faster as the word fills; loops when the Player offers them.
  const loopsRef = useRef<{ whisper: SpiritLoop | null; heart: SpiritLoop | null } | null>(null);
  useEffect(() => {
    if (!sfxLoop) return;
    const loops = { whisper: sfxLoop("whisper"), heart: sfxLoop("heartbeat") };
    loopsRef.current = loops;
    return () => {
      loops.whisper?.stop();
      loops.heart?.stop();
      loopsRef.current = null;
    };
  }, [sfxLoop]);
  useEffect(() => {
    const loops = loopsRef.current;
    const level = progress / target.length;
    loops?.whisper?.setLevel?.(level);
    loops?.heart?.setLevel?.(level);
    if (state === "wrong" || state === "right") {
      loops?.whisper?.stop();
      loops?.heart?.stop();
    }
  }, [progress, state, target.length]);
  useEffect(() => {
    if (sfxLoop || state === "wrong" || state === "right") return;
    const s = sim.current;
    let timer = 0;
    const beat = () => {
      if (s.done) return;
      props.current.sfx?.("heartbeat");
      const level = s.progress / Math.max(1, props.current.target.length);
      timer = window.setTimeout(beat, 1250 - 650 * level - (s.drift ? 200 : 0));
    };
    timer = window.setTimeout(beat, 900);
    return () => window.clearTimeout(timer);
  }, [sfxLoop, state]);

  // Pointer: the planchette follows the hand under capture.
  const toBoard = (e: ReactPointerEvent) => {
    const r = boardRef.current?.getBoundingClientRect();
    if (!r) return { x: 0, y: 0 };
    return { x: (e.clientX - r.left) / scaleRef.current, y: (e.clientY - r.top) / scaleRef.current };
  };
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = sim.current;
    if (s.done || (e.pointerType === "mouse" && e.button !== 0)) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // The drag still works while the pointer stays on the planchette.
    }
    const p = toBoard(e);
    s.pointer = e.pointerId;
    s.grab = { x: p.x - s.pos.x, y: p.y - s.pos.y };
    s.target = { ...s.pos };
    s.mode = "drag";
    s.awake = true;
    s.crept = false;
    setLifted(true);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = sim.current;
    if (s.mode !== "drag" || e.pointerId !== s.pointer) return;
    const p = toBoard(e);
    const lay = layoutRef.current;
    s.target = {
      x: Math.max(40, Math.min(960, p.x - s.grab.x)),
      y: Math.max(40, Math.min(lay.h - 40, p.y - s.grab.y)),
    };
  };
  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = sim.current;
    if (e.pointerId !== s.pointer) return;
    s.pointer = -1;
    setLifted(false);
    if (s.mode !== "drag") return;
    s.mode = "rest";
    // Momentum carries it a little, then friction stops it.
    s.target = { x: s.pos.x + s.vel.x * 4, y: s.pos.y + s.vel.y * 4 };
  };

  const onType = (raw: string) => {
    const ch = raw.slice(-1).toUpperCase();
    if (/^[A-Z]$/.test(ch)) select(ch, "type");
  };

  const finished = state === "right" || state === "wrong";
  const dread = progress / target.length;
  const style = {
    "--dread": dread.toFixed(3),
    "--board-w": `${boardW}px`,
    "--board-h": `${boardH}px`,
    "--u": `${scale}px`,
  } as CSSProperties;
  const candle = (side: "left" | "right") => {
    const c = layout.candles[side];
    const h = layout.candles.height * scale;
    const w = h * 0.43;
    return (
      <div key={side} className={`spirit-candle spirit-candle-${side}`} style={{ left: c.x * scale - w / 2, top: c.y * scale - h, width: w, height: h }} aria-hidden="true">
        <span className="spirit-candle-glow" />
        <span className="spirit-smoke" />
        {/* eslint-disable-next-line @next/next/no-img-element -- a small decorative photo, sized by the board */}
        <img className="spirit-candle-wax" src="/photo/spirit/candle.webp" alt="" draggable={false} />
        <span className="spirit-wick" />
        <span className="spirit-flame-wrap">
          <span className="spirit-flame" key={flare} data-flare={flare > 0 || undefined} />
        </span>
      </div>
    );
  };
  const tall = layout.name === "tall";
  const markCh = wrongAt ?? pullAt;
  const markGlyph = markCh ? glyphOf(layout, markCh) : undefined;
  const mark = markGlyph ? (
    <span
      key={markGlyph.ch}
      className={wrongAt ? "spirit-mark" : "spirit-mark spirit-mark-pull"}
      aria-hidden="true"
      style={{ left: markGlyph.x * scale, top: markGlyph.y * scale, fontSize: layout.letterSize * scale, transform: `translate(-50%, -50%) rotate(${markGlyph.rot}deg)` }}
    >
      {markGlyph.ch}
    </span>
  ) : null;

  return (
    <div
      ref={rootRef}
      className={["spirit", `spirit-${layout.name}`, reduced && "spirit-reduced", lifted && "spirit-lifted"].filter(Boolean).join(" ")}
      data-testid="spirit-board"
      data-state={state}
      data-progress={progress}
      data-layout={layout.name}
      style={style}
    >
      <div className="spirit-table" aria-hidden="true" />
      <div className="spirit-stack">
        <div ref={boardRef} className="spirit-board" style={{ width: boardW, height: boardH }}>
          <div className={`spirit-wood ${tall ? "spirit-wood-tall" : ""}`} aria-hidden="true">
            <BoardFace layout={layout} className="spirit-face" />
            <span className="spirit-pool" />
          </div>
          {mark}
          {candle("left")}
          {candle("right")}

          <div className="spirit-clue-band" style={{ top: layout.clue.top * scale, height: layout.clue.height * scale }}>
            <p className="spirit-clue" data-testid="spirit-clue">
              {clue}
            </p>
            {/* On the smallest boards the rule would run into YES and NO: screen readers still get it. */}
            <p className={boardW < 320 ? "visually-hidden" : "spirit-rule"}>The letter opens only when the spirits spell the word.</p>
          </div>

          {layout.letters.map((g) => {
            const bw = Math.max(44, (tall ? 124 : 64) * scale);
            const bh = Math.max(44, (tall ? 150 : 78) * scale);
            return (
              <button
                key={g.ch}
                type="button"
                className="spirit-letter"
                data-testid={`spirit-letter-${g.ch}`}
                aria-label={`Letter ${g.ch}`}
                aria-disabled={finished || undefined}
                style={{ left: g.x * scale - bw / 2, top: g.y * scale - bh / 2, width: bw, height: bh, transform: `rotate(${g.rot}deg)` }}
                onClick={() => select(g.ch, "tap")}
              />
            );
          })}

          <div
            ref={planchetteRef}
            className="spirit-planchette"
            data-testid="planchette"
            aria-hidden="true"
            style={{ width: pw, height: pw * 1.2 }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={endDrag}
          >
            <svg className="spirit-planchette-body" viewBox="0 0 100 120" aria-hidden="true">
              <defs>
                <pattern id="spirit-plank" patternUnits="userSpaceOnUse" width="100" height="120">
                  <image href="/photo/spirit/planchette.webp" x="-10" y="-5" width="130" height="130" preserveAspectRatio="xMidYMid slice" />
                </pattern>
                <radialGradient id="spirit-plank-shade" cx="0.5" cy="0.4" r="0.7">
                  <stop offset="0.5" stopColor="#000" stopOpacity="0" />
                  <stop offset="1" stopColor="#000" stopOpacity="0.55" />
                </radialGradient>
              </defs>
              <path
                d="M50,3 C62,17 97,44 97,78 C97,104 77,119 56,113 C53,112 51,110 50,108 C49,110 47,112 44,113 C23,119 3,104 3,78 C3,44 38,17 50,3 Z"
                fill="url(#spirit-plank)"
              />
              <path
                d="M50,3 C62,17 97,44 97,78 C97,104 77,119 56,113 C53,112 51,110 50,108 C49,110 47,112 44,113 C23,119 3,104 3,78 C3,44 38,17 50,3 Z"
                fill="url(#spirit-plank-shade)"
                stroke="rgba(255, 210, 160, 0.28)"
                strokeWidth="1.2"
              />
              <path d="M50,12 C60,24 88,48 88,77" fill="none" stroke="rgba(255, 225, 190, 0.18)" strokeWidth="1.4" strokeLinecap="round" />
              <circle cx="50" cy="62" r="23.5" fill="#1b0f08" />
              <circle cx="50" cy="62" r="22.4" fill="none" stroke="#a07a45" strokeWidth="2.2" />
              <circle cx="50" cy="62" r="20.8" fill="none" stroke="#3a2512" strokeWidth="1" />
              <g fill="#2a170b" fillOpacity="0.85">
                <path d="M50,92 l3,5 l-3,5 l-3,-5 z" />
                <path d="M50,26 l2.4,4 l-2.4,4 l-2.4,-4 z" />
              </g>
            </svg>
            <div className="spirit-lens" style={{ width: lensR * 2, height: lensR * 2, left: pw * 0.5 - lensR, top: pw * 0.62 - lensR }}>
              <div ref={lensRef} className="spirit-lens-view" style={{ width: boardW, height: boardH }}>
                <div className={`spirit-wood ${tall ? "spirit-wood-tall" : ""}`}>
                  <BoardFace layout={layout} className="spirit-face" />
                </div>
                {mark}
              </div>
              <span className="spirit-lens-dwell" />
              <span className="spirit-lens-glint" />
            </div>
          </div>
        </div>

        <div className="spirit-strip" style={{ width: Math.min(boardW * 0.86, 520) }}>
          <p className="spirit-spelled" data-testid="spirit-spelled">
            {[...target].map((ch, i) =>
              i < progress ? (
                <span key={i} className="spirit-got">
                  {ch}
                </span>
              ) : (
                <span key={i} className="spirit-slot" aria-hidden="true" />
              ),
            )}
          </p>
        </div>
      </div>

      <label className="visually-hidden" htmlFor="spirit-type">
        Type a letter to move the planchette
      </label>
      <input
        ref={typeRef}
        id="spirit-type"
        className="visually-hidden"
        data-testid="spirit-type"
        type="text"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={2}
        value=""
        disabled={finished}
        onKeyDown={(e) => {
          if (e.key.length === 1 && /[a-z]/i.test(e.key)) {
            e.preventDefault();
            onType(e.key);
          }
        }}
        onChange={(e) => onType(e.target.value)}
      />
      <p className="visually-hidden" role="status" aria-live="polite">
        {message}
      </p>
    </div>
  );
}

export default SpiritBoard;
