/* Accessible numeric input handling for the Studio inspectors.
 *
 * Two jobs:
 *  1. Keep half-typed text ("-", ".", "1e-") alive instead of swallowing it, so the
 *     controlled input never fights the user while they type (0763).
 *  2. Understand engineering unit suffixes ("10mil", "0.25mm", "4k7", "100nF", "3.3V")
 *     and normalize them for display (0764), while producing human range errors (0765).
 *
 * All values are parsed to a canonical SI-ish base per kind:
 *   length -> mm, resistance -> ohm, capacitance -> farad, voltage -> volt, ...
 */

export type NumericDraftState = 'empty' | 'incomplete' | 'valid' | 'invalid';

export interface NumericDraft {
  state: NumericDraftState;
  value: number | null;
  text: string;
  reason?: string;
}

const FULL_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/** Parse an in-progress numeric draft without rejecting intermediate keystrokes. */
export function parseNumericDraft(raw: string): NumericDraft {
  const text = String(raw == null ? '' : raw).trim();
  if (!text) return { state: 'empty', value: null, text };
  if (FULL_NUMBER.test(text)) {
    const value = Number(text);
    if (Number.isFinite(value)) return { state: 'valid', value, text };
    return { state: 'invalid', value: null, text, reason: 'Number is out of range' };
  }
  if (/^[+-]?$/.test(text) || /^[+-]?(?:(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?)?|[eE][+-]?|\.)$/.test(text)) {
    return { state: 'incomplete', value: null, text };
  }
  return { state: 'invalid', value: null, text, reason: 'Not a valid number' };
}

export type UnitKind =
  | 'length'
  | 'resistance'
  | 'capacitance'
  | 'inductance'
  | 'voltage'
  | 'current'
  | 'power'
  | 'frequency'
  | 'time'
  | 'percent'
  | 'rpm'
  | 'scalar';

interface UnitSpec {
  symbol: string;
  kind: UnitKind;
  /** Multiply by this to reach the canonical base unit for the kind. */
  factor: number;
  aliases: string[];
}

/* Canonical bases: length mm, time s, frequency Hz, everything electrical in its SI unit. */
const UNIT_SPECS: ReadonlyArray<UnitSpec> = [
  { symbol: 'mm', kind: 'length', factor: 1, aliases: ['mm', 'millimeter', 'millimetre', 'millimeters', 'millimetres'] },
  { symbol: 'mil', kind: 'length', factor: 0.0254, aliases: ['mil', 'mils', 'thou'] },
  { symbol: 'in', kind: 'length', factor: 25.4, aliases: ['inch', 'inches', 'in', '"'] },
  { symbol: 'um', kind: 'length', factor: 0.001, aliases: ['um', 'µm', 'μm', 'micron', 'microns'] },
  { symbol: 'cm', kind: 'length', factor: 10, aliases: ['cm'] },
  { symbol: 'Ω', kind: 'resistance', factor: 1, aliases: ['ohms', 'ohm', 'Ω', '\u2126'] },
  { symbol: 'F', kind: 'capacitance', factor: 1, aliases: ['farads', 'farad', 'F', 'f'] },
  { symbol: 'H', kind: 'inductance', factor: 1, aliases: ['henries', 'henry', 'H', 'h'] },
  { symbol: 'V', kind: 'voltage', factor: 1, aliases: ['volts', 'volt', 'V', 'v'] },
  { symbol: 'A', kind: 'current', factor: 1, aliases: ['amps', 'amp', 'A', 'a'] },
  { symbol: 'W', kind: 'power', factor: 1, aliases: ['watts', 'watt', 'W', 'w'] },
  { symbol: 'Hz', kind: 'frequency', factor: 1, aliases: ['hertz', 'Hz', 'hz'] },
  { symbol: 's', kind: 'time', factor: 1, aliases: ['secs', 'sec', 's'] },
  { symbol: '%', kind: 'percent', factor: 1, aliases: ['%'] },
  { symbol: 'rpm', kind: 'rpm', factor: 1, aliases: ['rpm'] }
];

/* Longest alias first so "mil" wins over a hypothetical "m" + "il" split. */
const UNIT_ALIASES: ReadonlyArray<{ alias: string; spec: UnitSpec }> = UNIT_SPECS
  .flatMap((spec) => spec.aliases.map((alias) => ({ alias, spec })))
  .sort((a, b) => b.alias.length - a.alias.length);

const PREFIX_SCALE: Readonly<Record<string, number>> = {
  p: 1e-12,
  n: 1e-9,
  u: 1e-6,
  'µ': 1e-6,
  'μ': 1e-6,
  m: 1e-3,
  k: 1e3,
  K: 1e3,
  M: 1e6,
  G: 1e9
};

/* "4k7" / "2m2" / "1u5": mantissa, optional engineering prefix, trailing fraction digits. */
const ENGINEERING_CORE = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))([pnuµmkKMG]?)(\d*)$/;

const CANONICAL_UNIT: Readonly<Partial<Record<UnitKind, string>>> = {
  length: 'mm',
  resistance: 'Ω',
  capacitance: 'F',
  inductance: 'H',
  voltage: 'V',
  current: 'A',
  power: 'W',
  frequency: 'Hz',
  time: 's',
  percent: '%',
  rpm: 'rpm'
};

export interface ParsedUnitValue {
  kind: UnitKind;
  /** Unit symbol when one was supplied (or implied by the expected kind). */
  unit: string | null;
  /** Value in the canonical base unit for `kind`. */
  value: number;
  /** Human-readable engineering form, e.g. "0.254 mm", "4.7 kΩ", "100 nF". */
  display: string;
  /** True when the suffix was a bare multiplier such as 4k7 rather than an explicit unit. */
  scalarSuffix: boolean;
}

interface FindUnitResult {
  spec: UnitSpec | null;
  numberText: string;
}

function findUnit(raw: string, expected?: UnitKind): FindUnitResult {
  for (const { alias, spec } of UNIT_ALIASES) {
    if (!raw.endsWith(alias)) continue;
    const numberText = raw.slice(0, raw.length - alias.length);
    if (!numberText) continue;
    /* The remainder must still be a number or an engineering core ("100n", "4k7"). */
    if (!FULL_NUMBER.test(numberText) && !ENGINEERING_CORE.test(numberText)) continue;
    if (expected && spec.kind !== expected) continue;
    return { spec, numberText };
  }
  return { spec: null, numberText: raw };
}

function parseCore(numberText: string): { value: number; prefix: string } | null {
  if (FULL_NUMBER.test(numberText)) return { value: Number(numberText), prefix: '' };
  const m = ENGINEERING_CORE.exec(numberText);
  if (!m) return null;
  const mantissa = Number(m[1]);
  if (!Number.isFinite(mantissa)) return null;
  const scale = m[2] ? PREFIX_SCALE[m[2]] ?? 1 : 1;
  const fraction = m[3] ? Number('0.' + m[3]) : 0;
  return { value: (mantissa + fraction) * scale, prefix: m[2] || '' };
}

/** Format an engineering value with the most readable SI prefix. */
export function formatEngineering(value: number, unit: string | null, kind: UnitKind = 'scalar'): string {
  if (!Number.isFinite(value)) return '—';
  const u = unit || (kind !== 'scalar' ? CANONICAL_UNIT[kind] || '' : '');
  if (kind === 'length') return `${trimNumber(value)} mm`;
  if (kind === 'percent') return `${trimNumber(value)}%`;
  if (kind === 'time') {
    const abs = Math.abs(value);
    if (abs < 1e-6) return `${trimNumber(value / 1e-9)} ns`;
    if (abs < 1e-3) return `${trimNumber(value / 1e-6)} µs`;
    if (abs < 1) return `${trimNumber(value / 1e-3)} ms`;
    return `${trimNumber(value)} s`;
  }
  if (value === 0) return `0${u ? ' ' + u : ''}`;
  const abs = Math.abs(value);
  const table: ReadonlyArray<[number, string]> = [
    [1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']
  ];
  for (const [scale, prefix] of table) {
    if (abs >= scale || scale === 1e-12) return `${trimNumber(value / scale)}${prefix ? ' ' + prefix : ' '}${u}`.replace(/\s+$/, '');
  }
  return `${trimNumber(value)} ${u}`.trim();
}

function trimNumber(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (n === 0) return '0';
  const rounded = Number(n.toPrecision(6));
  return String(rounded);
}

/** Parse "10mil", "0.25mm", "4k7", "100nF", "3.3V" (optionally constrained to a kind). */
export function parseUnitValue(raw: string, expected?: UnitKind): ParsedUnitValue | null {
  const text = String(raw == null ? '' : raw).trim().replace(/\s+/g, '').replace(/\u2126/g, 'Ω');
  if (!text) return null;
  const { spec, numberText } = findUnit(text, expected);
  const core = parseCore(numberText);
  if (!core) return null;
  const kind: UnitKind = spec ? spec.kind : expected || 'scalar';
  if (expected && spec && spec.kind !== expected) return null;
  const factor = spec ? spec.factor : 1;
  const value = core.value * factor;
  if (!Number.isFinite(value)) return null;
  const unit = spec ? spec.symbol : expected ? CANONICAL_UNIT[expected] || null : null;
  return {
    kind,
    unit,
    value,
    display: formatEngineering(value, unit, kind),
    scalarSuffix: Boolean(core.prefix) && !spec
  };
}

/** Normalize a typed value for display, e.g. "10mil" -> "0.254 mm", "4k7" -> "4.7 kΩ". */
export function normalizeUnitInput(raw: string, expected?: UnitKind): string | null {
  const parsed = parseUnitValue(raw, expected);
  return parsed ? parsed.display : null;
}

export interface NumericRange {
  min?: number | undefined;
  max?: number | undefined;
  /** Unit shown in messages (not used for conversion). */
  unit?: string;
  step?: number | undefined;
  integer?: boolean;
}

export interface RangeValidation {
  ok: boolean;
  message: string | null;
}

function unitSuffix(range: NumericRange): string {
  return range.unit ? ' ' + range.unit : '';
}

/** "0.1 to 10 mm" / "at most 10 mm" / "at least 0.1 mm". */
export function describeValidRange(range: NumericRange): string {
  const u = unitSuffix(range);
  if (range.min != null && range.max != null) return `${trimNumber(range.min)} to ${trimNumber(range.max)}${u}`;
  if (range.min != null) return `at least ${trimNumber(range.min)}${u}`;
  if (range.max != null) return `at most ${trimNumber(range.max)}${u}`;
  return range.unit ? `a value in ${range.unit}` : 'a number';
}

export function validateNumericRange(value: number | null | undefined, range: NumericRange = {}): RangeValidation {
  if (value == null || !Number.isFinite(value)) return { ok: false, message: 'Enter a number.' };
  const u = unitSuffix(range);
  if (range.integer && !Number.isInteger(value)) return { ok: false, message: `Use a whole number${u}.` };
  if (range.min != null && range.max != null && (value < range.min || value > range.max)) {
    return { ok: false, message: `Must be between ${trimNumber(range.min)} and ${trimNumber(range.max)}${u} (got ${trimNumber(value)}${u}).` };
  }
  if (range.min != null && value < range.min) {
    return { ok: false, message: `Must be at least ${trimNumber(range.min)}${u} (got ${trimNumber(value)}${u}).` };
  }
  if (range.max != null && value > range.max) {
    return { ok: false, message: `Must be at most ${trimNumber(range.max)}${u} (got ${trimNumber(value)}${u}).` };
  }
  if (range.step != null && range.step > 0) {
    const steps = value / range.step;
    if (Math.abs(steps - Math.round(steps)) > 1e-6) {
      return { ok: false, message: `Must be a multiple of ${trimNumber(range.step)}${u}.` };
    }
  }
  return { ok: true, message: null };
}

export interface NumericInputValidation {
  draft: NumericDraft;
  parsed: ParsedUnitValue | null;
  value: number | null;
  /** Inline error, or null while empty/incomplete so typing is never punished. */
  error: string | null;
  /** Normalized display text, only when the value is valid and in range. */
  normalized: string | null;
}

/** One-stop validation for a numeric inspector field with optional unit suffixes. */
export function validateNumericInput(raw: string, range: NumericRange = {}, expected?: UnitKind): NumericInputValidation {
  const text = String(raw == null ? '' : raw).trim();
  const draft = parseNumericDraft(text);
  if (!text) return { draft, parsed: null, value: null, error: null, normalized: null };

  /* Units make the raw text non-numeric ("12mm"), so parse the whole value first. */
  const parsed = parseUnitValue(text, expected);
  if (parsed) {
    const rangeCheck = validateNumericRange(parsed.value, range);
    return {
      draft: { state: 'valid', value: parsed.value, text },
      parsed,
      value: parsed.value,
      error: rangeCheck.ok ? null : rangeCheck.message,
      normalized: rangeCheck.ok ? parsed.display : null
    };
  }

  if (draft.state === 'incomplete') return { draft, parsed: null, value: null, error: null, normalized: null };
  if (draft.state === 'valid') {
    return { draft, parsed: null, value: null, error: 'Unrecognized unit or number format (try 4.7k, 100nF, 0.25mm).', normalized: null };
  }
  return { draft, parsed: null, value: null, error: draft.reason || 'Not a valid number', normalized: null };
}
