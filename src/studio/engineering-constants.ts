// SPDX-License-Identifier: MIT
/* Single owner for engineering constants (hardening 0072).
 *
 * Clearances, grid pitches, tolerances and timeouts used to be repeated as raw
 * literals across PCB/DRC/simulation modules. Every value here is named, and
 * modules import it instead of writing the number again. UI-only palettes and
 * templates live in ./constants.ts.
 */

/* Length conversions - exact by definition (1 in = 25.4 mm). */
export const NM_PER_MM = 1_000_000;
export const NM_PER_MIL = 25_400;
export const NM_PER_INCH = 25_400_000;
export const MM_PER_MIL = 0.0254;

/* Geometry rounding. */
/** Decimal places for millimetre values in DRC reports (0.1 µm resolution). */
export const MM_REPORT_DECIMALS = 4;
/** Angle quantum for PCB rotation (0.1°). */
export const ANGLE_STEP_DEG = 0.1;
export const FULL_TURN_DEG = 360;

/* Defaults for PCB editing. */
/** Grid pitch in millimetres for the PCB canvas. */
export const DEFAULT_GRID_MM = 0.5;
/** Default copper clearance in millimetres (IPC class 2 signal net). */
export const DEFAULT_CLEARANCE_MM = 0.2;
/** Default track width in millimetres. */
const DEFAULT_TRACE_WIDTH_MM = 0.25;
/** Default via drill diameter in millimetres. */
const DEFAULT_VIA_DRILL_MM = 0.3;

/* Async timeouts. */
/** Maximum wait for one interop worker request. */
export const WORKER_REQUEST_TIMEOUT_MS = 30_000;
/** Maximum wait for the WASM module to initialize. */
export const WASM_INIT_TIMEOUT_MS = 10_000;

/** Every constant in this module, for audits that require finite numbers. */
export const ENGINEERING_CONSTANTS: Readonly<Record<string, number>> = Object.freeze({
  NM_PER_MM,
  NM_PER_MIL,
  NM_PER_INCH,
  MM_PER_MIL,
  MM_REPORT_DECIMALS,
  ANGLE_STEP_DEG,
  FULL_TURN_DEG,
  DEFAULT_GRID_MM,
  DEFAULT_CLEARANCE_MM,
  DEFAULT_TRACE_WIDTH_MM,
  DEFAULT_VIA_DRILL_MM,
  WORKER_REQUEST_TIMEOUT_MS,
  WASM_INIT_TIMEOUT_MS
});
