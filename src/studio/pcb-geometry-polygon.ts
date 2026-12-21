/* Dependency-free polygon geometry primitives for PCB pads, courtyards and copper pours.
 *
 * Coordinate convention: plain Cartesian (x right, y up) with millimeter units.
 * Gerber and Excellon use the same orientation, so winding results map directly to
 * manufacturing output. Screen-space y-down callers must invert the winding sign.
 */

export type Pt = { x: number; y: number };
export type Polygon = Pt[];

export const EPS = 1e-9;

/** Twice the signed area of triangle (o, a, b). Positive when o→a→b turns CCW. */
export function cross3(o: Pt, a: Pt, b: Pt): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/** Shoelace signed area; positive = counter-clockwise (CCW) in a y-up frame. */
export function polygonSignedArea(points: Polygon): number {
  let acc = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (a === undefined || b === undefined) continue;
    acc += a.x * b.y - b.x * a.y;
  }
  return acc / 2;
}

export type Winding = 'ccw' | 'cw' | 'degenerate';

export function polygonWinding(points: Polygon, minArea = 1e-9): Winding {
  const area = polygonSignedArea(points);
  if (Math.abs(area) <= minArea) return 'degenerate';
  return area > 0 ? 'ccw' : 'cw';
}

export function polygonPerimeter(points: Polygon): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (a === undefined || b === undefined) continue;
    sum += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return sum;
}

export function polygonBBox(points: Polygon): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const first = points[0];
  if (first === undefined) return null;
  let minX = first.x;
  let minY = first.y;
  let maxX = first.x;
  let maxY = first.y;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY };
}

/** True when p lies on segment a-b within epsilon. */
export function pointOnSegment(p: Pt, a: Pt, b: Pt, eps = 1e-9): boolean {
  const cross = cross3(a, b, p);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len <= eps) return Math.hypot(p.x - a.x, p.y - a.y) <= eps;
  if (Math.abs(cross) / len > eps) return false;
  return p.x >= Math.min(a.x, b.x) - eps && p.x <= Math.max(a.x, b.x) + eps &&
    p.y >= Math.min(a.y, b.y) - eps && p.y <= Math.max(a.y, b.y) + eps;
}

function inBBox(p: Pt, a: Pt, b: Pt, eps = 1e-9): boolean {
  return p.x >= Math.min(a.x, b.x) - eps && p.x <= Math.max(a.x, b.x) + eps &&
    p.y >= Math.min(a.y, b.y) - eps && p.y <= Math.max(a.y, b.y) + eps;
}

/** Segment intersection including touch and collinear overlap. */
export function segmentsIntersect(a: Pt, b: Pt, c: Pt, d: Pt, eps = 1e-9): boolean {
  const d1 = cross3(c, d, a);
  const d2 = cross3(c, d, b);
  const d3 = cross3(a, b, c);
  const d4 = cross3(a, b, d);
  if (((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) &&
      ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))) return true;
  if (Math.abs(d1) <= eps && inBBox(a, c, d, eps)) return true;
  if (Math.abs(d2) <= eps && inBBox(b, c, d, eps)) return true;
  if (Math.abs(d3) <= eps && inBBox(c, a, b, eps)) return true;
  if (Math.abs(d4) <= eps && inBBox(d, a, b, eps)) return true;
  return false;
}

/** Remove consecutive duplicate vertices (and an explicitly repeated closing vertex). */
export function dedupePolygon(points: Polygon, eps = 1e-9): Polygon {
  const out: Polygon = [];
  for (const p of points) {
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > eps) out.push({ x: p.x, y: p.y });
  }
  while (out.length > 1) {
    const first = out[0];
    const last = out[out.length - 1];
    if (first === undefined || last === undefined) break;
    if (Math.hypot(first.x - last.x, first.y - last.y) <= eps) out.pop();
    else break;
  }
  return out;
}

export interface SimpleCheck {
  simple: boolean;
  reason?: string;
  edgeA?: number;
  edgeB?: number;
}

/** Validate a polygon ring is simple: no self-intersections, no repeated vertices. */
export function isPolygonSimple(points: Polygon, eps = 1e-9): SimpleCheck {
  const poly = dedupePolygon(points, eps);
  if (poly.length < 3) return { simple: false, reason: 'Polygon has fewer than 3 distinct vertices.' };
  let area2 = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (a === undefined || b === undefined) continue;
    area2 += a.x * b.y - b.x * a.y;
  }
  if (Math.abs(area2) <= eps) return { simple: false, reason: 'Polygon has zero enclosed area.' };
  const n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    if (a === undefined || b === undefined) continue;
    for (let j = i + 1; j < n; j++) {
      // Adjacent edges (sharing a vertex) are allowed; first and last are adjacent too.
      if (j === i || j === (i + 1) % n || i === (j + 1) % n) continue;
      const c = poly[j];
      const d = poly[(j + 1) % n];
      if (c === undefined || d === undefined) continue;
      if (segmentsIntersect(a, b, c, d, eps)) {
        return { simple: false, reason: `Edges ${i} and ${j} intersect.`, edgeA: i, edgeB: j };
      }
    }
  }
  return { simple: true };
}

/** Even-odd point-in-polygon test; points on the boundary count as inside. */
export function pointInPolygon(p: Pt, poly: Polygon, eps = 1e-9): boolean {
  const n = poly.length;
  if (n < 3) return false;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    if (a === undefined || b === undefined) continue;
    if (pointOnSegment(p, a, b, eps)) return true;
  }
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a === undefined || b === undefined) continue;
    const straddles = (a.y > p.y) !== (b.y > p.y);
    if (straddles) {
      const x = ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x;
      if (p.x < x) inside = !inside;
    }
  }
  return inside;
}

/** General polygon intersection: edge crossings or vertex containment. */
export function polygonsIntersect(a: Polygon, b: Polygon, eps = 1e-9): boolean {
  if (a.length < 3 || b.length < 3) return false;
  if (polygonBoundariesIntersect(a, b, eps)) return true;
  const a0 = a[0];
  const b0 = b[0];
  return (a0 !== undefined && pointInPolygon(a0, b, eps)) || (b0 !== undefined && pointInPolygon(b0, a, eps));
}

/** True only when the polygon boundaries cross/touch (containment alone does not count). */
export function polygonBoundariesIntersect(a: Polygon, b: Polygon, eps = 1e-9): boolean {
  if (a.length < 2 || b.length < 2) return false;
  for (let i = 0; i < a.length; i++) {
    const a1 = a[i];
    const a2 = a[(i + 1) % a.length];
    if (a1 === undefined || a2 === undefined) continue;
    for (let j = 0; j < b.length; j++) {
      const b1 = b[j];
      const b2 = b[(j + 1) % b.length];
      if (b1 === undefined || b2 === undefined) continue;
      if (segmentsIntersect(a1, a2, b1, b2, eps)) return true;
    }
  }
  return false;
}

/** Intersection point of two segments, or null when parallel/non-overlapping. */
export function segmentIntersectionPoint(a: Pt, b: Pt, c: Pt, d: Pt, eps = 1e-9): Pt | null {
  const rx = b.x - a.x;
  const ry = b.y - a.y;
  const sx = d.x - c.x;
  const sy = d.y - c.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < eps) return null;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den;
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
  if (t < -eps || t > 1 + eps || u < -eps || u > 1 + eps) return null;
  return { x: a.x + t * rx, y: a.y + t * ry };
}

/** Closest distance from point p to segment a-b. */
export function pointSegmentDistance(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Distance from a point to a polygon: 0 when inside, else the nearest boundary distance. */
export function pointPolygonDistance(p: Pt, poly: Polygon): number {
  if (poly.length < 3) return Number.POSITIVE_INFINITY;
  if (pointInPolygon(p, poly)) return 0;
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (a === undefined || b === undefined) continue;
    best = Math.min(best, pointSegmentDistance(p, a, b));
  }
  return best;
}

/** Minimum edge-to-edge distance between two polygon boundaries (0 if intersecting). */
export function polygonDistance(a: Polygon, b: Polygon): number {
  if (polygonsIntersect(a, b)) return 0;
  return polygonBoundaryDistance(a, b);
}

/**
 * Minimum boundary-to-boundary distance ignoring containment. Unlike polygonDistance
 * this returns the real wall distance when one polygon is fully inside another
 * (needed for board-edge clearance of features inside the board).
 */
export function polygonBoundaryDistance(a: Polygon, b: Polygon): number {
  if (a.length < 2 || b.length < 2) return Number.POSITIVE_INFINITY;
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < a.length; i++) {
    const a1 = a[i];
    const a2 = a[(i + 1) % a.length];
    if (a1 === undefined || a2 === undefined) continue;
    for (let j = 0; j < b.length; j++) {
      const b1 = b[j];
      const b2 = b[(j + 1) % b.length];
      if (b1 === undefined || b2 === undefined) continue;
      best = Math.min(best,
        pointSegmentDistance(a1, b1, b2), pointSegmentDistance(a2, b1, b2),
        pointSegmentDistance(b1, a1, a2), pointSegmentDistance(b2, a1, a2));
    }
  }
  return best;
}

export function rotatePoint(p: Pt, origin: Pt, angleDeg: number): Pt {
  const a = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;
  return { x: origin.x + dx * cos - dy * sin, y: origin.y + dx * sin + dy * cos };
}

export function rotatePolygon(points: Polygon, origin: Pt, angleDeg: number): Polygon {
  return points.map((p) => rotatePoint(p, origin, angleDeg));
}

/** Axis-aligned bounding box of a polygon after rotation (exact vertex transform, no bbox-of-bbox). */
export function rotatedBBox(points: Polygon, angleDeg: number, origin: Pt = { x: 0, y: 0 }): { minX: number; minY: number; maxX: number; maxY: number } | null {
  return polygonBBox(rotatePolygon(points, origin, angleDeg));
}

/** Area-weighted centroid, falling back to the vertex average for degenerate rings. */
export function polygonCentroid(points: Polygon): Pt {
  const area = polygonSignedArea(points);
  if (Math.abs(area) < 1e-12) {
    const n = Math.max(1, points.length);
    return {
      x: points.reduce((s, p) => s + p.x, 0) / n,
      y: points.reduce((s, p) => s + p.y, 0) / n
    };
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (a === undefined || b === undefined) continue;
    const f = a.x * b.y - b.x * a.y;
    cx += (a.x + b.x) * f;
    cy += (a.y + b.y) * f;
  }
  return { x: cx / (6 * area), y: cy / (6 * area) };
}

export function scalePolygon(points: Polygon, center: Pt, factor: number): Polygon {
  return points.map((p) => ({ x: center.x + (p.x - center.x) * factor, y: center.y + (p.y - center.y) * factor }));
}

export interface OffsetResult {
  ok: boolean;
  points: Polygon;
  reason?: string;
}

function lineIntersection(p1: Pt, d1: Pt, p2: Pt, d2: Pt): Pt | null {
  const den = d1.x * d2.y - d1.y * d2.x;
  if (Math.abs(den) < 1e-12) return null;
  const t = ((p2.x - p1.x) * d2.y - (p2.y - p1.y) * d2.x) / den;
  return { x: p1.x + d1.x * t, y: p1.y + d1.y * t };
}

/**
 * Miter-offset a simple polygon. Positive delta grows the polygon, negative shrinks it.
 * Concave corners, holes (CW rings) and collinear edges are handled by intersecting the
 * offset lines of adjacent edges; a self-intersecting result is rejected rather than
 * silently returned. Rings are normalized to CCW internally, then restored.
 */
export function offsetPolygonMiter(points: Polygon, delta: number, miterLimit = 10): OffsetResult {
  const ring = dedupePolygon(points);
  if (ring.length < 3) return { ok: false, points: [], reason: 'Polygon has fewer than 3 distinct vertices.' };
  if (!Number.isFinite(delta)) return { ok: false, points: [], reason: 'Offset distance must be finite.' };
  if (delta === 0) return { ok: true, points: ring };
  const winding = polygonWinding(ring);
  if (winding === 'degenerate') return { ok: false, points: [], reason: 'Polygon has zero area.' };
  const ccw = winding === 'ccw' ? ring : [...ring].reverse();
  const n = ccw.length;
  // Outward normal of a CCW ring edge (dx, dy) is (dy, -dx)/|e|.
  const edgeNormals: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = ccw[i];
    const b = ccw[(i + 1) % n];
    if (a === undefined || b === undefined) return { ok: false, points: [], reason: 'Polygon ring is sparse.' };
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-12) return { ok: false, points: [], reason: 'Polygon contains a zero-length edge.' };
    edgeNormals.push({ x: dy / len, y: -dx / len });
  }
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const prevN = edgeNormals[(i - 1 + n) % n];
    const currN = edgeNormals[i];
    // Offset lines: vertex i is shared by edge i-1 and edge i.
    const v = ccw[i];
    const prevV = ccw[(i - 1 + n) % n];
    const nextV = ccw[(i + 1) % n];
    if (prevN === undefined || currN === undefined || v === undefined || prevV === undefined || nextV === undefined) {
      return { ok: false, points: [], reason: 'Polygon ring is sparse.' };
    }
    const p1 = { x: v.x + prevN.x * delta, y: v.y + prevN.y * delta };
    const p2 = { x: v.x + currN.x * delta, y: v.y + currN.y * delta };
    const d1 = { x: v.x - prevV.x, y: v.y - prevV.y };
    const d2 = { x: nextV.x - v.x, y: nextV.y - v.y };
    const hit = lineIntersection(p1, d1, p2, d2);
    if (!hit) {
      // Collinear adjacent edges: the offset point is simply the vertex plus the normal.
      out.push({ x: v.x + currN.x * delta, y: v.y + currN.y * delta });
      continue;
    }
    const miterLen = Math.hypot(hit.x - v.x, hit.y - v.y);
    if (miterLen > Math.abs(delta) * miterLimit) {
      return { ok: false, points: [], reason: `Miter length ${miterLen.toFixed(3)} exceeds limit.` };
    }
    out.push(hit);
  }
  const simple = isPolygonSimple(out);
  if (!simple.simple) return { ok: false, points: [], reason: `Offset polygon self-intersects: ${simple.reason ?? ''}`.trim() };
  const inArea = Math.abs(polygonSignedArea(out));
  const srcArea = Math.abs(polygonSignedArea(ccw));
  // A miter offset past the medial axis can flip to the far side while keeping winding;
  // reject whenever the area did not move in the requested direction.
  if (delta > 0 && inArea <= srcArea) return { ok: false, points: [], reason: 'Offset did not grow the polygon.' };
  if (delta < 0 && inArea >= srcArea) return { ok: false, points: [], reason: 'Offset did not shrink the polygon (collapsed past centerline).' };
  // Every offset vertex must really be |delta| away from the source boundary. A collapsed
  // ring can stay simple, inside and smaller while its walls are closer than requested.
  const want = Math.abs(delta) - 1e-6;
  for (const p of out) {
    let nearest = Number.POSITIVE_INFINITY;
    for (let i = 0; i < n; i++) {
      const a = ccw[i];
      const b = ccw[(i + 1) % n];
      if (a === undefined || b === undefined) continue;
      nearest = Math.min(nearest, pointSegmentDistance(p, a, b));
    }
    if (nearest < want) return { ok: false, points: [], reason: 'Offset collapsed: vertex is closer than the offset distance to the boundary.' };
  }
  const restored = winding === 'ccw' ? out : out.reverse();
  return { ok: true, points: restored };
}

export interface PadPolygonValidation {
  ok: boolean;
  errors: string[];
}

/**
 * Validate a custom polygon pad: simple non-self-intersecting rings, CCW outer,
 * CW holes, holes fully inside the outer ring and non-overlapping.
 */
export function validatePadPolygon(outer: Polygon, holes: Polygon[] = []): PadPolygonValidation {
  const errors: string[] = [];
  const outerCheck = isPolygonSimple(outer);
  if (!outerCheck.simple) errors.push(`Outer ring invalid: ${outerCheck.reason ?? 'not simple'}`);
  const outerWinding = polygonWinding(outer);
  if (outerWinding === 'cw') errors.push('Outer ring must be wound counter-clockwise (CCW).');
  if (outerWinding === 'degenerate') errors.push('Outer ring has zero area.');
  holes.forEach((hole, i) => {
    const check = isPolygonSimple(hole);
    if (!check.simple) errors.push(`Hole ${i} invalid: ${check.reason ?? 'not simple'}`);
    const wind = polygonWinding(hole);
    if (wind === 'ccw') errors.push(`Hole ${i} must be wound clockwise (CW).`);
    if (wind === 'degenerate') errors.push(`Hole ${i} has zero area.`);
    for (const p of hole) {
      if (!pointInPolygon(p, outer)) {
        errors.push(`Hole ${i} is not fully inside the outer ring.`);
        break;
      }
    }
    if (polygonBoundariesIntersect(hole, outer)) errors.push(`Hole ${i} intersects the outer ring boundary.`);
    for (let j = 0; j < i; j++) {
      const other = holes[j];
      if (other === undefined) continue;
      if (polygonsIntersect(hole, other)) errors.push(`Hole ${i} overlaps hole ${j}.`);
    }
  });
  return { ok: errors.length === 0, errors };
}
