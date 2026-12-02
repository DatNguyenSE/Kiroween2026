import { TEXT_LIMITS } from "@/lib/config";

/**
 * Ghost_Text (Requirement 42): the Dread twin of the opening text, the same greeting gone wrong.
 * Rule based, pure and deterministic, so the Player and the Creator compute the same twin.
 * Shown only during Dread playback and in the Dread Creator, never in the envelope, email, title or preview.
 */
export type GhostTheme = "christmas" | "halloween" | "congrats";

type Table = Readonly<Record<string, string>>;

/**
 * Whole-word swaps for every theme. Keys are lowercase. A key with spaces is a phrase: it only matches
 * words separated by whitespace, and it wins over the recipient name ("Merry Christmas, Merry!").
 * Stylized only: no wounds, organs or dismemberment (product rule 39.3).
 */
const SHARED: Table = {
  happy: "hollow",
  happiest: "hollowest",
  happiness: "emptiness",
  best: "last",
  forever: "never",
  always: "never",
  smile: "scream",
  smiles: "screams",
  smiling: "screaming",
  laugh: "howl",
  laughs: "howls",
  laughter: "howling",
  love: "dread",
  loves: "dreads",
  loved: "dreaded",
  loving: "dreading",
  lovely: "ghastly",
  see: "watch",
  seeing: "watching",
  warm: "cold",
  warmest: "coldest",
  warmth: "chill",
  home: "tomb",
  life: "afterlife",
  alive: "undead",
  wish: "curse",
  wishes: "curses",
  wishing: "cursing",
  wished: "cursed",
  joy: "doom",
  joys: "dooms",
  joyful: "joyless",
  bright: "dark",
  brighter: "darker",
  brightest: "darkest",
  light: "shadow",
  lights: "shadows",
  sweet: "rotten",
  year: "night",
  years: "nights",
  day: "doomsday",
  today: "tonight",
  soon: "tonight",
  friend: "victim",
  friends: "victims",
  together: "alone",
  good: "grim",
  great: "grave",
  amazing: "haunting",
  wonderful: "dreadful",
  special: "final",
  dear: "dearly departed",
  hope: "fear",
  hopes: "fears",
  hoping: "fearing",
  dream: "nightmare",
  dreams: "nightmares",
  fun: "fear",
  party: "wake",
  parties: "wakes",
  celebrate: "mourn",
  celebrating: "mourning",
  celebration: "vigil",
  celebrations: "vigils",
  cheer: "gloom",
  cheers: "tears",
  enjoy: "endure",
  future: "funeral",
  new: "last",
  blessed: "cursed",
  blessings: "curses",
  lucky: "doomed",
  cute: "cursed",
  kiss: "bite",
  kisses: "bites",
  greeting: "warning",
  greetings: "warnings",
  "thinking of you": "watching you",
  "hope you": "fear you",
  "hope your": "fear your",
  "sweet dreams": "rotten nightmares",
  "joy to the world": "doom to the world",
};

const CHRISTMAS: Table = {
  merry: "buried",
  jolly: "hungry",
  gift: "grave",
  gifts: "graves",
  presents: "graves",
  snow: "ash",
  snowy: "ashen",
  peace: "silence",
  tree: "pine box",
  santa: "something",
  sleigh: "hearse",
  bell: "chain",
  bells: "chains",
  nice: "naughty",
  carol: "dirge",
  carols: "dirges",
  angel: "ghost",
  angels: "ghosts",
  cozy: "creepy",
  festive: "funereal",
  holly: "hemlock",
  "merry christmas": "buried christmas",
  "merry xmas": "buried xmas",
  "merry and bright": "buried and dark",
  "santa claus": "something",
  "father christmas": "something",
  "saint nick": "something",
};

const HALLOWEEN: Table = {
  treat: "trick",
  treats: "tricks",
  candy: "teeth",
  candies: "teeth",
  spooky: "real",
  pumpkin: "skull",
  pumpkins: "skulls",
  costume: "mask",
  costumes: "masks",
  moon: "blood moon",
  boo: "behind you",
};

const CONGRATS: Table = {
  congratulations: "condolences",
  congrats: "condolences",
  proud: "afraid",
  success: "sacrifice",
  win: "lose",
  won: "lost",
  achievement: "epitaph",
  achievements: "epitaphs",
  milestone: "headstone",
  milestones: "headstones",
  beginning: "end",
  beginnings: "endings",
  journey: "descent",
  adventure: "ordeal",
};

/** The substitution tables, exported for tests. A theme entry overrides a shared one. */
export const GHOST_TABLES: Readonly<Record<"shared" | GhostTheme, Table>> = {
  shared: SHARED,
  christmas: CHRISTMAS,
  halloween: HALLOWEEN,
  congrats: CONGRATS,
};

/** One closing line per theme, appended after the twisted text when it fits. */
export const GHOST_CLOSERS: Readonly<Record<GhostTheme, string>> = {
  christmas: "He knows where you sleep.",
  halloween: "The door was never locked.",
  congrats: "Enjoy it while it lasts.",
};

/** Ending used when the closer cannot fit and no word changed. */
const TOO_LATE = "... too late.";
const TOO_LATE_ALONE = "Too late.";

/** A word: letters, marks or digits, with inner apostrophes ("you're", "Santa's"). */
const WORD = /[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu;
const POSSESSIVE = /^(.+)(['’][sS])$/u;

interface Rules {
  words: ReadonlyMap<string, string>;
  /** Longest phrases first. */
  phrases: readonly { parts: readonly string[]; value: string }[];
}

function compile(theme: Table): Rules {
  const words = new Map<string, string>();
  const phrases: { parts: string[]; value: string }[] = [];
  for (const [key, value] of Object.entries({ ...SHARED, ...theme })) {
    const parts = key.split(" ");
    if (parts.length > 1) phrases.push({ parts, value });
    else words.set(key, value);
  }
  phrases.sort((a, b) => b.parts.length - a.parts.length);
  return { words, phrases };
}

const RULES: Readonly<Record<GhostTheme, Rules>> = {
  christmas: compile(CHRISTMAS),
  halloween: compile(HALLOWEEN),
  congrats: compile(CONGRATS),
};

type Case = "lower" | "title" | "upper";

function caseOf(word: string): Case {
  const letters = word.replace(/[^\p{L}]/gu, "");
  if (letters.length > 1 && letters === letters.toUpperCase() && letters !== letters.toLowerCase()) return "upper";
  const first = letters.charAt(0);
  return first && first !== first.toLowerCase() ? "title" : "lower";
}

function withCase(replacement: string, c: Case): string {
  if (c === "upper") return replacement.toUpperCase();
  if (c === "title") return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  return replacement;
}

function splitPossessive(word: string): { base: string; suffix: string } {
  const m = POSSESSIVE.exec(word);
  return m ? { base: m[1], suffix: m[2] } : { base: word, suffix: "" };
}

function tokenize(text: string): { words: string[]; gaps: string[] } {
  const words: string[] = [];
  const gaps: string[] = [];
  let last = 0;
  for (const m of text.matchAll(WORD)) {
    const start = m.index ?? last;
    gaps.push(text.slice(last, start));
    words.push(m[0]);
    last = start + m[0].length;
  }
  gaps.push(text.slice(last));
  return { words, gaps };
}

function nameWords(recipientName: string): ReadonlySet<string> {
  return new Set(Array.from(recipientName.matchAll(WORD), (m) => m[0].toLowerCase()));
}

/** The swapped word, or null to keep it (no entry, or a word of the recipient name). */
function swapWord(word: string, rules: Rules, names: ReadonlySet<string>): string | null {
  const lower = word.toLowerCase();
  if (names.has(lower)) return null;
  const direct = rules.words.get(lower);
  if (direct !== undefined) return withCase(direct, caseOf(word));
  const { base, suffix } = splitPossessive(word);
  if (!suffix || names.has(base.toLowerCase())) return null;
  const hit = rules.words.get(base.toLowerCase());
  return hit === undefined ? null : withCase(hit, caseOf(base)) + suffix;
}

/** A phrase starting at word i: the replacement text and how many words it consumed. */
function phraseAt(words: string[], gaps: string[], i: number, rules: Rules, names: ReadonlySet<string>): { span: number; text: string } | null {
  for (const { parts, value } of rules.phrases) {
    const k = parts.length;
    if (i + k > words.length) continue;
    // "Merry, Christmas" is not the phrase: only whitespace may separate its words.
    if (!gaps.slice(i + 1, i + k).every((g) => /^\s+$/.test(g))) continue;
    const span = words.slice(i, i + k);
    const tail = splitPossessive(span[k - 1]);
    const lastExact = span[k - 1].toLowerCase() === parts[k - 1];
    const bases = span.map((w, j) => (j === k - 1 && !lastExact ? tail.base : w));
    if (!bases.every((w, j) => w.toLowerCase() === parts[j])) continue;
    // A phrase made only of name words is the name.
    if (bases.every((w) => names.has(w.toLowerCase()))) continue;
    const out = value.split(" ");
    let text: string;
    if (out.length === k) {
      // Same word count: keep each word's case and the original spacing.
      text = out.map((w, j) => withCase(w, caseOf(bases[j])) + (j < k - 1 ? gaps[i + 1 + j] : "")).join("");
    } else {
      const cases = bases.map(caseOf);
      text = withCase(value, cases.every((c) => c === "upper") ? "upper" : cases[0] === "lower" ? "lower" : "title");
    }
    return { span: k, text: text + (lastExact ? "" : tail.suffix) };
  }
  return null;
}

function haunt(text: string, rules: Rules, names: ReadonlySet<string>): string {
  const { words, gaps } = tokenize(text);
  let out = gaps[0];
  let i = 0;
  while (i < words.length) {
    const phrase = phraseAt(words, gaps, i, rules, names);
    if (phrase) {
      out += phrase.text;
      i += phrase.span;
    } else {
      out += swapWord(words[i], rules, names) ?? words[i];
      i += 1;
    }
    out += gaps[i];
  }
  return out;
}

function withCloser(body: string, closer: string): string {
  const head = body.trimEnd();
  if (!head) return closer;
  // Close an unfinished sentence so the closer reads as its own line.
  return head + (/[\p{L}\p{N}]$/u.test(head) ? ". " : " ") + closer;
}

/** The longest run of whole words of `text` within `limit` characters. */
function cutAtWord(text: string, limit: number): string {
  const head = text.slice(0, limit);
  if (/\s/.test(text.charAt(limit))) return head.trimEnd();
  const space = head.search(/\s\S*$/);
  const cut = space > 0 ? head.slice(0, space).trimEnd() : "";
  if (cut) return cut;
  // One word longer than the limit: hard cut, never inside a surrogate pair.
  return /[\uD800-\uDBFF]$/.test(head) ? head.slice(0, -1) : head;
}

/** Replace at least the last word with "... too late." within the limit. */
function tooLate(text: string, limit: number): string {
  let head = text.trimEnd();
  do {
    const space = head.search(/\s\S*$/);
    head = (space > 0 ? head.slice(0, space) : "").replace(/[\s,;:.!?…—–-]+$/u, "");
  } while (head && head.length + TOO_LATE.length > limit);
  return head ? head + TOO_LATE : TOO_LATE_ALONE;
}

/**
 * The Dread twin of the opening text (Requirement 42): the same greeting, gone wrong.
 * Whole words swap with their case kept, the recipient name never changes, punctuation and spacing stay,
 * and a theme closer is added when it fits. The result is never empty, never longer than
 * TEXT_LIMITS.openingText, and differs from any non-empty input.
 */
export function ghostTwin(text: string, theme: GhostTheme, recipientName: string): string {
  const limit = TEXT_LIMITS.openingText;
  // Unknown themes (older cards) use the Congrats rules, like the custom occasion.
  const rules = RULES[theme] ?? RULES.congrats;
  const closer = GHOST_CLOSERS[theme] ?? GHOST_CLOSERS.congrats;
  if (!text.trim()) return closer;

  const body = haunt(text, rules, nameWords(recipientName));
  const full = withCloser(body, closer);
  if (full.length <= limit) return full;

  let out = body.length <= limit ? body : cutAtWord(body, limit);
  // No closer and no swapped word survived the cut: end it badly instead.
  if (text.startsWith(out)) out = tooLate(out, limit);
  return out;
}
