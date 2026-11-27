import type { OccasionId, TextStyle } from "./types";

/** Editable default text suggested from the occasion and name (Requirement 1.2). */
export function suggestText(occasion: OccasionId, recipientName: string, customOccasion = ""): { opening: string; final: string } {
  const name = recipientName.trim() || "you";
  const custom = customOccasion.trim();
  switch (occasion) {
    case "birthday":
      return { opening: `Happy birthday, ${name}!`, final: `Happy birthday, ${name}. Sorry for the scare. I hope this year brings you nothing but good surprises.` };
    case "anniversary":
      return { opening: `Happy anniversary, ${name}!`, final: `Happy anniversary, ${name}. Every year with you is my favorite kind of surprise. I love you.` };
    case "graduation":
      return { opening: `Congratulations, graduate ${name}!`, final: `You did it, ${name}. I am so proud of you. The future is lucky to have you.` };
    case "ceremony":
      return { opening: `A toast to you, ${name}!`, final: `Congratulations on this big day, ${name}. Wishing you joy that lasts long after the ceremony.` };
    case "job-offer":
      return { opening: `${name}, you got the job!`, final: `Congratulations on the new job, ${name}. They are lucky to have you. Go get them.` };
    case "halloween":
      return { opening: `Happy Halloween, ${name}!`, final: `Happy Halloween, ${name}. Thanks for being a good sport. Treats are on me.` };
    case "custom":
    default:
      return custom
        ? { opening: `Happy ${custom}, ${name}!`, final: `Happy ${custom}, ${name}. Sorry for the fright. You deserve every good thing.` }
        : { opening: `Something special for ${name}!`, final: `${name}, sorry for the fright. You deserve every good thing.` };
  }
}

/** Auto Style presets (Requirement 3.1). */
export const AUTO_OVERLAY_STYLE: TextStyle = { font: "creepster", size: 0.06, color: "#fff7e6", x: 0.5, y: 0.2 };
export const AUTO_FINAL_STYLE: TextStyle = { font: "fell", size: 0.055, color: "#3b0d0c", x: 0.5, y: 0.5 };

export const TEXT_COLORS = ["#fff7e6", "#ffd166", "#ff5d73", "#8b0000", "#3b0d0c", "#1b1b1b", "#c9f2ff"] as const;

export const SIZE_RANGE = { min: 0.03, max: 0.11 } as const;
