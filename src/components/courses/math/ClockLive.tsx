import { useEffect, useRef, useState } from "react";
import {
  parseClockTime,
  type MathDiagramClock,
} from "@/utils/mathDiagram";
import type { MathDiagramCueState } from "@/utils/mathCues";

const SIZE = 220;
const CX = SIZE / 2;
const CY = SIZE / 2;
const R = 92;
/** ~80ms per minute on the face → ~2.4s for a half-hour sweep. */
const MS_PER_MINUTE = 80;

function toTotalMinutes(hour: number, minute: number): number {
  return (hour % 12) * 60 + minute;
}

function fromTotalMinutes(total: number): { hour: number; minute: number } {
  const mins = ((Math.round(total) % (12 * 60)) + 12 * 60) % (12 * 60);
  return { hour: Math.floor(mins / 60), minute: mins % 60 };
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/** Angle in degrees from 12 o'clock, clockwise. */
function polar(degFrom12: number, len: number): { x: number; y: number } {
  const rad = ((degFrom12 - 90) * Math.PI) / 180;
  return {
    x: CX + Math.cos(rad) * len,
    y: CY + Math.sin(rad) * len,
  };
}

function wedgePath(minuteDeg: number): string | null {
  if (minuteDeg <= 0.5) return null;
  const inner = R - 16;
  const start = polar(0, inner);
  const end = polar(minuteDeg, inner);
  const largeArc = minuteDeg > 180 ? 1 : 0;
  return `M ${CX} ${CY} L ${start.x} ${start.y} A ${inner} ${inner} 0 ${largeArc} 1 ${end.x} ${end.y} Z`;
}

function timeToTotal(value: string | null | undefined, fallback: number): number {
  const parsed = parseClockTime(value);
  if (!parsed) return fallback;
  return toTotalMinutes(parsed.hour, parsed.minute);
}

/**
 * Live analogue clock: hands sweep once when `set_time` fires.
 */
export function ClockLive({
  diagram,
  cueState,
  reducedMotion = false,
}: {
  diagram: MathDiagramClock;
  cueState?: MathDiagramCueState | null;
  reducedMotion?: boolean;
}) {
  const diagramStart = toTotalMinutes(
    Number(diagram.hour) || 0,
    Number(diagram.minute) || 0,
  );

  const timeVersion = cueState?.timeVersion ?? 0;
  /** Beat start before any set_time (from initialCueState). */
  const beatStart =
    timeVersion === 0
      ? timeToTotal(cueState?.time, diagramStart)
      : diagramStart;
  const targetTotal = timeToTotal(cueState?.time, beatStart);

  const [displayTotal, setDisplayTotal] = useState(() =>
    timeVersion > 0 ? targetTotal : beatStart,
  );
  const displayRef = useRef(displayTotal);
  const rafRef = useRef<number | null>(null);
  const lastAnimatedVersionRef = useRef(timeVersion > 0 ? timeVersion : 0);

  const stopRaf = () => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  // New clock face: park at the beat start.
  useEffect(() => {
    stopRaf();
    const start = timeToTotal(
      timeVersion === 0 ? cueState?.time : undefined,
      diagramStart,
    );
    // If cues already ran (remount mid-beat), stay on the cued time — do not replay.
    if (timeVersion > 0) {
      const to = timeToTotal(cueState?.time, start);
      displayRef.current = to;
      setDisplayTotal(to);
      lastAnimatedVersionRef.current = timeVersion;
      return;
    }
    lastAnimatedVersionRef.current = 0;
    displayRef.current = start;
    setDisplayTotal(start);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diagram.hour, diagram.minute, diagram.kind]);

  // Keep parked at start until the first set_time.
  useEffect(() => {
    if (timeVersion !== 0) return;
    const start = timeToTotal(cueState?.time, diagramStart);
    displayRef.current = start;
    setDisplayTotal(start);
  }, [cueState?.time, timeVersion, diagramStart]);

  // Sweep once per timeVersion bump (skip remount catch-up).
  useEffect(() => {
    if (timeVersion === 0) return;
    if (timeVersion <= lastAnimatedVersionRef.current) return;

    const to = targetTotal;
    lastAnimatedVersionRef.current = timeVersion;

    // Already on the destination (e.g. remount after the sweep finished).
    if (Math.abs(displayRef.current - to) < 0.2) {
      displayRef.current = to;
      setDisplayTotal(to);
      return;
    }

    stopRaf();

    let from = displayRef.current;
    let delta = to - from;
    if (delta < 0) delta += 12 * 60;
    if (to < from && from - to <= 30) {
      delta = to - from;
    }

    if (Math.abs(delta) < 0.05) {
      displayRef.current = to;
      setDisplayTotal(to);
      return;
    }

    if (reducedMotion) {
      displayRef.current = to;
      setDisplayTotal(to);
      return;
    }

    const duration = Math.max(
      700,
      Math.min(3200, Math.abs(delta) * MS_PER_MINUTE),
    );
    const started = performance.now();
    const origin = from;

    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / duration);
      const eased = easeOutCubic(t);
      const current = origin + delta * eased;
      displayRef.current = current;
      setDisplayTotal(current);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        displayRef.current = to;
        setDisplayTotal(to);
        rafRef.current = null;
      }
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => stopRaf();
  }, [timeVersion, targetTotal, reducedMotion]);

  const { hour, minute } = fromTotalMinutes(displayTotal);
  const fracMinute = ((displayTotal % 60) + 60) % 60;
  const fracHour = ((displayTotal / 60) % 12 + 12) % 12;
  const minuteDeg = fracMinute * 6;
  const hourDeg = fracHour * 30;
  const hourTip = polar(hourDeg, R * 0.5);
  const minuteTip = polar(minuteDeg, R * 0.72);
  const wedge = wedgePath(minuteDeg);
  const showNumbers = diagram.show_numbers !== false;

  return (
    <div className="mx-auto flex w-full max-w-xs flex-col items-center px-2 py-3">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="mx-auto h-auto w-full max-h-[min(50vh,16rem)]"
        role="img"
        aria-label={
          diagram.alt ||
          `A clock showing ${hour}:${String(Math.round(minute)).padStart(2, "0")}`
        }
      >
        <circle
          cx={CX}
          cy={CY}
          r={R}
          fill="#fff"
          stroke="#0f172a"
          strokeWidth={4}
        />

        {wedge ? <path d={wedge} fill="#dbeafe" fillOpacity={0.6} /> : null}

        {Array.from({ length: 60 }, (_, i) => {
          const a = i * 6;
          const outer = R - 2;
          const inner = i % 5 === 0 ? R - 14 : R - 8;
          const p0 = polar(a, inner);
          const p1 = polar(a, outer);
          const passed = fracMinute > 0 && i <= fracMinute + 0.01;
          return (
            <line
              key={i}
              x1={p0.x}
              y1={p0.y}
              x2={p1.x}
              y2={p1.y}
              stroke={passed && i % 5 === 0 ? "#2563eb" : "#0f172a"}
              strokeWidth={i % 5 === 0 ? 3 : 1.5}
            />
          );
        })}

        {showNumbers
          ? Array.from({ length: 12 }, (_, idx) => {
              const n = idx + 1;
              const p = polar(n * 30, R - 28);
              const passed =
                fracHour + 0.001 >= n ||
                (fracHour < 0.01 && n === 12 && fracMinute > 0);
              return (
                <text
                  key={n}
                  x={p.x}
                  y={p.y + 5}
                  textAnchor="middle"
                  fontSize={16}
                  fontFamily="system-ui,sans-serif"
                  fontWeight={700}
                  fill={passed ? "#1d4ed8" : "#0f172a"}
                >
                  {n}
                </text>
              );
            })
          : null}

        <line
          x1={CX}
          y1={CY}
          x2={hourTip.x}
          y2={hourTip.y}
          stroke="#0f172a"
          strokeWidth={5}
          strokeLinecap="round"
        />
        <line
          x1={CX}
          y1={CY}
          x2={minuteTip.x}
          y2={minuteTip.y}
          stroke="#dc2626"
          strokeWidth={3.5}
          strokeLinecap="round"
        />
        <circle cx={CX} cy={CY} r={5} fill="#0f172a" />
      </svg>

      <p className="mt-2 font-mono text-sm font-semibold tabular-nums text-slate-700">
        {Math.floor(fracHour) || 12}:
        {String(Math.floor(fracMinute)).padStart(2, "0")}
      </p>
    </div>
  );
}
