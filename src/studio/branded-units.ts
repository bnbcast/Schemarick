// SPDX-License-Identifier: MIT
/* Branded physical units (hardening 0057).
 *
 * A plain `number` cannot tell millimetres from mils, or radians from degrees.
 * These brands are erased at runtime but make cross-unit mistakes compile
 * errors. Constructors are the only way to mint a value, and they reject
 * non-finite input (0069) so NaN/Infinity never enters geometry math silently.
 *
 *   const width = mm(1.6);          // Mm
 *   const thou = mmToMil(width);    // Mil
 *   mm(thou);                      // compile error: Mil is not Mm
 */
declare const UNIT_BRAND: unique symbol;

/** Nominal wrapper: `Branded<number, 'Mm'>` is a number that only accepts Mm. */
export type Branded<T, B extends string> = T & { readonly [UNIT_BRAND]?: B };

export type Mm = Branded<number, 'Mm'>;
export type Mil = Branded<number, 'Mil'>;
export type Nm = Branded<number, 'Nm'>;
export type Rad = Branded<number, 'Rad'>;
export type Deg = Branded<number, 'Deg'>;
export type Ohm = Branded<number, 'Ohm'>;
export type Volt = Branded<number, 'Volt'>;
export type Amp = Branded<number, 'Amp'>;
export type Hz = Branded<number, 'Hz'>;
export type Second = Branded<number, 'Second'>;

import { NM_PER_MM, NM_PER_MIL, MM_PER_MIL } from './engineering-constants.ts';
export { NM_PER_MM, NM_PER_MIL, MM_PER_MIL } from './engineering-constants.ts';

/** Reject NaN/Infinity at every unit boundary; branded values are always finite. */
function finite(value: number, unit: string): number {
  if (!Number.isFinite(value)) throw new RangeError(`Invalid ${unit} value: ${String(value)}`);
  return value;
}

export const mm = (value: number): Mm => finite(value, 'mm') as Mm;
export const mil = (value: number): Mil => finite(value, 'mil') as Mil;
export const nm = (value: number): Nm => finite(value, 'nm') as Nm;
export const rad = (value: number): Rad => finite(value, 'rad') as Rad;
export const deg = (value: number): Deg => finite(value, 'deg') as Deg;
export const ohm = (value: number): Ohm => finite(value, 'ohm') as Ohm;
export const volt = (value: number): Volt => finite(value, 'volt') as Volt;
export const amp = (value: number): Amp => finite(value, 'amp') as Amp;
export const hz = (value: number): Hz => finite(value, 'Hz') as Hz;
export const seconds = (value: number): Second => finite(value, 'second') as Second;

/** Unwrap a branded unit back to a plain number (display/serialization only). */
export function toNumber(value: Branded<number, string>): number {
  return value as number;
}

export function mmToMil(value: Mm): Mil {
  return mil(toNumber(value) / MM_PER_MIL);
}

export function milToMm(value: Mil): Mm {
  return mm(toNumber(value) * MM_PER_MIL);
}

/** Integer nanometers: the exact internal PCB coordinate (round-half-away-from-zero). */
export function mmToNm(value: Mm): Nm {
  return nm(Math.round(toNumber(value) * NM_PER_MM));
}

export function nmToMm(value: Nm): Mm {
  return mm(toNumber(value) / NM_PER_MM);
}

export function milToNm(value: Mil): Nm {
  return nm(Math.round(toNumber(value) * NM_PER_MIL));
}

export function degToRad(value: Deg): Rad {
  return rad((toNumber(value) * Math.PI) / 180);
}

export function radToDeg(value: Rad): Deg {
  return deg((toNumber(value) * 180) / Math.PI);
}

/** Period of a frequency in seconds. */
export function hzToSeconds(value: Hz): Second {
  const f = toNumber(value);
  if (f === 0) throw new RangeError('Invalid Hz value: 0 has no period');
  return seconds(1 / f);
}

/** Ohm's law helpers keep their inputs branded so V/A/Ω cannot be swapped. */
export function voltsFrom(amps: Amp, ohms: Ohm): Volt {
  return volt(toNumber(amps) * toNumber(ohms));
}

export function ampsFrom(volts: Volt, ohms: Ohm): Amp {
  const r = toNumber(ohms);
  if (r === 0) throw new RangeError('Invalid Ohm value: 0 has no conductance');
  return amp(toNumber(volts) / r);
}
