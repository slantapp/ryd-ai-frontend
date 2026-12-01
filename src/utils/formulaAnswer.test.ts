import assert from "node:assert/strict";
import test from "node:test";
import {
  compareFormulaAnswer,
  normalizeFormulaAnswer,
} from "./formulaAnswer.ts";

test("marks x^2 and x² the same (Part 2 / I18b)", () => {
  assert.equal(compareFormulaAnswer("x²", "x^2"), true);
  assert.equal(compareFormulaAnswer("x^2", "x²"), true);
  assert.equal(
    normalizeFormulaAnswer("x²"),
    normalizeFormulaAnswer("x^2"),
  );
});

test("accepts bare number for unit answers (F1)", () => {
  assert.equal(compareFormulaAnswer("3", "3 cm"), true);
  assert.equal(compareFormulaAnswer("3 cm", "3 cm"), true);
});

test("accepts o'clock forms for times (F1)", () => {
  assert.equal(compareFormulaAnswer("3 o'clock", "3:00"), true);
  assert.equal(compareFormulaAnswer("3 oclock", "3:00"), true);
  assert.equal(compareFormulaAnswer("half past 3", "3:30"), true);
});

test("accepts unicode root and pi from keyboard inserts", () => {
  assert.equal(compareFormulaAnswer("√4", "sqrt(4)"), true);
  assert.equal(compareFormulaAnswer("π", "pi"), true);
});
