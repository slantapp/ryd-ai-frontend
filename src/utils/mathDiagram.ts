/** Curriculum diagram payloads for maths display / question cards. */

import {
  FILE3_KINDS,
  buildFile3Svg,
  file3ToDataUrl,
  motionAttr,
  type File3CueOpts,
} from "./mathDiagramKinds";

export type MathDiagramSvg = {
  kind: "svg";
  svg: string;
  alt: string;
};

export type MathDiagramNumberLine = {
  kind: "number_line";
  min: number;
  max: number;
  step?: number;
  labels?: number;
  marks?: Array<{ at: number; label?: string; color?: string }>;
  jumps?: Array<{ from: number; to: number; label?: string }>;
  /** Start position for frog / hop animations (default min). */
  frog?: number;
  alt?: string;
  count_along?: boolean;
};

export type MathDiagramTenFrame = {
  kind: "ten_frame";
  frames?: 1 | 2;
  filled: number;
  color?: string;
  alt?: string;
  count_along?: boolean;
};

export type MathDiagramClock = {
  kind: "clock";
  hour: number;
  minute: number;
  show_numbers?: boolean;
  alt?: string;
};

export type MathDiagramCountRow = {
  kind: "count_row";
  item?: string;
  /** Total items. Optional when `groups`×`per_group` or `rows`×`cols` is given. */
  count?: number;
  groups?: number | number[];
  per_group?: number;
  /** Two-row compare (match) or grid: number of rows, or array of `{ item, count }`. */
  rows?: number | Array<{ item?: string; count?: number }>;
  cols?: number;
  alt?: string;
  count_along?: boolean;
};

/** Resolve count_row total from count, groups×per_group, or rows×cols. */
export function resolveCountRowCount(d: {
  count?: unknown;
  groups?: unknown;
  per_group?: unknown;
  rows?: unknown;
  cols?: unknown;
}): number | null {
  if (typeof d.count === "number" && Number.isFinite(d.count)) {
    return Math.max(0, Math.trunc(d.count));
  }
  if (
    typeof d.groups === "number" &&
    typeof d.per_group === "number" &&
    Number.isFinite(d.groups) &&
    Number.isFinite(d.per_group)
  ) {
    return Math.max(0, Math.trunc(d.groups) * Math.trunc(d.per_group));
  }
  if (
    typeof d.rows === "number" &&
    typeof d.cols === "number" &&
    Number.isFinite(d.rows) &&
    Number.isFinite(d.cols)
  ) {
    return Math.max(0, Math.trunc(d.rows) * Math.trunc(d.cols));
  }
  return null;
}

export type MathDiagramBalance = {
  kind: "balance";
  left?: number | string;
  right?: number | string;
  /** -1 left heavy, 0 level, 1 right heavy */
  tip?: -1 | 0 | 1;
  alt?: string;
};

export type MathDiagramBaseTen = {
  kind: "base_ten";
  tens?: number;
  ones?: number;
  alt?: string;
};

export type MathDiagram = MathDiagramSvg | MathDiagramNumberLine | MathDiagramTenFrame | MathDiagramClock | MathDiagramCountRow | MathDiagramBalance | MathDiagramBaseTen | {
  kind: string;
  alt?: string;
  svg?: string;
  count_along?: boolean;
  [key: string]: unknown;
};

export function isMathDiagram(value: unknown): value is MathDiagram {
  return (
    !!value &&
    typeof value === "object" &&
    typeof (value as MathDiagram).kind === "string"
  );
}

/** Safe data-URL for an authored SVG string (no script execution via <img>). */
export function svgToDataUrl(svg: string): string {
  const trimmed = svg.trim();
  const withNs = /xmlns=/.test(trimmed)
    ? trimmed
    : trimmed.replace(
        /^<svg\b/i,
        '<svg xmlns="http://www.w3.org/2000/svg"',
      );
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(withNs)}`;
}

/** Build a simple number-line SVG from structured data. */
export function buildNumberLineSvg(
  d: MathDiagramNumberLine,
  opts?: {
    /** When set, only draw hops up to this position (cue-driven). */
    hopTo?: number | null;
    /** Use progressive frog instead of static marks/jumps. */
    cueDriven?: boolean;
  },
): string {
  const min = Number(d.min);
  const max = Number(d.max);
  const step = d.step && d.step > 0 ? d.step : 1;
  const width = 440;
  const height = 120;
  // Extra side padding so the frog on min/max is not clipped.
  const padX = 40;
  const axisY = 62;
  const usable = width - padX * 2;
  const span = Math.max(max - min, step);
  const xAt = (n: number) => padX + ((n - min) / span) * usable;
  const frogStart = d.frog != null ? Number(d.frog) : min;
  const cueDriven = opts?.cueDriven === true;
  const hopTo =
    opts?.hopTo != null ? Number(opts.hopTo) : cueDriven ? frogStart : null;

  const ticks: string[] = [];
  for (let n = min; n <= max + 1e-9; n += step) {
    const x = xAt(n);
    const showLabel =
      d.labels == null || d.labels <= 1
        ? true
        : Math.abs((n - min) / d.labels - Math.round((n - min) / d.labels)) <
          1e-9 ||
          n === min ||
          n === max;
    const lit = hopTo != null && Math.abs(n - hopTo) < 1e-9;
    ticks.push(
      `<line x1="${x}" y1="${axisY - 8}" x2="${x}" y2="${axisY + 8}" stroke="${lit ? "#2563eb" : "#334155"}" stroke-width="${lit ? 3 : 2}"/>`,
    );
    if (showLabel) {
      ticks.push(
        `<text x="${x}" y="${axisY + 28}" text-anchor="middle" font-size="${lit ? 16 : 14}" font-weight="${lit ? 700 : 400}" font-family="system-ui,sans-serif" fill="${lit ? "#1d4ed8" : "#0f172a"}">${n}</text>`,
      );
    }
  }

  let marks = "";
  let jumps = "";

  if (cueDriven) {
    const frogAt = hopTo ?? frogStart;
    // Draw completed hop arcs from start → frogAt with gradient coloring
    let hopCount = 0;
    for (let n = frogStart; n < frogAt - 1e-9; n += step) {
      hopCount++;
      const x1 = xAt(n);
      const x2 = xAt(n + step);
      const mid = (x1 + x2) / 2;
      // Arcs get progressively more saturated/visible
      const opacity = 0.4 + (hopCount / Math.max(1, (frogAt - frogStart) / step)) * 0.6;
      jumps +=
        `<path d="M ${x1} ${axisY - 12} Q ${mid} ${axisY - 42} ${x2} ${axisY - 12}" fill="none" stroke="#ea580c" stroke-width="3" stroke-opacity="${opacity.toFixed(2)}" stroke-linecap="round"/>` +
        `<circle cx="${x2}" cy="${axisY - 12}" r="4" fill="#ea580c" fill-opacity="${opacity.toFixed(2)}"/>`;
    }
    const fx = xAt(frogAt);
    // Frog with shadow/glow effect
    marks =
      `<circle cx="${fx}" cy="${axisY - 18}" r="16" fill="#dcfce7" fill-opacity="0.8"/>` +
      `<text x="${fx}" y="${axisY - 14}" text-anchor="middle" font-size="26">🐸</text>` +
      // Highlight the number where frog landed
      `<rect x="${fx - 14}" y="${axisY + 14}" width="28" height="22" rx="4" fill="#2563eb"/>` +
      `<text x="${fx}" y="${axisY + 29}" text-anchor="middle" font-size="14" font-weight="700" fill="#fff">${frogAt}</text>`;
  } else {
    marks = (d.marks ?? [])
      .map((m) => {
        const x = xAt(Number(m.at));
        const color = m.color || "#2563eb";
        const label = m.label ? escapeXml(String(m.label)) : "";
        return (
          `<circle cx="${x}" cy="${axisY}" r="8" fill="${color}"/>` +
          (label
            ? `<text x="${x}" y="${axisY - 16}" text-anchor="middle" font-size="18">${label}</text>`
            : "")
        );
      })
      .join("");

    jumps = (d.jumps ?? [])
      .map((j) => {
        const x1 = xAt(Number(j.from));
        const x2 = xAt(Number(j.to));
        const mid = (x1 + x2) / 2;
        const lift = 28;
        const label = j.label ? escapeXml(String(j.label)) : "";
        return (
          `<path d="M ${x1} ${axisY - 10} Q ${mid} ${axisY - 10 - lift} ${x2} ${axisY - 10}" fill="none" stroke="#ea580c" stroke-width="2.5"/>` +
          `<polygon points="${x2 - 6},${axisY - 16} ${x2},${axisY - 8} ${x2 - 6},${axisY - 4}" fill="#ea580c"/>` +
          (label
            ? `<text x="${mid}" y="${axisY - 10 - lift - 4}" text-anchor="middle" font-size="12" fill="#c2410c">${label}</text>`
            : "")
        );
      })
      .join("");
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    `<line x1="${padX}" y1="${axisY}" x2="${width - padX}" y2="${axisY}" stroke="#0f172a" stroke-width="3" stroke-linecap="round"/>` +
    ticks.join("") +
    jumps +
    marks +
    `</svg>`
  );
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Ten frame(s) with filled counters (Part 3 / mockup 2). */
export function buildTenFrameSvg(
  d: MathDiagramTenFrame,
  opts?: {
    fillOverride?: number | null;
    /** Previous fill: counters above it pop in (live diagrams). */
    prevFill?: number | null;
    /**
     * F2: counters already in the frame before she counts on. Counters above
     * this are drawn in a second colour so the new ones show.
     */
    startFilled?: number | null;
  },
): string {
  const frames = d.frames === 2 ? 2 : 1;
  const filled =
    opts?.fillOverride != null ? Math.max(0, opts.fillOverride) : Number(d.filled) || 0;
  const color = d.color || "#dc2626";
  const addedColor = "#2563eb";
  const startFilled =
    opts?.startFilled != null && opts.startFilled > 0 ? opts.startFilled : null;
  const prevFill = opts?.prevFill;
  const cell = 36;
  const gap = 6;
  const pad = 12;
  const frameW = cell * 5 + gap * 4;
  const frameH = cell * 2 + gap;
  const width = pad * 2 + frames * frameW + (frames > 1 ? 16 : 0);
  const height = pad * 2 + frameH + 8;

  const cells: string[] = [];
  for (let f = 0; f < frames; f++) {
    const ox = pad + f * (frameW + 16);
    const oy = pad;
    cells.push(
      `<rect x="${ox - 4}" y="${oy - 4}" width="${frameW + 8}" height="${frameH + 8}" rx="8" fill="#fff" stroke="#334155" stroke-width="3"/>`,
    );
    for (let i = 0; i < 10; i++) {
      const col = i % 5;
      const row = Math.floor(i / 5);
      const cx = ox + col * (cell + gap) + cell / 2;
      const cy = oy + row * (cell + gap) + cell / 2;
      const idx = f * 10 + i;
      cells.push(
        `<rect x="${cx - cell / 2}" y="${cy - cell / 2}" width="${cell}" height="${cell}" rx="6" fill="#f8fafc" stroke="#94a3b8" stroke-width="1.5"/>`,
      );
      if (idx < filled) {
        const fill = startFilled != null && idx >= startFilled ? addedColor : color;
        const isNew = prevFill != null && idx >= prevFill;
        cells.push(
          `<circle cx="${cx}" cy="${cy}" r="${cell / 2 - 6}" fill="${fill}"${
            isNew ? motionAttr("mdm-pop", { delay: `${(idx - prevFill) * 120}ms` }) : ""
          }/>`,
        );
      }
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    cells.join("") +
    `</svg>`
  );
}

/** Parse "h:mm" into hour/minute. */
export function parseClockTime(
  value: string | null | undefined,
): { hour: number; minute: number } | null {
  if (!value) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  return { hour: Number(m[1]), minute: Number(m[2]) };
}

/** Analogue clock face with optional passed-time shading (mockup 2, scene 4). */
export function buildClockSvg(
  d: MathDiagramClock,
  opts?: { timeOverride?: string | null; showPassedTime?: boolean },
): string {
  let hour = Number(d.hour) || 0;
  let minute = Number(d.minute) || 0;
  if (opts?.timeOverride) {
    const parsed = parseClockTime(opts.timeOverride);
    if (parsed) {
      hour = parsed.hour;
      minute = parsed.minute;
    }
  }
  const size = 220;
  const cx = size / 2;
  const cy = size / 2;
  const r = 92;
  const hourAngle = ((hour % 12) + minute / 60) * 30 - 90;
  const minuteAngle = minute * 6 - 90;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const hx = cx + Math.cos(rad(hourAngle)) * (r * 0.5);
  const hy = cy + Math.sin(rad(hourAngle)) * (r * 0.5);
  const mx = cx + Math.cos(rad(minuteAngle)) * (r * 0.72);
  const my = cy + Math.sin(rad(minuteAngle)) * (r * 0.72);

  // Passed time wedge (from 12 o'clock to current minute position)
  let passedWedge = "";
  if (minute > 0 || hour > 0) {
    const startAngle = -90; // 12 o'clock
    const endAngle = minuteAngle;
    const sweepAngle = endAngle - startAngle;
    const largeArc = Math.abs(sweepAngle) > 180 ? 1 : 0;
    const sweepDir = sweepAngle >= 0 ? 1 : 0;
    const x1 = cx + Math.cos(rad(startAngle)) * (r - 16);
    const y1 = cy + Math.sin(rad(startAngle)) * (r - 16);
    const x2 = cx + Math.cos(rad(endAngle)) * (r - 16);
    const y2 = cy + Math.sin(rad(endAngle)) * (r - 16);
    // Draw a wedge from center to arc
    passedWedge = `<path d="M ${cx} ${cy} L ${x1} ${y1} A ${r - 16} ${r - 16} 0 ${largeArc} ${sweepDir} ${x2} ${y2} Z" fill="#dbeafe" fill-opacity="0.6"/>`;
  }

  const ticks: string[] = [];
  for (let i = 0; i < 60; i++) {
    const a = rad(i * 6 - 90);
    const outer = r - 2;
    const inner = i % 5 === 0 ? r - 14 : r - 8;
    // Highlight passed tick marks
    const tickMinute = i;
    const isPassed = minute > 0 && tickMinute <= minute;
    ticks.push(
      `<line x1="${cx + Math.cos(a) * inner}" y1="${cy + Math.sin(a) * inner}" x2="${cx + Math.cos(a) * outer}" y2="${cy + Math.sin(a) * outer}" stroke="${isPassed && i % 5 === 0 ? "#2563eb" : "#0f172a"}" stroke-width="${i % 5 === 0 ? 3 : 1.5}"/>`,
    );
  }

  const nums: string[] = [];
  if (d.show_numbers !== false) {
    for (let n = 1; n <= 12; n++) {
      const a = rad(n * 30 - 90);
      const tx = cx + Math.cos(a) * (r - 28);
      const ty = cy + Math.sin(a) * (r - 28);
      // Highlight passed hours
      const hourNum = n;
      const isPassed = hour >= hourNum || (hour === 0 && n === 12 && minute > 0);
      nums.push(
        `<text x="${tx}" y="${ty + 5}" text-anchor="middle" font-size="16" font-family="system-ui,sans-serif" font-weight="700" fill="${isPassed ? "#1d4ed8" : "#0f172a"}">${n}</text>`,
      );
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" role="img">` +
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" stroke="#0f172a" stroke-width="4"/>` +
    passedWedge +
    ticks.join("") +
    nums.join("") +
    `<line x1="${cx}" y1="${cy}" x2="${hx}" y2="${hy}" stroke="#0f172a" stroke-width="5" stroke-linecap="round"/>` +
    `<line x1="${cx}" y1="${cy}" x2="${mx}" y2="${my}" stroke="#dc2626" stroke-width="3.5" stroke-linecap="round"/>` +
    `<circle cx="${cx}" cy="${cy}" r="5" fill="#0f172a"/>` +
    `</svg>`
  );
}

/** Row of emoji / items for counting along (mockup 1, scene 1). */
export function buildCountRowSvg(
  d: MathDiagramCountRow,
  opts?: { highlight?: number | null; total?: boolean; takeAway?: number | null },
): string {
  const resolved = resolveCountRowCount(d);
  const count = Math.max(0, Math.min(20, resolved ?? 0));
  const item = d.item || "🍎";
  const highlight = opts?.highlight ?? null;
  const showTotal = opts?.total === true;
  const takeAway = Math.max(0, Number(opts?.takeAway ?? 0) || 0);
  // Original sizing: ~56px cells, room for badges + 1.25× grow from bottom.
  const gapFactor = 1.55;
  const cell = Math.min(56, Math.max(36, Math.floor(360 / Math.max(count, 1))));
  const pitch = cell * gapFactor;
  const width = Math.max(160, count * pitch + 40);
  const height = showTotal ? 130 : 112;
  const baselineY = 88;
  const parts: string[] = [];

  for (let i = 1; i <= count; i++) {
    const x = 20 + (i - 0.5) * pitch;
    const removed = takeAway > 0 && i > count - takeAway;
    const active =
      !showTotal && !removed && highlight != null && i === highlight;
    const counted =
      !removed && (showTotal || (highlight != null && i <= highlight));
    const faded =
      !removed && !showTotal && (highlight == null || i > highlight);
    const scale = active ? 1.25 : 1;
    const opacity = removed ? 0.2 : faded ? 0.35 : 1;

    if (removed) {
      parts.push(
        `<g transform="translate(${x} ${baselineY})" opacity="0.45">` +
          `<rect x="${-cell / 2}" y="${-cell}" width="${cell}" height="${cell}" fill="none" stroke="#94a3b8" stroke-width="2" stroke-dasharray="4 3" rx="8"/>` +
          `</g>`,
      );
      continue;
    }

    const badge = counted
      ? `<g transform="translate(${x} ${baselineY - cell - 14})">` +
        `<circle cx="0" cy="0" r="12" fill="${active ? "#f59e0b" : "#fbbf24"}"/>` +
        `<text text-anchor="middle" dominant-baseline="central" font-size="13" font-weight="800" fill="#fff">${i}</text>` +
        `</g>`
      : "";

    parts.push(
      badge +
        `<g transform="translate(${x} ${baselineY}) scale(${scale})" opacity="${opacity}">` +
        (active
          ? `<circle cx="0" cy="${-cell / 2}" r="${cell / 2 + 2}" fill="#fef3c7"/>`
          : "") +
        `<text x="0" y="${-cell / 2}" text-anchor="middle" dominant-baseline="central" font-size="36">${escapeXml(item)}</text>` +
        (counted
          ? `<circle cx="0" cy="${-cell / 2}" r="${cell / 2}" fill="none" stroke="${active ? "#f59e0b" : "#eab308"}" stroke-width="${active ? 4 : 3}"/>`
          : "") +
        `</g>`,
    );
  }
  if (showTotal) {
    const totalX = width / 2;
    parts.push(
      `<rect x="${totalX - 40}" y="${height - 28}" width="80" height="26" rx="13" fill="#0f172a"/>` +
        `<text x="${totalX}" y="${height - 11}" text-anchor="middle" font-size="18" font-weight="800" fill="#fff">Total: ${count - takeAway}</text>`,
    );
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img" overflow="visible">` +
    parts.join("") +
    `</svg>`
  );
}

function resolveBalanceTip(
  tip: unknown,
  left: unknown,
  right: unknown,
): number {
  if (tip === -1 || tip === 0 || tip === 1) return tip as number;
  const ln = typeof left === "number" ? left : Number(String(left ?? "").trim());
  const rn =
    typeof right === "number" ? right : Number(String(right ?? "").trim());
  if (Number.isFinite(ln) && Number.isFinite(rn)) {
    if (ln < rn) return 1;
    if (ln > rn) return -1;
    return 0;
  }
  return 0;
}

/** Balance scale with triangle stand and hanging pans. */
export function buildBalanceSvg(
  d: MathDiagramBalance,
  opts?: {
    tip?: -1 | 0 | 1 | null;
    left?: string | number | null;
    right?: string | number | null;
  },
): string {
  const left = opts?.left ?? d.left ?? "";
  const right = opts?.right ?? d.right ?? "";
  const tip = resolveBalanceTip(opts?.tip ?? d.tip, left, right);
  const angle = tip < 0 ? -10 : tip > 0 ? 10 : 0;
  const width = 340;
  const height = 200;
  const cx = 170;
  const beamY = 70;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    // Triangle stand
    `<polygon points="${cx},78 ${cx - 28},160 ${cx + 28},160" fill="#64748b"/>` +
    `<rect x="${cx - 36}" y="158" width="72" height="10" rx="3" fill="#334155"/>` +
    `<g transform="rotate(${angle} ${cx} ${beamY})">` +
    `<line x1="40" y1="${beamY}" x2="300" y2="${beamY}" stroke="#0f172a" stroke-width="6" stroke-linecap="round"/>` +
    // Left pan hanging
    `<line x1="70" y1="${beamY}" x2="70" y2="110" stroke="#475569" stroke-width="2"/>` +
    `<line x1="55" y1="${beamY}" x2="70" y2="110" stroke="#475569" stroke-width="1.5"/>` +
    `<line x1="85" y1="${beamY}" x2="70" y2="110" stroke="#475569" stroke-width="1.5"/>` +
    `<ellipse cx="70" cy="118" rx="36" ry="10" fill="#fef3c7" stroke="#b45309" stroke-width="2"/>` +
    `<text x="70" y="122" text-anchor="middle" font-size="15" font-weight="700" fill="#92400e">${escapeXml(String(left))}</text>` +
    // Right pan hanging
    `<line x1="270" y1="${beamY}" x2="270" y2="110" stroke="#475569" stroke-width="2"/>` +
    `<line x1="255" y1="${beamY}" x2="270" y2="110" stroke="#475569" stroke-width="1.5"/>` +
    `<line x1="285" y1="${beamY}" x2="270" y2="110" stroke="#475569" stroke-width="1.5"/>` +
    `<ellipse cx="270" cy="118" rx="36" ry="10" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2"/>` +
    `<text x="270" y="122" text-anchor="middle" font-size="15" font-weight="700" fill="#1e3a8a">${escapeXml(String(right))}</text>` +
    `</g></svg>`
  );
}

/** Tens rods (drawn as ten joined cubes) + ones cubes. */
export function buildBaseTenSvg(
  d: MathDiagramBaseTen,
  opts?: { tens?: number | null; ones?: number | null },
  /** Previous state: on a group, ten loose cubes slide into the rod one by one (F3). */
  prev?: { tens?: number | null; ones?: number | null } | null,
): string {
  const clampTens = (v: unknown) => Math.max(0, Math.min(9, Math.trunc(Number(v ?? 0) || 0)));
  const clampOnes = (v: unknown) => Math.max(0, Math.min(20, Math.trunc(Number(v ?? 0) || 0)));
  const tens = clampTens(opts?.tens ?? d.tens);
  const ones = clampOnes(opts?.ones ?? d.ones);
  const cube = 16;
  const rodGap = 10;
  const top = 16;
  // Reserve rod space for every ten this screen can make, so nothing shifts.
  const rodSlots = Math.min(
    9,
    Math.max(
      tens,
      clampTens(d.tens) + Math.floor(clampOnes(d.ones) / 10),
      prev ? clampTens(prev.tens) : 0,
    ),
  );
  const rodX = (t: number) => 12 + t * (cube + rodGap);
  const onesX = 12 + rodSlots * (cube + rodGap) + 8;
  const loose = (o: number) => ({
    x: onesX + (o % 5) * (cube + 4),
    y: top + Math.floor(o / 5) * (cube + 4),
  });

  const prevTens = prev ? clampTens(prev.tens ?? d.tens) : tens;
  const prevOnes = prev ? clampOnes(prev.ones ?? d.ones) : ones;
  const newRods = prev && tens > prevTens && prevOnes - ones === (tens - prevTens) * 10
    ? tens - prevTens
    : 0;
  const STAGGER = 100;
  const SLIDE = 350;
  const rodsDoneMs = newRods > 0 ? (newRods * 10 - 1) * STAGGER + SLIDE : 0;

  const parts: string[] = [];
  for (let t = 0; t < tens; t++) {
    const isNewRod = newRods > 0 && t >= prevTens;
    for (let i = 0; i < 10; i++) {
      const x = rodX(t);
      const y = top + i * cube;
      let motion = "";
      if (isNewRod) {
        const n = (t - prevTens) * 10 + i;
        const from = loose(n);
        motion = motionAttr("mdm-slide", {
          dx: `${from.x - x}px`,
          dy: `${from.y - y}px`,
          dur: `${SLIDE}ms`,
          delay: `${n * STAGGER}ms`,
          "from-opacity": 1,
        });
      }
      parts.push(
        `<rect x="${x}" y="${y}" width="${cube}" height="${cube}" fill="#ea580c" stroke="#9a3412" stroke-width="1"${motion}/>`,
      );
    }
    if (isNewRod) {
      // Rod outline appears as the cubes arrive, then flashes once: "one ten".
      parts.push(
        `<rect x="${rodX(t) - 3}" y="${top - 3}" width="${cube + 6}" height="${cube * 10 + 6}" rx="4" fill="none" stroke="#f59e0b" stroke-width="3"${motionAttr("mdm-flash", { delay: `${rodsDoneMs}ms` })}/>`,
      );
    }
  }
  for (let o = 0; o < ones; o++) {
    const { x, y } = loose(o);
    let motion = "";
    if (newRods > 0) {
      const from = loose(o + newRods * 10);
      if (from.x !== x || from.y !== y) {
        motion = motionAttr("mdm-slide", {
          dx: `${from.x - x}px`,
          dy: `${from.y - y}px`,
          dur: "400ms",
          delay: `${rodsDoneMs + 300}ms`,
          "from-opacity": 1,
        });
      }
    }
    parts.push(
      `<rect x="${x}" y="${y}" width="${cube}" height="${cube}" rx="2" fill="#fbbf24" stroke="#b45309" stroke-width="1.5"${motion}/>`,
    );
  }
  const maxOnes = Math.max(ones, prevOnes, clampOnes(d.ones));
  const width = Math.max(180, onesX + Math.min(Math.max(maxOnes, 1), 5) * (cube + 4) + 24);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 190" role="img">` +
    parts.join("") +
    `</svg>`
  );
}

export function diagramAlt(diagram: MathDiagram): string {
  if (typeof diagram.alt === "string" && diagram.alt.trim()) {
    return diagram.alt.trim();
  }
  if (diagram.kind === "number_line") {
    const d = diagram as MathDiagramNumberLine;
    return `A number line from ${d.min} to ${d.max}`;
  }
  if (diagram.kind === "ten_frame") {
    const d = diagram as MathDiagramTenFrame;
    return `A ten frame with ${d.filled} filled`;
  }
  if (diagram.kind === "clock") {
    const d = diagram as MathDiagramClock;
    return `A clock showing ${d.hour}:${String(d.minute).padStart(2, "0")}`;
  }
  if (diagram.kind === "count_row") {
    const d = diagram as MathDiagramCountRow;
    const n = resolveCountRowCount(d) ?? 0;
    return `A row of ${n} items`;
  }
  if (diagram.kind === "balance") {
    return "A balance scale";
  }
  if (diagram.kind === "base_ten") {
    const d = diagram as MathDiagramBaseTen;
    return `Base-ten blocks: ${d.tens ?? 0} tens and ${d.ones ?? 0} ones`;
  }
  if ((FILE3_KINDS as readonly string[]).includes(diagram.kind)) {
    return diagram.alt?.trim() || `A ${diagram.kind.replace(/_/g, " ")} diagram`;
  }
  return "Maths diagram";
}

export function diagramToDataUrl(
  diagram: MathDiagram,
  cue?: {
    fill?: number | null;
    highlight?: number | null;
    total?: boolean;
    takeAway?: number | null;
    time?: string | null;
    hopTo?: number | null;
    cueDriven?: boolean;
    tip?: -1 | 0 | 1 | null;
    left?: string | number | null;
    right?: string | number | null;
    tens?: number | null;
    ones?: number | null;
    litCells?: number[] | null;
    show?: number | null;
    core?: boolean | null;
    deal?: number | null;
    split?: number | null;
    shade?: number | null;
    step?: number | null;
    tally?: number | null;
    grow?: [number, number] | null;
    rowCounts?: number[] | null;
    fold?: boolean | null;
    litSides?: number[] | null;
    joined?: boolean | null;
    matched?: boolean | null;
  },
): string | null {
  if (diagram.kind === "svg" && typeof diagram.svg === "string") {
    return svgToDataUrl(diagram.svg);
  }
  if (diagram.kind === "number_line") {
    return svgToDataUrl(
      buildNumberLineSvg(diagram as MathDiagramNumberLine, {
        hopTo: cue?.hopTo,
        cueDriven: cue?.cueDriven,
      }),
    );
  }
  if (diagram.kind === "ten_frame") {
    return svgToDataUrl(
      buildTenFrameSvg(diagram as MathDiagramTenFrame, {
        fillOverride: cue?.fill,
      }),
    );
  }
  if (diagram.kind === "clock") {
    return svgToDataUrl(
      buildClockSvg(diagram as MathDiagramClock, { timeOverride: cue?.time }),
    );
  }
  if (diagram.kind === "count_row") {
    return svgToDataUrl(
      buildCountRowSvg(diagram as MathDiagramCountRow, {
        highlight: cue?.highlight,
        total: cue?.total,
        takeAway: cue?.takeAway,
      }),
    );
  }
  if (diagram.kind === "balance") {
    return svgToDataUrl(
      buildBalanceSvg(diagram as MathDiagramBalance, {
        tip: cue?.tip,
        left: cue?.left,
        right: cue?.right,
      }),
    );
  }
  if (diagram.kind === "base_ten") {
    return svgToDataUrl(
      buildBaseTenSvg(diagram as MathDiagramBaseTen, {
        tens: cue?.tens,
        ones: cue?.ones,
      }),
    );
  }
  if ((FILE3_KINDS as readonly string[]).includes(diagram.kind)) {
    const file3Cue: File3CueOpts = {
      fill: cue?.fill,
      highlight: cue?.highlight,
      total: cue?.total,
      litCells: cue?.litCells,
      litSides: cue?.litSides,
      show: cue?.show,
      core: cue?.core,
      deal: cue?.deal,
      split: cue?.split,
      shade: cue?.shade,
      step: cue?.step,
      tally: cue?.tally ?? cue?.fill ?? cue?.highlight,
      grow: cue?.grow,
      rowCounts: cue?.rowCounts,
      fold: cue?.fold,
      cueDriven: cue?.cueDriven === true,
    };
    return file3ToDataUrl(
      diagram.kind,
      diagram as unknown as Record<string, unknown>,
      file3Cue,
    );
  }
  const fallbackSvg =
    "svg" in diagram && typeof diagram.svg === "string" ? diagram.svg : null;
  if (fallbackSvg?.trim()) {
    return svgToDataUrl(fallbackSvg);
  }
  return null;
}

/** Kinds drawn as inline, animated SVG when a screen's cues drive them. */
export const LIVE_SVG_KINDS: readonly string[] = [
  "ten_frame",
  "base_ten",
  ...FILE3_KINDS,
];

type LiveCue = Parameters<typeof diagramToDataUrl>[1];

function file3OptsFromCue(cue: NonNullable<LiveCue>): File3CueOpts {
  return {
    fill: cue.fill,
    highlight: cue.highlight,
    total: cue.total,
    litCells: cue.litCells,
    litSides: cue.litSides,
    show: cue.show,
    core: cue.core,
    deal: cue.deal,
    split: cue.split,
    shade: cue.shade,
    step: cue.step,
    tally: cue.tally ?? cue.fill ?? cue.highlight,
    grow: cue.grow,
    rowCounts: cue.rowCounts,
    fold: cue.fold,
    cueDriven: cue.cueDriven === true,
  };
}

/**
 * SVG markup for a cue-driven diagram, animating what changed since `prev`
 * (model step 6: render(state) + animate(from, to)). Only our own builders
 * produce this markup — every authored string goes through escapeXml — so it
 * is safe to inline. Returns null for kinds that are not drawn live.
 */
export function diagramToLiveSvg(
  diagram: MathDiagram,
  cue: NonNullable<LiveCue>,
  prev?: LiveCue | null,
): string | null {
  if (diagram.kind === "ten_frame") {
    const d = diagram as MathDiagramTenFrame;
    const authored = Math.trunc(Number(d.filled) || 0);
    return buildTenFrameSvg(d, {
      fillOverride: cue.fill ?? (cue.cueDriven ? 0 : null),
      prevFill: prev ? (prev.fill ?? 0) : null,
      // F2: without count_along, `filled` dots are there before she counts on.
      startFilled:
        cue.cueDriven && d.count_along !== true && authored > 0 ? authored : null,
    });
  }
  if (diagram.kind === "base_ten") {
    return buildBaseTenSvg(
      diagram as MathDiagramBaseTen,
      { tens: cue.tens, ones: cue.ones },
      prev ? { tens: prev.tens, ones: prev.ones } : null,
    );
  }
  if ((FILE3_KINDS as readonly string[]).includes(diagram.kind)) {
    return buildFile3Svg(
      diagram.kind,
      diagram as unknown as Record<string, unknown>,
      file3OptsFromCue(cue),
      prev ? file3OptsFromCue(prev) : null,
    );
  }
  return null;
}
