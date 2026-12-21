/* Silkscreen robustness: clipping against solder-mask openings, fab legibility limits,
 * polarity-marker orientation under flip/mirror, and full footprint flipping
 * (strict TS, zero deps).
 */

import {
  pointInPolygon,
  polygonBBox,
  type Polygon,
  type Pt
} from './pcb-geometry-polygon.ts';

/* ------------------------------------------------------------------ */
/* 0269: clip silkscreen against solder-mask openings                   */
/* ------------------------------------------------------------------ */

export interface SilkSegment {
  id: string;
  a: Pt;
  b: Pt;
  widthMm: number;
}

export type MaskAperture =
  | { kind: 'rect'; x: number; y: number; w: number; h: number }
  | { kind: 'circle'; center: Pt; radiusMm: number }
  | { kind: 'polygon'; points: Polygon };

export interface SilkClipReport {
  kept: SilkSegment[];
  removed: SilkSegment[];
  removedLengthMm: number;
  violations: Array<{ segmentId: string; apertureIndex: number }>;
}

function segPoint(a: Pt, b: Pt, t: number): Pt {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** Parameter intervals [t0,t1] of a segment inside an aperture expanded by halfWidth. */
function insideIntervals(seg: SilkSegment, aperture: MaskAperture): Array<[number, number]> {
  const { a, b } = seg;
  const half = Math.max(0, seg.widthMm) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (aperture.kind === 'circle') {
    const r = aperture.radiusMm + half;
    const fx = a.x - aperture.center.x;
    const fy = a.y - aperture.center.y;
    const A = dx * dx + dy * dy;
    if (A < 1e-18) return Math.hypot(fx, fy) <= r ? [[0, 1]] : [];
    const B = 2 * (fx * dx + fy * dy);
    const C = fx * fx + fy * fy - r * r;
    const disc = B * B - 4 * A * C;
    if (disc < 0) return [];
    const sq = Math.sqrt(disc);
    const t0 = (-B - sq) / (2 * A);
    const t1 = (-B + sq) / (2 * A);
    const lo = Math.max(0, Math.min(t0, t1));
    const hi = Math.min(1, Math.max(t0, t1));
    return lo < hi ? [[lo, hi]] : [];
  }
  if (aperture.kind === 'rect') {
    const minX = aperture.x - half;
    const maxX = aperture.x + aperture.w + half;
    const minY = aperture.y - half;
    const maxY = aperture.y + aperture.h + half;
    let t0 = 0;
    let t1 = 1;
    const clip = (p: number, q: number): boolean => {
      if (Math.abs(p) < 1e-18) return q >= 0;
      const r = q / p;
      if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
      else { if (r < t0) return false; if (r < t1) t1 = r; }
      return true;
    };
    if (clip(-dx, a.x - minX) && clip(dx, maxX - a.x) && clip(-dy, a.y - minY) && clip(dy, maxY - a.y) && t0 < t1) {
      return [[t0, t1]];
    }
    return [];
  }
  // Polygon: collect boundary crossings, classify midpoints with even-odd test.
  const ts = new Set<number>([0, 1]);
  const pts = aperture.points;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    if (!p || !q) continue;
    const ex = q.x - p.x;
    const ey = q.y - p.y;
    const den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-18) continue;
    const t = ((p.x - a.x) * ey - (p.y - a.y) * ex) / den;
    const u = ((p.x - a.x) * dy - (p.y - a.y) * dx) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) ts.add(t);
  }
  const sorted = [...ts].sort((x, y) => x - y);
  const out: Array<[number, number]> = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const t0 = sorted[i];
    const t1 = sorted[i + 1];
    if (t0 === undefined || t1 === undefined) continue;
    if (t1 - t0 < 1e-12) continue;
    const mid = segPoint(a, b, (t0 + t1) / 2);
    if (pointInPolygon(mid, pts)) out.push([t0, t1]);
  }
  return out;
}

/** Subtract an inside interval from a list of outside intervals. */
function subtractInterval(intervals: Array<[number, number]>, cut: [number, number]): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const [a, b] of intervals) {
    if (cut[1] <= a || cut[0] >= b) { out.push([a, b]); continue; }
    if (cut[0] > a) out.push([a, cut[0]]);
    if (cut[1] < b) out.push([cut[1], b]);
  }
  return out;
}

/**
 * Clip silkscreen segments against solder-mask openings so ink never lands on a pad.
 * Kept pieces stay outside every aperture; removed pieces are reported as violations.
 */
export function clipSilkToMask(segments: SilkSegment[], apertures: MaskAperture[]): SilkClipReport {
  const kept: SilkSegment[] = [];
  const removed: SilkSegment[] = [];
  const violations: SilkClipReport['violations'] = [];
  let removedLengthMm = 0;
  for (const seg of segments) {
    let intervals: Array<[number, number]> = [[0, 1]];
    const hits: number[] = [];
    apertures.forEach((ap, idx) => {
      const inners = insideIntervals(seg, ap);
      if (inners.length === 0) return;
      hits.push(idx);
      for (const inner of inners) intervals = subtractInterval(intervals, inner);
    });
    for (const [t0, t1] of intervals) {
      if (t1 - t0 < 1e-9) continue;
      kept.push({ id: `${seg.id}#${kept.length}`, a: segPoint(seg.a, seg.b, t0), b: segPoint(seg.a, seg.b, t1), widthMm: seg.widthMm });
    }
    const fullLen = Math.hypot(seg.b.x - seg.a.x, seg.b.y - seg.a.y);
    const keptLen = intervals.reduce((sum, [t0, t1]) => sum + (t1 - t0) * fullLen, 0);
    if (keptLen < fullLen - 1e-9) {
      removedLengthMm += fullLen - keptLen;
      removed.push(seg);
      for (const idx of hits) violations.push({ segmentId: seg.id, apertureIndex: idx });
    }
  }
  return { kept, removed, removedLengthMm: Math.round(removedLengthMm * 1e6) / 1e6, violations };
}

/* ------------------------------------------------------------------ */
/* 0270: minimum silkscreen line width and text height                 */
/* ------------------------------------------------------------------ */

export interface FabSilkProfile {
  id: string;
  minLineWidthMm: number;
  minTextHeightMm: number;
}

export const FAB_SILK_PROFILES: Readonly<Record<'jlcpcb-standard' | 'oshpark' | 'pcbway-advanced', FabSilkProfile>> = Object.freeze({
  'jlcpcb-standard': { id: 'jlcpcb-standard', minLineWidthMm: 0.15, minTextHeightMm: 0.8 },
  oshpark: { id: 'oshpark', minLineWidthMm: 0.152, minTextHeightMm: 1.0 },
  'pcbway-advanced': { id: 'pcbway-advanced', minLineWidthMm: 0.1, minTextHeightMm: 0.7 }
});

export interface SilkPrimitive {
  id: string;
  kind: 'line' | 'text';
  widthMm?: number;
  textHeightMm?: number;
}

export function validateSilkLegibility(primitives: SilkPrimitive[], profile: FabSilkProfile): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  for (const p of primitives) {
    if (p.widthMm !== undefined && p.widthMm < profile.minLineWidthMm) {
      errors.push(`${p.kind} ${p.id} width ${p.widthMm} mm is below ${profile.minLineWidthMm} mm.`);
    }
    if (p.kind === 'text') {
      if (p.textHeightMm === undefined) errors.push(`text ${p.id} has no height.`);
      else if (p.textHeightMm < profile.minTextHeightMm) errors.push(`text ${p.id} height ${p.textHeightMm} mm is below ${profile.minTextHeightMm} mm.`);
    }
  }
  return { ok: errors.length === 0, errors };
}

/* ------------------------------------------------------------------ */
/* 0271: polarity markers stay oriented on flip/mirror                 */
/* ------------------------------------------------------------------ */

export type PolarityMarkerKind = 'pin1-dot' | 'diode-cathode' | 'cap-plus' | 'ic-notch';

export interface PolarityMarker {
  kind: PolarityMarkerKind;
  position: Pt;
  orientationDeg: number;
}

export interface FootprintTransform {
  rotateDeg?: number;
  mirror?: 'none' | 'x' | 'y';
  pivot?: Pt;
}

/** Transform a polarity marker: rotate about pivot, then mirror x (horizontal flip) or y. */
export function transformPolarityMarker(marker: PolarityMarker, transform: FootprintTransform): PolarityMarker {
  const pivot = transform.pivot ?? { x: 0, y: 0 };
  const rot = transform.rotateDeg ?? 0;
  const rad = (rot * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = marker.position.x - pivot.x;
  const dy = marker.position.y - pivot.y;
  let x = pivot.x + dx * cos - dy * sin;
  let y = pivot.y + dx * sin + dy * cos;
  let theta = marker.orientationDeg + rot;
  const mirror = transform.mirror ?? 'none';
  if (mirror === 'x') {
    x = 2 * pivot.x - x;
    theta = 180 - theta;
  } else if (mirror === 'y') {
    y = 2 * pivot.y - y;
    theta = -theta;
  }
  const norm = ((theta % 360) + 360) % 360;
  return { kind: marker.kind, position: { x: Math.round(x * 1e6) / 1e6, y: Math.round(y * 1e6) / 1e6 }, orientationDeg: Math.round(norm * 1e6) / 1e6 };
}

/* ------------------------------------------------------------------ */
/* 0272: flipping a footprint mirrors every layer                     */
/* ------------------------------------------------------------------ */

export type PcbSideLayer =
  | 'F.Cu' | 'B.Cu'
  | 'F.SilkS' | 'B.SilkS'
  | 'F.Paste' | 'B.Paste'
  | 'F.Mask' | 'B.Mask'
  | 'F.CrtYd' | 'B.CrtYd';

export interface FootprintPrimitive {
  id: string;
  layer: PcbSideLayer;
  points: Polygon;
  text?: string;
  /** True when text must be rendered mirrored (bottom-side artwork). */
  mirrored?: boolean | undefined;
}

export interface FootprintModel {
  id: string;
  side: 'top' | 'bottom';
  primitives: FootprintPrimitive[];
}

export function flipLayerName(layer: PcbSideLayer): PcbSideLayer {
  if (layer.startsWith('F.')) return layer.replace('F.', 'B.') as PcbSideLayer;
  if (layer.startsWith('B.')) return layer.replace('B.', 'F.') as PcbSideLayer;
  return layer;
}

/**
 * Flip a footprint to the bottom side: mirror every primitive across the vertical
 * axis through `pivot`, swap F./B. layers for copper, silk, paste, mask and courtyard,
 * and flag text as mirrored.
 */
export function flipFootprintToBottomLayer(fp: FootprintModel, pivot: Pt = { x: 0, y: 0 }): FootprintModel {
  const primitives = fp.primitives.map((p) => ({
    ...p,
    layer: flipLayerName(p.layer),
    points: p.points.map((pt) => ({ x: 2 * pivot.x - pt.x, y: pt.y })),
    mirrored: p.text !== undefined ? !(p.mirrored ?? false) : p.mirrored
  }));
  return { id: fp.id, side: fp.side === 'top' ? 'bottom' : 'top', primitives };
}

/** Bounding box of a footprint's courtyard primitives (mm), or null when absent. */
export function footprintCourtyardBBox(fp: FootprintModel): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const pts = fp.primitives.filter((p) => p.layer.endsWith('CrtYd')).flatMap((p) => p.points);
  return pts.length >= 3 ? polygonBBox(pts) : null;
}
