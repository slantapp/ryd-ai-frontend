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
  /** Optional skip size for hop animation (`by` on hop_to). */
  hopBy?: number | null;
  /** Fill count for ten frames / grids. */
  fill?: number | null;
  /** Items taken away so far (count_row). */
  takeAway?: number | null;
  /** Show total / label badge. */
  total?: boolean;
  label?: string | null;
  /** Clock time "h:mm". */
  time?: string | null;
  /** Bumps on every `set_time` so the clock re-sweeps even if the string repeats. */
  timeVersion?: number;
  /** Table row highlight (1-based). */
  tableRow?: number | null;
  /** Balance tip: -1 left, 0 level, 1 right. */
  tip?: -1 | 0 | 1 | null;
  left?: string | number | null;
  right?: string | number | null;
  tens?: number | null;
  ones?: number | null;
  /** Hundred-chart cells that stay lit. */
  litCells?: number[];
  /** Pattern: how many items showing; core boxed. */
  show?: number | null;
  core?: boolean;
  /** Share: items dealt so far. */
  deal?: number | null;
  /** Fraction model. */
  split?: number | null;
  shade?: number | null;
  /** Grid robot step (1-based path index). */
  step?: number | null;
  /** Tally marks drawn. */
  tally?: number | null;
  /** Picture/bar graph grow [row, value] (latest cue). */
  grow?: [number, number] | null;
  /** Accumulated pictograph row counts (0-based). */
  rowCounts?: number[] | null;
  /** `0` = grow rows are 0-based; `1` = 1-based. */
  growIndexBase?: 0 | 1 | null;
  /** Shapes fold line. */
  fold?: boolean;
  /** Sides that stay lit on shapes (1-based). */
  litSides?: number[];
  /** Count-row two groups slide together. */
  joined?: boolean;
  /** Count-row two rows paired. */
  matched?: boolean;
  /** Generic reset marker. */
  reset?: boolean;
  /**
   * Count-row: the screen counts items (highlight / total cues or count_along),
   * so not-yet-counted items start faded. False = take-away / match only:
   * items stay full colour (M5 P1/P3).
   */
  counting?: boolean;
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

function tipFromSides(
  left: string | number | null | undefined,
  right: string | number | null | undefined,
): -1 | 0 | 1 | null {
  const ln = typeof left === "number" ? left : Number(String(left ?? "").trim());
  const rn =
    typeof right === "number" ? right : Number(String(right ?? "").trim());
  if (!Number.isFinite(ln) || !Number.isFinite(rn)) return null;
  if (ln < rn) return 1;
  if (ln > rn) return -1;
  return 0;
}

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
      hopBy: null,
      fill: null,
      takeAway: null,
      total: false,
      label: null,
      time: null,
      tableRow: null,
      tip: 0,
      left: null,
      right: null,
      tens: null,
      ones: null,
      litCells: [],
      show: null,
      core: false,
      deal: null,
      split: null,
      shade: null,
      step: null,
      tally: null,
      grow: null,
      rowCounts: [],
      growIndexBase: null,
      fold: false,
      litSides: [],
      joined: false,
      matched: false,
    };
  }
  const next: MathDiagramCueState = { ...prev };
  if (typeof action.highlight === "number") {
    next.highlight = action.highlight;
    // Hundred chart / times table: each highlight stays lit.
    const lit = new Set(next.litCells ?? []);
    lit.add(action.highlight);
    next.litCells = [...lit].sort((a, b) => a - b);
    // Shapes: sides stay lit as she counts around.
    const sides = new Set(next.litSides ?? []);
    sides.add(action.highlight);
    next.litSides = [...sides].sort((a, b) => a - b);
  }
  if (typeof action.hop_to === "number") {
    next.hopTo = action.hop_to;
    next.hopsDone = action.hop_to;
    next.hopBy =
      typeof action.by === "number" && action.by > 0 ? Number(action.by) : null;
  }
  if (typeof action.jump === "number") {
    next.hopTo = (prev.hopTo ?? 0) + Number(action.jump);
    next.hopsDone = next.hopTo;
  }
  if (typeof action.mark === "number") next.hopTo = action.mark;
  if (typeof action.fill === "number") next.fill = action.fill;
  if (typeof action.add === "number") {
    // Absolute: show the first k coins/clips (Fix Test D14/D19 use add: 1..n).
    const k = Math.max(0, Number(action.add));
    next.fill = k;
    next.highlight = k;
  }
  if (typeof action.take_away === "number") {
    // Absolute: k items have gone (count_row drops the last k). Do not rewrite
    // highlight — remaining items keep their look until a later highlight cue.
    const gone = Math.max(0, Number(action.take_away));
    next.takeAway = gone;
    if (typeof prev.fill === "number") {
      // Ten-frame / fill-based kinds: restore pre-takeaway fill, then subtract gone.
      const full =
        typeof prev.takeAway === "number"
          ? prev.fill + prev.takeAway
          : prev.fill;
      next.fill = Math.max(0, full - gone);
    }
  }
  if (action.total === true) next.total = true;
  if (typeof action.label === "string") next.label = action.label;
  if (typeof action.set_time === "string") {
    next.time = action.set_time;
    next.timeVersion = (prev.timeVersion ?? 0) + 1;
  }
  if (typeof action.table_row === "number") next.tableRow = action.table_row;

  // Absolute pan loads (preferred in v13.4).
  if (action.left != null) {
    next.left = action.left as string | number;
  }
  if (action.right != null) {
    next.right = action.right as string | number;
  }
  if (action.add_left != null) {
    next.left = action.add_left as string | number;
  }
  if (action.add_right != null) {
    next.right = action.add_right as string | number;
  }
  if (action.tip === -1 || action.tip === 0 || action.tip === 1) {
    next.tip = action.tip;
  } else if (action.level === true || action.equal === true) {
    next.tip = 0;
  } else if (action.left != null || action.right != null) {
    const derived = tipFromSides(next.left, next.right);
    if (derived != null) next.tip = derived;
  } else if (action.add_left != null) {
    next.tip = -1;
  } else if (action.add_right != null) {
    next.tip = 1;
  }

  if (typeof action.tens === "number") next.tens = action.tens;
  if (typeof action.ones === "number") next.ones = action.ones;
  if (
    (action.group === true || action.group === 10) &&
    typeof next.ones === "number" &&
    next.ones >= 10
  ) {
    next.tens = (next.tens ?? 0) + 1;
    next.ones = next.ones - 10;
  }
  if (
    (action.ungroup === true || action.ungroup === 1) &&
    typeof next.tens === "number" &&
    next.tens >= 1
  ) {
    next.tens = next.tens - 1;
    next.ones = (next.ones ?? 0) + 10;
  }

  if (typeof action.show === "number") next.show = action.show;
  if (action.core === true) next.core = true;
  if (typeof action.deal === "number") next.deal = action.deal;
  if (typeof action.split === "number") next.split = action.split;
  if (typeof action.shade === "number") next.shade = action.shade;
  if (typeof action.step === "number") next.step = action.step;
  if (typeof action.tally === "number") {
    next.tally = action.tally;
  } else if (typeof prev.tally === "number") {
    // Tally screens counted with count_along: each number word draws a mark (K8).
    const n =
      typeof action.fill === "number"
        ? action.fill
        : typeof action.highlight === "number"
          ? action.highlight
          : null;
    if (n != null) next.tally = n;
  }
  if (Array.isArray(action.grow) && action.grow.length >= 2) {
    const rawRow = Number(action.grow[0]);
    const value = Math.max(0, Number(action.grow[1]));
    next.grow = [rawRow, value];
    let base = next.growIndexBase ?? null;
    if (base == null) {
      base = rawRow === 0 ? 0 : 1;
    }
    next.growIndexBase = base;
    const idx = base === 0 ? rawRow : rawRow - 1;
    if (idx >= 0) {
      const rows = [...(next.rowCounts ?? [])];
      while (rows.length <= idx) rows.push(0);
      rows[idx] = value;
      next.rowCounts = rows;
    }
  }
  if (action.fold === true) next.fold = true;
  if (action.join === true) next.joined = true;
  if (action.match === true) next.matched = true;

  return next;
}

/**
 * Build count_along cues from avatar text.
 * Counts number words in order starting at 1 (or hops), ignoring earlier
 * stray number words like "ten" in "ten frame".
 */
export function buildCountAlongCues(
  text: string,
  max = 20,
  /** Diagram kind: on a number line every counted number is a hop (D8). */
  kind?: string,
): MathAvatarCue[] {
  const hopEveryNumber = kind === "number_line";
  const cues: MathAvatarCue[] = [];
  const re =
    /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)(?:\s+hops?)?\b/gi;
  let match: RegExpExecArray | null;
  let nextCount = 1;
  let nextHop = 1;
  let countingStarted = false;
  let hoppingStarted = false;

  while ((match = re.exec(text)) !== null) {
    const word = match[1]!.toLowerCase();
    const n = NUMBER_WORDS[word];
    if (!n || n > max) continue;
    const phrase = match[0];
    const isHop = /\bhop/i.test(phrase);

    if (isHop) {
      if (!hoppingStarted) {
        if (n !== 1) continue;
        hoppingStarted = true;
      } else if (n !== nextHop) {
        continue;
      }
      cues.push({ say: phrase, do: { hop_to: n } });
      nextHop = n + 1;
      continue;
    }

    // Plain counting: must start at "one", then only the next number.
    if (!countingStarted) {
      if (n !== 1) continue;
      countingStarted = true;
    } else if (n !== nextCount) {
      continue;
    }
    cues.push({
      say: phrase,
      do: hopEveryNumber ? { hop_to: n } : { highlight: n, fill: n },
    });
    nextCount = n + 1;
    if (nextCount > max) break;
  }
  return cues;
}

function findSayInSpoken(
  lower: string,
  needle: string,
  searchFrom: number,
): { at: number; matchedLen: number } {
  const tryMatch = (n: string): { at: number; matchedLen: number } => {
    let from = searchFrom;
    while (from <= lower.length) {
      const at = lower.indexOf(n, from);
      if (at < 0) return { at: -1, matchedLen: 0 };
      const prev = at > 0 ? lower[at - 1] : "";
      const next = lower[at + n.length] ?? "";
      // Whole-word only (E4): reject "ten" inside "tens" / "seventeen".
      const prevOk = !prev || !/[a-z0-9]/i.test(prev);
      const nextOk = !next || !/[a-z0-9]/i.test(next);
      if (prevOk && nextOk) return { at, matchedLen: n.length };
      from = at + 1;
    }
    return { at: -1, matchedLen: 0 };
  };

  const direct = tryMatch(needle);
  if (direct.at >= 0) return direct;
  const stripped = needle.replace(/[.,!?;:]+$/g, "").trim();
  if (stripped && stripped !== needle) return tryMatch(stripped);
  return { at: -1, matchedLen: 0 };
}

/**
 * Cue indices whose `say` has fully appeared in the live spoken-so-far text.
 * Cues fire in order; each match is searched after the previous cue.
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
    const { at, matchedLen } = findSayInSpoken(lower, needle, searchFrom);
    if (at < 0) break;
    searchFrom = at + matchedLen;
    if (!alreadyFired.has(i)) due.push(i);
  }
  return due;
}

/**
 * Segment avatar text for cue timing.
 * Each cue's `say` becomes its own speech piece so we can fire the cue when
 * that piece *starts* (voice reaches the word).
 */
export function segmentTextByCues(
  text: string,
  cues: MathAvatarCue[],
): {
  pieces: string[];
  /** Cue to fire when this piece starts speaking (null = none). */
  cueIndexOnPieceStart: Array<number | null>;
  /** @deprecated alias kept for older callers — same as cueIndexOnPieceStart */
  cueIndexAfterPiece: Array<number | null>;
} {
  if (!cues.length) {
    return {
      pieces: [text],
      cueIndexOnPieceStart: [null],
      cueIndexAfterPiece: [null],
    };
  }
  const pieces: string[] = [];
  const cueIndexOnPieceStart: Array<number | null> = [];
  let cursor = 0;
  const lower = text.toLowerCase();

  cues.forEach((cue, cueIndex) => {
    const say = cue.say.trim();
    if (!say) return;
    const at = lower.indexOf(say.toLowerCase(), cursor);
    if (at < 0) return;
    const before = text.slice(cursor, at);
    if (before.trim()) {
      pieces.push(before);
      cueIndexOnPieceStart.push(null);
    }
    pieces.push(text.slice(at, at + say.length));
    cueIndexOnPieceStart.push(cueIndex);
    cursor = at + say.length;
  });

  const rest = text.slice(cursor);
  if (rest.trim()) {
    pieces.push(rest);
    cueIndexOnPieceStart.push(null);
  }

  if (pieces.length === 0) {
    return {
      pieces: [text],
      cueIndexOnPieceStart: [null],
      cueIndexAfterPiece: [null],
    };
  }
  return {
    pieces,
    cueIndexOnPieceStart,
    cueIndexAfterPiece: cueIndexOnPieceStart,
  };
}

export type CuedSpeechUtterance = {
  text: string;
  /** Cue indices to fire, timed as a fraction of this utterance (0 = start). */
  events: Array<{ cueIndex: number; atRatio: number }>;
};

/**
 * Build smooth speech utterances for cued avatar text.
 * Consecutive short cue words ("One, two, three…") stay in one TTS call so
 * counting isn't choppy; cues still fire at each word's place in the phrase.
 */
export function planCuedSpeech(
  text: string,
  cues: MathAvatarCue[],
): CuedSpeechUtterance[] {
  if (!cues.length) {
    return text.trim() ? [{ text, events: [] }] : [];
  }

  const lower = text.toLowerCase();
  type Hit = { cueIndex: number; start: number; end: number };
  const hits: Hit[] = [];
  let searchFrom = 0;
  cues.forEach((cue, cueIndex) => {
    const say = cue.say?.trim() ?? "";
    if (!say) return;
    const { at, matchedLen } = findSayInSpoken(lower, say.toLowerCase(), searchFrom);
    if (at < 0) return;
    hits.push({ cueIndex, start: at, end: at + matchedLen });
    searchFrom = at + matchedLen;
  });

  if (hits.length === 0) {
    return text.trim() ? [{ text, events: [] }] : [];
  }

  const utterances: CuedSpeechUtterance[] = [];
  let cursor = 0;

  const flushPreamble = (upTo: number) => {
    const chunk = text.slice(cursor, upTo);
    if (chunk.trim()) {
      utterances.push({ text: chunk, events: [] });
    }
    cursor = upTo;
  };

  // Bundle consecutive hits when the gap between them is only short glue
  // (comma/space), so "One, two, three, four, five." is one utterance.
  let bundle: Hit[] = [];
  const flushBundle = () => {
    if (!bundle.length) return;
    const first = bundle[0]!;
    const last = bundle[bundle.length - 1]!;
    // Include trailing punctuation after the last cue (e.g. "five.")
    let end = last.end;
    while (end < text.length && /[.,!?;:\s]/.test(text[end]!)) {
      end += 1;
      // Stop before the next sentence letter if we've already taken one punct.
      if (end < text.length && /[A-Za-z]/.test(text[end]!) && /[.!?]/.test(text[end - 1]!)) {
        break;
      }
    }
    // Don't swallow the start of a long following cue phrase.
    flushPreamble(first.start);
    const span = text.slice(first.start, end);
    const spanLen = Math.max(1, span.length);
    utterances.push({
      text: span,
      events: bundle.map((h) => ({
        cueIndex: h.cueIndex,
        atRatio: Math.min(0.95, Math.max(0, (h.start - first.start) / spanLen)),
      })),
    });
    cursor = end;
    bundle = [];
  };

  for (let i = 0; i < hits.length; i++) {
    const hit = hits[i]!;
    if (!bundle.length) {
      bundle = [hit];
      continue;
    }
    const prev = bundle[bundle.length - 1]!;
    const gap = text.slice(prev.end, hit.start);
    const glueOnly = /^[\s,;:/–—-]*$/.test(gap);
    const bothShort =
      hit.end - hit.start <= 14 && prev.end - prev.start <= 14;
    if (glueOnly && bothShort) {
      bundle.push(hit);
    } else {
      flushBundle();
      bundle = [hit];
    }
  }
  flushBundle();

  const rest = text.slice(cursor);
  if (rest.trim()) {
    utterances.push({ text: rest, events: [] });
  }

  return utterances.length ? utterances : [{ text, events: [] }];
}

/** Rough kids-TTS duration for scheduling mid-utterance cues. */
export function estimateSpeechMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  // ~320ms per word + small pad — close to Grade-1 counting pace.
  return Math.max(400, words * 320 + 200);
}

/**
 * Map each cue to the global word index where its `say` *starts* in `text`.
 * Used with avatar `onWord` / `globalWordIndex` so the picture moves when she
 * begins the cue words (model step 4), not after the whole phrase finishes.
 * Returns -1 for cues that cannot be found in order.
 */
export function mapCuesToWordStartIndices(
  text: string,
  cues: MathAvatarCue[],
): number[] {
  // Same whitespace tokens the avatar reports in onWord (globalWordIndex).
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length || !cues.length) {
    return cues.map(() => -1);
  }
  const tokens = words.map(normalizeCueWord);
  const starts: number[] = [];
  let searchFrom = 0;
  for (const cue of cues) {
    const sayWords = (cue.say?.trim() ?? "")
      .split(/\s+/)
      .map(normalizeCueWord)
      .filter(Boolean);
    if (!sayWords.length) {
      starts.push(-1);
      continue;
    }
    let foundAt = -1;
    for (let i = searchFrom; i <= tokens.length - sayWords.length; i++) {
      let ok = true;
      for (let j = 0; j < sayWords.length; j++) {
        // Whole words only (E4): "ten" never matches "tens".
        if (tokens[i + j] !== sayWords[j]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        foundAt = i;
        break;
      }
    }
    if (foundAt < 0) {
      starts.push(-1);
      continue;
    }
    starts.push(foundAt);
    searchFrom = foundAt + sayWords.length;
  }
  return starts;
}

/** Lower-case a word and drop punctuation/quotes at either end ("Ten," → "ten"). */
export function normalizeCueWord(word: string): string {
  return word
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}$¢%]+|[^\p{L}\p{N}¢%]+$/gu, "");
}

/** @deprecated Prefer mapCuesToWordStartIndices — kept for older callers. */
export function mapCuesToWordEndIndices(
  text: string,
  cues: MathAvatarCue[],
): number[] {
  const starts = mapCuesToWordStartIndices(text, cues);
  if (!cues.length) return starts;
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lowerWords = words.map((w) => w.toLowerCase());
  return cues.map((cue, i) => {
    const start = starts[i]!;
    if (start < 0) return -1;
    const sayWords = (cue.say?.trim() ?? "")
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (!sayWords.length) return -1;
    // Re-derive end from start + say length (clamped).
    void lowerWords;
    return start + sayWords.length - 1;
  });
}

/**
 * Cue indices whose mapped word-start index is <= the latest spoken globalWordIndex.
 */
export function cueIndicesDueByWordIndex(
  spokenWordIndex: number,
  cueWordStartIndices: readonly number[],
  alreadyFired: ReadonlySet<number>,
): number[] {
  if (spokenWordIndex < 0 || !cueWordStartIndices.length) return [];
  const due: number[] = [];
  for (let i = 0; i < cueWordStartIndices.length; i++) {
    const start = cueWordStartIndices[i]!;
    if (start < 0) continue;
    if (start > spokenWordIndex) break;
    if (!alreadyFired.has(i)) due.push(i);
  }
  return due;
}

/**
 * Validate that each cue `say` appears in spoken text in order.
 * Returns error messages (empty = ok).
 */
export function validateCuesInSpokenOrder(
  spokenText: string,
  cues: MathAvatarCue[],
): string[] {
  const errors: string[] = [];
  const lower = spokenText.toLowerCase();
  let searchFrom = 0;
  cues.forEach((cue, i) => {
    const say = cue.say?.trim() ?? "";
    if (!say) {
      errors.push(`cues[${i}]: missing say`);
      return;
    }
    const { at, matchedLen } = findSayInSpoken(lower, say.toLowerCase(), searchFrom);
    if (at < 0) {
      const prev = i > 0 ? cues[i - 1]?.say?.trim() : "";
      errors.push(
        prev
          ? `cue '${say}' is not in the avatar's text after '${prev}'`
          : `cue '${say}' is not in the avatar's text`,
      );
      return;
    }
    searchFrom = at + matchedLen;
  });
  return errors;
}

export function initialCueState(
  diagram: {
    kind?: string;
    filled?: unknown;
    marks?: unknown;
    jumps?: unknown;
    hour?: unknown;
    minute?: unknown;
    count?: unknown;
    frog?: unknown;
    min?: unknown;
    left?: unknown;
    right?: unknown;
    tip?: unknown;
    tens?: unknown;
    ones?: unknown;
    start?: unknown;
    start_empty?: unknown;
    count_along?: unknown;
    rows?: unknown;
    items?: unknown;
    parts?: unknown;
    split?: unknown;
    core?: unknown;
  },
  cues: MathAvatarCue[] = [],
): MathDiagramCueState {
  if (diagram.kind === "clock") {
    let hour = Number(diagram.hour);
    let minute = Number(diagram.minute);
    const hasStart = Number.isFinite(hour) && Number.isFinite(minute);
    if (!hasStart) {
      hour = 12;
      minute = 0;
    } else {
      hour = Math.trunc(hour);
      minute = Math.trunc(minute);
    }
    // If the first set_time is already the authored time (old samples),
    // start at :00 on that hour so the hands still have somewhere to sweep.
    const firstSet = cues.find((c) => typeof c.do?.set_time === "string");
    const dest =
      typeof firstSet?.do?.set_time === "string"
        ? firstSet.do.set_time.trim()
        : null;
    const authored = `${hour}:${String(minute).padStart(2, "0")}`;
    if (dest && dest === authored && minute !== 0) {
      minute = 0;
    }
    return {
      time: `${hour}:${String(minute).padStart(2, "0")}`,
      timeVersion: 0,
      highlight: null,
      fill: null,
      hopsDone: 0,
      hopTo: null,
      total: false,
    };
  }
  if (diagram.kind === "balance") {
    const left = diagram.left as string | number | null | undefined;
    const right = diagram.right as string | number | null | undefined;
    const tip =
      diagram.tip === -1 || diagram.tip === 0 || diagram.tip === 1
        ? diagram.tip
        : tipFromSides(left, right) ?? 0;
    return {
      left: left ?? null,
      right: right ?? null,
      tip,
      highlight: null,
      fill: null,
      hopsDone: 0,
      hopTo: null,
      total: false,
    };
  }
  if (diagram.kind === "base_ten") {
    return {
      tens: typeof diagram.tens === "number" ? diagram.tens : 0,
      ones: typeof diagram.ones === "number" ? diagram.ones : 0,
      highlight: null,
      fill: null,
      hopsDone: 0,
      hopTo: null,
      total: false,
    };
  }
  if (diagram.kind === "number_line") {
    const frog =
      diagram.frog != null
        ? Number(diagram.frog)
        : diagram.min != null
          ? Number(diagram.min)
          : 0;
    return {
      highlight: null,
      hopTo: frog,
      hopsDone: 0,
      fill: null,
      total: false,
      label: null,
      time: null,
      tableRow: null,
    };
  }

  // F2: without count_along, `filled` is the starting count (P6).
  if (diagram.kind === "ten_frame") {
    const authored = Number(diagram.filled);
    const startFill =
      diagram.count_along === true
        ? 0
        : Number.isFinite(authored) && authored > 0
          ? Math.trunc(authored)
          : 0;
    return {
      highlight: null,
      hopTo: null,
      hopsDone: 0,
      fill: startFill,
      total: false,
      label: null,
      time: null,
      tableRow: null,
    };
  }

  if (diagram.kind === "pattern") {
    const startShow =
      typeof diagram.start === "number" && Number.isFinite(diagram.start)
        ? Math.max(0, Math.trunc(diagram.start))
        : 0;
    return {
      highlight: null,
      hopTo: null,
      hopsDone: 0,
      fill: null,
      show: startShow,
      core: false,
      total: false,
    };
  }

  if (diagram.kind === "coins" || diagram.kind === "measure") {
    return {
      highlight: null,
      hopTo: null,
      hopsDone: 0,
      fill: 0,
      total: false,
    };
  }

  if (diagram.kind === "grid") {
    return {
      highlight: null,
      hopTo: null,
      hopsDone: 0,
      fill: null,
      step: 0,
      total: false,
    };
  }

  if (diagram.kind === "share") {
    return {
      highlight: null,
      hopTo: null,
      hopsDone: 0,
      fill: null,
      deal: 0,
      total: false,
    };
  }

  if (diagram.kind === "fraction_model") {
    return {
      highlight: null,
      hopTo: null,
      hopsDone: 0,
      fill: null,
      split: 1,
      shade: 0,
      total: false,
    };
  }

  if (diagram.kind === "shapes") {
    return {
      highlight: null,
      hopTo: null,
      hopsDone: 0,
      fill: null,
      fold: false,
      litSides: [],
      total: false,
    };
  }

  if (diagram.kind === "tally") {
    return {
      highlight: null,
      hopTo: null,
      hopsDone: 0,
      fill: null,
      tally: 0,
      total: false,
    };
  }

  if (diagram.kind === "picture_graph") {
    const rowLen = Array.isArray(diagram.rows) ? diagram.rows.length : 0;
    return {
      highlight: null,
      hopTo: null,
      hopsDone: 0,
      fill: null,
      grow: null,
      rowCounts: Array.from({ length: rowLen }, () => 0),
      growIndexBase: null,
      total: false,
    };
  }

  if (diagram.kind === "hundred_chart") {
    return {
      highlight: null,
      hopTo: null,
      hopsDone: 0,
      fill: null,
      litCells: [],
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
    counting:
      diagram.count_along === true ||
      cues.some(
        (c) => typeof c.do?.highlight === "number" || c.do?.total === true,
      ),
  };
}

/**
 * Authoring guidance for exact sync: a cue that starts right after a pause
 * (sentence start, comma, full stop…) lands on a pause measured in the audio,
 * so the picture moves exactly as she starts the word. A cue that starts
 * mid-phrase relies on finer in-phrase timing. Returns one message per such
 * cue (empty = every cue sits on a pause).
 */
export function cueSyncWarnings(text: string, cues: MathAvatarCue[]): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const starts = mapCuesToWordStartIndices(text, cues);
  const out: string[] = [];
  starts.forEach((start, i) => {
    if (start <= 0) return;
    const before = words[start - 1] ?? "";
    if (/[.,!?;:…—–-]["')\]]*$/.test(before)) return;
    const say = cues[i]?.say?.trim() ?? "";
    out.push(
      `cue '${say}' starts mid-phrase (after '${before}'). For exact sync, start the cue right after a comma or full stop, or begin its 'say' earlier at a pause.`,
    );
  });
  return out;
}
