/* Shared numeric helpers (single owner for clamp and friends).
 *
 * `clamp` used to be copy-pasted into camera, DRC utilities and six PCB modules.
 * Keeping one implementation avoids drift between views (e.g. one copy handling
 * NaN differently than another).
 */

export const EPSILON = 1e-9;

/** Constrain to [min, max]; NaN propagates like Math.min/Math.max. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Constrain to [min, max] and map non-finite input to `min` (camera/world bounds). */
export function clampFinite(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return clamp(value, min, max);
}

export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Round to a fixed number of decimals without float dust. */
export function roundTo(value: number, decimals = 3): number {
  const factor = 10 ** Math.max(0, Math.floor(decimals));
  return Math.round(value * factor) / factor;
}

/** Reject NaN/Infinity at a numeric boundary (0069). Returns the value for chaining. */
export function requireFinite(value: number, label = 'value'): number {
  if (!Number.isFinite(value)) throw new RangeError(`${label} must be finite, got ${String(value)}`);
  return value;
}

/** Float equality with a relative tolerance (0070): never compare coordinates with ===. */
export function nearlyEqual(a: number, b: number, epsilon = EPSILON): boolean {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return a === b;
  return Math.abs(a - b) <= epsilon * Math.max(1, Math.abs(a), Math.abs(b));
}

/** True when a coordinate is within tolerance of zero (0070). */
export function nearlyZero(value: number, epsilon = EPSILON): boolean {
  return Number.isFinite(value) && Math.abs(value) <= epsilon;
}
