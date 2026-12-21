/* DXF board-outline importer: ASCII group-code parser supporting LINE, ARC, CIRCLE,
 * LWPOLYLINE with bulges, and NURBS SPLINE entities, honoring layer filters and
 * $INSUNITS unit scaling (mm/inch/cm/m/...). Strict TS, zero deps.
 */

import { arcToPolyline } from './pcb-geometry-outline.ts';
import type { Pt } from './pcb-geometry-polygon.ts';

export interface DxfPath {
  layer: string;
  sourceType: string;
  kind: 'line' | 'arc' | 'circle' | 'polyline' | 'spline';
  points: Pt[];
  closed: boolean;
}

export type DxfUnitName = 'unitless' | 'inch' | 'feet' | 'mm' | 'cm' | 'm' | 'microinch' | 'mil' | 'yard' | 'micron' | 'dm' | 'unknown';

export interface DxfImportResult {
  ok: boolean;
  unitScaleMm: number;
  unitName: DxfUnitName;
  layers: string[];
  paths: DxfPath[];
  errors: string[];
  warnings: string[];
}

interface Pair { code: number; value: string }

const INSUNITS: Record<number, { name: DxfUnitName; scaleMm: number }> = {
  0: { name: 'unitless', scaleMm: 1 },
  1: { name: 'inch', scaleMm: 25.4 },
  2: { name: 'feet', scaleMm: 304.8 },
  4: { name: 'mm', scaleMm: 1 },
  5: { name: 'cm', scaleMm: 10 },
  6: { name: 'm', scaleMm: 1000 },
  8: { name: 'microinch', scaleMm: 0.0000254 },
  9: { name: 'mil', scaleMm: 0.0254 },
  10: { name: 'yard', scaleMm: 914.4 },
  13: { name: 'micron', scaleMm: 0.001 },
  14: { name: 'dm', scaleMm: 100 }
};

function parsePairs(text: string): Pair[] {
  const lines = text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '');
  const pairs: Pair[] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const codeLine = lines[i];
    const valueLine = lines[i + 1];
    if (codeLine === undefined || valueLine === undefined) continue;
    const code = Number.parseInt(codeLine, 10);
    if (!Number.isFinite(code)) continue;
    pairs.push({ code, value: valueLine });
  }
  return pairs;
}

interface RawEntity { type: string; pairs: Pair[] }

function collectEntities(pairs: Pair[]): RawEntity[] {
  const entities: RawEntity[] = [];
  let inEntities = false;
  let current: RawEntity | null = null;
  for (const p of pairs) {
    if (p.code === 0) {
      const type = p.value.toUpperCase();
      if (type === 'SECTION') { current = null; continue; }
      if (type === 'ENDSEC') {
        if (current) entities.push(current);
        current = null;
        inEntities = false;
        continue;
      }
      if (!inEntities) { current = null; continue; }
      if (current) entities.push(current);
      current = { type, pairs: [] };
      continue;
    }
    if (p.code === 2 && p.value.toUpperCase() === 'ENTITIES' && !current) { inEntities = true; continue; }
    if (inEntities && current) current.pairs.push(p);
  }
  if (current) entities.push(current);
  return entities;
}

function first(pairs: Pair[], code: number): string | undefined {
  return pairs.find((p) => p.code === code)?.value;
}

function num(pairs: Pair[], code: number, fallback = 0): number {
  const v = first(pairs, code);
  const n = v === undefined ? Number.NaN : Number.parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
}

function headerUnits(pairs: Pair[]): { scaleMm: number; unitName: DxfUnitName; warning?: string } {
  const idx = pairs.findIndex((p) => p.code === 9 && p.value === '$INSUNITS');
  if (idx >= 0) {
    const next = pairs.slice(idx + 1).find((p) => p.code === 70);
    if (next) {
      const code = Number.parseInt(next.value, 10);
      const unit = INSUNITS[code];
      if (unit) return { scaleMm: unit.scaleMm, unitName: unit.name };
      return { scaleMm: 1, unitName: 'unknown', warning: `Unknown $INSUNITS ${code}; assuming millimeter.` };
    }
  }
  return { scaleMm: 1, unitName: 'unitless' };
}

/** Convert a DXF bulge segment into sampled points (excluding the start point). */
function bulgeSegment(p1: Pt, p2: Pt, bulge: number, toleranceMm: number): Pt[] {
  const chord = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (chord < 1e-12 || Math.abs(bulge) < 1e-12) return [p2];
  const theta = 4 * Math.atan(bulge);
  const ux = (p2.x - p1.x) / chord;
  const uy = (p2.y - p1.y) / chord;
  const nx = -uy;
  const ny = ux;
  const h = (chord / 2) * ((1 - bulge * bulge) / (2 * bulge));
  const cx = (p1.x + p2.x) / 2 + nx * h;
  const cy = (p1.y + p2.y) / 2 + ny * h;
  const radius = Math.hypot(p1.x - cx, p1.y - cy);
  const startDeg = (Math.atan2(p1.y - cy, p1.x - cx) * 180) / Math.PI;
  const sweepDeg = (theta * 180) / Math.PI;
  const sampled = arcToPolyline({ cx, cy, radiusMm: radius, startAngleDeg: startDeg, sweepAngleDeg: sweepDeg }, toleranceMm);
  if (sampled.length <= 1) return [p2];
  return [...sampled.slice(1, -1), p2];
}

function sampleCircle(center: Pt, radius: number, toleranceMm: number): Pt[] {
  const pts = arcToPolyline({ cx: center.x, cy: center.y, radiusMm: radius, startAngleDeg: 0, sweepAngleDeg: 359.999 }, toleranceMm);
  return pts.slice(0, -1);
}

function sampleArc(center: Pt, radius: number, startDeg: number, endDeg: number, toleranceMm: number): Pt[] {
  let sweep = endDeg - startDeg;
  while (sweep <= 0) sweep += 360;
  if (sweep > 360) sweep = 360;
  return arcToPolyline({ cx: center.x, cy: center.y, radiusMm: radius, startAngleDeg: startDeg, sweepAngleDeg: sweep }, toleranceMm);
}

function findSpan(n: number, degree: number, u: number, knots: number[]): number {
  const knot = (i: number): number => knots[i] ?? 0;
  if (u >= knot(n + 1)) return n;
  if (u <= knot(degree)) return degree;
  let low = degree;
  let high = n + 1;
  let mid = Math.floor((low + high) / 2);
  while (u < knot(mid) || u >= knot(mid + 1)) {
    if (u < knot(mid)) high = mid;
    else low = mid;
    mid = Math.floor((low + high) / 2);
  }
  return mid;
}

function evalNurbs(u: number, degree: number, knots: number[], ctrl: Pt[], weights: number[]): Pt {
  const n = ctrl.length - 1;
  const span = findSpan(n, degree, u, knots);
  const d: Array<{ x: number; y: number; w: number }> = [];
  const dAt = (i: number): { x: number; y: number; w: number } => d[i] ?? { x: 0, y: 0, w: 1 };
  for (let j = 0; j <= degree; j++) {
    const idx = span - degree + j;
    const w = weights[idx] ?? 1;
    const cp = ctrl[idx] ?? { x: 0, y: 0 };
    d[j] = { x: cp.x * w, y: cp.y * w, w };
  }
  for (let r = 1; r <= degree; r++) {
    for (let j = degree; j >= r; j--) {
      const i = span - degree + j;
      const denom = (knots[i + degree - r + 1] ?? 0) - (knots[i] ?? 0);
      const alpha = Math.abs(denom) < 1e-12 ? 0 : (u - (knots[i] ?? 0)) / denom;
      const prev = dAt(j - 1);
      const cur = dAt(j);
      d[j] = {
        x: (1 - alpha) * prev.x + alpha * cur.x,
        y: (1 - alpha) * prev.y + alpha * cur.y,
        w: (1 - alpha) * prev.w + alpha * cur.w
      };
    }
  }
  const last = dAt(degree);
  return last.w === 0 ? { x: 0, y: 0 } : { x: last.x / last.w, y: last.y / last.w };
}

function clampedKnots(ctrlCount: number, degree: number): number[] {
  const m = ctrlCount + degree + 1;
  const knots = new Array<number>(m).fill(0);
  const interior = ctrlCount - degree - 1;
  for (let i = 0; i <= degree; i++) { knots[i] = 0; knots[m - 1 - i] = 1; }
  for (let i = 1; i <= interior; i++) knots[degree + i] = i / (interior + 1);
  return knots;
}

function parseSpline(pairs: Pair[], samples: number): Pt[] {
  const degree = Math.max(1, Math.floor(num(pairs, 71, 3)));
  const ctrl: Pt[] = [];
  const weights: number[] = [];
  let pending: number | null = null;
  for (const p of pairs) {
    if (p.code === 10) pending = Number.parseFloat(p.value);
    else if (p.code === 20 && pending !== null) { ctrl.push({ x: pending, y: Number.parseFloat(p.value) || 0 }); pending = null; }
    else if (p.code === 41) weights.push(Number.parseFloat(p.value) || 1);
  }
  if (ctrl.length < degree + 1) return [];
  const knotValues = pairs.filter((p) => p.code === 40).map((p) => Number.parseFloat(p.value)).filter((v) => Number.isFinite(v));
  const knots = knotValues.length === ctrl.length + degree + 1 ? knotValues : clampedKnots(ctrl.length, degree);
  const n = Math.max(8, Math.min(512, Math.floor(samples)));
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const p = evalNurbs(u, degree, knots, ctrl, weights);
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 1e-9) pts.push(p);
  }
  return pts;
}

/**
 * Import a DXF text document and return outline paths in millimeters.
 * Honors $INSUNITS scaling, layer filtering, LWPOLYLINE bulges and NURBS splines.
 */
export function importDxfOutline(
  text: string,
  opts?: { layers?: string[]; defaultUnitScaleMm?: number; arcToleranceMm?: number; splineSamples?: number }
): DxfImportResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const tolerance = opts?.arcToleranceMm ?? 0.01;
  if (typeof text !== 'string' || text.trim() === '') {
    return { ok: false, unitScaleMm: 1, unitName: 'unitless', layers: [], paths: [], errors: ['DXF input is empty.'], warnings };
  }
  const pairs = parsePairs(text);
  const units = headerUnits(pairs);
  if (units.warning) warnings.push(units.warning);
  const scaleMm = opts?.defaultUnitScaleMm !== undefined && units.unitName === 'unitless' ? opts.defaultUnitScaleMm : units.scaleMm;
  const unitName: DxfUnitName = opts?.defaultUnitScaleMm !== undefined && units.unitName === 'unitless' ? 'mm' : units.unitName;
  // Sampling tolerance is specified in millimeters; convert to drawing units before scaling.
  const drawTol = tolerance / Math.max(1e-9, scaleMm);
  const entities = collectEntities(pairs);
  if (entities.length === 0) errors.push('DXF has no ENTITIES section.');
  const layerFilter = opts?.layers && opts.layers.length > 0 ? new Set(opts.layers) : null;
  const paths: DxfPath[] = [];
  const toMm = (p: Pt): Pt => ({ x: p.x * scaleMm, y: p.y * scaleMm });

  for (const ent of entities) {
    const layer = first(ent.pairs, 8) ?? '0';
    if (layerFilter && !layerFilter.has(layer)) continue;
    if (ent.type === 'LINE') {
      const p1 = { x: num(ent.pairs, 10), y: num(ent.pairs, 20) };
      const p2 = { x: num(ent.pairs, 11), y: num(ent.pairs, 21) };
      paths.push({ layer, sourceType: ent.type, kind: 'line', points: [toMm(p1), toMm(p2)], closed: false });
    } else if (ent.type === 'CIRCLE') {
      const c = { x: num(ent.pairs, 10), y: num(ent.pairs, 20) };
      const r = num(ent.pairs, 40);
      if (r > 0) paths.push({ layer, sourceType: ent.type, kind: 'circle', points: sampleCircle(c, r, drawTol).map(toMm), closed: true });
    } else if (ent.type === 'ARC') {
      const c = { x: num(ent.pairs, 10), y: num(ent.pairs, 20) };
      const r = num(ent.pairs, 40);
      const a0 = num(ent.pairs, 50);
      const a1 = num(ent.pairs, 51);
      if (r > 0) paths.push({ layer, sourceType: ent.type, kind: 'arc', points: sampleArc(c, r, a0, a1, drawTol).map(toMm), closed: false });
    } else if (ent.type === 'LWPOLYLINE') {
      const closed = ((Number.parseInt(first(ent.pairs, 70) ?? '0', 10) || 0) & 1) === 1;
      const verts: Array<{ x: number; y: number; bulge: number }> = [];
      for (const p of ent.pairs) {
        const lastVert = verts[verts.length - 1];
        if (p.code === 10) verts.push({ x: Number.parseFloat(p.value) || 0, y: 0, bulge: 0 });
        else if (p.code === 20 && lastVert !== undefined) lastVert.y = Number.parseFloat(p.value) || 0;
        else if (p.code === 42 && lastVert !== undefined) lastVert.bulge = Number.parseFloat(p.value) || 0;
      }
      if (verts.length >= 2) {
        const v0 = verts[0];
        if (v0 !== undefined) {
          const pts: Pt[] = [{ x: v0.x, y: v0.y }];
          const segCount = closed ? verts.length : verts.length - 1;
          for (let i = 0; i < segCount; i++) {
            const v1 = verts[i];
            const v2 = verts[(i + 1) % verts.length];
            if (v1 === undefined || v2 === undefined) continue;
            const p1 = { x: v1.x, y: v1.y };
            const p2 = { x: v2.x, y: v2.y };
            pts.push(...bulgeSegment(p1, p2, v1.bulge, drawTol));
          }
          if (closed && pts.length > 1) {
            const firstPt = pts[0];
            const lastPt = pts[pts.length - 1];
            if (firstPt !== undefined && lastPt !== undefined && Math.hypot(firstPt.x - lastPt.x, firstPt.y - lastPt.y) < 1e-9) pts.pop();
          }
          paths.push({ layer, sourceType: ent.type, kind: 'polyline', points: pts.map(toMm), closed });
        }
      }
    } else if (ent.type === 'SPLINE') {
      const pts = parseSpline(ent.pairs, opts?.splineSamples ?? 32);
      if (pts.length >= 2) paths.push({ layer, sourceType: ent.type, kind: 'spline', points: pts.map(toMm), closed: false });
      else warnings.push('Skipped SPLINE with insufficient control points.');
    }
  }
  const layers = [...new Set(paths.map((p) => p.layer))].sort();
  return { ok: errors.length === 0, unitScaleMm: scaleMm, unitName, layers, paths, errors, warnings };
}

