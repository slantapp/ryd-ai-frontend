import { cn } from "@/lib/utils";
import {
  resolveCountRowCount,
  type MathDiagramCountRow,
} from "@/utils/mathDiagram";
import type { MathDiagramCueState } from "@/utils/mathCues";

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
  const takeAway = Math.max(0, Number(cueState?.takeAway ?? 0) || 0);
  const joined = cueState?.joined === true;
  const matched = cueState?.matched === true;

  const groups =
    typeof diagram.groups === "number" && typeof diagram.per_group === "number"
      ? Math.trunc(diagram.groups)
      : null;
  const perGroup =
    groups != null && typeof diagram.per_group === "number"
      ? Math.trunc(diagram.per_group)
      : null;
  const rows =
    typeof diagram.rows === "number" && typeof diagram.cols === "number"
      ? Math.trunc(diagram.rows)
      : null;
  const cols =
    rows != null && typeof diagram.cols === "number"
      ? Math.trunc(diagram.cols)
      : null;

  const renderItem = (n: number, key: string) => {
    const removed = takeAway > 0 && n > count - takeAway;
    const active =
      !showTotal && !removed && highlight != null && n === highlight;
    const counted =
      !removed && (showTotal || (highlight != null && n <= highlight));
    const faded =
      !removed && !showTotal && (highlight == null || n > highlight);

    return (
      <div
        key={key}
        className="relative z-[1] flex w-14 flex-col items-center sm:w-16"
      >
        <span
          key={counted ? `badge-on-${n}` : `badge-off-${n}`}
          className={cn(
            "absolute -top-8 flex h-7 w-7 items-center justify-center rounded-full text-sm font-extrabold text-white shadow-sm",
            counted
              ? active
                ? "bg-amber-500 ring-2 ring-amber-200"
                : "bg-amber-400"
              : "opacity-0",
            counted && !reducedMotion && "animate-count-badge-in",
          )}
          aria-hidden={!counted}
        >
          {n}
        </span>

        <span
          key={
            removed
              ? `gone-${n}-${takeAway}`
              : active
                ? `pop-${n}-${highlight}`
                : `slot-${n}`
          }
          className={cn(
            "relative inline-flex h-14 w-14 items-end justify-center sm:h-16 sm:w-16",
            "origin-bottom text-[2.25rem] leading-none sm:text-[2.5rem]",
            !reducedMotion &&
              !active &&
              !removed &&
              "transition-[transform,opacity,filter] duration-300 ease-out",
            active && !reducedMotion && "animate-count-item-pop",
            active && reducedMotion && "scale-125",
            counted && !active && !removed && "scale-100",
            faded && "opacity-40 grayscale-[0.35]",
            removed &&
              !reducedMotion &&
              "animate-count-item-drop pointer-events-none",
            removed && reducedMotion && "opacity-25",
          )}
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
              !reducedMotion && "transition-[box-shadow,opacity] duration-300",
              active &&
                "shadow-[inset_0_0_0_3px_#f59e0b,0_0_0_4px_rgba(251,191,36,0.35)]",
              counted &&
                !active &&
                !removed &&
                "shadow-[inset_0_0_0_3px_rgba(251,191,36,0.85)]",
              (!counted || removed) && "opacity-0",
            )}
            aria-hidden
          />

          {removed ? (
            <span
              className="mb-1 h-11 w-11 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/80"
              aria-hidden
            />
          ) : (
            <span className="relative z-[1] select-none drop-shadow-sm" aria-hidden>
              {item}
            </span>
          )}
        </span>
      </div>
    );
  };

  // Two-row compare (match): pair lines + glow extras on the longer row.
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

  // Two groups: gap between, then join slides them together.
  if (groups != null && perGroup != null && groups >= 2) {
    const groupLists = Array.from({ length: groups }, (_, g) =>
      Array.from({ length: perGroup }, (_, i) => g * perGroup + i + 1),
    );
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center px-3 py-2 sm:py-3">
        <div
          className={cn(
            "relative flex w-full flex-wrap items-end justify-center pt-9",
            joined ? "gap-x-3 sm:gap-x-5" : "gap-x-10 sm:gap-x-16",
            !reducedMotion && "transition-[gap] duration-500 ease-out",
          )}
          role="img"
          aria-label={diagram.alt || `A row of ${count} items`}
        >
          {groupLists.map((list, g) => (
            <div
              key={`g-${g}`}
              className={cn(
                "flex flex-wrap items-end justify-center gap-x-3 gap-y-5 sm:gap-x-5",
                !joined &&
                  g < groups - 1 &&
                  "border-r border-dashed border-slate-300 pr-4 sm:pr-8",
              )}
            >
              {list.map((n) => renderItem(n, `g${g}-${n}`))}
            </div>
          ))}
        </div>
        {showTotal ? (
          <p
            key={`total-${count - takeAway}`}
            className={cn(
              "mt-3 inline-flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2 text-base font-extrabold tracking-wide text-white shadow-md",
              !reducedMotion && "animate-count-total-in",
            )}
          >
            Total: {count - takeAway}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center px-3 py-2 sm:py-3">
      <div
        className={cn(
          "relative w-full rounded-2xl px-3 pb-4 pt-2 sm:px-5 sm:pb-5",
          "bg-gradient-to-b from-amber-50/80 via-white to-slate-50/90",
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
          {Array.from({ length: count }, (_, idx) =>
            renderItem(idx + 1, `n-${idx + 1}`),
          )}
        </div>
      </div>

      {showTotal ? (
        <p
          key={`total-${count - takeAway}`}
          className={cn(
            "mt-3 inline-flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2 text-base font-extrabold tracking-wide text-white shadow-md",
            !reducedMotion && "animate-count-total-in",
          )}
        >
          Total: {count - takeAway}
        </p>
      ) : null}
    </div>
  );
}
