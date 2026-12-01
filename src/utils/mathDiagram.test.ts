import assert from "node:assert/strict";
import test from "node:test";
import {
  buildClockSvg,
  buildCountRowSvg,
  buildNumberLineSvg,
  buildTenFrameSvg,
  diagramToDataUrl,
} from "./mathDiagram.ts";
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
