"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { dbToLinear } from "@/lib/audio-rules";
import { ghostTwin } from "@/lib/cards/ghost";
import { LIMITS, SPIRIT } from "@/lib/config";
import type { PlayableCard, TextStyle } from "@/lib/cards/types";
import { ritualFor } from "@/lib/rituals";
import { Drips, WaxSeal } from "../decor";
import { AnimatedCard, GHOST_RED_VIDEO } from "./AnimatedCard";
import { CartonScene, type CartonStage, type CartonTheme } from "./carton/CartonScene";
import { HandScare, preloadHand } from "./hand/HandScare";
import { KeyModal } from "./key/KeyModal";
import { createSfx, isSfxName, type Sfx, type SfxLoop } from "./sfx";
import { FinalCard } from "./FinalCard";
import { playerReducer, playerStateFor, type CartonDoneStage, type PlayerState, type Scene } from "./player-machine";
import { Ritual, type RitualStep } from "./rituals";
import { IMPACT_MS, ImpactOverlay } from "./scare/ImpactOverlay";
import { EnvelopePaper, SealedLetter, WAX_TONE } from "./SealedLetter";
import { SpiritBoard, normalizeSpiritWord, type SpiritResult } from "./spirit/SpiritBoard";
import { StageText } from "./StageText";
import { useFrame, usePrefersReducedMotion } from "./useFrame";
import "./animated-card.css";

export type PlayerMode = "recipient" | "demo" | "preview";

interface Props {
  card: PlayableCard;
  mode: PlayerMode;
  /** "jumpscare" starts the preview at the cut. */
  startAt?: "greeting" | "jumpscare";
  /** Preview only: called by the final card's action and the close control. */
  onClose?: () => void;
  banner?: ReactNode;
}

const START_TIMEOUT_MS = 12_000;
/** Spirit flow: how long the envelope shudders and refuses before the board slides in. */
export const REFUSE_MS = 900;
/** Spirit flow: the seal cracking and the letter rising, before SPIRIT.tooEasyHoldMs of reading. */
export const OPEN_RISE_MS = 700;
/** The Hand_Scare runs faster after a Try again. */
const RETRY_SPEED = 1.4;

/**
 * The wooden box flow (rituals contract, "Wooden box and the lying demon") is on for every card. The envelope,
 * video, ritual and seance code further down stays compiling but is unreachable while this is true; it is kept
 * for the old machine paths and their tests. The paper GiftBox and its lid board are no longer used here.
 */
const BOX_FLOW = true;
/** A Dread card always has a word (the server fills one); this only guards older rows. */
const FALLBACK_SPIRIT = { word: SPIRIT.fallbackWord, clue: SPIRIT.clueDefault };

/** The carton box: the room before the first tap, the same in both moods. 1 shows the room photo as taken. */
export const ROOM_LIGHT = 1;
/** Wish: the room brightens a little while the box opens. */
export const WISH_OPEN_LIGHT = 1.12;
/** Dread: the room after the jolt, while the key modal, the board and the box run (subtle at first). */
export const GLOOM_LIGHT = 0.62;
/** Dread: the flaps open and the card rises (a breath of relief before the head). */
export const LETTERED_LIGHT = 0.75;
/** Dread: the head stares out of the box. */
export const HEAD_LIGHT = 0.4;
/** Dread: near black, just before the hand. */
export const HAND_LIGHT = 0.03;
/** Dread: how long the room takes to grow gloomy after the jolt. */
export const GLOOM_FADE_MS = 2000;
/** Dread: the dark between the head and the Hand_Scare. */
export const HAND_DARK_MS = 500;

/** The carton for an occasion: Christmas has its own; every other theme uses the Halloween carton for now. */
export const cartonThemeFor = (theme: string): CartonTheme => (theme === "christmas" ? "christmas" : "halloween");

/** The room light for a scene (0 dark to 1 bright): CartonScene `light` and `--box-light`. */
export function boxLightFor(state: Pick<PlayerState, "scene">, mood: "wish" | "dread"): number {
  switch (state.scene) {
    case "opening":
      return WISH_OPEN_LIGHT;
    case "final":
      return mood === "wish" ? WISH_OPEN_LIGHT : GLOOM_LIGHT;
    case "jolt":
    case "locked":
    case "keyLocked":
    case "board":
    case "boardCalm":
    case "boxFront":
    case "keyOpen":
    case "letterDrop":
      return GLOOM_LIGHT;
    case "lettered":
      return LETTERED_LIGHT;
    case "head":
    case "backHead":
      return HEAD_LIGHT;
    case "hand":
    case "aftermath":
      return HAND_LIGHT;
    default:
      return ROOM_LIGHT;
  }
}

/** How long the light takes to reach a scene's value. */
/** Runs `fn` once, `delayMs` from now, in the next idle period (or right away where idle callbacks are missing,
 *  as in Safari). Returns a cancel function. */
function whenIdle(fn: () => void, delayMs: number): () => void {
  let idle = 0;
  const t = window.setTimeout(() => {
    if ("requestIdleCallback" in window) idle = window.requestIdleCallback(fn, { timeout: 1500 });
    else fn();
  }, delayMs);
  return () => {
    window.clearTimeout(t);
    if (idle && "cancelIdleCallback" in window) window.cancelIdleCallback(idle);
  };
}

/** The box board is judged by the Player (onEntered), so its own result is ignored. Stable for memoization. */
const ignoreResult = () => undefined;

function lightFadeMs(scene: Scene): number {
  if (scene === "jolt" || scene === "keyLocked" || scene === "locked") return GLOOM_FADE_MS;
  if (scene === "opening") return 900;
  if (scene === "head" || scene === "backHead") return 1200;
  if (scene === "hand") return HAND_DARK_MS;
  return 600;
}

const CARTON_DONE_STAGES: readonly CartonStage[] = ["jolt", "opening", "front", "head", "backHead", "backCalm", "lettered", "letterDrop"];

/** Eases a number toward `target` over `ms`, updating at most every 50 ms (the light moves slowly). */
function useTweenedLight(target: number, ms: number): number {
  const [value, setValue] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const from = current.current;
    if (Math.abs(from - target) < 0.001) return;
    const t0 = performance.now();
    let last = 0;
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / Math.max(1, ms));
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      current.current = from + (target - from) * e;
      if (k >= 1 || now - last >= 50) {
        last = now;
        setValue(current.current);
      }
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}

/** The small sealed envelope on the seance table, or the opened one with the broken seal. */
function TableEnvelope({ theme, open }: { theme: PlayableCard["theme"]; open: boolean }) {
  return (
    <div className={`envelope env-photo env-${theme} seance-envelope${open ? " is-open" : ""}`} aria-hidden="true" data-testid="seance-envelope">
      <EnvelopePaper theme={theme} open={open} />
      <WaxSeal className="wax-seal" tone={WAX_TONE[theme]} broken={open} />
    </div>
  );
}

const isLightColor = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const lum = (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return lum > 0.6;
};

/** The letter that rises out of the envelope when the word was right, in the Sender's overlay style. */
function OpenedLetter({ text, style }: { text: string; style: TextStyle }) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useFrame(ref, 3 / 4);
  // The letter is parchment: a light overlay color (meant for a dark video) becomes dark ink.
  const ink = useMemo(() => (isLightColor(style.color) ? { ...style, color: "#3b0d0c" } : style), [style]);
  return (
    <div ref={ref} className="seance-letter" data-testid="opened-letter">
      <StageText text={text} style={ink} frame={frame} testId="opened-text" />
    </div>
  );
}

/**
 * The one player used by the creator preview, the recipient view and the
 * judge demo (Requirement 4.2, 18.2), so text layout, transitions and audio
 * rules are identical everywhere.
 */
export function Player({ card, mode, startAt = "greeting", onClose, banner }: Props) {
  // Wish cards have no jumpscare and end after the ritual's reward (Requirement 32.3).
  const scareClip = card.scare;
  const isCard = card.kind === "card" && card.cardTheme !== null;
  // Every occasion has a Ritual between the greeting and the ending (Requirement 41).
  // Dread cards with a spirit challenge run the spirit board flow (45 to 48). Their template clips and the
  // Dread ritual stay in the data but are no longer played: the Dread branches of the video, ritual and
  // animated-card code below are unreachable for them and kept only for older cards and Wish.
  // In the box flow every Dread card spells a word on the lid (51).
  const spirit = card.mood === "dread" ? (card.spirit ?? (BOX_FLOW ? FALLBACK_SPIRIT : null)) : null;
  const spiritFlow = spirit !== null;
  const [state, dispatch] = useReducer(playerReducer, undefined, () =>
    playerStateFor(scareClip !== null, isCard ? "card" : "video", ritualFor(card.theme), { spirit: spiritFlow, carton: BOX_FLOW }),
  );
  const reduced = usePrefersReducedMotion();
  // The ritual's step, reported by the ritual itself. Only `dud` and `again` (the Dread fake-out) change the stage.
  const [ritualStep, setRitualStep] = useState<RitualStep>("wait");
  // The Dread twin of the opening text (Requirement 42). Wish cards never compute it.
  const ghost = useMemo(() => (card.mood === "dread" ? ghostTwin(card.openingText, card.theme, card.recipientName) : null), [card.mood, card.openingText, card.theme, card.recipientName]);
  // Sound effects share one AudioContext, unlocked by the Open Letter tap (39.1, 39.2).
  const sfx = useRef<Sfx | null>(null);
  const getSfx = () => (sfx.current ??= createSfx());
  const greetingRef = useRef<HTMLVideoElement>(null);
  const scareRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const finalRef = useRef<HTMLDivElement>(null);
  const prevScene = useRef<Scene>("sealed");
  const audioCtx = useRef<AudioContext | null>(null);
  const scareErrored = useRef(false);
  const watchdog = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [aspect, setAspect] = useState(9 / 16);
  // When the pair rule needs attenuation but Web Audio is unavailable, the scare stays silent (Requirement 13.5).
  const [scareForcedMute, setScareForcedMute] = useState(false);
  const [corsFallback, setCorsFallback] = useState(false);
  const sceneRef = useRef<string>("sealed");
  const frame = useFrame(stageRef, aspect);
  const needsGain = !!scareClip?.hasAudio && card.scareGainDb < -0.05;

  const clearWatchdog = () => {
    if (watchdog.current) clearTimeout(watchdog.current);
    watchdog.current = null;
  };
  const armWatchdog = useCallback(() => {
    clearWatchdog();
    watchdog.current = setTimeout(() => dispatch({ type: "PLAY_BLOCKED" }), START_TIMEOUT_MS);
  }, []);

  const setupAudio = () => {
    const s = scareRef.current;
    if (!needsGain || !s || audioCtx.current) return;
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) throw new Error("no web audio");
      const ctx = new Ctx();
      const src = ctx.createMediaElementSource(s);
      const gain = ctx.createGain();
      gain.gain.value = dbToLinear(card.scareGainDb);
      src.connect(gain).connect(ctx.destination);
      audioCtx.current = ctx;
    } catch {
      setScareForcedMute(true);
    }
  };

  const playVideo = useCallback(
    (v: HTMLVideoElement | null, muted: boolean) => {
      if (!v) return;
      v.muted = muted;
      armWatchdog();
      v.play().catch((err: Error) => {
        // Skip or a scene change paused the clip while play() was pending: do not restart it.
        if (err?.name === "AbortError" || (sceneRef.current !== "greeting" && sceneRef.current !== "jumpscare")) {
          clearWatchdog();
          return;
        }
        if (v.error || err?.name === "NotSupportedError") {
          clearWatchdog();
          dispatch({ type: "MEDIA_ERROR" });
          return;
        }
        // Autoplay with sound refused: retry muted, then give the viewer a way forward.
        v.muted = true;
        dispatch({ type: "MUTE" });
        v.play().catch(() => {
          clearWatchdog();
          if (sceneRef.current !== "greeting" && sceneRef.current !== "jumpscare") return;
          dispatch({ type: v.error ? "MEDIA_ERROR" : "PLAY_BLOCKED" });
        });
      });
    },
    [armWatchdog],
  );

  /** Start the greeting and unlock the second clip inside the same tap so it can start on its own later (iOS). */
  const beginGreeting = () => {
    const g = greetingRef.current;
    const s = scareRef.current;
    dispatch({ type: "OPEN" });
    if (g) g.currentTime = 0;
    // The Open Letter tap turns sound on (39.1).
    playVideo(g, false);
    if (s) {
      s.muted = true;
      s.play()
        .then(() => {
          s.pause();
          s.currentTime = 0;
        })
        .catch(() => undefined);
    }
  };
  const open = () => {
    const s = scareRef.current;
    const fx = getSfx();
    fx.unlock();
    fx.setMuted(false);
    if (spiritFlow) {
      // The Open Letter tap unlocks sound; the envelope refuses with a knock from inside.
      if (startAt === "jumpscare") {
        void preloadHand();
        dispatch({ type: "OPEN_AT_SCARE" });
        return;
      }
      fx.play("knock");
      dispatch({ type: "OPEN" });
      return;
    }
    fx.play("open");
    if (isCard) {
      dispatch({ type: startAt === "jumpscare" ? "OPEN_AT_SCARE" : "OPEN" });
      return;
    }
    fx.play("whoosh");
    setupAudio();
    void audioCtx.current?.resume();
    if (startAt === "jumpscare") {
      dispatch({ type: "OPEN_AT_SCARE" });
      if (s) s.currentTime = 0;
      playVideo(s, false);
      return;
    }
    beginGreeting();
  };
  /** The "Open the box" tap: unlocks sound (49.7). GiftBox plays the lid and lock sounds itself. */
  const openBox = () => {
    const fx = getSfx();
    fx.unlock();
    fx.setMuted(false);
    if (spiritFlow && startAt === "jumpscare") {
      void preloadHand();
      dispatch({ type: "OPEN_AT_SCARE" });
      return;
    }
    dispatch({ type: "BOX_OPEN" });
  };
  const scene = state.scene;
  const scareMuted = !state.soundOn || scareForcedMute;
  useEffect(() => {
    sceneRef.current = scene;
  }, [scene]);

  // The ritual holds focus, and the controls disappear at the end. When a scene change takes the focus with
  // it, put it somewhere useful: Skip when playback goes on after the ritual, the final card at the end.
  // Focus the viewer moved elsewhere stays put.
  useEffect(() => {
    const was = prevScene.current;
    prevScene.current = scene;
    if (was === scene || was === "sealed") return;
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) return;
    if (scene === "final") finalRef.current?.focus();
    else if (was === "ritual") skipRef.current?.focus({ preventScroll: true });
  }, [scene]);

  /**
   * The ritual finished. Wish: the reward ended (a timer). Dread: the second control was activated, and this
   * runs synchronously inside its click, so the scare video starts in the same user activation (iOS, 41.6).
   */
  const ritualDone = () => {
    if (card.mood === "dread") {
      void audioCtx.current?.resume();
      sfx.current?.unlock();
      const s = scareRef.current;
      if (!isCard && s && !scareErrored.current) {
        // Before the dispatch: the play() promise handlers read the scene.
        sceneRef.current = "jumpscare";
        s.currentTime = 0;
        playVideo(s, scareMuted);
      }
    }
    dispatch({ type: "RITUAL_DONE" });
  };

  // If the attenuated scare cannot load with CORS (needed for Web Audio), reload it
  // without CORS and keep it silent rather than failing (Requirement 13.5).
  useEffect(() => {
    if (!corsFallback) return;
    const s = scareRef.current;
    if (!s) return;
    s.load();
    if (sceneRef.current === "jumpscare") playVideo(s, true);
  }, [corsFallback, playVideo]);

  // Drive the media from the scene. Nothing plays before Open Letter (Requirement 8.3).
  useEffect(() => {
    const g = greetingRef.current;
    const s = scareRef.current;
    if (scene === "jumpscare") {
      g?.pause();
      if (scareErrored.current) {
        dispatch({ type: "MEDIA_ERROR" });
        return;
      }
      if (s && s.paused) {
        s.currentTime = 0;
        playVideo(s, scareMuted);
      }
    } else if (scene === "greeting") {
      if (g?.error) {
        dispatch({ type: "MEDIA_ERROR" });
        return;
      }
      if (g && g.paused && state.run > 0) playVideo(g, !state.soundOn);
    } else {
      clearWatchdog();
      g?.pause();
      s?.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, state.run]);

  useEffect(() => {
    if (greetingRef.current) greetingRef.current.muted = !state.soundOn;
    if (scareRef.current) scareRef.current.muted = scareMuted;
  }, [state.soundOn, scareMuted]);

  useEffect(() => () => {
    clearWatchdog();
    void audioCtx.current?.close();
    sfx.current?.close();
  }, []);

  const toggleSound = () => {
    const next = !state.soundOn;
    void audioCtx.current?.resume();
    if (greetingRef.current) greetingRef.current.muted = !next;
    if (scareRef.current) scareRef.current.muted = !next || scareForcedMute;
    sfx.current?.setMuted(!next);
    dispatch({ type: next ? "SOUND_ON" : "MUTE" });
  };

  // ---------- Spirit flow (Dread, Requirements 45 to 48) ----------
  const seanceRef = useRef<HTMLDivElement>(null);
  const loops = useRef(new Set<SfxLoop>());
  /** Set by a wrong letter, so the hand waits SPIRIT.silenceBeforeScareMs; the preview and tooEasy do not. */
  const silenceFirst = useRef(false);
  const handKey = `${state.run}-${state.attempts}-${state.scareKind}`;
  // The key of the Hand_Scare allowed to mount; it differs from handKey during the silence.
  const [handOn, setHandOn] = useState<string | null>(null);
  // The key of the Hand_Scare taken down at the ImpactOverlay's black phase (IMPACT_MS after the impact).
  const [handOff, setHandOff] = useState<string | null>(null);
  const stopLoops = useCallback((fadeMs = 120) => {
    for (const l of loops.current) l.stop(fadeMs);
    loops.current.clear();
  }, []);
  const spiritSfx = useCallback((n: string) => {
    if (isSfxName(n)) sfx.current?.play(n);
  }, []);
  // The carton-flow board keeps only the wood-on-wood scrape of the planchette (team decision 2026-12-03:
  // no whispers, hisses or heartbeat while the Recipient plays the board).
  const boardSfx = useCallback((n: string) => {
    if (n === "scrape") sfx.current?.play("scrape");
  }, []);
  // Stable, so the board does not restart its loops on every render.
  const spiritLoop = useCallback((n: string) => {
    if (!isSfxName(n)) return null;
    const l = (sfx.current ??= createSfx()).loop(n, 0);
    loops.current.add(l);
    return l;
  }, []);
  const onSpirit = (r: SpiritResult) => {
    if (r === "wrong") {
      // Runs inside the recipient's click or key: silence now, the hand after the pause.
      stopLoops();
      sfx.current?.unlock();
      silenceFirst.current = true;
      dispatch({ type: "SPIRIT_WRONG" });
    } else {
      stopLoops(400);
      silenceFirst.current = false;
      dispatch({ type: "SPIRIT_RIGHT" });
    }
  };
  const onHandImpact = () => {
    sfx.current?.play("scream");
    dispatch({ type: "HAND_IMPACT" });
  };
  const boxSfx = useCallback((n: string) => {
    if (isSfxName(n)) sfx.current?.play(n);
  }, []);
  // The card on the table is the first thing the Recipient touches, so its tap turns sound on (it used to be
  // "Open the box"; team decision 2026-12-04: the card is heard when it is picked up and turned over).
  const cardSfx = useCallback((n: string) => {
    if (!isSfxName(n)) return;
    const fx = (sfx.current ??= createSfx());
    fx.unlock();
    fx.setMuted(false);
    fx.play(n);
  }, []);
  const onStageDone = useCallback((stage: CartonStage) => {
    if (CARTON_DONE_STAGES.includes(stage)) dispatch({ type: "STAGE_DONE", stage: stage as CartonDoneStage });
  }, []);
  // The wooden box, Dread: the secret word the board and the key lock are checked against.
  const secret = useMemo(() => (spirit ? normalizeSpiritWord(spirit.word) || SPIRIT.fallbackWord : ""), [spirit]);
  /** A wrong answer (board or key): silence now, inside the recipient's tap or key, the hand after the pause. */
  const wrongAnswer = () => {
    stopLoops();
    sfx.current?.unlock();
    silenceFirst.current = true;
  };
  // The carton board: a right word brings the box to the front for the key; a wrong one opens the far box at
  // once (the head, then the hand), with the silence starting inside the recipient's last letter.
  const onBoardEntered = (value: string) => {
    const right = normalizeSpiritWord(value) === secret;
    if (right) stopLoops(400);
    else wrongAnswer();
    dispatch({ type: "BOARD_ENTERED", right });
  };
  // A stable handle on the latest onBoardEntered, so the board element below can be memoized.
  const boardEnteredRef = useRef(onBoardEntered);
  useEffect(() => {
    boardEnteredRef.current = onBoardEntered;
  });
  const boardEntered = useCallback((value: string) => boardEnteredRef.current(value), []);
  const onKeySubmit = (value: string) => {
    const right = normalizeSpiritWord(value) === secret;
    if (right) silenceFirst.current = false;
    else wrongAnswer();
    dispatch({ type: "KEY_SUBMITTED", right });
  };

  // The room light (0 dark to 1 bright): the Table and the WoodBox candles, and outside the creator preview the
  // page around the Player through --box-light on <html>, so the whole screen dims and brightens together.
  const lightTarget = boxLightFor(state, card.mood);
  const light = useTweenedLight(lightTarget, lightFadeMs(scene));
  useEffect(() => {
    if (!state.box || mode === "preview") return;
    document.documentElement.style.setProperty("--box-light", String(light));
  }, [light, mode, state.box]);
  useEffect(
    () => () => {
      document.documentElement.style.removeProperty("--box-light");
    },
    [],
  );

  // refuse: the seal holds, then the board slides onto the table.
  useEffect(() => {
    if (scene !== "refuse") return;
    const id = window.setTimeout(() => dispatch({ type: "REFUSED_DONE" }), REFUSE_MS);
    return () => window.clearTimeout(id);
  }, [scene]);

  // board: warm up the hand while the recipient spells. Put focus on the board when nothing holds it (the
  // board itself focuses its hidden input on devices with a fine pointer).
  // The wooden box board first lets the demon spell (data-phase "demon"), so focus waits for the entry phase.
  // The hand's three.js code and shader warm-up block the main thread for about 250 ms, which made the board
  // stutter as it slid in. It now loads while the locked key modal waits for "Summon the demon" (idle time),
  // and on the board only after the demon has spelled (as a fallback for a fast click).
  // It starts once the locked key modal has risen (the Recipient reads "This box needs a key"), not at the
  // jolt: the shader warm-up is a ~200 ms long task that froze the card mid-way as it went back down onto
  // the table after "Open the gift".
  const warmEarly = card.mood === "dread" && scene === "keyLocked";
  useEffect(() => {
    if (!warmEarly) return;
    return whenIdle(() => {
      // The board photos too, decoded off the main thread before the board slides in.
      for (const src of ["/photo/spirit/board.webp", "/photo/spirit/board-tall.webp"]) {
        const img = new Image();
        img.src = src;
        void img.decode().catch(() => undefined);
      }
      void preloadHand();
    }, 700);
  }, [warmEarly]);
  useEffect(() => {
    if (scene !== "board") return;
    const cancelWarm = whenIdle(() => void preloadHand(), 6000);
    const focusBoard = () => {
      const a = document.activeElement;
      if (a && a !== document.body && a.isConnected && !(a as HTMLInputElement).disabled) return;
      const root = seanceRef.current;
      const fine = window.matchMedia("(pointer: fine)").matches;
      const target = root?.querySelector<HTMLElement>(fine ? '[data-testid="spirit-type"]' : ".spirit-letter");
      target?.focus({ preventScroll: true });
    };
    let raf = 0;
    let mo: MutationObserver | null = null;
    const boardEl = () => seanceRef.current?.querySelector<HTMLElement>('[data-testid="spirit-board"]') ?? null;
    raf = requestAnimationFrame(() => {
      const el = boardEl();
      if (!el || !el.dataset.phase || el.dataset.phase === "entry") {
        focusBoard();
        return;
      }
      mo = new MutationObserver(() => {
        if (el.dataset.phase !== "entry") return;
        mo?.disconnect();
        // After the board's own focus move (fine pointers), so this only fills in when nothing holds focus.
        raf = requestAnimationFrame(focusBoard);
      });
      mo.observe(el, { attributes: true, attributeFilter: ["data-phase"] });
    });
    return () => {
      cancelWarm();
      cancelAnimationFrame(raf);
      mo?.disconnect();
    };
  }, [scene, state.attempts]);

  // The carton: warm up the hand before the head rises (the board already did on the usual path).
  useEffect(() => {
    if (scene === "lettered" || scene === "head" || scene === "backHead") void preloadHand();
  }, [scene]);

  // opened: the seal cracks and the letter rises, then the hand anyway.
  useEffect(() => {
    if (scene !== "opened") return;
    let lift: number | undefined;
    if (state.box) {
      // The lock gives, then the lid lifts off the card.
      sfx.current?.play("lockclick");
      lift = window.setTimeout(() => sfx.current?.play("lidlift"), 220);
    } else sfx.current?.play("open");
    const id = window.setTimeout(() => dispatch({ type: "OPENED_DONE" }), (reduced ? 300 : OPEN_RISE_MS) + SPIRIT.tooEasyHoldMs);
    return () => {
      window.clearTimeout(id);
      window.clearTimeout(lift);
    };
  }, [scene, reduced, state.box]);

  // Which box the head rose from (the front box after a key, the far box after a wrong word on the board), so the
  // short dark before the hand keeps the box where it was.
  // After the false calm on the board the box is shut again (backCalm) until the hand bursts out of it.
  const [lastHead, setLastHead] = useState<"head" | "backHead" | "backCalm">("head");
  const headStage = scene === "boardCalm" ? "backCalm" : scene;
  if ((headStage === "head" || headStage === "backHead" || headStage === "backCalm") && lastHead !== headStage) setLastHead(headStage);
  // hand: after a wrong letter, a held breath of silence, then the Hand_Scare.
  useEffect(() => {
    if (scene !== "hand") return;
    // A wrong letter sets silenceFirst; the preview and the tooEasy path leave it false.
    // The carton: always a short dark after the head.
    // After the false calm on the board the hand comes at once (team decision 2026-12-04).
    const wait = state.carton ? (lastHead === "backCalm" ? 0 : HAND_DARK_MS) : silenceFirst.current && state.scareKind === "wrong" ? SPIRIT.silenceBeforeScareMs : 0;
    const id = window.setTimeout(() => setHandOn(handKey), wait);
    return () => window.clearTimeout(id);
  }, [scene, handKey, state.scareKind, state.carton, lastHead]);

  // aftermath: the overlay mounted in the same render as the impact; the hand goes when the screen cuts to black.
  useEffect(() => {
    if (scene !== "aftermath") return;
    const id = window.setTimeout(() => setHandOff(handKey), IMPACT_MS);
    return () => window.clearTimeout(id);
  }, [scene, handKey]);

  // Leaving the flow (Skip, Read) never leaves a loop running.
  useEffect(() => {
    // The wooden box: the board's whispers end with the board (keyOpen, the hand).
    if (scene === "final" || scene === "sealed" || scene === "box" || scene === "boxFront" || scene === "keyOpen" || scene === "lettered" || scene === "head" || scene === "backHead") stopLoops(250);
  }, [scene, stopLoops]);

  const onMeta = (v: HTMLVideoElement) => {
    if (v.videoWidth && v.videoHeight) setAspect(v.videoWidth / v.videoHeight);
  };

  // The ritual counts as playback: Mute and Skip stay, and the card does not fly in again (41.12).
  const playing = scene === "greeting" || scene === "jumpscare" || scene === "card" || scene === "ritual";
  // The Dread fake-out, after the first gesture. Before it the ritual looks the same in both moods (41.3).
  const fakeOut = scene === "ritual" && card.mood === "dread" && (ritualStep === "dud" || ritualStep === "again");
  // The stage darkens and drips at the fake-out, or on the greeting's tail when a card has no ritual.
  const darkStage = state.transitioning || fakeOut;
  // Dread video cards: the opening text turns into the Ghost_Text at the fake-out and lingers over the scare.
  const showGhost = ghost !== null && state.ritual !== null && (fakeOut || scene === "jumpscare");
  // The twin is usually longer. Over a video it keeps roughly the area of the original text, so it does not
  // spill down into the ritual drawing; never below 70% of the Sender's size.
  const ghostStyle = useMemo(() => {
    const ratio = ghost ? Math.sqrt(Math.max(1, card.openingText.length) / Math.max(1, ghost.length)) : 1;
    return { ...card.overlayStyle, color: GHOST_RED_VIDEO, size: card.overlayStyle.size * Math.min(1, Math.max(0.7, ratio)) };
  }, [ghost, card.openingText, card.overlayStyle]);
  const ritual =
    scene === "ritual" && state.ritual ? (
      <Ritual key={`ritual-${state.run}`} kind={state.ritual} mood={card.mood} reduced={reduced} sfx={(n) => sfx.current?.play(n)} onDone={ritualDone} onStep={setRitualStep} />
    ) : null;
  // Exactly one onward action, named for the mood (32.6, 32.7).
  const onward = card.mood === "wish" ? { label: "Make your own card", href: "/" } : { label: "Prank someone else", href: "/create?mood=dread" };
  const finalAction =
    mode === "preview" ? (
      <button type="button" className="btn btn-primary" onClick={onClose} data-testid="prank-cta">
        {onward.label}
      </button>
    ) : (
      <Link className="btn btn-primary" href={onward.href} data-testid="prank-cta">
        {onward.label}
      </Link>
    );

  // The spirit flow's stage: a dark table with the small sealed envelope and the board, or the opened letter.
  const seanceScene = scene === "board" || scene === "opened" || scene === "hand" || scene === "aftermath";
  // The board stays (dimmed, silent) under the wrong-answer scare; the opened letter under the tooEasy one.
  const showBoard = scene === "board" || ((scene === "hand" || scene === "aftermath") && state.scareKind === "wrong" && !(startAt === "jumpscare" && state.attempts === 0));
  const showOpened = scene === "opened" || ((scene === "hand" || scene === "aftermath") && state.scareKind === "tooEasy");
  // The hand stays, frozen on its impact frame, under the cracked glass until the cut to black.
  const handMounted = state.scareKind !== null && ((scene === "hand" && handOn === handKey) || (scene === "aftermath" && handOff !== handKey));
  // The Hand_Scare and the cracked glass portal over the whole screen, in the box flow and the old seance alike.
  const scareLayers = (
    <>
      {handMounted && state.scareKind && (
        <HandScare
          key={`hand-${handKey}`}
          kind={state.scareKind}
          speed={state.attempts === 0 ? 1 : RETRY_SPEED}
          reduced={reduced}
          sfx={spiritSfx}
          onImpact={onHandImpact}
        />
      )}
      {scene === "aftermath" && state.scareKind && (
        <ImpactOverlay
          key={`impact-${handKey}`}
          kind={state.scareKind}
          recipientName={card.recipientName}
          ghostText={ghost ?? ""}
          reduced={reduced}
          // The wooden box: a wrong answer offers only Try again. "Too easy" ends here with one link to the Dread
          // creator (team decision 2026-12-04: the final message was on the letter, so no final card follows).
          hideRead={state.box && state.scareKind === "wrong"}
          onward={state.box && mode !== "preview" ? { label: "Prank someone else", href: "/create?mood=dread" } : undefined}
          onTryAgain={() => dispatch({ type: "RETRY" })}
          onRead={() => dispatch({ type: "READ" })}
          // The Creator preview covers its own Close button with this overlay, so the Sender gets one here.
          onClosePreview={mode === "preview" ? onClose : undefined}
        />
      )}
    </>
  );
  const seance = spiritFlow ? (
    <>
      {seanceScene && (
        <div
          ref={seanceRef}
          className={`seance${scene === "hand" || scene === "aftermath" ? " seance-dim" : ""}${reduced ? " seance-reduced" : ""}`}
          data-testid="seance"
          data-scene={scene}
        >
          {showBoard && (
            <>
              <div className="seance-env-row">
                <TableEnvelope theme={card.theme} open={false} />
              </div>
              <div className="seance-board">
                <SpiritBoard
                  key={`board-${state.run}-${state.attempts}`}
                  word={spirit.word}
                  clue={spirit.clue}
                  reduced={reduced}
                  sfx={spiritSfx}
                  sfxLoop={spiritLoop}
                  onResult={onSpirit}
                />
              </div>
            </>
          )}
          {showOpened && (
            <div className="seance-opened">
              <div className="seance-letter-rise">
                <OpenedLetter text={card.openingText} style={card.overlayStyle} />
              </div>
              <TableEnvelope theme={card.theme} open />
            </div>
          )}
        </div>
      )}
      {(scene === "board" || scene === "opened") && (
        <div className="player-controls">
          <button type="button" className="btn btn-ghost" onClick={toggleSound} aria-pressed={state.soundOn} data-testid="sound-toggle">
            {state.soundOn ? "Mute" : "Sound On"}
          </button>
          <button ref={skipRef} type="button" className="btn btn-ghost" onClick={() => dispatch({ type: "SKIP" })} data-testid="skip">
            Skip to Message
          </button>
        </div>
      )}
      {scareLayers}
    </>
  ) : null;

  // ---------- Carton box flow (rituals contract, "Carton box sprint") ----------
  // One CartonScene for every box scene, kept mounted into the final card (as its soft backdrop), so the photos
  // never reload. Stage-done events come back through onStageDone.
  const dread = card.mood === "dread";
  const cartonStage: CartonStage = (() => {
    switch (scene) {
      case "box":
        return "closed";
      case "opening":
        return "opening";
      case "jolt":
      case "keyLocked":
        // The box stays shut where it jolted while the key modal is locked.
        return "jolt";
      case "board":
        return "back";
      case "boxFront":
      case "keyOpen":
        return "front";
      case "lettered":
        return "lettered";
      case "letterDrop":
        return "letterDrop";
      case "head":
        return "head";
      case "backHead":
        return "backHead";
      case "boardCalm":
        return "backCalm";
      case "hand":
        // The head keeps staring through the short dark until the hand mounts.
        return handMounted ? "burst" : lastHead;
      case "aftermath":
        return "burst";
      case "final":
        return dread ? "burst" : "open";
      default:
        return "closed";
    }
  })();
  // The board stays mounted (dimmed and inert in CartonScene) while the head stares from the far box.
  const onBoard = scene === "board" || scene === "backHead" || scene === "boardCalm";
  const keyState = scene === "keyLocked" ? "locked" : scene === "keyOpen" ? "unlocked" : null;
  // Mute: Wish while the box opens; Dread everywhere after the first tap except the Hand_Scare and its overlay.
  // Skip only in the Wish opening: Dread has none.
  const showMute = dread ? scene !== "box" && scene !== "hand" && scene !== "aftermath" && scene !== "final" : scene === "opening";
  const showSkip = scene === "opening" && !dread;
  // Memoized: the light tween re-renders the Player every 50 ms, and the same element lets React skip the
  // board (two SVG faces and 26 letter buttons) on each of those renders.
  const boardKey = `board-${state.run}-${state.attempts}`;
  const hasSpirit = spirit != null;
  const boardClue = spirit?.clue ?? "";
  const boardNode = useMemo(
    () =>
      onBoard && hasSpirit ? (
        <SpiritBoard
          key={boardKey}
          entry="spell"
          liar
          word={secret}
          clue={boardClue}
          reduced={reduced}
          sfx={boardSfx}
          onResult={ignoreResult}
          onEntered={boardEntered}
        />
      ) : null,
    [onBoard, hasSpirit, boardClue, boardKey, secret, reduced, boardSfx, boardEntered],
  );
  const boxView = (
    <div
      ref={seanceRef}
      className={`box-stage carton-stage${scene === "final" && dread ? " is-backdrop" : ""}`}
      data-testid="box-stage"
      data-scene={scene}
      aria-hidden={scene === "final" && dread ? true : undefined}
    >
      <CartonScene
        theme={cartonThemeFor(card.theme)}
        mood={card.mood}
        stage={cartonStage}
        light={light}
        recipientName={card.recipientName}
        senderName={card.senderName}
        cardText={card.openingText}
        finalMessage={card.finalMessage}
        reduced={reduced}
        sfx={boxSfx}
        cardSfx={cardSfx}
        onOpenRequest={openBox}
        onStageDone={onStageDone}
        board={boardNode}
      />
    </div>
  );
  const keyModal =
    keyState && spirit ? (
      <KeyModal
        key={`key-${keyState}-${state.run}-${state.attempts}`}
        state={keyState}
        length={secret.length}
        theme={card.theme === "halloween" ? "halloween" : "christmas"}
        reduced={reduced}
        sfx={boxSfx}
        onSummon={() => dispatch({ type: "SUMMON" })}
        onSubmit={onKeySubmit}
      />
    ) : null;
  // Under the stage, so they never cover the box or the board. The row keeps its height while empty, so the box
  // does not move when they appear. At the key modal it sits above the modal's dimmed scene, so Mute stays usable.
  const boxControlRow =
    scene !== "final" ? (
      <div className={`player-controls box-controls${keyState ? " is-over-modal" : ""}${onBoard ? " is-top" : ""}`} data-testid="box-controls">
        {showMute && (
          <button type="button" className="btn btn-ghost" onClick={toggleSound} aria-pressed={state.soundOn} data-testid="sound-toggle">
            {state.soundOn ? "Mute" : "Sound On"}
          </button>
        )}
        {showSkip && (
          <button ref={skipRef} type="button" className="btn btn-ghost" onClick={() => dispatch({ type: "SKIP" })} data-testid="skip">
            Skip to Message
          </button>
        )}
      </div>
    ) : null;

  return (
    <div
      className={`player${state.box ? " player-box" : ""}`}
      data-scene={scene}
      data-mood={card.mood}
      data-mode={mode}
      data-testid="player"
      style={state.box ? ({ "--box-light": light } as CSSProperties) : undefined}
    >
      {banner}
      {state.box && (
        <>
          {boxView}
          {boxControlRow}
          {keyModal}
          {scareLayers}
        </>
      )}
      {!state.box && (
      <>
      {(scene === "sealed" || (spiritFlow && scene === "refuse")) && (
        <SealedLetter
          recipientName={card.recipientName}
          senderName={card.senderName}
          theme={card.theme}
          onOpen={open}
          openLabel={startAt === "jumpscare" ? "Play the jumpscare" : "Open Letter"}
          refusing={scene === "refuse"}
        />
      )}

      {spiritFlow ? seance : (
      <div
        style={playing ? undefined : { position: "absolute", width: 1, height: 1, overflow: "hidden", opacity: 0, pointerEvents: "none" }}
        aria-hidden={!playing}
        className="player"
      >
        {isCard ? (
          <div ref={stageRef} className="stage stage-card" data-testid="stage">
            {/* One card through the letter, the ritual and the Dread part: the same key, so it rests and resumes. */}
            {(scene === "card" || scene === "ritual") && (
              <AnimatedCard
                key={`card-${state.run}`}
                theme={card.cardTheme!}
                mood={card.mood}
                text={card.openingText}
                ghostText={ghost ?? undefined}
                style={card.overlayStyle}
                letterMs={card.greeting.durationMs}
                transitionMs={card.scare?.durationMs ?? 0}
                startAt={state.cardFrom}
                onLetterEnd={state.ritual ? () => dispatch({ type: "LETTER_ENDED" }) : undefined}
                onEnd={() => dispatch({ type: "CARD_ENDED" })}
                sfx={(n) => sfx.current?.play(n)}
              />
            )}
            {ritual}
          </div>
        ) : (
        <div ref={stageRef} className={`stage${darkStage ? " mood-dread" : ""}${playing ? " fly-in" : ""}`} data-testid="stage">
          {/* The greeting holds its last frame while the ritual waits. */}
          <video
            ref={greetingRef}
            src={card.greeting.src}
            playsInline
            preload="auto"
            muted
            disablePictureInPicture
            hidden={scene !== "greeting" && scene !== "ritual"}
            data-testid="greeting-video"
            onLoadedMetadata={(e) => onMeta(e.currentTarget)}
            onPlaying={clearWatchdog}
            onTimeUpdate={(e) => {
              const v = e.currentTarget;
              if (!state.transitioning && v.duration && v.duration - v.currentTime <= LIMITS.transitionOverlayMs / 1000) dispatch({ type: "TRANSITION_START" });
            }}
            onEnded={() => dispatch({ type: "GREETING_ENDED" })}
            onError={() => dispatch({ type: "MEDIA_ERROR" })}
          />
          {scareClip && (
          <video
            ref={scareRef}
            src={scareClip.src}
            playsInline
            preload="auto"
            muted
            disablePictureInPicture
            crossOrigin={needsGain && !corsFallback ? "anonymous" : undefined}
            hidden={scene !== "jumpscare"}
            data-testid="scare-video"
            onLoadedMetadata={(e) => scene === "jumpscare" && onMeta(e.currentTarget)}
            onPlaying={clearWatchdog}
            onEnded={() => dispatch({ type: "SCARE_ENDED" })}
            onError={() => {
              if (needsGain && !corsFallback) {
                setScareForcedMute(true);
                setCorsFallback(true);
                return;
              }
              scareErrored.current = true;
              if (scene === "jumpscare") dispatch({ type: "MEDIA_ERROR" });
            }}
          />
          )}
          <div className="mood-overlay" />
          {darkStage && <Drips />}
          {(scene === "greeting" || scene === "ritual") && (
            <div className={fakeOut ? "ghost-out" : undefined}>
              <StageText text={card.openingText} style={card.overlayStyle} frame={frame} testId="overlay-text" />
            </div>
          )}
          {showGhost && (
            <div className={`ghost-on-video ${scene === "jumpscare" ? "ghost-faint" : "ghost-in"}`}>
              <StageText text={ghost ?? ""} style={ghostStyle} frame={frame} testId="ghost-text" />
            </div>
          )}
          {ritual}
        </div>
        )}
        {playing && (
          <div className="player-controls">
            <button type="button" className="btn btn-ghost" onClick={toggleSound} aria-pressed={state.soundOn} data-testid="sound-toggle">
              {state.soundOn ? "Mute" : "Sound On"}
            </button>
            <button
              ref={skipRef}
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                greetingRef.current?.pause();
                scareRef.current?.pause();
                dispatch({ type: "SKIP" });
              }}
              data-testid="skip"
            >
              Skip to Message
            </button>
          </div>
        )}
        {playing && scareForcedMute && state.soundOn && scene === "jumpscare" && (
          <p className="status-pill" role="status">
            This clip plays silently on this browser.
          </p>
        )}
      </div>
      )}
      </>
      )}

      {scene === "error" && (
        <div className="error-panel" role="alert" data-testid="player-error">
          <p>
            <strong>{state.errorKind === "media" ? "Part of this letter could not load." : "Your browser paused the letter."}</strong>
          </p>
          <p>{state.errorKind === "media" ? "Check your connection, then continue, or go straight to the message." : "Select Continue to keep watching, or read the message now."}</p>
          <div className="player-controls">
            <button type="button" className="btn btn-primary" onClick={() => dispatch({ type: "CONTINUE" })} data-testid="error-continue">
              Continue
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => dispatch({ type: "READ_MESSAGE" })} data-testid="error-read">
              Read the message
            </button>
          </div>
        </div>
      )}

      {/* Box flow: the table and the box stay mounted, softly behind the final card (.wood-stage.is-backdrop). */}
      {scene === "final" && (
        // Focus lands here at the end so screen readers start at the message. It is not a control, so no ring;
        // the onward action keeps its own focus indicator.
        <div
          ref={finalRef}
          className={`final-wrap${state.carton && !dread ? " is-letter" : ""}`}
          data-testid="final"
          role="region"
          aria-label="Your message"
          tabIndex={-1}
          style={{ outline: "none" }}
        >
          {/* Wish in the carton: the letter on the open box is the message (team decision 2026-12-04), so only
              the onward action shows here. */}
          {!(state.carton && !dread) && <FinalCard mood={card.mood} message={card.finalMessage} style={card.finalStyle} senderName={card.senderName} />}
          {finalAction}
          {mode === "preview" && <p className="hint">In the real card this opens {card.mood === "wish" ? "the home page" : "the creator"} for the recipient.</p>}
        </div>
      )}
    </div>
  );
}