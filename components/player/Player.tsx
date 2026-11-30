"use client";

import Link from "next/link";
import { useCallback, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { dbToLinear } from "@/lib/audio-rules";
import { LIMITS } from "@/lib/config";
import type { PlayableCard } from "@/lib/cards/types";
import { Drips } from "../decor";
import { initialMoodState, MOOD_COPY, moodReducer, type Mood } from "../mood/mood-machine";
import { MoodLayers, originFrom, type MoodOrigin } from "../mood/MoodLayers";
import { MoodPicker } from "../mood/MoodPicker";
import { FinalCard } from "./FinalCard";
import { initialPlayerState, playerReducer } from "./player-machine";
import { SealedLetter } from "./SealedLetter";
import { StageText } from "./StageText";
import { useFrame } from "./useFrame";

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

/**
 * The one player used by the creator preview, the recipient view and the
 * judge demo (Requirement 4.2, 18.2), so text layout, transitions and audio
 * rules are identical everywhere.
 */
export function Player({ card, mode, startAt = "greeting", onClose, banner }: Props) {
  const [state, dispatch] = useReducer(playerReducer, initialPlayerState);
  // The recipient picks a Wish or Dread card after Open Letter. Previews skip it (Requirement 30.8).
  const withChoice = mode !== "preview";
  const [moodState, moodDispatch] = useReducer(moodReducer, undefined, () => initialMoodState(false));
  const [moodOrigin, setMoodOrigin] = useState<MoodOrigin>({ x: 0, y: 0, r: 0 });
  const greetingRef = useRef<HTMLVideoElement>(null);
  const scareRef = useRef<HTMLVideoElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const scareErrored = useRef(false);
  const watchdog = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [aspect, setAspect] = useState(9 / 16);
  // When the pair rule needs attenuation but Web Audio is unavailable, the scare stays silent (Requirement 13.5).
  const [scareForcedMute, setScareForcedMute] = useState(false);
  const [corsFallback, setCorsFallback] = useState(false);
  const sceneRef = useRef<string>("sealed");
  const frame = useFrame(stageRef, aspect);
  const needsGain = card.scare.hasAudio && card.scareGainDb < -0.05;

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
  const beginGreeting = (event: "OPEN" | "PICK") => {
    const g = greetingRef.current;
    const s = scareRef.current;
    dispatch({ type: event });
    if (g) g.currentTime = 0;
    playVideo(g, true);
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
    setupAudio();
    void audioCtx.current?.resume();
    if (startAt === "jumpscare") {
      dispatch({ type: "OPEN_AT_SCARE" });
      if (s) s.currentTime = 0;
      playVideo(s, true);
      return;
    }
    // Nothing plays until the recipient picks a card; that tap starts the greeting.
    if (withChoice) {
      dispatch({ type: "OPEN_TO_CHOICE" });
      return;
    }
    beginGreeting("OPEN");
  };
  const onSpreadDone = useCallback(() => moodDispatch({ type: "SPREAD_DONE" }), []);
  const pickCard = (e: React.MouseEvent<HTMLButtonElement>, mood: Mood) => {
    setMoodOrigin(originFrom(e.currentTarget));
    moodDispatch({ type: "PICK", mood });
    void audioCtx.current?.resume();
    beginGreeting("PICK");
  };
  const scene = state.scene;
  // Reduced motion: no spreading wash, the new look shows at once.
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      if (mq.matches) moodDispatch({ type: "SET_INSTANT" });
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);
  const scareMuted = !state.soundOn || scareForcedMute;
  useEffect(() => {
    sceneRef.current = scene;
  }, [scene]);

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
  }, []);

  const toggleSound = () => {
    const next = !state.soundOn;
    void audioCtx.current?.resume();
    if (greetingRef.current) greetingRef.current.muted = !next;
    if (scareRef.current) scareRef.current.muted = !next || scareForcedMute;
    dispatch({ type: next ? "SOUND_ON" : "MUTE" });
  };

  const onMeta = (v: HTMLVideoElement) => {
    if (v.videoWidth && v.videoHeight) setAspect(v.videoWidth / v.videoHeight);
  };

  const playing = scene === "greeting" || scene === "jumpscare";
  const finalAction =
    mode === "preview" ? (
      <button type="button" className="btn btn-primary" onClick={onClose} data-testid="prank-cta">
        Prank someone else
      </button>
    ) : (
      <Link className="btn btn-primary" href="/create" data-testid="prank-cta">
        Prank someone else
      </Link>
    );

  return (
    <div className="player" data-scene={scene} data-mood={moodState.mood ?? undefined} data-testid="player">
      {banner}
      {scene === "sealed" && (
        <SealedLetter recipientName={card.recipientName} senderName={card.senderName} onOpen={open} openLabel={startAt === "jumpscare" ? "Play the jumpscare" : "Open Letter"} />
      )}

      <p className="visually-hidden" role="status" data-testid="mood-announce">
        {moodState.mood ? MOOD_COPY[moodState.mood].announce : ""}
      </p>
      {scene === "choose" && <MoodPicker onPick={pickCard} onSkip={() => dispatch({ type: "SKIP" })} />}
      <MoodLayers
        phase={moodState.phase}
        mood={moodState.mood}
        origin={moodOrigin}
        hideItems={scene === "jumpscare"}
        onSpreadDone={onSpreadDone}
      />
      <div
        style={playing ? undefined : { position: "absolute", width: 1, height: 1, overflow: "hidden", opacity: 0, pointerEvents: "none" }}
        aria-hidden={!playing}
        className="player"
      >
        <div ref={stageRef} className={`stage${state.transitioning ? " mood-dread" : ""}`} data-testid="stage">
          <video
            ref={greetingRef}
            src={card.greeting.src}
            playsInline
            preload="auto"
            muted
            disablePictureInPicture
            hidden={scene !== "greeting"}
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
          <video
            ref={scareRef}
            src={card.scare.src}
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
          <div className="mood-overlay" />
          {scene === "greeting" && <Drips />}
          {scene === "greeting" && <StageText text={card.openingText} style={card.overlayStyle} frame={frame} testId="overlay-text" />}
        </div>
        {playing && (
          <div className="player-controls">
            <button type="button" className="btn btn-ghost" onClick={toggleSound} aria-pressed={state.soundOn} data-testid="sound-toggle">
              {state.soundOn ? "Mute" : "Sound On"}
            </button>
            <button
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

      {scene === "final" && (
        <div className="final-wrap" data-testid="final">
          <FinalCard message={card.finalMessage} style={card.finalStyle} senderName={card.senderName} />
          {finalAction}
          {mode === "preview" && <p className="hint">In the real card this opens the creator for the recipient.</p>}
        </div>
      )}
    </div>
  );
}
