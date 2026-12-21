/* Board outline closure, milled slots / NPTH cutouts, per-feature edge clearance and
 * exact arc serialization for Gerber output (strict TS, zero deps).
 */

import { mmToNm } from './pcb-geometry-nm.ts';
import {
  pointInPolygon,
  polygonBoundaryDistance,
  polygonDistance,
  type Polygon,
  type Pt
} from './pcb-geometry-polygon.ts';

export interface OutlineLike {
  widthMm: number;
  heightMm: number;
  vertices: Pt[];
  cutouts: Array<{ xMm: number; yMm: number; wMm: number; hMm: number }>;
}

export function boardRectPolygon(board: { widthMm: number; heightMm: number }): Polygon {
  return [
    { x: 0, y: 0 },
    { x: board.widthMm, y: 0 },
    { x: board.widthMm, y: board.heightMm },
    { x: 0, y: board.heightMm }
  ];
}

/* ------------------------------------------------------------------ */
/* 0257: outline closure within 1 µm before Gerber export              */
/* ------------------------------------------------------------------ */

export interface OutlineClosureResult {
  closed: boolean;
  gapMm: number;
  gapNm: number;
  toleranceNm: number;
  errors: string[];
}

/**
 * Validate an explicit outline path is closed within `toleranceNm` (default 1 µm).
 * The path must have at least 3 finite points and its last point must coincide with
 * the first within tolerance; otherwise the Gerber region would be an open contour.
 */
export function checkOutlineClosure(points: Pt[], toleranceNm = 1000): OutlineClosureResult {
  const errors: string[] = [];
  if (points.length < 3) errors.push('Outline path requires at least 3 points.');
  points.forEach((p, i) => {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) errors.push(`Outline point ${i} is not finite.`);
  });
  const first = points[0];
  const last = points[points.length - 1];
  const gapMm = first && last && Number.isFinite(first.x) && Number.isFinite(last.x)
    ? Math.hypot(last.x - first.x, last.y - first.y)
    : Number.POSITIVE_INFINITY;
  const gapNm = Number.isFinite(gapMm) ? Math.round(gapMm * 1e6) : Number.POSITIVE_INFINITY;
  const closed = points.length >= 3 && gapNm <= toleranceNm;
  if (!closed && Number.isFinite(gapNm)) {
    errors.push(`Outline is open by ${gapNm} nm (tolerance ${toleranceNm} nm).`);
  }
  return { closed, gapMm, gapNm, toleranceNm, errors };
}

/** Convert an implicitly-closed vertex ring into an explicit closed path (first point repeated). */
export function closeOutlinePath(points: Pt[]): Pt[] {
  if (points.length === 0) return [];
  const first = points[0];
  if (!first) return [];
  return [...points, { x: first.x, y: first.y }];
}

/* ------------------------------------------------------------------ */
/* 0258: milled slots, non-plated holes, routed cutouts + clearances    */
/* ------------------------------------------------------------------ */

export type CutoutKind = 'milled-slot' | 'npth' | 'routed-cutout' | 'plated-slot';

export interface BoardCutoutFeature {
  id: string;
  kind: CutoutKind;
  /** Closed ring in mm. */
  points: Polygon;
  /** Plating flag; NPTH must be false, plated slots must be true. */
  plated?: boolean;
}

export interface CutoutClearanceRules {
  /** Minimum copper-to-cutout clearance per kind (mm). */
  copperClearanceMm: Partial<Record<CutoutKind, number>>;
  /** Minimum cutout-to-board-edge clearance (mm). */
  boardEdgeClearanceMm: number;
  /** Minimum routed slot width (tool diameter) in mm. */
  minSlotWidthMm: number;
}

export const DEFAULT_CUTOUT_RULES: CutoutClearanceRules = {
  copperClearanceMm: { 'milled-slot': 0.30, npth: 0.50, 'routed-cutout': 0.50, 'plated-slot': 0.25 },
  boardEdgeClearanceMm: 0.5,
  minSlotWidthMm: 0.8
};

export interface CutoutValidation {
  id: string;
  ok: boolean;
  errors: string[];
  /** Narrowest slot dimension measured from the ring bounding box (mm). */
  widthMm: number;
}

/** Validate a board cutout feature against the board and the clearance rules. */
export function validateCutoutFeature(
  feature: BoardCutoutFeature,
  board: { widthMm: number; heightMm: number },
  rules: CutoutClearanceRules = DEFAULT_CUTOUT_RULES
): CutoutValidation {
  const errors: string[] = [];
  if (feature.points.length < 3) errors.push('Cutout ring requires at least 3 points.');
  feature.points.forEach((p, i) => {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) errors.push(`Cutout point ${i} is not finite.`);
  });
  const xs = feature.points.map((p) => p.x);
  const ys = feature.points.map((p) => p.y);
  const widthMm = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  if (!(widthMm >= rules.minSlotWidthMm)) errors.push(`Cutout width ${widthMm.toFixed(2)} mm is below the ${rules.minSlotWidthMm} mm minimum.`);

  if (feature.kind === 'npth' && feature.plated === true) errors.push('NPTH cutout must not be plated.');
  if (feature.kind === 'plated-slot' && feature.plated === false) errors.push('Plated slot must be marked plated.');

  const rect = boardRectPolygon(board);
  const inside = feature.points.every((p) => pointInPolygon(p, rect));
  if (!inside) errors.push('Cutout extends outside the board outline.');
  const edgeDist = inside ? polygonBoundaryDistance(feature.points, rect) : 0;
  if (inside && edgeDist < rules.boardEdgeClearanceMm) {
    errors.push(`Cutout is ${edgeDist.toFixed(3)} mm from the board edge; requires ${rules.boardEdgeClearanceMm} mm.`);
  }
  return { id: feature.id, ok: errors.length === 0, errors, widthMm: Math.round(widthMm * 1000) / 1000 };
}

/** Edge-to-edge clearance between a cutout ring and a copper polygon (mm; 0 when overlapping). */
export function cutoutToCopperClearance(cutout: BoardCutoutFeature, copper: Polygon): number {
  return Math.round(polygonDistance(cutout.points, copper) * 1000) / 1000;
}

/** Validate a cutout against copper features using per-kind copper clearance rules. */
export function validateCutoutCopperClearance(
  cutout: BoardCutoutFeature,
  copperFeatures: Array<{ id: string; points: Polygon }>,
  rules: CutoutClearanceRules = DEFAULT_CUTOUT_RULES
): { ok: boolean; violations: Array<{ copperId: string; clearanceMm: number; requiredMm: number }> } {
  const requiredMm = rules.copperClearanceMm[cutout.kind] ?? 0.3;
  const violations = copperFeatures
    .map((c) => ({ copperId: c.id, clearanceMm: cutoutToCopperClearance(cutout, c.points), requiredMm }))
    .filter((v) => v.clearanceMm < requiredMm);
  return { ok: violations.length === 0, violations };
}

/* ------------------------------------------------------------------ */
/* 0280: per-feature board edge clearance                              */
/* ------------------------------------------------------------------ */

export type EdgeFeatureKind = 'track' | 'pour' | 'smd-pad' | 'tht-hole';

export interface EdgeFeature {
  id: string;
  kind: EdgeFeatureKind;
  /** Polygon footprint (track/pour/pad copper). */
  points?: Polygon;
  /** Center for circular features (THT hole). */
  center?: Pt;
  radiusMm?: number;
}

export type EdgeClearanceRules = Record<EdgeFeatureKind, number>;

export const DEFAULT_EDGE_CLEARANCE_RULES: EdgeClearanceRules = {
  track: 0.25,
  pour: 0.30,
  'smd-pad': 0.30,
  'tht-hole': 0.50
};

export interface EdgeClearanceResult {
  id: string;
  kind: EdgeFeatureKind;
  ok: boolean;
  clearanceMm: number;
  requiredMm: number;
  errors: string[];
}

/** Validate edge clearance separately for tracks, pours, SMD pads and THT holes. */
export function validateBoardEdgeClearances(
  features: EdgeFeature[],
  board: { widthMm: number; heightMm: number },
  rules: EdgeClearanceRules = DEFAULT_EDGE_CLEARANCE_RULES
): EdgeClearanceResult[] {
  const rect = boardRectPolygon(board);
  return features.map((f) => {
    const errors: string[] = [];
    const requiredMm = rules[f.kind];
    let clearanceMm = 0;
    if (f.points && f.points.length >= 3) {
      const inside = f.points.every((p) => pointInPolygon(p, rect));
      if (!inside) errors.push('Feature extends outside the board outline.');
      clearanceMm = polygonBoundaryDistance(f.points, rect);
    } else if (f.center && Number.isFinite(f.radiusMm)) {
      const r = Math.max(0, f.radiusMm ?? 0);
      const c = f.center;
      const inside = c.x - r >= -1e-9 && c.x + r <= board.widthMm + 1e-9 && c.y - r >= -1e-9 && c.y + r <= board.heightMm + 1e-9;
      if (!inside) errors.push('Hole extends outside the board outline.');
      clearanceMm = Math.min(c.x, board.widthMm - c.x, c.y, board.heightMm - c.y) - r;
    } else {
      errors.push('Feature has no usable geometry.');
    }
    clearanceMm = Math.round(clearanceMm * 1000) / 1000;
    if (clearanceMm < requiredMm) errors.push(`Edge clearance ${clearanceMm} mm is below ${requiredMm} mm for ${f.kind}.`);
    return { id: f.id, kind: f.kind, ok: errors.length === 0, clearanceMm, requiredMm, errors };
  });
}

/* ------------------------------------------------------------------ */
/* 0281: exact arc serialization (no jagged chords / inverted sweeps)   */
/* ------------------------------------------------------------------ */

export interface ArcSpec {
  cx: number;
  cy: number;
  radiusMm: number;
  startAngleDeg: number;
  /** Signed sweep: positive = counter-clockwise, negative = clockwise. */
  sweepAngleDeg: number;
}

export interface ArcValidation {
  ok: boolean;
  errors: string[];
  startAngleDeg: number;
  endAngleDeg: number;
  sweepAngleDeg: number;
  clockwise: boolean;
}

export function arcStartPoint(arc: ArcSpec): Pt {
  const a = (arc.startAngleDeg * Math.PI) / 180;
  return { x: arc.cx + Math.cos(a) * arc.radiusMm, y: arc.cy + Math.sin(a) * arc.radiusMm };
}

export function arcEndPoint(arc: ArcSpec): Pt {
  const a = ((arc.startAngleDeg + arc.sweepAngleDeg) * Math.PI) / 180;
  return { x: arc.cx + Math.cos(a) * arc.radiusMm, y: arc.cy + Math.sin(a) * arc.radiusMm };
}

/** Validate an arc: finite center/radius, non-zero sweep, |sweep| ≤ 360°. */
export function validateArc(arc: ArcSpec): ArcValidation {
  const errors: string[] = [];
  if (![arc.cx, arc.cy, arc.radiusMm, arc.startAngleDeg, arc.sweepAngleDeg].every(Number.isFinite)) errors.push('Arc contains non-finite values.');
  if (!(arc.radiusMm > 0)) errors.push('Arc radius must be positive.');
  if (arc.sweepAngleDeg === 0) errors.push('Arc sweep must be non-zero.');
  if (Math.abs(arc.sweepAngleDeg) > 360) errors.push('Arc sweep must not exceed 360°.');
  const start = ((arc.startAngleDeg % 360) + 360) % 360;
  const end = ((arc.startAngleDeg + arc.sweepAngleDeg) % 360 + 360) % 360;
  return {
    ok: errors.length === 0,
    errors,
    startAngleDeg: start,
    endAngleDeg: end,
    sweepAngleDeg: arc.sweepAngleDeg,
    clockwise: arc.sweepAngleDeg < 0
  };
}

/** Adaptive arc tessellation honoring a maximum chord error (sagitta) in mm. */
export function arcToPolyline(arc: ArcSpec, maxChordErrorMm = 0.005): Pt[] {
  if (!validateArc(arc).ok) return [];
  const r = arc.radiusMm;
  const err = Math.max(1e-6, maxChordErrorMm);
  const maxStep = r > err ? 2 * Math.acos(1 - err / r) : Math.PI / 2;
  const sweepRad = (Math.abs(arc.sweepAngleDeg) * Math.PI) / 180;
  const n = Math.max(2, Math.min(4096, Math.ceil(sweepRad / Math.max(1e-3, Math.min(maxStep, Math.PI / 2)))));
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = ((arc.startAngleDeg + (arc.sweepAngleDeg * i) / n) * Math.PI) / 180;
    pts.push({ x: arc.cx + Math.cos(a) * r, y: arc.cy + Math.sin(a) * r });
  }
  return pts;
}

/** SVG arc path preserving sweep direction (large-arc flag for sweeps > 180°). */
export function arcSvgPath(arc: ArcSpec): string {
  const v = validateArc(arc);
  if (!v.ok) return '';
  const start = arcStartPoint(arc);
  const end = arcEndPoint(arc);
  const large = Math.abs(arc.sweepAngleDeg) > 180 ? 1 : 0;
  const sweepFlag = arc.sweepAngleDeg > 0 ? 1 : 0; // SVG y-down; documented mapping
  return `M ${start.x.toFixed(4)} ${start.y.toFixed(4)} A ${arc.radiusMm} ${arc.radiusMm} 0 ${large} ${sweepFlag} ${end.x.toFixed(4)} ${end.y.toFixed(4)}`;
}

/** Gerber 4.6 coordinate (integer nanometers, since 1 unit = 1e-6 mm = 1 nm). */
export function gerberCoordNm(mm: number): number {
  return mmToNm(mm);
}

export interface GerberArcSerialization {
  valid: boolean;
  errors: string[];
  /** Gerber command block: G75 multi-quadrant, then G02/G03 ... D01. */
  gcode: string;
}

/**
 * Serialize an arc as a Gerber multi-quadrant (G75) arc with I/J center offsets and an
 * X/Y endpoint, all in 4.6 mm coordinates. CW uses G02, CCW uses G03.
 */
export function serializeArcGerber(arc: ArcSpec): GerberArcSerialization {
  const v = validateArc(arc);
  if (!v.ok) return { valid: false, errors: v.errors, gcode: '' };
  const start = arcStartPoint(arc);
  const end = arcEndPoint(arc);
  const i = mmToNm(arc.cx - start.x);
  const j = mmToNm(arc.cy - start.y);
  const x = mmToNm(end.x);
  const y = mmToNm(end.y);
  const op = arc.sweepAngleDeg > 0 ? 'G03' : 'G02';
  const gcode = `G75*${op}X${x}Y${y}I${i}J${j}D01*`;
  return { valid: true, errors: [], gcode };
}

/** True when a tessellated polyline bends in the opposite direction from the arc sweep. */
export function detectInvertedSweep(arc: ArcSpec, polyline: Pt[]): boolean {
  if (polyline.length < 3 || arc.sweepAngleDeg === 0) return false;
  let turns = 0;
  for (let i = 1; i < polyline.length - 1; i++) {
    const prev = polyline[i - 1];
    const cur = polyline[i];
    const next = polyline[i + 1];
    if (!prev || !cur || !next) continue;
    const ax = cur.x - prev.x;
    const ay = cur.y - prev.y;
    const bx = next.x - cur.x;
    const by = next.y - cur.y;
    turns += Math.sign(ax * by - ay * bx);
  }
  if (turns === 0) return false;
  return Math.sign(turns) !== Math.sign(arc.sweepAngleDeg);
}
