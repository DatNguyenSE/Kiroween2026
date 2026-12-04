"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SPIDER } from "@/lib/config";
import { cornerWeb, tornWeb } from "./cobweb";
import { Scene } from "./Scene";
import "./landing.css";

/**
 * The landing page (Requirement 30). Two complete scenes are stacked: Wish on the bottom, Dread on
 * top, clipped to nothing. Pulling the spider past the threshold (or clicking it, or pressing Enter)
 * runs the Unmasking: the thread snaps, everything holds for a beat, the spider falls, and a wash
 * spreads from where it lands, revealing Dread. Elements with the same `data-key` in both scenes sit
 * in the same place, so each Wish icon (and the button) appears to turn into its Dread pair as the
 * wash reaches it. The visitor stays on `/`; the Dread button opens the Dread creator.
 *
 * Per-frame work only writes transforms, opacity and clip-path, so the browser can composite it.
 */

type Phase = "idle" | "pull" | "unmask" | "fade" | "dread";

const WEBS = [
  { key: "web-tl", size: 220, seed: 11, rotate: 0 },
  { key: "web-tr", size: 250, seed: 5, rotate: 90 },
] as const;
/** The old web in the bottom-left corner of the hero, drawn at this size and scaled by CSS. */
const TORN_SIZE = 260;

const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Landing({ demo }: { demo: boolean }) {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const dreadRef = useRef<HTMLDivElement>(null);
  const rimRef = useRef<HTMLDivElement>(null);
  const hangerRef = useRef<HTMLDivElement>(null);
  const swayRef = useRef<HTMLDivElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const spiderRef = useRef<HTMLDivElement>(null);
  const warpRef = useRef<SVGAnimateElement>(null);
  const dreadCtaRef = useRef<HTMLAnchorElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timers = useRef<number[]>([]);
  const raf = useRef<number | null>(null);
  const drag = useRef({ active: false, startX: 0, startY: 0, moved: 0, dy: 0, angle: 0, id: -1 });
  const [phase, setPhase] = useState<Phase>("idle");
  const phaseRef = useRef<Phase>("idle");

  const [announce, setAnnounce] = useState("");

  const webs = useMemo(() => WEBS.map((w) => ({ ...w, web: cornerWeb(w.size, w.seed) })), []);
  const torn = useMemo(() => tornWeb(TORN_SIZE, 9, 7, 6), []);

  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const later = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  useEffect(() => {
    // Preload the sound and the next page so nothing waits when the thread snaps (design.md "Flow").
    const a = new Audio(SPIDER.sound);
    a.preload = "auto";
    audioRef.current = a;
    router.prefetch("/create?mood=dread");
    const t = timers.current;
    return () => {
      t.forEach(clearTimeout);
      if (raf.current) cancelAnimationFrame(raf.current);
      a.pause();
    };
  }, [router]);

  /** Write the pull state straight to the DOM; React does not re-render per frame. */
  const apply = useCallback((dy: number, angle: number) => {
    if (hangerRef.current) hangerRef.current.style.transform = `rotate(${angle}rad)`;
    if (threadRef.current) threadRef.current.style.transform = `scaleY(${(SPIDER.threadPx + dy) / SPIDER.threadPx})`;
    if (spiderRef.current) spiderRef.current.style.transform = `translate3d(0, ${dy}px, 0)`;
    rootRef.current?.style.setProperty("--pull", Math.min(1, Math.max(0, dy / SPIDER.pullThresholdPx)).toFixed(3));
  }, []);

  /** A damped spring back to rest, with a little bounce (30.4). */
  const springBack = useCallback(() => {
    let x = drag.current.dy;
    let a = drag.current.angle;
    let vx = 0;
    let va = 0;
    // Time only from rAF timestamps: Safari's can be on a different base than performance.now().
    let last: number | null = null;
    const step = (now: number) => {
      // Real elapsed time, capped so slow frames (Safari, throttled tabs) cannot destabilise the spring.
      const dt = last === null ? 0.016 : Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      vx += (-220 * x - 14 * vx) * dt;
      va += (-160 * a - 10 * va) * dt;
      x += vx * dt;
      a += va * dt;
      drag.current.dy = x;
      drag.current.angle = a;
      apply(x, a);
      if (Math.abs(x) < 0.3 && Math.abs(vx) < 2 && Math.abs(a) < 0.002) {
        apply(0, 0);
        drag.current.dy = 0;
        drag.current.angle = 0;
        raf.current = null;
        go("idle");
        return;
      }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    // rAF can stall (throttled or background tabs, busy WebKit): never leave the page stuck mid-pull.
    window.setTimeout(() => {
      if (phaseRef.current !== "pull" || drag.current.active) return;
      if (raf.current) cancelAnimationFrame(raf.current);
      raf.current = null;
      apply(0, 0);
      drag.current.dy = 0;
      drag.current.angle = 0;
      go("idle");
    }, 1800);
  }, [apply]);

  /** Where the wash starts: the spider's landing point. */
  const land = useCallback(() => {
    const root = rootRef.current;
    const spider = spiderRef.current;
    const dread = dreadRef.current;
    const rim = rimRef.current;
    if (!root || !spider || !dread || !rim) return;
    const box = spider.getBoundingClientRect();
    const ox = box.left + box.width / 2;
    const oy = box.top + box.height / 2;
    // clip-path uses the scene's own box, which may be scrolled.
    const scene = dread.getBoundingClientRect();
    const lx = ox - scene.left;
    const ly = oy - scene.top;
    // The circle only has to cover what is on screen. The page is long, and sizing the circle to all of
    // it would spend most of the wash below the fold. `settle` unclips the rest.
    const vx0 = -scene.left;
    const vy0 = -scene.top;
    const vx1 = vx0 + window.innerWidth;
    const vy1 = vy0 + window.innerHeight;
    const radius =
      Math.max(Math.hypot(lx - vx0, ly - vy0), Math.hypot(vx1 - lx, ly - vy0), Math.hypot(lx - vx0, vy1 - ly), Math.hypot(vx1 - lx, vy1 - ly)) + 40;

    // Each paired element changes when the wash front reaches it (nearest first).
    const reach = (el: Element) => {
      const r = el.getBoundingClientRect();
      const d = Math.hypot(r.left + r.width / 2 - ox, r.top + r.height / 2 - oy);
      // The front moves on an ease-in-out curve; this inverse is close enough for a stagger.
      return Math.round(Math.pow(Math.min(1, d / radius), 0.8) * SPIDER.washMs);
    };
    const reached = new Map<string, number>();
    // Paired elements use their Wish position; Dread-only pieces (cobwebs, rose) use their own.
    root.querySelectorAll<HTMLElement>("[data-key]").forEach((el) => {
      if (!reached.has(el.dataset.key!)) reached.set(el.dataset.key!, reach(el));
    });
    root.querySelectorAll<HTMLElement>("[data-key]").forEach((el) => el.style.setProperty("--t", `${reached.get(el.dataset.key!) ?? 0}ms`));

    const start = `circle(0px at ${lx}px ${ly}px)`;
    rim.style.transition = "none";
    dread.style.transition = "none";
    rim.style.clipPath = start;
    dread.style.clipPath = start;
    void dread.offsetWidth; // commit the start before the transition
    rim.style.transition = "";
    dread.style.transition = "";
    rim.style.clipPath = `circle(${radius + 14}px at ${lx}px ${ly}px)`;
    dread.style.clipPath = `circle(${radius}px at ${lx}px ${ly}px)`;
    root.dataset.wash = "on";

    spider.animate(
      [
        { transform: spider.style.transform + " scale(1.25, 0.7)" },
        { transform: spider.style.transform + " scale(0.95, 1.05)", offset: 0.4 },
        { transform: spider.style.transform + " translate3d(140px, 6px, 0) scale(0.8)", opacity: 0 },
      ],
      { duration: 520, easing: "cubic-bezier(.3,.7,.4,1)", fill: "forwards" },
    );

    const logoAt = reached.get("logo") ?? SPIDER.washMs / 2;
    later(logoAt, () => warpRef.current?.beginElement());
  }, []);

  /** How the Unmasking started. Only a keyboard start moves focus, so mouse and touch users see no focus ring. */
  const viaKeyboard = useRef(false);

  /** The Dread page is in place: hand it the controls (30.5, 30.13). */
  const settle = useCallback(() => {
    // Drop the inline circle so the stylesheet shows the whole Dread page, below the fold too.
    // Set the phase attribute first, so no frame shows the stylesheet's closed circle.
    if (rootRef.current) rootRef.current.dataset.phase = "dread";
    for (const el of [dreadRef.current, rimRef.current]) if (el) el.style.clipPath = "";
    go("dread");
    setAnnounce("The page has changed. Plan the scare opens the Dread creator.");
    // Focus after React drops `inert` from the Dread scene.
    if (viaKeyboard.current) requestAnimationFrame(() => dreadCtaRef.current?.focus({ preventScroll: true }));
  }, []);

  /** The thread snaps (30.5, 30.6). Must run inside the user gesture so the sound may play. */
  const snap = useCallback((source: "pointer" | "keyboard") => {
    if (phaseRef.current !== "idle" && phaseRef.current !== "pull") return;
    viaKeyboard.current = source === "keyboard";
    if (raf.current) cancelAnimationFrame(raf.current);
    // Sound is always on here; it starts with the visitor's own gesture, as browsers require.
    const audio = audioRef.current;
    if (audio) {
      audio.currentTime = 0;
      void audio.play().catch(() => undefined);
    }
    navigator.vibrate?.(25);
    setAnnounce("The page is changing.");

    if (prefersReducedMotion()) {
      go("fade");
      later(SPIDER.reducedFadeMs, settle);
      return;
    }

    go("unmask");
    const thread = threadRef.current;
    const spider = spiderRef.current;
    const hanger = hangerRef.current;
    const sway = swayRef.current;
    if (thread) {
      // The cut end springs up to the top edge.
      thread.animate(
        [
          { transform: thread.style.transform || "scaleY(1)", opacity: 1 },
          { transform: "scaleY(0)", opacity: 0 },
        ],
        { duration: 240, easing: "cubic-bezier(.2,.9,.3,1)", fill: "forwards" },
      );
    }
    if (spider && hanger && sway) {
      // Gravity points down the screen, not along the tilted thread: undo the tilt and keep the spider
      // exactly where it is on screen, then let it fall straight down.
      const before = spider.getBoundingClientRect();
      hanger.style.transform = "none";
      sway.style.animation = "none";
      spider.style.transform = "translate3d(0, 0, 0)";
      const rest = spider.getBoundingClientRect();
      const ox = before.left - rest.left;
      const oy = before.top - rest.top;
      const from = `translate3d(${ox}px, ${oy}px, 0)`;
      spider.style.transform = from;
      const fall = Math.max(120, window.innerHeight * 0.84 - before.top);
      const to = `translate3d(${ox}px, ${oy + fall}px, 0) rotate(8deg)`;
      const anim = spider.animate([{ transform: from }, { transform: to }], {
        duration: SPIDER.fallMs,
        delay: SPIDER.freezeMs,
        easing: "cubic-bezier(.55,0,1,.45)", // gravity: slow start, fast finish
        fill: "forwards",
      });
      anim.finished
        .then(() => {
          spider.style.transform = to;
          land();
        })
        .catch(() => undefined);
    }
    later(SPIDER.settleMs, settle);
  }, [land, settle]);

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (phaseRef.current !== "idle" && phaseRef.current !== "pull") return;
    if (raf.current) cancelAnimationFrame(raf.current);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // A pointer that is no longer active cannot be captured; the drag still works without capture.
    }
    drag.current = { ...drag.current, active: true, startX: e.clientX, startY: e.clientY - drag.current.dy, moved: 0, id: e.pointerId };
    go("pull");
  };
  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d.active || e.pointerId !== d.id) return;
    const rawY = e.clientY - d.startY;
    const dx = e.clientX - d.startX;
    d.moved = Math.max(d.moved, Math.hypot(dx, rawY));
    const th = SPIDER.pullThresholdPx;
    // Past the threshold the thread resists, so it feels close to breaking.
    const dy = Math.max(0, rawY <= th ? rawY : Math.min(SPIDER.maxPullPx, th + (rawY - th) * 0.45));
    d.dy = dy;
    d.angle = Math.max(-0.45, Math.min(0.45, -Math.atan2(dx, SPIDER.threadPx + dy)));
    apply(dy, d.angle);
    rootRef.current?.toggleAttribute("data-tense", dy >= th * 0.7);
  };
  const onPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d.active || e.pointerId !== d.id) return;
    d.active = false;
    rootRef.current?.removeAttribute("data-tense");
    if (d.moved < SPIDER.clickSlopPx || d.dy >= SPIDER.pullThresholdPx) snap("pointer");
    else springBack();
  };

  return (
    <div
      ref={rootRef}
      className="lp"
      data-phase={phase}
      data-testid="landing"
      style={{ ["--wash" as string]: `${SPIDER.washMs}ms`, ["--drip" as string]: `${SPIDER.logoDripMs}ms` }}
    >
      {/* ---------- Wish: an ordinary card maker ---------- */}
      <main id={phase === "dread" ? undefined : "main"} className="lp-scene lp-wish" inert={phase !== "idle" && phase !== "pull"} aria-hidden={phase === "dread" || undefined}>
        <Scene mood="wish" active={phase === "idle" || phase === "pull"} demo={demo} />
        <div className="lp-dim" aria-hidden="true" />
      </main>

      {/* ---------- The wash front ---------- */}
      <div ref={rimRef} className="lp-rim" aria-hidden="true" />

      {/* ---------- Dread: the same page, unmasked. Hidden and inert until the wash settles. ---------- */}
      <div ref={dreadRef} id={phase === "dread" ? "main" : undefined} className="lp-scene lp-dread" aria-hidden={phase !== "dread"} inert={phase !== "dread"}>
        <svg className="lp-defs" width="0" height="0" aria-hidden="true">
          <filter id="lp-warp">
            <feTurbulence type="fractalNoise" baseFrequency="0.02 0.09" numOctaves="2" seed="3" />
            <feDisplacementMap in="SourceGraphic" scale="0">
              <animate ref={warpRef} attributeName="scale" values="0;16;5;0" dur="0.65s" begin="indefinite" fill="freeze" />
            </feDisplacementMap>
          </filter>
          {/* The same liquid at logo size, for the drips under "& Dread". */}
          <filter id="lp-goo-drip" x="-200%" y="-50%" width="500%" height="250%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="1.1" result="blur" />
            <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 16 -6" />
          </filter>
          {/* Liquid: blur, then cut the alpha back to a hard edge, so nearby blobs flow into each other. */}
          <filter id="lp-goo" x="-20%" y="-20%" width="140%" height="160%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
            <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" result="goo" />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </svg>
        <Scene
          mood="dread"
          active={phase === "dread"}
          demo={demo}
          primaryRef={dreadCtaRef}
          chipsExtra={
            <>
              {/* An old web in the corner where the hero meets the occasion chips, spanning both: torn rings, hanging threads, dew. */}
              <svg className="lp-web lp-web-bl" data-key="web-bl" viewBox={`0 0 ${TORN_SIZE} ${TORN_SIZE}`} aria-hidden="true">
                {torn.spokes.map((d, i) => (
                  <path key={`s${i}`} d={d} pathLength={1} className="lp-strand lp-spoke" style={{ ["--o" as string]: `${i * 40}ms` }} />
                ))}
                {torn.rings.map((ring, j) =>
                  ring.map((d, i) => (
                    <path key={`r${j}-${i}`} d={d} pathLength={1} className="lp-strand" style={{ ["--o" as string]: `${180 + j * 60 + i * 12}ms` }} />
                  )),
                )}
                {torn.threads.map((d, i) => (
                  <path key={`t${i}`} d={d} pathLength={1} className="lp-strand lp-hang" style={{ ["--o" as string]: `${520 + i * 70}ms` }} />
                ))}
                {torn.drops.map((p, i) => (
                  <circle key={`d${i}`} cx={p.cx} cy={p.cy} r={p.r} className="lp-dew" style={{ ["--o" as string]: `${700 + i * 45}ms` }} />
                ))}
              </svg>
            </>
          }
          heroExtra={
            <>
              {webs.map((w) => (
                <svg
                  key={w.key}
                  className={`lp-web lp-${w.key}`}
                  data-key={w.key}
                  viewBox={`0 0 ${w.size} ${w.size}`}
                  width={w.size}
                  height={w.size}
                  style={{ transform: `rotate(${w.rotate}deg)` }}
                  aria-hidden="true"
                >
                  {w.web.spokes.map((d, i) => (
                    <path key={`s${i}`} d={d} pathLength={1} className="lp-strand lp-spoke" style={{ ["--o" as string]: `${i * 35}ms` }} />
                  ))}
                  {w.web.rings.map((ring, j) =>
                    ring.map((d, i) => (
                      <path key={`r${j}-${i}`} d={d} pathLength={1} className="lp-strand" style={{ ["--o" as string]: `${160 + j * 55 + i * 10}ms` }} />
                    )),
                  )}
                </svg>
              ))}
            </>
          }
        />
      </div>
      {/* ---------- The spider ---------- */}
      <div ref={hangerRef} className="lp-hanger">
        <div ref={swayRef} className="lp-sway">
          <div ref={threadRef} className="lp-thread" style={{ height: SPIDER.threadPx }} />
          <div ref={spiderRef} className="lp-spider-wrap" style={{ top: SPIDER.threadPx - 6 }}>
            <button
              type="button"
              className="lp-spider"
              aria-label="Pull the spider"
              data-testid="spider"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onClick={(e) => {
                // Pointer clicks are handled on pointerup; this is Enter or Space (detail 0).
                if (e.detail === 0) snap("keyboard");
              }}
            >
              <SpiderArt />
            </button>
          </div>
        </div>
      </div>
      <p className="lp-hint" aria-hidden={phase !== "idle"}>
        <span className="lp-hint-text">Pull me down, bro.</span>
        {/* A hand-drawn arrow curling toward the spider. */}
        <svg className="lp-hint-arrow" viewBox="0 0 44 30" aria-hidden="true">
          <path d="M2 8c9-6 22-6 30 3 3 4 5 8 6 13" />
          <path d="M31 19l7 6 3-9" />
        </svg>
      </p>


      <p className="visually-hidden" role="status">
        {announce}
      </p>
    </div>
  );
}

/** A small round spider. Legs are separate groups so they can twitch on their own. */
function SpiderArt() {
  const legs = [
    { y: -6, a: -38 },
    { y: -2, a: -14 },
    { y: 3, a: 12 },
    { y: 7, a: 36 },
  ];
  return (
    <svg viewBox="-40 -30 80 60" width="64" height="48" aria-hidden="true">
      {legs.map((l, i) => (
        <g key={i}>
          <g className="lp-leg" style={{ ["--i" as string]: i, transformOrigin: `-6px ${l.y}px` }}>
            <path d={`M-6 ${l.y} L-20 ${l.y - 12 + i * 3} L-32 ${l.y + 6 + i * 4}`} />
          </g>
          <g className="lp-leg lp-leg-r" style={{ ["--i" as string]: i, transformOrigin: `6px ${l.y}px` }}>
            <path d={`M6 ${l.y} L20 ${l.y - 12 + i * 3} L32 ${l.y + 6 + i * 4}`} />
          </g>
        </g>
      ))}
      <ellipse cx="0" cy="4" rx="11" ry="12" className="lp-body" />
      <circle cx="0" cy="-9" r="7" className="lp-body" />
      <circle cx="-3" cy="-10" r="2.6" fill="#fff" />
      <circle cx="3" cy="-10" r="2.6" fill="#fff" />
      <circle cx="-2.6" cy="-9.4" r="1.2" className="lp-pupil" />
      <circle cx="3.4" cy="-9.4" r="1.2" className="lp-pupil" />
    </svg>
  );
}
