import type { CodeExample, FormulaExample } from "@/data/curriculumData";

export type { CodeExample, FormulaExample };

export interface Question {
  id?: string;
  type:
    | "multiple_choice"
    | "true_false"
    | "code_test"
    | "formula_test"
    | "number_line_place";
  question: string;
  options?: Array<
    | string
    | {
        text: string;
        diagram?: import("@/utils/mathDiagram").MathDiagram;
      }
  >;
  answer?: string | boolean | number;
  explanation?: string;
  code_example?: CodeExample;
  formula_example?: FormulaExample;
  diagram?: import("@/utils/mathDiagram").MathDiagram;
  say?: import("@/data/curriculumData").CurriculumSay;
  keyboard?: string[];
  min?: number;
  max?: number;
  step?: number;
  /** Input for this question when it must differ from `code_example.stdin`. */
  stdin?: string;
  testCriteria?: {
    expectedVariable?: string;
    expectedValue?: unknown;
    expectedValues?: unknown[];
    expectedFunction?: string;
    expectedHTML?: string;
    expectedCSS?: string;
    expectedJS?: string;
    expectedCode?: string;
    expectedFormula?: string;
    accept?: string[];
    expectedOutput?: string;
    expectedRows?: string[][];
    tests?: Array<{ call: string; expect: string }>;
    domChecks?: Array<Record<string, unknown>>;
    htmlChecks?: Array<Record<string, unknown>>;
    cssChecks?: Array<Record<string, unknown>>;
    testCases?: Array<{
      input: unknown[];
      expected: unknown;
    }>;
  };
}

export interface Lesson {
  id: string;
  title: string;
  body: string;
  avatar_script: string;
  avatar_show?: Array<{ say: string; as: string }>;
  media: {
    image?: string;
    video?: string;
  };
  /** Mathematics curricula only — optional worked example after the avatar script. */
  formula_example?: FormulaExample;
  questions: Question[];
  next_lesson_id: string | null;
}

/** Coding curricula only — extends Lesson with an optional post-script code demo. */
export interface CodingLesson extends Lesson {
  code_example?: CodeExample;
}

export interface Module {
  id: string;
  title: string;
  prerequisite: string | null;
  lessons: Array<Lesson | CodingLesson>;
}

/** Category for grouping courses in the library folder view (any non-empty string). */
export type CurriculumCategory = string;

export type CurriculumLevel = "Beginner" | "Intermediate" | "Advanced";

export interface CurriculumData {
  title: string;
  description: string;
  language: string;
  category: CurriculumCategory;
  age: number;
  class: string;
  grade?: number;
  duration?: string;
  level?: CurriculumLevel;
  rating?: number;
  modules: Module[];
}

export interface Curriculum {
  slug: string;
  curriculum: CurriculumData;
}

export function isMathematicsPreview(
  curriculum: { category?: string } | null | undefined,
): boolean {
  const category = String(curriculum?.category ?? "").trim().toLowerCase();
  return category === "mathematics" || category === "math";
}

/** Category name the admin uses for kids' activity courses (e.g. Robot Coder). */
export const KIDS_ACTIVITY_CATEGORY = "Kids Friendly Activities";

/**
 * Kids Friendly Activities: the web workspace shows only the editor and a
 * preview that fits without scrolling (no console).
 */
export function isKidsActivityCourse(
  curriculum: { category?: string } | null | undefined,
): boolean {
  const category = String(curriculum?.category ?? "").trim().toLowerCase();
  return category === KIDS_ACTIVITY_CATEGORY.toLowerCase();
}

export type PublishStatus = "idle" | "uploading" | "published";
