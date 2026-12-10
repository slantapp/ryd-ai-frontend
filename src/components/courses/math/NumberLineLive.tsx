import { useEffect, useMemo, useRef, useState } from "react";
import type { MathDiagramNumberLine } from "@/utils/mathDiagram";
import type { MathDiagramCueState } from "@/utils/mathCues";

const WIDTH = 440;
const HEIGHT = 130;
const PAD_X = 40;
const AXIS_Y = 72;
const HOP_MS = 520;
const ARC_LIFT = 42;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Point on a hop parabola (x eased along the line, y arches up). */
function hopPoint(
  x0: number,
  x1: number,
  yGround: number,
  t: number,
): { x: number; y: number } {
  const e = easeInOutCubic(t);
  const x = x0 + (x1 - x0) * e;
  const y = yGround - Math.sin(Math.PI * t) * ARC_LIFT;
  return { x, y };
}

function hopArcPath(x0: number, x1: number, yGround: number): string {
  const mid = (x0 + x1) / 2;
  return `M ${x0} ${yGround} Q ${mid} ${yGround - ARC_LIFT * 1.15} ${x1} ${yGround}`;
}

type HopJob = { from: number; to: number };

/**
 * Live number line: frog travels along a real hop arc (not a teleport).
 */
/** Append a jump unless it is the same jump just recorded. */
function addJump(
  trail: Array<{ from: number; to: number }>,
  from: number,
  to: number,
): Array<{ from: number; to: number }> {
  const last = trail[trail.length - 1];
  if (last && last.from === from && last.to === to) return trail;
  return [...trail, { from, to }];
}

export function NumberLineLive({
  diagram,
  cueState,
  reducedMotion = false,
}: {
  diagram: MathDiagramNumberLine;
  cueState?: MathDiagramCueState | null;
  reducedMotion?: boolean;
}) {
  const min = Number(diagram.min);
  const max = Number(diagram.max);
  const step = diagram.step && diagram.step > 0 ? diagram.step : 1;
  const frogStart = diagram.frog != null ? Number(diagram.frog) : min;
  const usable = WIDTH - PAD_X * 2;
  const span = Math.max(max - min, step);
  const xAt = (n: number) => PAD_X + ((n - min) / span) * usable;
  const frogY = AXIS_Y - 14;

  const targetHop =
    cueState?.hopTo != null ? Number(cueState.hopTo) : frogStart;
  const hopBy =
    typeof cueState?.hopBy === "number" && cueState.hopBy > 0
      ? cueState.hopBy
      : step;

  const [landedAt, setLandedAt] = useState(frogStart);
  const [flight, setFlight] = useState<{
    from: number;
    to: number;
    t: number;
  } | null>(null);

  /** Jumps actually made (D25: one arc per jump, not one per whole number). */
  const [trail, setTrail] = useState<Array<{ from: number; to: number }>>([]);
  const queueRef = useRef<HopJob[]>([]);
  const rafRef = useRef<number | null>(null);
  const hoppingRef = useRef(false);
  const landedRef = useRef(frogStart);
  const flightRef = useRef(flight);
  flightRef.current = flight;

  const stopRaf = () => {
    if (rafRef.current != null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };

  // Reset when the diagram identity changes.
  useEffect(() => {
    stopRaf();
    queueRef.current = [];
    hoppingRef.current = false;
    landedRef.current = frogStart;
    setLandedAt(frogStart);
    setFlight(null);
    setTrail([]);
  }, [frogStart, min, max, step]);

  const pumpQueue = useRef(() => {});
  pumpQueue.current = () => {
    if (hoppingRef.current) return;
    const next = queueRef.current.shift();
    if (!next) {
      setFlight(null);
      return;
    }

    if (reducedMotion) {
      let at = next.to;
      while (queueRef.current.length) {
        at = queueRef.current.shift()!.to;
      }
      setTrail((t) => addJump(t, next.from, at));
      landedRef.current = at;
      setLandedAt(at);
      setFlight(null);
      return;
    }

    hoppingRef.current = true;
    const started = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / HOP_MS);
      setFlight({ from: next.from, to: next.to, t });
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      landedRef.current = next.to;
      setLandedAt(next.to);
      setTrail((t) => addJump(t, next.from, next.to));
      setFlight(null);
      hoppingRef.current = false;
      rafRef.current = null;
      pumpQueue.current();
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  // Enqueue one-space hops whenever the cue target moves.
  useEffect(() => {
    stopRaf();
    const wasHopping = hoppingRef.current;
    hoppingRef.current = false;

    // If interrupted mid-hop, keep whichever end we're closer to. (A flight
    // that already landed is not "mid-hop": its arc is in the trail already.)
    const mid = wasHopping ? flightRef.current : null;
    if (mid) {
      const keep = mid.t > 0.55 ? mid.to : mid.from;
      if (keep === mid.to) setTrail((t) => addJump(t, mid.from, mid.to));
      landedRef.current = keep;
      setLandedAt(keep);
      setFlight(null);
    }

    const from = landedRef.current;
    queueRef.current = [];
    if (Math.abs(from - targetHop) < 1e-9) return;

    const dir = targetHop > from ? 1 : -1;
    let at = from;
    while (Math.abs(at - targetHop) > 1e-9) {
      const nxt =
        dir > 0
          ? Math.min(targetHop, at + hopBy)
          : Math.max(targetHop, at - hopBy);
      if (Math.abs(nxt - at) < 1e-9) break;
      queueRef.current.push({ from: at, to: nxt });
      at = nxt;
    }
    pumpQueue.current();
  }, [targetHop, hopBy, reducedMotion]);

  useEffect(() => () => stopRaf(), []);

  const ticks = useMemo(() => {
    const out: number[] = [];
    for (let n = min; n <= max + 1e-9; n += step) out.push(n);
    return out;
  }, [min, max, step]);

  let frogX = xAt(landedAt);
  let frogDrawY = frogY;
  let squashX = 1;
  let squashY = 1;
  if (flight) {
    const p = hopPoint(xAt(flight.from), xAt(flight.to), frogY, flight.t);
    frogX = p.x;
    frogDrawY = p.y;
    const air = Math.sin(Math.PI * flight.t);
    // Stretch in the air; soft squash as it lands.
    squashX = 1 - air * 0.06 + (flight.t > 0.88 ? ((flight.t - 0.88) / 0.12) * 0.14 : 0);
    squashY = 1 + air * 0.12 - (flight.t > 0.88 ? ((flight.t - 0.88) / 0.12) * 0.16 : 0);
  }

  const drawnArcs: Array<{ from: number; to: number; progress: number }> =
    trail.map((j) => ({
      from: Math.min(j.from, j.to),
      to: Math.max(j.from, j.to),
      progress: 1,
    }));
  if (flight) {
    drawnArcs.push({
      from: Math.min(flight.from, flight.to),
      to: Math.max(flight.from, flight.to),
      progress: flight.t,
    });
  }

  const litValue = flight && flight.t > 0.72 ? flight.to : landedAt;

  return (
    <div className="mx-auto w-full max-w-2xl px-1 py-2">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="mx-auto h-auto w-full max-h-[min(50vh,14rem)]"
        role="img"
        aria-label={diagram.alt || "Number line"}
      >
        <line
          x1={PAD_X}
          y1={AXIS_Y}
          x2={WIDTH - PAD_X}
          y2={AXIS_Y}
          stroke="#0f172a"
          strokeWidth={3}
          strokeLinecap="round"
        />

        {drawnArcs.map((arc, i) => {
          const x0 = xAt(arc.from);
          const x1 = xAt(arc.to);
          const d = hopArcPath(x0, x1, frogY);
          return (
            <g key={`arc-${arc.from}-${arc.to}-${i}`}>
              <path
                d={d}
                fill="none"
                stroke="#ea580c"
                strokeWidth={3}
                strokeLinecap="round"
                strokeOpacity={0.35 + arc.progress * 0.55}
                pathLength={1}
                strokeDasharray={1}
                strokeDashoffset={1 - arc.progress}
              />
              {arc.progress > 0.95 ? (
                <circle
                  cx={x1}
                  cy={frogY}
                  r={4}
                  fill="#ea580c"
                  fillOpacity={0.85}
                />
              ) : null}
            </g>
          );
        })}

        {ticks.map((n) => {
          const x = xAt(n);
          const lit = Math.abs(n - litValue) < 1e-9;
          const showLabel =
            diagram.labels == null ||
            diagram.labels <= 1 ||
            n === min ||
            n === max ||
            Math.abs(
              (n - min) / (diagram.labels as number) -
                Math.round((n - min) / (diagram.labels as number)),
            ) < 1e-9;
          return (
            <g key={n}>
              <line
                x1={x}
                y1={AXIS_Y - 8}
                x2={x}
                y2={AXIS_Y + 8}
                stroke={lit ? "#2563eb" : "#334155"}
                strokeWidth={lit ? 3 : 2}
              />
              {showLabel ? (
                <text
                  x={x}
                  y={AXIS_Y + 28}
                  textAnchor="middle"
                  fontSize={lit ? 16 : 14}
                  fontWeight={lit ? 700 : 400}
                  fontFamily="system-ui,sans-serif"
                  fill={lit ? "#1d4ed8" : "#0f172a"}
                >
                  {n}
                </text>
              ) : null}
            </g>
          );
        })}

        {(!flight || flight.t > 0.85) && (
          <>
            <rect
              x={xAt(litValue) - 14}
              y={AXIS_Y + 14}
              width={28}
              height={22}
              rx={4}
              fill="#2563eb"
              opacity={!flight || flight.t > 0.92 ? 1 : 0.55}
            />
            <text
              x={xAt(litValue)}
              y={AXIS_Y + 29}
              textAnchor="middle"
              fontSize={14}
              fontWeight={700}
              fill="#fff"
            >
              {litValue}
            </text>
          </>
        )}

        <ellipse
          cx={frogX}
          cy={AXIS_Y - 2}
          rx={14 * squashX}
          ry={4}
          fill="#86efac"
          opacity={
            0.3 +
            (flight ? 0.2 * (1 - Math.sin(Math.PI * flight.t)) : 0.25)
          }
        />

        <g transform={`translate(${frogX} ${frogDrawY}) scale(${squashX} ${squashY})`}>
          <circle cx={0} cy={0} r={16} fill="#dcfce7" fillOpacity={0.9} />
          <text
            x={0}
            y={5}
            textAnchor="middle"
            fontSize={26}
            style={{ userSelect: "none" }}
          >
            🐸
          </text>
        </g>
      </svg>
    </div>
  );
}
