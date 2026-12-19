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
