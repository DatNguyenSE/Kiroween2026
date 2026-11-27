"use client";

import type { PlayableCard } from "@/lib/cards/types";
import { Player } from "./Player";

export function RecipientPlayer({ card, mode = "recipient" }: { card: PlayableCard; mode?: "recipient" | "demo" }) {
  return <Player card={card} mode={mode} />;
}
