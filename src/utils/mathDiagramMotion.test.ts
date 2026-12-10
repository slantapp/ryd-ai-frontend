import assert from "node:assert/strict";
import test from "node:test";
import { diagramToLiveSvg } from "./mathDiagram.ts";
import {
  applyCueAction,
  buildCountAlongCues,
  initialCueState,
  mapCuesToWordStartIndices,
  type MathAvatarCue,
} from "./mathCues.ts";

const count = (s: string | null, re: RegExp) => (s?.match(re) ?? []).length;

/** Play every cue in order, returning the live SVG after each one. */
function play(diagram: Record<string, unknown>, cues: MathAvatarCue[]) {
  let state = initialCueState(diagram as never, cues);
  const frames: string[] = [];
  const first = diagramToLiveSvg(diagram as never, { ...state, cueDriven: true } as never);
  frames.push(first ?? "");
  for (const cue of cues) {
    const prev = state;
    state = applyCueAction(state, cue.do);
    frames.push(
      diagramToLiveSvg(
        diagram as never,
        { ...state, cueDriven: true } as never,
        { ...prev, cueDriven: true } as never,
      ) ?? "",
    );
  }
  return { state, frames };
}

test("cue words match whole words, ignoring punctuation and quotes", () => {
  const text = 'Check D6. Count by tens. "Ten," twenty, thirty.';
  const starts = mapCuesToWordStartIndices(text, [
    { say: "Ten,", do: {} },
    { say: "twenty", do: {} },
    { say: "thirty.", do: {} },
  ]);
  assert.deepEqual(starts, [5, 6, 7]);
});

test("coins: empty tray, one coin per cue, running total in money (K2)", () => {
  const d = { kind: "coins", items: ["25c", "25c", "10c", "5c"] };
  const cues = [1, 2, 3, 4].map((k) => ({ say: "x", do: { add: k } }));
  const { frames } = play(d, [...cues, { say: "y", do: { total: true } }]);
  assert.equal(count(frames[0]!, /mdm-slide/g), 0);
  assert.doesNotMatch(frames[0]!, /¢/);
  for (let k = 1; k <= 4; k++) {
    assert.equal(count(frames[k]!, /mdm-slide/g), 1, `one coin slides in on cue ${k}`);
  }
  assert.match(frames[1]!, />25¢</);
  assert.match(frames[2]!, />50¢</);
  assert.match(frames[3]!, />60¢</);
  assert.match(frames[4]!, />65¢</);
  assert.match(frames[5]!, /Total: 65¢/);
  assert.doesNotMatch(frames[5]!, /4 coins/);
});

test("pattern pops one item per cue, box only on core (K1)", () => {
  const d = { kind: "pattern", items: ["🔴", "🔵", "🔴", "🔵", "🔴", "🔵"], start: 4, core: 2 };
  const { frames } = play(d, [
    { say: "a", do: { show: 5 } },
    { say: "b", do: { show: 6 } },
    { say: "c", do: { core: true } },
  ]);
  assert.equal(count(frames[0]!, /🔴|🔵/gu), 4);
  assert.doesNotMatch(frames[0]!, /stroke-dasharray/);
  assert.equal(count(frames[1]!, /mdm-pop/g), 1);
  assert.equal(count(frames[2]!, /🔴|🔵/gu), 6);
  assert.match(frames[3]!, /stroke-dasharray="6 4"/);
});

test("robot starts on start, slides one square per step (K3)", () => {
  const d = {
    kind: "grid",
    rows: 3,
    cols: 3,
    start: [0, 0],
    path: [[0, 1], [0, 2], [1, 2], [2, 2]],
    goal: [2, 2],
    item: "🤖",
    goal_item: "⭐",
  };
  const { frames } = play(d, [1, 2, 3, 4].map((n) => ({ say: "x", do: { step: n } })));
  assert.match(frames[0]!, /⭐/);
  assert.equal(count(frames[0]!, /<line/g), 0, "no path before she starts");
  for (let k = 1; k <= 4; k++) {
    assert.match(frames[k]!, /mdm-slide/);
    assert.equal(count(frames[k]!, /mdm-draw/g), 1);
  }
});

test("sharing deals round the plates from a pile (K4)", () => {
  const d = { kind: "share", item: "🍪", count: 6, plates: 3 };
  const { frames } = play(d, [1, 2, 3, 4, 5, 6].map((n) => ({ say: "x", do: { deal: n } })));
  assert.equal(count(frames[0]!, /🍪/gu), 6);
  assert.equal(count(frames[0]!, /mdm-slide/g), 0);
  for (let k = 1; k <= 6; k++) assert.equal(count(frames[k]!, /mdm-slide/g), 1);
  assert.equal(count(frames[6]!, /🍪/gu), 6);
});

test("pizza: whole circle first, then cut lines draw (K5)", () => {
  const d = { kind: "fraction_model", shape: "circle", parts: 1, shaded: 0 };
  const { frames } = play(d, [
    { say: "a", do: { split: 2 } },
    { say: "b", do: { split: 4 } },
    { say: "c", do: { shade: 1 } },
  ]);
  assert.match(frames[0]!, /<circle/);
  assert.equal(count(frames[0]!, /<line/g), 0);
  assert.equal(count(frames[1]!, /mdm-draw/g), 1);
  assert.equal(count(frames[2]!, /mdm-draw/g), 1, "second cut draws, first stays");
  assert.equal(count(frames[2]!, /<line/g), 2);
  assert.match(frames[3]!, /mdm-fade/);
});

test("shapes: sides stay lit and numbered; fold flips a half (K6, L2)", () => {
  const d = { kind: "shapes", shape: "square", symmetry_line: "vertical" };
  const { frames } = play(d, [
    ...[1, 2, 3, 4].map((n) => ({ say: "x", do: { highlight: n } })),
    { say: "f", do: { fold: true } },
  ]);
  assert.equal(count(frames[4]!, /stroke="#dc2626" stroke-width="6"/g), 4);
  assert.equal(count(frames[4]!, /mdm-draw/g), 1);
  assert.match(frames[5]!, /mdm-flip-x/);
  assert.match(frames[5]!, /clipPath/);
});

test("measuring: no clips at start, end to end to the pencil's length (K7)", () => {
  const d = { kind: "measure", object: "✏️", length: 5, unit: "📎" };
  const cues = [1, 2, 3, 4, 5].map((n) => ({ say: "x", do: { add: n } }));
  const { frames } = play(d, [...cues, { say: "t", do: { total: true } }]);
  assert.equal(count(frames[0]!, /<path d="M/g), 0);
  assert.equal(count(frames[5]!, /<path d="M/g), 5);
  assert.match(frames[6]!, /5 paper clips/);
});

test("tally with count_along: one mark and one cat per word (K8)", () => {
  const d = { kind: "tally", count: 7, item: "🐱", count_along: true };
  const cues = buildCountAlongCues(
    "Count the cats with tally marks. One, two, three, four, five, six, seven. Seven cats.",
  );
  const { state, frames } = play(d, cues);
  assert.equal(state.tally, 7);
  assert.equal(count(frames[0]!, /<line/g), 0);
  assert.equal(count(frames[3]!, /<line/g), 3);
  assert.equal(count(frames[7]!, /<line/g), 7);
  assert.equal(count(frames[7]!, /opacity="1"/g), 7);
});

test("picture graph rows grow on their own cue and cats stay 3 (K9)", () => {
  const d = {
    kind: "picture_graph",
    rows: [
      { label: "Cats", icon: "🐱", value: 3 },
      { label: "Dogs", icon: "🐶", value: 5 },
    ],
    start_empty: true,
  };
  const { frames } = play(d, [
    { say: "a", do: { grow: [0, 3] } },
    { say: "b", do: { grow: [1, 5] } },
  ]);
  assert.equal(count(frames[0]!, /🐱|🐶/gu), 0);
  assert.equal(count(frames[1]!, /🐱/gu), 3);
  assert.equal(count(frames[2]!, /🐱/gu), 3);
  assert.equal(count(frames[2]!, /🐶/gu), 5);
  assert.equal(count(frames[2]!, /mdm-pop/g), 5, "only the dogs pop in");
});

test("ten frame keeps the start dots and colours the new ones (F2)", () => {
  const d = { kind: "ten_frame", frames: 1, filled: 7 };
  const { frames } = play(d, [8, 9, 10].map((n) => ({ say: "x", do: { fill: n } })));
  assert.equal(count(frames[0]!, /<circle/g), 7);
  assert.equal(count(frames[3]!, /fill="#2563eb"/g), 3);
});

test("base ten: ten cubes slide into the rod one by one, then it flashes (F3)", () => {
  const d = { kind: "base_ten", tens: 0, ones: 12 };
  const { frames } = play(d, [{ say: "x", do: { group: true } }]);
  const svg = frames[1]!;
  assert.equal(count(svg, /fill="#ea580c"[^>]*mdm-slide/g), 10);
  assert.match(svg, /--delay:900ms/);
  assert.match(svg, /mdm-flash/);
  const vb = (s: string) => /viewBox="([^"]+)"/.exec(s)?.[1];
  assert.equal(vb(frames[0]!), vb(svg), "layout does not shift");
});

test("take-away only screens are not counting screens (P1)", () => {
  const s = initialCueState({ kind: "count_row" }, [{ say: "x", do: { take_away: 1 } }]);
  assert.equal(s.counting, false);
  const c = initialCueState({ kind: "count_row" }, [{ say: "x", do: { highlight: 1 } }]);
  assert.equal(c.counting, true);
});

test("cueSyncWarnings flags only cues that start mid-phrase", async () => {
  const { cueSyncWarnings } = await import("./mathCues.ts");
  const text = "Check D5. Three on this side, five on that side. Now both sides are equal.";
  const w = cueSyncWarnings(text, [
    { say: "Three on this side", do: {} },
    { say: "five on that side", do: {} },
    { say: "both sides are equal", do: {} },
  ]);
  assert.equal(w.length, 1);
  assert.match(w[0]!, /both sides are equal/);
});

test("staff QA notes are stripped in maths only; coding text is untouched", async () => {
  const { stripMarkdownForSpeech } = await import(
    "../features/curriculum-preview/v2/speechText.ts"
  );
  const { resolveExhaustedWrongTeachingLines } = await import(
    "../features/curriculum-preview/v2/studentFlow.ts"
  );
  const coding = "The test passes if: the output is 5.";
  assert.equal(stripMarkdownForSpeech(coding), coding);
  assert.equal(stripMarkdownForSpeech(coding, true), "");
  const q = { type: "multiple_choice", explanation: coding } as never;
  assert.match(resolveExhaustedWrongTeachingLines(q).join(" "), /passes if: the output is 5/);
  assert.deepEqual(resolveExhaustedWrongTeachingLines(q, { maths: true }), []);
});

test("count_along on a number line hops the frog on each number (D8)", () => {
  const cues = buildCountAlongCues("Check D8. Count with me. One, two, three.", 20, "number_line");
  assert.deepEqual(cues.map((c) => c.do), [{ hop_to: 1 }, { hop_to: 2 }, { hop_to: 3 }]);
  const plain = buildCountAlongCues("One, two.", 20, "count_row");
  assert.deepEqual(plain[0]!.do, { highlight: 1, fill: 1 });
});

test("coins carry Canadian motifs and sizes dime < nickel < quarter (D14)", () => {
  const d = { kind: "coins", items: ["25c", "10c", "5c"] };
  const svg = diagramToLiveSvg(d as never, { fill: 3, cueDriven: true } as never) ?? "";
  const radii = [...svg.matchAll(/<circle cx="[^"]+" cy="[^"]+" r="([\d.]+)" fill="#d9dde3"/g)].map((m) => Number(m[1]));
  assert.deepEqual(radii, [22, 16, 19]);
  assert.ok(count(svg, /<ellipse/g) >= 3, "beaver body/tail drawn");
  assert.ok(count(svg, /<path d="M/g) >= 6, "caribou antlers and schooner sails drawn");
});

test("picture graph: a re-render with the same state animates nothing (D21)", () => {
  const d = {
    kind: "picture_graph",
    rows: [
      { label: "Cats", icon: "🐱", value: 3 },
      { label: "Dogs", icon: "🐶", value: 5 },
    ],
    start_empty: true,
  };
  const s = { rowCounts: [3, 5], cueDriven: true };
  const svg = diagramToLiveSvg(d as never, s as never, s as never) ?? "";
  assert.equal(count(svg, /mdm-/g), 0);
});
