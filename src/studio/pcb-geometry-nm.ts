/* Integer-nanometer PCB coordinate core (strict TS, zero deps).
 *
 * All internal PCB geometry can be represented exactly as integer nanometers (nm):
 * 1 mm = 1_000_000 nm and 1 mil = 25_400 nm exactly. Every helper rounds at the
 * boundary so repeated edits never accumulate floating-point drift.
 */

export type Nm = number;
export type NmPoint = { x: Nm; y: Nm };
export type NmPolygon = NmPoint[];

export { NM_PER_MM, NM_PER_MIL, NM_PER_INCH } from './engineering-constants.ts';
import { NM_PER_MM, NM_PER_MIL, ANGLE_STEP_DEG, FULL_TURN_DEG } from './engineering-constants.ts';

/** Largest magnitude in nm that still fits an IEEE-754 safe integer (~9.0e6 mm). */
export const MAX_SAFE_NM = Number.MAX_SAFE_INTEGER;

/** Round half away from zero (Math.round rounds -0.5 toward +Infinity, giving -0). */
function roundHalfAway(value: number): number {
  const rounded = Math.round(Math.abs(value));
  return value < 0 ? -rounded : rounded;
}

/** Convert millimeters to integer nanometers (round-half-away-from-zero). */
export function mmToNm(mm: number): Nm {
  return Number.isFinite(mm) ? roundHalfAway(mm * NM_PER_MM) : 0;
}

/** Convert integer nanometers to millimeters. */
export function nmToMm(nm: Nm): number {
  return Number.isFinite(nm) ? nm / NM_PER_MM : 0;
}

/** Convert mils (thou) to integer nanometers. 1 mil = 0.0254 mm exactly. */
export function milToNm(mil: number): Nm {
  return Number.isFinite(mil) ? roundHalfAway(mil * NM_PER_MIL) : 0;
}

/** Convert integer nanometers to mils. */
export function nmToMil(nm: Nm): number {
  return Number.isFinite(nm) ? nm / NM_PER_MIL : 0;
}

/** True when a value is an exact integer nanometer coordinate. */
export function isIntegerNm(v: number): boolean {
  return Number.isSafeInteger(v);
}

/** Coerce any numeric input to a finite integer nanometer value. */
export function normalizeNm(v: number): Nm {
  if (!Number.isFinite(v)) return 0;
  return roundHalfAway(Math.max(-MAX_SAFE_NM, Math.min(MAX_SAFE_NM, v)));
}

export function pointMmToNm(p: { x: number; y: number }): NmPoint {
  return { x: mmToNm(p.x), y: mmToNm(p.y) };
}

export function pointNmToMm(p: NmPoint): { x: number; y: number } {
  return { x: nmToMm(p.x), y: nmToMm(p.y) };
}

export function addNm(a: NmPoint, b: NmPoint): NmPoint {
  return { x: normalizeNm(a.x + b.x), y: normalizeNm(a.y + b.y) };
}

export function subNm(a: NmPoint, b: NmPoint): NmPoint {
  return { x: normalizeNm(a.x - b.x), y: normalizeNm(a.y - b.y) };
}

export function scaleNm(p: NmPoint, factor: number): NmPoint {
  return { x: normalizeNm(p.x * factor), y: normalizeNm(p.y * factor) };
}

/** Exact Euclidean distance rounded to the nearest nanometer. */
export function distanceNm(a: NmPoint, b: NmPoint): Nm {
  return normalizeNm(Math.round(Math.hypot(normalizeNm(a.x) - normalizeNm(b.x), normalizeNm(a.y) - normalizeNm(b.y))));
}

/** Snap an integer nanometer value to the nearest grid multiple. */
export function snapNm(value: Nm, gridNm: Nm): Nm {
  const g = Math.abs(normalizeNm(gridNm));
  const v = normalizeNm(value);
  if (g === 0) return v;
  return normalizeNm(roundHalfAway(v / g) * g);
}

/** Quantize an angle in degrees to a fixed step (default 0.1°), normalized to [0, 360). */
export function quantizeAngleDeg(angleDeg: number, stepDeg = ANGLE_STEP_DEG): number {
  if (!Number.isFinite(angleDeg) || !Number.isFinite(stepDeg) || stepDeg <= 0) return 0;
  const steps = Math.round(angleDeg / stepDeg);
  const q = steps * stepDeg;
  const norm = ((q % FULL_TURN_DEG) + FULL_TURN_DEG) % FULL_TURN_DEG;
  const rounded = Math.round(norm / stepDeg) * stepDeg;
  // Avoid -0 and floating dust such as 359.99999999999994 wrapping to 360.
  return rounded >= FULL_TURN_DEG ? 0 : Number(rounded.toFixed(6));
}

/** Rotate a point by `angleDeg` around `origin`, rounding the result back to nm. */
export function rotatePointNm(p: NmPoint, origin: NmPoint, angleDeg: number): NmPoint {
  const a = quantizeAngleDeg(angleDeg, 0.1) * (Math.PI / 180);
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return {
    x: normalizeNm(origin.x + dx * cos - dy * sin),
    y: normalizeNm(origin.y + dx * sin + dy * cos)
  };
}

/**
 * Exact signed shoelace area in nm² using BigInt accumulation.
 * A 500 mm × 500 mm board is 2.5e17 nm², far beyond 2^53, so a float
 * accumulator would silently lose precision; BigInt keeps it exact.
 */
export function polygonSignedAreaNm2Exact(points: NmPolygon): bigint {
  if (points.length < 3) return 0n;
  let acc = 0n;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (!a || !b) continue;
    acc += BigInt(normalizeNm(a.x)) * BigInt(normalizeNm(b.y)) - BigInt(normalizeNm(b.x)) * BigInt(normalizeNm(a.y));
  }
  // Shoelace sum is twice the signed area; integer division truncates a possible .5 nm².
  return acc / 2n;
}

/** Absolute enclosed area in nm² (exact BigInt). */
export function polygonAreaNm2Exact(points: NmPolygon): bigint {
  const a = polygonSignedAreaNm2Exact(points);
  return a < 0n ? -a : a;
}

/** Enclosed area in mm² derived from the exact nm² area. */
export function polygonAreaMm2FromNm(points: NmPolygon): number {
  const areaNm2 = polygonAreaNm2Exact(points);
  // 1 mm² = 1e12 nm²; convert via string-free scaling of the big integer.
  return Number(areaNm2) / 1e12;
}

/** Axis-aligned bounding box in nm, or null for an empty polygon. */
export function bboxNm(points: NmPolygon): { minX: Nm; minY: Nm; maxX: Nm; maxY: Nm } | null {
  if (points.length === 0) return null;
  const first = points[0];
  if (!first) return null;
  let minX = normalizeNm(first.x);
  let minY = normalizeNm(first.y);
  let maxX = minX;
  let maxY = minY;
  for (const p of points) {
    const x = normalizeNm(p.x);
    const y = normalizeNm(p.y);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

/** Check every coordinate of a polygon is an exact safe integer nm value. */
export function validateNmPolygon(points: NmPolygon): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (points.length < 3) errors.push('Polygon requires at least 3 points.');
  points.forEach((p, i) => {
    if (!isIntegerNm(p.x) || !isIntegerNm(p.y)) errors.push(`Point ${i} is not integer nanometers.`);
  });
  return { ok: errors.length === 0, errors };
}
