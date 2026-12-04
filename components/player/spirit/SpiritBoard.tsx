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
 * Lives (gift box sprint): every wrong letter increments `data-misses` and calls onMiss(misses). Before the
 * `lives`-th miss (default 3) the letter is refused: the glass eye glows red, the planchette is shoved back
 * off it, the letters already spelled stay, and each miss makes the pulls sooner and stronger and the
 * whispers louder. The `lives`-th wrong letter: data-state="wrong", the planchette slams onto it, the
 * candles die (sfx "candleout"), and onResult("wrong") fires in the same handler, so the Player can start
 * its silence and scare inside the user's gesture. `lives={1}` is the old one-strike board. The whole word:
 * data-state="right", the planchette slides to GOODBYE, then onResult("right"). onResult fires once.
 *
 * variant="lid": no table, candles or smoke; the board fills its parent, carved and burned into the dark
 * wood of a gift box lid seen from above (lidLayout: four arcs, the spelled letters in a groove at the
 * bottom). It reads `--box-light` from an ancestor for its brightness.
 *
 * Sounds used through `sfx(name)`: "scrape" (while the planchette moves, at most every 650 ms), "knock"
 * (each selection), "whisper" (each right letter and each drift), "heartbeat" (repeating, faster as the word
 * fills), "candleout" (a wrong letter). When `sfxLoop(name)` is given, "whisper" and "heartbeat" run as
 * loops instead and receive `setLevel(0..1)` as the word fills; the one-shots above still play.
 *
 * entry="after-demon" (wooden box sprint, "the lying demon"): the board does not judge letters. Phase
 * `demon` first (root data-phase="demon"): the planchette is possessed and spells `demonWord` REVERSED by
 * itself (DEMON_STEP_MS per letter: an eased glide with a slight overshoot and a tremble, a knock and a
 * whisper on arrival, the letter under the eye glows, the candles lean toward it). The demon's letters
 * stay in a faint line ("The spirit spells: D O P") as the lie, and two blood-ink hints read "Don't trust
 * the demon." and "The opposite of a lie is the truth.". The recipient cannot move the planchette or enter
 * letters, and the strip is blurred under a small lock. Then phase `entry`: the strip unblurs, the
 * planchette returns to the start, and the recipient enters exactly N letters (N = word length; tap, drag
 * and rest, or type; Backspace and "Clear" fix letters). Wrong letters are accepted. After the N-th letter
 * onEntered(value) fires once (inside the tap or key handler). The drift is off during the demon and gentle
 * during entry (it pulls toward the demon's letter for that position). onResult is never called.
 *
 * entry="spell" (carton box sprint): no demon, no demon line and no blood hints. The clue sits at the top as
 * on the table board. The recipient enters exactly N letters (tap, drag and rest, or type), unjudged, with
 * Backspace and "Clear" before the N-th; then onEntered(value) fires once. Only while the recipient holds the
 * planchette does the spirit pull it gently toward a nearby letter that is not in the word (a resistance the
 * hand easily overcomes; it never moves a planchette nobody holds and never selects a letter by itself).
 * Releasing it without a tap selection glides it back to its start spot (HOME_MS, eased, with a scrape);
 * only a held planchette selects by resting. The board brings no table, candles or smoke: it lies tilted
 * (TABLE_TILT_DEG) on the room's table behind it, and pointer input undoes that perspective. onResult is
 * never called.
 *
 * entry="spell" with `liar` (the carton Dread board, "the lying demon"): as spell, plus the demon. Phase `demon`
 * first (data-phase="demon"): the planchette spells the word REVERSED by itself, exactly as in after-demon,
 * while nothing can be entered. There is no demon line; the two hints ("Don't trust the demon." and "The
 * opposite of a lie is the truth.") are written on the wall above the box by CartonScene. Then phase
 * `entry`: a held planchette is tugged toward the demon's letter for the current position (capped at
 * HELD_PULL_MAX of a letter, and never while the hand rests on a letter), and after a random gap
 * (LURE_EVERY_MS) a planchette nobody holds slides by itself to that letter, rests on it trembling, and slides
 * back to its start. The lure never selects a letter; grabbing, tapping or typing cancels it.
 *
 * Reduced motion: no drift, no lure, no spring or glide (the planchette jumps), opacity-only feedback.
 * Flashing: the candle flare is one soft swell per selection, at most one every 400 ms (under 3 per second).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { SPIDER, SPIRIT } from "@/lib/config";
import { BoardFace } from "./BoardFace";
import { candleOverhang, glyphOf, letterAt, lidLayout, pickLayout, wrongNear, type BoardLayout, type Spot } from "./layout";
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
  /** Wrong letters allowed: the `lives`-th wrong letter ends the board with "wrong". Default 3; 1 = the old one-strike board. */
  lives?: number;
  /** Every wrong letter, including the last one (called before onResult). `misses` counts from 1. */
  onMiss?: (misses: number) => void;
  /** "table": the board on a candlelit table (default). "lid": only the board, burned into a gift box lid; fills its parent. */
  variant?: "table" | "lid";
  /** The word the demon spells REVERSED in the `after-demon` entry (defaults to `word`). */
  demonWord?: string;
  /** "free" (default): spell and be judged letter by letter. "after-demon": the demon spells first, then N letters are entered unjudged. */
  entry?: "free" | "after-demon" | "spell";
  /** after-demon and spell: fires once with the N entered letters. */
  onEntered?: (value: string) => void;
  /** spell only: the demon spells the word reversed first, the blood hints show, and the planchette is lured to its lie. */
  liar?: boolean;
}

type Mode = "rest" | "drag" | "glide" | "slam" | "goodbye" | "shove" | "demon" | "home";
export type SpiritPhase = "demon" | "entry";

/** The demon: wait before the first letter, time per letter (glide + hold), glide share, hold after the last. */
const DEMON_LEAD_MS = 700;
const DEMON_STEP_MS = 900;
const DEMON_GLIDE_MS = 620;
const DEMON_TAIL_MS = 800;

/** Spell: a released planchette glides back to its start spot in this time. */
const HOME_MS = 520;
/** Spell: the board lies on the room's table, its far edge tilted away (degrees), seen from this far (board widths). */
/** Screens that get the light board (the phone layout of the landing uses the same breakpoint). */
const LITE_QUERY = "(max-width: 820px)";
const TABLE_TILT_DEG = 22;
const TABLE_PERSPECTIVE = 2.4;
/** Spell: how hard the ghost pulls a held planchette toward a wrong letter (share of the distance). */
const HELD_PULL = 0.2;
/** Spell: the held pull moves the planchette at most this share of a letter's select radius. */
const HELD_PULL_MAX = 0.8;
/** Spell, held: resting this long selects; the eye catches letters within REACH x selectR and keeps the
 * letter it is resting on until HOLD x selectR, and a slow hand (under SLOW board units a frame) still rests. */
const SPELL_DWELL_MS = 550;
const SPELL_REACH = 1.3;
const SPELL_HOLD = 1.7;
const SPELL_SLOW = 2.4;
/** Liar: a planchette nobody holds is lured to the demon's letter after a random gap in this range (ms). */
const LURE_EVERY_MS = [4000, 6000] as const;
/** Liar: the lure's glide to the letter and its rest there, before it slides home. */
const LURE_GLIDE_MS = 900;
const LURE_HOLD_MS = 700;

interface Lure {
  from: Spot;
  to: Spot;
  ch: string;
  start: number;
  bend: number;
}
const lureGap = () => LURE_EVERY_MS[0] + Math.random() * (LURE_EVERY_MS[1] - LURE_EVERY_MS[0]);

interface DemonMove {
  from: Spot;
  to: Spot;
  start: number;
  /** Sideways bow of the path in board units (a hand never moves in a straight line). */
  bend: number;
}

const easeInOut = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

/** SPIRIT.lives in the contract; kept local until lib/config.ts has it. */
const DEFAULT_LIVES = 3;

interface Drift {
  start: number;
  toward: Spot;
  strength: number;
  /** The letter it pulls toward (spell: never selected by resting while the pull lasts). */
  ch: string;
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

export function SpiritBoard({
  word,
  clue,
  reduced,
  sfx,
  sfxLoop,
  onResult,
  lives: livesProp = DEFAULT_LIVES,
  onMiss,
  variant = "table",
  demonWord,
  entry = "free",
  onEntered,
  liar: liarProp = false,
}: SpiritBoardProps) {
  const target = useMemo(() => normalizeSpiritWord(word) || "BOO", [word]);
  const afterDemon = entry === "after-demon";
  const spell = entry === "spell";
  /** The carton board with the lying demon. */
  const liar = spell && liarProp;
  /** The demon spells its lie before the recipient may enter letters. */
  const demonFirst = afterDemon || liar;
  /** Letters are accepted as entered and judged by the Player, not the board. */
  const unjudged = afterDemon || spell;
  /** The demon's lie: the word reversed (POD -> DOP). */
  const lie = useMemo(() => [...(normalizeSpiritWord(demonWord ?? word) || target)].reverse().join(""), [demonWord, word, target]);
  const [phase, setPhase] = useState<SpiritPhase>(demonFirst ? "demon" : "entry");
  /** How many of the demon's letters have appeared, and the one it is resting on. */
  const [demonShown, setDemonShown] = useState(0);
  const [demonAt, setDemonAt] = useState<{ ch: string; n: number } | null>(null);
  const [entered, setEntered] = useState("");
  const lives = Math.max(1, Math.floor(livesProp) || 1);
  const isLid = variant === "lid";
  const [misses, setMisses] = useState(0);
  /** The letter the spirits just refused: it burns red for a moment, and the glass eye glows red. */
  const [reject, setReject] = useState<{ ch: string; n: number } | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [state, setState] = useState<SpiritState>("asking");
  const [progress, setProgress] = useState(0);
  const [flare, setFlare] = useState(0);
  const [lifted, setLifted] = useState(false);
  const [message, setMessage] = useState("");
  const [wrongAt, setWrongAt] = useState<string | null>(null);
  /** The wrong letter the board is pulling toward: it smolders while the pull lasts. */
  const [pullAt, setPullAt] = useState<string | null>(null);
  /** Phones: a lighter board (no per-glyph SVG filters, no second board in the glass eye, no blur on text).
   * The board only mounts after a tap, never during server rendering, so reading the media query here is safe. */
  const [lite, setLite] = useState(() => typeof window !== "undefined" && window.matchMedia(LITE_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(LITE_QUERY);
    const on = () => setLite(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  /** Room under the board for the demon's line, the blood-ink hints and the Clear control. */
  const extraH = afterDemon ? 128 : spell && isLid ? 52 : 0;
  const layout: BoardLayout = isLid ? lidLayout(size.w, size.h - extraH) : pickLayout(size.w, size.h - extraH);
  const boardW = useMemo(() => {
    if (isLid) {
      // The lid board fills the panel; a panel wider than square keeps the board square and centered.
      if (size.w <= 0) return 340;
      const s = Math.min(size.w / 1000, size.h > 0 ? (size.h - extraH) / layout.h : Infinity);
      return Math.max(200, 1000 * s);
    }
    // The wide layout stands its candles on the table beside the board: leave room for them.
    const over = spell ? 0 : candleOverhang(layout) * 2;
    const avail = size.w > 0 ? Math.min(((size.w - 12) * 1000) / (1000 + over), 1000) : 340;
    if (size.h <= 0) return avail;
    return Math.max(240, Math.min(avail, ((size.h - STRIP_H - 28 - extraH) * 1000) / layout.h));
  }, [size, layout, isLid, extraH, spell]);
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
    /** Where the current press started, in client pixels; `moved` once it passed the click slop. */
    down: { x: 0, y: 0, moved: false },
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
    /** Wrong letters so far. */
    misses: 0,
    /** When the last pull started (or the board appeared): the next pull waits for the drift interval. */
    lastDriftAt: 0,
    /** after-demon: who holds the planchette, the demon's current move, and the letters entered. */
    phase: (demonFirst ? "demon" : "entry") as SpiritPhase,
    demon: null as DemonMove | null,
    entered: "",
    /** Spell: the glide back to the start after a release. */
    home: null as { from: Spot; start: number } | null,
    /** Liar: the demon sliding a planchette nobody holds to its letter, and when the next lure may start. */
    lure: null as Lure | null,
    nextLureAt: Infinity,
  });
  /** The latest goHome, for the frame loop (it is redefined every render). */
  const goHomeRef = useRef<() => void>(() => undefined);
  const layoutRef = useRef(layout);
  const scaleRef = useRef(scale);
  const props = useRef({ sfx, onResult, onMiss, onEntered, reduced, target, lives, afterDemon, unjudged, spell, lie, liar });
  useEffect(() => {
    props.current = { sfx, onResult, onMiss, onEntered, reduced, target, lives, afterDemon, unjudged, spell, lie, liar };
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
      if (s.done || s.phase === "demon") return;
      const lay = layoutRef.current;
      const g = glyphOf(lay, ch);
      if (!g) return;
      const { sfx: play, reduced: red, target: wordNow } = props.current;
      s.awake = true;
      s.lock = { ch, ms: 0 };
      s.dwell = { ch: "", ms: 0 };
      s.drift = null;
      s.lure = null;
      s.nextLureAt = performance.now() + lureGap();
      setPullAt(null);
      if (how !== "dwell") {
        s.crept = false;
        s.target = { x: g.x, y: g.y };
        s.mode = "glide";
        if (red) s.pos = { x: g.x, y: g.y };
      }
      play?.("knock");
      if (props.current.unjudged) {
        // No judging: every letter goes into the strip, right or wrong.
        s.entered += ch;
        s.progress = s.entered.length;
        setEntered(s.entered);
        setProgress(s.progress);
        const now = performance.now();
        if (now - s.lastFlare > FLARE_GAP_MS) {
          s.lastFlare = now;
          setFlare((n) => n + 1);
        }
        play?.("whisper");
        if (s.entered.length >= wordNow.length) {
          s.done = true;
          setMessage(`${s.entered}. The board falls silent.`);
          if (!s.sent) {
            s.sent = true;
            props.current.onEntered?.(s.entered);
          }
        } else setMessage(`${ch}. ${s.entered.length} of ${wordNow.length}.`);
        return;
      }
      const expected = wordNow[s.progress];
      if (ch !== expected) {
        s.misses += 1;
        setMisses(s.misses);
        props.current.onMiss?.(s.misses);
        if (s.misses < props.current.lives) {
          // Refused: the eye glows red, the planchette is shoved back off the letter, the word so far stays.
          const gap = Math.hypot(s.pos.x - g.x, s.pos.y - g.y);
          const onLetter = gap <= lay.selectR * 1.2;
          const away = onLetter ? { x: lay.start.x - g.x, y: lay.start.y - g.y } : { x: s.pos.x - g.x, y: s.pos.y - g.y };
          const len = Math.hypot(away.x, away.y) || 1;
          const dir = len > 1 ? { x: away.x / len, y: away.y / len } : { x: 0, y: 1 };
          const push = lay.selectR * 2.6;
          s.target = {
            x: Math.max(60, Math.min(940, g.x + dir.x * push)),
            y: Math.max(60, Math.min(lay.h - 60, g.y + dir.y * push)),
          };
          if (red) s.pos = { ...s.target };
          else {
            // On the letter: thrown off it. Away from it: it lunges at the letter and is stopped short.
            s.vel = onLetter ? { x: dir.x * 26, y: dir.y * 26 } : { x: -dir.x * Math.min(40, gap * 0.12), y: -dir.y * Math.min(40, gap * 0.12) };
          }
          s.mode = "shove";
          // A held planchette is torn from the hand: take hold again to keep spelling.
          s.pointer = -1;
          setLifted(false);
          // Where it lands, nothing is chosen until the recipient takes hold, taps or types again.
          s.crept = true;
          s.lock = { ch, ms: 0 };
          // The spirits come back sooner, and angrier.
          s.lastDriftAt = performance.now() - SPIRIT.driftEveryMs * 0.45;
          play?.("scrape");
          play?.("whisper");
          setReject({ ch, n: s.misses });
          setState("asking");
          setMessage(`${ch}. The spirits refuse it. ${s.progress} of ${wordNow.length}.`);
          return;
        }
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

  /** after-demon: Backspace removes the last letter, Clear removes them all (only before the N-th). */
  const erase = useCallback((all: boolean) => {
    const s = sim.current;
    if (!props.current.unjudged || s.done || s.phase !== "entry" || !s.entered) return;
    s.entered = all ? "" : s.entered.slice(0, -1);
    s.progress = s.entered.length;
    s.lock = null;
    setEntered(s.entered);
    setProgress(s.progress);
    setMessage(all ? "Cleared." : `${s.entered.length} of ${props.current.target.length}.`);
    props.current.sfx?.("scrape");
  }, []);

  // The demon spells its lie: the reversed word, one letter every DEMON_STEP_MS, then hands over the board.
  useEffect(() => {
    if (!demonFirst) return;
    const s = sim.current;
    s.phase = "demon";
    s.mode = "demon";
    s.demon = null;
    // React state starts at phase "demon" with nothing shown; a replay remounts the board.
    const timers: number[] = [];
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    const letters = [...lie];
    letters.forEach((ch, i) => {
      const t0 = DEMON_LEAD_MS + i * DEMON_STEP_MS;
      at(t0, () => {
        const g = glyphOf(layoutRef.current, ch);
        if (!g) return;
        s.mode = "demon";
        s.demon = { from: { ...s.pos }, to: { x: g.x, y: g.y }, start: performance.now(), bend: (i % 2 ? -1 : 1) * (40 + 30 * Math.random()) };
        const pl = planchetteRef.current;
        if (props.current.reduced && pl) {
          // Reduced motion: no glide; the planchette fades out and appears on the letter.
          pl.style.transition = "opacity 0.25s ease-in";
          pl.style.opacity = "0";
          at(260, () => {
            pl.style.opacity = "1";
          });
        }
      });
      at(t0 + DEMON_GLIDE_MS, () => {
        setDemonShown(i + 1);
        setDemonAt({ ch, n: i });
        setFlare((n) => n + 1);
        props.current.sfx?.("knock");
        props.current.sfx?.("whisper");
      });
    });
    at(DEMON_LEAD_MS + letters.length * DEMON_STEP_MS + DEMON_TAIL_MS - (DEMON_STEP_MS - DEMON_GLIDE_MS), () => {
      // The demon lets go: the planchette slides back to the start and the board is the recipient's.
      s.demon = null;
      s.phase = "entry";
      s.mode = "glide";
      s.target = { ...layoutRef.current.start };
      if (props.current.reduced) s.pos = { ...s.target };
      s.vel = { x: 0, y: 0 };
      s.crept = true;
      s.lastDriftAt = performance.now();
      s.nextLureAt = performance.now() + lureGap();
      setDemonAt(null);
      setPhase("entry");
      setMessage(`The spirit spelled ${letters.join(" ")}. Now enter ${props.current.target.length} letters.`);
      if (window.matchMedia("(pointer: fine)").matches) typeRef.current?.focus({ preventScroll: true });
    });
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [demonFirst, lie]);

  // The frame loop: weight, friction, the possession, dwell selection and the candle lean.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const s = sim.current;
    /** The last values written to the DOM. */
    const drawn = { pl: "", lens: "", "--dwell": "", lensEl: null as HTMLDivElement | null };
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
      if (s.drift && props.current.spell && s.mode !== "drag") {
        // Spell: the ghost pulls only a held planchette.
        s.drift = null;
        setPullAt(null);
        setState((st) => (st === "drifting" ? "asking" : st));
      }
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
          let ox = (d.toward.x - tx) * pull;
          let oy = (d.toward.y - ty) * pull;
          if (props.current.spell) {
            // Spell: a tug the hand feels, never strong enough to drag the eye off the letter it rests on.
            const ol = Math.hypot(ox, oy);
            const cap = lay.selectR * HELD_PULL_MAX;
            if (ol > cap) {
              ox *= cap / ol;
              oy *= cap / ol;
            }
          }
          tx += ox;
          ty += oy;
          tremble = pull;
        }
      }

      const dm = s.demon;
      if (s.phase === "demon") {
        // Possessed: a scripted path, never the hand. An eased glide that bows sideways, overshoots a
        // little and settles, then a tremble while the eye rests on the letter.
        if (dm) {
          const k = Math.min(1, (t - dm.start) / DEMON_GLIDE_MS);
          if (red) {
            if (t - dm.start > 250) s.pos = { ...dm.to };
            s.vel = { x: 0, y: 0 };
          } else {
            const dx = dm.to.x - dm.from.x;
            const dy = dm.to.y - dm.from.y;
            const len = Math.hypot(dx, dy) || 1;
            const over = 0.07 * Math.sin(Math.PI * Math.min(1, Math.max(0, (k - 0.62) / 0.38)));
            const e = easeInOut(k) + over;
            const bow = Math.sin(Math.PI * k) * dm.bend;
            const prev = { ...s.pos };
            s.pos = { x: dm.from.x + dx * e + (-dy / len) * bow, y: dm.from.y + dy * e + (dx / len) * bow };
            s.vel = { x: (s.pos.x - prev.x) / f, y: (s.pos.y - prev.y) / f };
            tremble = k < 1 ? 0.35 : 0.8;
          }
        }
      } else if (s.lure) {
        // Liar: the demon slides the planchette nobody holds to its letter, trembling, then lets it go home.
        const lu = s.lure;
        const k = red ? 1 : Math.min(1, (t - lu.start) / LURE_GLIDE_MS);
        const dx = lu.to.x - lu.from.x;
        const dy = lu.to.y - lu.from.y;
        const len = Math.hypot(dx, dy) || 1;
        const e = easeInOut(k);
        const bow = Math.sin(Math.PI * k) * lu.bend;
        const prev = { ...s.pos };
        s.pos = { x: lu.from.x + dx * e + (-dy / len) * bow, y: lu.from.y + dy * e + (dx / len) * bow };
        s.vel = { x: (s.pos.x - prev.x) / f, y: (s.pos.y - prev.y) / f };
        s.target = { ...s.pos };
        tremble = k < 1 ? 0.3 : 0.7;
        if (t - lu.start >= LURE_GLIDE_MS + LURE_HOLD_MS) {
          s.lure = null;
          s.nextLureAt = t + HOME_MS + lureGap();
          goHomeRef.current();
        }
      } else if (s.mode === "home" && s.home) {
        // Spell: let go, it slides back to where it started, eased.
        const k = red ? 1 : Math.min(1, (t - s.home.start) / HOME_MS);
        const e = easeInOut(k);
        const prev = { ...s.pos };
        const to = lay.start;
        s.pos = { x: s.home.from.x + (to.x - s.home.from.x) * e, y: s.home.from.y + (to.y - s.home.from.y) * e };
        s.vel = { x: (s.pos.x - prev.x) / f, y: (s.pos.y - prev.y) / f };
        if (k >= 1) {
          s.home = null;
          s.mode = "rest";
          s.pos = { ...to };
          s.target = { ...to };
          s.vel = { x: 0, y: 0 };
        }
      } else if (red) {
        s.pos = { x: tx, y: ty };
        s.vel = { x: 0, y: 0 };
      } else {
        const stiff = s.mode === "slam" ? 0.4 : s.mode === "drag" ? 0.15 : s.mode === "goodbye" ? 0.035 : s.mode === "glide" ? 0.07 : s.mode === "shove" ? 0.11 : 0.09;
        const damp = s.mode === "slam" ? 0.6 : s.mode === "goodbye" ? 0.86 : s.mode === "drag" ? 0.72 : s.mode === "shove" ? 0.76 : 0.8;
        s.vel.x = (s.vel.x + (tx - s.pos.x) * stiff * f) * Math.pow(damp, f);
        s.vel.y = (s.vel.y + (ty - s.pos.y) * stiff * f) * Math.pow(damp, f);
        s.pos.x += s.vel.x * f;
        s.pos.y += s.vel.y * f;
      }
      const speed = Math.hypot(s.vel.x, s.vel.y);
      const dist = Math.hypot(s.target.x - s.pos.x, s.target.y - s.pos.y);
      if ((s.mode === "glide" || s.mode === "shove") && dist < 2 && speed < 0.4) s.mode = "rest";
      if (s.mode === "goodbye" && dist < 3 && speed < 0.5) send("right");

      // Draw: the lens center sits at (0.5, 0.62) of the planchette.
      const sc = scaleRef.current;
      // The demon's hand shakes harder than a drift.
      const amp = s.phase === "demon" ? 4.5 : s.lure ? 3 : 1;
      const jx = tremble > 0 && !red ? (Math.sin(t / 23) * 1.6 + Math.sin(t / 61) * 1.2) * tremble * amp : 0;
      const jy = tremble > 0 && !red ? (Math.cos(t / 29) * 1.4 + Math.sin(t / 47) * 0.8) * tremble * amp : 0;
      const px = (s.pos.x + jx) * sc;
      const py = (s.pos.y + jy) * sc;
      const pwNow = lay.planchetteW * sc;
      const tilt = red ? 0 : Math.max(-9, Math.min(9, s.vel.x * 0.9));
      // Styles are written only when they change: a planchette at rest costs no style work.
      const pl = planchetteRef.current;
      const plT = `translate3d(${(px - pwNow * 0.5).toFixed(1)}px, ${(py - pwNow * 0.62).toFixed(1)}px, 0) rotate(${tilt.toFixed(2)}deg)`;
      if (pl && plT !== drawn.pl) {
        pl.style.transform = plT;
        drawn.pl = plT;
      }
      const lens = lensRef.current;
      if (lens) {
        const lr = pwNow * 0.2;
        const lensT = `translate3d(${(lr - px * LENS_ZOOM).toFixed(1)}px, ${(lr - py * LENS_ZOOM).toFixed(1)}px, 0) scale(${LENS_ZOOM})`;
        // A remounted glass eye (the light board switching on or off) starts without a transform.
        if (lensT !== drawn.lens || lens !== drawn.lensEl) {
          drawn.lensEl = lens;
          lens.style.transform = lensT;
          drawn.lens = lensT;
        }
      }
      const root = rootRef.current;
      const setVar = (name: "--dwell", v: string) => {
        if (!root || drawn[name] === v) return;
        root.style.setProperty(name, v);
        drawn[name] = v;
      };
      // The candles only stand beside the table board; the spell board has none to lean.
      if (root && !props.current.spell) {
        const lean = (cx: number) => Math.max(-1, Math.min(1, (s.pos.x - cx) / 420));
        const amount = 10 + 16 * (s.progress / Math.max(1, props.current.target.length)) + 18 * tremble + 6 * s.misses;
        root.style.setProperty("--lean-l", `${(lean(lay.candles.left.x) * amount + s.vel.x * 0.8).toFixed(2)}deg`);
        root.style.setProperty("--lean-r", `${(lean(lay.candles.right.x) * amount + s.vel.x * 0.8).toFixed(2)}deg`);
      }

      // The scrape of wood on wood.
      if (speed > 1.3 && t - s.lastScrape > SCRAPE_GAP_MS && s.mode !== "slam" && s.mode !== "shove") {
        s.lastScrape = t;
        props.current.sfx?.("scrape");
      }

      // Dwell: resting the eye on a letter selects it. The letter just chosen needs a move away first,
      // or a longer rest, so a double letter can still be spelled.
      // Only the recipient's hand selects by resting: a held planchette, or one they let go of. Where the
      // board crept by itself, nothing is chosen until they take hold again.
      // Spell: only a held planchette selects by resting.
      if (!s.done && (s.mode === "drag" || (!props.current.spell && s.mode === "rest" && !s.crept && !s.drift))) {
        const sp = props.current.spell;
        const slow = speed < (sp ? SPELL_SLOW : 1.2);
        let g: ReturnType<typeof letterAt> = null;
        if (sp) {
          // Spell: keep the letter already being rested on while the eye stays near it, else the nearest
          // letter within a wider reach (the tilted board shrinks the letters on screen).
          const cur = s.dwell.ch ? glyphOf(lay, s.dwell.ch) : undefined;
          if (cur && Math.hypot(cur.x - s.pos.x, cur.y - s.pos.y) <= lay.selectR * SPELL_HOLD) g = cur;
          else {
            let best = lay.selectR * SPELL_REACH;
            for (const c of lay.letters) {
              const dd = Math.hypot(c.x - s.pos.x, c.y - s.pos.y);
              if (dd <= best) {
                best = dd;
                g = c;
              }
            }
          }
        } else if (slow) g = letterAt(lay, s.pos.x, s.pos.y);
        if (s.lock) {
          const lg = glyphOf(lay, s.lock.ch);
          if (!lg || Math.hypot(lg.x - s.pos.x, lg.y - s.pos.y) > lay.selectR * 1.3) s.lock = null;
          else if (g?.ch === s.lock.ch) s.lock.ms += dt;
        }
        // Spell: the spirit's pull never chooses for the recipient.
        const pulled = props.current.spell && s.drift && g?.ch === s.drift.ch;
        const dwellMs = sp ? SPELL_DWELL_MS : SPIRIT.dwellMs;
        const blocked = pulled || (s.lock && g?.ch === s.lock.ch && s.lock.ms < dwellMs * 1.5);
        if (g && !blocked) {
          if (s.dwell.ch !== g.ch) s.dwell = { ch: g.ch, ms: 0 };
          // Spell: a hand moving fast only pauses the count; it does not start over.
          else if (slow) s.dwell.ms += dt;
          if (s.dwell.ms >= dwellMs) select(g.ch, "dwell");
        } else s.dwell = { ch: "", ms: 0 };
        setVar("--dwell", (s.dwell.ch ? Math.min(1, s.dwell.ms / dwellMs) : 0).toFixed(3));
      } else setVar("--dwell", "0");
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [select, send]);

  // The possession: after the first move, every SPIRIT.driftEveryMs the board pulls toward a wrong letter.
  useEffect(() => {
    if (reduced) return;
    const s = sim.current;
    s.lastDriftAt = performance.now();
    // Checked often; a pull starts once the drift interval has passed. Each wrong letter makes the spirits
    // angrier: they pull sooner and harder.
    const id = window.setInterval(() => {
      const now = performance.now();
      // After the demon: no drift while it spells, then a gentle, rarer pull during entry.
      const gentle = props.current.afterDemon;
      const soft = props.current.spell;
      if (s.phase === "demon") return;
      const every = SPIRIT.driftEveryMs * (soft ? 0.5 : gentle ? 1.4 : Math.max(0.45, 1 - 0.2 * s.misses));
      // Liar: now and then the demon slides a planchette nobody holds to its letter for this position.
      if (props.current.liar && (s.mode === "rest" || s.mode === "glide") && !s.lure && !s.done && !s.drift && now >= s.nextLureAt) {
        const g = glyphOf(layoutRef.current, props.current.lie[s.progress] ?? "");
        if (g) {
          s.lure = { from: { ...s.pos }, to: { x: g.x, y: g.y }, ch: g.ch, start: now, bend: (Math.random() < 0.5 ? -1 : 1) * (30 + 30 * Math.random()) };
          s.dwell = { ch: "", ms: 0 };
          s.crept = true;
          setPullAt(g.ch);
          props.current.sfx?.("whisper");
          props.current.sfx?.("scrape");
          s.lastScrape = now;
        } else s.nextLureAt = now + lureGap();
        return;
      }
      // Spell: only while the recipient holds it, as a resistance; never by itself.
      if (soft && s.mode !== "drag") return;
      // Spell: no tug while the hand rests on a letter; it would only stop the choice.
      if (soft && s.dwell.ms > 0) return;
      if (s.done || (!s.awake && !soft) || s.drift || s.mode === "shove" || now - s.lastDriftAt < every) return;
      const lay = layoutRef.current;
      let toward: { ch: string; x: number; y: number } | undefined;
      if (soft && props.current.liar) {
        // Liar: the demon tempts the hand toward its own lie for this position.
        toward = glyphOf(lay, props.current.lie[s.progress] ?? "");
      } else if (soft) {
        // A letter that is not in the word, near the planchette.
        const word = props.current.target;
        const near = lay.letters
          .filter((g) => !word.includes(g.ch))
          .map((g) => ({ g, d: Math.hypot(g.x - s.pos.x, g.y - s.pos.y) }))
          .sort((a, b) => a.d - b.d)
          .slice(0, 4);
        toward = near[Math.floor(Math.random() * Math.min(3, near.length))]?.g;
      } else if (gentle) {
        // It tempts the hand toward its own lie for this position.
        toward = glyphOf(lay, props.current.lie[s.progress] ?? "");
      } else {
        const right = props.current.target[s.progress] ?? "";
        const near = wrongNear(lay, s.pos.x, s.pos.y, right, 4);
        toward = near[Math.floor(Math.random() * Math.min(3, near.length))];
      }
      if (!toward) return;
      const anger = 1 + 0.32 * s.misses;
      s.lastDriftAt = now;
      const strength = soft ? HELD_PULL : gentle ? (s.mode === "drag" ? 0.22 : 0.18) : Math.min(0.85, (s.mode === "drag" ? 0.5 : 0.4) * anger);
      s.drift = { start: now, toward: { x: toward.x, y: toward.y }, strength, ch: toward.ch };
      setPullAt(toward.ch);
      setState((st) => (st === "asking" ? "drifting" : st));
      props.current.sfx?.("whisper");
    }, 250);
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
    // The whispers grow louder with every refused letter.
    const anger = lives > 1 ? misses / (lives - 1) : 0;
    loops?.whisper?.setLevel?.(Math.min(1, level * 0.7 + anger * 0.6));
    loops?.heart?.setLevel?.(Math.min(1, level + anger * 0.3));
    if (state === "wrong" || state === "right") {
      loops?.whisper?.stop();
      loops?.heart?.stop();
    }
  }, [progress, state, target.length, misses, lives]);
  useEffect(() => {
    if (sfxLoop || state === "wrong" || state === "right") return;
    const s = sim.current;
    let timer = 0;
    const beat = () => {
      if (s.done) return;
      props.current.sfx?.("heartbeat");
      const level = s.progress / Math.max(1, props.current.target.length);
      timer = window.setTimeout(beat, Math.max(420, 1250 - 650 * level - (s.drift ? 200 : 0) - 140 * s.misses));
    };
    timer = window.setTimeout(beat, 900);
    return () => window.clearTimeout(timer);
  }, [sfxLoop, state]);

  // Pointer: the planchette follows the hand under capture.
  /** The tilted board's untilted center and size, measured once per press (layout reads on every move forced a
   * synchronous layout between the frame loop's style writes). */
  const geo = useRef<{ cx: number; cy: number; w: number; h: number } | null>(null);
  const measureBoard = () => {
    const el = boardRef.current;
    const parent = el?.offsetParent;
    if (!el || !parent) return null;
    const pr = parent.getBoundingClientRect();
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    return { cx: pr.left + parent.clientLeft + el.offsetLeft + w / 2, cy: pr.top + parent.clientTop + el.offsetTop + h / 2, w, h };
  };
  const toBoard = (e: ReactPointerEvent) => {
    const el = boardRef.current;
    if (!el) return { x: 0, y: 0 };
    const sc = scaleRef.current;
    const g = props.current.spell ? (geo.current ?? measureBoard()) : null;
    if (g) {
      // The board lies tilted on the table: undo the perspective. Offsets ignore transforms, so the
      // untilted center comes from the (untransformed) parent and the board's offset in it.
      const { w, h } = g;
      const p = w * TABLE_PERSPECTIVE;
      const a = (TABLE_TILT_DEG * Math.PI) / 180;
      const X = e.clientX - g.cx;
      const Y = e.clientY - g.cy;
      const y = (Y * p) / (Math.cos(a) * p + Y * Math.sin(a));
      const k = p / (p - y * Math.sin(a));
      return { x: (X / k + w / 2) / sc, y: (y + h / 2) / sc };
    }
    const r = el.getBoundingClientRect();
    return { x: (e.clientX - r.left) / sc, y: (e.clientY - r.top) / sc };
  };
  /** Spell: a released planchette glides back to its start spot, scraping. */
  const goHome = () => {
    const s = sim.current;
    s.drift = null;
    s.lure = null;
    setPullAt(null);
    setState((st) => (st === "drifting" ? "asking" : st));
    s.dwell = { ch: "", ms: 0 };
    s.crept = true;
    s.target = { ...layoutRef.current.start };
    s.home = { from: { ...s.pos }, start: performance.now() };
    s.mode = "home";
    if (props.current.reduced) {
      s.pos = { ...s.target };
      s.vel = { x: 0, y: 0 };
    } else {
      s.lastScrape = performance.now();
      props.current.sfx?.("scrape");
    }
  };
  useEffect(() => {
    goHomeRef.current = goHome;
  });
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = sim.current;
    if (s.done || s.phase === "demon" || (e.pointerType === "mouse" && e.button !== 0)) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // The drag still works while the pointer stays on the planchette.
    }
    geo.current = props.current.spell ? measureBoard() : null;
    const p = toBoard(e);
    s.pointer = e.pointerId;
    s.down = { x: e.clientX, y: e.clientY, moved: false };
    s.grab = { x: p.x - s.pos.x, y: p.y - s.pos.y };
    s.target = { ...s.pos };
    s.mode = "drag";
    s.home = null;
    if (s.lure) {
      s.lure = null;
      setPullAt(null);
    }
    s.nextLureAt = performance.now() + lureGap();
    s.awake = true;
    s.crept = false;
    // Spell: the ghost takes hold about a second after the recipient does.
    if (props.current.spell) s.lastDriftAt = performance.now() - SPIRIT.driftEveryMs * 0.5 + 900;
    setLifted(true);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = sim.current;
    if (s.mode !== "drag" || e.pointerId !== s.pointer) return;
    if (!s.down.moved && Math.hypot(e.clientX - s.down.x, e.clientY - s.down.y) >= SPIDER.clickSlopPx) s.down.moved = true;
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
    // The next press measures again (the tap test below measures fresh).
    geo.current = null;
    if (s.mode !== "drag") return;
    s.mode = "rest";
    // Momentum carries it a little, then friction stops it.
    s.target = { x: s.pos.x + s.vel.x * 4, y: s.pos.y + s.vel.y * 4 };
    // A short tap (not a drag) chooses a letter, so a letter under the planchette stays reachable on touch.
    if (e.type !== "pointerup" || s.down.moved || Math.hypot(e.clientX - s.down.x, e.clientY - s.down.y) >= SPIDER.clickSlopPx) {
      if (props.current.spell && !s.done) goHome();
      s.nextLureAt = performance.now() + HOME_MS + lureGap();
      return;
    }
    s.target = { ...s.pos };
    const lay = layoutRef.current;
    const p = toBoard(e);
    const onEye = Math.hypot(p.x - s.pos.x, p.y - s.pos.y) <= lay.planchetteW * 0.2;
    const eye = letterAt(lay, s.pos.x, s.pos.y);
    let ch = onEye ? eye?.ch : undefined;
    if (!ch && typeof document.elementsFromPoint === "function") {
      const hit = document
        .elementsFromPoint(e.clientX, e.clientY)
        .find((el): el is HTMLElement => el instanceof HTMLElement && el.classList.contains("spirit-letter") && boardRef.current?.contains(el) === true);
      ch = hit?.dataset.testid?.replace("spirit-letter-", "");
    }
    ch ??= eye?.ch;
    if (ch) select(ch, "tap");
    else if (props.current.spell && !s.done) goHome();
  };

  const onType = (raw: string) => {
    const ch = raw.slice(-1).toUpperCase();
    if (/^[A-Z]$/.test(ch)) select(ch, "type");
  };

  const locked = demonFirst && phase === "demon";
  const finished = state === "right" || state === "wrong" || (unjudged && entered.length >= target.length);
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
  const tall = layout.name !== "wide";
  const woodClass = ["spirit-wood", tall && "spirit-wood-tall", isLid && "spirit-wood-lid"].filter(Boolean).join(" ");
  const rejectGlyph = reject && !wrongAt ? glyphOf(layout, reject.ch) : undefined;
  const rejectMark = rejectGlyph ? (
    <span
      key={`reject-${reject?.n}`}
      className="spirit-mark spirit-mark-reject"
      aria-hidden="true"
      style={{ left: rejectGlyph.x * scale, top: rejectGlyph.y * scale, fontSize: layout.letterSize * scale, transform: `translate(-50%, -50%) rotate(${rejectGlyph.rot}deg)` }}
    >
      {rejectGlyph.ch}
    </span>
  ) : null;
  const spelled = (
    <p className="spirit-spelled" data-testid="spirit-spelled">
      {[...target].map((ch, i) =>
        i < progress ? (
          <span key={i} className="spirit-got">
            {unjudged ? entered[i] : ch}
          </span>
        ) : (
          <span key={i} className="spirit-slot" aria-hidden="true" />
        ),
      )}
    </p>
  );
  const stripInner = (
    <>
      {spelled}
      {afterDemon && (
        <span className="spirit-lock" aria-hidden="true" data-on={locked || undefined}>
          <svg viewBox="0 0 24 28" width="18" height="21">
            <path d="M6 12V8a6 6 0 0 1 12 0v4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            <rect x="3" y="12" width="18" height="14" rx="2.5" fill="currentColor" />
            <circle cx="12" cy="18" r="2" fill="#1a0d06" />
            <path d="M12 19.5v3" stroke="#1a0d06" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </span>
      )}
    </>
  );
  const clearButton = unjudged ? (
    <button type="button" className="spirit-clear" data-testid="spirit-clear" disabled={locked || finished || entered.length === 0} onClick={() => erase(true)}>
      Clear
    </button>
  ) : null;
  // The demon's lie, the hints scrawled in blood on the table, and a way to fix letters.
  const demonExtras = afterDemon ? (
    <div className="spirit-demon-extras">
      <div className="spirit-demon-row">
        <p className="spirit-demon" data-testid="spirit-demon" aria-hidden={demonShown === 0 || undefined}>
          <span className="spirit-demon-label">The spirit spells:</span>
          {[...lie].map((ch, i) => (
            <span key={i} className="spirit-demon-ch" data-on={i < demonShown || undefined}>
              {ch}
            </span>
          ))}
        </p>
        {clearButton}
      </div>
      <div className="spirit-hints">
        <p className="spirit-hint spirit-hint-a">
          Don&apos;t trust the demon.
          <i className="spirit-drip" style={{ left: "18%", ["--drip" as string]: "15px" } as CSSProperties} aria-hidden="true" />
          <i className="spirit-drip" style={{ left: "63%", ["--drip" as string]: "9px", animationDelay: "0.7s" } as CSSProperties} aria-hidden="true" />
        </p>
        <p className="spirit-hint spirit-hint-b">
          The opposite of a lie is the truth.
          <i className="spirit-drip" style={{ left: "31%", ["--drip" as string]: "11px", animationDelay: "0.3s" } as CSSProperties} aria-hidden="true" />
          <i className="spirit-drip" style={{ left: "84%", ["--drip" as string]: "17px", animationDelay: "1.1s" } as CSSProperties} aria-hidden="true" />
        </p>
      </div>
    </div>
  ) : null;
  const markCh = wrongAt ?? demonAt?.ch ?? pullAt;
  const markGlyph = markCh ? glyphOf(layout, markCh) : undefined;
  const markClass = wrongAt ? "spirit-mark" : demonAt ? "spirit-mark spirit-mark-demon" : "spirit-mark spirit-mark-pull";
  const mark = markGlyph ? (
    <span
      key={demonAt && !wrongAt ? `demon-${demonAt.n}` : markGlyph.ch}
      className={markClass}
      aria-hidden="true"
      style={{ left: markGlyph.x * scale, top: markGlyph.y * scale, fontSize: layout.letterSize * scale, transform: `translate(-50%, -50%) rotate(${markGlyph.rot}deg)` }}
    >
      {markGlyph.ch}
    </span>
  ) : null;

  return (
    <div
      ref={rootRef}
      className={["spirit", `spirit-${layout.name}`, isLid && "spirit-variant-lid", reduced && "spirit-reduced", lifted && "spirit-lifted", afterDemon && "spirit-after-demon", spell && "spirit-spell", lite && "spirit-lite"].filter(Boolean).join(" ")}
      data-testid="spirit-board"
      data-phase={demonFirst ? phase : spell ? "entry" : undefined}
      data-entered={unjudged ? entered : undefined}
      data-state={state}
      data-progress={progress}
      data-misses={misses}
      data-layout={layout.name}
      data-variant={variant}
      style={style}
    >
      {!isLid && !spell && <div className="spirit-table" aria-hidden="true" />}
      <div className="spirit-stack">
        <div
          ref={boardRef}
          className="spirit-board"
          style={{
            width: boardW,
            height: boardH,
            // Spell: laid on the room's table, its far edge tilted away like the box.
            transform: spell ? `perspective(${(boardW * TABLE_PERSPECTIVE).toFixed(0)}px) rotateX(${TABLE_TILT_DEG}deg)` : undefined,
          }}
        >
          <div className={woodClass} aria-hidden="true">
            <BoardFace layout={layout} className="spirit-face" variant={variant} lite={lite} />
            <span className="spirit-pool" />
          </div>
          {mark}
          {rejectMark}
          {!isLid && !spell && candle("left")}
          {!isLid && !spell && candle("right")}

          <div className="spirit-clue-band" style={{ top: layout.clue.top * scale, height: layout.clue.height * scale }}>
            <p className="spirit-clue" data-testid="spirit-clue">
              {clue}
            </p>
            {/* On the smallest boards the rule would run into YES and NO: screen readers still get it. */}
            <p className={boardW < (isLid ? 480 : 320) ? "visually-hidden" : "spirit-rule"}>
              {unjudged
                ? "The box opens only for the true word."
                : isLid
                  ? "The box opens only when the spirits spell the word."
                  : "The letter opens only when the spirits spell the word."}
            </p>
          </div>

          {layout.slot && (
            <div className="spirit-groove" style={{ top: layout.slot.y * scale, width: layout.slot.width * scale, height: layout.slot.height * scale }}>
              {stripInner}
            </div>
          )}

          {layout.letters.map((g) => {
            // Spell: the tilt shrinks the far rows a little, so the targets start larger.
            const minHit = spell ? 50 : 44;
            const bw = Math.max(minHit, layout.hit.w * scale);
            const bh = Math.max(minHit, layout.hit.h * scale);
            return (
              <button
                key={g.ch}
                type="button"
                className="spirit-letter"
                data-testid={`spirit-letter-${g.ch}`}
                aria-label={`Letter ${g.ch}`}
                aria-disabled={finished || locked || undefined}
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
              {/* Light board: clear glass over the real board instead of a magnified second copy. */}
              <circle cx="50" cy="62" r="23.5" fill={lite ? "rgba(255, 236, 200, 0.06)" : "#1b0f08"} />
              <circle cx="50" cy="62" r="22.4" fill="none" stroke="#a07a45" strokeWidth="2.2" />
              <circle cx="50" cy="62" r="20.8" fill="none" stroke="#3a2512" strokeWidth="1" />
              <g fill="#2a170b" fillOpacity="0.85">
                <path d="M50,92 l3,5 l-3,5 l-3,-5 z" />
                <path d="M50,26 l2.4,4 l-2.4,4 l-2.4,-4 z" />
              </g>
            </svg>
            <div className="spirit-lens" style={{ width: lensR * 2, height: lensR * 2, left: pw * 0.5 - lensR, top: pw * 0.62 - lensR }}>
              {!lite && (
                <div ref={lensRef} className="spirit-lens-view" style={{ width: boardW, height: boardH }}>
                  <div className={woodClass}>
                    <BoardFace layout={layout} className="spirit-face" variant={variant} />
                  </div>
                  {mark}
                  {rejectMark}
                </div>
              )}
              <span className="spirit-lens-dwell" />
              {reject && <span key={reject.n} className="spirit-lens-reject" />}
              <span className="spirit-lens-glint" />
            </div>
          </div>
        </div>

        {!layout.slot &&
          (spell ? (
            // Spell: Clear sits beside the strip, so the board keeps the full height of the dat table look.
            <div className="spirit-strip-row" style={{ width: Math.min(boardW * 0.96, 620) }}>
              <div className="spirit-strip">{stripInner}</div>
              {clearButton}
            </div>
          ) : (
            <div className="spirit-strip" style={{ width: Math.min(boardW * 0.86, 520) }}>
              {stripInner}
            </div>
          ))}
        {spell && layout.slot && <div className="spirit-demon-row">{clearButton}</div>}
        {demonExtras && <div style={{ width: Math.min(boardW, 620) }}>{demonExtras}</div>}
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
          if (unjudged && (e.key === "Backspace" || e.key === "Delete")) {
            e.preventDefault();
            erase(false);
            return;
          }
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
