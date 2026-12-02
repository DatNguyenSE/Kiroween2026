"use client";

import { useId, useRef } from "react";
import { ALLOWED_FORMATS, LIMITS } from "@/lib/config";
import type { Mood, Slot } from "@/lib/cards/types";
import type { ServerUploadStatus } from "./uploader";

export type UploadPhase = "idle" | "checking" | "uploading" | "processing" | "safe" | "rejected" | "failed";

export interface SlotState {
  kind: "template" | "upload";
  phase: UploadPhase;
  fileName?: string;
  localUrl?: string;
  localDurationMs?: number | null;
  progress: number;
  message?: string;
  retryStage?: "upload" | "process";
  assetId?: string;
  secret?: string;
  server?: ServerUploadStatus;
}

export const emptySlot = (): SlotState => ({ kind: "template", phase: "idle", progress: 0 });

interface Props {
  slot: Slot;
  title: string;
  /** The built-in choice: a clip or an animated card. */
  template: { label: string; durationMs: number };
  mood: Mood;
  state: SlotState;
  onKind: (kind: "template" | "upload") => void;
  onFile: (file: File) => void;
  onRetry: () => void;
}

const fmt = (ms: number | null | undefined) => (typeof ms === "number" ? `${(ms / 1000).toFixed(1)} s` : "unknown length");

export function SlotPicker({ slot, title, template, mood, state, onKind, onFile, onRetry }: Props) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const accept = ALLOWED_FORMATS.map((f) => `${f.mime},${f.ext}`).join(",");
  return (
    <div className="slot" data-testid={`slot-${slot}`}>
      <h3>{title}</h3>
      <fieldset>
        <legend className="visually-hidden">{title} source</legend>
        <div className="chips">
          <label className="chip">
            <input type="radio" name={`${id}-kind`} checked={state.kind === "template"} onChange={() => onKind("template")} data-testid={`${slot}-template`} />
            <span>Built-in</span>
          </label>
          <label className="chip">
            <input type="radio" name={`${id}-kind`} checked={state.kind === "upload"} onChange={() => onKind("upload")} data-testid={`${slot}-upload`} />
            <span>Upload my own</span>
          </label>
        </div>
      </fieldset>
      {state.kind === "template" ? (
        <p>
          <strong>{template.label}</strong> · {fmt(template.durationMs)}
        </p>
      ) : (
        <div>
          <ul className="limits" id={`${id}-limits`}>
            <li>Formats: {ALLOWED_FORMATS.map((f) => f.label).join(", or ")}</li>
            <li>Up to {LIMITS.maxUploadBytes / 1048576} MB per clip</li>
            <li>{mood === "wish" ? "Length" : "Both clips together"}: {LIMITS.maxTimedDurationMs / 1000} seconds or less</li>
            <li>Sound is measured and turned down if it is too loud</li>
          </ul>
          <label className="btn btn-ghost btn-small" htmlFor={`${id}-file`} style={{ cursor: "pointer" }}>
            {state.fileName ? "Choose a different file" : "Choose a video file"}
          </label>
          <input
            ref={input}
            id={`${id}-file`}
            className="visually-hidden"
            type="file"
            accept={accept}
            aria-describedby={`${id}-limits`}
            data-testid={`${slot}-file`}
            onChange={(e) => {
              const f = e.currentTarget.files?.[0];
              if (f) onFile(f);
              e.currentTarget.value = "";
            }}
          />
          {state.fileName && (
            <p style={{ margin: "8px 0 4px", overflowWrap: "anywhere" }}>
              <strong>{state.fileName}</strong>
            </p>
          )}
          <div aria-live="polite" data-testid={`${slot}-status`} data-phase={state.phase}>
            {state.phase === "checking" && <p>Checking the file…</p>}
            {state.phase === "uploading" && (
              <>
                <p>Uploading… {Math.round(state.progress * 100)}%</p>
                <div className="progress" role="progressbar" aria-valuenow={Math.round(state.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress">
                  <div style={{ width: `${state.progress * 100}%` }} />
                </div>
              </>
            )}
            {state.phase === "processing" && <p className="notice info">Processing: checking the video and measuring its sound. Preview unlocks when this finishes.</p>}
            {state.phase === "safe" && state.server && (
              <div className="notice ok">
                <strong>Ready</strong> · {fmt(state.server.durationMs)} ·{" "}
                {state.server.audioSilent ? "plays silently (sound could not be verified)" : state.server.hasAudio ? "sound checked" : "no sound"}
                {state.server.measurements?.appliedGainDb != null && state.server.measurements.appliedGainDb < -0.05 && (
                  <> · turned down {Math.abs(state.server.measurements.appliedGainDb).toFixed(1)} dB</>
                )}
              </div>
            )}
            {(state.phase === "rejected" || state.phase === "failed") && (
              <div className="notice error" role="alert">
                {state.message}
                {state.phase === "failed" && state.retryStage && (
                  <div style={{ marginTop: 8 }}>
                    <button type="button" className="btn btn-ghost btn-small" onClick={onRetry} data-testid={`${slot}-retry`}>
                      Retry
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
