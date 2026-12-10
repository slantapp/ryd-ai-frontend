import { useMemo } from "react";
import katex from "katex";
import { cn } from "@/lib/utils";
import {
  curriculumMathToLatex,
  looksLikeMath,
  splitMixedMathText,
} from "@/utils/mathLatex";

export type MathTextMode = "auto" | "plain" | "latex" | "marked";

interface MathTextProps {
  children: string;
  /** Block-style formula (centered, larger). */
  displayMode?: boolean;
  className?: string;
  /** Force KaTeX even for plain prose (legacy). Prefer mode="latex". */
  forceMath?: boolean;
  /**
   * - auto: legacy mixed detection (coding/math prose helpers)
   * - plain: exact text, preserve spaces/newlines, no KaTeX
   * - latex: KaTeX each line unchanged (notation: latex)
   * - marked: prose as plain; only $...$ runs through KaTeX
   */
  mode?: MathTextMode;
  /** Alias for mode="plain" */
  plain?: boolean;
}

function renderKatexHtml(
  text: string,
  displayMode: boolean,
  convert: boolean,
): string | null {
  try {
    const latex = convert ? curriculumMathToLatex(text) : text.trim();
    return katex.renderToString(latex, {
      displayMode,
      throwOnError: false,
      strict: "ignore",
      trust: false,
    });
  } catch {
    return null;
  }
}

/** Protect `$1.50` / `$2` style money so paired `$…$` math does not swallow it (M2). */
function protectMoneyDollars(text: string): {
  text: string;
  restore: (s: string) => string;
} {
  const held: string[] = [];
  // A real maths island has no space just inside either `$` and no digit
  // right after the closing `$` (pandoc / remark-math rule): `$0.\overline{3}$`
  // is maths, "$1.50 and $2" is money. Keep islands, then protect money.
  const islands: string[] = [];
  const withIslands = text.replace(/\$(?=\S)[^$\n]*?\S\$(?!\d)|\$[^\s$\d]\$/g, (m) => {
    islands.push(m);
    return `\uE002${islands.length - 1}\uE003`;
  });
  const protectedText = withIslands
    .replace(/\$(\d+(?:\.\d+)?)/g, (m) => {
      const i = held.length;
      held.push(m);
      return `\uE000${i}\uE001`;
    })
    .replace(/\uE002(\d+)\uE003/g, (_m, i: string) => islands[Number(i)] ?? "");
  return {
    text: protectedText,
    restore: (s: string) =>
      s.replace(/\uE000(\d+)\uE001/g, (_m, i: string) => held[Number(i)] ?? ""),
  };
}

function renderMarkedProse(text: string, className?: string) {
  const parts: Array<{ type: "text" | "math"; value: string }> = [];
  const { text: safe, restore } = protectMoneyDollars(text);
  const re = /\$([^$\n]+)\$/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(safe)) !== null) {
    if (match.index > last) {
      parts.push({ type: "text", value: restore(safe.slice(last, match.index)) });
    }
    parts.push({ type: "math", value: restore(match[1]!) });
    last = match.index + match[0].length;
  }
  if (last < safe.length) {
    parts.push({ type: "text", value: restore(safe.slice(last)) });
  }

  return (
    <span className={cn("min-w-0 whitespace-pre-wrap wrap-anywhere", className)}>
      {parts.map((part, i) => {
        if (part.type === "text") {
          return <span key={i}>{part.value}</span>;
        }
        // Strip optional wrapping $ that curriculum sometimes leaves inside.
        const latex = part.value.replace(/^\$|\$$/g, "").trim();
        const html = renderKatexHtml(latex, false, false);
        if (!html) return <span key={i}>{part.value}</span>;
        return (
          <span
            key={i}
            className="math-text inline-block align-baseline overflow-visible [&_.katex]:text-inherit [&_.katex-html]:overflow-visible"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </span>
  );
}

export default function MathText({
  children,
  displayMode = false,
  className,
  forceMath = false,
  mode,
  plain = false,
}: MathTextProps) {
  // Explicit mode wins. Legacy forceMath/displayMode without mode keeps auto-convert.
  const resolvedMode: MathTextMode =
    mode ?? (plain ? "plain" : "auto");

  const text = children ?? "";

  const segments = useMemo(() => {
    const trimmed = text.trim();
    if (!trimmed && resolvedMode !== "plain") return [];

    if (resolvedMode === "plain") {
      return [{ type: "plain" as const, value: text }];
    }

    if (resolvedMode === "latex") {
      const lines = text.replace(/\r\n/g, "\n").split("\n");
      return lines.map((line) => ({ type: "latex" as const, value: line }));
    }

    if (resolvedMode === "marked") {
      return [{ type: "marked" as const, value: text }];
    }

    // auto (legacy) — still used by coding math helpers
    if (forceMath || displayMode) {
      return [{ type: "math" as const, value: trimmed }];
    }
    if (!looksLikeMath(trimmed)) {
      return [{ type: "text" as const, value: trimmed }];
    }
    return splitMixedMathText(trimmed);
  }, [text, resolvedMode, displayMode, forceMath]);

  if (segments.length === 0) return null;

  if (resolvedMode === "plain") {
    // Display boards: centre the block as a whole, right-align lines inside so
    // column addition (B3) lines up with tabular digits.
    if (displayMode) {
      return (
        <span
          className={cn(
            "block min-w-0 text-center text-base sm:text-lg",
            className,
          )}
        >
          <span
            className="inline-block max-w-full whitespace-pre-wrap text-right font-[KaTeX_Main,STIX_Two_Math,Cambria_Math,Times_New_Roman,serif] [font-variant-numeric:tabular-nums] wrap-anywhere"
          >
            {text}
          </span>
        </span>
      );
    }
    return (
      <span
        className={cn(
          "min-w-0 whitespace-pre-wrap wrap-anywhere font-[KaTeX_Main,STIX_Two_Math,Cambria_Math,Times_New_Roman,serif] [font-variant-numeric:tabular-nums]",
          className,
        )}
      >
        {text}
      </span>
    );
  }

  if (resolvedMode === "marked") {
    return renderMarkedProse(text, className);
  }

  if (resolvedMode === "latex") {
    return (
      <span
        className={cn(
          "math-text flex min-w-0 flex-col gap-1 overflow-visible",
          displayMode && "items-center text-center",
          className,
        )}
      >
        {segments.map((segment, index) => {
          if (segment.type !== "latex") return null;
          const line = segment.value;
          if (!line.trim()) {
            return <span key={index} className="h-3" aria-hidden />;
          }
          // Mixed lines like `$\frac{3}{4}$ of 8 = 6` — render $…$ islands.
          if (/\$[^$\n]+\$/.test(line)) {
            return (
              <span key={index} className="max-w-full">
                {renderMarkedProse(line)}
              </span>
            );
          }
          const latex = line.replace(/^\$+|\$+$/g, "").trim();
          const html = renderKatexHtml(latex, displayMode, false);
          if (!html) {
            return (
              <span
                key={index}
                className="whitespace-pre-wrap wrap-anywhere font-[KaTeX_Main,serif] [font-variant-numeric:tabular-nums]"
              >
                {line}
              </span>
            );
          }
          return (
            <span
              key={index}
              className="max-w-full overflow-visible [&_.katex]:text-inherit [&_.katex-display]:max-w-full [&_.katex-display]:overflow-visible [&_.katex-html]:overflow-visible"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        })}
      </span>
    );
  }

  // Single plain-text segment
  if (segments.length === 1 && segments[0].type === "text") {
    return (
      <span className={cn("min-w-0 wrap-anywhere", className)}>
        {segments[0].value}
      </span>
    );
  }

  // Single math segment (short formula / forced math)
  if (segments.length === 1 && segments[0].type === "math") {
    const html = renderKatexHtml(segments[0].value, displayMode, true);
    if (!html) {
      return (
        <span className={cn("min-w-0 whitespace-pre-wrap wrap-anywhere", className)}>
          {segments[0].value}
        </span>
      );
    }
    return (
      <span
        className={cn(
          "math-text inline-block max-w-full min-w-0 overflow-visible align-baseline [&_.katex]:text-inherit [&_.katex-display]:max-w-full [&_.katex-display]:overflow-visible [&_.katex-html]:overflow-visible",
          displayMode && "math-text-display block text-center",
          className,
        )}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  }

  // Mixed prose + math
  return (
    <span className={cn("math-rich-text inline min-w-0 wrap-anywhere", className)}>
      {segments.map((segment, index) => {
        if (segment.type === "text" || segment.type === "plain") {
          return <span key={index}>{segment.value}</span>;
        }
        if (segment.type === "marked" || segment.type === "latex") {
          return <span key={index}>{segment.value}</span>;
        }

        const html = renderKatexHtml(segment.value, false, true);
        if (!html) {
          return <span key={index}>{segment.value}</span>;
        }

        return (
          <span
            key={index}
            className="math-text inline-block align-baseline overflow-visible [&_.katex]:text-inherit [&_.katex-html]:overflow-visible"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </span>
  );
}
