import type { Question } from "../../../data/curriculumData";
import { CheckCircle2, XCircle } from "lucide-react";
import MathText from "@/components/courses/math/MathText";
import MathDiagram from "@/components/courses/math/MathDiagram";
import { cn } from "@/lib/utils";
import {
  mcOptionDiagram,
  mcOptionText,
  normalizeMcOptions,
} from "@/utils/mcOptions";

interface MultipleChoiceQuestionProps {
  question: Question;
  selectedAnswer: string | null;
  onSelect: (option: string) => void;
  disabled?: boolean;
  /** After submit, reveal which option was right/wrong. */
  isSubmitted?: boolean;
  /** Options already tried and wrong: greyed out and not tappable (retry). */
  triedWrong?: ReadonlySet<string>;
  /**
   * Tighter layout so options fit on screen without scrolling: short text
   * answers sit in a 2-column grid, with a little less padding.
   */
  compact?: boolean;
}

export default function MultipleChoiceQuestion({
  question,
  selectedAnswer,
  onSelect,
  disabled = false,
  isSubmitted = false,
  triedWrong,
  compact = false,
}: MultipleChoiceQuestionProps) {
  if (question.type !== "multiple_choice" || !question.options) {
    return null;
  }

  const options = normalizeMcOptions(question.options);
  const correctAnswer =
    typeof question.answer === "string" ? question.answer : undefined;
  // Short text answers ("4", "10", "3 + 2") fit two per row.
  const twoColumns =
    compact &&
    options.length >= 2 &&
    options.every(
      (o) => !mcOptionDiagram(o) && mcOptionText(o).trim().length <= 18,
    );

  return (
    <div
      className={cn(
        "w-full min-w-0",
        compact ? "mt-3" : "mt-4 space-y-2.5 sm:space-y-3",
        compact &&
          (twoColumns
            ? "grid grid-cols-2 gap-2 sm:gap-2.5"
            : "space-y-2 sm:space-y-2.5"),
      )}
      role="radiogroup"
      aria-label="Answer choices"
    >
      {options.map((option, index) => {
        const text = mcOptionText(option);
        const diagram = mcOptionDiagram(option);
        const isSelected = selectedAnswer === text;
        const showCorrect =
          isSubmitted && correctAnswer !== undefined && text === correctAnswer;
        const showIncorrect = isSubmitted && isSelected && !showCorrect;
        const usedUp = !isSubmitted && !!triedWrong?.has(text);

        return (
          <button
            key={index}
            type="button"
            role="radio"
            aria-checked={isSelected}
            onClick={() => onSelect(text)}
            disabled={disabled || usedUp}
            aria-disabled={disabled || usedUp}
            className={cn(
              "group relative w-full min-w-0 rounded-xl border-2 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
              compact ? "min-h-12 px-3 py-2.5 sm:px-4 sm:py-3" : "p-3 sm:p-4",
              disabled || usedUp
                ? "cursor-not-allowed"
                : compact
                  ? "hover:scale-[1.01]"
                  : "hover:scale-[1.01] sm:hover:scale-[1.02]",
              usedUp && "opacity-40 line-through decoration-2",
              showCorrect
                ? "border-green-500 bg-green-50 text-green-900 shadow-sm"
                : showIncorrect
                  ? "border-red-500 bg-red-50 text-red-900 shadow-sm"
                  : isSelected
                    ? "border-primary bg-linear-to-r from-primary via-primary/90 to-primary/80 text-white shadow-lg shadow-primary/40"
                    : cn(
                        "border-primary/20 bg-white/80 text-gray-700 shadow-sm backdrop-blur-sm",
                        !disabled &&
                          "hover:border-primary/50 hover:bg-primary/5 hover:shadow-md",
                        disabled && "opacity-60",
                      ),
            )}
          >
            <div className="flex items-start justify-between gap-2 sm:items-center sm:gap-3">
              <div className="min-w-0 flex-1 space-y-2">
                {diagram ? (
                  <div
                    className={cn(
                      "overflow-hidden rounded-lg border bg-white p-1",
                      isSelected && !showCorrect && !showIncorrect
                        ? "border-white/40"
                        : "border-slate-200",
                    )}
                  >
                    <MathDiagram diagram={diagram} className="pointer-events-none" />
                  </div>
                ) : null}
                <span
                  className={cn(
                    "block text-sm font-medium leading-snug wrap-break-word sm:text-base",
                    showCorrect
                      ? "text-green-900"
                      : showIncorrect
                        ? "text-red-900"
                        : isSelected
                          ? "text-white"
                          : "text-gray-800",
                  )}
                >
                  <MathText>{text}</MathText>
                </span>
              </div>
              {showCorrect ? (
                <CheckCircle2
                  className="ml-1 shrink-0 text-green-600"
                  size={20}
                  strokeWidth={2.5}
                  aria-label="Correct answer"
                />
              ) : showIncorrect ? (
                <XCircle
                  className="ml-1 shrink-0 text-red-600"
                  size={20}
                  strokeWidth={2.5}
                  aria-label="Your answer (incorrect)"
                />
              ) : isSelected ? (
                <CheckCircle2
                  className="ml-1 shrink-0 text-white"
                  size={20}
                  strokeWidth={2.5}
                />
              ) : (
                <div className="ml-1 size-5 shrink-0 rounded-full border-2 border-primary/30 transition-colors group-hover:border-primary/60" />
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
