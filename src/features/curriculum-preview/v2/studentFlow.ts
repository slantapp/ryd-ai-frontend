import type {
  CurriculumV2Data,
  Question,
  QuestionBeat,
  QuestionRetry,
} from "./types";
import { stripStaffDeveloperNotes } from "./speechText";

/** Student simulation default: 2 wrong tries, then continue. */
export const DEFAULT_STUDENT_QUESTION_RETRY: Required<
  Pick<QuestionRetry, "max" | "on_exhausted">
> &
  QuestionRetry = {
  max: 2,
  on_exhausted: "continue",
};

/**
 * Beginner code questions get a third try when the lesson does not set a max:
 * the first miss is the authored hint, the second is what the program printed,
 * and the third shows the answer.
 */
export const BEGINNER_CODE_QUESTION_RETRY = 3;

export function resolveQuestionRetry(
  beat: QuestionBeat,
  curriculum: CurriculumV2Data,
  opts: { maths?: boolean } = {},
): { max: number; hint?: string; on_exhausted: "continue" } {
  const fromBeat = beat.retry;
  const fromDefaults = curriculum.defaults?.question_retry;
  const beginnerCode =
    beat.question.type === "code_test" && curriculum.level === "Beginner";
  const fallback = beginnerCode
    ? BEGINNER_CODE_QUESTION_RETRY
    : DEFAULT_STUDENT_QUESTION_RETRY.max;

  const authored = fromBeat?.max ?? fromDefaults?.max;
  // Maths courses: an authored `max` counts retries AFTER the first try
  // ("max": 1 = a hint and one more try), so the child always gets the hint
  // before the answer. Returned `max` is wrong tries allowed in total.
  // Coding courses keep `max` = total wrong tries, as documented.
  const max =
    opts.maths && typeof authored === "number"
      ? Math.max(0, authored) + 1
      : Math.max(0, authored ?? fallback);

  return {
    max,
    hint: fromBeat?.hint ?? fromDefaults?.hint,
    on_exhausted:
      fromBeat?.on_exhausted ??
      fromDefaults?.on_exhausted ??
      DEFAULT_STUDENT_QUESTION_RETRY.on_exhausted,
  };
}

/**
 * Teaching lines after wrong attempts are exhausted.
 * Prefer instructional demo/example explanations over question.explanation,
 * which authors sometimes write as success celebrations ("You built…").
 */
export function resolveExhaustedWrongTeachingLines(
  question: Question,
  opts: { maths?: boolean } = {},
): string[] {
  // Staff QA notes are stripped in maths courses only; coding text stays as written.
  const clean = (text: string) =>
    opts.maths ? stripStaffDeveloperNotes(text) : text;
  if (question.type === "code_test") {
    const demoTeach = clean(
      question.code_example?.explanation?.trim() ?? "",
    );
    if (demoTeach) {
      return [`Here's how it should work. ${demoTeach}`];
    }
  }

  if (question.type === "formula_test") {
    const formulaTeach = clean(
      question.formula_example?.explanation?.trim() ?? "",
    );
    if (formulaTeach) {
      return [`Here's how it should work. ${formulaTeach}`];
    }
  }

  const explanation = clean(
    question.explanation?.trim() ?? "",
  );
  if (!explanation) return [];

  // Avoid speaking success-phrased copy after a failed attempt.
  if (/^\s*you (made|built|did|put|finished|added)\b/i.test(explanation)) {
    return [
      "Let's look at the correct approach together, then keep learning.",
    ];
  }

  return [`Here's the idea. ${explanation}`];
}

/**
 * First miss speaks the lesson hint. Later misses, while tries remain,
 * speak the actual problem: the print, the error, or the page check.
 */
export function codeAttemptHint(input: {
  attempt: number;
  authoredHint?: string;
  runLines?: string[];
  failure?: string;
}): string | undefined {
  if (input.attempt < 2) return input.authoredHint;
  const failure = input.failure?.replace(/\s*\n\s*/g, " ").replace(/\s+/g, " ").trim();
  const detail = (input.runLines ?? []).find((line) => {
    const text = line.trim();
    if (!text || text.startsWith("@@details@@")) return false;
    if (/^[⏳✅❌✓✗⚠]/.test(text)) return false;
    if (text === "Example output") return false;
    return true;
  });
  if (failure && /printed|wanted|query|preview|should print/i.test(failure)) return failure;
  if (
    detail &&
    /IndentationError|semicolon|memory|format|took too long|didn't print|not a mistake|not available/i.test(
      detail,
    )
  ) {
    return detail;
  }
  return failure || detail || input.authoredHint;
}
