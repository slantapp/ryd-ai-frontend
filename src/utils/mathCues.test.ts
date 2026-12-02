import assert from "node:assert/strict";
import test from "node:test";
import {
  applyCueAction,
  buildCountAlongCues,
  cueIndicesDueInSpoken,
  initialCueState,
  segmentTextByCues,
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

test("segments avatar text so each say maps to a piece", () => {
  const text = "Let's count. One, two, three. There are three apples.";
  const cues = [
    { say: "One", do: { highlight: 1 } },
    { say: "two", do: { highlight: 2 } },
    { say: "three.", do: { highlight: 3 } },
    { say: "There are three apples", do: { total: true } },
  ];
  const { pieces, cueIndexAfterPiece } = segmentTextByCues(text, cues);
  assert.ok(pieces.length >= 4);
  assert.equal(cueIndexAfterPiece[0], 0);
  assert.ok(cueIndexAfterPiece.includes(3));
});

test("take_away reduces fill", () => {
  let state = applyCueAction(initialCueState({}), { fill: 8 });
  state = applyCueAction(state, { take_away: 3 });
  assert.equal(state.fill, 5);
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
    cueIndicesDueInSpoken("Let's count. One, two, three, four, five There are", cues, fired),
    [2],
  );
});
