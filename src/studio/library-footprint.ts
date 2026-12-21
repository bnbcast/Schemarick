/* Footprint integrity: IPC-7351B density/material-condition audit, paste/mask/pin-1
 * checks, THT plating allowance, parametric pad validity, custom-footprint rejection,
 * DRC self-checks, BGA pad naming and silkscreen designator placement
 * (hardening domain 17: 0805 / 0806 / 0807 / 0808 / 0821 / 0835 / 0840 / 0841). */

import { checkAnnularRing } from './pcb-tools.ts';

export interface PadRectMm {
  id: string;
  /** Pad centre in mm. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Plated drill diameter for THT pads. */
  drill?: number;
  net?: string;
  layer?: 'top' | 'bottom' | 'through';
  shape?: 'rect' | 'roundrect' | 'oval' | 'circle';
  /** Paste aperture as a fraction of the copper area (SMD only). Default 0.9. */
  pasteRatio?: number;
  /** Per-side solder-mask expansion in mm. Default 0.05. */
  maskExpansion?: number;
  /** Marks pad 1 explicitly. */
  pin1?: boolean;
}

export interface RectMm {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FootprintLike {
  name: string;
  pads: PadRectMm[];
  courtyard?: RectMm | null;
  body?: RectMm;
  mounting?: 'smd' | 'tht' | 'mixed';
  polarity?: 'none' | 'polarized' | 'diode' | 'led' | 'connector';
  silk?: {
    designator?: string;
    designatorPos?: { x: number; y: number };
    pin1Marker?: { x: number; y: number } | null;
  };
}

export function padRect(p: PadRectMm): RectMm {
  return { x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h };
}

export function rectsOverlap(a: RectMm, b: RectMm, eps = 1e-9): boolean {
  return a.x < b.x + b.w - eps && b.x < a.x + a.w - eps && a.y < b.y + b.h - eps && b.y < a.y + a.h - eps;
}

export function rectContains(outer: RectMm, inner: RectMm, eps = 1e-9): boolean {
  return inner.x >= outer.x - eps && inner.y >= outer.y - eps &&
    inner.x + inner.w <= outer.x + outer.w + eps && inner.y + inner.h <= outer.y + outer.h + eps;
}

function unionRects(rects: readonly RectMm[]): RectMm | null {
  if (!rects.length) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const r of rects) {
    minX = Math.min(minX, r.x); minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.w); maxY = Math.max(maxY, r.y + r.h);
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/* ------------------------------------------------------------------ */
/* 0805: IPC-7351B density levels & courtyard excess                    */
/* ------------------------------------------------------------------ */

export type IpcDensity = 'least' | 'nominal' | 'most';

export interface Ipc7351Goals {
  /** Toe (outer) solder fillet, mm. */
  toeMm: number;
  /** Side (lateral) solder fillet, mm. */
  sideMm: number;
  /** Heel (inner) solder fillet for leaded parts, mm. */
  heelMm: number;
  /** Courtyard excess beyond pad/body extents, mm. */
  courtyardExcessMm: number;
}

/** IPC-7351B density-level solder-joint goals (least A / nominal B / most C). */
export const IPC7351_GOALS: Record<IpcDensity, Ipc7351Goals> = {
  least: { toeMm: 0.15, sideMm: -0.05, heelMm: 0.05, courtyardExcessMm: 0.1 },
  nominal: { toeMm: 0.35, sideMm: 0.05, heelMm: 0.15, courtyardExcessMm: 0.25 },
  most: { toeMm: 0.55, sideMm: 0.15, heelMm: 0.25, courtyardExcessMm: 0.5 }
};

export interface Ipc7351Audit {
  name: string;
  density: IpcDensity | null;
  achieved: { toeMm: number; sideMm: number; heelMm: number; courtyardExcessMm: number | null };
  issues: string[];
}

/**
 * Audit a two-terminal chip footprint against the IPC-7351B material-condition
 * density goals. The nearest density level is selected from the achieved toe fillet;
 * courtyard excess and side fillet are then checked against that level.
 */
export function auditIpc7351Density(fp: FootprintLike, body: { lengthMm: number; widthMm: number }): Ipc7351Audit {
  const issues: string[] = [];
  const pads = fp.pads.filter((p) => p.layer !== 'through');
  let density: IpcDensity | null = null;
  let achieved = { toeMm: NaN, sideMm: NaN, heelMm: NaN, courtyardExcessMm: null as number | null };
  if (pads.length !== 2) {
    issues.push(`Expected exactly 2 SMD pads, found ${pads.length}`);
    return { name: fp.name, density, achieved, issues };
  }
  const [a, b] = pads.slice().sort((p, q) => p.x - q.x || p.y - q.y);
  if (a === undefined || b === undefined) {
    issues.push('Could not determine the two outer pads.');
    return { name: fp.name, density, achieved, issues };
  }
  const span = (b.x + b.w / 2) - (a.x - a.w / 2);
  const gap = (b.x - b.w / 2) - (a.x + a.w / 2);
  const padWidth = (a.h + b.h) / 2;
  const padBounds = unionRects(pads.map(padRect));
  let courtyardExcess: number | null = null;
  if (fp.courtyard && padBounds) {
    const c = fp.courtyard;
    const margins = [
      padBounds.x - c.x,
      padBounds.y - c.y,
      c.x + c.w - (padBounds.x + padBounds.w),
      c.y + c.h - (padBounds.y + padBounds.h)
    ];
    courtyardExcess = round(Math.min(...margins));
  }
  achieved = {
    toeMm: round((span - body.lengthMm) / 2),
    sideMm: round((padWidth - body.widthMm) / 2),
    heelMm: round((body.lengthMm - gap) / 2),
    courtyardExcessMm: courtyardExcess
  };
  if (gap <= 0) issues.push(`Pads overlap or touch (gap ${gap} mm)`);
  density = (['least', 'nominal', 'most'] as IpcDensity[]).reduce((best, d) =>
    Math.abs(IPC7351_GOALS[d].toeMm - achieved.toeMm) < Math.abs(IPC7351_GOALS[best].toeMm - achieved.toeMm) ? d : best, 'nominal' as IpcDensity);
  const goals = IPC7351_GOALS[density];
  // Allow ±0.1 mm for real-world rounding of the nominal land pattern.
  if (Math.abs(achieved.toeMm - goals.toeMm) > 0.1) issues.push(`Toe fillet ${achieved.toeMm} mm outside ${density} goal ${goals.toeMm} ±0.1`);
  if (Math.abs(achieved.sideMm - goals.sideMm) > 0.1) issues.push(`Side fillet ${achieved.sideMm} mm outside ${density} goal ${goals.sideMm} ±0.1`);
  if (achieved.courtyardExcessMm === null) issues.push('Footprint has no courtyard');
  else if (Math.abs(achieved.courtyardExcessMm - goals.courtyardExcessMm) > 0.05) {
    issues.push(`Courtyard excess ${achieved.courtyardExcessMm} mm outside ${density} goal ${goals.courtyardExcessMm} ±0.05`);
  }
  return { name: fp.name, density, achieved, issues };
}

function round(v: number): number {
  return Math.round(v * 1000) / 1000;
}

/* ------------------------------------------------------------------ */
/* 0806: paste / mask / pin-1 orientation                              */
/* ------------------------------------------------------------------ */

export interface PasteMaskAudit {
  name: string;
  issues: string[];
  padCount: number;
  pastePads: number;
  maskPads: number;
  pin1Marked: boolean;
}

export const DEFAULT_MASK_EXPANSION_MM = 0.05;
export const DEFAULT_PASTE_RATIO = 0.9;
/** Below this pitch, paste must be reduced to avoid solder bridging. */
export const FINE_PITCH_MM = 0.5;

/** Validate paste stencil openings, mask expansions and pin-1 markers. */
export function auditPasteMaskPin1(fp: FootprintLike): PasteMaskAudit {
  const issues: string[] = [];
  let pastePads = 0;
  let maskPads = 0;
  for (const pad of fp.pads) {
    if (!(pad.w > 0) || !(pad.h > 0)) { issues.push(`Pad ${pad.id} has non-positive size`); continue; }
    const expansion = pad.maskExpansion ?? DEFAULT_MASK_EXPANSION_MM;
    if (expansion < 0 || expansion > 0.15) issues.push(`Pad ${pad.id} mask expansion ${expansion} mm outside [0, 0.15]`);
    else maskPads++;
    const isSmd = pad.layer !== 'through' && pad.drill === undefined;
    if (isSmd) {
      const ratio = pad.pasteRatio ?? DEFAULT_PASTE_RATIO;
      if (ratio <= 0 || ratio > 1.05) issues.push(`Pad ${pad.id} paste ratio ${ratio} outside (0, 1.05]`);
      else pastePads++;
      // Paste aperture must fit inside the mask opening.
      const pasteW = pad.w * Math.sqrt(ratio);
      const pasteH = pad.h * Math.sqrt(ratio);
      if (pasteW > pad.w + 2 * expansion + 1e-9 || pasteH > pad.h + 2 * expansion + 1e-9) {
        issues.push(`Pad ${pad.id} paste aperture exceeds mask opening`);
      }
    } else if (pad.layer === 'through' && pad.pasteRatio !== undefined) {
      issues.push(`THT pad ${pad.id} must not have a paste aperture unless pin-in-paste is intended`);
    }
  }
  // Pin-1 / polarity orientation.
  const pin1Marked = fp.pads.some((p) => p.pin1) || Boolean(fp.silk?.pin1Marker);
  if (fp.pads.length > 2 && !pin1Marked) issues.push('Multi-pad footprint has no pin-1 marker (pad flag or silkscreen)');
  if (fp.polarity && fp.polarity !== 'none' && !pin1Marked) issues.push(`Polarized footprint (${fp.polarity}) has no orientation marker`);
  // Paste apertures must not overlap each other.
  const paste = fp.pads.filter((p) => p.layer !== 'through').map((p) => {
    const ratio = Math.sqrt(p.pasteRatio ?? DEFAULT_PASTE_RATIO);
    const w = p.w * ratio;
    const h = p.h * ratio;
    return { x: p.x - w / 2, y: p.y - h / 2, w, h };
  });
  for (let i = 0; i < paste.length; i++) {
    for (let j = i + 1; j < paste.length; j++) {
      const pa = paste[i];
      const pb = paste[j];
      if (pa === undefined || pb === undefined) continue;
      if (rectsOverlap(pa, pb)) issues.push(`Paste apertures ${i} and ${j} overlap`);
    }
  }
  const minPitch = minPadCenterDistance(fp.pads);
  if (minPitch !== null && minPitch < FINE_PITCH_MM) {
    for (const pad of fp.pads) {
      if ((pad.pasteRatio ?? DEFAULT_PASTE_RATIO) > 0.9) issues.push(`Pad ${pad.id} on ${minPitch} mm pitch needs paste ratio <= 0.9`);
    }
  }
  return { name: fp.name, issues, padCount: fp.pads.length, pastePads, maskPads, pin1Marked };
}

export function minPadCenterDistance(pads: readonly PadRectMm[]): number | null {
  let min = Infinity;
  for (let i = 0; i < pads.length; i++) {
    for (let j = i + 1; j < pads.length; j++) {
      const pa = pads[i];
      const pb = pads[j];
      if (pa === undefined || pb === undefined) continue;
      min = Math.min(min, Math.hypot(pa.x - pb.x, pa.y - pb.y));
    }
  }
  return Number.isFinite(min) ? round(min) : null;
}

/* ------------------------------------------------------------------ */
/* 0807: THT drill plating allowance                                   */
/* ------------------------------------------------------------------ */

export interface PlatingAllowance {
  leadMm: number;
  drillMm: number;
  allowanceMm: number;
  ok: boolean;
}

/** Recommended plated drill = lead diameter + 0.075 mm, clamped to the IPC allowance window. */
export function platedDrillForLead(leadMm: number): number {
  const lead = Math.max(0.1, leadMm);
  return round(lead + 0.075);
}

/** Check a THT drill against the +0.05 … +0.10 mm plating allowance over the lead diameter. */
export function auditThruHolePlating(pad: Pick<PadRectMm, 'id' | 'drill' | 'w' | 'h'>, leadMm: number, minAnnularRingMm = 0.15): PlatingAllowance & { issues: string[] } {
  const issues: string[] = [];
  const drill = pad.drill ?? 0;
  const allowance = round(drill - leadMm);
  if (drill <= 0) issues.push(`Pad ${pad.id} has no drill`);
  else if (allowance < 0.05 - 1e-9) issues.push(`Pad ${pad.id} drill ${drill} mm is tighter than lead ${leadMm} mm + 0.05`);
  else if (allowance > 0.10 + 1e-9) issues.push(`Pad ${pad.id} drill ${drill} mm exceeds lead ${leadMm} mm + 0.10 (loose lead)`);
  const ring = checkAnnularRing(Math.min(pad.w, pad.h) || drill, drill, minAnnularRingMm);
  if (drill > 0 && !ring.ok) issues.push(`Pad ${pad.id} annular ring ${ring.ringMm} mm < ${minAnnularRingMm} mm`);
  return { leadMm, drillMm: drill, allowanceMm: allowance, ok: issues.length === 0, issues };
}

/* ------------------------------------------------------------------ */
/* 0808: parametric pad validity                                      */
/* ------------------------------------------------------------------ */

export interface ParametricPad {
  index: number;
  xMm: number;
  yMm: number;
}

/** Validate a generated pad set: finite unique coordinates and minimum pitch spacing. */
export function validateParametricPads(pads: readonly ParametricPad[], pitchMm?: number): { ok: boolean; issues: string[] } {
  const issues: string[] = [];
  const seen = new Map<string, number>();
  pads.forEach((pad, i) => {
    if (!Number.isFinite(pad.xMm) || !Number.isFinite(pad.yMm)) issues.push(`Pad ${pad.index} has non-finite coordinates`);
    const key = `${round(pad.xMm)}|${round(pad.yMm)}`;
    if (seen.has(key)) issues.push(`Pads ${seen.get(key)} and ${i} share coordinates ${key}`);
    else seen.set(key, i);
  });
  if (pitchMm !== undefined) {
    for (let i = 0; i < pads.length; i++) {
      for (let j = i + 1; j < pads.length; j++) {
        const pa = pads[i];
        const pb = pads[j];
        if (pa === undefined || pb === undefined) continue;
        const d = Math.hypot(pa.xMm - pb.xMm, pa.yMm - pb.yMm);
        if (d < pitchMm - 1e-6) issues.push(`Pads ${i}/${j} are ${round(d)} mm apart, below pitch ${pitchMm} mm`);
      }
    }
  }
  return { ok: issues.length === 0, issues };
}

/* ------------------------------------------------------------------ */
/* 0821 / 0835: custom footprint validation & DRC self-check          */
/* ------------------------------------------------------------------ */

export interface FootprintValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

/** Reject overlapping different-net pads, zero-size drills, missing courtyards, etc. */
export function validateCustomFootprint(fp: FootprintLike): FootprintValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!fp.name) errors.push('Footprint has no name');
  if (!fp.pads.length) errors.push('Footprint has no pads');
  const ids = new Set<string>();
  for (const pad of fp.pads) {
    if (!pad.id) errors.push('Pad with empty id');
    if (ids.has(pad.id)) errors.push(`Duplicate pad id "${pad.id}"`);
    ids.add(pad.id);
    if (![pad.x, pad.y, pad.w, pad.h].every(Number.isFinite)) errors.push(`Pad ${pad.id} has non-finite geometry`);
    if (!(pad.w > 0) || !(pad.h > 0)) errors.push(`Pad ${pad.id} has zero/negative size`);
    if (pad.drill !== undefined) {
      if (!(pad.drill > 0)) errors.push(`Pad ${pad.id} has zero-size drill`);
      else if (pad.drill >= Math.min(pad.w, pad.h)) errors.push(`Pad ${pad.id} drill ${pad.drill} mm leaves no annular ring`);
      if (pad.layer !== 'through') errors.push(`Pad ${pad.id} has a drill but is not on the through layer`);
    } else if (pad.layer === 'through') {
      errors.push(`Through-hole pad ${pad.id} has no drill`);
    }
  }
  for (let i = 0; i < fp.pads.length; i++) {
    for (let j = i + 1; j < fp.pads.length; j++) {
      const a = fp.pads[i];
      const b = fp.pads[j];
      if (a === undefined || b === undefined) continue;
      if (rectsOverlap(padRect(a), padRect(b))) {
        const sameNet = a.net !== undefined && a.net === b.net;
        if (sameNet) warnings.push(`Same-net pads ${a.id}/${b.id} overlap`);
        else errors.push(`Pads ${a.id}/${b.id} overlap with different nets (${a.net ?? 'none'} vs ${b.net ?? 'none'})`);
      }
    }
  }
  if (!fp.courtyard) errors.push('Footprint has no courtyard');
  else {
    if (!(fp.courtyard.w > 0) || !(fp.courtyard.h > 0)) errors.push('Courtyard has zero/negative size');
    for (const pad of fp.pads) {
      if (!rectContains(fp.courtyard, padRect(pad))) errors.push(`Pad ${pad.id} extends outside the courtyard`);
    }
  }
  if (fp.mounting === 'tht' && !fp.pads.some((p) => p.layer === 'through' || p.drill !== undefined)) {
    errors.push('Footprint is marked THT but has no drilled pads');
  }
  if (fp.mounting === 'smd' && fp.pads.some((p) => p.drill !== undefined)) {
    warnings.push('Footprint is marked SMD but contains drilled pads');
  }
  return { ok: errors.length === 0, errors, warnings };
}

/** Full DRC-style self-check for generated footprints (geometry + paste/mask + pin 1). */
export function selfCheckFootprint(fp: FootprintLike): FootprintValidation {
  const base = validateCustomFootprint(fp);
  const errors = [...base.errors];
  const warnings = [...base.warnings];
  const paste = auditPasteMaskPin1(fp);
  for (const issue of paste.issues) {
    if (/no pin-1|no orientation|paste apertures .* overlap|needs paste ratio/.test(issue)) warnings.push(issue);
    else errors.push(issue);
  }
  return { ok: errors.length === 0, errors, warnings };
}

/** Build a rectangular pad footprint from a parametric pin list (mm). */
export function footprintFromPins(
  name: string,
  pins: ReadonlyArray<{ index: number; xMm: number; yMm: number }>,
  opts: { padW?: number; padH?: number; courtyardMarginMm?: number; pin1?: boolean } = {}
): FootprintLike {
  const padW = opts.padW ?? 0.6;
  const padH = opts.padH ?? 0.6;
  const pads: PadRectMm[] = pins.map((p, i) => ({
    id: String(p.index),
    x: p.xMm,
    y: p.yMm,
    w: padW,
    h: padH,
    layer: 'top',
    net: `N${p.index}`,
    ...(opts.pin1 !== false && i === 0 ? { pin1: true } : {})
  }));
  const bounds = unionRects(pads.map(padRect)) ?? { x: 0, y: 0, w: 1, h: 1 };
  const margin = opts.courtyardMarginMm ?? 0.25;
  return {
    name,
    pads,
    mounting: 'smd',
    polarity: 'none',
    courtyard: { x: bounds.x - margin, y: bounds.y - margin, w: bounds.w + 2 * margin, h: bounds.h + 2 * margin },
    silk: { designator: 'U1', pin1Marker: opts.pin1 === false ? null : { x: pads[0]?.x ?? 0, y: (pads[0]?.y ?? 0) - padH } }
  };
}

/* ------------------------------------------------------------------ */
/* 0840: BGA alphanumeric pad naming                                   */
/* ------------------------------------------------------------------ */

const PAD_ID_RE = /^([A-Za-z]+)(\d+)$/;

/** Split a pad id into its alphabetic row and numeric column parts (`AA4` → [`AA`, 4]). */
export function parsePadId(id: string): { row: string; col: number } | null {
  const m = PAD_ID_RE.exec(String(id).trim());
  if (!m) return null;
  return { row: (m[1] ?? '').toUpperCase(), col: Number(m[2] ?? 0) };
}

/** Natural pad-id comparison: `A2 < A10 < AA1` (never numeric-string sort). */
export function comparePadIds(a: string, b: string): number {
  const pa = parsePadId(a);
  const pb = parsePadId(b);
  if (pa && pb) {
    if (pa.row.length !== pb.row.length) return pa.row.length - pb.row.length;
    if (pa.row !== pb.row) return pa.row < pb.row ? -1 : 1;
    return pa.col - pb.col;
  }
  if (pa) return -1;
  if (pb) return 1;
  return String(a).localeCompare(String(b), undefined, { numeric: true });
}

export function sortPadIds(ids: readonly string[]): string[] {
  return ids.slice().sort(comparePadIds);
}

/** BGA pad name for a 1-based row/column (`AA`, 4) → `AA4`; skips I/O/Q per JEDEC? No: plain letters. */
export function bgaPadName(rowIndex: number, colIndex: number): string {
  const r = Math.max(1, Math.floor(rowIndex));
  const c = Math.max(1, Math.floor(colIndex));
  let letters = '';
  let n = r;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return `${letters}${c}`;
}

/** Complete BGA grid pad ids, already in natural sort order. */
export function bgaGridPadIds(rows: number, cols: number): string[] {
  const ids: string[] = [];
  for (let r = 1; r <= Math.max(0, Math.floor(rows)); r++) {
    for (let c = 1; c <= Math.max(0, Math.floor(cols)); c++) ids.push(bgaPadName(r, c));
  }
  return sortPadIds(ids);
}

/* ------------------------------------------------------------------ */
/* 0841: silkscreen designator placement                              */
/* ------------------------------------------------------------------ */

export interface DesignatorPlacement {
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
  rotationDeg: 0 | 90;
  clearOfBody: boolean;
}

/**
 * Default refdes placement outside the component body: above the body when there is
 * room, otherwise below, then left/right for tall parts. Coordinates are the text anchor.
 */
export function placeSilkDesignator(
  body: RectMm,
  text: { wMm: number; hMm: number },
  opts: { avoid?: RectMm[]; gapMm?: number } = {}
): DesignatorPlacement {
  const gap = opts.gapMm ?? 0.2;
  const avoid = opts.avoid ?? [];
  const candidates: DesignatorPlacement[] = [
    { x: body.x + body.w / 2, y: body.y - gap - text.hMm / 2, anchor: 'middle', rotationDeg: 0, clearOfBody: true },
    { x: body.x + body.w / 2, y: body.y + body.h + gap + text.hMm / 2, anchor: 'middle', rotationDeg: 0, clearOfBody: true },
    { x: body.x - gap - text.hMm / 2, y: body.y + body.h / 2, anchor: 'middle', rotationDeg: 90, clearOfBody: true },
    { x: body.x + body.w + gap + text.hMm / 2, y: body.y + body.h / 2, anchor: 'middle', rotationDeg: 90, clearOfBody: true }
  ];
  for (const c of candidates) {
    const rect: RectMm = c.rotationDeg === 0
      ? { x: c.x - text.wMm / 2, y: c.y - text.hMm / 2, w: text.wMm, h: text.hMm }
      : { x: c.x - text.hMm / 2, y: c.y - text.wMm / 2, w: text.hMm, h: text.wMm };
    if (rectsOverlap(rect, body)) continue;
    if (avoid.some((a) => rectsOverlap(rect, a))) continue;
    return c;
  }
  const fallback = candidates[0];
  if (fallback === undefined) return { x: body.x, y: body.y, anchor: 'middle', rotationDeg: 0, clearOfBody: false };
  return { ...fallback, clearOfBody: false };
}

/* ------------------------------------------------------------------ */
/* 0831: polar-component orientation markings                         */
/* ------------------------------------------------------------------ */

export interface OrientationAudit {
  name: string;
  ok: boolean;
  issues: string[];
}

const POLAR_KINDS = new Set(['polarized', 'diode', 'led', 'connector']);

/** Polarized parts must carry both a pin-1/cathode marker and a silkscreen marker. */
export function auditPolarOrientation(fp: FootprintLike): OrientationAudit {
  const issues: string[] = [];
  if (fp.polarity && POLAR_KINDS.has(fp.polarity)) {
    const padMarked = fp.pads.some((p) => p.pin1);
    const silkMarked = Boolean(fp.silk?.pin1Marker);
    if (!padMarked) issues.push('No pin-1 pad flag');
    if (!silkMarked) issues.push('No silkscreen pin-1/cathode marker');
    if (fp.pads.length > 2 && !fp.pads.some((p) => p.id === '1')) issues.push('No pad named "1"');
  }
  return { name: fp.name, ok: issues.length === 0, issues };
}
