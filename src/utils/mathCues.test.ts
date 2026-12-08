import assert from "node:assert/strict";
import test from "node:test";
import {
  applyCueAction,
  buildCountAlongCues,
  cueIndicesDueByWordIndex,
  cueIndicesDueInSpoken,
  estimateSpeechMs,
  initialCueState,
  mapCuesToWordEndIndices,
  mapCuesToWordStartIndices,
  planCuedSpeech,
  segmentTextByCues,
  validateCuesInSpokenOrder,
} from "./mathCues.ts";

test("builds count_along cues from number words and hops", () => {
  const cues = buildCountAlongCues(
    "One, two, three. One hop, two hops, three hops.",
  );
  assert.deepEqual(
    cues.map((c) => c.say.toLowerCase()),
    ["one", "two", "three", "one hop", "two hops", "three hops"],
  );
  assert.deepEqual(cues[0]!.do, { highlight: 1, fill: 1 });
  assert.deepEqual(cues[3]!.do, { hop_to: 1 });
});

test("count_along ignores non-sequential number words like ten frame (T6)", () => {
  const cues = buildCountAlongCues(
    "Fill the ten frame. One, two, three, four, five, six, seven.",
  );
  assert.deepEqual(
    cues.map((c) => c.say.toLowerCase()),
    ["one", "two", "three", "four", "five", "six", "seven"],
  );
  assert.equal(cues[0]!.do.highlight, 1);
  assert.equal(cues[6]!.do.highlight, 7);
});

test("applies absolute hop_to / fill / table_row / set_time", () => {
  let state = initialCueState({ kind: "number_line" });
  state = applyCueAction(state, { hop_to: 2 });
  assert.equal(state.hopTo, 2);
  state = applyCueAction(state, { fill: 7 });
  assert.equal(state.fill, 7);
  state = applyCueAction(state, { table_row: 3 });
  assert.equal(state.tableRow, 3);
  state = applyCueAction(state, { set_time: "3:30" });
  assert.equal(state.time, "3:30");
});

test("clock initialCueState uses authored hour/minute (T8)", () => {
  const state = initialCueState({ kind: "clock", hour: 3, minute: 0 });
  assert.equal(state.time, "3:00");
});

test("clock start backs up to :00 when authored time equals set_time cue", () => {
  const state = initialCueState(
    { kind: "clock", hour: 3, minute: 30 },
    [{ say: "half past three", do: { set_time: "3:30" } }],
  );
  assert.equal(state.time, "3:00");
});

test("set_time bumps timeVersion so the clock can re-sweep", () => {
  let state = initialCueState({ kind: "clock", hour: 3, minute: 0 });
  assert.equal(state.timeVersion ?? 0, 0);
  state = applyCueAction(state, { set_time: "3:30" });
  assert.equal(state.time, "3:30");
  assert.equal(state.timeVersion, 1);
});

test("balance tip derives from numeric left/right (T9)", () => {
  const state = initialCueState({
    kind: "balance",
    left: "2",
    right: "5",
  });
  assert.equal(state.tip, 1);
  let next = applyCueAction(state, { left: 8, right: 3 });
  assert.equal(next.tip, -1);
  next = applyCueAction(next, { left: 4, right: 4 });
  assert.equal(next.tip, 0);
});

test("segments avatar text so each say maps to a piece start (T1)", () => {
  const text = "Let's count. One, two, three. There are three apples.";
  const cues = [
    { say: "One", do: { highlight: 1 } },
    { say: "two", do: { highlight: 2 } },
    { say: "three.", do: { highlight: 3 } },
    { say: "There are three apples", do: { total: true } },
  ];
  const { pieces, cueIndexOnPieceStart, cueIndexAfterPiece } =
    segmentTextByCues(text, cues);
  assert.ok(pieces.length >= 4);
  assert.ok(cueIndexOnPieceStart.includes(0));
  assert.ok(cueIndexOnPieceStart.includes(3));
  assert.deepEqual(cueIndexAfterPiece, cueIndexOnPieceStart);
  // Multi-word cue is its own piece (T7).
  const multiIdx = cueIndexOnPieceStart.indexOf(3);
  assert.ok(multiIdx >= 0);
  assert.match(pieces[multiIdx]!, /There are three apples/i);
});

test("join match and file3 cues update state", () => {
  let state = applyCueAction({}, { join: true, match: true, show: 4, core: true });
  assert.equal(state.joined, true);
  assert.equal(state.matched, true);
  assert.equal(state.show, 4);
  assert.equal(state.core, true);
  state = applyCueAction(state, { deal: 3, split: 4, shade: 1, step: 2, tally: 5 });
  assert.equal(state.deal, 3);
  assert.equal(state.split, 4);
  assert.equal(state.shade, 1);
  assert.equal(state.step, 2);
  assert.equal(state.tally, 5);
  state = applyCueAction(state, { highlight: 10 });
  state = applyCueAction(state, { highlight: 20 });
  assert.deepEqual(state.litCells, [10, 20]);
});

test("take_away reduces fill", () => {
  let state = applyCueAction(initialCueState({}), { fill: 8 });
  state = applyCueAction(state, { take_away: 3 });
  assert.equal(state.fill, 5);
  assert.equal(state.takeAway, 3);
});

test("take_away does not rewrite highlight on count_row", () => {
  let state = applyCueAction({}, { highlight: 5 });
  state = applyCueAction(state, { take_away: 2 });
  assert.equal(state.takeAway, 2);
  assert.equal(state.highlight, 5);
});

test("cueIndicesDueInSpoken fires in order from spoken-so-far", () => {
  const cues = [
    { say: "One", do: { highlight: 1 } },
    { say: "two", do: { highlight: 2 } },
    { say: "five.", do: { highlight: 5 } },
  ];
  const fired = new Set<number>();
  assert.deepEqual(
    cueIndicesDueInSpoken("Let's count. One, two", cues, fired),
    [0, 1],
  );
  fired.add(0);
  fired.add(1);
  // Trailing punctuation on cue may be missing in the subtitle stream.
  assert.deepEqual(
    cueIndicesDueInSpoken(
      "Let's count. One, two, three, four, five There are",
      cues,
      fired,
    ),
    [2],
  );
});

test("validateCuesInSpokenOrder refuses cues not in text in order (T11)", () => {
  const ok = validateCuesInSpokenOrder("One, two, three.", [
    { say: "One", do: { highlight: 1 } },
    { say: "two", do: { highlight: 2 } },
  ]);
  assert.deepEqual(ok, []);

  const bad = validateCuesInSpokenOrder("One, two, three.", [
    { say: "One", do: { highlight: 1 } },
    { say: "four", do: { highlight: 4 } },
  ]);
  assert.ok(bad.length >= 1);
  assert.match(bad[0]!, /four/i);
});

test("E4 cue 'Ten' does not match inside 'tens'", () => {
  const cues = [{ say: "Ten", do: { highlight: 10 } }];
  assert.deepEqual(
    cueIndicesDueInSpoken("Count by tens. Ten, twenty", cues, new Set()),
    [0],
  );
  // Before the whole word "Ten", nothing fires.
  assert.deepEqual(
    cueIndicesDueInSpoken("Count by tens.", cues, new Set()),
    [],
  );
});

test("add is absolute fill for coins/measure", () => {
  let state = initialCueState({ kind: "coins" });
  assert.equal(state.fill, 0);
  state = applyCueAction(state, { add: 1 });
  assert.equal(state.fill, 1);
  state = applyCueAction(state, { add: 2 });
  assert.equal(state.fill, 2);
  state = applyCueAction(state, { add: 4 });
  assert.equal(state.fill, 4);
});

test("picture_graph grow accumulates rows (0-based)", () => {
  let state = initialCueState({
    kind: "picture_graph",
    rows: [{ label: "Cats" }, { label: "Dogs" }],
  });
  assert.deepEqual(state.rowCounts, [0, 0]);
  state = applyCueAction(state, { grow: [0, 3] });
  assert.deepEqual(state.rowCounts, [3, 0]);
  state = applyCueAction(state, { grow: [1, 5] });
  assert.deepEqual(state.rowCounts, [3, 5]);
});

test("pattern and ten_frame before-states", () => {
  const pattern = initialCueState({ kind: "pattern", start: 4, core: 2 }, [
    { say: "Red", do: { show: 5 } },
  ]);
  assert.equal(pattern.show, 4);
  assert.equal(pattern.core, false);

  const frame = initialCueState(
    { kind: "ten_frame", filled: 7 },
    [
      { say: "Eight", do: { fill: 8 } },
      { say: "nine", do: { fill: 9 } },
    ],
  );
  assert.equal(frame.fill, 7);
});

test("mapCuesToWordStartIndices lands on the first word of each say", () => {
  const text =
    "Let's count the apples together. One, two, three, four, five. There are five apples.";
  const cues = [
    { say: "One", do: { highlight: 1 } },
    { say: "two", do: { highlight: 2 } },
    { say: "five.", do: { highlight: 5 } },
    { say: "There are five apples", do: { total: true } },
  ];
  const starts = mapCuesToWordStartIndices(text, cues);
  assert.deepEqual(starts, [5, 6, 9, 10]);
  assert.deepEqual(
    cueIndicesDueByWordIndex(6, starts, new Set()),
    [0, 1],
  );
  assert.deepEqual(
    cueIndicesDueByWordIndex(9, starts, new Set([0, 1])),
    [2],
  );
  // End helper still reports last word for compatibility.
  assert.deepEqual(mapCuesToWordEndIndices(text, cues), [5, 6, 9, 13]);
});

test("planCuedSpeech keeps counting words in one smooth utterance", () => {
  const text =
    "Let's count the apples together. One, two, three, four, five. There are five apples.";
  const cues = [
    { say: "One", do: { highlight: 1 } },
    { say: "two", do: { highlight: 2 } },
    { say: "three", do: { highlight: 3 } },
    { say: "four", do: { highlight: 4 } },
    { say: "five.", do: { highlight: 5 } },
    { say: "There are five apples", do: { total: true } },
  ];
  const plan = planCuedSpeech(text, cues);
  // Preamble + counting run + total phrase (3 utterances, not 11 choppy pieces).
  assert.ok(plan.length <= 4, `expected few utterances, got ${plan.length}`);
  const countRun = plan.find((u) => /one,\s*two,\s*three/i.test(u.text));
  assert.ok(countRun, "counting words should be one utterance");
  assert.equal(countRun!.events.length, 5);
  assert.ok(countRun!.events[0]!.atRatio === 0);
  assert.ok(countRun!.events[4]!.atRatio > countRun!.events[2]!.atRatio);
  assert.ok(estimateSpeechMs(countRun!.text) > 1000);
  // Long total phrase stays its own utterance (not glued onto counting).
  const totalRun = plan.find((u) => /there are five apples/i.test(u.text));
  assert.ok(totalRun);
  assert.equal(totalRun!.events.length, 1);
});
