import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import {
  resolveCountRowCount,
  type MathDiagramCountRow,
} from "@/utils/mathDiagram";
import type { MathDiagramCueState } from "@/utils/mathCues";

/** Stagger between each departing item (last leaves first). */
const DROP_STAGGER_MS = 220;
/** Match `.animate-count-item-drop` duration. */
const DROP_MS = 420;

/**
 * Live count-row: planted grow from the baseline, badge tick-in,
 * take-away drop + gap, optional join (two groups) / match (two rows).
 */
export function CountRowLive({
  diagram,
  cueState,
  reducedMotion = false,
}: {
  diagram: MathDiagramCountRow;
  cueState?: MathDiagramCueState | null;
  reducedMotion?: boolean;
}) {
  const count = Math.max(0, Math.min(20, resolveCountRowCount(diagram) ?? 0));
  const item = diagram.item || "🍎";
  const highlight = cueState?.highlight ?? null;
  const showTotal = cueState?.total === true;
  const takeAway = Math.max(0, Math.min(count, Number(cueState?.takeAway ?? 0) || 0));
  const joined = cueState?.joined === true;
  const matched = cueState?.matched === true;

  /**
   * How many end-slots already show a dashed gap (after their drop finishes).
   * Items between `settledGone` and `takeAway` are mid-drop.
   */
  const [settledGone, setSettledGone] = useState(0);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];

    if (reducedMotion) {
      setSettledGone(takeAway);
      return;
    }

    if (takeAway <= settledGone) {
      setSettledGone(takeAway);
      return;
    }

    // Newly removed count: drop last-first with stagger, then settle to gap.
    const startGone = settledGone;
    const newly = takeAway - startGone;
    for (let i = 0; i < newly; i++) {
      const delay = i * DROP_STAGGER_MS + DROP_MS;
      const t = setTimeout(() => {
        setSettledGone(startGone + i + 1);
      }, delay);
      timersRef.current.push(t);
    }

    return () => {
      timersRef.current.forEach(clearTimeout);
      timersRef.current = [];
    };
    // Only re-run when the cue target changes — not when settledGone ticks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [takeAway, count, reducedMotion]);

  const groupSizes = Array.isArray(diagram.groups)
    ? diagram.groups
        .map((n) => Math.max(0, Math.trunc(Number(n) || 0)))
        .filter((n) => n > 0)
    : typeof diagram.groups === "number" &&
        typeof diagram.per_group === "number"
      ? Array.from(
          { length: Math.max(0, Math.trunc(diagram.groups)) },
          () => Math.trunc(diagram.per_group as number),
        )
      : null;
  const compareRows = Array.isArray(diagram.rows)
    ? diagram.rows
        .map((row) => ({
          item:
            typeof row?.item === "string" && row.item
              ? row.item
              : diagram.item || "🍎",
          count: Math.max(0, Math.trunc(Number(row?.count) || 0)),
        }))
        .filter((row) => row.count > 0)
    : null;
  const rows =
    compareRows == null &&
    typeof diagram.rows === "number" &&
    typeof diagram.cols === "number"
      ? Math.trunc(diagram.rows)
      : null;
  const cols =
    rows != null && typeof diagram.cols === "number"
      ? Math.trunc(diagram.cols)
      : null;

  const renderItem = (
    n: number,
    key: string,
    /** Counting on (D23): part of the first group, already counted as one unit. */
    unit = false,
  ) => {
    // Items leave from the end: for takeAway=2 on 5 items, 5 then 4 go.
    const removeRank =
      takeAway > 0 && n > count - takeAway ? count - n : -1; // 0 = leaves first
    const isLeaving = removeRank >= 0;
    const isSettledGap = isLeaving && removeRank < settledGone;
    const isDropping =
      isLeaving && !isSettledGap && removeRank < takeAway;
    const dropDelayMs = isDropping
      ? Math.max(0, removeRank - settledGone) * DROP_STAGGER_MS
      : 0;

    const removed = isSettledGap || (reducedMotion && isLeaving);
    const active =
      !unit && !showTotal && !isLeaving && highlight != null && n === highlight;
    const counted =
      unit ||
      (!isLeaving && (showTotal || (highlight != null && n <= highlight)));
    // After join, keep the whole row bright until counting starts; then
    // fade not-yet-counted items exactly like a normal count_row.
    // M5 take-away: remaining items stay full colour when there is no count highlight.
    // Screens that never count (take-away / match only) keep items full colour.
    const faded =
      !unit &&
      !isLeaving &&
      !showTotal &&
      cueState?.counting !== false &&
      !(takeAway > 0 && highlight == null) &&
      (joined
        ? highlight != null && n > highlight
        : highlight == null || n > highlight);

    return (
      <div
        key={key}
        className="relative z-[1] flex w-14 flex-col items-center sm:w-16"
      >
        <span
          key={counted ? `badge-on-${n}` : `badge-off-${n}`}
          className={cn(
            "absolute -top-8 flex h-7 w-7 items-center justify-center rounded-full text-sm font-extrabold text-white shadow-sm",
            counted && !unit
              ? active
                ? "bg-amber-500 ring-2 ring-amber-200"
                : "bg-amber-400"
              : "opacity-0",
            counted && !unit && !reducedMotion && "animate-count-badge-in",
          )}
          aria-hidden={!counted || unit}
        >
          {n}
        </span>

        <span
          className={cn(
            "relative inline-flex h-14 w-14 items-end justify-center sm:h-16 sm:w-16",
            "origin-bottom text-[2.25rem] leading-none sm:text-[2.5rem]",
          )}
        >
          {/* Dashed gap holds the slot once the item has left (or while dropping). */}
          {(isDropping || removed) && (
            <span
              className={cn(
                "absolute bottom-1 mb-0 h-11 w-11 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/80",
                isDropping && !removed && "opacity-40",
              )}
              aria-hidden
            />
          )}

          {/* Live item: pops while counting, or drops away on take_away. */}
          {!removed && (
            <span
              key={
                isDropping
                  ? `drop-${n}-${takeAway}`
                  : active
                    ? `pop-${n}-${highlight}`
                    : `slot-${n}`
              }
              className={cn(
                "relative z-[1] inline-flex h-full w-full items-end justify-center",
                !reducedMotion &&
                  !active &&
                  !isDropping &&
                  "transition-[transform,opacity,filter] duration-500 ease-out",
                active && !reducedMotion && "animate-count-item-pop",
                active && reducedMotion && "scale-125",
                counted && !active && "scale-100",
                faded && "opacity-40 grayscale-[0.35]",
                isDropping && !reducedMotion && "animate-count-item-drop",
              )}
              style={
                isDropping && !reducedMotion
                  ? { animationDelay: `${dropDelayMs}ms` }
                  : undefined
              }
            >
              {active ? (
                <span
                  className="pointer-events-none absolute bottom-0 left-1/2 h-10 w-10 -translate-x-1/2 rounded-full bg-amber-300/45 blur-md sm:h-12 sm:w-12"
                  aria-hidden
                />
              ) : null}

              <span
                className={cn(
                  "pointer-events-none absolute bottom-0 left-1/2 h-14 w-14 -translate-x-1/2 rounded-full sm:h-16 sm:w-16",
                  !reducedMotion &&
                    "transition-[box-shadow,opacity] duration-500",
                  active &&
                    "shadow-[inset_0_0_0_3px_#f59e0b,0_0_0_4px_rgba(251,191,36,0.35)]",
                  counted &&
                    !active &&
                    "shadow-[inset_0_0_0_3px_rgba(251,191,36,0.85)]",
                  (!counted || isDropping) && "opacity-0",
                )}
                aria-hidden
              />

              <span
                className="relative z-[1] select-none drop-shadow-sm"
                aria-hidden
              >
                {item}
              </span>
            </span>
          )}
        </span>
      </div>
    );
  };

  // Two-row compare (match): array rows (dogs/bones) or rows×cols grid.
  if (compareRows != null && compareRows.length >= 2) {
    const maxInRow = Math.max(...compareRows.map((r) => r.count));
    const pairCount = Math.min(...compareRows.map((r) => r.count));
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-3 px-3 py-2 sm:py-3">
        {compareRows.map((row, rowIdx) => (
          <div
            key={`crow-${rowIdx}`}
            className="relative flex w-full flex-wrap items-end justify-center gap-x-3 gap-y-5 pt-9 sm:gap-x-5"
          >
            {Array.from({ length: row.count }, (_, i) => {
              const extra = matched && row.count > pairCount && i >= pairCount;
              return (
                <div key={`${rowIdx}-${i}`} className="relative">
                  {matched &&
                  rowIdx === 0 &&
                  i < pairCount &&
                  (compareRows[1]?.count ?? 0) > i ? (
                    <span
                      className="pointer-events-none absolute left-1/2 top-full z-0 h-8 w-0.5 -translate-x-1/2 bg-sky-400/80"
                      aria-hidden
                    />
                  ) : null}
                  <div
                    className={cn(
                      "relative inline-flex h-14 w-14 items-end justify-center text-[2.25rem] leading-none sm:h-16 sm:w-16 sm:text-[2.5rem]",
                      extra &&
                        "rounded-xl ring-2 ring-amber-400 ring-offset-2",
                    )}
                  >
                    <span className="relative z-[1] select-none drop-shadow-sm">
                      {row.item}
                    </span>
                  </div>
                </div>
              );
            })}
            {/* Pad shorter row so pair lines line up under the longer row. */}
            {row.count < maxInRow
              ? Array.from({ length: maxInRow - row.count }, (_, i) => (
                  <div
                    key={`pad-${rowIdx}-${i}`}
                    className="h-14 w-14 sm:h-16 sm:w-16"
                    aria-hidden
                  />
                ))
              : null}
          </div>
        ))}
        {matched ? (
          <p className="text-sm font-semibold text-amber-700">
            Comparing the two rows
          </p>
        ) : null}
        {cueState?.label ? (
          <p className="text-sm font-semibold text-gray-800">{cueState.label}</p>
        ) : null}
      </div>
    );
  }

  if (rows != null && cols != null && rows >= 2) {
    const rowCounts = Array.from({ length: rows }, () => cols);
    const maxInRow = cols;
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-3 px-3 py-2 sm:py-3">
        {rowCounts.map((_, rowIdx) => {
          const start = rowIdx * cols + 1;
          return (
            <div
              key={`row-${rowIdx}`}
              className="relative flex w-full flex-wrap items-end justify-center gap-x-3 gap-y-5 pt-9 sm:gap-x-5"
            >
              {Array.from({ length: cols }, (_, i) => {
                const n = start + i;
                const extra =
                  matched &&
                  rowIdx === 0 &&
                  cols > (rowCounts[1] ?? cols) &&
                  i >= (rowCounts[1] ?? cols);
                return (
                  <div key={n} className="relative">
                    {matched && rowIdx === 0 && i < Math.min(cols, maxInRow) ? (
                      <span
                        className="pointer-events-none absolute left-1/2 top-full z-0 h-6 w-0.5 -translate-x-1/2 bg-sky-400/80"
                        aria-hidden
                      />
                    ) : null}
                    <div
                      className={cn(
                        extra &&
                          "rounded-xl ring-2 ring-amber-400 ring-offset-2",
                      )}
                    >
                      {renderItem(n, `r${rowIdx}-${n}`)}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
        {matched ? (
          <p className="text-sm font-semibold text-amber-700">
            Comparing the two rows
          </p>
        ) : null}
      </div>
    );
  }

  const totalBadge =
    showTotal ? (
      <p
        key={`total-${count - takeAway}`}
        className={cn(
          "mt-3 inline-flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2 text-base font-extrabold tracking-wide text-white shadow-md",
          !reducedMotion && "animate-count-total-in",
        )}
      >
        Total: {count - takeAway}
      </p>
    ) : null;

  /** Same shelf + count pop/badge path used for plain rows and post-join counting. */
  const renderCountShelf = (ns: number[], firstUnit: number[] = []) => (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center px-3 py-2 sm:py-3">
      <div
        className={cn(
          "relative w-full rounded-2xl px-3 pb-4 pt-2 sm:px-5 sm:pb-5",
          "bg-gradient-to-b from-amber-50/80 via-white to-slate-50/90",
          joined && !reducedMotion && "animate-count-total-in",
        )}
      >
        <div
          className="pointer-events-none absolute inset-x-6 bottom-3 h-3 rounded-full bg-slate-200/50 blur-[2px] sm:inset-x-10"
          aria-hidden
        />
        <div
          className="relative flex w-full flex-wrap items-end justify-center gap-x-3 gap-y-5 pt-9 sm:gap-x-5"
          role="img"
          aria-label={diagram.alt || `A row of ${count} items`}
        >
          {firstUnit.length ? (
            // Counting on: the first group is "three" already — one badge.
            <div className="relative flex items-end gap-x-3 rounded-2xl px-1 ring-2 ring-amber-300/80 sm:gap-x-5">
              <span
                className={cn(
                  "absolute -top-9 left-1/2 flex h-7 min-w-7 -translate-x-1/2 items-center justify-center rounded-full bg-amber-400 px-2 text-sm font-extrabold text-white shadow-sm",
                  !reducedMotion && "animate-count-badge-in",
                )}
              >
                {firstUnit.length}
              </span>
              {firstUnit.map((n) => renderItem(n, `item-${n}`, true))}
            </div>
          ) : null}
          {ns.map((n) => renderItem(n, `item-${n}`))}
        </div>
      </div>
      {totalBadge}
    </div>
  );

  // Two groups apart → on join, switch to the normal counting shelf so
  // one / two / three… get the same pop + badge animation as S1.
  if (groupSizes != null && groupSizes.length >= 2) {
    let next = 1;
    const groupLists = groupSizes.map((size) => {
      const list = Array.from({ length: size }, () => {
        const n = next;
        next += 1;
        return n;
      });
      return list;
    });
    const flat = groupLists.flat();

    if (joined) {
      // D23: count on from the first group — it is one unit with one badge,
      // later items get their own numbers as she counts.
      const first = groupLists[0] ?? [];
      return renderCountShelf(flat.slice(first.length), first);
    }

    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center px-3 py-2 sm:py-3">
        <div
          className={cn(
            "relative flex w-full flex-wrap items-end justify-center gap-x-10 pt-9 sm:gap-x-16",
            !reducedMotion &&
              "transition-[gap,column-gap] duration-700 ease-out",
          )}
          role="img"
          aria-label={diagram.alt || `A row of ${count} items`}
        >
          {groupLists.map((list, g) => (
            <div
              key={`g-${g}`}
              className={cn(
                "flex flex-wrap items-end justify-center gap-x-3 gap-y-5 sm:gap-x-5",
                g < groupSizes.length - 1 &&
                  "border-r border-dashed border-slate-300 pr-4 sm:pr-8",
              )}
            >
              {list.map((n) => renderItem(n, `item-${n}`))}
            </div>
          ))}
        </div>
        {totalBadge}
      </div>
    );
  }

  return renderCountShelf(
    Array.from({ length: count }, (_, idx) => idx + 1),
  );
}
