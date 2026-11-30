"use client";

import Link from "next/link";
import type { Ref } from "react";
import type { Mood } from "@/lib/cards/types";
import { Envelope, OccasionIcon, ShowCard, Sparks, Stamp, StepArt } from "./art";
import { COPY, createHref, OCCASION_CHIPS } from "./content";

/** Icon pairs: same key and position in both scenes (design.md "Icon_Pair"). */
const STICKERS = [
  { key: "balloon", wish: "/mood/wish/balloon.webp", dread: "/mood/dread/ghost.webp" },
  { key: "heart", wish: "/mood/wish/heart.webp", dread: "/mood/dread/bat.webp" },
  { key: "pumpkin", wish: "/mood/wish/pumpkin.webp", dread: "/mood/dread/witch-cat.webp" },
] as const;

interface Props {
  mood: Mood;
  /** The scene the visitor can use. Only it gets ids, so anchors and landmarks never repeat. */
  active: boolean;
  demo: boolean;
  step: number;
  onStep: (i: number) => void;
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
export function Scene({ mood, active, demo, step, onStep, primaryRef, heroExtra, chipsExtra }: Props) {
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
              <span className="lp-drips" aria-hidden="true">
                <i style={{ left: "58%" }} />
                <i style={{ left: "71%" }} />
                <i style={{ left: "86%" }} />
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
        </nav>
        <Link className="lp-pill" href={createHref(mood)} data-key="head-cta">
          {c.primary}
        </Link>
      </header>

      <section className="lp-band" aria-labelledby={id("lp-title")}>
        <Sparks mood={mood} />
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

          {/* One card, stepping out of its envelope, with the paired stickers around it. */}
          <div className="lp-art">
            <div className="lp-card" data-key="card">
              <Envelope mood={mood} className="lp-env-h" />
              <ShowCard mood={mood} theme="berry" text={c.card} className="lp-sc-h" />
              <Stamp mood={mood} className="lp-stamp-h" />
            </div>
            {STICKERS.map((s) =>
              dread ? (
                <span key={s.key} className={`lp-sticker lp-s-${s.key}`} data-key={s.key}>
                  <span className="lp-tint" style={{ ["--src" as string]: `url(${s.dread})` }} />
                </span>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={s.key} className={`lp-sticker lp-s-${s.key}`} data-key={s.key} src={s.wish} alt="" aria-hidden="true" />
              ),
            )}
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
        <div className="lp-how-list" data-key="how-list">
          <h2 id={id("how-h")} className="lp-kicker">
            {c.howLabel}
          </h2>
          <div role="tablist" aria-label={c.howLabel} aria-orientation="vertical" className="lp-tabs">
            {c.steps.map((s, i) => (
              <button
                key={s.title}
                type="button"
                role="tab"
                id={id(`how-tab-${i}`)}
                aria-selected={step === i}
                aria-controls={id("how-panel")}
                tabIndex={step === i ? 0 : -1}
                className="lp-tab"
                onClick={() => onStep(i)}
                onMouseEnter={() => onStep(i)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown" || e.key === "ArrowRight") onStep((i + 1) % c.steps.length);
                  if (e.key === "ArrowUp" || e.key === "ArrowLeft") onStep((i + c.steps.length - 1) % c.steps.length);
                }}
              >
                <span className="lp-tab-title">{s.title}</span>
                <span className="lp-tab-body">{s.body}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="lp-how-art" data-key="how-art">
          <div className="lp-how-panel" role="tabpanel" id={id("how-panel")} aria-labelledby={id(`how-tab-${step}`)}>
            <Sparks mood={mood} />
            <StepArt mood={mood} index={step} />
          </div>
          <div className="lp-how-actions">
            <a className="lp-ghost" href="#examples">
              See examples
            </a>
            <Link className="lp-pill lp-pill-solid" href={createHref(mood)}>
              {c.primary}
            </Link>
          </div>
        </div>
      </section>

      <section className="lp-examples" id={id("examples")} aria-labelledby={id("ex-h")}>
        <p className="lp-kicker lp-center">{c.examplesLabel}</p>
        <h2 id={id("ex-h")} className="lp-h2 lp-center" data-key="ex-title">
          {c.examplesTitle}
        </h2>
        <div className="lp-banners">
          {c.banners.map((b, i) => (
            <article key={b.key} className={`lp-banner lp-banner-${i}`} data-key={b.key}>
              <div className="lp-banner-copy">
                <h3>{b.title}</h3>
                <p>{b.body}</p>
                <Link className="lp-pill lp-pill-light" href={createHref(mood, b.occasion)}>
                  {b.action}
                </Link>
              </div>
              <div className="lp-banner-art">
                <Envelope mood={mood} className="lp-env-b" />
                <ShowCard mood={mood} theme={i === 0 ? "ivory" : i === 1 ? "sun" : "sky"} text={b.card} className="lp-sc-b" />
              </div>
            </article>
          ))}
        </div>
      </section>

      <footer className="lp-foot" data-key="foot">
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
