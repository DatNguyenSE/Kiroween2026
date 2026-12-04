"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { scareGainDb } from "@/lib/audio-rules";
import { AUTO_STYLES, CARD_AUTO_OVERLAY, suggestText } from "@/lib/cards/defaults";
import { timedDurationMs } from "@/lib/cards/duration";
import { spiritDefaults } from "@/lib/cards/spirit";
import { OCCASIONS, type Mood, type OccasionId, type PlayableCard, type PlayableClip, type Slot, type TextStyle } from "@/lib/cards/types";
import { ALLOWED_UPLOAD_MIME, LIMITS, TEXT_LIMITS } from "@/lib/config";
import { templateFor, themeOf, type TemplateEntry } from "@/lib/templates";
import { OccasionIcon } from "../landing/art";
import { AnimatedCard } from "../player/AnimatedCard";
import { FinalCard } from "../player/FinalCard";
import { Player } from "../player/Player";
import { StageText } from "../player/StageText";
import { useFrame } from "../player/useFrame";
import { SharePanel } from "./SharePanel";
import { emptySlot, SlotPicker, type SlotState } from "./SlotPicker";
import { StyleControls } from "./StyleControls";
import { TypingCritters } from "./TypingCritters";
import { completeUpload, putFile, readLocalDuration, signUpload, UploadError } from "./uploader";
import { GhostTwinLine } from "./GhostTwinLine"; // haunted creator (43)
import { hauntedVoice, HoldToSeal } from "./HoldToSeal"; // haunted creator (43)
import { spiritFieldErrors, SpiritFields } from "./SpiritFields"; // spirit board (45)

interface Props {
  /** Wish: one greeting clip, no jumpscare. Dread: greeting and jumpscare (Requirement 31). */
  mood: Mood;
  /** Pre-selected from a home page occasion chip. */
  initialOccasion?: OccasionId;
}

/** Words that change with the mood. Labels and actions keep the same names in both. */
const COPY: Record<Mood, { openingLabel: string; finalLabel: string; clipsHelp: string; greetingTitle: string }> = {
  wish: {
    openingLabel: "On the card (they read it before opening the box)",
    finalLabel: "Your message (shown once the box is open)",
    clipsHelp: "The clip plays first, with your opening text on top. Your final message follows.",
    greetingTitle: "Greeting clip",
  },
  dread: {
    openingLabel: "On the card (keep it sweet, they suspect nothing)",
    finalLabel: "The letter inside (the sincere part, shown last)",
    clipsHelp: "The greeting plays first. When it ends, the jumpscare starts on its own. Pick each one separately.",
    greetingTitle: "1. Greeting clip",
  },
};

type FieldName = "recipientName" | "openingText" | "finalMessage" | "senderName" | "customOccasion" | "greeting" | "scare" | "spiritWord" | "spiritClue"; // spirit board (45)
type FieldErrors = Partial<Record<FieldName, string>>;

/**
 * The Creator runs as three steps in both moods (who, words, seal), one decision per screen. They open in order: a step unlocks once every
 * step before it is complete, and Back is always allowed. All state lives in the Creator, so moving between
 * steps never loses text, styling or an upload in progress.
 */
type StepId = "who" | "words" | "clips" | "style" | "seal";
const STEPS: StepId[] = ["who", "words", "clips", "style", "seal"];
const STEP_COPY: Record<Mood, { label: string; title: string }[]> = {
  wish: [
    { label: "Who it's for", title: "Who is it for?" },
    { label: "Your words", title: "What do you want to say?" },
    { label: "The clip", title: "Pick your clip" },
    { label: "Style", title: "Make it look right" },
    { label: "Preview & seal", title: "Preview and seal" },
  ],
  dread: [
    { label: "The victim", title: "Who is the victim?" },
    { label: "Sweet words", title: "Say something sweet" },
    { label: "The scare", title: "Hide the scare" },
    { label: "Dress it up", title: "Dress it up" },
    { label: "Rehearse & seal", title: "Rehearse and seal" },
  ],
};
/** Where each field lives, so a failed publish can open the step that needs attention. */
const FIELD_STEP: Record<FieldName, StepId> = {
  recipientName: "who",
  customOccasion: "who",
  openingText: "words",
  finalMessage: "words",
  senderName: "words",
  greeting: "clips",
  scare: "clips",
  spiritWord: "words", // spirit board (45)
  spiritClue: "words", // spirit board (45)
};
// spirit board (45): Dread spells a secret word instead of picking clips, so its wizard has no "clips" step
// (the slots keep the occasion's Dread Template, so publishing and the 30 s check are unchanged).
// No "style" step in either mood (team decision 2026-12-04): the card on the table and the letter have fixed
// art, so the text styling had nothing to show. Cards keep Auto Style.
// The box flow plays no clip, so neither mood has a "clips" step either; the slots keep the occasion's
// Template, so publishing and the 30 s check are unchanged.
const SKIP_FOR: Record<Mood, StepId[]> = { wish: ["clips", "style"], dread: ["clips", "style"] };
const STEPS_FOR: Record<Mood, StepId[]> = { wish: STEPS.filter((s) => !SKIP_FOR.wish.includes(s)), dread: STEPS.filter((s) => !SKIP_FOR.dread.includes(s)) }; // spirit board (45)
const STEP_COPY_FOR: Record<Mood, typeof STEP_COPY> = {
  wish: { ...STEP_COPY, wish: STEP_COPY.wish.filter((_, i) => !SKIP_FOR.wish.includes(STEPS[i])) },
  dread: { ...STEP_COPY, dread: STEP_COPY.dread.filter((_, i) => !SKIP_FOR.dread.includes(STEPS[i])) },
}; // spirit board (45)

const newRequestId = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).replace(/[^A-Za-z0-9_-]/g, "");

export function Creator({ mood, initialOccasion }: Props) {
  const STEPS = STEPS_FOR[mood]; // spirit board (45): shadows the module list in this component
  const STEP_COPY = STEP_COPY_FOR[mood]; // spirit board (45): labels in the same order as STEPS
  const auto = AUTO_STYLES[mood];
  const slotList: Slot[] = mood === "wish" ? ["greeting"] : ["greeting", "scare"];
  const copy = COPY[mood];
  const say = hauntedVoice(mood); // haunted creator (43): Dread wording for the Creator's own errors
  const [recipientName, setRecipientName] = useState("");
  const [occasion, setOccasionState] = useState<OccasionId>(initialOccasion ?? "christmas");
  // Each occasion brings its own Template in this mood (35.3).
  const template: TemplateEntry = templateFor(occasion, mood);
  const isCard = template.kind === "card";
  // Christmas and Halloween only (carton box sprint): no custom occasion name any more.
  const customOccasion = "";
  const [openingDraft, setOpeningText] = useState("");
  const [finalDraft, setFinalMessage] = useState("");
  const [edited, setEdited] = useState({ opening: false, final: false });
  const [senderName, setSenderName] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [spiritWord, setSpiritWord] = useState(""); // spirit board (45)
  const [spiritClue, setSpiritClue] = useState(""); // spirit board (45)
  const [slots, setSlots] = useState<Record<Slot, SlotState>>({ greeting: emptySlot(), scare: emptySlot() });
  const [styleMode, setStyleMode] = useState<"auto" | "custom">("auto");
  const [overlayStyle, setOverlayStyle] = useState<TextStyle>(auto.overlay);
  const [overlayMoved, setOverlayMoved] = useState(false);
  const [finalStyle, setFinalStyle] = useState<TextStyle>(auto.final);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [preview, setPreview] = useState<null | "full" | "jumpscare">(null);
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState<{ token: string; path: string; expiryAt: string; anonymous: boolean } | null>(null);
  const [step, setStep] = useState<StepId>("who");
  const [visited, setVisited] = useState<ReadonlySet<StepId>>(() => new Set<StepId>(["who"]));
  const rootRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const stepMoved = useRef(false);

  const requestId = useRef(newRequestId());
  const [hydrated, setHydrated] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setHydrated(true), []);
  const slotsRef = useRef(slots);
  useEffect(() => {
    slotsRef.current = slots;
  }, [slots]);

  // Editable defaults from occasion and name; user edits are never overwritten (Requirement 1.2).
  const suggestion = suggestText(occasion, recipientName, customOccasion, mood);
  const openingText = edited.opening ? openingDraft : suggestion.opening;
  const finalMessage = edited.final ? finalDraft : suggestion.final;

  const patchSlot = useCallback((slot: Slot, patch: Partial<SlotState>) => {
    setSlots((prev) => ({ ...prev, [slot]: { ...prev[slot], ...patch } }));
  }, []);

  const runProcess = useCallback(
    async (slot: Slot, assetId: string, secret: string) => {
      patchSlot(slot, { phase: "processing", message: undefined, retryStage: undefined });
      try {
        const status = await completeUpload(assetId, secret);
        if (status.status === "safe") patchSlot(slot, { phase: "safe", server: status });
        else if (status.status === "rejected") patchSlot(slot, { phase: "rejected", server: status, message: status.message ?? "This file was rejected." });
        else patchSlot(slot, { phase: "failed", retryStage: "process", message: "Processing did not finish. Select Retry." });
      } catch (e) {
        const err = e as UploadError;
        patchSlot(slot, { phase: "failed", retryStage: err.retryable ? "process" : undefined, message: err.message });
      }
    },
    [patchSlot],
  );

  const runUpload = useCallback(
    async (slot: Slot, file: File) => {
      try {
        let { assetId, secret } = slotsRef.current[slot];
        let target: Parameters<typeof putFile>[0] | undefined;
        if (!assetId || !secret || slotsRef.current[slot].retryStage !== "upload") {
          const signed = await signUpload(slot, file);
          assetId = signed.assetId;
          secret = signed.secret;
          target = signed.upload;
          uploadTargets.current[slot] = signed.upload;
        } else {
          target = uploadTargets.current[slot];
        }
        patchSlot(slot, { assetId, secret, phase: "uploading", progress: 0 });
        await putFile(target!, file, (p) => patchSlot(slot, { progress: p }));
        await runProcess(slot, assetId!, secret!);
      } catch (e) {
        const err = e as UploadError;
        patchSlot(slot, { phase: "failed", retryStage: err.retryable ? "upload" : undefined, message: err.message });
      }
    },
    [patchSlot, runProcess],
  );
  const uploadTargets = useRef<Partial<Record<Slot, Parameters<typeof putFile>[0]>>>({});
  const files = useRef<Partial<Record<Slot, File>>>({});

  const onFile = async (slot: Slot, file: File) => {
    const prev = slotsRef.current[slot];
    if (prev.localUrl) URL.revokeObjectURL(prev.localUrl);
    files.current[slot] = file;
    const localUrl = URL.createObjectURL(file);
    setSlots((s) => ({ ...s, [slot]: { kind: "upload", phase: "checking", progress: 0, fileName: file.name, localUrl } }));
    // Fast client checks; the server repeats every check on the real bytes.
    if (!(ALLOWED_UPLOAD_MIME as readonly string[]).includes(file.type)) {
      patchSlot(slot, { phase: "rejected", message: "This file type is not supported. Use an MP4 (H.264) or WebM video." });
      return;
    }
    if (file.size > LIMITS.maxUploadBytes) {
      patchSlot(slot, { phase: "rejected", message: `This file is ${(file.size / 1048576).toFixed(1)} MB. The limit is ${LIMITS.maxUploadBytes / 1048576} MB per clip.` });
      return;
    }
    const d = await readLocalDuration(localUrl);
    patchSlot(slot, { localDurationMs: d });
    if (d !== null && d > LIMITS.maxTimedDurationMs) {
      patchSlot(slot, { phase: "rejected", message: `This clip is ${(d / 1000).toFixed(1)} seconds long. Both clips together must fit in ${LIMITS.maxTimedDurationMs / 1000} seconds.` });
      return;
    }
    await runUpload(slot, file);
  };

  const onRetry = (slot: Slot) => {
    const s = slotsRef.current[slot];
    if (s.retryStage === "process" && s.assetId && s.secret) void runProcess(slot, s.assetId, s.secret);
    else if (files.current[slot]) void runUpload(slot, files.current[slot]!);
  };

  /** What the built-in choice of a slot is called and how long it runs. */
  const builtIn = (slot: Slot): { label: string; durationMs: number } => {
    if (template.kind === "card") {
      return slot === "greeting"
        ? { label: template.card.label, durationMs: template.card.durationMs }
        : { label: "The burn and the scare (part of the card)", durationMs: template.card.transitionMs };
    }
    const c = slot === "greeting" ? template.greeting : template.scare;
    return { label: c?.label ?? "", durationMs: c?.durationMs ?? 0 };
  };
  const clipDuration = (slot: Slot): { ms: number | null; verified: boolean } => {
    const s = slots[slot];
    if (s.kind === "template") return { ms: builtIn(slot).durationMs, verified: true };
    if (s.phase === "safe" && s.server?.durationMs != null) return { ms: s.server.durationMs, verified: true };
    return { ms: s.localDurationMs ?? null, verified: false };
  };
  const g = clipDuration("greeting");
  const sc = mood === "dread" ? clipDuration("scare") : { ms: 0, verified: true };
  // A Wish card's timed playback is the greeting alone (31.5).
  // An Animated_Card already counts its burn and scare; uploaded clips add the cut (36.5).
  const usesCard = isCard && slots.greeting.kind === "template";
  // Same formula as the server (lib/cards/duration.ts), including the fixed ritual time (41).
  const totalMs = timedDurationMs({ mood, occasion, greetingMs: g.ms ?? 0, scareMs: sc.ms ?? 0, kind: usesCard ? "card" : "video" });
  const overBy = totalMs - LIMITS.maxTimedDurationMs;
  const slotReady = (slot: Slot) => slots[slot].kind === "template" || slots[slot].phase === "safe";
  const anyProcessing = slotList.some((s) => slots[s].kind === "upload" && ["checking", "uploading", "processing"].includes(slots[s].phase));
  const ready = slotList.every(slotReady) && overBy <= 0;

  const clipFor = (slot: Slot): PlayableClip => {
    const s = slots[slot];
    if (s.kind === "upload" && s.phase === "safe" && s.server?.previewSrc) {
      return { src: s.server.previewSrc, durationMs: s.server.durationMs ?? 0, hasAudio: s.server.hasAudio, integratedLufs: s.server.integratedLufs };
    }
    if (template.kind === "card") return { src: "", durationMs: builtIn(slot).durationMs, hasAudio: false, integratedLufs: null };
    const t = slot === "greeting" ? template.greeting : template.scare!;
    return { src: t.src, durationMs: t.durationMs, hasAudio: t.hasAudio, integratedLufs: t.integratedLufs };
  };

  /**
   * An Animated_Card is one piece (35.3): uploading replaces every part of it, and choosing Built-in
   * brings the whole card back. Video Templates keep each slot independent (2.6).
   */
  const setSlotKind = (slot: Slot, kind: "template" | "upload", cardTemplate = isCard) => {
    if (kind === "template") {
      setSlots((s) => (cardTemplate ? { greeting: emptySlot(), scare: emptySlot() } : { ...s, [slot]: emptySlot() }));
      return;
    }
    setSlots((s) => {
      if (!cardTemplate) return { ...s, [slot]: { ...s[slot], kind: "upload" } };
      const next = { ...s };
      for (const k of slotList) if (next[k].kind !== "upload") next[k] = { ...next[k], kind: "upload" };
      return next;
    });
  };
  const setOccasion = (o: OccasionId) => {
    setOccasionState(o);
    const nextCard = templateFor(o, mood).kind === "card";
    // Moving onto a card with one clip uploaded: the card cannot mix, so the other part becomes an upload too.
    if (nextCard && slotList.some((k) => slots[k].kind === "upload")) setSlotKind("greeting", "upload", true);
  };

  const cardTheme = usesCard && template.kind === "card" ? template.card.theme : null;
  // Auto Style on a card: dark ink in the card's own place, until the Sender moves the words.
  const autoOverlay = cardTheme ? CARD_AUTO_OVERLAY[cardTheme][mood] : auto.overlay;
  const effectiveOverlay =
    styleMode === "auto" ? (cardTheme && !overlayMoved ? autoOverlay : { ...autoOverlay, x: overlayStyle.x, y: overlayStyle.y }) : overlayStyle;
  const effectiveFinal = styleMode === "auto" ? { ...auto.final, x: finalStyle.x, y: finalStyle.y } : finalStyle;

  const playable: PlayableCard = useMemo(() => {
    const greeting = clipFor("greeting");
    const scare = mood === "dread" ? clipFor("scare") : null;
    return {
      mood,
      theme: themeOf(occasion),
      kind: usesCard ? "card" : "video",
      cardTheme: usesCard && template.kind === "card" ? template.card.theme : null,
      recipientName: recipientName.trim(),
      openingText: openingText.trim(),
      finalMessage: finalMessage.trim(),
      senderName: anonymous ? null : senderName.trim() || null,
      overlayStyle: effectiveOverlay,
      finalStyle: effectiveFinal,
      greeting,
      scare,
      scareGainDb: scare ? scareGainDb(greeting, scare) : 0,
      spirit: mood === "dread" ? spiritDefaults(anonymous ? "" : senderName, spiritWord, spiritClue) : null, // spirit board (45): the Sender's word and clue, or the defaults
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [occasion, recipientName, openingText, finalMessage, anonymous, senderName, effectiveOverlay.font, effectiveOverlay.size, effectiveOverlay.color, effectiveOverlay.x, effectiveOverlay.y, effectiveFinal.font, effectiveFinal.size, effectiveFinal.color, effectiveFinal.x, effectiveFinal.y, slots, spiritWord, spiritClue]); // spirit board (45): + spiritWord, spiritClue

  const goTo = (id: StepId) => {
    stepMoved.current = true;
    setFormError(null);
    setStep(id);
    setVisited((v) => new Set(v).add(id));
  };
  // After a step change, move focus to the new heading and bring the step into view (keyboard and phones).
  useEffect(() => {
    if (!stepMoved.current) return;
    headingRef.current?.focus({ preventScroll: true });
    const top = rootRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) rootRef.current?.scrollIntoView({ block: "start" });
  }, [step]);
  const openFirstError = (e: FieldErrors) => {
    const first = STEPS.find((s) => (Object.keys(e) as FieldName[]).some((k) => FIELD_STEP[k] === s));
    if (first && first !== step) goTo(first);
  };

  const validate = (): FieldErrors => {
    const e: FieldErrors = {};
    if (!recipientName.trim()) e.recipientName = say("Enter the recipient's name."); // haunted creator (43)
    if (!openingText.trim()) e.openingText = say("Enter the opening text."); // haunted creator (43)
    if (!finalMessage.trim()) e.finalMessage = say("Enter the final message."); // haunted creator (43)
    if (!slotReady("greeting")) e.greeting = say("The greeting clip is not ready yet."); // haunted creator (43)
    if (mood === "dread" && !slotReady("scare")) e.scare = say("The jumpscare clip is not ready yet."); // haunted creator (43)
    if (mood === "dread") for (const [k, m] of Object.entries(spiritFieldErrors(spiritWord, spiritClue))) e[k as FieldName] = say(m); // spirit board (45)
    return e;
  };

  const publish = async () => {
    const e = validate();
    setErrors(e);
    setFormError(null);
    if (Object.keys(e).length) {
      openFirstError(e);
      setFormError(say("Some fields need attention before you can publish.")); // haunted creator (43)
      return;
    }
    if (overBy > 0) {
      setFormError(say(`Your clips run ${(totalMs / 1000).toFixed(1)} seconds, ${(overBy / 1000).toFixed(1)} seconds over the limit.`)); // haunted creator (43)
      return;
    }
    setPublishing(true);
    const slotBody = (slot: Slot) =>
      slots[slot].kind === "template" ? { kind: "template", templateId: template.id } : { kind: "upload", mediaAssetId: slots[slot].assetId, secret: slots[slot].secret };
    try {
      const res = await fetch("/api/cards", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          publishRequestId: requestId.current,
          mood,
          recipientName,
          occasion,
          customOccasion,
          openingText,
          finalMessage,
          senderName: anonymous ? "" : senderName,
          anonymous,
          greeting: slotBody("greeting"),
          ...(mood === "dread" ? { scare: slotBody("scare") } : {}),
          ...(mood === "dread" ? { spiritWord, spiritClue } : {}), // spirit board (45)
          overlayStyle: effectiveOverlay,
          finalStyle: effectiveFinal,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = body?.error ?? {};
        if (err.fields) {
          setErrors(err.fields as FieldErrors);
          openFirstError(err.fields as FieldErrors);
        }
        setFormError(err.message ?? say("Publishing failed. Try again.")); // haunted creator (43): server messages pass unchanged
        return;
      }
      setPublished({ token: body.token, path: body.path, expiryAt: body.expiryAt, anonymous: anonymous || !senderName.trim() });
      window.scrollTo({ top: 0 });
    } catch {
      setFormError(say("We could not reach the server. Check your connection and select Publish again. You will not get a duplicate card.")); // haunted creator (43)
    } finally {
      setPublishing(false);
    }
  };

  const reset = () => {
    requestId.current = newRequestId();
    setPublished(null);
    setSlots({ greeting: emptySlot(), scare: emptySlot() });
    setRecipientName("");
    setEdited({ opening: false, final: false });
    setSenderName("");
    setAnonymous(false);
    setSpiritWord(""); // spirit board (45)
    setSpiritClue(""); // spirit board (45)
    setErrors({});
    setFormError(null);
    setStep("who");
    setVisited(new Set<StepId>(["who"]));
    stepMoved.current = false;
  };

  if (published) {
    return <SharePanel token={published.token} path={published.path} expiryAt={published.expiryAt} anonymous={published.anonymous} onAnother={reset} />;
  }

  const steps = STEP_COPY[mood];
  const index = STEPS.indexOf(step);
  const current = steps[index];
  const stepOk = (id: StepId): boolean => {
    if (id === "who") return !!recipientName.trim();
    if (id === "words") return !!openingText.trim() && !!finalMessage.trim() && (mood !== "dread" || !Object.keys(spiritFieldErrors(spiritWord, spiritClue)).length); // spirit board (45)
    if (id === "clips") return ready;
    return true;
  };
  /** Steps run in order: a step opens once every step before it is complete (Back is always allowed). */
  const canReach = (i: number) => STEPS.slice(0, i).every(stepOk);
  const next = () => {
    if (!stepOk(step)) {
      const e = validate();
      const mine = Object.fromEntries(Object.entries(e).filter(([k]) => FIELD_STEP[k as FieldName] === step)) as FieldErrors;
      setErrors((x) => ({ ...x, ...mine }));
      if (step === "clips" && overBy > 0 && !Object.keys(mine).length) {
        setFormError(say(`Your clips run ${(totalMs / 1000).toFixed(1)} seconds, ${(overBy / 1000).toFixed(1)} seconds over the limit. Choose a shorter clip.`)); // haunted creator (43)
      } else if (step === "clips" && anyProcessing) {
        setFormError(say("An upload is still processing. You can continue when it finishes.")); // haunted creator (43)
      } else {
        setFormError(say("Fill in the highlighted fields to continue.")); // haunted creator (43)
      }
      return;
    }
    goTo(STEPS[index + 1]);
  };

  const durationMeter = (
    <div className={`duration${overBy > 0 ? " over" : ""}`} data-testid="duration" aria-live="polite">
      <span>
        Timed playback:{" "}
        <strong data-testid="duration-total">
          {(totalMs / 1000).toFixed(1)} s / {LIMITS.maxTimedDurationMs / 1000} s
        </strong>
        {(!g.verified || !sc.verified) && " (estimate until processing finishes)"}. The final message has no time limit.
      </span>
      <div className="duration-bar" aria-hidden="true">
        <div className="g" style={{ width: `${Math.min(100, ((g.ms ?? 0) / LIMITS.maxTimedDurationMs) * 100)}%` }} />
        {mood === "dread" && <div className="s" style={{ width: `${Math.min(100, ((sc.ms ?? 0) / LIMITS.maxTimedDurationMs) * 100)}%` }} />}
      </div>
      {overBy > 0 && (
        <strong role="alert" data-testid="duration-error">
          {say(`${(overBy / 1000).toFixed(1)} seconds over the limit. Choose a shorter clip.`) /* haunted creator (43) */}
        </strong>
      )}
    </div>
  );
  const processingNotice = anyProcessing && (
    <p className="notice info" data-testid="preview-processing">
      An upload is still processing. Preview unlocks when it finishes, so it matches final playback.
    </p>
  );
  const editable = step === "style";
  const occasionLabel = OCCASIONS.find((o) => o.id === occasion)?.label;

  return (
    <div ref={rootRef} className="creator wizard" data-mood={mood} data-step={step} data-hydrated={hydrated ? "true" : undefined} data-testid="creator">
      {mood === "dread" && <TypingCritters />}
      <nav className="wz-rail" aria-label="Steps">
        <ol style={{ ["--progress" as string]: index / (STEPS.length - 1) }}>
          {STEPS.map((id, i) => {
            const state = step === id ? "current" : stepOk(id) && visited.has(id) ? "done" : "todo";
            return (
              <li key={id} data-state={state}>
                <button type="button" className="wz-step" onClick={() => goTo(id)} disabled={!canReach(i)} aria-current={step === id ? "step" : undefined} data-testid={`step-${id}`}>
                  <span className="wz-num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span className="wz-label">{steps[i].label}</span>
                  {state === "done" && <span className="visually-hidden"> (done)</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <section className="panel wz-panel" aria-labelledby="wz-h">
        {/* Dread: a mourning-card frame with four corner ornaments (creator.css `.wz-frame`). */}
        {mood === "dread" && (
          <span className="wz-frame" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
        )}
        <div key={step} className={`wz-body wz-in-${step}`}>
          <p className="wz-count">
            Step {index + 1} of {STEPS.length}
          </p>
          <h2 id="wz-h" ref={headingRef} tabIndex={-1}>
            {current.title}
          </h2>
          {formError && (
            <p className="notice error" role="alert" data-testid="form-error">
              {formError}
            </p>
          )}

          {step === "who" && (
            <>
              <div className="field">
                <label htmlFor="recipientName">Recipient&apos;s name</label>
                <input
                  id="recipientName"
                  type="text"
                  value={recipientName}
                  maxLength={TEXT_LIMITS.recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  aria-invalid={!!errors.recipientName}
                  aria-describedby={errors.recipientName ? "recipientName-err" : undefined}
                  autoComplete="off"
                  data-testid="recipient-name"
                />
                {errors.recipientName && (
                  <span className="error" id="recipientName-err">
                    {errors.recipientName}
                  </span>
                )}
              </div>
              <fieldset className="field">
                <legend>Occasion</legend>
                <div className="chips">
                  {OCCASIONS.map((o) => (
                    <label key={o.id} className="chip">
                      <input type="radio" name="occasion" value={o.id} checked={occasion === o.id} onChange={() => setOccasion(o.id)} data-testid={`occasion-${o.id}`} />
                      <span>
                        <OccasionIcon id={o.id} />
                        {o.label}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </>
          )}

          {step === "words" && (
            <>
              {/* The card and the letter first, then who it is from; Dread then hides the secret word. */}
              <section className="wz-group" aria-labelledby={mood === "dread" ? "wz-g-card" : undefined}>
                {mood === "dread" && (
                  <h3 id="wz-g-card" className="wz-group-h">
                    The card
                  </h3>
                )}
                <div className="field">
                  <label htmlFor="openingText">{copy.openingLabel}</label>
                  <input
                    id="openingText"
                    type="text"
                    value={openingText}
                    maxLength={TEXT_LIMITS.openingText}
                    onChange={(e) => {
                      setOpeningText(e.target.value);
                      setEdited((x) => ({ ...x, opening: true }));
                    }}
                    aria-invalid={!!errors.openingText}
                    data-testid="opening-text"
                  />
                  {errors.openingText && <span className="error">{errors.openingText}</span>}
                  {/* haunted creator (43): the Ghost_Text under the opening text, Dread only (42.5) */}
                  {mood === "dread" && <GhostTwinLine text={openingText} theme={themeOf(occasion)} recipientName={recipientName} />}
                </div>
                <div className="field">
                  <label htmlFor="finalMessage">{copy.finalLabel}</label>
                  <textarea
                    id="finalMessage"
                    value={finalMessage}
                    maxLength={TEXT_LIMITS.finalMessage}
                    onChange={(e) => {
                      setFinalMessage(e.target.value);
                      setEdited((x) => ({ ...x, final: true }));
                    }}
                    aria-invalid={!!errors.finalMessage}
                    data-testid="final-text"
                  />
                  <span className="help">
                    {finalMessage.length}/{TEXT_LIMITS.finalMessage} characters
                  </span>
                  {errors.finalMessage && <span className="error">{errors.finalMessage}</span>}
                </div>
                {(edited.opening || edited.final) && (
                  <button type="button" className="btn btn-ghost btn-small" onClick={() => setEdited({ opening: false, final: false })}>
                    Use the suggested text again
                  </button>
                )}
                <div className="wz-from">
                  <div className="field">
                    <label htmlFor="senderName">From (optional)</label>
                    <input
                      id="senderName"
                      type="text"
                      value={anonymous ? "" : senderName}
                      disabled={anonymous}
                      maxLength={TEXT_LIMITS.senderName}
                      onChange={(e) => setSenderName(e.target.value)}
                      placeholder="Your name"
                      data-testid="sender-name"
                    />
                    <span className="help">Leave it blank or send anonymously to keep your name out of the email and the card.</span>
                  </div>
                  <label className="checkbox">
                    <input type="checkbox" checked={anonymous} onChange={(e) => setAnonymous(e.target.checked)} data-testid="anonymous" />
                    <span>Send anonymously</span>
                  </label>
                </div>
              </section>
              {/* spirit board (45): the secret word and clue, Dread only */}
              {mood === "dread" && (
                <SpiritFields
                  word={spiritWord}
                  clue={spiritClue}
                  senderName={anonymous ? "" : senderName}
                  onWord={(v) => (setSpiritWord(v), setErrors((x) => ({ ...x, spiritWord: undefined })))}
                  onClue={(v) => (setSpiritClue(v), setErrors((x) => ({ ...x, spiritClue: undefined })))}
                  errors={{ spiritWord: errors.spiritWord, spiritClue: errors.spiritClue }}
                />
              )}
            </>
          )}

          {step === "clips" && (
            <>
              <p className="help" style={{ marginTop: 0 }}>
                {copy.clipsHelp}
              </p>
              <div className="slots">
                {slotList.map((slot) => (
                  <SlotPicker
                    key={slot}
                    slot={slot}
                    title={slot === "greeting" ? copy.greetingTitle : "2. Jumpscare clip"}
                    template={builtIn(slot)}
                    mood={mood}
                    state={slots[slot]}
                    onKind={(kind) => setSlotKind(slot, kind)}
                    onFile={(f) => void onFile(slot, f)}
                    onRetry={() => onRetry(slot)}
                  />
                ))}
              </div>
              {(errors.greeting || errors.scare) && <p className="form-error">{errors.greeting ?? errors.scare}</p>}
              {durationMeter}
            </>
          )}

          {step === "style" && (
            <>
              <div className="tabs" role="tablist" aria-label="Text style mode">
                <button type="button" role="tab" className="btn btn-ghost btn-small" aria-selected={styleMode === "auto"} onClick={() => setStyleMode("auto")} data-testid="style-auto">
                  Auto Style
                </button>
                <button type="button" role="tab" className="btn btn-ghost btn-small" aria-selected={styleMode === "custom"} onClick={() => {
                    // Customize starts from what the Sender sees now.
                    if (styleMode === "auto") setOverlayStyle(effectiveOverlay);
                    setStyleMode("custom");
                  }} data-testid="style-custom">
                  Customize
                </button>
              </div>
              <p className="help" style={{ marginTop: 0 }}>
                Drag the text on the card preview to place it, or focus it and use the arrow keys. {styleMode === "auto" ? "Auto Style picks the fonts and colors." : ""}
              </p>
              {styleMode === "custom" && (
                <div style={{ display: "grid", gap: 12, marginTop: 14 }}>
                  <StyleControls title="Opening text" mood={mood} style={overlayStyle} onChange={setOverlayStyle} testPrefix="overlay" />
                  <StyleControls title="Final message" mood={mood} style={finalStyle} onChange={setFinalStyle} testPrefix="final" />
                </div>
              )}
            </>
          )}

          {step === "seal" && (
            <>
              <dl className="wz-summary">
                <div>
                  <dt>To</dt>
                  <dd>{recipientName.trim()}</dd>
                </div>
                <div>
                  <dt>Occasion</dt>
                  <dd>{occasionLabel}</dd>
                </div>
                <div>
                  <dt>From</dt>
                  <dd>{anonymous || !senderName.trim() ? "Anonymous" : senderName.trim()}</dd>
                </div>

                {playable.spirit && <div><dt>Secret word</dt><dd data-testid="summary-spirit-word">{playable.spirit.word}</dd></div> /* spirit board (45) */}
              </dl>
              <p className="help">Previews are private and never send anything. They use the same player, timing, and sound rules as the real card.</p>
              {processingNotice}
              <div className="cta-row" style={{ marginTop: 8 }}>
                {mood === "dread" && (
                  <button type="button" className="btn btn-ghost" disabled={!ready} onClick={() => setPreview("jumpscare")} data-testid="preview-jumpscare">
                    {"Preview the wrong answer" /* spirit board (45): opens the Player at the scare */}
                  </button>
                )}
                <button type="button" className="btn btn-ghost" disabled={!ready} onClick={() => setPreview("full")} data-testid="preview-full">
                  {mood === "dread" ? "Preview the right answer" : "Full preview" /* spirit board (45) */}
                </button>
              </div>
              <hr className="cr-rule" />
              <p className="help">Publishing seals the letter and gives you a private link that works for 7 days. You can copy it, email it, or both.</p>
            </>
          )}

          <div className="wz-nav">
            {index > 0 && (
              <button type="button" className="btn btn-ghost" onClick={() => goTo(STEPS[index - 1])} data-testid="step-back">
                Back
              </button>
            )}
            {/* haunted creator (43): Dread seals by holding (Hold_To_Seal); Wish keeps its button */}
            {step === "seal" && mood === "dread" ? (
              <HoldToSeal onSeal={() => void publish()} busy={publishing} disabled={publishing || anyProcessing} />
            ) : step === "seal" ? (
              <button type="button" className="btn btn-primary" onClick={publish} disabled={publishing || anyProcessing} data-testid="publish">
                {publishing ? "Sealing…" : "Seal & publish"}
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={next} data-testid="step-next">
                Next: {steps[index + 1].label}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* The card editor, only on the Style step, where the sender drags the words into place. */}
      {editable && (
      <aside className="wz-preview" aria-labelledby="wz-preview-h" data-editable>
        <h2 id="wz-preview-h" className="wz-preview-h">
          {editable ? "Drag your words into place" : "Your card so far"}
        </h2>
        <div className="wz-stages">
          <div className="wz-stage">
            <span className="help">Over the greeting clip</span>
            {cardTheme ? (
              <div className="stage stage-card" data-testid="editor-stage">
                <AnimatedCard
                  still
                  theme={cardTheme}
                  mood={mood}
                  text={openingText || " "}
                  style={effectiveOverlay}
                  letterMs={0}
                  transitionMs={0}
                  testId="editor-card"
                  onMove={
                    editable
                      ? (p) => {
                          setOverlayMoved(true);
                          setOverlayStyle((s) => ({ ...s, ...p }));
                        }
                      : undefined
                  }
                />
              </div>
            ) : (
              <EditorStage
                src={clipFor("greeting").src}
                text={openingText || " "}
                style={effectiveOverlay}
                onMove={
                  editable
                    ? (p) => {
                        setOverlayMoved(true);
                        setOverlayStyle((s) => ({ ...s, ...p }));
                      }
                    : undefined
                }
              />
            )}
          </div>
          <div className="wz-stage">
            <span className="help">Final card</span>
            <FinalCard
              mood={mood}
              message={finalMessage || " "}
              style={effectiveFinal}
              senderName={anonymous ? null : senderName.trim() || null}
              onMove={editable ? (p) => setFinalStyle((s) => ({ ...s, ...p })) : undefined}
            />
          </div>
        </div>
      </aside>
      )}

      {preview && (
        <div className="modal" role="dialog" aria-modal="true" aria-label={preview === "full" ? "Full preview" : "Jumpscare preview"} data-testid="preview-modal">
          <div className="modal-head">
            <strong>{preview === "full" ? "Full preview" : "Jumpscare preview"}</strong>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => setPreview(null)} data-testid="close-preview">
              Close preview
            </button>
          </div>
          <p className="notice ok preview-banner" data-testid="preview-final-note">
            This preview matches what the recipient will see and hear. Nothing is sent.
          </p>
          <Player key={preview} card={playable} mode="preview" startAt={preview === "jumpscare" ? "jumpscare" : "greeting"} onClose={() => setPreview(null)} />
        </div>
      )}
    </div>
  );
}

/** A muted looping greeting clip with draggable text, measured like the real player. */
function EditorStage({ src, text, style, onMove }: { src: string; text: string; style: TextStyle; onMove?: (p: { x: number; y: number }) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [aspect, setAspect] = useState(9 / 16);
  const frame = useFrame(ref, aspect);
  return (
    <div ref={ref} className="stage" data-testid="editor-stage">
      <video
        src={src}
        muted
        loop
        autoPlay
        playsInline
        preload="auto"
        aria-hidden="true"
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (v.videoWidth && v.videoHeight) setAspect(v.videoWidth / v.videoHeight);
        }}
      />
      <StageText text={text} style={style} frame={frame} onMove={onMove} label="Opening text" testId="editor-overlay" />
    </div>
  );
}
