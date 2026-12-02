"use client";

import type { RitualKind } from "@/lib/rituals";
import { Knock } from "./Knock";
import { Popper } from "./Popper";
import type { RitualProps } from "./types";
import { Unwrap } from "./Unwrap";

export type { RitualProps, RitualStep } from "./types";

/** The Ritual for a kind (Requirement 41). Render it inside the Player stage while the scene is `ritual`. */
export function Ritual({ kind, ...props }: RitualProps & { kind: RitualKind }) {
  switch (kind) {
    case "unwrap":
      return <Unwrap {...props} />;
    case "knock":
      return <Knock {...props} />;
    case "popper":
      return <Popper {...props} />;
  }
}
