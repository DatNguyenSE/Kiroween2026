"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { BACKDROP } from "@/lib/config";
import { backdropReducer, initialBackdropState, shouldHoldOnNavigate, showsBackdrop, stillFor, type BackdropPhase } from "./backdrop-machine";

export interface BackdropApi {
  phase: BackdropPhase;
  /** Reduced motion: nothing plays and content shows at once. */
  instant: boolean;
  failed: boolean;
  muted: boolean;
  /** Start the intro (call from the Explore click so the browser allows sound). */
  explore: () => void;
  /** Call inside the Seal & publish click, before awaiting the network, to unlock sound. */
  prime: () => void;
  /** Play the rest of the video after a successful publish. */
  playOutro: () => void;
  skipOutro: () => void;
  /** Back to the held frame (another card, leaving the page). */
  reset: () => void;
  toggleMute: () => void;
}

const noop = () => {};
const fallbackApi: BackdropApi = {
  phase: "held",
  instant: true,
  failed: false,
  muted: false,
  explore: noop,
  prime: noop,
  playOutro: noop,
  skipOutro: noop,
  reset: noop,
  toggleMute: noop,
};

const BackdropContext = createContext<BackdropApi>(fallbackApi);
export const useBackdrop = (): BackdropApi => useContext(BackdropContext);

/** First frame at or after the intro end: where a paused video sits, within one frame. */
const HELD_TOLERANCE = 0.04;

type FrameCallbackVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: (now: number, meta: { mediaTime: number }) => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

/**
 * Owns the one persistent decorative video behind `/`, `/create` and `/demo`
 * (Requirement 29). It lives in the root layout, so it survives client-side
 * navigation between those routes and is never rendered on `/c/[token]`.
 */
export function BackdropProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [state, dispatch] = useReducer(backdropReducer, { pathname, instant: false }, (init) => initialBackdropState(init.pathname, init.instant));
  const [muted, setMuted] = useState(false);
  const [ready, setReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mutedRef = useRef(muted);
  const phaseRef = useRef(state.phase);
  const stateRef = useRef(state);
  const visible = showsBackdrop(pathname);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    phaseRef.current = state.phase;
    stateRef.current = state;
  }, [state]);

  // Reduced motion: no gate, no playback, content at once (29.11).
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      if (mq.matches) dispatch({ type: "SET_INSTANT" });
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // The video may fail before React attaches its error handler (server-rendered src).
  useEffect(() => {
    if (visible && videoRef.current?.error) dispatch({ type: "LOAD_ERROR" });
  }, [visible]);

  // Mirror the phase on <html> so CSS can react without prop drilling.
  useEffect(() => {
    const el = document.documentElement;
    el.dataset.backdropPhase = state.phase;
    return () => {
      delete el.dataset.backdropPhase;
    };
  }, [state.phase]);

  // Leaving a route resets phases that only make sense there.
  const previousPath = useRef(pathname);
  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    if (shouldHoldOnNavigate(phaseRef.current, pathname)) dispatch({ type: "HOLD" });
  }, [pathname]);

  const heldSeek = BACKDROP.heldSeekSeconds;

  const startPlayback = useCallback((video: HTMLVideoElement) => {
    video.muted = mutedRef.current;
    const attempt = video.play();
    if (!attempt) return;
    attempt.catch(() => {
      // Sound can be refused. Fall back to silent playback before giving up.
      video.muted = true;
      setMuted(true);
      video.play().catch(() => dispatch({ type: "LOAD_ERROR" }));
    });
  }, []);

  // Phases that hold still: show the right frame and stay paused.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !visible) return;
    if (state.phase === "intro") {
      v.pause();
      if (v.currentTime > 0.05) v.currentTime = 0;
    } else if (state.phase === "held") {
      v.pause();
      if (Math.abs(v.currentTime - heldSeek) > HELD_TOLERANCE) v.currentTime = heldSeek;
    }
  }, [state.phase, visible, heldSeek]);

  // Intro: play from 0 and pause exactly when the first frame at or after 2.15 s shows.
  useEffect(() => {
    if (state.phase !== "introPlaying") return;
    const v = videoRef.current as FrameCallbackVideo | null;
    if (!v) {
      dispatch({ type: "INTRO_DONE" });
      return;
    }
    let done = false;
    let handle = 0;
    let raf = 0;
    const finish = () => {
      if (done) return;
      done = true;
      v.pause();
      if (Math.abs(v.currentTime - heldSeek) > HELD_TOLERANCE) v.currentTime = heldSeek;
      dispatch({ type: "INTRO_DONE" });
    };
    if (v.requestVideoFrameCallback) {
      const tick = (_now: number, meta: { mediaTime: number }) => {
        if (done) return;
        if (meta.mediaTime >= BACKDROP.introEndSeconds) finish();
        else handle = v.requestVideoFrameCallback!(tick);
      };
      handle = v.requestVideoFrameCallback(tick);
    } else {
      const poll = () => {
        if (done) return;
        if (v.currentTime >= BACKDROP.introEndSeconds) finish();
        else raf = requestAnimationFrame(poll);
      };
      raf = requestAnimationFrame(poll);
    }
    // Safety net: a stalled or hidden tab must not leave the page stuck on the gate.
    const safety = window.setTimeout(finish, 8_000);
    const onEnded = () => finish();
    v.addEventListener("ended", onEnded);
    return () => {
      done = true;
      window.clearTimeout(safety);
      v.removeEventListener("ended", onEnded);
      if (handle && v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(handle);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [state.phase, heldSeek]);

  // Outro: play the rest, end on the last frame. Ends early on error or timeout (29.7).
  useEffect(() => {
    if (state.phase !== "outroPlaying") return;
    const v = videoRef.current;
    if (!v) {
      dispatch({ type: "OUTRO_DONE" });
      return;
    }
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      dispatch({ type: "OUTRO_DONE" });
    };
    const onEnded = () => finish();
    const onError = () => {
      dispatch({ type: "LOAD_ERROR" });
    };
    v.addEventListener("ended", onEnded);
    v.addEventListener("error", onError);
    if (v.currentTime < heldSeek - HELD_TOLERANCE) v.currentTime = heldSeek;
    startPlayback(v);
    const timeout = window.setTimeout(() => {
      v.pause();
      finish();
    }, BACKDROP.outroTimeoutMs);
    return () => {
      finished = true;
      window.clearTimeout(timeout);
      v.removeEventListener("ended", onEnded);
      v.removeEventListener("error", onError);
    };
  }, [state.phase, heldSeek, startPlayback]);

  const explore = useCallback(() => {
    const current = stateRef.current;
    if (current.phase !== "intro") return;
    const v = videoRef.current;
    if (v && !current.instant && !current.failed) {
      if (v.currentTime > 0.05) v.currentTime = 0;
      startPlayback(v);
    }
    dispatch({ type: "EXPLORE" });
  }, [startPlayback]);

  const prime = useCallback(() => {
    const v = videoRef.current;
    const current = stateRef.current;
    if (!v || current.instant || current.failed || current.phase !== "held") return;
    // Starting playback inside the click lets the browser allow sound later, after the
    // network call. Volume is zeroed and playback is paused at once so nothing is heard.
    const volume = v.volume;
    v.muted = mutedRef.current;
    v.volume = 0;
    const attempt = v.play();
    if (!attempt) {
      v.volume = volume;
      return;
    }
    attempt
      .then(() => {
        if (phaseRef.current === "outroPlaying") {
          v.volume = volume;
          return;
        }
        v.pause();
        v.volume = volume;
        if (Math.abs(v.currentTime - heldSeek) > HELD_TOLERANCE) v.currentTime = heldSeek;
      })
      .catch(() => {
        v.volume = volume;
      });
  }, [heldSeek]);

  const playOutro = useCallback(() => {
    const v = videoRef.current;
    if (v) v.volume = 1;
    dispatch({ type: "PLAY_OUTRO" });
  }, []);

  const skipOutro = useCallback(() => {
    const v = videoRef.current;
    if (v) {
      v.pause();
      if (Number.isFinite(v.duration) && v.duration > 0) v.currentTime = Math.max(0, v.duration - 0.04);
    }
    dispatch({ type: "OUTRO_DONE" });
  }, []);

  const reset = useCallback(() => dispatch({ type: "HOLD" }), []);

  const toggleMute = useCallback(() => {
    setMuted((m) => {
      const next = !m;
      if (videoRef.current) videoRef.current.muted = next;
      return next;
    });
  }, []);

  const api = useMemo<BackdropApi>(
    () => ({ phase: state.phase, instant: state.instant, failed: state.failed, muted, explore, prime, playOutro, skipOutro, reset, toggleMute }),
    [state.phase, state.instant, state.failed, muted, explore, prime, playOutro, skipOutro, reset, toggleMute],
  );

  /**
   * Put a paused video on the frame its phase expects and reveal it only once it is there.
   * WebKit can ignore a seek issued before enough data has loaded, so this runs on every
   * loading event until the frame matches. Until then the matching still stays visible.
   */
  const syncFrame = useCallback(
    (v: HTMLVideoElement) => {
      const phase = stateRef.current.phase;
      if (phase === "intro") {
        if (v.currentTime > 0.05) v.currentTime = 0;
        else if (v.readyState >= 2) setReady(true);
        return;
      }
      if (phase === "held") {
        if (Math.abs(v.currentTime - heldSeek) > HELD_TOLERANCE) {
          if (v.readyState >= 1) v.currentTime = heldSeek;
          return;
        }
        if (v.readyState >= 2) setReady(true);
        return;
      }
      // Playing or ended: the video drives itself.
      if (v.readyState >= 2) setReady(true);
    },
    [heldSeek],
  );

  // Re-sync when the phase changes to one that holds still.
  useEffect(() => {
    const v = videoRef.current;
    if (v && visible && (state.phase === "held" || state.phase === "intro")) syncFrame(v);
  }, [state.phase, visible, syncFrame]);

  const activeStill = stillFor(state.phase);
  const videoShown = ready && !state.failed;

  return (
    <BackdropContext.Provider value={api}>
      {visible && (
        <div className="backdrop" aria-hidden="true" data-testid="backdrop" data-phase={state.phase} data-failed={state.failed ? "true" : undefined}>
          {(Object.keys(BACKDROP.stills) as Array<keyof typeof BACKDROP.stills>).map((key) => (
            <div key={key} className="backdrop-still" data-on={activeStill === key ? "true" : "false"} style={{ backgroundImage: `url(${BACKDROP.stills[key]})` }} />
          ))}
          <video
            ref={videoRef}
            className="backdrop-video"
            data-testid="backdrop-video"
            data-ready={videoShown ? "true" : "false"}
            src={BACKDROP.video}
            muted
            playsInline
            preload="auto"
            tabIndex={-1}
            onLoadStart={() => setReady(false)}
            onLoadedMetadata={(e) => syncFrame(e.currentTarget)}
            onLoadedData={(e) => syncFrame(e.currentTarget)}
            onCanPlay={(e) => syncFrame(e.currentTarget)}
            onSeeked={(e) => syncFrame(e.currentTarget)}
            onError={() => dispatch({ type: "LOAD_ERROR" })}
          />
          <div className="backdrop-fog backdrop-fog-a" />
          <div className="backdrop-fog backdrop-fog-b" />
          <div className="backdrop-scrim" />
          <div className="backdrop-vignette" />
          <div className="backdrop-grain" />
        </div>
      )}
      {children}
    </BackdropContext.Provider>
  );
}
