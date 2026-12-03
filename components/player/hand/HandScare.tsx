"use client";

import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { HandClock } from "./HandCanvas";
import { HandFallback2D } from "./HandFallback2D";
import { HAND_MS, handTimes, type HandKind, type HandPhase } from "./timeline";

/**
 * The Hand_Scare (rituals contract, "Spirit board sprint"): a severed hand bursts out of the torn
 * envelope, crawls at the lens like a spider, freezes, leaps and slams its palm on the glass.
 *
 *   <HandScare kind="wrong" | "tooEasy" speed={1 | 1.4} reduced sfx onImpact onDone />
 *
 * A fixed full-viewport overlay (portal to document.body, z-index 1000). `onImpact` fires at the palm
 * slam, `onDone` 400 ms later (both divided by `speed`). Each fires once. Without WebGL, or if the 3D
 * scene fails or takes longer than 3 s to load, a 2D hand plays the same timeline.
 * Sounds: "crawl" at the start and when it starts walking, "whoosh" at the leap, "slam" at the impact.
 */
export interface HandScareProps {
  kind: HandKind;
  speed?: number;
  reduced?: boolean;
  sfx?: (name: string) => void;
  onImpact?: () => void;
  onDone?: () => void;
  /** Dev review only (`/dev/hand?at=ms`): hold the 3D scene at this speed-1 millisecond. */
  debugAtMs?: number | null;
}

const HandCanvas = dynamic(() => import("./HandCanvas"), { ssr: false, loading: () => null });

let preloadPromise: Promise<void> | null = null;

/**
 * Loads the three.js code and the hand model and warms the shader compiler, so the scare starts
 * without a wait. Safe to call more than once; never rejects.
 */
export function preloadHand(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (!preloadPromise) {
    preloadPromise = import("./HandCanvas")
      .then(async (m) => {
        m.warmHand();
        await warmShaders();
      })
      .catch(() => undefined);
  }
  return preloadPromise;
}

/** Compiles the skin and post programs once in a throwaway context (driver shader caches keep them). */
async function warmShaders() {
  if (!hasWebGL()) return;
  try {
    const THREE = await import("three");
    const { createBloodPoolMaterial, createBoneMaterial, createNailMaterial, createPaperMaterial, createSkinMaterial, createTableMaterial, createWoundMaterial } = await import("./materials");
    const r = new THREE.WebGLRenderer({ antialias: false });
    r.setSize(4, 4);
    const sc = new THREE.Scene();
    sc.add(new THREE.SpotLight());
    sc.add(new THREE.Mesh(new THREE.BoxGeometry(), createSkinMaterial(0.07).material));
    const tex = new THREE.DataTexture(new Uint8Array([40, 40, 40, 255]), 1, 1);
    tex.needsUpdate = true;
    for (const m of [createTableMaterial(tex), createPaperMaterial(tex), createWoundMaterial(), createNailMaterial(), createBoneMaterial(), createBloodPoolMaterial()]) sc.add(new THREE.Mesh(new THREE.PlaneGeometry(), m));
    r.compile(sc, new THREE.PerspectiveCamera());
    r.dispose();
    r.forceContextLoss();
  } catch {
    /* the real scene compiles on its own */
  }
}

const noSubscribe = () => () => {};
let webglCache: boolean | null = null;
const webglSnapshot = () => (webglCache ??= hasWebGL());
const bodySnapshot = () => document.body;

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

class SceneBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function HandScare({ kind, speed = 1, reduced = false, sfx, onImpact, onDone, debugAtMs = null }: HandScareProps) {
  const host = useSyncExternalStore(noSubscribe, bodySnapshot, () => null);
  const webgl = useSyncExternalStore(noSubscribe, webglSnapshot, () => true);
  const [failed, setFailed] = useState(false);
  const mode: "3d" | "2d" = webgl && !failed ? "3d" : "2d";
  const [phase, setPhase] = useState<HandPhase>("emerge");
  const [shown, setShown] = useState(false);
  const clock = useRef<HandClock>({ start: null });
  const timers = useRef<number[]>([]);
  const impacted = useRef(false);
  const cb = useRef({ sfx, onImpact, onDone });
  useEffect(() => {
    cb.current = { sfx, onImpact, onDone };
  });

  const fireImpact = useCallback(() => {
    if (impacted.current || clock.current.start == null) return;
    impacted.current = true;
    setPhase("impact");
    try {
      cb.current.sfx?.("slam");
    } catch {
      /* sound is optional */
    }
    cb.current.onImpact?.();
  }, []);
  const start = useCallback(() => {
    if (clock.current.start != null) return;
    clock.current.start = performance.now();
    setShown(true);
    const t = handTimes(speed, reduced);
    const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
    const play = (n: string) => {
      try {
        cb.current.sfx?.(n);
      } catch {
        /* sound is optional */
      }
    };
    if (!reduced) {
      play("crawl");
      at(t.emergeEnd, () => {
        setPhase("crawl");
        play("crawl");
      });
      at(t.crawlEnd, () => setPhase("leap"));
      at(t.freezeEnd, () => play("whoosh"));
    }
    // The 3D scene calls fireImpact in the frame the leap ends; the timer covers the 2D hand and stalls.
    at(t.leapEnd, () => fireImpact());
    at(t.done, () => cb.current.onDone?.());
  }, [speed, reduced, fireImpact]);


  const fallback = useCallback(() => {
    setFailed(true);
    start();
  }, [start]);

  useEffect(() => {
    // Without WebGL the 2D hand starts at once; otherwise wait for the 3D scene, at most readyTimeoutMs.
    const id = window.setTimeout(
      () => {
        if (clock.current.start == null) fallback();
      },
      webgl ? HAND_MS.readyTimeoutMs : 0,
    );
    return () => window.clearTimeout(id);
  }, [webgl, fallback]);

  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), []);

  if (!host) return null;
  return createPortal(
    <div
      data-testid="hand-scare"
      data-phase={phase}
      data-kind={kind}
      data-render={mode}
      role="img"
      aria-label="A severed hand crawls out of the envelope and leaps at you."
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        background: "#000",
        overflow: "hidden",
        touchAction: "none",
        opacity: reduced ? (shown ? 1 : 0) : 1,
        transition: reduced ? `opacity ${Math.round(HAND_MS.reducedFadeMs / speed)}ms ease-out` : undefined,
      }}
    >
      {mode === "3d" ? (
        <SceneBoundary onError={fallback}>
          <HandCanvas clock={clock} speed={speed} reduced={reduced} onReady={start} onError={fallback} debugAtMs={debugAtMs} onImpactFrame={debugAtMs == null && !reduced ? fireImpact : undefined} />
        </SceneBoundary>
      ) : (
        <HandFallback2D clock={clock} speed={speed} reduced={reduced} />
      )}
    </div>,
    host,
  );
}

export default HandScare;
