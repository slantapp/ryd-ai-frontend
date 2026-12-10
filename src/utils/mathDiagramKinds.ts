/** SVG builders for Phase A File-3 maths diagram kinds. */

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function toDataUrl(svg: string): string {
  const trimmed = svg.trim();
  const withNs = /xmlns=/.test(trimmed)
    ? trimmed
    : trimmed.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(withNs)}`;
}

function asRecord(d: unknown): Record<string, unknown> {
  return d && typeof d === "object" ? (d as Record<string, unknown>) : {};
}

function num(v: unknown, fallback = 0): number {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function str(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : fallback;
}

function colorName(name: string): string {
  const map: Record<string, string> = {
    red: "#dc2626",
    blue: "#2563eb",
    green: "#16a34a",
    yellow: "#eab308",
    orange: "#ea580c",
    purple: "#7c3aed",
    pink: "#db2777",
    black: "#0f172a",
    white: "#f8fafc",
    gray: "#94a3b8",
    grey: "#94a3b8",
  };
  return map[name.toLowerCase()] ?? name;
}

/**
 * Motion helpers. Builders get the previous cue state (`prev`) and mark only
 * what changed with a CSS class (keyframes live in index.css under
 * `.math-diagram-live`). Inline SVG restarts those animations whenever the
 * markup changes, so each cue plays `animate(prev → next)` once and the final
 * frame is the plain `render(next)` drawing.
 */
export type MotionVars = Record<string, string | number>;

export function motionAttr(cls: string, vars: MotionVars = {}, extraStyle = ""): string {
  const style = [
    ...Object.entries(vars).map(([k, v]) => `--${k}:${v}`),
    ...(extraStyle ? [extraStyle] : []),
  ].join(";");
  return ` class="${cls}"${style ? ` style="${style}"` : ""}`;
}

let clipSeq = 0;
function nextClipId(prefix: string): string {
  clipSeq = (clipSeq + 1) % 1_000_000;
  return `${prefix}-${clipSeq}`;
}

/** Previous state for a builder: only animate when a prev is given. */
type Prev<T> = T | null | undefined;

/** 1–100 chart; lit cells stay highlighted. */
export function buildHundredChartSvg(
  d: Record<string, unknown>,
  opts?: { highlight?: number | null; litCells?: number[] | null },
  prev?: Prev<{ highlight?: number | null; litCells?: number[] | null }>,
): string {
  const max = Math.min(100, Math.max(10, Math.trunc(num(d.max, 100))));
  const cols = 10;
  const rows = Math.ceil(max / cols);
  const cell = 28;
  const gap = 2;
  const pad = 8;
  const width = pad * 2 + cols * (cell + gap) - gap;
  const height = pad * 2 + rows * (cell + gap) - gap;
  const litOf = (o?: { highlight?: number | null; litCells?: number[] | null } | null) => {
    const set = new Set<number>(Array.isArray(o?.litCells) ? o!.litCells! : []);
    if (o?.highlight != null && o.highlight > 0) set.add(o.highlight);
    return set;
  };
  const lit = new Set<number>([
    ...litOf(opts),
    ...(Array.isArray(d.highlights)
      ? (d.highlights as unknown[]).map((n) => num(n)).filter((n) => n > 0)
      : []),
  ]);
  if (typeof d.highlight === "number" && d.highlight > 0) lit.add(d.highlight);
  const before = prev ? litOf(prev) : null;

  const cells: string[] = [];
  for (let n = 1; n <= max; n++) {
    const idx = n - 1;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = pad + col * (cell + gap);
    const y = pad + row * (cell + gap);
    const on = lit.has(n);
    const isNew = on && !!before && !before.has(n);
    const fill = on ? "#bfdbfe" : "#fff";
    const stroke = on ? "#1d4ed8" : "#94a3b8";
    const sw = on ? 2.5 : 1;
    const fw = on ? 700 : 500;
    const tc = on ? "#1e3a8a" : "#0f172a";
    cells.push(
      `<g${isNew ? motionAttr("mdm-pop") : ""}>` +
        `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>` +
        `<text x="${x + cell / 2}" y="${y + cell / 2 + 4}" text-anchor="middle" font-size="11" font-weight="${fw}" fill="${tc}">${n}</text>` +
        `</g>`,
    );
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    cells.join("") +
    `</svg>`
  );
}

function patternItems(d: Record<string, unknown>): string[] {
  const rawItems = Array.isArray(d.items)
    ? d.items
    : Array.isArray(d.sequence)
      ? d.sequence
      : ["🔴", "🔵", "🔵"];
  return rawItems.map((it) =>
    typeof it === "string"
      ? it
      : str((it as { label?: unknown; item?: unknown }).label ?? (it as { item?: unknown }).item, "●"),
  );
}

/** Repeating pattern row; show first n; optional core box (K1). */
export function buildPatternSvg(
  d: Record<string, unknown>,
  opts?: { show?: number | null; core?: boolean | null; cueDriven?: boolean },
  prev?: Prev<{ show?: number | null; core?: boolean | null }>,
): string {
  const items = patternItems(d);
  const startShow =
    typeof d.start === "number" ? Math.max(0, Math.trunc(d.start)) : 0;
  const resolveShow = (o?: { show?: number | null } | null) =>
    o?.show != null
      ? Math.max(0, Math.trunc(o.show))
      : opts?.cueDriven
        ? startShow
        : typeof d.show === "number"
          ? Math.max(0, Math.trunc(d.show))
          : items.length;
  const visible = Math.min(items.length, resolveShow(opts));
  const prevVisible = prev ? Math.min(items.length, resolveShow(prev)) : visible;
  const coreOn = opts?.cueDriven
    ? opts?.core === true
    : opts?.core === true ||
      d.core === true ||
      (typeof d.core === "number" && d.core > 0);
  const coreLen = Math.max(
    1,
    Math.trunc(
      num(
        d.core_len ??
          d.coreLen ??
          (typeof d.core === "number" ? d.core : 0) ??
          d.start,
        Math.min(3, items.length || 3),
      ),
    ),
  );
  const cell = 40;
  const gap = 12;
  const pad = 16;
  // Room for every item from the start so the picture never rescales.
  const width = pad * 2 + Math.max(items.length, 1) * (cell + gap) - gap;
  const height = 72;
  const parts: string[] = [];
  if (coreOn) {
    const coreW = Math.min(coreLen, Math.max(visible, 1)) * (cell + gap) - gap + 10;
    const isNew = !!prev && prev.core !== true;
    parts.push(
      `<rect x="${pad - 5}" y="10" width="${coreW}" height="52" rx="8" fill="none" stroke="#dc2626" stroke-width="2.5" stroke-dasharray="6 4"${isNew ? motionAttr("mdm-fade") : ""}/>`,
    );
  }
  for (let i = 0; i < visible; i++) {
    const x = pad + i * (cell + gap) + cell / 2;
    const token = items[i]!;
    const isNew = !!prev && i >= prevVisible;
    let shape: string;
    if (/^[\u{1F300}-\u{1FAFF}]$/u.test(token) || token.length <= 2) {
      shape = `<text x="${x}" y="44" text-anchor="middle" font-size="28">${escapeXml(token)}</text>`;
    } else if (token.startsWith("#") || colorName(token) !== token) {
      shape = `<circle cx="${x}" cy="36" r="16" fill="${colorName(token)}" stroke="#0f172a" stroke-width="1.5"/>`;
    } else {
      shape =
        `<rect x="${x - 16}" y="20" width="32" height="32" rx="4" fill="#e2e8f0" stroke="#334155" stroke-width="1.5"/>` +
        `<text x="${x}" y="42" text-anchor="middle" font-size="14">${escapeXml(token.slice(0, 3))}</text>`;
    }
    parts.push(`<g${isNew ? motionAttr("mdm-pop") : ""}>${shape}</g>`);
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    parts.join("") +
    `</svg>`
  );
}

type CoinFace = {
  label: string;
  cents: number;
  /** Radius scaled from the real coin's diameter. */
  r: number;
  fill: string;
  rim: string;
  /** Toonie: gold centre inside a silver ring. */
  core?: string;
  /** Loonie: 11-sided. */
  sides?: number;
  /** Canadian reverse design, drawn as a simple flat motif. */
  motif?: "beaver" | "bluenose" | "caribou";
};

const SILVER = { fill: "#d9dde3", rim: "#9aa3ad" };
const COINS_BY_CENTS: Record<number, CoinFace> = {
  1: { label: "1¢", cents: 1, r: 17, fill: "#c27c4e", rim: "#8a5230" },
  5: { label: "5¢", cents: 5, r: 19, ...SILVER, motif: "beaver" },
  10: { label: "10¢", cents: 10, r: 16, ...SILVER, motif: "bluenose" },
  25: { label: "25¢", cents: 25, r: 22, ...SILVER, motif: "caribou" },
  100: { label: "$1", cents: 100, r: 24, fill: "#e2b33c", rim: "#a07a17", sides: 11 },
  200: { label: "$2", cents: 200, r: 25, fill: "#d9dde3", rim: "#8e979f", core: "#e2b33c" },
};
const COIN_WORDS: Record<string, number> = {
  penny: 1,
  nickel: 5,
  dime: 10,
  quarter: 25,
  loonie: 100,
  toonie: 200,
};

function coinFromCents(cents: number, label?: string): CoinFace {
  return (
    COINS_BY_CENTS[cents] ?? {
      label: label ?? formatCents(cents),
      cents,
      r: 19,
      ...SILVER,
    }
  );
}

function resolveCoinFace(raw: unknown): CoinFace {
  const rec = typeof raw === "string" ? null : asRecord(raw);
  const text = typeof raw === "string" ? raw : str(rec?.coin ?? rec?.value ?? rec?.label, "");
  const lower = text.toLowerCase().trim();
  if (COIN_WORDS[lower] != null) return coinFromCents(COIN_WORDS[lower]!);
  const dollars = /\$\s*(\d+(?:\.\d+)?)/.exec(lower);
  if (dollars) return coinFromCents(Math.round(Number(dollars[1]) * 100));
  const cents = /^(\d+)\s*(?:c|¢|cents?)?$/.exec(lower);
  if (cents) return coinFromCents(Number(cents[1]));
  if (rec && rec.cents != null) return coinFromCents(num(rec.cents), str(rec.label) || undefined);
  return { label: text || "coin", cents: 0, r: 19, fill: str(rec?.color, "#94a3b8"), rim: "#64748b" };
}

function formatCents(cents: number): string {
  if (cents >= 100 && cents % 100 === 0) return `$${cents / 100}`;
  if (cents >= 100) return `$${(cents / 100).toFixed(2)}`;
  return `${cents}¢`;
}

/** Simple flat motif for a Canadian coin face, centred at (x, y), radius r. */
function coinMotif(motif: CoinFace["motif"], x: number, y: number, r: number): string {
  const ink = `fill="#7b858f" stroke="#6b7480" stroke-width="${(r * 0.04).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"`;
  const line = `fill="none" stroke="#6b7480" stroke-width="${(r * 0.07).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"`;
  const p = (dx: number, dy: number) => `${(x + dx * r).toFixed(2)} ${(y + dy * r).toFixed(2)}`;
  if (motif === "beaver") {
    // Beaver on a log: body, head, flat tail.
    return (
      `<line x1="${x - 0.55 * r}" y1="${y + 0.42 * r}" x2="${x + 0.55 * r}" y2="${y + 0.42 * r}" ${line}/>` +
      `<ellipse cx="${x - 0.02 * r}" cy="${y + 0.12 * r}" rx="${0.34 * r}" ry="${0.22 * r}" ${ink}/>` +
      `<circle cx="${x + 0.33 * r}" cy="${y - 0.04 * r}" r="${0.14 * r}" ${ink}/>` +
      `<ellipse cx="${x - 0.48 * r}" cy="${y + 0.3 * r}" rx="${0.17 * r}" ry="${0.07 * r}" transform="rotate(-25 ${x - 0.48 * r} ${y + 0.3 * r})" ${ink}/>`
    );
  }
  if (motif === "bluenose") {
    // Schooner: hull, two masts, two sails, a wave.
    return (
      `<path d="M ${p(-0.5, 0.2)} L ${p(0.52, 0.2)} L ${p(0.38, 0.36)} L ${p(-0.4, 0.36)} Z" ${ink}/>` +
      `<line x1="${x - 0.12 * r}" y1="${y + 0.2 * r}" x2="${x - 0.12 * r}" y2="${y - 0.5 * r}" ${line}/>` +
      `<line x1="${x + 0.18 * r}" y1="${y + 0.2 * r}" x2="${x + 0.18 * r}" y2="${y - 0.42 * r}" ${line}/>` +
      `<path d="M ${p(-0.14, -0.46)} L ${p(-0.14, 0.14)} L ${p(-0.46, 0.14)} Z" ${ink}/>` +
      `<path d="M ${p(0.16, -0.38)} L ${p(0.16, 0.14)} L ${p(0.44, 0.14)} Z" ${ink}/>` +
      `<path d="M ${p(-0.55, 0.46)} q ${0.14 * r} ${-0.08 * r} ${0.28 * r} 0 t ${0.28 * r} 0 t ${0.28 * r} 0 t ${0.28 * r} 0" ${line}/>`
    );
  }
  if (motif === "caribou") {
    // Caribou head with branching antlers.
    return (
      `<path d="M ${p(-0.08, -0.05)} L ${p(0.1, -0.05)} L ${p(0.06, 0.42)} L ${p(-0.04, 0.42)} Z" ${ink}/>` +
      `<path d="M ${p(-0.04, -0.06)} C ${p(-0.25, -0.2)} ${p(-0.38, -0.4)} ${p(-0.32, -0.62)}" ${line}/>` +
      `<path d="M ${p(-0.22, -0.26)} L ${p(-0.48, -0.36)}" ${line}/>` +
      `<path d="M ${p(-0.3, -0.46)} L ${p(-0.52, -0.6)}" ${line}/>` +
      `<path d="M ${p(0.06, -0.06)} C ${p(0.27, -0.2)} ${p(0.4, -0.4)} ${p(0.34, -0.62)}" ${line}/>` +
      `<path d="M ${p(0.24, -0.26)} L ${p(0.5, -0.36)}" ${line}/>` +
      `<path d="M ${p(0.32, -0.46)} L ${p(0.54, -0.6)}" ${line}/>` +
      `<ellipse cx="${x + 0.01 * r}" cy="${y + 0.02 * r}" rx="${0.1 * r}" ry="${0.07 * r}" ${ink}/>`
    );
  }
  return "";
}

function drawCoin(c: CoinFace, x: number, y: number): string {
  if (c.sides) {
    const pts: string[] = [];
    const inner: string[] = [];
    for (let i = 0; i < c.sides; i++) {
      const a = (i / c.sides) * Math.PI * 2 - Math.PI / 2;
      pts.push(`${x + Math.cos(a) * c.r},${y + Math.sin(a) * c.r}`);
      inner.push(`${x + Math.cos(a) * (c.r - 4)},${y + Math.sin(a) * (c.r - 4)}`);
    }
    return (
      `<polygon points="${pts.join(" ")}" fill="${c.fill}" stroke="${c.rim}" stroke-width="2"/>` +
      `<polygon points="${inner.join(" ")}" fill="none" stroke="${c.rim}" stroke-width="1" opacity="0.6"/>`
    );
  }
  let out =
    `<circle cx="${x}" cy="${y}" r="${c.r}" fill="${c.fill}" stroke="${c.rim}" stroke-width="2"/>` +
    `<circle cx="${x}" cy="${y}" r="${c.r - 3.5}" fill="none" stroke="${c.rim}" stroke-width="1" stroke-dasharray="1.5 1.5" opacity="0.7"/>`;
  if (c.core) {
    out += `<circle cx="${x}" cy="${y}" r="${c.r * 0.58}" fill="${c.core}" stroke="#a07a17" stroke-width="1.5"/>`;
  }
  out += coinMotif(c.motif, x, y, c.r - 3);
  // Soft shine so silver reads as metal.
  out += `<ellipse cx="${x - c.r * 0.3}" cy="${y - c.r * 0.35}" rx="${c.r * 0.35}" ry="${c.r * 0.18}" fill="#fff" opacity="${c.motif ? 0.22 : 0.45}"/>`;
  return out;
}

/** Coins land in a tray one by one; running money total (K2). */
export function buildCoinsSvg(
  d: Record<string, unknown>,
  opts?: { fill?: number | null; total?: boolean | null; cueDriven?: boolean },
  prev?: Prev<{ fill?: number | null; total?: boolean | null }>,
): string {
  const raw = Array.isArray(d.items) ? d.items : ["quarter", "dime", "nickel"];
  const coins = raw.map(resolveCoinFace);
  const resolveShow = (o?: { fill?: number | null } | null) =>
    o?.fill != null
      ? Math.max(0, Math.trunc(o.fill))
      : opts?.cueDriven
        ? 0
        : typeof d.show === "number"
          ? Math.trunc(d.show)
          : coins.length;
  const shown = Math.min(coins.length, resolveShow(opts));
  const prevShown = prev ? Math.min(coins.length, resolveShow(prev)) : shown;
  const slot = 56;
  const pad = 14;
  const width = Math.max(200, pad * 2 + Math.max(coins.length, 1) * slot);
  const trayY = 10;
  const trayH = 82;
  const height = 132;
  const cy = trayY + 34;
  const parts: string[] = [
    `<rect x="6" y="${trayY}" width="${width - 12}" height="${trayH}" rx="14" fill="#fef3c7" stroke="#b45309" stroke-width="2"/>`,
  ];
  for (let i = 0; i < shown; i++) {
    const c = coins[i]!;
    const x = pad + i * slot + slot / 2;
    const isNew = !!prev && i >= prevShown;
    parts.push(
      `<g${isNew ? motionAttr("mdm-slide", { dx: "0px", dy: "-46px", delay: `${(i - prevShown) * 120}ms` }) : ""}>` +
        drawCoin(c, x, cy) +
        `<text x="${x}" y="${cy + 38}" text-anchor="middle" font-size="12" font-weight="700" fill="#0f172a">${escapeXml(c.label)}</text>` +
        `</g>`,
    );
  }
  const showTotal = opts?.total === true || (!opts?.cueDriven && d.total === true);
  const sum = coins.slice(0, shown).reduce((s, c) => s + (c.cents || 0), 0);
  // Running total counts up in money as each coin lands; total:true shows it as the answer.
  if (shown > 0 && (opts?.cueDriven || showTotal)) {
    const label = sum > 0 ? (showTotal ? `Total: ${formatCents(sum)}` : formatCents(sum)) : `${shown} coins`;
    const changed = !!prev && (prevShown !== shown || (showTotal && prev.total !== true));
    const chipW = showTotal ? 120 : 64;
    parts.push(
      `<g${changed ? motionAttr("mdm-pop") : ""}>` +
        `<rect x="${width / 2 - chipW / 2}" y="${height - 32}" width="${chipW}" height="26" rx="13" fill="${showTotal ? "#0f172a" : "#fff"}" stroke="#0f172a" stroke-width="1.5"/>` +
        `<text x="${width / 2}" y="${height - 14}" text-anchor="middle" font-size="15" font-weight="800" fill="${showTotal ? "#fff" : "#0f172a"}">${escapeXml(label)}</text>` +
        `</g>`,
    );
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    parts.join("") +
    `</svg>`
  );
}

type GridPoint = { r: number; c: number };

function parsePath(raw: unknown): GridPoint[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((p) => {
      if (Array.isArray(p) && p.length >= 2) {
        return { r: Math.trunc(num(p[0])), c: Math.trunc(num(p[1])) };
      }
      const rec = asRecord(p);
      return {
        r: Math.trunc(num(rec.r ?? rec.row)),
        c: Math.trunc(num(rec.c ?? rec.col ?? rec.column)),
      };
    })
    .filter((p) => p.r >= 0 && p.c >= 0);
}

/** Robot slides one square per step and leaves a trail (K3). */
export function buildGridSvg(
  d: Record<string, unknown>,
  opts?: { step?: number | null; cueDriven?: boolean },
  prev?: Prev<{ step?: number | null }>,
): string {
  const rows = Math.max(1, Math.min(12, Math.trunc(num(d.rows, 4))));
  const cols = Math.max(1, Math.min(12, Math.trunc(num(d.cols ?? d.columns, 4))));
  const path = parsePath(d.path);
  const startPt: GridPoint = Array.isArray(d.start) && d.start.length >= 2
    ? { r: Math.trunc(num(d.start[0])), c: Math.trunc(num(d.start[1])) }
    : path[0]
      ? { ...path[0] }
      : { r: 0, c: 0 };
  const goalPt: GridPoint | null = Array.isArray(d.goal) && d.goal.length >= 2
    ? { r: Math.trunc(num(d.goal[0])), c: Math.trunc(num(d.goal[1])) }
    : path.length
      ? { ...path[path.length - 1]! }
      : null;
  const resolveStep = (o?: { step?: number | null } | null) =>
    o?.step != null
      ? Math.max(0, Math.trunc(o.step))
      : opts?.cueDriven
        ? 0
        : typeof d.step === "number"
          ? Math.trunc(d.step)
          : path.length;
  const step = Math.min(path.length, resolveStep(opts));
  const prevStep = prev ? Math.min(path.length, resolveStep(prev)) : step;
  const cell = 40;
  const pad = 12;
  const width = pad * 2 + cols * cell;
  const height = pad * 2 + rows * cell;
  const center = (p: GridPoint) => ({
    x: pad + p.c * cell + cell / 2,
    y: pad + p.r * cell + cell / 2,
  });
  const inside = (p: GridPoint) => p.r < rows && p.c < cols;
  const parts: string[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      parts.push(
        `<rect x="${pad + c * cell}" y="${pad + r * cell}" width="${cell}" height="${cell}" fill="#fff" stroke="#94a3b8" stroke-width="1.5"/>`,
      );
    }
  }
  if (inside(startPt)) {
    const s = center(startPt);
    parts.push(
      `<rect x="${s.x - cell / 2 + 3}" y="${s.y - cell / 2 + 3}" width="${cell - 6}" height="${cell - 6}" rx="6" fill="#ecfdf5"/>`,
    );
  }
  if (goalPt && inside(goalPt)) {
    const g = center(goalPt);
    const goalItem = str(d.goal_item ?? d.goalItem, "⭐");
    parts.push(
      `<text x="${g.x}" y="${g.y + 2}" text-anchor="middle" dominant-baseline="central" font-size="24">${escapeXml(goalItem)}</text>`,
    );
  }
  const trail: GridPoint[] = [startPt, ...path.slice(0, step)];
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1]!;
    const b = trail[i]!;
    if (!inside(a) || !inside(b)) continue;
    const p0 = center(a);
    const p1 = center(b);
    const isNew = !!prev && i > prevStep;
    const len = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    parts.push(
      `<line x1="${p0.x}" y1="${p0.y}" x2="${p1.x}" y2="${p1.y}" stroke="#60a5fa" stroke-width="4" stroke-linecap="round"${isNew ? motionAttr("mdm-draw", { len: len.toFixed(1), dur: "400ms", delay: `${(i - prevStep - 1) * 400}ms` }) : ""}/>`,
    );
  }
  const cur = trail[trail.length - 1] ?? startPt;
  if (inside(cur)) {
    const { x, y } = center(cur);
    const robot = str(d.item ?? d.robot, "🤖");
    let motion = "";
    if (prev && prevStep !== step) {
      const from = center(trail[Math.min(prevStep, trail.length - 1)] ?? startPt);
      const squares = Math.max(1, Math.abs(step - prevStep));
      motion = motionAttr("mdm-slide", {
        dx: `${(from.x - x).toFixed(1)}px`,
        dy: `${(from.y - y).toFixed(1)}px`,
        dur: `${400 * squares}ms`,
        "from-opacity": 1,
      });
    }
    parts.push(
      `<g${motion}><text x="${x}" y="${y + 2}" text-anchor="middle" dominant-baseline="central" font-size="26">${escapeXml(robot)}</text></g>`,
    );
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    parts.join("") +
    `</svg>`
  );
}

/** Fair share: cookies slide from the pile to plates 1, 2, 3, 1, 2, 3… (K4). */
export function buildShareSvg(
  d: Record<string, unknown>,
  opts?: { deal?: number | null; cueDriven?: boolean },
  prev?: Prev<{ deal?: number | null }>,
): string {
  const plates = Math.max(1, Math.min(8, Math.trunc(num(d.plates, 2))));
  const totalItems = Math.max(
    0,
    Math.min(24, Math.trunc(num(d.items ?? d.count, plates * 2))),
  );
  const resolveDealt = (o?: { deal?: number | null } | null) =>
    o?.deal != null
      ? Math.max(0, Math.trunc(o.deal))
      : opts?.cueDriven
        ? 0
        : typeof d.dealt === "number"
          ? Math.trunc(d.dealt)
          : totalItems;
  const placed = Math.min(totalItems, resolveDealt(opts));
  const prevPlaced = prev ? Math.min(totalItems, resolveDealt(prev)) : placed;
  const item = str(d.item, "🍎");
  const plateW = 96;
  const gap = 16;
  const pad = 12;
  const width = Math.max(pad * 2 + plates * (plateW + gap) - gap, pad * 2 + totalItems * 22);
  const height = 150;
  const pileY = 30;
  const plateY = 112;
  const pileX = (cookie: number) =>
    // Cookie k (1-based) leaves from the right end of the pile.
    width / 2 + (totalItems - cookie - (totalItems - 1) / 2) * 22;
  const perPlateMax = Math.ceil(totalItems / plates) || 1;
  const plateX = (p: number) => pad + p * (plateW + gap) + plateW / 2;
  const slotX = (p: number, j: number) => plateX(p) + (j - (perPlateMax - 1) / 2) * 24;
  const parts: string[] = [];
  for (let k = placed + 1; k <= totalItems; k++) {
    parts.push(
      `<text x="${pileX(k)}" y="${pileY}" text-anchor="middle" dominant-baseline="central" font-size="20">${escapeXml(item)}</text>`,
    );
  }
  for (let p = 0; p < plates; p++) {
    parts.push(
      `<ellipse cx="${plateX(p)}" cy="${plateY}" rx="${plateW / 2}" ry="14" fill="#fef3c7" stroke="#b45309" stroke-width="2"/>` +
        `<text x="${plateX(p)}" y="${plateY + 28}" text-anchor="middle" font-size="11" fill="#64748b">Plate ${p + 1}</text>`,
    );
  }
  for (let k = 1; k <= placed; k++) {
    const p = (k - 1) % plates;
    const j = Math.floor((k - 1) / plates);
    const x = slotX(p, j);
    const y = plateY - 14;
    const isNew = !!prev && k > prevPlaced;
    parts.push(
      `<g${isNew ? motionAttr("mdm-slide", { dx: `${(pileX(k) - x).toFixed(1)}px`, dy: `${pileY - y}px`, dur: "450ms", delay: `${(k - prevPlaced - 1) * 200}ms`, "from-opacity": 1 }) : ""}>` +
        `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="20">${escapeXml(item)}</text></g>`,
    );
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    parts.join("") +
    `</svg>`
  );
}

/** Fraction circle (pizza) / bar / set: whole first, cuts draw in, parts shade (K5). */
export function buildFractionModelSvg(
  d: Record<string, unknown>,
  opts?: { split?: number | null; shade?: number | null; cueDriven?: boolean },
  prev?: Prev<{ split?: number | null; shade?: number | null }>,
): string {
  const shape = str(d.shape, "circle").toLowerCase();
  const resolveParts = (o?: { split?: number | null } | null) =>
    Math.max(
      1,
      Math.min(
        16,
        Math.trunc(
          num(
            o?.split ?? (opts?.cueDriven ? 1 : undefined) ?? d.parts ?? d.split,
            opts?.cueDriven ? 1 : 4,
          ),
        ),
      ),
    );
  const resolveShade = (o: { shade?: number | null } | null | undefined, parts: number) =>
    Math.max(
      0,
      Math.min(
        parts,
        Math.trunc(
          num(
            o?.shade ?? (opts?.cueDriven ? 0 : undefined) ?? d.shaded ?? d.shade,
            opts?.cueDriven ? 0 : Math.ceil(parts / 2),
          ),
        ),
      ),
    );
  const parts = resolveParts(opts);
  const shaded = resolveShade(opts, parts);
  const prevParts = prev ? resolveParts(prev) : parts;
  const prevShaded = prev ? resolveShade(prev, prevParts) : shaded;
  const shadeFill = "#f59e0b";
  const fadeIf = (cond: boolean, i = 0) =>
    cond ? motionAttr("mdm-fade", { delay: `${i * 150}ms` }) : "";

  if (shape === "bar" || shape === "strip") {
    const width = 280;
    const height = 70;
    const pad = 12;
    const barW = width - pad * 2;
    const cellW = barW / parts;
    const out: string[] = [
      `<rect x="${pad}" y="18" width="${barW}" height="34" fill="#fff" stroke="#0f172a" stroke-width="2"/>`,
    ];
    for (let i = 0; i < shaded; i++) {
      out.push(
        `<rect x="${pad + i * cellW}" y="18" width="${cellW}" height="34" fill="${shadeFill}"${fadeIf(!!prev && (i >= prevShaded || parts !== prevParts), i - prevShaded)}/>`,
      );
    }
    const prevCuts = new Set<string>();
    for (let i = 1; i < prevParts; i++) prevCuts.add(((i / prevParts) * barW).toFixed(2));
    for (let i = 1; i < parts; i++) {
      const offset = (i / parts) * barW;
      const isNew = !!prev && !prevCuts.has(offset.toFixed(2));
      out.push(
        `<line x1="${pad + offset}" y1="18" x2="${pad + offset}" y2="52" stroke="#0f172a" stroke-width="2"${isNew ? motionAttr("mdm-draw", { len: 34, dur: "500ms" }) : ""}/>`,
      );
    }
    out.push(`<rect x="${pad}" y="18" width="${barW}" height="34" fill="none" stroke="#0f172a" stroke-width="2"/>`);
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
      out.join("") +
      `</svg>`
    );
  }
  if (shape === "set") {
    const width = Math.max(160, parts * 36 + 24);
    const height = 70;
    const out: string[] = [];
    for (let i = 0; i < parts; i++) {
      const x = 20 + i * 36;
      out.push(
        `<circle cx="${x}" cy="35" r="14" fill="${i < shaded ? shadeFill : "#fff"}" stroke="#0f172a" stroke-width="2"${i < shaded ? fadeIf(!!prev && i >= prevShaded) : ""}/>`,
      );
    }
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
      out.join("") +
      `</svg>`
    );
  }

  // Circle / pizza: the whole shape is always there first; cuts are lines.
  const size = 170;
  const cx = size / 2;
  const cy = size / 2;
  const r = 66;
  const pizza = shape === "pizza";
  const out: string[] = [
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fef3c7" stroke="#d97706" stroke-width="7"/>`,
  ];
  if (pizza) {
    for (const [px, py] of [[-28, -22], [20, -30], [30, 14], [-12, 26], [-34, 10], [4, -4]]) {
      out.push(`<circle cx="${cx + px!}" cy="${cy + py!}" r="7" fill="#dc2626" opacity="0.85"/>`);
    }
  }
  const angleOf = (i: number, n: number) => (i / n) * Math.PI * 2 - Math.PI / 2;
  for (let i = 0; i < shaded; i++) {
    const isNew = !!prev && (i >= prevShaded || parts !== prevParts);
    if (parts <= 1) {
      out.push(`<circle cx="${cx}" cy="${cy}" r="${r - 3}" fill="${shadeFill}" opacity="0.85"${fadeIf(isNew)}/>`);
      continue;
    }
    const a0 = angleOf(i, parts);
    const a1 = angleOf(i + 1, parts);
    const large = 1 / parts > 0.5 ? 1 : 0;
    out.push(
      `<path d="M ${cx} ${cy} L ${cx + Math.cos(a0) * (r - 3)} ${cy + Math.sin(a0) * (r - 3)} A ${r - 3} ${r - 3} 0 ${large} 1 ${cx + Math.cos(a1) * (r - 3)} ${cy + Math.sin(a1) * (r - 3)} Z" fill="${shadeFill}" opacity="0.85"${fadeIf(isNew, i - prevShaded)}/>`,
    );
  }
  if (parts > 1) {
    const key = (a: number) => (((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).toFixed(3);
    const prevAngles = new Set<string>();
    if (prevParts > 1) {
      for (let i = 0; i < prevParts; i++) prevAngles.add(key(angleOf(i, prevParts)));
    }
    const angles = Array.from({ length: parts }, (_, i) => angleOf(i, parts));
    const used = new Set<number>();
    let order = 0;
    angles.forEach((a, i) => {
      if (used.has(i)) return;
      used.add(i);
      const isNew = !!prev && !prevAngles.has(key(a));
      // Opposite cut → one line straight across (like a knife), else a radius.
      const opp = angles.findIndex((b, j) => !used.has(j) && key(b) === key(a + Math.PI));
      const ex = cx + Math.cos(a) * r;
      const ey = cy + Math.sin(a) * r;
      let line: string;
      let len: number;
      if (opp >= 0 && (!prev || isNew === !prevAngles.has(key(angles[opp]!)))) {
        used.add(opp);
        const ox = cx + Math.cos(a + Math.PI) * r;
        const oy = cy + Math.sin(a + Math.PI) * r;
        line = `x1="${ox}" y1="${oy}" x2="${ex}" y2="${ey}"`;
        len = r * 2;
      } else {
        line = `x1="${cx}" y1="${cy}" x2="${ex}" y2="${ey}"`;
        len = r;
      }
      out.push(
        `<line ${line} stroke="#7c2d12" stroke-width="3" stroke-linecap="round"${isNew ? motionAttr("mdm-draw", { len: len.toFixed(1), dur: "500ms", delay: `${order++ * 250}ms` }) : ""}/>`,
      );
    });
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" role="img">` +
    out.join("") +
    `</svg>`
  );
}

/** Polygon: sides light and stay numbered; fold flips one half over (K6, L2). */
export function buildShapesSvg(
  d: Record<string, unknown>,
  opts?: {
    highlight?: number | null;
    fold?: boolean | null;
    litSides?: number[] | null;
    cueDriven?: boolean;
  },
  prev?: Prev<{ highlight?: number | null; fold?: boolean | null; litSides?: number[] | null }>,
): string {
  const shapeName = str(d.shape, "triangle").toLowerCase();
  const sides = Math.max(
    3,
    Math.min(
      8,
      Math.trunc(
        num(
          d.sides,
          shapeName.includes("square") || shapeName.includes("rect")
            ? 4
            : shapeName.includes("pent")
              ? 5
              : shapeName.includes("hex")
                ? 6
                : 3,
        ),
      ),
    ),
  );
  const litOf = (o?: { highlight?: number | null; litSides?: number[] | null } | null) => {
    const set = new Set<number>(Array.isArray(o?.litSides) ? o!.litSides! : []);
    const h = o?.highlight ?? (o === opts && typeof d.highlight === "number" ? d.highlight : null);
    if (h != null && h > 0) set.add(Math.trunc(h));
    return set;
  };
  const lit = litOf(opts);
  const prevLit = prev ? litOf(prev) : null;
  const fold = opts?.fold === true || (!opts?.cueDriven && d.fold === true);
  const foldIsNew = fold && !!prev && prev.fold !== true;
  const size = 190;
  const cx = size / 2;
  const cy = size / 2;
  const r = 64;
  // L2: squares/rectangles sit flat; only rotate when the diagram asks.
  const rotateDeg = num(d.rotate, 0);
  const isFlat = sides === 4 && (shapeName.includes("square") || shapeName.includes("rect"));
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < sides; i++) {
    const base = isFlat
      ? (i / sides) * Math.PI * 2 + Math.PI / 4
      : (i / sides) * Math.PI * 2 - Math.PI / 2;
    const a = base + (rotateDeg * Math.PI) / 180;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  const poly = pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");
  const out: string[] = [`<polygon points="${poly}" fill="#dbeafe" stroke="none"/>`];
  const labels: string[] = [];
  for (let i = 0; i < sides; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % sides]!;
    const on = lit.has(i + 1);
    const isNew = on && !!prevLit && !prevLit.has(i + 1);
    out.push(
      `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#2563eb" stroke-width="3" stroke-linecap="round"/>`,
    );
    if (on) {
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      out.push(
        `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#dc2626" stroke-width="6" stroke-linecap="round"${isNew ? motionAttr("mdm-draw", { len: len.toFixed(1), dur: "450ms" }) : ""}/>`,
      );
      // Number just outside the side's midpoint.
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const dx = mx - cx;
      const dy = my - cy;
      const dl = Math.hypot(dx, dy) || 1;
      labels.push(
        `<g${isNew ? motionAttr("mdm-pop", { delay: "250ms" }) : ""}>` +
          `<circle cx="${mx + (dx / dl) * 16}" cy="${my + (dy / dl) * 16}" r="10" fill="#fff" stroke="#dc2626" stroke-width="2"/>` +
          `<text x="${mx + (dx / dl) * 16}" y="${my + (dy / dl) * 16}" text-anchor="middle" dominant-baseline="central" font-size="12" font-weight="800" fill="#991b1b">${i + 1}</text></g>`,
      );
    }
  }
  if (fold) {
    const horizontal = str(d.symmetry_line ?? d.fold_line, "vertical").toLowerCase().startsWith("h");
    const line = horizontal
      ? `x1="${cx - r - 10}" y1="${cy}" x2="${cx + r + 10}" y2="${cy}"`
      : `x1="${cx}" y1="${cy - r - 10}" x2="${cx}" y2="${cy + r + 10}"`;
    if (foldIsNew) {
      // One half (right or bottom) flips over the line, rests on the other half, flips back.
      const id = nextClipId("mdm-fold");
      const half = horizontal
        ? `<rect x="0" y="${cy}" width="${size}" height="${size - cy}"/>`
        : `<rect x="${cx}" y="0" width="${size - cx}" height="${size}"/>`;
      out.push(
        `<defs><clipPath id="${id}">${half}</clipPath></defs>` +
          `<g${motionAttr(horizontal ? "mdm-flip-y" : "mdm-flip-x", {}, `transform-origin:${cx}px ${cy}px`)}>` +
          `<g clip-path="url(#${id})"><polygon points="${poly}" fill="#fdba74" fill-opacity="0.9" stroke="#ea580c" stroke-width="3"/></g></g>`,
      );
    }
    out.push(
      `<line ${line} stroke="#dc2626" stroke-width="2.5" stroke-dasharray="8 5"${foldIsNew ? motionAttr("mdm-fade") : ""}/>`,
    );
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" role="img" overflow="visible">` +
    out.join("") +
    labels.join("") +
    `</svg>`
  );
}

/** A paper clip lying flat, `len` long, top-left at (x, y). */
function paperClipPath(x: number, y: number, len: number): string {
  const xL = x + 1;
  const xR = x + len - 1;
  return (
    `M ${x + len * 0.34} ${y + 4} H ${xR - 10} A 4 4 0 0 1 ${xR - 10} ${y + 12} ` +
    `H ${xL + 6} A 5 5 0 0 1 ${xL + 6} ${y + 2} H ${xR - 6} A 6 6 0 0 1 ${xR - 6} ${y + 14} H ${x + len * 0.26}`
  );
}

function unitName(d: Record<string, unknown>, n: number): string {
  const named = str(d.unit_name ?? d.unitName);
  if (named) return n === 1 ? named.replace(/s$/, "") : named;
  const unit = str(d.unit, "📎");
  if (unit === "📎" || /clip/i.test(unit)) return n === 1 ? "paper clip" : "paper clips";
  if (unit === "🧱" || /cube|block/i.test(unit)) return n === 1 ? "cube" : "cubes";
  return n === 1 ? "unit" : "units";
}

/** Units laid end to end under an object drawn to scale (K7). */
export function buildMeasureSvg(
  d: Record<string, unknown>,
  opts?: {
    fill?: number | null;
    highlight?: number | null;
    total?: boolean | null;
    cueDriven?: boolean;
  },
  prev?: Prev<{ fill?: number | null; highlight?: number | null; total?: boolean | null }>,
): string {
  const units = Math.max(
    1,
    Math.min(20, Math.trunc(num(d.units ?? d.length ?? d.count, 5))),
  );
  const resolvePlaced = (o?: { fill?: number | null; highlight?: number | null } | null) =>
    o?.fill != null
      ? Math.max(0, Math.trunc(o.fill))
      : o?.highlight != null
        ? Math.trunc(o.highlight)
        : opts?.cueDriven
          ? 0
          : typeof d.placed === "number"
            ? Math.trunc(d.placed)
            : units;
  const show = Math.min(units, resolvePlaced(opts));
  const prevShow = prev ? Math.min(units, resolvePlaced(prev)) : show;
  const object = str(d.object, "pencil");
  const isPencil = object === "✏️" || object === "✏" || /pencil/i.test(object);
  const cell = 36;
  const pad = 18;
  const objLen = units * cell;
  const width = pad * 2 + objLen + 8;
  const showTotal = opts?.total === true || (!opts?.cueDriven && d.total === true);
  const height = 120;
  const objY = 16;
  const objH = 22;
  const parts: string[] = [];
  if (isPencil) {
    // Flat pencil, tip on the left at x=pad, exactly `units` clips long.
    const tip = Math.min(cell * 0.8, objLen * 0.25);
    const eraser = Math.min(cell * 0.55, objLen * 0.15);
    const ferrule = Math.min(cell * 0.3, objLen * 0.08);
    const bodyX = pad + tip;
    const bodyEnd = pad + objLen - eraser - ferrule;
    const mid = objY + objH / 2;
    parts.push(
      `<polygon points="${pad},${mid} ${bodyX},${objY} ${bodyX},${objY + objH}" fill="#f5d0a9" stroke="#92400e" stroke-width="1.2"/>` +
        `<polygon points="${pad},${mid} ${pad + tip * 0.35},${mid - objH * 0.18} ${pad + tip * 0.35},${mid + objH * 0.18}" fill="#334155"/>` +
        `<rect x="${bodyX}" y="${objY}" width="${bodyEnd - bodyX}" height="${objH}" fill="#facc15" stroke="#a16207" stroke-width="1.2"/>` +
        `<line x1="${bodyX}" y1="${objY + objH / 3}" x2="${bodyEnd}" y2="${objY + objH / 3}" stroke="#ca8a04" stroke-width="1"/>` +
        `<line x1="${bodyX}" y1="${objY + (2 * objH) / 3}" x2="${bodyEnd}" y2="${objY + (2 * objH) / 3}" stroke="#ca8a04" stroke-width="1"/>` +
        `<rect x="${bodyEnd}" y="${objY - 1}" width="${ferrule}" height="${objH + 2}" fill="#cbd5e1" stroke="#64748b" stroke-width="1.2"/>` +
        `<rect x="${bodyEnd + ferrule}" y="${objY - 1}" width="${eraser}" height="${objH + 2}" rx="4" fill="#f9a8d4" stroke="#be185d" stroke-width="1.2"/>`,
    );
  } else {
    parts.push(
      `<rect x="${pad}" y="${objY}" width="${objLen}" height="${objH}" rx="6" fill="#fde68a" stroke="#b45309" stroke-width="1.5"/>` +
        `<text x="${pad + 6}" y="${objY + objH / 2}" dominant-baseline="central" font-size="14">${escapeXml(object)}</text>`,
    );
  }
  // Start and end guides so the last clip visibly lines up with the object.
  parts.push(
    `<line x1="${pad}" y1="${objY - 4}" x2="${pad}" y2="${objY + objH + 34}" stroke="#94a3b8" stroke-width="1" stroke-dasharray="3 3"/>` +
      `<line x1="${pad + objLen}" y1="${objY - 4}" x2="${pad + objLen}" y2="${objY + objH + 34}" stroke="#94a3b8" stroke-width="1" stroke-dasharray="3 3"/>`,
  );
  const clipY = objY + objH + 12;
  const unit = str(d.unit, "📎");
  const drawClip = unit === "📎" || /clip/i.test(unit);
  for (let i = 0; i < show; i++) {
    const x = pad + i * cell;
    const isNew = !!prev && i >= prevShow;
    const glyph = drawClip
      ? `<path d="${paperClipPath(x, clipY, cell)}" fill="none" stroke="#475569" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`
      : `<rect x="${x + 1}" y="${clipY}" width="${cell - 2}" height="16" rx="3" fill="#bfdbfe" stroke="#1d4ed8" stroke-width="1.5"/>`;
    parts.push(
      `<g${isNew ? motionAttr("mdm-slide", { dx: "0px", dy: "34px", dur: "400ms", delay: `${(i - prevShow) * 150}ms` }) : ""}>${glyph}</g>`,
    );
  }
  if (showTotal) {
    const isNew = !!prev && prev.total !== true;
    parts.push(
      `<text x="${width / 2}" y="${height - 12}" text-anchor="middle" font-size="15" font-weight="800" fill="#0f172a"${isNew ? motionAttr("mdm-pop") : ""}>${show} ${escapeXml(unitName(d, show))}</text>`,
    );
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    parts.join("") +
    `</svg>`
  );
}

/** Tally marks drawn one per word; each mark lights its item (K8). */
export function buildTallySvg(
  d: Record<string, unknown>,
  opts?: { tally?: number | null; cueDriven?: boolean },
  prev?: Prev<{ tally?: number | null }>,
): string {
  const totalItems = Math.max(
    0,
    Math.min(40, Math.trunc(num(d.count ?? d.marks ?? d.tally, 0))),
  );
  const resolveCount = (o?: { tally?: number | null } | null) =>
    Math.max(
      0,
      Math.min(
        40,
        Math.trunc(num(o?.tally ?? (opts?.cueDriven ? 0 : undefined) ?? totalItems, opts?.cueDriven ? 0 : totalItems)),
      ),
    );
  const count = resolveCount(opts);
  const prevCount = prev ? resolveCount(prev) : count;
  const item = str(d.item, "");
  const showItems = item.length > 0 && totalItems > 0;
  const groupsTotal = Math.max(1, Math.ceil(Math.max(count, totalItems, 1) / 5));
  const groupW = 40;
  const gap = 16;
  const pad = 16;
  const itemStep = 30;
  const width = Math.max(
    pad * 2 + groupsTotal * (groupW + gap) - gap,
    showItems ? pad * 2 + totalItems * itemStep : 80,
  );
  const height = showItems ? 104 : 64;
  const parts: string[] = [];
  if (showItems) {
    for (let i = 0; i < totalItems; i++) {
      const x = pad + i * itemStep + itemStep / 2;
      const on = i < count;
      const isNew = on && !!prev && i >= prevCount;
      parts.push(
        `<g opacity="${on ? 1 : 0.3}"${isNew ? motionAttr("mdm-pop") : ""}><text x="${x}" y="24" text-anchor="middle" dominant-baseline="central" font-size="22">${escapeXml(item)}</text></g>`,
      );
    }
  }
  const y0 = showItems ? 50 : 14;
  const y1 = showItems ? 88 : 52;
  for (let m = 0; m < count; m++) {
    const g = Math.floor(m / 5);
    const k = m % 5;
    const ox = pad + g * (groupW + gap);
    const isNew = !!prev && m >= prevCount;
    const anim = (len: number) =>
      isNew ? motionAttr("mdm-draw", { len: len.toFixed(1), dur: "300ms", delay: `${(m - prevCount) * 150}ms` }) : "";
    if (k < 4) {
      const x = ox + 4 + k * 9;
      parts.push(
        `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y1}" stroke="#0f172a" stroke-width="3" stroke-linecap="round"${anim(y1 - y0)}/>`,
      );
    } else {
      // Fifth mark goes diagonally across the first four.
      const len = Math.hypot(36, y1 - y0 - 4);
      parts.push(
        `<line x1="${ox - 2}" y1="${y1 - 2}" x2="${ox + 34}" y2="${y0 + 2}" stroke="#0f172a" stroke-width="3" stroke-linecap="round"${anim(len)}/>`,
      );
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    parts.join("") +
    `</svg>`
  );
}

/** Pictograph rows; a grow cue changes only its own row (K9). */
export function buildPictureGraphSvg(
  d: Record<string, unknown>,
  opts?: {
    grow?: [number, number] | null;
    fill?: number | null;
    rowCounts?: number[] | null;
    cueDriven?: boolean;
  },
  prev?: Prev<{ grow?: [number, number] | null; fill?: number | null; rowCounts?: number[] | null }>,
): string {
  const rawRows = Array.isArray(d.rows)
    ? d.rows
    : Array.isArray(d.categories)
      ? d.categories
      : [
          { label: "A", count: 3 },
          { label: "B", count: 2 },
        ];
  const defaultIcon = str(d.icon, "⭐");
  const startEmpty = d.start_empty === true || opts?.cueDriven === true;
  const countsFor = (
    o: { grow?: [number, number] | null; fill?: number | null; rowCounts?: number[] | null } | null | undefined,
  ) =>
    rawRows.map((row, idx) => {
      const rec = asRecord(row);
      let count = Math.max(0, Math.trunc(num(rec.count ?? rec.value, 0)));
      if (startEmpty) count = 0;
      if (Array.isArray(o?.rowCounts) && o!.rowCounts![idx] != null) {
        count = Math.max(0, Math.trunc(o!.rowCounts![idx]!));
      } else if (o?.grow) {
        const raw = Number(o.grow[0]);
        if (raw === idx || raw === idx + 1) count = Math.max(0, Math.trunc(o.grow[1]));
      } else if (o?.fill != null && idx === 0) {
        count = Math.max(0, Math.trunc(o.fill));
      }
      return count;
    });
  const counts = countsFor(opts);
  const prevCounts = prev ? countsFor(prev) : counts;
  const rows = rawRows.map((row, idx) => {
    const rec = asRecord(row);
    return {
      label: str(rec.label ?? rec.name, `Row ${idx + 1}`),
      final: Math.max(0, Math.trunc(num(rec.count ?? rec.value, 0))),
      icon: str(rec.icon, defaultIcon),
    };
  });
  // Width for the biggest row the graph will ever show (no rescaling as it grows).
  const maxCount = Math.max(1, ...rows.map((r) => r.final), ...counts);
  const rowH = 40;
  const pad = 12;
  const labelW = 74;
  const iconStep = 30;
  const width = pad * 2 + labelW + maxCount * iconStep + 8;
  const height = pad * 2 + rows.length * rowH;
  const parts: string[] = [];
  rows.forEach((row, i) => {
    const top = pad + i * rowH;
    const y = top + rowH / 2;
    parts.push(
      `<rect x="${pad + labelW - 6}" y="${top + 3}" width="${width - pad * 2 - labelW + 6}" height="${rowH - 6}" rx="6" fill="${i % 2 ? "#f8fafc" : "#f1f5f9"}"/>` +
        `<text x="${pad}" y="${y}" dominant-baseline="central" font-size="13" font-weight="600" fill="#0f172a">${escapeXml(row.label)}</text>`,
    );
    const n = counts[i] ?? 0;
    const before = prevCounts[i] ?? 0;
    for (let c = 0; c < n; c++) {
      const x = pad + labelW + c * iconStep + iconStep / 2;
      const isNew = !!prev && c >= before;
      parts.push(
        `<g${isNew ? motionAttr("mdm-pop", { delay: `${(c - before) * 140}ms` }) : ""}><text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="21">${escapeXml(row.icon)}</text></g>`,
      );
    }
  });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    parts.join("") +
    `</svg>`
  );
}

export type File3CueOpts = {
  fill?: number | null;
  highlight?: number | null;
  total?: boolean;
  litCells?: number[] | null;
  litSides?: number[] | null;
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
  cueDriven?: boolean;
};

export function buildFile3Svg(
  kind: string,
  diagram: Record<string, unknown>,
  cue?: File3CueOpts,
  /** Previous cue state: changed parts animate in (inline live diagrams). */
  prev?: File3CueOpts | null,
): string | null {
  const driven = cue?.cueDriven === true;
  switch (kind) {
    case "hundred_chart":
      return buildHundredChartSvg(diagram, {
        highlight: cue?.highlight,
        litCells: cue?.litCells,
      }, prev);
    case "pattern":
      return buildPatternSvg(diagram, {
        show: cue?.show,
        core: cue?.core,
        cueDriven: driven,
      }, prev);
    case "coins":
      return buildCoinsSvg(diagram, {
        fill: cue?.fill,
        total: cue?.total,
        cueDriven: driven,
      }, prev);
    case "grid":
      return buildGridSvg(diagram, { step: cue?.step, cueDriven: driven }, prev);
    case "share":
      return buildShareSvg(diagram, { deal: cue?.deal, cueDriven: driven }, prev);
    case "fraction_model":
      return buildFractionModelSvg(diagram, {
        split: cue?.split,
        shade: cue?.shade,
        cueDriven: driven,
      }, prev);
    case "shapes":
      return buildShapesSvg(diagram, {
        highlight: cue?.highlight,
        fold: cue?.fold,
        litSides: cue?.litSides,
        cueDriven: driven,
      }, prev);
    case "measure":
      return buildMeasureSvg(diagram, {
        fill: cue?.fill,
        highlight: cue?.highlight,
        total: cue?.total,
        cueDriven: driven,
      }, prev);
    case "tally":
      return buildTallySvg(diagram, { tally: cue?.tally, cueDriven: driven }, prev);
    case "picture_graph":
      return buildPictureGraphSvg(diagram, {
        grow: cue?.grow,
        fill: cue?.fill,
        rowCounts: cue?.rowCounts,
        cueDriven: driven,
      }, prev);
    default:
      return null;
  }
}

export function file3ToDataUrl(
  kind: string,
  diagram: Record<string, unknown>,
  cue?: File3CueOpts,
): string | null {
  const svg = buildFile3Svg(kind, diagram, cue);
  return svg ? toDataUrl(svg) : null;
}

export const FILE3_KINDS = [
  "hundred_chart",
  "pattern",
  "coins",
  "grid",
  "share",
  "fraction_model",
  "shapes",
  "measure",
  "tally",
  "picture_graph",
] as const;
