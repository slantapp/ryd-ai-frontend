import type { Question } from "@/data/curriculumData";
import type { MathDiagram } from "@/utils/mathDiagram";

export type McOptionObject = {
  text: string;
  diagram?: MathDiagram;
};

export type McOption = string | McOptionObject;

/** Display / compare text for a multiple-choice option. */
export function mcOptionText(option: McOption): string {
  return typeof option === "string" ? option : option.text;
}

export function mcOptionDiagram(option: McOption): MathDiagram | undefined {
  if (typeof option === "string") return undefined;
  return option.diagram;
}

export function normalizeMcOptions(
  options: Question["options"] | undefined,
): McOption[] {
  if (!Array.isArray(options)) return [];
  return options as McOption[];
}
