/* Wire cut-list BOM for breadboard/harness builds (0425): exact path length,
 * service-loop allowance and per-end stripping lengths. Strict TS, zero deps.
 */

import { escapeCsvCell } from './industrial-engine.ts';

export interface WireCutListEntry {
  id: string;
  from: string;
  to: string;
  color?: string;
  /** Routed path length in mm (already measured on the breadboard/harness). */
  pathLengthMm: number;
  /** Fixed service-loop allowance in mm. */
  allowanceMm?: number;
  /** Percentage service-loop allowance (default from options). */
  allowancePct?: number;
  /** Strip length at each end in mm. */
  stripLengthMm?: number;
  gaugeAwg?: number;
}

export interface WireCutListOptions {
  defaultAllowancePct?: number;
  defaultStripMm?: number;
  defaultGaugeAwg?: number;
  /** Round cut lengths up to this increment (default 0.5 mm). */
  roundUpMm?: number;
}

export interface WireCutRow {
  id: string;
  from: string;
  to: string;
  color: string;
  gaugeAwg: number;
  pathLengthMm: number;
  allowanceMm: number;
  cutLengthMm: number;
  stripAMm: number;
  stripBMm: number;
  strippedLengthMm: number;
}

export const WIRE_CUT_COLUMNS = ['Wire', 'From', 'To', 'Color', 'AWG', 'Path_mm', 'Allowance_mm', 'CutLength_mm', 'StripA_mm', 'StripB_mm'] as const;

function roundUp(value: number, step: number): number {
  if (!(step > 0)) return value;
  return Math.ceil(value / step - 1e-9) * step;
}

/** Compute cut rows with explicit allowance and stripping lengths. */
export function buildWireCutList(entries: readonly WireCutListEntry[], opts: WireCutListOptions = {}): WireCutRow[] {
  const defaultPct = opts.defaultAllowancePct ?? 10;
  const defaultStrip = opts.defaultStripMm ?? 5;
  const defaultAwg = opts.defaultGaugeAwg ?? 22;
  const step = opts.roundUpMm ?? 0;
  const seen = new Set<string>();
  const rows: WireCutRow[] = [];
  for (const entry of entries) {
    const id = String(entry.id ?? '').trim();
    if (!id) throw new Error('Wire cut-list entry needs an id.');
    if (seen.has(id)) throw new Error(`Duplicate wire id "${id}".`);
    seen.add(id);
    if (!Number.isFinite(entry.pathLengthMm) || entry.pathLengthMm < 0) {
      throw new Error(`Wire "${id}" has an invalid path length.`);
    }
    const pct = entry.allowancePct ?? defaultPct;
    if (!Number.isFinite(pct) || pct < 0) throw new Error(`Wire "${id}" has an invalid allowance percentage.`);
    const fixed = entry.allowanceMm ?? 0;
    if (!Number.isFinite(fixed) || fixed < 0) throw new Error(`Wire "${id}" has an invalid allowance.`);
    const stripA = entry.stripLengthMm ?? defaultStrip;
    const stripB = stripA;
    if (!Number.isFinite(stripA) || stripA < 0) throw new Error(`Wire "${id}" has an invalid strip length.`);
    const allowanceMm = Math.round((entry.pathLengthMm * (pct / 100) + fixed) * 1000) / 1000;
    const rawCut = entry.pathLengthMm + allowanceMm + stripA + stripB;
    const cutLengthMm = step > 0 ? Math.round(roundUp(rawCut, step) * 1000) / 1000 : Math.round(rawCut * 1000) / 1000;
    rows.push({
      id,
      from: entry.from,
      to: entry.to,
      color: entry.color ?? 'red',
      gaugeAwg: entry.gaugeAwg ?? defaultAwg,
      pathLengthMm: entry.pathLengthMm,
      allowanceMm,
      cutLengthMm,
      stripAMm: stripA,
      stripBMm: stripB,
      strippedLengthMm: stripA + stripB
    });
  }
  return rows;
}

/** RFC-4180 CSV for the wire cut list. */
export function wireCutListToCsv(rows: readonly WireCutRow[]): string {
  const lines: string[] = [WIRE_CUT_COLUMNS.map((c) => escapeCsvCell(c)).join(',')];
  for (const r of rows) {
    lines.push([r.id, r.from, r.to, r.color, r.gaugeAwg, r.pathLengthMm, r.allowanceMm, r.cutLengthMm, r.stripAMm, r.stripBMm].map((c) => escapeCsvCell(c)).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}
