import {
  AVATAR_GESTURE_NAMES,
  resolveAvatarGestureName,
} from "./avatarGesture";
import {
  lintCurriculumCodeTests,
  partitionCodeContractIssues,
} from "@/utils/curriculumCodeContract";
import { cueSyncWarnings, validateCuesInSpokenOrder } from "@/utils/mathCues";
import { resolveCountRowCount } from "@/utils/mathDiagram";

const BEAT_TYPES = new Set([
  "speak",
  "display",
  "media",
  "code_demo",
  "formula_demo",
  "question",
  "pause",
  "recap",
  "bridge",
]);

const ADVANCE_MODES = new Set(["auto", "manual", "on_answer"]);

const VALID_LEVELS = ["Beginner", "Intermediate", "Advanced"];

const AVATAR_GESTURE_KEYS = [
  "gesture",
  "gesture_on_correct",
  "gesture_on_wrong",
] as const;

function validateCodeExample(
  value: unknown,
  label: string,
  errors: string[],
): void {
  if (!value || typeof value !== "object") {
    errors.push(`${label}: code_example must be an object`);
    return;
  }
  const ex = value as Record<string, unknown>;
  if (!ex.code || typeof ex.code !== "string") {
    errors.push(`${label}: code_example requires a 'code' string`);
  }
  if (!ex.language || typeof ex.language !== "string") {
    errors.push(`${label}: code_example requires a 'language' string`);
  }
  if (
    ex.starterCode !== undefined &&
    typeof ex.starterCode !== "string"
  ) {
    errors.push(`${label}: code_example.starterCode must be a string when provided`);
  }
  if (
    ex.solutionCode !== undefined &&
    typeof ex.solutionCode !== "string"
  ) {
    errors.push(`${label}: code_example.solutionCode must be a string when provided`);
  }
  if (
    ex.supportingCode !== undefined &&
    typeof ex.supportingCode !== "string"
  ) {
    errors.push(
      `${label}: code_example.supportingCode must be a string when provided`,
    );
  }
  if (
    ex.supportingLanguage !== undefined &&
    typeof ex.supportingLanguage !== "string"
  ) {
    errors.push(
      `${label}: code_example.supportingLanguage must be a string when provided`,
    );
  }
  if (ex.stdin !== undefined && typeof ex.stdin !== "string") {
    errors.push(`${label}: code_example.stdin must be a string when provided`);
  }
  if (ex.runtime !== undefined && ex.runtime !== "node" && ex.runtime !== "web") {
    errors.push(`${label}: code_example.runtime must be "node" or "web"`);
  }
  if (ex.view !== undefined && ex.view !== "output_only") {
    errors.push(`${label}: code_example.view must be "output_only" when provided`);
  }
  for (const field of ["html", "css", "starterHtml", "starterCss", "version", "setupSql"] as const) {
    if (ex[field] !== undefined && typeof ex[field] !== "string") {
      errors.push(`${label}: code_example.${field} must be a string when provided`);
    }
  }
  if (ex.lockedTabs !== undefined && !Array.isArray(ex.lockedTabs)) {
    errors.push(`${label}: code_example.lockedTabs must be an array when provided`);
  }
  if (
    ex.files !== undefined &&
    (typeof ex.files !== "object" || ex.files === null || Array.isArray(ex.files))
  ) {
    errors.push(`${label}: code_example.files must be an object of file names`);
  }
}

function validateFormulaExample(
  value: unknown,
  label: string,
  errors: string[],
): void {
  if (!value || typeof value !== "object") {
    errors.push(`${label}: formula_example must be an object`);
    return;
  }
  const ex = value as Record<string, unknown>;
  if (!ex.formula || typeof ex.formula !== "string") {
    errors.push(`${label}: formula_example requires a 'formula' string`);
  }
  if (
    ex.notation !== undefined &&
    ex.notation !== "plain" &&
    ex.notation !== "latex"
  ) {
    errors.push(`${label}: formula_example.notation must be "plain" or "latex"`);
  }
}

function validateSay(
  value: unknown,
  label: string,
  errors: string[],
): void {
  if (value === undefined) return;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    errors.push(`${label}: say must be an object`);
    return;
  }
  const say = value as Record<string, unknown>;
  for (const key of [
    "title",
    "question",
    "description",
    "answer",
    "hint",
    "explanation",
  ] as const) {
    if (say[key] !== undefined && typeof say[key] !== "string") {
      errors.push(`${label}: say.${key} must be a string`);
    }
  }
  if (say.points !== undefined && !Array.isArray(say.points)) {
    errors.push(`${label}: say.points must be an array of strings`);
  }
  if (say.options !== undefined && !Array.isArray(say.options)) {
    errors.push(`${label}: say.options must be an array of strings`);
  }
}

function validateDiagram(
  value: unknown,
  label: string,
  errors: string[],
): void {
  if (value === undefined) return;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    errors.push(`${label}: diagram must be an object`);
    return;
  }
  const d = value as Record<string, unknown>;
  if (!d.kind || typeof d.kind !== "string") {
    errors.push(`${label}: diagram.kind is required`);
    return;
  }
  if (d.kind === "svg") {
    if (!d.svg || typeof d.svg !== "string") {
      errors.push(`${label}: diagram.svg is required for kind "svg"`);
    } else if (d.svg.length > 50_000) {
      errors.push(`${label}: diagram.svg must be ≤ 50KB`);
    }
    if (!d.alt || typeof d.alt !== "string") {
      errors.push(`${label}: diagram.alt is required for kind "svg"`);
    }
    return;
  }
  if (d.kind === "number_line") {
    if (typeof d.min !== "number" || typeof d.max !== "number") {
      errors.push(`${label}: number_line diagram requires numeric min and max`);
    }
    if (d.count_along !== undefined && typeof d.count_along !== "boolean") {
      errors.push(`${label}: diagram.count_along must be a boolean`);
    }
    return;
  }
  if (d.kind === "ten_frame") {
    if (typeof d.filled !== "number") {
      errors.push(`${label}: ten_frame diagram requires numeric filled`);
    }
    if (
      d.frames !== undefined &&
      d.frames !== 1 &&
      d.frames !== 2
    ) {
      errors.push(`${label}: ten_frame frames must be 1 or 2`);
    }
    return;
  }
  if (d.kind === "clock") {
    if (typeof d.hour !== "number" || typeof d.minute !== "number") {
      errors.push(`${label}: clock diagram requires numeric hour and minute`);
    }
    return;
  }
  if (d.kind === "count_row") {
    if (resolveCountRowCount(d) == null) {
      errors.push(
        `${label}: count_row diagram requires numeric count (or groups×per_group / rows×cols)`,
      );
    }
    if (d.count_along !== undefined && typeof d.count_along !== "boolean") {
      errors.push(`${label}: diagram.count_along must be a boolean`);
    }
    return;
  }
  if (d.count_along !== undefined && typeof d.count_along !== "boolean") {
    errors.push(`${label}: diagram.count_along must be a boolean`);
  }
  if (d.svg !== undefined && typeof d.svg !== "string") {
    errors.push(`${label}: diagram.svg must be a string when provided`);
  }
}

function validateQuestion(
  q: Record<string, unknown>,
  label: string,
  errors: string[],
): void {
  const qType = q.type;
  if (
    qType !== "multiple_choice" &&
    qType !== "true_false" &&
    qType !== "code_test" &&
    qType !== "formula_test" &&
    qType !== "number_line_place"
  ) {
    errors.push(`${label}: invalid question type`);
    return;
  }
  if (!q.question || typeof q.question !== "string") {
    errors.push(`${label}: missing question text`);
  }
  if (q.stdin !== undefined && typeof q.stdin !== "string") {
    errors.push(`${label}: stdin must be a string when provided`);
  }
  validateDiagram(q.diagram, label, errors);
  validateSay(q.say, label, errors);
  const criteria = q.testCriteria as Record<string, unknown> | undefined;
  if (criteria?.expectedOutput !== undefined && typeof criteria.expectedOutput !== "string") {
    errors.push(`${label}: testCriteria.expectedOutput must be a string`);
  }
  if (criteria?.tests !== undefined && !Array.isArray(criteria.tests)) {
    errors.push(`${label}: testCriteria.tests must be an array`);
  }
  if (criteria?.accept !== undefined) {
    if (
      !Array.isArray(criteria.accept) ||
      criteria.accept.some((item) => typeof item !== "string")
    ) {
      errors.push(`${label}: testCriteria.accept must be an array of strings`);
    }
  }
  if (criteria?.turtleChecks !== undefined) {
    if (!Array.isArray(criteria.turtleChecks)) {
      errors.push(`${label}: testCriteria.turtleChecks must be an array`);
    } else {
      criteria.turtleChecks.forEach((check, index) => {
        const problem = turtleCheckProblem(check);
        if (problem) errors.push(`${label}: testCriteria.turtleChecks[${index}] ${problem}`);
      });
    }
  }
  if (qType === "code_test") {
    if (q.code_example) {
      validateCodeExample(q.code_example, label, errors);
    }
    if (
      q.testCriteria &&
      typeof q.testCriteria === "object" &&
      (q.testCriteria as Record<string, unknown>).solutionCode !== undefined &&
      typeof (q.testCriteria as Record<string, unknown>).solutionCode !== "string"
    ) {
      errors.push(`${label}: testCriteria.solutionCode must be a string when provided`);
    }
  }
  if (qType === "formula_test") {
    const criteria = q.testCriteria as Record<string, unknown> | undefined;
    if (!criteria?.expectedFormula || typeof criteria.expectedFormula !== "string") {
      errors.push(`${label}: formula_test requires testCriteria.expectedFormula`);
    }
    if (q.keyboard !== undefined) {
      if (
        !Array.isArray(q.keyboard) ||
        q.keyboard.some((k) => typeof k !== "string")
      ) {
        errors.push(`${label}: keyboard must be an array of key names`);
      }
    }
  } else if (q.keyboard !== undefined) {
    errors.push(`${label}: keyboard is only allowed on formula_test`);
  }
  if (qType === "number_line_place") {
    if (typeof q.min !== "number" || typeof q.max !== "number") {
      errors.push(`${label}: number_line_place requires numeric min and max`);
    }
    if (typeof q.answer !== "number") {
      errors.push(`${label}: number_line_place requires a numeric answer`);
    }
  }
  if (qType === "multiple_choice") {
    if (!Array.isArray(q.options) || q.options.length < 2) {
      errors.push(`${label}: multiple_choice requires an options array`);
    } else {
      q.options.forEach((opt, i) => {
        if (typeof opt === "string") return;
        if (!opt || typeof opt !== "object" || Array.isArray(opt)) {
          errors.push(`${label}: options[${i}] must be a string or { text, diagram? }`);
          return;
        }
        const o = opt as Record<string, unknown>;
        if (typeof o.text !== "string" || !o.text.trim()) {
          errors.push(`${label}: options[${i}].text is required`);
        }
        if (o.diagram !== undefined) {
          validateDiagram(o.diagram, `${label}: options[${i}].diagram`, errors);
        }
      });
    }
  }
}

const AVATAR_SAY_FIELDS = [
  "text",
  "on_ask",
  "on_correct",
  "on_wrong",
  "before_demo",
  "handoff",
] as const;

export function validateAvatarShow(
  avatar: Record<string, unknown> | undefined,
  label: string,
  errors: string[],
  extraSpoken: string[] = [],
): void {
  if (!avatar || avatar.show === undefined) return;
  if (!Array.isArray(avatar.show)) {
    errors.push(`${label}: avatar.show must be an array of { say, as } objects`);
    return;
  }

  const spokenBlob = [
    ...AVATAR_SAY_FIELDS.map((key) => avatar[key]),
    ...extraSpoken,
  ]
    .filter((v): v is string => typeof v === "string")
    .join("\n")
    .toLowerCase();

  avatar.show.forEach((item, i) => {
    const entry = `${label}: avatar.show[${i}]`;
    if (!item || typeof item !== "object") {
      errors.push(`${entry} must be an object with say and as`);
      return;
    }
    const row = item as Record<string, unknown>;
    if (!row.say || typeof row.say !== "string") {
      errors.push(`${entry}: missing 'say' string`);
    }
    if (row.as === undefined || typeof row.as !== "string") {
      errors.push(`${entry}: missing 'as' string`);
    }
    if (typeof row.say === "string" && row.say.trim() && spokenBlob) {
      if (!spokenBlob.includes(row.say.trim().toLowerCase())) {
        errors.push(
          `${entry}: 'say' must appear exactly in avatar.text (or on_ask / on_correct / on_wrong / before_demo / handoff)`,
        );
      }
    }
  });
}

/** Maths-only diagram cues: each `say` must appear in avatar spoken text in order (T11). */
export function validateAvatarCues(
  avatar: Record<string, unknown> | undefined,
  label: string,
  errors: string[],
  extraSpoken: string[] = [],
): void {
  if (!avatar || avatar.cues === undefined) return;
  if (!Array.isArray(avatar.cues)) {
    errors.push(`${label}: avatar.cues must be an array of { say, do } objects`);
    return;
  }

  const spokenBlob = [
    ...AVATAR_SAY_FIELDS.map((key) => avatar[key]),
    ...extraSpoken,
  ]
    .filter((v): v is string => typeof v === "string")
    .join("\n");

  const cues: Array<{ say: string; do: Record<string, unknown> }> = [];

  avatar.cues.forEach((item, i) => {
    const entry = `${label}: avatar.cues[${i}]`;
    if (!item || typeof item !== "object") {
      errors.push(`${entry} must be an object with say and do`);
      return;
    }
    const row = item as Record<string, unknown>;
    if (!row.say || typeof row.say !== "string") {
      errors.push(`${entry}: missing 'say' string`);
    }
    if (!row.do || typeof row.do !== "object" || Array.isArray(row.do)) {
      errors.push(`${entry}: missing 'do' object`);
    }
    if (
      typeof row.say === "string" &&
      row.say.trim() &&
      row.do &&
      typeof row.do === "object" &&
      !Array.isArray(row.do)
    ) {
      cues.push({
        say: row.say,
        do: row.do as Record<string, unknown>,
      });
    }
  });

  if (cues.length > 0 && spokenBlob.trim()) {
    for (const msg of validateCuesInSpokenOrder(spokenBlob, cues)) {
      errors.push(`${label}: ${msg}`);
    }
  }
}

/**
 * Optional avatar gestures. Missing is fine; invalid names/shapes are errors.
 * Allowed names come from the package's hand poses and teaching beats/sequences.
 * Object form: `{ name, dur?, mirror?, ms?, blendMs?, eyeContactMs?, mood? }`.
 */
export function validateAvatarGestures(
  avatar: Record<string, unknown> | undefined,
  label: string,
  errors: string[],
): void {
  if (!avatar) return;

  for (const key of AVATAR_GESTURE_KEYS) {
    if (avatar[key] === undefined) continue;
    validateOneGesture(avatar[key], `${label}: avatar.${key}`, errors);
  }
}

function validateOneGesture(
  value: unknown,
  entry: string,
  errors: string[],
): void {
  const allowed = AVATAR_GESTURE_NAMES.join(", ");
  if (typeof value === "string") {
    if (!resolveAvatarGestureName(value)) {
      errors.push(`${entry}: unknown gesture '${value}' (allowed: ${allowed})`);
    }
    return;
  }
  if (!value || typeof value !== "object") {
    errors.push(
      `${entry}: must be a gesture name string or { name, dur?, mirror?, ms?, blendMs?, eyeContactMs?, mood? }`,
    );
    return;
  }
  const row = value as Record<string, unknown>;
  if (typeof row.name !== "string" || !row.name.trim()) {
    errors.push(`${entry}: object form requires a 'name' string`);
  } else if (!resolveAvatarGestureName(row.name)) {
    errors.push(
      `${entry}: unknown gesture '${row.name}' (allowed: ${allowed})`,
    );
  }
  if (
    row.dur !== undefined &&
    (typeof row.dur !== "number" || !Number.isFinite(row.dur) || row.dur <= 0)
  ) {
    errors.push(`${entry}: dur must be a positive number when provided`);
  }
  if (row.mirror !== undefined && typeof row.mirror !== "boolean") {
    errors.push(`${entry}: mirror must be a boolean when provided`);
  }
  if (
    row.ms !== undefined &&
    (typeof row.ms !== "number" || !Number.isFinite(row.ms) || row.ms < 0)
  ) {
    errors.push(`${entry}: ms must be a non-negative number when provided`);
  }
  if (
    row.blendMs !== undefined &&
    (typeof row.blendMs !== "number" || !Number.isFinite(row.blendMs) || row.blendMs < 0)
  ) {
    errors.push(`${entry}: blendMs must be a non-negative number when provided`);
  }
  if (
    row.eyeContactMs !== undefined &&
    (typeof row.eyeContactMs !== "number" ||
      !Number.isFinite(row.eyeContactMs) ||
      row.eyeContactMs <= 0)
  ) {
    errors.push(`${entry}: eyeContactMs must be a positive number when provided`);
  }
  if (row.mood !== undefined && typeof row.mood !== "string") {
    errors.push(`${entry}: mood must be a string when provided`);
  }
}

function validateBeat(
  beat: unknown,
  label: string,
  errors: string[],
): void {
  if (!beat || typeof beat !== "object") {
    errors.push(`${label} is invalid`);
    return;
  }
  const b = beat as Record<string, unknown>;
  if (!b.id || typeof b.id !== "string") {
    errors.push(`${label}: missing 'id'`);
  }
  if (!b.type || typeof b.type !== "string" || !BEAT_TYPES.has(b.type)) {
    errors.push(
      `${label}: invalid type (must be one of: ${[...BEAT_TYPES].join(", ")})`,
    );
    return;
  }
  if (!b.advance || typeof b.advance !== "string" || !ADVANCE_MODES.has(b.advance)) {
    errors.push(`${label}: advance must be auto, manual, or on_answer`);
  }

  if (b.avatar !== undefined) {
    if (!b.avatar || typeof b.avatar !== "object") {
      errors.push(`${label}: avatar must be an object`);
    } else {
      const extraSpoken: string[] = [];
      if (typeof b.body === "string") extraSpoken.push(b.body);
      if (Array.isArray(b.points)) {
        extraSpoken.push(
          ...(b.points.filter((p) => typeof p === "string") as string[]),
        );
      }
      const q = b.question as Record<string, unknown> | undefined;
      if (typeof q?.question === "string") extraSpoken.push(q.question);
      validateAvatarShow(
        b.avatar as Record<string, unknown>,
        label,
        errors,
        extraSpoken,
      );
      validateAvatarCues(
        b.avatar as Record<string, unknown>,
        label,
        errors,
        extraSpoken,
      );
      validateAvatarGestures(
        b.avatar as Record<string, unknown>,
        label,
        errors,
      );
    }
  }

  switch (b.type) {
    case "speak": {
      const avatar = b.avatar as Record<string, unknown> | undefined;
      if (!avatar?.text || typeof avatar.text !== "string") {
        errors.push(`${label}: speak beat requires avatar.text`);
      }
      break;
    }
    case "display":
      if (!b.body || typeof b.body !== "string") {
        errors.push(`${label}: display beat requires 'body'`);
      }
      if (b.speak_body !== undefined && typeof b.speak_body !== "boolean") {
        errors.push(`${label}: speak_body must be a boolean`);
      }
      validateDiagram(b.diagram, label, errors);
      validateSay(b.say, label, errors);
      break;
    case "media": {
      const media = b.media as Record<string, unknown> | undefined;
      if (!media || (!media.image && !media.video)) {
        errors.push(`${label}: media beat requires media.image or media.video`);
      }
      break;
    }
    case "code_demo":
      validateCodeExample(b.code_example, label, errors);
      break;
    case "formula_demo":
      validateFormulaExample(b.formula_example, label, errors);
      validateSay(b.say, label, errors);
      break;
    case "question":
      if (b.advance !== "on_answer") {
        errors.push(`${label}: question beats should use advance "on_answer"`);
      }
      validateDiagram(b.diagram, label, errors);
      validateSay(b.say, label, errors);
      if (!b.question || typeof b.question !== "object") {
        errors.push(`${label}: question beat requires a 'question' object`);
      } else {
        validateQuestion(
          b.question as Record<string, unknown>,
          `${label} question`,
          errors,
        );
      }
      if (b.retry !== undefined) {
        if (!b.retry || typeof b.retry !== "object") {
          errors.push(`${label}: retry must be an object`);
        } else {
          const retry = b.retry as Record<string, unknown>;
          if (
            retry.max !== undefined &&
            (typeof retry.max !== "number" ||
              !Number.isFinite(retry.max) ||
              retry.max < 0)
          ) {
            errors.push(`${label}: retry.max must be a non-negative number`);
          }
          if (retry.hint !== undefined && typeof retry.hint !== "string") {
            errors.push(`${label}: retry.hint must be a string`);
          }
          if (
            retry.on_exhausted !== undefined &&
            retry.on_exhausted !== "continue"
          ) {
            errors.push(`${label}: retry.on_exhausted must be "continue"`);
          }
        }
      }
      break;
    case "pause":
      if (b.advance !== "manual") {
        errors.push(`${label}: pause beats should use advance "manual"`);
      }
      if (
        b.keep_previous !== undefined &&
        typeof b.keep_previous !== "boolean"
      ) {
        errors.push(`${label}: keep_previous must be a boolean`);
      }
      break;
    case "recap":
      if (!Array.isArray(b.points) || b.points.length === 0) {
        errors.push(`${label}: recap beat requires a non-empty 'points' array`);
      }
      break;
    case "bridge":
      if (b.next !== null && typeof b.next !== "string") {
        errors.push(`${label}: bridge.next must be a lesson id string or null`);
      }
      break;
  }
}

export function validateCurriculumV2(data: unknown): {
  valid: boolean;
  errors: string[];
  /** Non-blocking guidance for teachers (e.g. add solutionCode for regex graders). */
  warnings?: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!data || typeof data !== "object") {
    return { valid: false, errors: ["File must contain a valid JSON object"] };
  }

  const root = data as Record<string, unknown>;
  let curriculumData: Record<string, unknown>;

  if ("curriculum" in root && typeof root.curriculum === "object" && root.curriculum) {
    curriculumData = root.curriculum as Record<string, unknown>;
    if (root.schema_version !== undefined && root.schema_version !== 2) {
      errors.push("schema_version must be 2 for flow-based curricula");
    }
  } else if ("title" in root && "modules" in root) {
    curriculumData = root;
  } else {
    return {
      valid: false,
      errors: [
        "Invalid structure: must have 'title' and 'modules', or be wrapped in 'curriculum'",
      ],
    };
  }

  if (!curriculumData.title || typeof curriculumData.title !== "string") {
    errors.push("Missing or invalid 'title'");
  }
  if (!curriculumData.description || typeof curriculumData.description !== "string") {
    errors.push("Missing or invalid 'description'");
  }
  if (
    typeof curriculumData.age !== "number" ||
    !Number.isFinite(curriculumData.age) ||
    curriculumData.age < 1
  ) {
    errors.push("Missing or invalid 'age'");
  }
  if (!curriculumData.class || typeof curriculumData.class !== "string") {
    errors.push("Missing or invalid 'class'");
  }
  if (
    !curriculumData.category ||
    typeof curriculumData.category !== "string" ||
    !curriculumData.category.trim()
  ) {
    errors.push("Missing or invalid 'category' (non-empty string)");
  }
  if (
    curriculumData.level !== undefined &&
    (typeof curriculumData.level !== "string" ||
      !VALID_LEVELS.includes(curriculumData.level))
  ) {
    errors.push("Invalid 'level' (Beginner, Intermediate, or Advanced)");
  }

  const defaults = curriculumData.defaults as Record<string, unknown> | undefined;
  if (defaults?.question_retry !== undefined) {
    const qr = defaults.question_retry;
    if (!qr || typeof qr !== "object") {
      errors.push("defaults.question_retry must be an object");
    } else {
      const retry = qr as Record<string, unknown>;
      if (
        retry.max !== undefined &&
        (typeof retry.max !== "number" ||
          !Number.isFinite(retry.max) ||
          retry.max < 0)
      ) {
        errors.push("defaults.question_retry.max must be a non-negative number");
      }
      if (retry.hint !== undefined && typeof retry.hint !== "string") {
        errors.push("defaults.question_retry.hint must be a string");
      }
      if (
        retry.on_exhausted !== undefined &&
        retry.on_exhausted !== "continue"
      ) {
        errors.push('defaults.question_retry.on_exhausted must be "continue"');
      }
    }
  }

  if (!Array.isArray(curriculumData.modules) || curriculumData.modules.length === 0) {
    errors.push("Curriculum must have at least one module");
    return { valid: errors.length === 0, errors };
  }

  (curriculumData.modules as unknown[]).forEach((mod, mi) => {
    if (!mod || typeof mod !== "object") {
      errors.push(`Module ${mi + 1} is invalid`);
      return;
    }
    const m = mod as Record<string, unknown>;
    if (!m.id) errors.push(`Module ${mi + 1}: missing 'id'`);
    if (!m.title) errors.push(`Module ${mi + 1}: missing 'title'`);
    if (!Array.isArray(m.lessons) || m.lessons.length === 0) {
      errors.push(`Module ${mi + 1}: needs at least one lesson`);
      return;
    }

    (m.lessons as unknown[]).forEach((les, li) => {
      if (!les || typeof les !== "object") {
        errors.push(`Module ${mi + 1}, Lesson ${li + 1} is invalid`);
        return;
      }
      const lesson = les as Record<string, unknown>;
      const label = `Module ${mi + 1}, Lesson ${li + 1}`;
      if (!lesson.id) errors.push(`${label}: missing 'id'`);
      if (!lesson.title) errors.push(`${label}: missing 'title'`);
      if (!Array.isArray(lesson.flow) || lesson.flow.length === 0) {
        errors.push(`${label}: needs a non-empty 'flow' array of beats`);
        return;
      }
      (lesson.flow as unknown[]).forEach((beat, bi) => {
        validateBeat(beat, `${label}, Beat ${bi + 1}`, errors);
      });
    });
  });

  // Maths only: cues that start mid-phrase can't land on a measured pause.
  const category = String(curriculumData.category ?? "").trim().toLowerCase();
  if (category === "mathematics" || category === "math") {
    warnings.push(...mathCueSyncWarnings(curriculumData));
  }

  // View Answer / grading contract — errors block publish; warnings guide authors.
  const contract = partitionCodeContractIssues(lintCurriculumCodeTests(data));
  errors.push(...contract.errors);
  warnings.push(...contract.warnings);

  return {
    valid: errors.length === 0,
    errors,
    ...(warnings.length ? { warnings } : {}),
  };
}

/** Non-blocking sync guidance for every maths beat with authored cues. */
function mathCueSyncWarnings(curriculumData: Record<string, unknown>): string[] {
  const out: string[] = [];
  const modules = Array.isArray(curriculumData.modules) ? curriculumData.modules : [];
  modules.forEach((mod, mi) => {
    const lessons = Array.isArray((mod as Record<string, unknown>)?.lessons)
      ? ((mod as Record<string, unknown>).lessons as unknown[])
      : [];
    lessons.forEach((lesson, li) => {
      const flow = Array.isArray((lesson as Record<string, unknown>)?.flow)
        ? ((lesson as Record<string, unknown>).flow as unknown[])
        : [];
      flow.forEach((beat, bi) => {
        const avatar = (beat as Record<string, unknown>)?.avatar as
          | Record<string, unknown>
          | undefined;
        if (typeof avatar?.text !== "string" || !Array.isArray(avatar.cues)) return;
        const cues = (avatar.cues as unknown[]).filter(
          (c): c is { say: string; do: Record<string, unknown> } =>
            !!c &&
            typeof (c as { say?: unknown }).say === "string" &&
            typeof (c as { do?: unknown }).do === "object",
        );
        for (const msg of cueSyncWarnings(avatar.text, cues)) {
          out.push(`Module ${mi + 1}, Lesson ${li + 1}, Beat ${bi + 1}: ${msg}`);
        }
      });
    });
  });
  return out;
}

/** One turtle check names one thing the drawing must do. */
function turtleCheckProblem(check: unknown): string | undefined {
  if (!check || typeof check !== "object" || Array.isArray(check)) return "must be an object";
  const item = check as Record<string, unknown>;
  // { "keys": ["Right"], "then": { "textWritten": "Score: 1" } }
  if ("keys" in item || "then" in item) {
    const extra = Object.keys(item).filter((key) => key !== "keys" && key !== "then");
    if (extra.length) return `with keys, put ${extra.join(", ")} inside "then"`;
    if (!Array.isArray(item.keys) || !item.keys.length || !item.keys.every((k) => typeof k === "string" && k.trim())) {
      return "keys must be a list of key names, e.g. [\"Right\", \"space\"]";
    }
    const inner = turtleCheckProblem(item.then);
    return inner ? `then ${inner}` : undefined;
  }
  const known = ["linesDrawn", "endsAt", "heading", "colorUsed", "filled", "textWritten"];
  const keys = Object.keys(item).filter((key) => key !== "tolerance");
  if (keys.length !== 1 || !known.includes(keys[0])) {
    return `must have one of ${known.join(", ")} (and optional tolerance)`;
  }
  const value = item[keys[0]];
  if (item.tolerance !== undefined && (typeof item.tolerance !== "number" || item.tolerance < 0)) {
    return "tolerance must be a number of 0 or more";
  }
  if (keys[0] === "linesDrawn" && !(Number.isInteger(value) && (value as number) >= 0)) {
    return "linesDrawn must be a whole number";
  }
  if (keys[0] === "endsAt" && !(Array.isArray(value) && value.length === 2 && value.every((n) => typeof n === "number"))) {
    return "endsAt must be [x, y]";
  }
  if (keys[0] === "heading" && typeof value !== "number") return "heading must be a number";
  if ((keys[0] === "colorUsed" || keys[0] === "textWritten") && typeof value !== "string") {
    return `${keys[0]} must be a string`;
  }
  if (keys[0] === "filled" && typeof value !== "boolean") return "filled must be true or false";
  return undefined;
}
