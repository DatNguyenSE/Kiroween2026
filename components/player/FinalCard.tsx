"use client";

import { useRef } from "react";
import type { TextStyle } from "@/lib/cards/types";
import { Drips, WaxSeal } from "../decor";
import { StageText } from "./StageText";
import { useFrame } from "./useFrame";

interface Props {
  message: string;
  style: TextStyle;
  senderName: string | null;
  onMove?: (pos: { x: number; y: number }) => void;
}

/** The untimed, earnest final card (Requirement 5.5, 10.4). */
export function FinalCard({ message, style, senderName, onMove }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const frame = useFrame(ref, 4 / 5);
  return (
    <div ref={ref} className="final-card parchment" data-testid="final-card">
      <Drips still count={4} />
      <WaxSeal className="broken-seal" broken />
      <StageText text={message} style={style} frame={frame} onMove={onMove} label="Final message" testId="final-message" />
      <div className="signature">{senderName ? `With love, ${senderName}` : "Sealed by a secret friend"}</div>
    </div>
  );
}
