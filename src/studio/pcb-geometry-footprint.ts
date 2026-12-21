/* Footprint geometry: courtyard presence/bounds/overlap, 0.1° rotation with exact
 * bounding boxes, mask/paste apertures for custom pads, and per-layer pad stacks
 * with teardrop transitions (strict TS, zero deps).
 */

import { quantizeAngleDeg } from './pcb-geometry-nm.ts';
import {
  isPolygonSimple,
  offsetPolygonMiter,
  pointInPolygon,
  polygonBBox,
  polygonBoundariesIntersect,
  polygonCentroid,
  polygonDistance,
  polygonSignedArea,
  polygonsIntersect,
  rotatePolygon,
  rotatedBBox,
  scalePolygon,
  type Polygon,
  type Pt
} from './pcb-geometry-polygon.ts';

export interface PadLike {
  id: string;
  points: Polygon;
  layer?: string;
}

/* ------------------------------------------------------------------ */
/* 0259: courtyard must exist and bound every pad                      */
/* ------------------------------------------------------------------ */

export interface CourtyardValidation {
  exists: boolean;
  boundsAllPads: boolean;
  errors: string[];
}

/**
 * Validate a footprint courtyard: it must be a simple polygon with ≥3 points that
 * fully contains every pad (including overhanging connector pads), not just the body.
 */
export function validateCourtyard(courtyard: Polygon | null | undefined, pads: PadLike[]): CourtyardValidation {
  const errors: string[] = [];
  if (!courtyard || courtyard.length < 3) {
    return { exists: false, boundsAllPads: false, errors: ['Footprint has no courtyard polygon.'] };
  }
  const simple = isPolygonSimple(courtyard);
  if (!simple.simple) errors.push(`Courtyard is not a simple polygon: ${simple.reason ?? 'self-intersecting'}`);
  for (const pad of pads) {
    const outside = pad.points.filter((p) => !pointInPolygon(p, courtyard));
    if (outside.length > 0) errors.push(`Pad ${pad.id} extends outside the courtyard.`);
    else if (polygonBoundariesIntersect(pad.points, courtyard)) {
      // Intersecting the boundary while all vertices are inside means an edge crosses out.
      errors.push(`Pad ${pad.id} crosses the courtyard boundary.`);
    }
  }
  const boundsAllPads = !errors.some((e) => e.startsWith('Pad '));
  return { exists: true, boundsAllPads, errors };
}

/* ------------------------------------------------------------------ */
/* 0260: courtyard overlap kept separate from copper clearance          */
/* ------------------------------------------------------------------ */

export interface CourtyardOverlap {
  overlap: boolean;
  distanceMm: number;
}

/** Courtyard-to-courtyard check; independent from copper-to-copper clearance. */
export function checkCourtyardOverlap(a: Polygon, b: Polygon): CourtyardOverlap {
  const overlap = polygonsIntersect(a, b);
  return { overlap, distanceMm: overlap ? 0 : Math.round(polygonDistance(a, b) * 1000) / 1000 };
}

export interface DualClearanceReport {
  courtyard: CourtyardOverlap;
  copper: { overlap: boolean; distanceMm: number; ok: boolean };
}

/**
 * Evaluate courtyard and copper clearances separately: two footprints can have
 * overlapping courtyards while their copper is still far apart (or vice versa).
 */
export function evaluateCourtyardAndCopper(
  courtyardA: Polygon,
  courtyardB: Polygon,
  copperA: Polygon,
  copperB: Polygon,
  minCopperClearanceMm = 0.15
): DualClearanceReport {
  const courtyard = checkCourtyardOverlap(courtyardA, courtyardB);
  const copperOverlap = polygonsIntersect(copperA, copperB);
  const copperDist = copperOverlap ? 0 : Math.round(polygonDistance(copperA, copperB) * 1000) / 1000;
  return {
    courtyard,
    copper: { overlap: copperOverlap, distanceMm: copperDist, ok: !copperOverlap && copperDist >= minCopperClearanceMm }
  };
}

/* ------------------------------------------------------------------ */
/* 0261: 0.1° rotation with exact rotated bounding boxes               */
/* ------------------------------------------------------------------ */

export interface RotatedItem {
  angleDeg: number;
  points: Polygon;
  bbox: { minX: number; minY: number; maxX: number; maxY: number } | null;
}

/** Rotate pads/footprints/keepouts/silkscreen by an angle quantized to 0.1°. */
export function rotateItem(points: Polygon, angleDeg: number, pivot: Pt = { x: 0, y: 0 }): RotatedItem {
  const angle = quantizeAngleDeg(angleDeg, 0.1);
  return { angleDeg: angle, points: rotatePolygon(points, pivot, angle), bbox: rotatedBBox(points, angle, pivot) };
}

/* ------------------------------------------------------------------ */
/* 0262: mask expansion and paste reduction for custom pad shapes      */
/* ------------------------------------------------------------------ */

export interface MaskPasteResult {
  maskOk: boolean;
  pasteOk: boolean;
  mask: Polygon | null;
  paste: Polygon | null;
  errors: string[];
}

/**
 * Build solder-mask (pad + expansion) and solder-paste (pad - reduction) apertures for
 * an arbitrary custom pad polygon. Miter offsetting handles concave outlines; when the
 * paste inset would self-intersect, an area-preserving centroid scale is used instead
 * so fine-pitch custom pads still receive a valid, smaller aperture. A reduction that
 * removes the whole pad yields a null aperture rather than negative geometry.
 */
export function computeMaskPasteApertures(
  pad: Polygon,
  opts: { maskExpansionMm: number; pasteReductionMm: number }
): MaskPasteResult {
  const errors: string[] = [];
  const maskExp = Math.max(0, opts.maskExpansionMm);
  const pasteRed = Math.max(0, opts.pasteReductionMm);
  const base = isPolygonSimple(pad);
  if (!base.simple) return { maskOk: false, pasteOk: false, mask: null, paste: null, errors: [base.reason ?? 'Pad polygon is invalid.'] };

  let mask: Polygon | null = pad;
  if (maskExp > 0) {
    const expanded = offsetPolygonMiter(pad, maskExp);
    if (expanded.ok) mask = expanded.points;
    else { mask = null; errors.push(`Mask expansion failed: ${expanded.reason ?? 'offset error'}`); }
  }

  let paste: Polygon | null = pad;
  if (pasteRed > 0) {
    const shrunk = offsetPolygonMiter(pad, -pasteRed);
    if (shrunk.ok) {
      paste = shrunk.points;
    } else {
      // Area-preserving fallback: target A ≈ A - P·r, scale factor sqrt(target / A).
      const area = Math.abs(polygonSignedArea(pad));
      const bbox = polygonBBox(pad);
      const perimeter = bbox ? 2 * (bbox.maxX - bbox.minX + bbox.maxY - bbox.minY) : 0;
      const target = Math.max(0, area - perimeter * pasteRed);
      if (area <= 0 || target <= 0) paste = null;
      else {
        const scaled = scalePolygon(pad, polygonCentroid(pad), Math.sqrt(target / area));
        paste = isPolygonSimple(scaled).simple ? scaled : null;
      }
    }
    if (paste && Math.abs(polygonSignedArea(paste)) < 1e-9) paste = null;
  }
  return { maskOk: mask !== null, pasteOk: paste !== null, mask, paste, errors };
}

/* ------------------------------------------------------------------ */
/* 0264: per-layer pad stacks + teardrop transitions                    */
/* ------------------------------------------------------------------ */

export type PadLayerClass = 'top' | 'inner' | 'bottom';

export interface PadGeometry {
  shape: 'rect' | 'circle' | 'polygon';
  /** Polygon outline for rect/polygon (mm); circle uses diameterMm. */
  points?: Polygon;
  widthMm?: number;
  heightMm?: number;
  diameterMm?: number;
}

export interface PadStack {
  id: string;
  drillMm: number;
  top?: PadGeometry;
  inner?: PadGeometry;
  bottom?: PadGeometry;
}

/** Resolve the geometry used on a layer class, falling back through the stack. */
export function resolvePadForLayer(stack: PadStack, layer: PadLayerClass): PadGeometry | null {
  if (layer === 'top') return stack.top ?? stack.inner ?? stack.bottom ?? null;
  if (layer === 'bottom') return stack.bottom ?? stack.inner ?? stack.top ?? null;
  return stack.inner ?? stack.top ?? stack.bottom ?? null;
}

/** Axis-aligned size of a pad geometry in mm. */
export function padGeometrySize(pad: PadGeometry): { wMm: number; hMm: number } {
  if (pad.shape === 'circle') {
    const d = Math.max(0, pad.diameterMm ?? 0);
    return { wMm: d, hMm: d };
  }
  if (pad.points && pad.points.length >= 3) {
    const b = polygonBBox(pad.points);
    return b ? { wMm: b.maxX - b.minX, hMm: b.maxY - b.minY } : { wMm: 0, hMm: 0 };
  }
  return { wMm: Math.max(0, pad.widthMm ?? 0), hMm: Math.max(0, pad.heightMm ?? 0) };
}

export interface TeardropTransition {
  ok: boolean;
  errors: string[];
  points: Polygon;
}

/**
 * Teardrop fillet flaring a trace into a pad. The trace must be narrower than the pad
 * and the produced quadrilateral must be a simple, non-degenerate polygon.
 */
export function computeTeardropTransition(
  padCenter: Pt,
  padSizeMm: { wMm: number; hMm: number },
  traceWidthMm: number,
  directionRad: number
): TeardropTransition {
  const errors: string[] = [];
  const padRadius = Math.min(padSizeMm.wMm, padSizeMm.hMm) / 2;
  if (!(padRadius > 0)) errors.push('Pad has no usable radius.');
  if (!(traceWidthMm > 0)) errors.push('Trace width must be positive.');
  if (traceWidthMm >= padRadius * 2) errors.push('Trace is not narrower than the pad.');
  if (!Number.isFinite(directionRad)) errors.push('Trace direction must be finite.');
  if (errors.length > 0) return { ok: false, errors, points: [] };
  const len = padRadius * 1.6;
  const perp = directionRad + Math.PI / 2;
  const halfW = traceWidthMm / 2;
  const s = padRadius * 0.85;
  const tip = { x: padCenter.x + Math.cos(directionRad) * len, y: padCenter.y + Math.sin(directionRad) * len };
  const points: Polygon = [
    { x: padCenter.x + Math.cos(perp) * s, y: padCenter.y + Math.sin(perp) * s },
    { x: tip.x + Math.cos(perp) * halfW, y: tip.y + Math.sin(perp) * halfW },
    { x: tip.x - Math.cos(perp) * halfW, y: tip.y - Math.sin(perp) * halfW },
    { x: padCenter.x - Math.cos(perp) * s, y: padCenter.y - Math.sin(perp) * s }
  ];
  const simple = isPolygonSimple(points);
  if (!simple.simple) errors.push(simple.reason ?? 'Teardrop is self-intersecting.');
  return { ok: errors.length === 0, errors, points };
}
