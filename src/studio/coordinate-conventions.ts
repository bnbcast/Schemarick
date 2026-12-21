/* Coordinate conventions - the single documented source of truth for Schemarick.
 *
 * Two frames coexist:
 *
 *  - Math / PCB frame (`Y_UP`): origin at the bottom-left of the board, +X right and
 *    +Y up. Used by Gerber/Excellon output, DXF, KiCad, Eagle and every geometry kernel
 *    (polygon winding, DRC, courtyards). Units are millimetres (mm).
 *
 *  - Screen frame (`Y_DOWN`): origin at the top-left of the SVG/canvas viewport,
 *    +X right and +Y down. Used by React SVG rendering, pointer events and the
 *    schematic/PCB canvases. Units are CSS pixels unless a mm-per-px scale is applied.
 *
 * Angle conventions:
 *  - In the Y-up frame a positive angle is counter-clockwise (CCW), matching the
 *    right-hand rule and Gerber G03 vs G02.
 *  - In the Y-down frame a positive angle drawn with `Math.atan2(dy, dx)` appears
 *    clockwise (CW) on screen; the numeric angle is the same formula, only the visual
 *    direction flips because +Y points down.
 *  - Signed polygon area is positive for CCW rings in Y-up space; in Y-down space the
 *    sign must be inverted to recover the visual winding.
 *
 * All angle helpers below work in degrees.
 */

export type YAxis = 'up' | 'down';
export type AngleDirection = 'ccw' | 'cw';

/** Y-axis direction of the math/PCB frame (bottom-left origin, +Y up). */
export const PCB_Y_AXIS: YAxis = 'up';
/** Y-axis direction of the SVG/canvas screen frame (top-left origin, +Y down). */
export const SCREEN_Y_AXIS: YAxis = 'down';

/** Normalize an angle into [0, range). Non-finite input becomes 0. */
export function normalizeAngleDeg(angleDeg: number, range: 360 | 180 = 360): number {
  if (!Number.isFinite(angleDeg)) return 0;
  const r = ((angleDeg % range) + range) % range;
  return r === range ? 0 : r;
}

/** Convert an angle between the math/PCB (Y-up) and screen (Y-down) frames. */
export function convertAngleFrameDeg(angleDeg: number, from: YAxis, to: YAxis): number {
  return normalizeAngleDeg(from === to ? angleDeg : -angleDeg);
}

/** Screen (Y-down) angle -> math/PCB (Y-up) angle. */
export function screenToMathAngleDeg(angleDeg: number): number {
  return convertAngleFrameDeg(angleDeg, SCREEN_Y_AXIS, PCB_Y_AXIS);
}

/** Math/PCB (Y-up) angle -> screen (Y-down) angle. */
export function mathToScreenAngleDeg(angleDeg: number): number {
  return convertAngleFrameDeg(angleDeg, PCB_Y_AXIS, SCREEN_Y_AXIS);
}

/** Visual winding of a shoelace signed area in the given Y-axis frame. */
export function windingFromSignedArea(signedArea: number, yAxis: YAxis = PCB_Y_AXIS): 'ccw' | 'cw' | 'degenerate' {
  if (Math.abs(signedArea) <= 1e-12) return 'degenerate';
  const positiveIsCcw = yAxis === 'up';
  return (signedArea > 0) === positiveIsCcw ? 'ccw' : 'cw';
}

/**
 * Signed sweep (degrees, positive = CCW) of an arc from `startDeg` to `endDeg`.
 * `direction` selects which way around the circle the arc travels.
 */
export function arcSweepDeg(startDeg: number, endDeg: number, direction: AngleDirection): number {
  const raw = normalizeAngleDeg(endDeg - startDeg);
  if (direction === 'ccw') return raw === 0 ? 360 : raw;
  const cw = raw === 0 ? 360 : 360 - raw;
  return -cw;
}
