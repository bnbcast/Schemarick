/* Pick-and-place / centroid (CPL) export with fab-specific presets (0409, 0410).
 * Exact midpoints from pad bounding boxes, rotation normalized to [0, 360),
 * explicit Top/Bottom side and DNP filtering per preset.
 */

import type { ExportPoint } from './export-transform.ts';
import { escapeCsvCell } from './industrial-engine.ts';

export interface CplSourcePart {
  ref: string;
  value: string;
  footprint: string;
  /** Placement origin in mm (used when no pads are given). */
  xMm: number;
  yMm: number;
  /** Placement rotation in degrees, counter-clockwise. */
  rotationDeg?: number;
  side: 'top' | 'bottom';
  dnp?: boolean;
  /** Pad centres in mm; when present the CPL midpoint is the pad bounding-box centre. */
  pads?: readonly ExportPoint[];
}

export interface CplRecord {
  ref: string;
  value: string;
  footprint: string;
  midpointMm: { x: number; y: number };
  rotationDeg: number;
  side: 'Top' | 'Bottom';
  dnp: boolean;
}

export type CplPresetId = 'jlcpcb' | 'pcbway' | 'macrofab' | 'ipc';

export interface CplPreset {
  id: CplPresetId;
  label: string;
  columns: readonly string[];
  topOffsetDeg: number;
  bottomOffsetDeg: number;
  bottomRotationRule: 'keep' | 'mirror' | 'plus180';
  includeDnp: boolean;
}

export const CPL_PRESETS: Record<CplPresetId, CplPreset> = {
  jlcpcb: {
    id: 'jlcpcb',
    label: 'JLCPCB',
    columns: ['Designator', 'Val', 'Package', 'Mid X', 'Mid Y', 'Rotation', 'Layer'],
    topOffsetDeg: 0,
    bottomOffsetDeg: 0,
    bottomRotationRule: 'keep',
    includeDnp: false
  },
  pcbway: {
    id: 'pcbway',
    label: 'PCBWay',
    columns: ['Designator', 'Comment', 'Footprint', 'Mid X', 'Mid Y', 'Rotation', 'Layer'],
    topOffsetDeg: 0,
    bottomOffsetDeg: 0,
    bottomRotationRule: 'mirror',
    includeDnp: false
  },
  macrofab: {
    id: 'macrofab',
    label: 'MacroFab',
    columns: ['Ref', 'Part', 'Footprint', 'X', 'Y', 'Rotation', 'Side'],
    topOffsetDeg: 0,
    bottomOffsetDeg: 0,
    bottomRotationRule: 'plus180',
    includeDnp: true
  },
  ipc: {
    id: 'ipc',
    label: 'Generic IPC-7351',
    columns: ['RefDes', 'Value', 'Footprint', 'MidpointX', 'MidpointY', 'Rotation', 'Side', 'DNP'],
    topOffsetDeg: 0,
    bottomOffsetDeg: 0,
    bottomRotationRule: 'keep',
    includeDnp: true
  }
};

/** Normalize any angle into [0, 360) with 3-decimal rounding. */
export function normalizeRotation(deg: number): number {
  if (!Number.isFinite(deg)) throw new Error(`Rotation is not finite: ${String(deg)}`);
  const r = ((deg % 360) + 360) % 360;
  return Math.round(r * 1000) / 1000;
}

/** Exact midpoint of a pad set (bounding-box centre), or the placement origin when empty. */
export function componentMidpoint(part: Pick<CplSourcePart, 'xMm' | 'yMm' | 'pads'>): { x: number; y: number } {
  const pads = part.pads ?? [];
  if (pads.length === 0) return { x: part.xMm, y: part.yMm };
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const p of pads) {
    if (!Number.isFinite(p.xMm) || !Number.isFinite(p.yMm)) throw new Error('CPL pad coordinate is not finite.');
    minX = Math.min(minX, p.xMm);
    minY = Math.min(minY, p.yMm);
    maxX = Math.max(maxX, p.xMm);
    maxY = Math.max(maxY, p.yMm);
  }
  return { x: Math.round(((minX + maxX) / 2) * 1000) / 1000, y: Math.round(((minY + maxY) / 2) * 1000) / 1000 };
}

export interface CplBuildOptions {
  /** Keep DNP parts in the records (default true; the preset decides whether they are written). */
  includeDnp?: boolean;
}

/** Build normalized CPL records from placed parts. */
export function buildCplRecords(parts: readonly CplSourcePart[], opts: CplBuildOptions = {}): CplRecord[] {
  const includeDnp = opts.includeDnp ?? true;
  const records: CplRecord[] = [];
  for (const part of parts) {
    if (!part.dnp && !part.ref.trim()) continue;
    if (part.dnp && !includeDnp) continue;
    const mid = componentMidpoint(part);
    records.push({
      ref: part.ref.toUpperCase(),
      value: part.value,
      footprint: part.footprint,
      midpointMm: mid,
      rotationDeg: normalizeRotation(part.rotationDeg ?? 0),
      side: part.side === 'bottom' ? 'Bottom' : 'Top',
      dnp: part.dnp === true
    });
  }
  return records.sort((a, b) => a.side.localeCompare(b.side) || a.ref.localeCompare(b.ref, undefined, { numeric: true }));
}

/** Apply a fab preset's rotation offsets/mirroring for a record. */
export function presetRotation(record: CplRecord, preset: CplPreset): number {
  const offset = record.side === 'Top' ? preset.topOffsetDeg : preset.bottomOffsetDeg;
  let rot = record.rotationDeg + offset;
  if (record.side === 'Bottom') {
    if (preset.bottomRotationRule === 'mirror') rot = -rot;
    else if (preset.bottomRotationRule === 'plus180') rot += 180;
  }
  return normalizeRotation(rot);
}

/** Render a CPL CSV for the given fab preset. */
export function cplToCsv(records: readonly CplRecord[], preset: CplPreset = CPL_PRESETS.ipc): string {
  const rows: string[] = [preset.columns.map((c) => escapeCsvCell(c)).join(',')];
  for (const rec of records) {
    if (rec.dnp && !preset.includeDnp) continue;
    const rot = presetRotation(rec, preset);
    const cells: Array<string | number | boolean> = [rec.ref, rec.value, rec.footprint, rec.midpointMm.x, rec.midpointMm.y, rot, rec.side];
    if (preset.columns.includes('DNP')) cells.push(rec.dnp ? 'yes' : 'no');
    rows.push(cells.map((c) => escapeCsvCell(c)).join(','));
  }
  return rows.join('\r\n') + '\r\n';
}
