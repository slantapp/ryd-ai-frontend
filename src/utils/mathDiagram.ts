/** Curriculum diagram payloads for maths display / question cards. */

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
  count: number;
  alt?: string;
  count_along?: boolean;
};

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
  const width = 420;
  const height = 110;
  const padX = 28;
  const axisY = 58;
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
    // Draw completed hop arcs from start → frogAt
    for (let n = frogStart; n < frogAt - 1e-9; n += step) {
      const x1 = xAt(n);
      const x2 = xAt(n + step);
      const mid = (x1 + x2) / 2;
      jumps +=
        `<path d="M ${x1} ${axisY - 10} Q ${mid} ${axisY - 38} ${x2} ${axisY - 10}" fill="none" stroke="#ea580c" stroke-width="2.5"/>`;
    }
    const fx = xAt(frogAt);
    marks =
      `<text x="${fx}" y="${axisY - 14}" text-anchor="middle" font-size="22">🐸</text>`;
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
  opts?: { fillOverride?: number | null },
): string {
  const frames = d.frames === 2 ? 2 : 1;
  const filled =
    opts?.fillOverride != null ? Math.max(0, opts.fillOverride) : Number(d.filled) || 0;
  const color = d.color || "#dc2626";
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
        cells.push(`<circle cx="${cx}" cy="${cy}" r="${cell / 2 - 6}" fill="${color}"/>`);
      }
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    cells.join("") +
    `</svg>`
  );
}

/** Analogue clock face. */
export function buildClockSvg(
  d: MathDiagramClock,
  opts?: { timeOverride?: string | null },
): string {
  let hour = Number(d.hour) || 0;
  let minute = Number(d.minute) || 0;
  if (opts?.timeOverride) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(opts.timeOverride.trim());
    if (m) {
      hour = Number(m[1]);
      minute = Number(m[2]);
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

  const ticks: string[] = [];
  for (let i = 0; i < 60; i++) {
    const a = rad(i * 6 - 90);
    const outer = r - 2;
    const inner = i % 5 === 0 ? r - 14 : r - 8;
    ticks.push(
      `<line x1="${cx + Math.cos(a) * inner}" y1="${cy + Math.sin(a) * inner}" x2="${cx + Math.cos(a) * outer}" y2="${cy + Math.sin(a) * outer}" stroke="#0f172a" stroke-width="${i % 5 === 0 ? 3 : 1.5}"/>`,
    );
  }

  const nums: string[] = [];
  if (d.show_numbers !== false) {
    for (let n = 1; n <= 12; n++) {
      const a = rad(n * 30 - 90);
      const tx = cx + Math.cos(a) * (r - 28);
      const ty = cy + Math.sin(a) * (r - 28);
      nums.push(
        `<text x="${tx}" y="${ty + 5}" text-anchor="middle" font-size="16" font-family="system-ui,sans-serif" font-weight="700" fill="#0f172a">${n}</text>`,
      );
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" role="img">` +
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" stroke="#0f172a" stroke-width="4"/>` +
    ticks.join("") +
    nums.join("") +
    `<line x1="${cx}" y1="${cy}" x2="${hx}" y2="${hy}" stroke="#0f172a" stroke-width="5" stroke-linecap="round"/>` +
    `<line x1="${cx}" y1="${cy}" x2="${mx}" y2="${my}" stroke="#dc2626" stroke-width="3.5" stroke-linecap="round"/>` +
    `<circle cx="${cx}" cy="${cy}" r="5" fill="#0f172a"/>` +
    `</svg>`
  );
}

/** Row of emoji / items for counting along. */
export function buildCountRowSvg(
  d: MathDiagramCountRow,
  opts?: { highlight?: number | null; total?: boolean },
): string {
  const count = Math.max(0, Math.min(20, Number(d.count) || 0));
  const item = d.item || "🍎";
  const highlight = opts?.highlight ?? null;
  const showTotal = opts?.total === true;
  const cell = 52;
  const width = Math.max(120, count * cell + 24);
  const height = showTotal ? 100 : 80;
  const parts: string[] = [];
  for (let i = 1; i <= count; i++) {
    const x = 12 + (i - 0.5) * cell;
    // Total reveal: every item full colour with its badge (mockup 1).
    const active = !showTotal && highlight != null && i === highlight;
    const counted =
      showTotal || (highlight != null && i <= highlight);
    const faded = !showTotal && highlight != null && i > highlight;
    const scale = active ? 1.35 : 1;
    const opacity = faded ? 0.35 : 1;
    parts.push(
      `<g transform="translate(${x} 44) scale(${scale})" opacity="${opacity}">` +
        `<text text-anchor="middle" dominant-baseline="central" font-size="36">${escapeXml(item)}</text>` +
        (counted
          ? `<circle cx="0" cy="0" r="26" fill="none" stroke="#eab308" stroke-width="3"/>` +
            `<text y="-34" text-anchor="middle" font-size="14" font-weight="700" fill="#b45309">${i}</text>`
          : "") +
        `</g>`,
    );
  }
  if (showTotal) {
    parts.push(
      `<text x="${width / 2}" y="${height - 12}" text-anchor="middle" font-size="22" font-weight="800" fill="#0f172a">${count}</text>`,
    );
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    parts.join("") +
    `</svg>`
  );
}

/** Balance scale (equal sign / equation cue). tip: -1 left, 0 level, 1 right. */
export function buildBalanceSvg(
  d: MathDiagramBalance,
  opts?: { tip?: -1 | 0 | 1 | null; left?: string | number | null; right?: string | number | null },
): string {
  const tip = (opts?.tip ?? d.tip ?? 0) as number;
  const left = opts?.left ?? d.left ?? "";
  const right = opts?.right ?? d.right ?? "";
  const angle = tip < 0 ? -12 : tip > 0 ? 12 : 0;
  const width = 320;
  const height = 180;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    `<line x1="160" y1="40" x2="160" y2="130" stroke="#334155" stroke-width="6"/>` +
    `<polygon points="145,130 175,130 160,155" fill="#334155"/>` +
    `<g transform="rotate(${angle} 160 50)">` +
    `<line x1="40" y1="50" x2="280" y2="50" stroke="#0f172a" stroke-width="5" stroke-linecap="round"/>` +
    `<rect x="50" y="55" width="70" height="40" rx="6" fill="#fef3c7" stroke="#b45309" stroke-width="2"/>` +
    `<text x="85" y="82" text-anchor="middle" font-size="16" font-weight="700" fill="#92400e">${escapeXml(String(left))}</text>` +
    `<rect x="200" y="55" width="70" height="40" rx="6" fill="#dbeafe" stroke="#1d4ed8" stroke-width="2"/>` +
    `<text x="235" y="82" text-anchor="middle" font-size="16" font-weight="700" fill="#1e3a8a">${escapeXml(String(right))}</text>` +
    `</g></svg>`
  );
}

/** Tens rods + ones cubes (place value). */
export function buildBaseTenSvg(
  d: MathDiagramBaseTen,
  opts?: { tens?: number | null; ones?: number | null },
): string {
  const tens = Math.max(0, Math.min(9, Number(opts?.tens ?? d.tens ?? 0)));
  const ones = Math.max(0, Math.min(20, Number(opts?.ones ?? d.ones ?? 0)));
  const parts: string[] = [];
  let x = 12;
  for (let t = 0; t < tens; t++) {
    parts.push(
      `<rect x="${x}" y="16" width="18" height="100" rx="3" fill="#ea580c" stroke="#9a3412" stroke-width="1.5"/>`,
    );
    x += 26;
  }
  x += 8;
  for (let o = 0; o < ones; o++) {
    const col = o % 5;
    const row = Math.floor(o / 5);
    parts.push(
      `<rect x="${x + col * 22}" y="${16 + row * 22}" width="18" height="18" rx="3" fill="#fbbf24" stroke="#b45309" stroke-width="1.5"/>`,
    );
  }
  const width = Math.max(160, x + Math.min(ones, 5) * 22 + 20);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 140" role="img">` +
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
    return `A row of ${d.count} items`;
  }
  if (diagram.kind === "balance") {
    return "A balance scale";
  }
  if (diagram.kind === "base_ten") {
    const d = diagram as MathDiagramBaseTen;
    return `Base-ten blocks: ${d.tens ?? 0} tens and ${d.ones ?? 0} ones`;
  }
  return "Maths diagram";
}

export function diagramToDataUrl(
  diagram: MathDiagram,
  cue?: {
    fill?: number | null;
    highlight?: number | null;
    total?: boolean;
    time?: string | null;
    hopTo?: number | null;
    cueDriven?: boolean;
    tip?: -1 | 0 | 1 | null;
    left?: string | number | null;
    right?: string | number | null;
    tens?: number | null;
    ones?: number | null;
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
  const fallbackSvg =
    "svg" in diagram && typeof diagram.svg === "string" ? diagram.svg : null;
  if (fallbackSvg?.trim()) {
    return svgToDataUrl(fallbackSvg);
  }
  return null;
}
