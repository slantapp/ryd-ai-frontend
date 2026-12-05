import assert from "node:assert/strict";
import test from "node:test";
import {
  buildClockSvg,
  buildCountRowSvg,
  buildNumberLineSvg,
  buildTenFrameSvg,
  diagramToDataUrl,
} from "./mathDiagram.ts";
import { FILE3_KINDS, buildFile3Svg } from "./mathDiagramKinds.ts";
import { formulaProblemOnly } from "./formulaBoard.ts";

test("draws ten_frame and clock (Part 3)", () => {
  assert.match(buildTenFrameSvg({ kind: "ten_frame", filled: 7 }), /<circle/);
  assert.match(
    buildClockSvg({ kind: "clock", hour: 3, minute: 30 }),
    /<line/,
  );
  assert.match(
    diagramToDataUrl({ kind: "ten_frame", filled: 7 }) ?? "",
    /^data:image\/svg\+xml/,
  );
  assert.match(
    diagramToDataUrl({ kind: "clock", hour: 3, minute: 30 }) ?? "",
    /^data:image\/svg\+xml/,
  );
});

test("count_row highlights and shows total (M1)", () => {
  const mid = buildCountRowSvg(
    { kind: "count_row", count: 5, item: "🍎" },
    { highlight: 3 },
  );
  assert.match(mid, /opacity="0.35"/);
  assert.match(mid, />3<\/text>/);

  const total = buildCountRowSvg(
    { kind: "count_row", count: 5, item: "🍎" },
    { highlight: 5, total: true },
  );
  assert.match(total, />5<\/text>/);
  assert.doesNotMatch(total, /opacity="0.35"/);
});

test("number_line cueDriven starts frog at frog/min with no arcs (M2)", () => {
  const before = buildNumberLineSvg(
    { kind: "number_line", min: 0, max: 5, frog: 0 },
    { cueDriven: true, hopTo: 0 },
  );
  assert.match(before, /🐸/);
  assert.doesNotMatch(before, /stroke="#ea580c"/);

  const hopped = buildNumberLineSvg(
    { kind: "number_line", min: 0, max: 5, frog: 0 },
    { cueDriven: true, hopTo: 2 },
  );
  assert.match(hopped, /stroke="#ea580c"/);
});

test("keeps comma place-value identities on the board (F5)", () => {
  assert.equal(formulaProblemOnly("1,000 = 1000"), "1,000 = 1000");
});

test("File 3 kinds draw (Part 3 / Phase A)", () => {
  const samples: Record<string, Record<string, unknown>> = {
    hundred_chart: { kind: "hundred_chart", max: 100 },
    pattern: { kind: "pattern", items: ["red", "blue", "blue"], show: 3, core: true },
    coins: { kind: "coins", items: ["quarter", "dime", "nickel"] },
    grid: {
      kind: "grid",
      rows: 3,
      cols: 3,
      path: [
        [0, 0],
        [0, 1],
        [1, 1],
      ],
      step: 2,
    },
    share: { kind: "share", items: 6, plates: 3, item: "🍎", dealt: 6 },
    fraction_model: { kind: "fraction_model", shape: "circle", parts: 4, shaded: 1 },
    shapes: { kind: "shapes", sides: 3, highlight: 1, fold: true },
    measure: { kind: "measure", units: 5, object: "✏️" },
    tally: { kind: "tally", count: 7 },
    picture_graph: {
      kind: "picture_graph",
      rows: [
        { label: "Cats", count: 3, icon: "🐱" },
        { label: "Dogs", count: 2, icon: "🐶" },
      ],
    },
  };
  for (const kind of FILE3_KINDS) {
    const svg = buildFile3Svg(kind, samples[kind]!);
    assert.ok(svg && svg.includes("<svg"), `${kind} should build SVG`);
    const url = diagramToDataUrl({ kind, ...samples[kind]! } as never);
    assert.match(url ?? "", /^data:image\/svg\+xml/, `${kind} data URL`);
  }
  const lit = buildFile3Svg("hundred_chart", samples.hundred_chart!, {
    litCells: [10, 20],
    highlight: 30,
  });
  assert.match(lit ?? "", /#bfdbfe/);
});
