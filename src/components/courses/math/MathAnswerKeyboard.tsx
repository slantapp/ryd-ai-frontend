import { useState } from "react";
import { cn } from "@/lib/utils";

export type MathKeyboardKey =
  | "square"
  | "power"
  | "root"
  | "pi"
  | "minus"
  | "times"
  | "divide"
  | "fraction"
  | "le"
  | "ge"
  | "ne"
  | "degree"
  | "percent";

const SUPER: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
};

const KEY_META: Record<
  MathKeyboardKey,
  { label: string; insert?: string; mode?: "raise" }
> = {
  square: { label: "x²", insert: "²" },
  power: { label: "xⁿ", mode: "raise" },
  root: { label: "√", insert: "√" },
  pi: { label: "π", insert: "π" },
  minus: { label: "−", insert: "−" },
  times: { label: "×", insert: "×" },
  divide: { label: "÷", insert: "÷" },
  fraction: { label: "a/b", insert: "/" },
  le: { label: "≤", insert: "≤" },
  ge: { label: "≥", insert: "≥" },
  ne: { label: "≠", insert: "≠" },
  degree: { label: "°", insert: "°" },
  percent: { label: "%", insert: "%" },
};

interface MathAnswerKeyboardProps {
  keys: MathKeyboardKey[];
  disabled?: boolean;
  onInsert: (text: string) => void;
  /** When raised mode is on, parent should map digit keystrokes to superscripts. */
  raisedMode?: boolean;
  onRaisedModeChange?: (on: boolean) => void;
}

/** Compact symbol row for formula_test questions that declare `keyboard`. */
export default function MathAnswerKeyboard({
  keys,
  disabled = false,
  onInsert,
  raisedMode = false,
  onRaisedModeChange,
}: MathAnswerKeyboardProps) {
  const [localRaised, setLocalRaised] = useState(false);
  const raised = onRaisedModeChange ? raisedMode : localRaised;
  const setRaised = (on: boolean) => {
    onRaisedModeChange?.(on);
    if (!onRaisedModeChange) setLocalRaised(on);
  };

  const known = keys.filter((k): k is MathKeyboardKey => k in KEY_META);
  if (known.length === 0) return null;

  return (
    <div
      className="mb-2 flex flex-wrap gap-1.5"
      role="toolbar"
      aria-label="Maths symbols"
    >
      {known.map((key) => {
        const meta = KEY_META[key];
        const pressed = meta.mode === "raise" && raised;
        return (
          <button
            key={key}
            type="button"
            disabled={disabled}
            onClick={() => {
              if (meta.mode === "raise") {
                setRaised(!raised);
                return;
              }
              if (meta.insert) onInsert(meta.insert);
            }}
            className={cn(
              "min-h-11 min-w-11 rounded-xl border-2 px-2.5 text-base font-bold transition",
              "active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
              pressed
                ? "border-primary bg-primary text-white"
                : "border-primary/20 bg-primary/5 text-primary hover:border-primary/40 hover:bg-primary/10",
            )}
            aria-label={
              meta.mode === "raise"
                ? raised
                  ? "Raised digits on"
                  : "Raised digits off"
                : `Insert ${meta.label}`
            }
            aria-pressed={meta.mode === "raise" ? raised : undefined}
          >
            {meta.label}
          </button>
        );
      })}
    </div>
  );
}

/** Map a typed digit to a raised digit while raised mode is active. */
export function raiseDigitIfNeeded(char: string, raised: boolean): string {
  if (!raised) return char;
  return SUPER[char] ?? char;
}

export { SUPER as MATH_SUPERSCRIPT_DIGITS };
