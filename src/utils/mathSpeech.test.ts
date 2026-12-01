import assert from "node:assert/strict";
import test from "node:test";
import { toSpeech } from "./mathSpeech.ts";

test("reads dollar amounts for maths voice (F3)", () => {
  const spoken = toSpeech("$1.50 and $2 and $0.75").toLowerCase();
  assert.match(spoken, /dollar/);
  assert.match(spoken, /cents/);
  assert.doesNotMatch(spoken, /one point five(?!0)/);
});

test("protects money when paired with markdown $ strip pattern", () => {
  // Mirrors speechText.stripMarkdownForSpeech(maths=true) money hold.
  let s = "$1.50 and $2 and $0.75";
  const moneyHold: string[] = [];
  s = s.replace(/\$\s*\d+(?:\.\d{1,2})?\b/g, (m) => {
    const i = moneyHold.length;
    moneyHold.push(m);
    return `\uE000${i}\uE001`;
  });
  s = s.replace(/\$([^$\n]+)\$/g, "$1");
  s = s.replace(/\uE000(\d+)\uE001/g, (_m, i: string) => moneyHold[Number(i)] ?? "");
  const spoken = toSpeech(s).toLowerCase();
  assert.match(spoken, /one dollar/);
  assert.match(spoken, /2 dollars/);
  assert.match(spoken, /cents/);
  assert.doesNotMatch(spoken, /one point five/);
});
