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
  /** Picture/bar graph grow [row, value]. */
  grow?: [number, number] | null;
  /** Shapes fold line. */
  fold?: boolean;
  /** Count-row two groups slide together. */
  joined?: boolean;
  /** Count-row two rows paired. */
  matched?: boolean;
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
      fold: false,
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
    const base =
      typeof next.fill === "number"
        ? next.fill
        : typeof next.highlight === "number"
          ? next.highlight
          : 0;
    next.fill = base + Number(action.add);
    next.highlight = next.fill;
  }
  if (typeof action.take_away === "number") {
    next.takeAway = Number(action.take_away);
    const base =
      typeof next.fill === "number"
        ? next.fill
        : typeof next.highlight === "number"
          ? next.highlight
          : 0;
    // Absolute: k items have gone, so remaining = previous full count - k when known.
    if (typeof next.fill === "number" || typeof next.highlight === "number") {
      // Prefer interpreting as "k gone from current shown count" only when
      // take_away is smaller than base; otherwise treat as absolute gone count.
      const gone = Number(action.take_away);
      next.fill = Math.max(0, base - gone);
      next.highlight = next.fill;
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
  if (typeof action.tally === "number") next.tally = action.tally;
  if (Array.isArray(action.grow) && action.grow.length >= 2) {
    next.grow = [Number(action.grow[0]), Number(action.grow[1])];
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
): MathAvatarCue[] {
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
    cues.push({ say: phrase, do: { highlight: n, fill: n } });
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
  let at = lower.indexOf(needle, searchFrom);
  let matchedLen = needle.length;
  if (at < 0) {
    const stripped = needle.replace(/[.,!?;:]+$/g, "").trim();
    if (stripped && stripped !== needle) {
      at = lower.indexOf(stripped, searchFrom);
      matchedLen = stripped.length;
    }
  }
  // Word-boundary friendly: allow match when cue is a prefix of a longer token
  // only if followed by space/punct/end (already indexOf). Reject mid-word.
  if (at >= 0 && at > 0) {
    const prev = lower[at - 1];
    if (prev && /[a-z0-9]/i.test(prev)) {
      return { at: -1, matchedLen: 0 };
    }
  }
  return { at, matchedLen };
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
