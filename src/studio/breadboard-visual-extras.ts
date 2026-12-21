/* Breadboard flip, leg alignment, rail highlighting, bus entry, multi-unit IC & DNP overlays (strict TS, zero deps). */

/** Mirror an X coordinate when flipping a breadboard to inspect its underside. */
export function flipBreadboardX(x: number, boardWidth: number, flipped: boolean): number {
  return flipped ? boardWidth - x : x;
}

/** Detect IC pin X coordinates misaligned off the standard breadboard grid pitch. */
export function detectMisalignedIcLegs(pinXs: number[], pitchPx = 10, tolerancePx = 1.5): number[] {
  return pinXs
    .map((x, idx) => ({ idx, err: Math.abs(x - Math.round(x / pitchPx) * pitchPx) }))
    .filter((item) => item.err > tolerancePx)
    .map((item) => item.idx);
}

/** Return all hole IDs belonging to the same named power rail (`+` or `-`). */
export function getConnectedRailHoles(rail: '+' | '-', side: 'top' | 'bottom', count = 25): string[] {
  return Array.from({ length: count }, (_, i) => `${side}:${rail}:${i + 1}`);
}

/** Filter breadboard ratsnest airwires based on visibility toggle. */
export function filterBreadboardRatsnest<T>(airwires: T[], visible: boolean): T[] {
  return visible ? airwires.slice() : [];
}

/** Generate daisy-chain jumper wire descriptors linking two breadboards' power rails. */
export function daisyChainPowerRails(boardA: string, boardB: string): Array<{ from: string; to: string; net: string }> {
  return [
    { from: `${boardA}:+`, to: `${boardB}:+`, net: 'VCC' },
    { from: `${boardA}:-`, to: `${boardB}:-`, net: 'GND' }
  ];
}

/** Generate a 45° angled bus-entry tap SVG line snippet connecting a pin wire to a bus line. */
export function busEntryTapSvg(x: number, y: number, dir: 'up' | 'down' = 'down', size = 8): string {
  const dy = dir === 'down' ? size : -size;
  return `<line x1="${x}" y1="${y}" x2="${x + size}" y2="${y + dy}" stroke="#38bdf8" stroke-width="1.5"/>`;
}

/** Split a multi-unit IC specification into per-unit schematic symbol descriptors. */
export function splitMultiUnitIc(ref: string, unitCount: number, pinsPerUnit: number): Array<{ unitRef: string; unitIndex: number; pinCount: number }> {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  return Array.from({ length: Math.max(1, unitCount) }, (_, i) => ({
    unitRef: `${ref}${letters[i] ?? i + 1}`,
    unitIndex: i,
    pinCount: pinsPerUnit
  }));
}

/** Render a compact SVG dimension/callout arrow with centered label text. */
export function dimensionCalloutSvg(x1: number, x2: number, y: number, label: string): string {
  const mid = (x1 + x2) / 2;
  const esc = label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return (
    `<g class="dim-callout">` +
    `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="#94a3b8" stroke-width="1"/>` +
    `<line x1="${x1}" y1="${y - 4}" x2="${x1}" y2="${y + 4}" stroke="#94a3b8" stroke-width="1"/>` +
    `<line x1="${x2}" y1="${y - 4}" x2="${x2}" y2="${y + 4}" stroke="#94a3b8" stroke-width="1"/>` +
    `<text x="${mid}" y="${y - 4}" font-size="9" text-anchor="middle" fill="#cbd5e1">${esc}</text>` +
    `</g>`
  );
}

/** Flatten component instances into spreadsheet-friendly rows for bulk property editing. */
export function buildPropertiesTableRows(
  parts: Array<{ id: string; slug: string; k?: string; params?: Record<string, unknown> }>
): Array<{ id: string; ref: string; slug: string; value: string }> {
  return parts.map((p) => ({
    id: p.id,
    ref: String(p.k ?? p.id).toUpperCase(),
    slug: p.slug,
    value: Object.values(p.params ?? {}).map(String).join(', ')
  }));
}

/** Render a Do-Not-Populate (`DNP`) diagonal red X SVG overlay across a part box. */
export function renderDnpCrossOverlaySvg(x: number, y: number, w: number, h: number): string {
  return (
    `<g class="dnp-overlay">` +
    `<line x1="${x}" y1="${y}" x2="${x + w}" y2="${y + h}" stroke="#ef4444" stroke-width="2" stroke-opacity="0.85"/>` +
    `<line x1="${x + w}" y1="${y}" x2="${x}" y2="${y + h}" stroke="#ef4444" stroke-width="2" stroke-opacity="0.85"/>` +
    `</g>`
  );
}

export interface JumperWireSpec {
  id: string;
  from: [number, number];
  to: [number, number];
  color?: string;
  strokeWidth?: number;
}

export interface BatchedWirePath {
  key: string;
  color: string;
  strokeWidth: number;
  d: string;
  count: number;
}

/**
 * Build a SVG path `d` for one jumper wire. At low zoom `simplified` collapses the
 * sagging bezier to a straight segment (LOD), which keeps 200+ wires cheap.
 */
export function jumperWirePath(
  from: [number, number],
  to: [number, number],
  opts: { sag?: number | undefined; simplified?: boolean } = {}
): string {
  const x1 = Number.isFinite(from[0]) ? from[0] : 0;
  const y1 = Number.isFinite(from[1]) ? from[1] : 0;
  const x2 = Number.isFinite(to[0]) ? to[0] : 0;
  const y2 = Number.isFinite(to[1]) ? to[1] : 0;
  if (opts.simplified) return `M${x1} ${y1}L${x2} ${y2}`;
  const sag = Number.isFinite(opts.sag) ? Math.abs(opts.sag as number) : Math.min(28, Math.hypot(x2 - x1, y2 - y1) * 0.18);
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2 + sag;
  const f = (n: number) => Math.round(n * 10) / 10;
  return `M${f(x1)} ${f(y1)}Q${f(cx)} ${f(cy)} ${f(x2)} ${f(y2)}`;
}

/**
 * Merge hundreds of jumper wires into one path per color/stroke-width so the SVG
 * only commits a handful of nodes instead of one `<path>` per wire.
 */
export function batchJumperWirePaths(
  wires: ReadonlyArray<JumperWireSpec>,
  opts: { zoom?: number; sag?: number } = {}
): BatchedWirePath[] {
  const zoom = Number.isFinite(opts.zoom) ? (opts.zoom as number) : 1;
  const simplified = zoom < 0.5;
  const batches = new Map<string, BatchedWirePath>();
  for (const wire of wires) {
    const color = wire.color ?? '#22c55e';
    const strokeWidth = Number.isFinite(wire.strokeWidth) ? Math.max(0.1, wire.strokeWidth as number) : 2;
    const key = `${color}|${strokeWidth}`;
    let batch = batches.get(key);
    if (!batch) {
      batch = { key, color, strokeWidth, d: '', count: 0 };
      batches.set(key, batch);
    }
    batch.d += jumperWirePath(wire.from, wire.to, { sag: opts.sag, simplified });
    batch.count++;
  }
  return Array.from(batches.values());
}
