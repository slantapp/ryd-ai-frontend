/** Maths diagram cue actions (avatar.cues[].do). Maths courses only. */

export type MathCueAction = Record<string, unknown>;

export type MathAvatarCue = {
  say: string;
  do: MathCueAction;
};

export type MathDiagramCueState = {
  /** Highlighted / counted index (1-based), or null for before-state. */
  highlight?: number | null;
  /** Frog / mark position on a number line. */
  hopTo?: number | null;
  /** How many jumps drawn so far (arcs). */
  hopsDone?: number;
  /** Fill count for ten frames / grids. */
  fill?: number | null;
  /** Show total / label badge. */
  total?: boolean;
  label?: string | null;
  /** Clock time "h:mm". */
  time?: string | null;
  /** Table row highlight (1-based). */
  tableRow?: number | null;
  /** Balance tip: -1 left, 0 level, 1 right. */
  tip?: -1 | 0 | 1 | null;
  left?: string | number | null;
  right?: string | number | null;
  tens?: number | null;
  ones?: number | null;
  /** Generic reset marker. */
  reset?: boolean;
};

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
};

/** Apply one cue action onto diagram state (absolute state, not relative). */
export function applyCueAction(
  prev: MathDiagramCueState,
  action: MathCueAction,
): MathDiagramCueState {
  if (action.reset === true) {
    return {
      highlight: null,
      hopTo: null,
      hopsDone: 0,
      fill: null,
      total: false,
      label: null,
      time: null,
      tableRow: null,
      tip: 0,
      left: null,
      right: null,
      tens: null,
      ones: null,
    };
  }
  const next: MathDiagramCueState = { ...prev };
  if (typeof action.highlight === "number") next.highlight = action.highlight;
  if (typeof action.hop_to === "number") {
    next.hopTo = action.hop_to;
    next.hopsDone = action.hop_to;
  }
  if (typeof action.jump === "number" && typeof prev.hopTo === "number") {
    next.hopTo = (prev.hopTo ?? 0) + Number(action.jump);
    next.hopsDone = next.hopTo;
  }
  if (typeof action.mark === "number") next.hopTo = action.mark;
  if (typeof action.fill === "number") next.fill = action.fill;
  if (typeof action.add === "number") {
    const base = typeof next.fill === "number" ? next.fill : typeof next.highlight === "number" ? next.highlight : 0;
    next.fill = base + Number(action.add);
    next.highlight = next.fill;
  }
  if (typeof action.take_away === "number") {
    const base = typeof next.fill === "number" ? next.fill : typeof next.highlight === "number" ? next.highlight : 0;
    next.fill = Math.max(0, base - Number(action.take_away));
    next.highlight = next.fill;
  }
  if (action.total === true) next.total = true;
  if (typeof action.label === "string") next.label = action.label;
  if (typeof action.set_time === "string") next.time = action.set_time;
  if (typeof action.table_row === "number") next.tableRow = action.table_row;
  if (action.add_left != null) {
    next.left = action.add_left as string | number;
    next.tip = -1;
  }
  if (action.add_right != null) {
    next.right = action.add_right as string | number;
    next.tip = 1;
  }
  if (action.level === true || action.equal === true) next.tip = 0;
  if (typeof action.tens === "number") next.tens = action.tens;
  if (typeof action.ones === "number") next.ones = action.ones;
  if (action.group === true && typeof next.ones === "number" && next.ones >= 10) {
    next.tens = (next.tens ?? 0) + 1;
    next.ones = next.ones - 10;
  }
  return next;
}

/** Build count_along cues from avatar text (one, two, … / one hop…). */
export function buildCountAlongCues(
  text: string,
  max = 20,
): MathAvatarCue[] {
  const cues: MathAvatarCue[] = [];
  const re =
    /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)(?:\s+hops?)?\b/gi;
  let match: RegExpExecArray | null;
  const seen = new Set<string>();
  while ((match = re.exec(text)) !== null) {
    const word = match[1]!.toLowerCase();
    const n = NUMBER_WORDS[word];
    if (!n || n > max) continue;
    const phrase = match[0];
    const isHop = /\bhop/i.test(phrase);
    const key = `${isHop ? "hop" : "count"}:${n}`;
    if (seen.has(key)) continue;
    seen.add(key);
    cues.push({
      say: phrase,
      do: isHop ? { hop_to: n } : { highlight: n, fill: n },
    });
  }
  return cues;
}

/**
 * Cue indices whose `say` has fully appeared in the live spoken-so-far text
 * (same stream the subtitle / `avatar.show` swaps use). Cues fire in order.
 */
export function cueIndicesDueInSpoken(
  spokenSoFar: string,
  cues: MathAvatarCue[],
  alreadyFired: ReadonlySet<number>,
): number[] {
  if (!spokenSoFar?.trim() || !cues.length) return [];
  const lower = spokenSoFar.toLowerCase();
  const due: number[] = [];
  let searchFrom = 0;
  for (let i = 0; i < cues.length; i++) {
    const say = cues[i]?.say?.trim() ?? "";
    if (!say) continue;
    const needle = say.toLowerCase();
    let at = lower.indexOf(needle, searchFrom);
    let matchedLen = needle.length;
    // TTS / subtitle often drops trailing punctuation on the cue phrase.
    if (at < 0) {
      const stripped = needle.replace(/[.,!?;:]+$/g, "").trim();
      if (stripped && stripped !== needle) {
        at = lower.indexOf(stripped, searchFrom);
        matchedLen = stripped.length;
      }
    }
    if (at < 0) break;
    searchFrom = at + matchedLen;
    if (!alreadyFired.has(i)) due.push(i);
  }
  return due;
}

/**
 * Segment avatar text for cue timing (fallback when no word timestamps).
 * Speaks pieces in order; fire cue i when piece i+1 starts (after piece i's say).
 */
export function segmentTextByCues(
  text: string,
  cues: MathAvatarCue[],
): { pieces: string[]; cueIndexAfterPiece: Array<number | null> } {
  if (!cues.length) {
    return { pieces: [text], cueIndexAfterPiece: [null] };
  }
  const pieces: string[] = [];
  const cueIndexAfterPiece: Array<number | null> = [];
  let cursor = 0;
  const lower = text.toLowerCase();

  cues.forEach((cue, cueIndex) => {
    const say = cue.say.trim();
    if (!say) return;
    const at = lower.indexOf(say.toLowerCase(), cursor);
    if (at < 0) return;
    const before = text.slice(cursor, at + say.length);
    if (before.trim()) {
      pieces.push(before);
      cueIndexAfterPiece.push(cueIndex);
    }
    cursor = at + say.length;
  });

  const rest = text.slice(cursor);
  if (rest.trim()) {
    pieces.push(rest);
    cueIndexAfterPiece.push(null);
  }

  if (pieces.length === 0) {
    return { pieces: [text], cueIndexAfterPiece: [null] };
  }
  return { pieces, cueIndexAfterPiece };
}

export function initialCueState(diagram: {
  kind?: string;
  filled?: unknown;
  marks?: unknown;
  jumps?: unknown;
  hour?: unknown;
  minute?: unknown;
  count?: unknown;
}): MathDiagramCueState {
  // Before-state: empty highlights / frog at start / no fills shown yet when cues drive the reveal.
  if (diagram.kind === "clock") {
    return {
      time: null,
      highlight: null,
      fill: null,
      hopsDone: 0,
      hopTo: null,
      total: false,
    };
  }
  return {
    highlight: null,
    hopTo: null,
    hopsDone: 0,
    fill: null,
    total: false,
    label: null,
    time: null,
    tableRow: null,
  };
}
