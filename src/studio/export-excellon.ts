/* Excellon drill export, parser and drill-count reconciliation (0406, 0407, 0445).
 * Separate plated (PTH) / non-plated (NPTH) files, explicit header + tool table,
 * `METRIC,TZ` zero suppression, and routed slots via `G85` or `M15`/`M16` routing.
 */

import type { ExportPoint, ExportTransform } from './export-transform.ts';
import { applyExportTransform } from './export-transform.ts';

export interface ExcellonTool {
  /** Tool diameter in mm. */
  diameterMm: number;
  /** Optional human-readable tool name, e.g. `VIA-0.3`. */
  name?: string;
}

export interface ExcellonHole {
  xMm: number;
  yMm: number;
  diameterMm: number;
}

export interface ExcellonSlot {
  start: ExportPoint;
  end: ExportPoint;
  diameterMm: number;
}

export type ExcellonSlotMode = 'g85' | 'routed';

export interface ExcellonOptions {
  /** `true` writes a plated (PTH) file, `false` a non-plated (NPTH) file. */
  plated: boolean;
  holes: readonly ExcellonHole[];
  slots?: readonly ExcellonSlot[];
  units?: 'mm' | 'in';
  zeroSuppression?: 'TZ' | 'LZ';
  slotMode?: ExcellonSlotMode;
  transform?: ExportTransform;
  /** ISO timestamp comment; omit for deterministic output. */
  creationDate?: string;
  /** Job/revision comment lines. */
  comments?: readonly string[];
  /** Decimal digits for coordinates (default 3 = micrometre resolution). */
  decimalDigits?: number;
}

export interface ExcellonBuildResult {
  content: string;
  tools: Array<{ code: number; diameterMm: number; holeCount: number; slotCount: number }>;
  holeCount: number;
  slotCount: number;
  plated: boolean;
}

export interface ParsedExcellon {
  units: 'mm' | 'in';
  zeroSuppression: 'TZ' | 'LZ';
  plated: boolean | null;
  tools: Map<number, number>;
  holes: ExcellonHole[];
  slots: ExcellonSlot[];
  errors: string[];
}

const MM_PER_INCH = 25.4;

function fmt(value: number, digits: number): string {
  if (!Number.isFinite(value)) throw new Error(`Excellon coordinate is not finite: ${String(value)}`);
  const fixed = value.toFixed(digits);
  return fixed === `-${(0).toFixed(digits)}` ? (0).toFixed(digits) : fixed;
}

function toolDiameter(value: number): string {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`Invalid drill diameter: ${String(value)}`);
  return value.toFixed(3).replace(/0+$/, '').replace(/\.$/, '.0');
}

/** Group holes and slots by unique tool diameter (deterministic ascending order). */
export function collectExcellonTools(
  holes: readonly ExcellonHole[],
  slots: readonly ExcellonSlot[] = []
): Array<{ diameterMm: number; holeCount: number; slotCount: number }> {
  const map = new Map<string, { diameterMm: number; holeCount: number; slotCount: number }>();
  const keyOf = (d: number) => d.toFixed(6);
  for (const h of holes) {
    if (!Number.isFinite(h.diameterMm) || h.diameterMm <= 0) throw new Error(`Invalid drill diameter: ${String(h.diameterMm)}`);
    const k = keyOf(h.diameterMm);
    const e = map.get(k) ?? { diameterMm: h.diameterMm, holeCount: 0, slotCount: 0 };
    e.holeCount++;
    map.set(k, e);
  }
  for (const s of slots) {
    if (!Number.isFinite(s.diameterMm) || s.diameterMm <= 0) throw new Error(`Invalid slot diameter: ${String(s.diameterMm)}`);
    const k = keyOf(s.diameterMm);
    const e = map.get(k) ?? { diameterMm: s.diameterMm, holeCount: 0, slotCount: 0 };
    e.slotCount++;
    map.set(k, e);
  }
  return [...map.values()].sort((a, b) => a.diameterMm - b.diameterMm);
}

/** Build one Excellon drill file (one plating type). */
export function buildExcellonFile(opts: ExcellonOptions): ExcellonBuildResult {
  const units = opts.units ?? 'mm';
  const zeroSuppression = opts.zeroSuppression ?? 'TZ';
  const digits = opts.decimalDigits ?? 3;
  const slotMode = opts.slotMode ?? 'g85';
  const grouped = collectExcellonTools(opts.holes, opts.slots ?? []);
  const toolCode = new Map<string, number>();
  grouped.forEach((g, i) => toolCode.set(g.diameterMm.toFixed(6), i + 1));

  const lines: string[] = ['M48'];
  lines.push(`;TYPE=${opts.plated ? 'PLATED' : 'NON-PLATED'}`);
  lines.push(`;FILE_FORMAT=${digits}:${digits}`);
  if (opts.creationDate) lines.push(`;CREATED=${opts.creationDate}`);
  for (const c of opts.comments ?? []) lines.push(`;${c}`);
  lines.push(units === 'mm' ? `METRIC,${zeroSuppression}` : `INCH,${zeroSuppression}`);
  for (const g of grouped) {
    const code = toolCode.get(g.diameterMm.toFixed(6)) as number;
    lines.push(`T${code}C${toolDiameter(g.diameterMm)}`);
  }
  lines.push('%', 'G90', 'G05');

  const scale = (v: number) => (units === 'in' ? v / MM_PER_INCH : v);
  const xy = (p: { xMm: number; yMm: number }) => {
    const t = applyExportTransform(p, opts.transform);
    return `X${fmt(scale(t.xMm), digits)}Y${fmt(scale(t.yMm), digits)}`;
  };

  let holeCount = 0;
  let slotCount = 0;
  for (const g of grouped) {
    const code = toolCode.get(g.diameterMm.toFixed(6)) as number;
    lines.push(`T${code}`);
    for (const h of opts.holes) {
      if (h.diameterMm.toFixed(6) !== g.diameterMm.toFixed(6)) continue;
      lines.push(xy(h));
      holeCount++;
    }
    for (const s of opts.slots ?? []) {
      if (s.diameterMm.toFixed(6) !== g.diameterMm.toFixed(6)) continue;
      if (slotMode === 'g85') {
        lines.push(`${xy(s.start)}G85${xy(s.end)}`);
      } else {
        lines.push(`G00${xy(s.start)}`, 'M15', `G01${xy(s.end)}`, 'M16', 'G05');
      }
      slotCount++;
    }
  }
  lines.push('M30');

  return {
    content: lines.join('\n') + '\n',
    tools: grouped.map((g) => ({
      code: toolCode.get(g.diameterMm.toFixed(6)) as number,
      diameterMm: g.diameterMm,
      holeCount: g.holeCount,
      slotCount: g.slotCount
    })),
    holeCount,
    slotCount,
    plated: opts.plated
  };
}

export interface ExcellonSetResult {
  pth: ExcellonBuildResult;
  npth: ExcellonBuildResult;
}

/** Build the separate PTH and NPTH drill files for a board (0406). */
export function buildExcellonSet(
  holes: readonly (ExcellonHole & { plated?: boolean })[],
  slots: readonly (ExcellonSlot & { plated?: boolean })[] = [],
  opts: Omit<ExcellonOptions, 'holes' | 'slots' | 'plated'> = {}
): ExcellonSetResult {
  const pthHoles = holes.filter((h) => h.plated !== false);
  const npthHoles = holes.filter((h) => h.plated === false);
  const pthSlots = slots.filter((s) => s.plated !== false);
  const npthSlots = slots.filter((s) => s.plated === false);
  return {
    pth: buildExcellonFile({ ...opts, plated: true, holes: pthHoles, slots: pthSlots }),
    npth: buildExcellonFile({ ...opts, plated: false, holes: npthHoles, slots: npthSlots })
  };
}

/** Parse an Excellon file back into holes/slots (used for post-export verification). */
export function parseExcellonFile(text: string): ParsedExcellon {
  const errors: string[] = [];
  let units: 'mm' | 'in' = 'mm';
  let zeroSuppression: 'TZ' | 'LZ' = 'TZ';
  let plated: boolean | null = null;
  const tools = new Map<number, number>();
  const holes: ExcellonHole[] = [];
  const slots: ExcellonSlot[] = [];
  let activeTool: number | null = null;
  let routeStart: ExportPoint | null = null;
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (/^;TYPE=PLATED/i.test(line)) { plated = true; continue; }
    if (/^;TYPE=NON-PLATED/i.test(line)) { plated = false; continue; }
    if (/^METRIC/i.test(line)) { units = 'mm'; zeroSuppression = /LZ/i.test(line) ? 'LZ' : 'TZ'; continue; }
    if (/^INCH/i.test(line)) { units = 'in'; zeroSuppression = /LZ/i.test(line) ? 'LZ' : 'TZ'; continue; }
    const tool = line.match(/^T(\d+)C([\d.]+)$/);
    if (tool) {
      const code = Number(tool[1]);
      if (tools.has(code)) errors.push(`Duplicate tool T${code}.`);
      tools.set(code, Number(tool[2]) * (units === 'in' ? MM_PER_INCH : 1));
      continue;
    }
    const sel = line.match(/^T(\d+)$/);
    if (sel) {
      activeTool = Number(sel[1]);
      if (!tools.has(activeTool)) errors.push(`Selected undefined tool T${activeTool}.`);
      continue;
    }
    const k = units === 'in' ? MM_PER_INCH : 1;
    const diameter = activeTool !== null ? tools.get(activeTool) ?? null : null;
    const slot = line.match(/^X(-?[\d.]+)Y(-?[\d.]+)G85X(-?[\d.]+)Y(-?[\d.]+)$/);
    if (slot) {
      if (diameter === null) errors.push(`Slot at ${line} has no active tool.`);
      slots.push({
        start: { xMm: Number(slot[1]) * k, yMm: Number(slot[2]) * k },
        end: { xMm: Number(slot[3]) * k, yMm: Number(slot[4]) * k },
        diameterMm: diameter ?? 0
      });
      continue;
    }
    const hit = line.match(/^X(-?[\d.]+)Y(-?[\d.]+)$/);
    if (hit) {
      const p = { xMm: Number(hit[1]) * k, yMm: Number(hit[2]) * k };
      if (routeStart) {
        slots.push({ start: routeStart, end: p, diameterMm: diameter ?? 0 });
        routeStart = null;
        continue;
      }
      if (diameter === null) errors.push(`Hole at ${line} has no active tool.`);
      holes.push({ ...p, diameterMm: diameter ?? 0 });
      continue;
    }
    const routed = line.match(/^G01X(-?[\d.]+)Y(-?[\d.]+)$/);
    if (routed) {
      const p = { xMm: Number(routed[1]) * k, yMm: Number(routed[2]) * k };
      if (routeStart) {
        slots.push({ start: routeStart, end: p, diameterMm: diameter ?? 0 });
        routeStart = null;
      }
      continue;
    }
    const rapid = line.match(/^G00X(-?[\d.]+)Y(-?[\d.]+)$/);
    if (rapid) {
      routeStart = { xMm: Number(rapid[1]) * k, yMm: Number(rapid[2]) * k };
      continue;
    }
  }
  return { units, zeroSuppression, plated, tools, holes, slots, errors };
}

/* ------------------------------------------------------------------ */
/* 0445: drill count reconciliation                                    */
/* ------------------------------------------------------------------ */

export interface DrillCountSources {
  /** Holes emitted into the PTH drill file. */
  drillPth: number;
  /** Holes emitted into the NPTH drill file. */
  drillNpth: number;
  /** Copper pads that require a plated hole. */
  padHoles: number;
  /** Vias that require a plated hole. */
  viaHoles: number;
  /** Mechanical/mounting holes that must be non-plated. */
  mountingHoles: number;
}

export interface DrillCountReconciliation {
  ok: boolean;
  expectedPth: number;
  actualPth: number;
  expectedNpth: number;
  actualNpth: number;
  errors: string[];
}

/** Compare exported drill counts against PCB pad + via + mounting-hole counts (0445). */
export function reconcileDrillCounts(s: DrillCountSources): DrillCountReconciliation {
  const errors: string[] = [];
  for (const [name, value] of Object.entries(s)) {
    if (!Number.isInteger(value) || value < 0) errors.push(`${name} must be a non-negative integer (got ${String(value)}).`);
  }
  const expectedPth = s.padHoles + s.viaHoles;
  const expectedNpth = s.mountingHoles;
  if (s.drillPth !== expectedPth) errors.push(`PTH drill count ${s.drillPth} != pad+via holes ${expectedPth}.`);
  if (s.drillNpth !== expectedNpth) errors.push(`NPTH drill count ${s.drillNpth} != mounting holes ${expectedNpth}.`);
  return { ok: errors.length === 0, expectedPth, actualPth: s.drillPth, expectedNpth, actualNpth: s.drillNpth, errors };
}
