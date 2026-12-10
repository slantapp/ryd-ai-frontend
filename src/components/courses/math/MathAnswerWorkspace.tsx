import { useEffect, useRef, useState } from "react";
import { CheckCircle2, PenLine, XCircle } from "lucide-react";
import MathText from "./MathText";
import MathAnswerKeyboard, {
  raiseDigitIfNeeded,
  type MathKeyboardKey,
} from "./MathAnswerKeyboard";
import { cn } from "@/lib/utils";

interface MathAnswerWorkspaceProps {
  question: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  canSubmit: boolean;
  disabled?: boolean;
  isSubmitted?: boolean;
  isCorrect?: boolean | null;
  expectedAnswer?: string;
  /** Show the expected answer on a miss (default true for v1 one-shot checks). */
  showExpected?: boolean;
  triesLeft?: number;
  /** Shown while the child has another try (maths retry hint). */
  retryHint?: string;
  speakingWait?: boolean;
  compact?: boolean;
  /** Optional maths symbol buttons above the input. */
  keyboard?: MathKeyboardKey[];
}

export default function MathAnswerWorkspace({
  question,
  value,
  onChange,
  onSubmit,
  canSubmit,
  disabled = false,
  isSubmitted = false,
  isCorrect = null,
  expectedAnswer,
  showExpected = true,
  triesLeft,
  retryHint,
  speakingWait = false,
  compact = false,
  keyboard,
}: MathAnswerWorkspaceProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [raisedMode, setRaisedMode] = useState(false);
  /** Snapshot of what the child typed when they last checked — never overwritten. */
  const submittedRef = useRef<string>("");
  useEffect(() => {
    if (isSubmitted && isCorrect !== null && value.trim()) {
      submittedRef.current = value;
    }
    if (!isSubmitted) {
      submittedRef.current = "";
    }
  }, [isSubmitted, isCorrect, value]);

  useEffect(() => {
    if (isSubmitted || disabled) setRaisedMode(false);
  }, [isSubmitted, disabled]);

  const yourAnswer = isSubmitted
    ? submittedRef.current || value
    : value;
  const showSideBySide =
    isSubmitted &&
    isCorrect === false &&
    showExpected &&
    !!expectedAnswer;
  const showYourOnly =
    isSubmitted &&
    isCorrect === false &&
    !showExpected &&
    typeof triesLeft === "number" &&
    triesLeft > 0;

  const insertAtCursor = (text: string) => {
    const el = inputRef.current;
    if (!el || disabled || isSubmitted) return;
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = value.slice(0, start) + text + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + text.length;
      el.setSelectionRange(pos, pos);
    });
  };

  return (
    <div className={cn("min-w-0", compact ? "space-y-3" : "space-y-4 sm:space-y-5")}>
      <div className="min-w-0">
        <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-primary/80">
          Your turn
        </p>
        <h3 className="text-lg font-bold leading-snug text-gray-900 sm:text-xl">
          <MathText mode="marked">{question}</MathText>
        </h3>
      </div>

      <div className="rounded-2xl border-2 border-primary/15 bg-white p-4 shadow-sm sm:p-5">
        <label
          htmlFor="math-answer"
          className="mb-2 flex items-center gap-2 text-sm font-semibold text-primary"
        >
          <PenLine className="size-4 shrink-0" aria-hidden />
          Write your answer
        </label>
        {keyboard && keyboard.length > 0 ? (
          <MathAnswerKeyboard
            keys={keyboard}
            disabled={disabled || isSubmitted}
            onInsert={insertAtCursor}
            raisedMode={raisedMode}
            onRaisedModeChange={setRaisedMode}
          />
        ) : null}
        <input
          ref={inputRef}
          id="math-answer"
          type="text"
          inputMode="text"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          onChange={(e) => {
            if (!raisedMode) {
              onChange(e.target.value);
              return;
            }
            // Raised mode: map newly typed digits to superscripts.
            const next = e.target.value;
            if (next.length <= value.length) {
              onChange(next);
              if (/\s$/.test(next)) setRaisedMode(false);
              return;
            }
            const added = next.slice(value.length);
            const mapped = [...added].map((ch) => raiseDigitIfNeeded(ch, true)).join("");
            const merged = value + mapped + next.slice(value.length + added.length);
            // Prefer mapping only the inserted char(s) at the end when typing forward.
            onChange(
              next.length === value.length + 1
                ? value + raiseDigitIfNeeded(added, true)
                : merged,
            );
            if (/[^0-9]/.test(added)) setRaisedMode(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && canSubmit) onSubmit();
            if (e.key === " " || e.key === "Escape") setRaisedMode(false);
          }}
          disabled={disabled || isSubmitted}
          placeholder="e.g. 34, 3:5, 30 km, or $165"
          className={cn(
            "w-full min-w-0 rounded-xl border-2 px-3 py-3 text-base font-medium text-gray-900 outline-none transition-colors sm:px-4 sm:py-3.5 sm:text-lg",
            "border-primary/20 focus:border-primary focus:ring-4 focus:ring-primary/10",
            (disabled || isSubmitted) && "cursor-not-allowed bg-gray-50 opacity-80",
            showSideBySide && "border-rose-300 bg-rose-50/40",
            isSubmitted && isCorrect === true && "border-emerald-300 bg-emerald-50/40",
          )}
        />
        <p className="mt-2 text-xs text-gray-500">
          Enter a number, ratio (e.g. 3:5), expression, or answer with units if needed.
        </p>
        {typeof triesLeft === "number" && triesLeft > 0 && !isSubmitted ? (
          <p className="mt-1 text-xs font-medium text-gray-500">
            {triesLeft} {triesLeft === 1 ? "try" : "tries"} left if this is wrong.
          </p>
        ) : null}
      </div>

      {retryHint && !isSubmitted ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span className="font-semibold">Hint:</span> {retryHint}
        </div>
      ) : null}

      {!isSubmitted && (
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onSubmit}
            disabled={!canSubmit}
            className={cn(
              "w-full rounded-xl py-3 text-base font-bold transition-all sm:text-lg",
              canSubmit
                ? "bg-primary text-white shadow-lg shadow-primary/30 hover:bg-primary/90"
                : "cursor-not-allowed bg-gray-200 text-gray-500",
            )}
          >
            Check my answer
          </button>
          {speakingWait ? (
            <p className="text-center text-xs font-medium text-primary">
              Wait for your instructor, then check.
            </p>
          ) : null}
        </div>
      )}

      {isSubmitted && isCorrect !== null && (
        <div
          className={cn(
            "flex min-w-0 items-start gap-3 rounded-xl border-2 p-3 sm:p-4",
            isCorrect
              ? "border-emerald-200 bg-emerald-50"
              : "border-rose-200 bg-rose-50",
          )}
        >
          {isCorrect ? (
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600 sm:size-6" />
          ) : (
            <XCircle className="mt-0.5 size-5 shrink-0 text-rose-600 sm:size-6" />
          )}
          <div className="min-w-0 space-y-1">
            <p
              className={cn(
                "text-sm font-bold sm:text-base",
                isCorrect ? "text-emerald-800" : "text-rose-800",
              )}
            >
              {isCorrect
                ? "Correct! Great work."
                : typeof triesLeft === "number" && triesLeft > 0
                  ? "Not quite — try again."
                  : "Not quite — let's look at the idea together."}
            </p>
            {(showSideBySide || showYourOnly) && (
              <div className="mt-1 space-y-0.5 text-xs sm:text-sm">
                <p className="break-words text-rose-800">
                  <span className="font-semibold">Your answer:</span>{" "}
                  <span className="font-mono">{yourAnswer || "—"}</span>
                </p>
                {showSideBySide && (
                  <p className="break-words text-emerald-800">
                    <span className="font-semibold">Right answer:</span>{" "}
                    <span className="font-mono">{expectedAnswer}</span>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
