import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { MathDiagramBalance } from "@/utils/mathDiagram";
import type { MathDiagramCueState } from "@/utils/mathCues";

function tipFromSides(
  left: string | number | null | undefined,
  right: string | number | null | undefined,
): -1 | 0 | 1 {
  const ln = typeof left === "number" ? left : Number(String(left ?? "").trim());
  const rn =
    typeof right === "number" ? right : Number(String(right ?? "").trim());
  if (!Number.isFinite(ln) || !Number.isFinite(rn)) return 0;
  if (ln < rn) return 1;
  if (ln > rn) return -1;
  return 0;
}

/**
 * Live balance: triangle stand stays put; beam + pans tilt smoothly (T9).
 */
export function BalanceLive({
  diagram,
  cueState,
  reducedMotion = false,
}: {
  diagram: MathDiagramBalance;
  cueState?: MathDiagramCueState | null;
  reducedMotion?: boolean;
}) {
  const left = cueState?.left ?? diagram.left ?? "";
  const right = cueState?.right ?? diagram.right ?? "";
  const tipTarget =
    cueState?.tip === -1 || cueState?.tip === 0 || cueState?.tip === 1
      ? cueState.tip
      : diagram.tip === -1 || diagram.tip === 0 || diagram.tip === 1
        ? diagram.tip
        : tipFromSides(left, right);

  const [tip, setTip] = useState<-1 | 0 | 1>(tipTarget);

  useEffect(() => {
    if (reducedMotion) {
      setTip(tipTarget);
      return;
    }
    const id = window.setTimeout(() => setTip(tipTarget), 30);
    return () => window.clearTimeout(id);
  }, [tipTarget, reducedMotion]);

  const angle = tip < 0 ? -12 : tip > 0 ? 12 : 0;
  const cx = 170;
  const beamY = 70;

  return (
    <div className="mx-auto w-full max-w-md overflow-visible px-2 py-2">
      <svg
        viewBox="0 0 340 200"
        role="img"
        aria-label={diagram.alt || "A balance scale"}
        className="mx-auto h-auto w-full"
      >
        <polygon points={`${cx},78 ${cx - 28},160 ${cx + 28},160`} fill="#64748b" />
        <rect x={cx - 36} y={158} width={72} height={10} rx={3} fill="#334155" />
        <g
          className={cn(!reducedMotion && "origin-center")}
          style={{
            transformOrigin: `${cx}px ${beamY}px`,
            transform: `rotate(${angle}deg)`,
            transition: reducedMotion ? undefined : "transform 500ms ease-out",
          }}
        >
          <line
            x1={40}
            y1={beamY}
            x2={300}
            y2={beamY}
            stroke="#0f172a"
            strokeWidth={6}
            strokeLinecap="round"
          />
          <line x1={70} y1={beamY} x2={70} y2={110} stroke="#475569" strokeWidth={2} />
          <line x1={55} y1={beamY} x2={70} y2={110} stroke="#475569" strokeWidth={1.5} />
          <line x1={85} y1={beamY} x2={70} y2={110} stroke="#475569" strokeWidth={1.5} />
          <ellipse
            cx={70}
            cy={118}
            rx={36}
            ry={10}
            fill="#fef3c7"
            stroke="#b45309"
            strokeWidth={2}
          />
          <text
            x={70}
            y={122}
            textAnchor="middle"
            fontSize={15}
            fontWeight={700}
            fill="#92400e"
          >
            {String(left)}
          </text>
          <line x1={270} y1={beamY} x2={270} y2={110} stroke="#475569" strokeWidth={2} />
          <line x1={255} y1={beamY} x2={270} y2={110} stroke="#475569" strokeWidth={1.5} />
          <line x1={285} y1={beamY} x2={270} y2={110} stroke="#475569" strokeWidth={1.5} />
          <ellipse
            cx={270}
            cy={118}
            rx={36}
            ry={10}
            fill="#dbeafe"
            stroke="#1d4ed8"
            strokeWidth={2}
          />
          <text
            x={270}
            y={122}
            textAnchor="middle"
            fontSize={15}
            fontWeight={700}
            fill="#1e3a8a"
          >
            {String(right)}
          </text>
        </g>
      </svg>
    </div>
  );
}
