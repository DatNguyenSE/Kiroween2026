"use client";

import Link from "next/link";
import type { Ref } from "react";
import type { Mood } from "@/lib/cards/types";
import { OccasionIcon, ShowCard } from "./art";
import { HowGrid } from "./HowGrid";
import "./how.css";
import { cornerWeb } from "./cobweb";
import { bannerSrc, COPY, createHref, OCCASION_CHIPS } from "./content";

type Corner = "tl" | "tr" | "br" | "bl";
const TURN: Record<Corner, number> = { tl: 0, tr: 90, br: 180, bl: 270 };

/** A cobweb in one corner of a Dread section, spun by the wash like the hero webs (landing.css `.lp-strand`). */
function Web({ id, corner, size, seed }: { id: string; corner: Corner; size: number; seed: number }) {
  const w = cornerWeb(size, seed, 6, 5);
  return (
    <svg
      className={`lp-sweb lp-sweb-${corner}`}
      data-key={id}
      viewBox={`0 0 ${size} ${size}`}
      style={{ width: size, height: size, transform: `rotate(${TURN[corner]}deg)` }}
      aria-hidden="true"
    >
      {w.spokes.map((d, i) => (
        <path key={`s${i}`} d={d} pathLength={1} className="lp-strand lp-spoke" style={{ ["--o" as string]: `${i * 35}ms` }} />
      ))}
      {w.rings.map((ring, j) =>
        ring.map((d, i) => (
          <path key={`r${j}-${i}`} d={d} pathLength={1} className="lp-strand" style={{ ["--o" as string]: `${140 + j * 50 + i * 10}ms` }} />
        )),
      )}
    </svg>
  );
}

/**
 * What the hero letter hangs from. Wish: a champagne satin ribbon tied in a bow. Dread: a frayed hemp rope
 * coiled round a rusty nail driven through the letter. The SVG is tall and anchored at the bottom; its
 * wrapper (landing.css `.lp-cord`) sets how much of it shows, so phones get a short cord.
 */
function Cord({ mood }: { mood: Mood }) {
  if (mood === "wish") {
    return (
      <span className="lp-cord" aria-hidden="true">
        <svg viewBox="-10 0 100 460" width="100" height="460">
          <defs>
            <linearGradient id="cw-satin" x1="0" x2="1">
              <stop offset="0" stopColor="#a8762f" />
              <stop offset="0.3" stopColor="#f6e7bf" />
              <stop offset="0.5" stopColor="#e3c37f" />
              <stop offset="0.75" stopColor="#f3dfae" />
              <stop offset="1" stopColor="#9c6c28" />
            </linearGradient>
            <linearGradient id="cw-loop" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#f7e9c4" />
              <stop offset="0.55" stopColor="#dcb873" />
              <stop offset="1" stopColor="#a8762f" />
            </linearGradient>
          </defs>
          <rect x="36.5" y="0" width="7" height="424" fill="url(#cw-satin)" />
          <path d="M37.5 0V424M42.5 0V424" stroke="#fff6dc" strokeOpacity="0.45" strokeWidth="0.6" strokeDasharray="2 2.4" />
          <g transform="translate(40 424) scale(1.3) translate(-40 -424)">
          {/* tails */}
          <path d="M38 424 L27 452 L31.5 449 L33 456 L42 428 Z" fill="url(#cw-satin)" />
          <path d="M42 424 L53 452 L48.5 449 L47 456 L38 428 Z" fill="url(#cw-satin)" />
          {/* loops */}
          <path d="M40 424 C30 404 6 404 8 418 C10 432 28 434 40 424 Z" fill="url(#cw-loop)" stroke="#9c6c28" strokeWidth="0.8" />
          <path d="M40 424 C50 404 74 404 72 418 C70 432 52 434 40 424 Z" fill="url(#cw-loop)" stroke="#9c6c28" strokeWidth="0.8" />
          <path d="M38 423 C30 414 18 414 17 419 C22 418 30 419 38 423 Z" fill="#8a5c22" opacity="0.45" />
          <path d="M42 423 C50 414 62 414 63 419 C58 418 50 419 42 423 Z" fill="#8a5c22" opacity="0.45" />
          {/* knot */}
          <rect x="34.5" y="417" width="11" height="14" rx="4" fill="url(#cw-satin)" stroke="#9c6c28" strokeWidth="0.8" />
          <path d="M36.5 420.5h7" stroke="#fff6dc" strokeOpacity="0.7" strokeWidth="1" strokeLinecap="round" />
          </g>
        </svg>
      </span>
    );
  }
  return (
    <span className="lp-cord" aria-hidden="true">
      <svg viewBox="-10 0 100 460" width="100" height="460">
        <defs>
          <pattern id="cd-twist" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="translate(35.5 0)">
            <rect width="9" height="9" fill="#3d2c1e" />
            <path d="M-1 1 L10 7 L10 10 L-1 4 Z" fill="#6e5338" />
            <path d="M-1 4 L10 10" stroke="#1c130b" strokeWidth="0.9" />
            <path d="M0 1.6 L9 6.6" stroke="#9a7c58" strokeOpacity="0.5" strokeWidth="0.6" />
          </pattern>
          <linearGradient id="cd-round" x1="0" x2="1">
            <stop offset="0" stopColor="#000" stopOpacity="0.55" />
            <stop offset="0.4" stopColor="#000" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity="0.6" />
          </linearGradient>
          <radialGradient id="cd-rust" cx="0.38" cy="0.35" r="0.7">
            <stop offset="0" stopColor="#a65a2a" />
            <stop offset="0.55" stopColor="#5e2f16" />
            <stop offset="1" stopColor="#24120a" />
          </radialGradient>
        </defs>
        <rect x="35.5" y="0" width="9" height="404" fill="url(#cd-twist)" />
        <rect x="35.5" y="0" width="9" height="404" fill="url(#cd-round)" />
        {/* the rope is whipped twice, tied to a rusty iron ring, and an S-hook through the letter holds it */}
        <rect x="33" y="384" width="14" height="5" rx="2.5" fill="#5a4330" stroke="#1c130b" strokeWidth="0.8" />
        <rect x="33" y="390" width="14" height="5" rx="2.5" fill="#4c3826" stroke="#1c130b" strokeWidth="0.8" />
        <path d="M36 396 C33 404 31 412 34 420" fill="none" stroke="#3d2c1e" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M34 420 l-3 5 M34 420 l0 6 M34 420 l3 5" stroke="#5a4330" strokeWidth="0.9" strokeLinecap="round" />
        <circle cx="41" cy="408" r="7" fill="none" stroke="url(#cd-rust)" strokeWidth="3.2" />
        <path d="M41 415 C41 422 47 423 47 430 C47 437 40 439 37 434" fill="none" stroke="url(#cd-rust)" strokeWidth="3" strokeLinecap="round" />
        <path d="M44 418 C46 421 47.5 424 47.5 428" fill="none" stroke="#d08850" strokeOpacity="0.5" strokeWidth="0.8" strokeLinecap="round" />
        {/* the hole the hook goes through, with rust running down from it */}
        <path d="M38 437 C37 444 39 450 38 458" stroke="#5e2f16" strokeOpacity="0.55" strokeWidth="2.2" strokeLinecap="round" />
        <ellipse cx="38" cy="435" rx="3.2" ry="2.2" fill="#170b05" />
      </svg>
    </span>
  );
}

/**
 * The ground the page ends on, drawn over the top of the footer: a hedge with a few flowers by day, an iron
 * fence and leaning headstones in fog by night. Same width and height in both moods.
 */
function FootEdge({ mood }: { mood: Mood }) {
  if (mood === "wish") {
    return (
      <svg className="lp-foot-edge" viewBox="0 0 1200 90" preserveAspectRatio="none" aria-hidden="true">
        <path
          d="M0 90V52C40 30 70 44 100 36C130 18 170 28 200 40C240 22 280 20 310 38C350 26 380 14 420 34C450 44 490 24 530 30C560 12 610 18 640 38C680 28 720 20 760 36C790 46 830 22 870 28C900 14 950 20 980 40C1020 30 1050 18 1090 34C1120 42 1160 30 1200 40V90Z"
          fill="#4f7a3a"
        />
        <path
          d="M0 90V66C50 52 90 62 140 56C190 48 230 60 280 58C340 50 380 62 440 56C500 48 540 60 600 58C660 52 700 62 760 56C820 48 860 60 920 58C980 50 1020 62 1080 56C1130 50 1170 58 1200 56V90Z"
          fill="#3b6130"
        />
        {[
          [96, 34, "#f2a7b5"],
          [212, 40, "#fff3d6"],
          [318, 36, "#f2a7b5"],
          [452, 40, "#c9b4e8"],
          [566, 26, "#fff3d6"],
          [700, 30, "#f2a7b5"],
          [842, 30, "#fff3d6"],
          [968, 34, "#c9b4e8"],
          [1112, 36, "#f2a7b5"],
        ].map(([x, y, c]) => (
          <g key={x as number} fill={c as string}>
            <circle cx={x as number} cy={y as number} r="4.5" />
            <circle cx={(x as number) + 14} cy={(y as number) + 8} r="3.5" />
          </g>
        ))}
      </svg>
    );
  }
  const posts = Array.from({ length: 41 }, (_, i) => i * 30);
  return (
    <svg className="lp-foot-edge" viewBox="0 0 1200 90" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="fe-fog" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#c8d2dc" stopOpacity="0" />
          <stop offset="0.7" stopColor="#c8d2dc" stopOpacity="0.14" />
          <stop offset="1" stopColor="#0b0203" stopOpacity="1" />
        </linearGradient>
      </defs>
      <rect width="1200" height="90" fill="url(#fe-fog)" />
      {/* headstones behind the fence */}
      <g fill="#1d1a1c">
        <path d="M150 90V52a22 22 0 0 1 44 0V90Z" transform="rotate(-5 172 90)" />
        <path d="M520 90V58h10V46h8v12h10v8h-10V90Z" />
        <path d="M842 90V48a20 20 0 0 1 40 0V90Z" transform="rotate(6 862 90)" />
        <path d="M1060 90V60a16 16 0 0 1 32 0V90Z" />
      </g>
      <g fill="#050102">
        <rect x="0" y="40" width="1200" height="4" />
        <rect x="0" y="74" width="1200" height="4" />
        {posts.map((x, i) => (
          <path key={x} d={`M${x + 13} 90V${i % 5 === 0 ? 22 : 30}l2 -7l2 7V90Z`} transform={i % 7 === 3 ? `rotate(${i % 2 ? 4 : -5} ${x + 15} 90)` : undefined} />
        ))}
      </g>
    </svg>
  );
}

/** The logo drips: where they hang under "& Dread", how thick and long, and their own slow rhythm. */
const DRIPS = [
  { x: "57%", w: 3.5, len: 11, dur: 5.8, wait: 0.2 },
  { x: "69%", w: 2.5, len: 7, dur: 7.4, wait: 2.6 },
  { x: "80%", w: 4, len: 15, dur: 6.6, wait: 1.1 },
  { x: "92%", w: 3, len: 9, dur: 8.2, wait: 3.9 },
];

interface Props {
  mood: Mood;
  /** The scene the visitor can use. Only it gets ids, so anchors and landmarks never repeat. */
  active: boolean;
  demo: boolean;
  primaryRef?: Ref<HTMLAnchorElement>;
  /** Dread-only decoration rendered inside the hero band (cobwebs). */
  heroExtra?: React.ReactNode;
  /** Dread-only decoration in the occasion chips section (the torn web that reaches up into the hero). */
  chipsExtra?: React.ReactNode;
}

/**
 * The whole landing page in one mood: announcement bar, header, hero band with cards, occasion chips,
 * How it works, examples and footer. Elements that change into each other share a `data-key`.
 */
export function Scene({ mood, active, demo, primaryRef, heroExtra, chipsExtra }: Props) {
  const c = COPY[mood];
  const dread = mood === "dread";
  const id = (name: string) => (active ? name : undefined);
  return (
    <>
      <header className="lp-header">
        <Link href="/" className="lp-brand" data-key="logo" aria-label={dread ? "Wish and Dread, home" : "Wish, home"}>
          {dread ? (
            <span className="lp-logo-dread">
              <span className="lp-logo-w">Wish</span> <span className="lp-logo-d">&amp; Dread</span>
              {/* Blood creeping off the letters: each drip is a stem and a bead melted together by a small goo
                  filter (#lp-goo-drip), so the bead swells, stretches the neck, lets go and the stem pulls back. */}
              <span className="lp-drips" aria-hidden="true">
                {DRIPS.map((d, i) => (
                  <span
                    key={i}
                    className="lp-drip"
                    style={{ left: d.x, ["--w" as string]: `${d.w}px`, ["--len" as string]: `${d.len}px`, ["--dur" as string]: `${d.dur}s`, ["--wait" as string]: `${d.wait}s` }}
                  >
                    <b className="lp-drip-stem" />
                    <b className="lp-drip-bead" />
                  </span>
                ))}
              </span>
            </span>
          ) : (
            <span className="lp-logo-wish">Wish</span>
          )}
        </Link>
        <nav className="lp-nav" aria-label="Main">
          <a href="#occasions">Occasions</a>
          <a href="#how">How it works</a>
          <a href="#examples">Examples</a>
          {/* Dread only, and only while the Demo_Switch is on: a shortcut to the judge demo. */}
          {dread && demo && (
            <>
              <span className="lp-nav-sep" aria-hidden="true">
                |
              </span>
              <Link href="/demo" className="lp-nav-judges" data-testid={active ? "nav-demo" : undefined}>
                for judges <span aria-hidden="true">👻</span>
              </Link>
            </>
          )}
        </nav>
        {/* Phones and tablets hide the nav, so the judge shortcut sits alone on the right (landing.css). */}
        {dread && demo && (
          <Link href="/demo" className="lp-judges-m" data-testid={active ? "nav-demo-mobile" : undefined}>
            for judges <span aria-hidden="true">👻</span>
          </Link>
        )}
        {/* No create button in the header (team decision 2026-12-04): the hero has the one call to action. */}
      </header>

      <section className="lp-band" aria-labelledby={id("lp-title")}>
        {/* The garden by day, or the same place as a graveyard by night. */}
        <div className="lp-stage" data-key="stage" aria-hidden="true">
          {/* Phones get a crop of the fence, gate and tree only (scripts/crop-garden-mobile.ts). */}
          <picture>
            <source media="(max-width: 820px)" srcSet={`/mood/scene/garden-${mood}-mobile.webp`} />
            <img className="lp-stage-img" src={`/mood/scene/garden-${mood}.webp`} alt="" />
          </picture>
          <span className="lp-fog" />
        </div>
        {heroExtra}
        <div className="lp-band-inner">
          <div className="lp-copy">
            <h1 id={id("lp-title")} className="lp-title" data-key="title">
              {c.headline}
            </h1>
            <p className="lp-sub" data-key="sub">
              {c.sub}
            </p>
            <div className="lp-cta-row">
              {dread ? (
                <Link ref={primaryRef} className="lp-cta lp-cta-dread" href={createHref("dread")} data-key="cta" data-testid="create-dread">
                  <span className="bb-goo" aria-hidden="true">
                    <span className="bb-body" />
                    {/* Bulges that melt the bottom edge, then drops that gather, stretch and let go. */}
                    <b style={{ ["--s" as string]: "22px" }} />
                    <b style={{ ["--s" as string]: "28px" }} />
                    <b style={{ ["--s" as string]: "20px" }} />
                    <i style={{ ["--s" as string]: "20px", ["--d" as string]: "4.6s", ["--w" as string]: "0.2s" }} />
                    <i style={{ ["--s" as string]: "24px", ["--d" as string]: "6.2s", ["--w" as string]: "1.9s" }} />
                    <i style={{ ["--s" as string]: "18px", ["--d" as string]: "5.1s", ["--w" as string]: "3.3s" }} />
                  </span>
                  <span className="bb-gloss" aria-hidden="true" />
                  <span className="lp-cta-label">{c.primary}</span>
                </Link>
              ) : (
                <Link ref={primaryRef} className="lp-cta" href={createHref("wish")} data-key="cta" data-testid="create-wish">
                  {c.primary}
                </Link>
              )}
              <a className="lp-ghost" href="#how" data-key="cta2">
                {c.secondary}
              </a>
            </div>
          </div>

          <div className="lp-hero-card" data-key="card" aria-hidden="true">
            <div className="lp-swing">
              <Cord mood={mood} />
              <ShowCard mood={mood} theme="xmas" text={c.card} className="lp-mailcard" deco="holly" />
            </div>
          </div>
        </div>
      </section>

      <section className="lp-occasions" id={id("occasions")} aria-label={c.chipsLabel}>
        {chipsExtra}
        <ul className="lp-chips">
          {OCCASION_CHIPS.map((o, i) => (
            <li key={o.id} data-key={`chip-${o.id}`}>
              <Link className="lp-chip" href={createHref(mood, o.id)} style={{ ["--c" as string]: i }} data-testid={active ? `chip-${o.id}` : undefined}>
                <span className="lp-chip-dot">
                  <OccasionIcon id={o.id} />
                </span>
                {o.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="lp-how" id={id("how")} aria-labelledby={id("how-h")}>
        {dread && (
          <>
            <Web id="w-how-tl" corner="tl" size={190} seed={21} />
            <Web id="w-how-br" corner="br" size={230} seed={22} />
          </>
        )}
        <div className="lp-how-head">
          <h2 id={id("how-h")} className="lp-kicker">
            {c.howLabel}
          </h2>
          <p className="lp-how-title">{c.howTitle}</p>
        </div>
        <HowGrid mood={mood} steps={c.steps} />
        <div className="lp-how-actions">
          <a className="lp-ghost" href="#examples">
            See examples
          </a>
          <Link className="lp-pill lp-pill-solid" href={createHref(mood)}>
            {c.primary}
          </Link>
        </div>
      </section>

      <section className="lp-examples" id={id("examples")} aria-labelledby={id("ex-h")}>
        {dread && (
          <>
            <Web id="w-ex-tr" corner="tr" size={210} seed={31} />
            <Web id="w-ex-bl" corner="bl" size={170} seed={32} />
          </>
        )}
        <p className="lp-kicker lp-center">{c.examplesLabel}</p>
        <h2 id={id("ex-h")} className="lp-h2 lp-center" data-key="ex-title">
          {c.examplesTitle}
        </h2>
        <div className="lp-banners">
          {c.banners.map((b, i) => (
            <article
              key={b.key}
              className={`lp-banner lp-banner-${i} lp-banner-${b.scene}`}
              data-key={b.key}
              data-testid={active ? `banner-${b.occasion}` : undefined}
            >
              {dread && <Web id={`w-${b.key}`} corner={i === 1 ? "bl" : "tr"} size={i === 0 ? 170 : 120} seed={40 + i} />}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="lp-banner-img" src={bannerSrc(b.scene, mood)} alt="" loading="lazy" aria-hidden="true" />
              {dread && <span className="lp-banner-fog" aria-hidden="true" />}
              <div className="lp-banner-copy">
                <h3>{b.title}</h3>
                <p>{b.body}</p>
                <Link className="lp-pill lp-pill-light" href={createHref(mood, b.occasion)}>
                  {b.action}
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <footer className="lp-foot" data-key="foot">
        <FootEdge mood={mood} />
        {dread && <Web id="w-foot" corner="tr" size={130} seed={51} />}
        <div className="lp-foot-inner">
          <span className="lp-foot-brand">{dread ? "Wish & Dread" : "Wish"}</span>
          <p>{c.footLine}</p>
          <nav aria-label="Footer" className="lp-foot-links">
            <Link href={createHref(mood)}>{c.primary}</Link>
            {demo && (
              <Link href="/demo" data-testid={active ? "open-demo" : undefined}>
                Open the judge demo
              </Link>
            )}
          </nav>
        </div>
      </footer>
    </>
  );
}
