// SPDX-License-Identifier: MIT
/* Coordinate naming conventions (hardening 0099).
 *
 * Every coordinate variable carries its unit as a suffix: `xMm`, `yPx`,
 * `clearanceMil`, `gridNm`. The helpers below let audits and reviewers read the
 * unit from a name and reject arithmetic that mixes two different units
 * (e.g. `xMm + widthPx`) - the classic source of 25.4x geometry bugs.
 */

export const LENGTH_UNITS = ['Mm', 'Mil', 'Nm', 'Px', 'In'] as const;
export type LengthUnit = (typeof LENGTH_UNITS)[number];

/** Canonical suffix for each unit: `xMm`, `xMil`, `xNm`, `xPx`, `xIn`. */
export const UNIT_SUFFIX: Readonly<Record<LengthUnit, string>> = Object.freeze({
  Mm: 'Mm',
  Mil: 'Mil',
  Nm: 'Nm',
  Px: 'Px',
  In: 'In'
});

/** Unit encoded in an identifier suffix, or null when the name is unitless. */
export function unitOfName(name: string): LengthUnit | null {
  for (const unit of LENGTH_UNITS) {
    if (name.endsWith(UNIT_SUFFIX[unit]) && name.length > UNIT_SUFFIX[unit].length) return unit;
  }
  return null;
}

/** True when `name` follows the suffix convention. */
export function hasUnitSuffix(name: string): boolean {
  return unitOfName(name) !== null;
}

/** Rename a bare coordinate to its unit-suffixed form (`x`, `Mm` -> `xMm`). */
export function withUnitSuffix(name: string, unit: LengthUnit): string {
  return hasUnitSuffix(name) ? name : name + UNIT_SUFFIX[unit];
}

const IDENT = String.raw`[A-Za-z_$][\w$]*`;
const MIXED = new RegExp(String.raw`(${IDENT})\s*([+\-])\s*(${IDENT})`, 'g');

interface MixedUnitExpression {
  left: string;
  right: string;
  units: [LengthUnit, LengthUnit];
}

/** Add/subtract expressions whose operands carry two different unit suffixes. */
export function mixedUnitOperands(line: string): MixedUnitExpression[] {
  const out: MixedUnitExpression[] = [];
  for (const match of line.matchAll(MIXED)) {
    const [, left, , right] = match;
    if (!left || !right) continue;
    const a = unitOfName(left);
    const b = unitOfName(right);
    if (!a || !b || a === b) continue;
    /* `spanPx / pxPerMm` converts before the sum: not a unit mix. */
    const following = line.slice((match.index ?? 0) + match[0].length).trimStart()[0];
    if (following === '/') continue;
    out.push({ left, right, units: [a, b] });
  }
  return out;
}
