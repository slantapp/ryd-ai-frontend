import { useMemo } from "react";
import { cn } from "@/lib/utils";
import {
  diagramAlt,
  diagramToDataUrl,
  isMathDiagram,
  type MathDiagram as MathDiagramData,
} from "@/utils/mathDiagram";
import type { MathDiagramCueState } from "@/utils/mathCues";

interface MathDiagramProps {
  diagram: MathDiagramData | unknown;
  className?: string;
  /** Live cue state for Part 1 synced pictures (maths only). */
  cueState?: MathDiagramCueState | null;
  /** When true, diagrams start in the before-state and follow cues. */
  cueDriven?: boolean;
}

/** Renders a maths curriculum `diagram` as a safe <img> data-URL. */
export default function MathDiagram({
  diagram,
  className,
  cueState = null,
  cueDriven = false,
}: MathDiagramProps) {
  const valid = isMathDiagram(diagram);

  const src = useMemo(() => {
    if (!valid || !isMathDiagram(diagram)) return null;

    if (!cueDriven && !cueState) {
      return diagramToDataUrl(diagram);
    }

    if (diagram.kind === "number_line") {
      return diagramToDataUrl(diagram, {
        hopTo: cueState?.hopTo ?? null,
        cueDriven: true,
      });
    }
    if (diagram.kind === "ten_frame") {
      return diagramToDataUrl(diagram, {
        fill: cueState?.fill ?? 0,
      });
    }
    if (diagram.kind === "clock") {
      return diagramToDataUrl(diagram, {
        time: cueState?.time ?? "12:00",
      });
    }
    if (diagram.kind === "count_row") {
      return diagramToDataUrl(diagram, {
        highlight: cueState?.highlight ?? null,
        total: cueState?.total ?? false,
      });
    }
    if (diagram.kind === "balance") {
      return diagramToDataUrl(diagram, {
        tip: cueState?.tip ?? null,
        left: cueState?.left ?? null,
        right: cueState?.right ?? null,
      });
    }
    if (diagram.kind === "base_ten") {
      return diagramToDataUrl(diagram, {
        tens: cueState?.tens ?? null,
        ones: cueState?.ones ?? null,
      });
    }

    return diagramToDataUrl(diagram, {
      fill: cueState?.fill ?? null,
      highlight: cueState?.highlight ?? null,
      total: cueState?.total ?? false,
      time: cueState?.time ?? null,
      hopTo: cueState?.hopTo ?? null,
      cueDriven,
      tip: cueState?.tip ?? null,
      left: cueState?.left ?? null,
      right: cueState?.right ?? null,
      tens: cueState?.tens ?? null,
      ones: cueState?.ones ?? null,
    });
  }, [diagram, cueState, cueDriven, valid]);

  if (!valid || !isMathDiagram(diagram)) return null;

  if (!src) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        Diagram kind &quot;{diagram.kind}&quot; is not drawn yet
        {diagram.alt ? `: ${diagram.alt}` : "."}
      </p>
    );
  }

  return (
    <figure className={cn("min-w-0", className)}>
      <img
        src={src}
        alt={diagramAlt(diagram)}
        className={cn(
          "mx-auto max-h-72 w-full max-w-full rounded-lg border border-primary/10 bg-white object-contain transition-transform duration-300",
          cueState?.highlight ? "scale-[1.01]" : undefined,
        )}
      />
      {diagram.alt ? (
        <figcaption className="mt-1.5 text-center text-xs text-gray-500">
          {diagram.alt}
        </figcaption>
      ) : null}
      {cueState?.label ? (
        <p className="mt-1 text-center text-sm font-semibold text-gray-800">
          {cueState.label}
        </p>
      ) : null}
    </figure>
  );
}
