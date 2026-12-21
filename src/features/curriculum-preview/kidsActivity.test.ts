import assert from "node:assert/strict";
import test from "node:test";
import { isKidsActivityCourse, isMathematicsPreview } from "./types.ts";
import { buildWebPreviewDocument } from "../../utils/webCodeWorkspace.ts";

test("only the Kids Friendly Activities category turns on the kids layout", () => {
  assert.equal(isKidsActivityCourse({ category: "Kids Friendly Activities" }), true);
  assert.equal(isKidsActivityCourse({ category: "  kids friendly activities " }), true);
  assert.equal(isKidsActivityCourse({ category: "coding" }), false);
  assert.equal(isKidsActivityCourse({ category: "Kids" }), false);
  assert.equal(isKidsActivityCourse({}), false);
  assert.equal(isKidsActivityCourse(null), false);
  assert.equal(isMathematicsPreview({ category: "Kids Friendly Activities" }), false);
});

test("the fit script is added only when asked, after the learner's code", () => {
  const sources = { html: "<div id='stage'></div>", css: "", javascript: "say('hi');" };
  const plain = buildWebPreviewDocument(sources);
  const fitted = buildWebPreviewDocument(sources, { fitToView: true });
  assert.equal(plain.includes("transformOrigin"), false);
  assert.equal(fitted.includes("transformOrigin"), true);
  assert.ok(fitted.indexOf("say('hi');") < fitted.indexOf("transformOrigin"));
  // Error line numbers point into the learner's code, so they must not move.
  const learnerLine = (doc: string) => doc.slice(0, doc.indexOf("say('hi');")).split("\n").length;
  assert.equal(learnerLine(fitted), learnerLine(plain));
});
