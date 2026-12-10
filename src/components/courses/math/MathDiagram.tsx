import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import {
  LIVE_SVG_KINDS,
  diagramAlt,
  diagramToDataUrl,
  diagramToLiveSvg,
  isMathDiagram,
  type MathDiagram as MathDiagramData,
  type MathDiagramBalance,
  type MathDiagramClock,
  type MathDiagramCountRow,
  type MathDiagramNumberLine,
} from "@/utils/mathDiagram";
import type { MathDiagramCueState } from "@/utils/mathCues";
import { BalanceLive } from "./BalanceLive";
import { ClockLive } from "./ClockLive";
import { CountRowLive } from "./CountRowLive";
import { NumberLineLive } from "./NumberLineLive";

interface MathDiagramProps {
  diagram: MathDiagramData | unknown;
  className?: string;
  /** Live cue state for Part 1 synced pictures (maths only). */
  cueState?: MathDiagramCueState | null;
  /** When true, diagrams start in the before-state and follow cues. */
  cueDriven?: boolean;
  /** Smaller height cap (question screens), so the options stay in view. */
  compact?: boolean;
}

const TIP_MS = 400;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

type CueOpts = NonNullable<Parameters<typeof diagramToDataUrl>[1]>;

/**
 * Writes the live SVG only when its markup actually changes. React 19 re-applies
 * dangerouslySetInnerHTML whenever the { __html } object is new, which restarted
 * every CSS motion on each re-render (animations "replayed" on caption words).
 * Markup comes only from our builders (authored text is escaped).
 */
function LiveSvgMarkup({
  svg,
  label,
  compact = false,
}: {
  svg: string;
  label: string;
  compact?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const written = useRef<string | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || written.current === svg) return;
    el.innerHTML = svg;
    written.current = svg;
  }, [svg]);
  return (
    <div
      ref={ref}
      role="img"
      aria-label={label}
      className={cn(
        "mx-auto w-full [&>svg]:mx-auto [&>svg]:block [&>svg]:h-auto [&>svg]:w-full",
        compact
          ? "[&>svg]:max-h-[min(28vh,11rem)] sm:[&>svg]:max-h-[min(30vh,12rem)]"
          : "[&>svg]:max-h-[min(50vh,18rem)] sm:[&>svg]:max-h-[min(50vh,20rem)]",
      )}
    />
  );
}

/** Diagram builder options for a cue state. */
function cueOpts(
  cueState: MathDiagramCueState | null | undefined,
  cueDriven: boolean,
): CueOpts {
  return {
    fill: cueState?.fill ?? null,
    highlight: cueState?.highlight ?? null,
    total: cueState?.total ?? false,
    takeAway: cueState?.takeAway ?? null,
    time: cueState?.time ?? null,
    hopTo: cueState?.hopTo ?? null,
    cueDriven,
    tip: cueState?.tip ?? null,
    left: cueState?.left ?? null,
    right: cueState?.right ?? null,
    tens: cueState?.tens ?? null,
    ones: cueState?.ones ?? null,
    litCells: cueState?.litCells ?? null,
    litSides: cueState?.litSides ?? null,
    show: cueState?.show ?? null,
    core: cueState?.core ?? null,
    deal: cueState?.deal ?? null,
    split: cueState?.split ?? null,
    shade: cueState?.shade ?? null,
    step: cueState?.step ?? null,
    tally: cueState?.tally ?? cueState?.fill ?? cueState?.highlight ?? null,
    grow: cueState?.grow ?? null,
    rowCounts: cueState?.rowCounts ?? null,
    fold: cueState?.fold ?? null,
    joined: cueState?.joined ?? null,
    matched: cueState?.matched ?? null,
  };
}

/** Renders a maths curriculum `diagram` as a safe <img> data-URL (or live inline SVG). */
export default function MathDiagram({
  diagram,
  className,
  cueState = null,
  cueDriven = false,
  compact = false,
}: MathDiagramProps) {
  const valid = isMathDiagram(diagram);
  const reduced = prefersReducedMotion();

  // Balance tip ease; clock / frog / count_row use live SVG components.
  const [displayTip, setDisplayTip] = useState<-1 | 0 | 1 | null>(null);
  const tipAnimRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!valid || !isMathDiagram(diagram)) return;
    if (diagram.kind === "balance") {
      setDisplayTip(
        (cueState?.tip ??
          (diagram.tip === -1 || diagram.tip === 0 || diagram.tip === 1
            ? diagram.tip
            : 0)) as -1 | 0 | 1,
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valid, diagram]);

  useEffect(() => {
    if (!valid || !isMathDiagram(diagram) || diagram.kind !== "balance") return;
    const target = (cueState?.tip ?? 0) as -1 | 0 | 1;
    if (tipAnimRef.current) {
      clearTimeout(tipAnimRef.current);
      tipAnimRef.current = null;
    }
    if (reduced || !cueDriven) {
      setDisplayTip(target);
      return;
    }
    tipAnimRef.current = setTimeout(() => setDisplayTip(target), TIP_MS / 4);
    return () => {
      if (tipAnimRef.current) clearTimeout(tipAnimRef.current);
    };
  }, [cueState?.tip, cueDriven, diagram, reduced, valid]);

  const src = useMemo(() => {
    if (!valid || !isMathDiagram(diagram)) return null;

    if (!cueDriven && !cueState) {
      return diagramToDataUrl(diagram);
    }

    const tip =
      diagram.kind === "balance"
        ? (displayTip ?? cueState?.tip ?? null)
        : (cueState?.tip ?? null);

    if (diagram.kind === "number_line") {
      return diagramToDataUrl(diagram, {
        hopTo: cueState?.hopTo ?? null,
        cueDriven: true,
      });
    }
    if (diagram.kind === "ten_frame") {
      return diagramToDataUrl(diagram, {
        fill: cueState?.fill ?? (cueDriven ? 0 : null),
        cueDriven,
      });
    }
    if (diagram.kind === "clock") {
      return diagramToDataUrl(diagram, {
        time:
          cueState?.time ??
          `${Number(diagram.hour) || 0}:${String(Number(diagram.minute) || 0).padStart(2, "0")}`,
      });
    }
    if (diagram.kind === "count_row") {
      return diagramToDataUrl(diagram, {
        highlight: cueState?.highlight ?? null,
        total: cueState?.total ?? false,
        takeAway: cueState?.takeAway ?? null,
      });
    }
    if (diagram.kind === "balance") {
      return diagramToDataUrl(diagram, {
        tip,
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

    return diagramToDataUrl(diagram, { ...cueOpts(cueState, cueDriven), tip });
  }, [diagram, cueState, cueDriven, valid, displayTip]);

  /**
   * Live kinds (ten frame, base ten, File 3 kinds) draw inline so each cue
   * animates from the previous state to the new one (model step 6).
   */
  const lastLiveRef = useRef<{
    diagram: unknown;
    cue: MathDiagramCueState | null;
    /** Final-frame markup (no motion) and what was actually rendered. */
    plain: string | null;
    rendered: string | null;
  } | null>(null);
  const isLiveKind =
    valid &&
    isMathDiagram(diagram) &&
    (cueDriven || !!cueState) &&
    LIVE_SVG_KINDS.includes(diagram.kind);
  const liveSvg = useMemo(() => {
    if (!isLiveKind || !isMathDiagram(diagram)) return null;
    const last = lastLiveRef.current;
    const sameDiagram = !!last && last.diagram === diagram;
    const plain = diagramToLiveSvg(diagram, cueOpts(cueState, cueDriven));
    // A cue that changes nothing in this picture (e.g. a label) keeps the
    // current markup, so a running animation is not cut short (E7).
    if (sameDiagram && last!.plain === plain && last!.rendered) {
      return { plain, svg: last!.rendered };
    }
    const prev =
      sameDiagram && last!.cue !== cueState ? cueOpts(last!.cue, cueDriven) : null;
    return {
      plain,
      svg: prev
        ? diagramToLiveSvg(diagram, cueOpts(cueState, cueDriven), prev)
        : plain,
    };
  }, [isLiveKind, diagram, cueState, cueDriven]);
  useEffect(() => {
    lastLiveRef.current = isLiveKind
      ? {
          diagram,
          cue: cueState,
          plain: liveSvg?.plain ?? null,
          rendered: liveSvg?.svg ?? null,
        }
      : null;
  }, [isLiveKind, diagram, cueState, liveSvg]);

  if (!valid || !isMathDiagram(diagram)) return null;

  const caption = (
    <>
      {diagram.alt ? (
        <figcaption className="mt-1 text-center text-[0.7rem] leading-snug text-gray-500 sm:text-xs">
          {diagram.alt}
        </figcaption>
      ) : null}
      {cueState?.label ? (
        <p
          className={cn(
            "mt-1 text-center text-sm font-semibold text-gray-800",
            !reduced && "animate-fade-in",
          )}
        >
          {cueState.label}
        </p>
      ) : null}
    </>
  );

  if (diagram.kind === "number_line" && (cueDriven || cueState)) {
    return (
      <figure className={cn("min-w-0", className)}>
        <div className="relative overflow-visible rounded-lg border border-primary/10 bg-white">
          <NumberLineLive
            diagram={diagram as MathDiagramNumberLine}
            cueState={cueState}
            reducedMotion={reduced}
          />
        </div>
        {caption}
      </figure>
    );
  }

  if (diagram.kind === "clock" && (cueDriven || cueState)) {
    return (
      <figure className={cn("min-w-0", className)}>
        <div className="relative overflow-visible rounded-lg border border-primary/10 bg-white">
          <ClockLive
            diagram={diagram as MathDiagramClock}
            cueState={cueState}
            reducedMotion={reduced}
          />
        </div>
        {caption}
      </figure>
    );
  }

  if (diagram.kind === "count_row" && (cueDriven || cueState)) {
    return (
      <figure className={cn("min-w-0", className)}>
        <div className="relative overflow-visible rounded-lg border border-primary/10 bg-white">
          <CountRowLive
            diagram={diagram as MathDiagramCountRow}
            cueState={cueState}
            reducedMotion={reduced}
          />
        </div>
        {caption}
      </figure>
    );
  }

  if (diagram.kind === "balance" && (cueDriven || cueState)) {
    return (
      <figure className={cn("min-w-0", className)}>
        <div className="relative overflow-visible rounded-lg border border-primary/10 bg-white">
          <BalanceLive
            diagram={diagram as MathDiagramBalance}
            cueState={cueState}
            reducedMotion={reduced}
          />
        </div>
        {caption}
      </figure>
    );
  }

  if (liveSvg?.svg) {
    return (
      <figure className={cn("min-w-0", className)}>
        <div className="math-diagram-live relative overflow-visible rounded-lg border border-primary/10 bg-white p-1">
          <LiveSvgMarkup
            svg={liveSvg.svg}
            label={diagramAlt(diagram)}
            compact={compact}
          />
        </div>
        {caption}
      </figure>
    );
  }

  if (!src) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
        Diagram kind &quot;{diagram.kind}&quot; is not drawn yet
        {diagram.alt ? `: ${diagram.alt}` : "."}
      </p>
    );
  }

  const isAnimating = cueDriven && cueState != null;
  const hasHighlight =
    cueState?.highlight != null ||
    cueState?.hopTo != null ||
    cueState?.fill != null;

  return (
    <figure className={cn("min-w-0", className)}>
      <div
        className={cn(
          "relative overflow-hidden rounded-lg border border-primary/10 bg-white",
          !reduced && "transition-transform duration-300 ease-out",
          isAnimating && hasHighlight && !reduced
            ? "shadow-md shadow-primary/10"
            : "",
        )}
      >
        <img
          src={src}
          alt={diagramAlt(diagram)}
          className={cn(
            "mx-auto w-full max-w-full object-contain",
            compact
              ? "max-h-[min(28vh,11rem)] sm:max-h-[min(30vh,12rem)]"
              : "max-h-[min(50vh,18rem)] sm:max-h-[min(50vh,20rem)]",
            !reduced && "transition-opacity duration-200 ease-out",
          )}
        />
      </div>
      {caption}
    </figure>
  );
}
