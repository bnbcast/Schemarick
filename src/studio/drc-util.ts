/* Shared geometry, hashing and validation helpers for the Schemarick DRC suite.
 * Pure TypeScript, zero dependencies, deterministic (no Date/Math.random here).
 */
import { clamp } from './numeric.ts';
import { MM_REPORT_DECIMALS } from './engineering-constants.ts';

export { clamp } from './numeric.ts';

export interface Point2 {
  x: number;
  y: number;
}

export interface Aabb2 {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function finiteOr(value: number | undefined | null, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function roundMm(value: number, decimals = MM_REPORT_DECIMALS): number {
  if (!Number.isFinite(value)) return 0;
  const f = 10 ** Math.max(0, Math.floor(decimals));
  const rounded = Math.round(value * f) / f;
  return rounded === 0 ? 0 : rounded;
}

export function aabbFromCenter(x: number, y: number, width: number, height: number): Aabb2 {
  const hw = Math.abs(width) / 2;
  const hh = Math.abs(height) / 2;
  return { minX: x - hw, minY: y - hh, maxX: x + hw, maxY: y + hh };
}

export function aabbUnion(a: Aabb2, b: Aabb2): Aabb2 {
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY)
  };
}

export function aabbExpand(a: Aabb2, margin: number): Aabb2 {
  return { minX: a.minX - margin, minY: a.minY - margin, maxX: a.maxX + margin, maxY: a.maxY + margin };
}

export function aabbOverlap(a: Aabb2, b: Aabb2, margin = 0): boolean {
  return a.minX - margin <= b.maxX && b.minX - margin <= a.maxX && a.minY - margin <= b.maxY && b.minY - margin <= a.maxY;
}

/** Euclidean distance between two axis-aligned boxes (0 when they overlap/touch). */
export function aabbDistance(a: Aabb2, b: Aabb2): number {
  const dx = Math.max(0, Math.max(a.minX - b.maxX, b.minX - a.maxX));
  const dy = Math.max(0, Math.max(a.minY - b.maxY, b.minY - a.maxY));
  return Math.hypot(dx, dy);
}

export function pointInAabb(p: Point2, box: Aabb2, margin = 0): boolean {
  return p.x >= box.minX - margin && p.x <= box.maxX + margin && p.y >= box.minY - margin && p.y <= box.maxY + margin;
}

export function distancePointToSegment(p: Point2, a: Point2, b: Point2): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const len2 = vx * vx + vy * vy;
  if (len2 <= 1e-12) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = clamp(((p.x - a.x) * vx + (p.y - a.y) * vy) / len2, 0, 1);
  return Math.hypot(p.x - (a.x + t * vx), p.y - (a.y + t * vy));
}

export function segmentsIntersect(a: Point2, b: Point2, c: Point2, d: Point2): boolean {
  const cross = (o: Point2, p: Point2, q: Point2): number => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x);
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return true;
  const onSegment = (p: Point2, q: Point2, r: Point2): boolean =>
    Math.min(p.x, q.x) - 1e-9 <= r.x && r.x <= Math.max(p.x, q.x) + 1e-9 &&
    Math.min(p.y, q.y) - 1e-9 <= r.y && r.y <= Math.max(p.y, q.y) + 1e-9;
  if (Math.abs(d1) < 1e-12 && onSegment(c, d, a)) return true;
  if (Math.abs(d2) < 1e-12 && onSegment(c, d, b)) return true;
  if (Math.abs(d3) < 1e-12 && onSegment(a, b, c)) return true;
  if (Math.abs(d4) < 1e-12 && onSegment(a, b, d)) return true;
  return false;
}

export function segmentDistance(a: Point2, b: Point2, c: Point2, d: Point2): number {
  if (segmentsIntersect(a, b, c, d)) return 0;
  return Math.min(
    distancePointToSegment(a, c, d),
    distancePointToSegment(b, c, d),
    distancePointToSegment(c, a, b),
    distancePointToSegment(d, a, b)
  );
}

export function polylineSegments(points: ReadonlyArray<Point2>): Array<[Point2, Point2]> {
  const out: Array<[Point2, Point2]> = [];
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    if (!prev || !cur) continue;
    out.push([prev, cur]);
  }
  return out;
}

export function polylineLength(points: ReadonlyArray<Point2>): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    if (!prev || !cur) continue;
    total += Math.hypot(cur.x - prev.x, cur.y - prev.y);
  }
  return total;
}

export function polylineAabb(points: ReadonlyArray<Point2>, widthMm = 0): Aabb2 {
  if (points.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { minX: minX - widthMm / 2, minY: minY - widthMm / 2, maxX: maxX + widthMm / 2, maxY: maxY + widthMm / 2 };
}

/** Deterministic 64-bit FNV-1a-style digest rendered as 16 lowercase hex chars. */
export function stableHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch ^ ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

export function assertFiniteNumber(value: unknown, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError(`${label} must be a finite number`);
  }
}

export function assertNonEmptyString(value: unknown, label: string): asserts value is string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new TypeError(`${label} must be a non-empty string`);
  }
}

export function assertIsoTimestamp(value: unknown, label: string): asserts value is string {
  assertNonEmptyString(value, label);
  if (Number.isNaN(Date.parse(value))) throw new TypeError(`${label} must be an ISO-8601 timestamp`);
}

export function unique<T>(items: ReadonlyArray<T>): T[] {
  return [...new Set(items)];
}
