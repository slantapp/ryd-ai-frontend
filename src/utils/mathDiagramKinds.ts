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

/** 1–100 chart; lit cells stay highlighted. */
export function buildHundredChartSvg(
  d: Record<string, unknown>,
  opts?: { highlight?: number | null; litCells?: number[] | null },
): string {
  const max = Math.min(100, Math.max(10, Math.trunc(num(d.max, 100))));
  const cols = 10;
  const rows = Math.ceil(max / cols);
  const cell = 28;
  const gap = 2;
  const pad = 8;
  const width = pad * 2 + cols * (cell + gap) - gap;
  const height = pad * 2 + rows * (cell + gap) - gap;
  const lit = new Set<number>([
    ...(Array.isArray(opts?.litCells) ? opts!.litCells! : []),
    ...(Array.isArray(d.highlights)
      ? (d.highlights as unknown[]).map((n) => num(n)).filter((n) => n > 0)
      : []),
  ]);
  if (opts?.highlight != null && opts.highlight > 0) lit.add(opts.highlight);
  if (typeof d.highlight === "number" && d.highlight > 0) lit.add(d.highlight);

  const cells: string[] = [];
  for (let n = 1; n <= max; n++) {
    const idx = n - 1;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = pad + col * (cell + gap);
    const y = pad + row * (cell + gap);
    const on = lit.has(n);
    const fill = on ? "#bfdbfe" : "#fff";
    const stroke = on ? "#1d4ed8" : "#94a3b8";
    const sw = on ? 2.5 : 1;
    const fw = on ? 700 : 500;
    const tc = on ? "#1e3a8a" : "#0f172a";
    cells.push(
      `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="4" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>` +
        `<text x="${x + cell / 2}" y="${y + cell / 2 + 4}" text-anchor="middle" font-size="11" font-weight="${fw}" fill="${tc}">${n}</text>`,
    );
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    cells.join("") +
    `</svg>`
  );
}

/** Repeating pattern row; show first n; optional core box. */
export function buildPatternSvg(
  d: Record<string, unknown>,
  opts?: { show?: number | null; core?: boolean | null; cueDriven?: boolean },
): string {
  const rawItems = Array.isArray(d.items)
    ? d.items
    : Array.isArray(d.sequence)
      ? d.sequence
      : ["🔴", "🔵", "🔵"];
  const items = rawItems.map((it) =>
    typeof it === "string"
      ? it
      : str((it as { label?: unknown; item?: unknown }).label ?? (it as { item?: unknown }).item, "●"),
  );
  const startShow =
    typeof d.start === "number" ? Math.max(0, Math.trunc(d.start)) : 0;
  const show =
    opts?.show != null
      ? Math.max(0, Math.trunc(opts.show))
      : opts?.cueDriven
        ? startShow
        : typeof d.show === "number"
          ? Math.max(0, Math.trunc(d.show))
          : items.length;
  const visible = Math.min(items.length, show);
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
  const width = pad * 2 + Math.max(visible, 1) * (cell + gap) - gap;
  const height = 72;
  const parts: string[] = [];
  if (coreOn) {
    const coreW = Math.min(coreLen, visible) * (cell + gap) - gap + 10;
    parts.push(
      `<rect x="${pad - 5}" y="10" width="${coreW}" height="52" rx="8" fill="none" stroke="#dc2626" stroke-width="2.5" stroke-dasharray="6 4"/>`,
    );
  }
  for (let i = 0; i < visible; i++) {
    const x = pad + i * (cell + gap) + cell / 2;
    const token = items[i]!;
    if (/^[\u{1F300}-\u{1FAFF}]$/u.test(token) || token.length <= 2) {
      parts.push(
        `<text x="${x}" y="44" text-anchor="middle" font-size="28">${escapeXml(token)}</text>`,
      );
    } else if (token.startsWith("#") || colorName(token) !== token) {
      const fill = colorName(token);
      parts.push(
        `<circle cx="${x}" cy="36" r="16" fill="${fill}" stroke="#0f172a" stroke-width="1.5"/>`,
      );
    } else {
      parts.push(
        `<rect x="${x - 16}" y="20" width="32" height="32" rx="4" fill="#e2e8f0" stroke="#334155" stroke-width="1.5"/>` +
          `<text x="${x}" y="42" text-anchor="middle" font-size="14">${escapeXml(token.slice(0, 3))}</text>`,
      );
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    parts.join("") +
    `</svg>`
  );
}

type CoinFace = { fill: string; label: string; cents: number; r: number; ring?: string };

const COIN_FACE: Record<string, CoinFace> = {
  "1": { fill: "#cd7f32", label: "1¢", cents: 1, r: 16 },
  "1c": { fill: "#cd7f32", label: "1¢", cents: 1, r: 16 },
  "5": { fill: "#c0c0c0", label: "5¢", cents: 5, r: 18 },
  "5c": { fill: "#c0c0c0", label: "5¢", cents: 5, r: 18 },
  "10": { fill: "#c0c0c0", label: "10¢", cents: 10, r: 15 },
  "10c": { fill: "#c0c0c0", label: "10¢", cents: 10, r: 15 },
  "25": { fill: "#c0c0c0", label: "25¢", cents: 25, r: 22 },
  "25c": { fill: "#c0c0c0", label: "25¢", cents: 25, r: 22 },
  "100": { fill: "#eab308", label: "$1", cents: 100, r: 20 },
  "200": { fill: "#eab308", label: "$2", cents: 200, r: 22, ring: "#c0c0c0" },
  penny: { fill: "#cd7f32", label: "1¢", cents: 1, r: 16 },
  nickel: { fill: "#c0c0c0", label: "5¢", cents: 5, r: 18 },
  dime: { fill: "#c0c0c0", label: "10¢", cents: 10, r: 15 },
  quarter: { fill: "#c0c0c0", label: "25¢", cents: 25, r: 22 },
  loonie: { fill: "#eab308", label: "$1", cents: 100, r: 20 },
  toonie: { fill: "#eab308", label: "$2", cents: 200, r: 22, ring: "#c0c0c0" },
};

function resolveCoinFace(raw: unknown): CoinFace {
  if (typeof raw === "string") {
    const key = raw.toLowerCase().replace(/[^a-z0-9]/g, "");
    return (
      COIN_FACE[key] ??
      COIN_FACE[String(num(raw))] ?? {
        fill: "#94a3b8",
        label: raw,
        cents: 0,
        r: 18,
      }
    );
  }
  const rec = asRecord(raw);
  const value = str(rec.coin ?? rec.value ?? rec.label, "coin");
  const key = value.toLowerCase().replace(/[^a-z0-9]/g, "");
  return (
    COIN_FACE[key] ?? {
      fill: str(rec.color, "#94a3b8"),
      label: str(rec.label, value),
      cents: num(rec.cents ?? rec.value, 0),
      r: 18,
    }
  );
}

function formatCents(cents: number): string {
  if (cents >= 100 && cents % 100 === 0) return `$${cents / 100}`;
  if (cents >= 100) {
    const dollars = (cents / 100).toFixed(2).replace(/\.00$/, "");
    return `$${dollars}`;
  }
  return `${cents}¢`;
}

/** Coins in a tray; add/fill shows first k. Total is money, not coin count. */
export function buildCoinsSvg(
  d: Record<string, unknown>,
  opts?: { fill?: number | null; total?: boolean | null; cueDriven?: boolean },
): string {
  const raw = Array.isArray(d.items) ? d.items : ["quarter", "dime", "nickel"];
  const coins = raw.map(resolveCoinFace);
  const show =
    opts?.fill != null
      ? Math.max(0, Math.trunc(opts.fill))
      : opts?.cueDriven
        ? 0
        : typeof d.show === "number"
          ? Math.trunc(d.show)
          : coins.length;
  const visible = coins.slice(0, Math.min(coins.length, show));
  const maxR = Math.max(18, ...visible.map((c) => c.r), 18);
  const gap = 10;
  const pad = 16;
  const traySlots = Math.max(visible.length, 1);
  const width = Math.max(
    160,
    pad * 2 + traySlots * (maxR * 2 + gap) - gap,
  );
  const showTotal = opts?.total === true || d.total === true;
  const height = showTotal ? 108 : 78;
  const trayH = height - (showTotal ? 34 : 12);
  const parts: string[] = [
    `<rect x="6" y="6" width="${width - 12}" height="${trayH}" rx="12" fill="#fef3c7" stroke="#b45309" stroke-width="2"/>`,
  ];
  visible.forEach((c, i) => {
    const x = pad + i * (maxR * 2 + gap) + maxR;
    const y = 12 + trayH / 2;
    if (c.ring) {
      parts.push(
        `<circle cx="${x}" cy="${y}" r="${c.r}" fill="${c.ring}" stroke="#334155" stroke-width="2"/>` +
          `<circle cx="${x}" cy="${y}" r="${c.r * 0.55}" fill="${c.fill}" stroke="#334155" stroke-width="1"/>`,
      );
    } else {
      parts.push(
        `<circle cx="${x}" cy="${y}" r="${c.r}" fill="${c.fill}" stroke="#334155" stroke-width="2"/>`,
      );
    }
    parts.push(
      `<text x="${x}" y="${y + c.r + 14}" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">${escapeXml(c.label)}</text>`,
    );
  });
  if (showTotal) {
    const sum = visible.reduce((s, c) => s + (c.cents || 0), 0);
    const label = sum > 0 ? formatCents(sum) : `${visible.length} coins`;
    parts.push(
      `<text x="${width / 2}" y="${height - 10}" text-anchor="middle" font-size="14" font-weight="700" fill="#0f172a">${escapeXml(label)}</text>`,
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

/** Robot steps along a grid path. */
export function buildGridSvg(
  d: Record<string, unknown>,
  opts?: { step?: number | null; cueDriven?: boolean },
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
    : null;
  const step =
    opts?.step != null
      ? Math.max(0, Math.trunc(opts.step))
      : opts?.cueDriven
        ? 0
        : typeof d.step === "number"
          ? Math.trunc(d.step)
          : path.length
            ? path.length
            : 0;
  const cell = 36;
  const pad = 12;
  const width = pad * 2 + cols * cell;
  const height = pad * 2 + rows * cell;
  const parts: string[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = pad + c * cell;
      const y = pad + r * cell;
      parts.push(
        `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="#fff" stroke="#94a3b8" stroke-width="1.5"/>`,
      );
    }
  }
  if (goalPt && goalPt.r < rows && goalPt.c < cols) {
    const gx = pad + goalPt.c * cell + cell / 2;
    const gy = pad + goalPt.r * cell + cell / 2;
    const goalItem = str(d.goal_item ?? d.goalItem, "⭐");
    parts.push(
      `<text x="${gx}" y="${gy + 2}" text-anchor="middle" dominant-baseline="central" font-size="20">${escapeXml(goalItem)}</text>`,
    );
  }
  const walked = path.slice(0, Math.min(path.length, step));
  const trail: GridPoint[] = step > 0 ? [startPt, ...walked] : [startPt];
  for (let i = 1; i < trail.length; i++) {
    const prev = trail[i - 1]!;
    const p = trail[i]!;
    if (p.r >= rows || p.c >= cols) continue;
    const x = pad + p.c * cell + cell / 2;
    const y = pad + p.r * cell + cell / 2;
    const x1 = pad + prev.c * cell + cell / 2;
    const y1 = pad + prev.r * cell + cell / 2;
    parts.push(
      `<line x1="${x1}" y1="${y1}" x2="${x}" y2="${y}" stroke="#60a5fa" stroke-width="3" stroke-linecap="round"/>` +
        `<circle cx="${x}" cy="${y}" r="5" fill="${i === trail.length - 1 ? '#2563eb' : '#93c5fd'}"/>`,
    );
  }
  const cur = trail[trail.length - 1] ?? startPt;
  if (cur.r < rows && cur.c < cols) {
    const x = pad + cur.c * cell + cell / 2;
    const y = pad + cur.r * cell + cell / 2;
    const robot = str(d.item ?? d.robot, "🤖");
    parts.push(
      `<text x="${x}" y="${y + 2}" text-anchor="middle" dominant-baseline="central" font-size="22">${escapeXml(robot)}</text>`,
    );
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    parts.join("") +
    `</svg>`
  );
}

/** Fair share: deal items onto plates round-robin. */
export function buildShareSvg(
  d: Record<string, unknown>,
  opts?: { deal?: number | null; cueDriven?: boolean },
): string {
  const plates = Math.max(1, Math.min(8, Math.trunc(num(d.plates, 2))));
  const totalItems = Math.max(
    0,
    Math.min(24, Math.trunc(num(d.items ?? d.count, plates * 2))),
  );
  const dealt =
    opts?.deal != null
      ? Math.max(0, Math.trunc(opts.deal))
      : opts?.cueDriven
        ? 0
        : typeof d.dealt === "number"
          ? Math.trunc(d.dealt)
          : totalItems;
  const placed = Math.min(totalItems, dealt);
  const remaining = Math.max(0, totalItems - placed);
  const item = str(d.item, "🍎");
  const plateW = 70;
  const gap = 16;
  const pad = 12;
  const width = pad * 2 + plates * (plateW + gap) - gap;
  const height = remaining > 0 || opts?.cueDriven ? 150 : 120;
  const parts: string[] = [];
  if (remaining > 0) {
    for (let i = 0; i < remaining; i++) {
      const ix = pad + 12 + i * 18;
      parts.push(
        `<text x="${ix}" y="28" text-anchor="middle" font-size="18">${escapeXml(item)}</text>`,
      );
    }
  }
  const perPlate: number[] = Array.from({ length: plates }, () => 0);
  for (let i = 0; i < placed; i++) {
    perPlate[i % plates]! += 1;
  }
  const plateY = remaining > 0 || opts?.cueDriven ? 108 : 88;
  for (let p = 0; p < plates; p++) {
    const x = pad + p * (plateW + gap);
    parts.push(
      `<ellipse cx="${x + plateW / 2}" cy="${plateY}" rx="${plateW / 2}" ry="14" fill="#fef3c7" stroke="#b45309" stroke-width="2"/>` +
        `<text x="${x + plateW / 2}" y="${plateY + 24}" text-anchor="middle" font-size="11" fill="#64748b">Plate ${p + 1}</text>`,
    );
    const n = perPlate[p] ?? 0;
    for (let i = 0; i < n; i++) {
      const ix = x + plateW / 2 + (i - (n - 1) / 2) * 16;
      parts.push(
        `<text x="${ix}" y="${plateY - 18}" text-anchor="middle" font-size="20">${escapeXml(item)}</text>`,
      );
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    parts.join("") +
    `</svg>`
  );
}

/** Fraction circle / bar / set. */
export function buildFractionModelSvg(
  d: Record<string, unknown>,
  opts?: { split?: number | null; shade?: number | null; cueDriven?: boolean },
): string {
  const shape = str(d.shape, "circle").toLowerCase();
  const parts = Math.max(
    1,
    Math.min(
      16,
      Math.trunc(
        num(
          opts?.split ??
            (opts?.cueDriven ? 1 : undefined) ??
            d.parts ??
            d.split,
          opts?.cueDriven ? 1 : 4,
        ),
      ),
    ),
  );
  const shaded = Math.max(
    0,
    Math.min(
      parts,
      Math.trunc(
        num(
          opts?.shade ??
            (opts?.cueDriven ? 0 : undefined) ??
            d.shaded ??
            d.shade,
          opts?.cueDriven ? 0 : Math.ceil(parts / 2),
        ),
      ),
    ),
  );
  if (shape === "bar" || shape === "strip") {
    const width = 280;
    const height = 70;
    const pad = 12;
    const barW = width - pad * 2;
    const cellW = barW / parts;
    const cells: string[] = [];
    for (let i = 0; i < parts; i++) {
      const x = pad + i * cellW;
      cells.push(
        `<rect x="${x}" y="18" width="${cellW}" height="34" fill="${i < shaded ? '#f59e0b' : '#fff'}" stroke="#0f172a" stroke-width="2"/>`,
      );
    }
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
      cells.join("") +
      `</svg>`
    );
  }
  if (shape === "set") {
    const width = Math.max(160, parts * 36 + 24);
    const height = 70;
    const cells: string[] = [];
    for (let i = 0; i < parts; i++) {
      const x = 20 + i * 36;
      cells.push(
        `<circle cx="${x}" cy="35" r="14" fill="${i < shaded ? '#f59e0b' : '#fff'}" stroke="#0f172a" stroke-width="2"/>`,
      );
    }
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
      cells.join("") +
      `</svg>`
    );
  }
  // circle / pizza — always draw the whole disk first (E5/K5).
  const size = 160;
  const cx = size / 2;
  const cy = size / 2;
  const r = 60;
  const slices: string[] = [
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff7ed" stroke="#b45309" stroke-width="4"/>`,
  ];
  if (parts <= 1) {
    if (shaded > 0) {
      slices.push(
        `<circle cx="${cx}" cy="${cy}" r="${r - 2}" fill="#f59e0b" stroke="none"/>`,
      );
    }
  } else {
    for (let i = 0; i < parts; i++) {
      const a0 = (i / parts) * Math.PI * 2 - Math.PI / 2;
      const a1 = ((i + 1) / parts) * Math.PI * 2 - Math.PI / 2;
      const x0 = cx + Math.cos(a0) * r;
      const y0 = cy + Math.sin(a0) * r;
      const x1 = cx + Math.cos(a1) * r;
      const y1 = cy + Math.sin(a1) * r;
      const large = 1 / parts > 0.5 ? 1 : 0;
      slices.push(
        `<path d="M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z" fill="${i < shaded ? '#f59e0b' : '#fff7ed'}" stroke="#0f172a" stroke-width="2.5"/>`,
      );
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" role="img">` +
    slices.join("") +
    `</svg>`
  );
}

/** Polygon with optional side highlight and fold line. */
export function buildShapesSvg(
  d: Record<string, unknown>,
  opts?: {
    highlight?: number | null;
    fold?: boolean | null;
    litSides?: number[] | null;
    cueDriven?: boolean;
  },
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
  const highlight =
    opts?.highlight != null
      ? Math.trunc(opts.highlight)
      : typeof d.highlight === "number"
        ? Math.trunc(d.highlight)
        : null;
  const lit = new Set<number>([
    ...(Array.isArray(opts?.litSides) ? opts!.litSides! : []),
    ...(highlight != null && highlight > 0 ? [highlight] : []),
  ]);
  const fold = opts?.fold === true || (!opts?.cueDriven && d.fold === true);
  const size = 180;
  const cx = size / 2;
  const cy = size / 2;
  const r = 62;
  // L2: squares/rects sit flat (flat bottom). Only rotate when authored.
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
  const poly = pts.map((p) => `${p.x},${p.y}`).join(" ");
  const edges: string[] = [];
  for (let i = 0; i < sides; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % sides]!;
    const on = lit.has(i + 1);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    edges.push(
      `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${on ? '#dc2626' : '#2563eb'}" stroke-width="${on ? 5 : 3}" stroke-linecap="round"/>`,
    );
    if (on) {
      edges.push(
        `<text x="${mx}" y="${my}" text-anchor="middle" dominant-baseline="central" font-size="14" font-weight="700" fill="#991b1b">${i + 1}</text>`,
      );
    }
  }
  let foldGfx = "";
  if (fold) {
    foldGfx =
      `<line x1="${cx}" y1="${cy - r - 8}" x2="${cx}" y2="${cy + r + 8}" stroke="#dc2626" stroke-width="2.5" stroke-dasharray="8 5"/>` +
      `<path d="M ${cx + 8} ${cy - r * 0.55} Q ${cx + r * 0.85} ${cy} ${cx + 8} ${cy + r * 0.55}" fill="none" stroke="#f97316" stroke-width="2.5" stroke-linecap="round"/>`;
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" role="img">` +
    `<polygon points="${poly}" fill="#dbeafe" stroke="none"/>` +
    edges.join("") +
    foldGfx +
    `</svg>`
  );
}

/** Units laid along an object. */
export function buildMeasureSvg(
  d: Record<string, unknown>,
  opts?: {
    fill?: number | null;
    highlight?: number | null;
    total?: boolean | null;
    cueDriven?: boolean;
  },
): string {
  const units = Math.max(
    1,
    Math.min(20, Math.trunc(num(d.units ?? d.length ?? d.count, 5))),
  );
  const placed =
    opts?.fill != null
      ? Math.max(0, Math.trunc(opts.fill))
      : opts?.highlight != null
        ? Math.trunc(opts.highlight)
        : opts?.cueDriven
          ? 0
          : typeof d.placed === "number"
            ? Math.trunc(d.placed)
            : units;
  const show = Math.min(units, placed);
  const unitLabel = str(d.unit, "clip");
  const objectLabel = str(d.object, "pencil");
  const cell = 28;
  const pad = 16;
  const width = Math.max(220, pad * 2 + units * (cell + 4));
  const showTotal = opts?.total === true || d.total === true;
  const height = showTotal ? 110 : 90;
  const parts: string[] = [
    // Flat pencil/object bar to scale with the unit length.
    `<rect x="${pad}" y="18" width="${units * (cell + 4) - 4}" height="14" rx="4" fill="#fbbf24" stroke="#b45309" stroke-width="1.5"/>` +
      `<polygon points="${pad + units * (cell + 4) - 4},18 ${pad + units * (cell + 4) + 10},25 ${pad + units * (cell + 4) - 4},32" fill="#f59e0b" stroke="#b45309" stroke-width="1"/>` +
      `<text x="${pad}" y="14" font-size="11" fill="#64748b">${escapeXml(objectLabel)}</text>`,
  ];
  for (let i = 0; i < show; i++) {
    const x = pad + i * (cell + 4);
    const active = opts?.highlight != null && opts.highlight === i + 1;
    parts.push(
      `<rect x="${x}" y="48" width="${cell}" height="22" rx="6" fill="${active ? '#fbbf24' : '#e2e8f0'}" stroke="#334155" stroke-width="1.5"/>` +
        `<path d="M ${x + 6} 54 Q ${x + cell / 2} 66 ${x + cell - 6} 54" fill="none" stroke="#64748b" stroke-width="2"/>`,
    );
  }
  if (showTotal) {
    parts.push(
      `<text x="${width / 2}" y="${height - 10}" text-anchor="middle" font-size="14" font-weight="700">${show} paper clip${show === 1 ? "" : "s"}</text>`,
    );
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    parts.join("") +
    `</svg>`
  );
}

/** Tally marks; 5th crosses the group. Optional items row above. */
export function buildTallySvg(
  d: Record<string, unknown>,
  opts?: { tally?: number | null; cueDriven?: boolean },
): string {
  const totalItems = Math.max(
    0,
    Math.min(40, Math.trunc(num(d.count ?? d.marks ?? d.tally, 0))),
  );
  const count = Math.max(
    0,
    Math.min(
      40,
      Math.trunc(
        num(
          opts?.tally ?? (opts?.cueDriven ? 0 : undefined) ?? totalItems,
          opts?.cueDriven ? 0 : totalItems,
        ),
      ),
    ),
  );
  const item = str(d.item, "");
  const showItems = item.length > 0 && totalItems > 0;
  const groups = Math.max(1, Math.ceil(Math.max(count, 1) / 5));
  const groupW = 36;
  const gap = 14;
  const pad = 16;
  const width = Math.max(
    pad * 2 + groups * (groupW + gap) - gap,
    showItems ? pad * 2 + totalItems * 28 : 80,
  );
  const height = showItems ? 100 : 64;
  const parts: string[] = [];
  if (showItems) {
    for (let i = 0; i < totalItems; i++) {
      const x = pad + i * 28;
      const lit = i < count;
      parts.push(
        `<text x="${x}" y="28" font-size="22" opacity="${lit ? 1 : 0.35}">${escapeXml(item)}</text>`,
      );
    }
  }
  const tallyY0 = showItems ? 48 : 14;
  const tallyY1 = showItems ? 84 : 50;
  for (let g = 0; g < groups; g++) {
    const start = g * 5;
    const n = Math.min(5, Math.max(0, count - start));
    if (n <= 0 && count === 0) break;
    const ox = pad + g * (groupW + gap);
    for (let i = 0; i < Math.min(n, 4); i++) {
      const x = ox + i * 8;
      parts.push(
        `<line x1="${x}" y1="${tallyY0}" x2="${x}" y2="${tallyY1}" stroke="#0f172a" stroke-width="3" stroke-linecap="round"/>`,
      );
    }
    if (n >= 5) {
      parts.push(
        `<line x1="${ox - 2}" y1="${tallyY1 - 2}" x2="${ox + 30}" y2="${tallyY0 + 2}" stroke="#0f172a" stroke-width="3" stroke-linecap="round"/>`,
      );
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" role="img">` +
    parts.join("") +
    `</svg>`
  );
}

/** Pictograph rows of icons. */
export function buildPictureGraphSvg(
  d: Record<string, unknown>,
  opts?: {
    grow?: [number, number] | null;
    fill?: number | null;
    rowCounts?: number[] | null;
    cueDriven?: boolean;
  },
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
  const rows = rawRows.map((row, idx) => {
    const rec = asRecord(row);
    let count = Math.max(0, Math.trunc(num(rec.count ?? rec.value, 0)));
    if (startEmpty) count = 0;
    if (Array.isArray(opts?.rowCounts) && opts!.rowCounts![idx] != null) {
      count = Math.max(0, Math.trunc(opts!.rowCounts![idx]!));
    } else if (opts?.grow) {
      const raw = Number(opts.grow[0]);
      const zeroBased = raw === idx;
      const oneBased = raw === idx + 1;
      if (zeroBased || oneBased) {
        count = Math.max(0, Math.trunc(opts.grow[1]));
      }
    } else if (opts?.fill != null && idx === 0) {
      count = Math.max(0, Math.trunc(opts.fill));
    }
    return {
      label: str(rec.label ?? rec.name, `Row ${idx + 1}`),
      count,
      icon: str(rec.icon, defaultIcon),
    };
  });
  const maxCount = Math.max(1, ...rows.map((r) => r.count));
  const rowH = 36;
  const pad = 12;
  const labelW = 70;
  const width = pad * 2 + labelW + maxCount * 28 + 8;
  const height = pad * 2 + rows.length * rowH;
  const parts: string[] = [];
  rows.forEach((row, i) => {
    const y = pad + i * rowH + rowH / 2;
    parts.push(
      `<text x="${pad}" y="${y + 4}" font-size="13" font-weight="600" fill="#0f172a">${escapeXml(row.label)}</text>`,
    );
    for (let c = 0; c < row.count; c++) {
      const x = pad + labelW + c * 28;
      parts.push(
        `<text x="${x}" y="${y + 5}" font-size="20">${escapeXml(row.icon)}</text>`,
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
): string | null {
  const driven = cue?.cueDriven === true;
  switch (kind) {
    case "hundred_chart":
      return buildHundredChartSvg(diagram, {
        highlight: cue?.highlight,
        litCells: cue?.litCells,
      });
    case "pattern":
      return buildPatternSvg(diagram, {
        show: cue?.show,
        core: cue?.core,
        cueDriven: driven,
      });
    case "coins":
      return buildCoinsSvg(diagram, {
        fill: cue?.fill,
        total: cue?.total,
        cueDriven: driven,
      });
    case "grid":
      return buildGridSvg(diagram, { step: cue?.step, cueDriven: driven });
    case "share":
      return buildShareSvg(diagram, { deal: cue?.deal, cueDriven: driven });
    case "fraction_model":
      return buildFractionModelSvg(diagram, {
        split: cue?.split,
        shade: cue?.shade,
        cueDriven: driven,
      });
    case "shapes":
      return buildShapesSvg(diagram, {
        highlight: cue?.highlight,
        fold: cue?.fold,
        litSides: cue?.litSides,
        cueDriven: driven,
      });
    case "measure":
      return buildMeasureSvg(diagram, {
        fill: cue?.fill,
        highlight: cue?.highlight,
        total: cue?.total,
        cueDriven: driven,
      });
    case "tally":
      return buildTallySvg(diagram, { tally: cue?.tally, cueDriven: driven });
    case "picture_graph":
      return buildPictureGraphSvg(diagram, {
        grow: cue?.grow,
        fill: cue?.fill,
        rowCounts: cue?.rowCounts,
        cueDriven: driven,
      });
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
