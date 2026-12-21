/* PCB footprint dimensions, net-class trace presets, IPC-2221 calculator & annular-ring DRC (strict TS, zero deps). */

interface SmdFootprint {
  name: string;
  padW: number;
  padH: number;
  pitchMm: number;
}

/** Exact IPC-7351 nominal 2-pad SMD passive footprints in millimeters. */
export const SMD_FOOTPRINTS: Record<'0201' | '0402' | '0603' | '0805' | '1206', SmdFootprint> = {
  '0201': { name: '0201', padW: 0.35, padH: 0.40, pitchMm: 0.55 },
  '0402': { name: '0402', padW: 0.55, padH: 0.60, pitchMm: 0.95 },
  '0603': { name: '0603', padW: 0.80, padH: 0.95, pitchMm: 1.50 },
  '0805': { name: '0805', padW: 1.00, padH: 1.35, pitchMm: 1.90 },
  '1206': { name: '1206', padW: 1.15, padH: 1.80, pitchMm: 2.95 }
};

interface PackageFootprint {
  name: string;
  pins: number;
  pitchMm: number;
  bodyW: number;
  bodyH: number;
  mount: 'THT' | 'SMD';
}

/** Standard discrete/power semiconductor package outlines in millimeters. */
export const POWER_FOOTPRINTS: Record<'TO-92' | 'TO-220' | 'TO-252' | 'TO-263' | 'SOT-23' | 'SOT-223', PackageFootprint> = {
  'TO-92': { name: 'TO-92', pins: 3, pitchMm: 1.27, bodyW: 4.5, bodyH: 3.5, mount: 'THT' },
  'TO-220': { name: 'TO-220', pins: 3, pitchMm: 2.54, bodyW: 10.0, bodyH: 4.5, mount: 'THT' },
  'TO-252': { name: 'TO-252 (DPAK)', pins: 3, pitchMm: 2.28, bodyW: 6.6, bodyH: 6.1, mount: 'SMD' },
  'TO-263': { name: 'TO-263 (D2PAK)', pins: 3, pitchMm: 2.54, bodyW: 10.2, bodyH: 8.7, mount: 'SMD' },
  'SOT-23': { name: 'SOT-23', pins: 3, pitchMm: 0.95, bodyW: 2.9, bodyH: 1.3, mount: 'SMD' },
  'SOT-223': { name: 'SOT-223', pins: 4, pitchMm: 2.30, bodyW: 6.5, bodyH: 3.5, mount: 'SMD' }
};

interface NetClassSpec {
  id: 'signal' | 'power' | 'usb' | 'hv';
  traceMm: number;
  clearanceMm: number;
  viaDrillMm: number;
}

/** Standard PCB trace width & clearance presets per net class. */
export const NET_CLASS_PRESETS: Readonly<Record<NetClassSpec['id'], NetClassSpec>> = Object.freeze({
  signal: { id: 'signal', traceMm: 0.20, clearanceMm: 0.15, viaDrillMm: 0.30 },
  power: { id: 'power', traceMm: 0.60, clearanceMm: 0.25, viaDrillMm: 0.40 },
  usb: { id: 'usb', traceMm: 0.25, clearanceMm: 0.15, viaDrillMm: 0.30 },
  hv: { id: 'hv', traceMm: 0.50, clearanceMm: 1.50, viaDrillMm: 0.45 }
});

/** IPC-2221 external-layer trace current capacity (Amps). */
export function ipc2221CurrentCapacityA(widthMm: number, copperOz = 1, tempRiseC = 10): number {
  const areaMil2 = (widthMm / 0.0254) * (copperOz * 1.378);
  const k = 0.048;
  return k * Math.pow(Math.max(0.1, tempRiseC), 0.44) * Math.pow(Math.max(0.1, areaMil2), 0.725);
}

/** IPC-2221 minimum external-layer trace width (mm) for a given current (Amps). */
export function ipc2221MinTraceWidthMm(currentA: number, copperOz = 1, tempRiseC = 10): number {
  const k = 0.048;
  const areaMil2 = Math.pow(Math.max(0.01, currentA) / (k * Math.pow(Math.max(0.1, tempRiseC), 0.44)), 1 / 0.725);
  const thicknessMil = copperOz * 1.378;
  return (areaMil2 / Math.max(0.1, thicknessMil)) * 0.0254;
}

/** Check whether a plated pad satisfies the minimum annular ring width (mm). */
export function checkAnnularRing(padDiameterMm: number, drillDiameterMm: number, minRingMm = 0.15): {
  ok: boolean;
  ringMm: number;
} {
  const ringMm = Math.max(0, (padDiameterMm - drillDiameterMm) / 2);
  return { ok: ringMm >= minRingMm, ringMm: Math.round(ringMm * 1000) / 1000 };
}

/** Standard IC package outlines (mm): SOIC, SSOP, TSSOP, MSOP, QFP, LQFP, QFN, BGA. */
export const IC_FOOTPRINTS: Record<
  'SOIC-8' | 'SSOP-16' | 'TSSOP-20' | 'MSOP-8' | 'QFP-32' | 'LQFP-48' | 'QFN-24' | 'BGA-64',
  PackageFootprint
> = {
  'SOIC-8': { name: 'SOIC-8', pins: 8, pitchMm: 1.27, bodyW: 4.9, bodyH: 3.9, mount: 'SMD' },
  'SSOP-16': { name: 'SSOP-16', pins: 16, pitchMm: 0.65, bodyW: 6.2, bodyH: 4.4, mount: 'SMD' },
  'TSSOP-20': { name: 'TSSOP-20', pins: 20, pitchMm: 0.65, bodyW: 6.5, bodyH: 4.4, mount: 'SMD' },
  'MSOP-8': { name: 'MSOP-8', pins: 8, pitchMm: 0.65, bodyW: 3.0, bodyH: 3.0, mount: 'SMD' },
  'QFP-32': { name: 'QFP-32', pins: 32, pitchMm: 0.80, bodyW: 7.0, bodyH: 7.0, mount: 'SMD' },
  'LQFP-48': { name: 'LQFP-48', pins: 48, pitchMm: 0.50, bodyW: 7.0, bodyH: 7.0, mount: 'SMD' },
  'QFN-24': { name: 'QFN-24', pins: 24, pitchMm: 0.50, bodyW: 4.0, bodyH: 4.0, mount: 'SMD' },
  'BGA-64': { name: 'BGA-64', pins: 64, pitchMm: 0.80, bodyW: 8.0, bodyH: 8.0, mount: 'SMD' }
};

interface ModuleLandPattern {
  name: string;
  bodyW: number;
  bodyH: number;
  pitchMm: number;
  padsPerSide: number;
  bottomPads?: number;
  exposedPadMm?: [number, number];
  castellated?: boolean;
  antennaKeepoutMm?: [number, number];
}

/** ESP32-WROOM-32 / S3 land pattern with thermal/GND exposed pad and antenna keepout (mm). */
export const ESP32_WROOM_LAND_PATTERN: ModuleLandPattern = {
  name: 'ESP32-WROOM-32',
  bodyW: 18.0,
  bodyH: 25.5,
  pitchMm: 1.27,
  padsPerSide: 14,
  bottomPads: 10,
  exposedPadMm: [5.0, 5.0],
  antennaKeepoutMm: [18.0, 6.0]
};

/** Raspberry Pi Pico 40-pin castellated edge-hole footprint (mm). */
export const RPI_PICO_LAND_PATTERN: ModuleLandPattern = {
  name: 'Raspberry Pi Pico',
  bodyW: 21.0,
  bodyH: 51.0,
  pitchMm: 2.54,
  padsPerSide: 20,
  castellated: true
};

interface PanelPlan {
  panelW: number;
  panelH: number;
  cols: number;
  rows: number;
  totalBoards: number;
  mode: 'v-score' | 'mouse-bite';
  vScoreLinesMm: { x: number[]; y: number[] };
  mouseBiteCentersMm: Array<{ x: number; y: number }>;
}

/** Compute panelized board grid with V-score lines or mouse-bite breakaway tab centers (mm). */
export function planPanelLayout(
  boardW: number,
  boardH: number,
  cols: number,
  rows: number,
  opts?: { mode?: 'v-score' | 'mouse-bite'; gapMm?: number; railMm?: number }
): PanelPlan {
  const mode = opts?.mode ?? 'v-score';
  const gapMm = mode === 'v-score' ? 0 : (opts?.gapMm ?? 2.0);
  const railMm = opts?.railMm ?? 5.0;
  const c = Math.max(1, Math.floor(cols));
  const r = Math.max(1, Math.floor(rows));
  const panelW = railMm * 2 + c * boardW + (c - 1) * gapMm;
  const panelH = railMm * 2 + r * boardH + (r - 1) * gapMm;
  const xLines: number[] = [];
  const yLines: number[] = [];
  const tabs: Array<{ x: number; y: number }> = [];

  if (mode === 'v-score') {
    for (let i = 0; i <= c; i++) xLines.push(Math.round((railMm + i * boardW) * 100) / 100);
    for (let j = 0; j <= r; j++) yLines.push(Math.round((railMm + j * boardH) * 100) / 100);
  } else {
    for (let i = 0; i < c - 1; i++) {
      const tx = railMm + (i + 1) * boardW + i * gapMm + gapMm / 2;
      for (let j = 0; j < r; j++) {
        tabs.push({ x: Math.round(tx * 100) / 100, y: Math.round((railMm + j * (boardH + gapMm) + boardH / 2) * 100) / 100 });
      }
    }
  }
  return { panelW, panelH, cols: c, rows: r, totalBoards: c * r, mode, vScoreLinesMm: { x: xLines, y: yLines }, mouseBiteCentersMm: tabs };
}

interface Point2D {
  x: number;
  y: number;
}

function pointToSegmentDist(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function segmentsIntersect(a1: Point2D, a2: Point2D, b1: Point2D, b2: Point2D): boolean {
  const cross = (o: Point2D, u: Point2D, v: Point2D) => (u.x - o.x) * (v.y - o.y) - (u.y - o.y) * (v.x - o.x);
  const d1 = cross(b1, b2, a1);
  const d2 = cross(b1, b2, a2);
  const d3 = cross(a1, a2, b1);
  const d4 = cross(a1, a2, b2);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/** DRC: Minimum edge-to-edge clearance between two copper trace segments (mm). */
export function checkSegmentClearance(
  a1: Point2D,
  a2: Point2D,
  widthA: number,
  b1: Point2D,
  b2: Point2D,
  widthB: number,
  minClearanceMm = 0.15
): { ok: boolean; clearanceMm: number } {
  const centerDist = segmentsIntersect(a1, a2, b1, b2)
    ? 0
    : Math.min(
        pointToSegmentDist(a1, b1, b2),
        pointToSegmentDist(a2, b1, b2),
        pointToSegmentDist(b1, a1, a2),
        pointToSegmentDist(b2, a1, a2)
      );
  const clearanceMm = Math.round((centerDist - (widthA + widthB) / 2) * 1000) / 1000;
  return { ok: clearanceMm >= minClearanceMm, clearanceMm };
}

/** DRC: Minimum edge-to-edge clearance between two circular pads or a pad and a trace (mm). */
export function checkPadToPadClearance(
  a: Point2D,
  diamA: number,
  b: Point2D,
  diamB: number,
  minClearanceMm = 0.15
): { ok: boolean; clearanceMm: number } {
  const clearanceMm = Math.round((Math.hypot(a.x - b.x, a.y - b.y) - (diamA + diamB) / 2) * 1000) / 1000;
  return { ok: clearanceMm >= minClearanceMm, clearanceMm };
}

/** DRC: Check whether a circular copper feature clears all four edges of a rectangular board (mm). */
export function checkEdgeClearance(
  p: Point2D,
  radiusMm: number,
  boardW: number,
  boardH: number,
  minEdgeMm = 0.30
): { ok: boolean; clearanceMm: number } {
  const clearanceMm = Math.round(
    (Math.min(p.x, boardW - p.x, p.y, boardH - p.y) - radiusMm) * 1000
  ) / 1000;
  return { ok: clearanceMm >= minEdgeMm, clearanceMm };
}

/** DRC: Check minimum hole diameter and drill-wall-to-drill-wall clearance (mm). */
export function checkDrillClearance(
  a: Point2D,
  drillA: number,
  b: Point2D,
  drillB: number,
  opts?: { minHoleMm?: number; minWallMm?: number }
): { ok: boolean; wallMm: number; minHoleOk: boolean } {
  const minHoleMm = opts?.minHoleMm ?? 0.20;
  const minWallMm = opts?.minWallMm ?? 0.25;
  const wallMm = Math.round((Math.hypot(a.x - b.x, a.y - b.y) - (drillA + drillB) / 2) * 1000) / 1000;
  const minHoleOk = drillA >= minHoleMm && drillB >= minHoleMm;
  return { ok: minHoleOk && wallMm >= minWallMm, wallMm, minHoleOk };
}

/** DRC: Detect acute (< 90°) acid-trap bends along a polyline trace. */
export function detectAcidTraps(points: Point2D[], minAngleDeg = 90): Array<{ index: number; angleDeg: number }> {
  const hits: Array<{ index: number; angleDeg: number }> = [];
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    const next = points[i + 1];
    if (!prev || !cur || !next) continue;
    const ux = prev.x - cur.x;
    const uy = prev.y - cur.y;
    const vx = next.x - cur.x;
    const vy = next.y - cur.y;
    const mag = Math.hypot(ux, uy) * Math.hypot(vx, vy);
    if (mag < 1e-9) continue;
    const cos = Math.max(-1, Math.min(1, (ux * vx + uy * vy) / mag));
    const angleDeg = Math.round((Math.acos(cos) * 180) / Math.PI * 10) / 10;
    if (angleDeg < minAngleDeg) hits.push({ index: i, angleDeg });
  }
  return hits;
}

/* ------------------------------------------------------------------ */
/* 0287: reject negative/zero trace widths, drills and mask expansions */
/* ------------------------------------------------------------------ */

export interface PcbDimensionRule {
  label: string;
  minMm: number;
  maxMm: number;
  allowZero?: boolean;
}

export interface PcbDimensionResult {
  ok: boolean;
  valueMm: number;
  error?: string;
}

export const PCB_DIMENSION_RULES: Record<'traceWidth' | 'drill' | 'maskExpansion' | 'pasteReduction' | 'clearance', PcbDimensionRule> = {
  traceWidth: { label: 'Trace width', minMm: 0.05, maxMm: 10 },
  drill: { label: 'Drill size', minMm: 0.1, maxMm: 6.5 },
  maskExpansion: { label: 'Mask expansion', minMm: 0, maxMm: 1, allowZero: true },
  pasteReduction: { label: 'Paste reduction', minMm: 0, maxMm: 1, allowZero: true },
  clearance: { label: 'Clearance', minMm: 0.05, maxMm: 5 }
};

/** Validate one property-inspector dimension, rejecting NaN, negative and zero-where-invalid values. */
export function validatePcbDimension(value: number, rule: PcbDimensionRule): PcbDimensionResult {
  if (!Number.isFinite(value)) return { ok: false, valueMm: 0, error: `${rule.label} must be a finite number.` };
  if (value < 0) return { ok: false, valueMm: 0, error: `${rule.label} must not be negative.` };
  if (value === 0 && !rule.allowZero) return { ok: false, valueMm: 0, error: `${rule.label} must be greater than zero.` };
  if (value < rule.minMm) return { ok: false, valueMm: value, error: `${rule.label} ${value} mm is below the ${rule.minMm} mm minimum.` };
  if (value > rule.maxMm) return { ok: false, valueMm: value, error: `${rule.label} ${value} mm exceeds the ${rule.maxMm} mm maximum.` };
  return { ok: true, valueMm: value };
}

/** Validate a batch of inspector fields at once, returning sanitized values and errors. */
export function validateInspectorDimensions(input: {
  traceWidthMm?: number;
  drillMm?: number;
  maskExpansionMm?: number;
  pasteReductionMm?: number;
}): { ok: boolean; errors: string[]; values: Record<string, number> } {
  const errors: string[] = [];
  const values: Record<string, number> = {};
  const checks: Array<[keyof typeof PCB_DIMENSION_RULES, keyof typeof input]> = [
    ['traceWidth', 'traceWidthMm'],
    ['drill', 'drillMm'],
    ['maskExpansion', 'maskExpansionMm'],
    ['pasteReduction', 'pasteReductionMm']
  ];
  for (const [ruleKey, inputKey] of checks) {
    const raw = input[inputKey];
    if (raw === undefined) continue;
    const res = validatePcbDimension(raw, PCB_DIMENSION_RULES[ruleKey]);
    if (res.ok) values[inputKey] = res.valueMm;
    else errors.push(res.error ?? 'Invalid dimension.');
  }
  return { ok: errors.length === 0, errors, values };
}
