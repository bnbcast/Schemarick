/* Locale-aware UI formatting with a strict ASCII boundary for EDA files (0775).
 *
 * Rule: humans see their locale's separators; files (netlists, CSV, JSON, Gerber
 * coordinates) always use "." decimals and never localized digits. */

/** Format a number for the UI in the user's locale. */
export function formatUiNumber(locale: string, value: number, options: Intl.NumberFormatOptions = {}): string {
  if (!Number.isFinite(value)) return '—';
  try {
    return new Intl.NumberFormat(locale, options).format(value);
  } catch {
    return new Intl.NumberFormat('en-US', options).format(value);
  }
}

/** Format a date/time for the UI in the user's locale. */
export function formatUiDateTime(
  locale: string,
  value: number | Date,
  options: Intl.DateTimeFormatOptions = {}
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat(locale, options).format(date);
  } catch {
    return date.toISOString();
  }
}

/** "3 minutes ago" / "in 2 days", localized. */
export function formatUiRelativeTime(
  locale: string,
  value: number,
  unit: Intl.RelativeTimeFormatUnit,
  options: Intl.RelativeTimeFormatOptions = { numeric: 'auto' }
): string {
  try {
    return new Intl.RelativeTimeFormat(locale, options).format(value, unit);
  } catch {
    return `${value} ${unit}`;
  }
}

/** The BCP-47 locale of the running UI (navigator.language), en-US outside a browser. */
export function uiLocale(nav?: { language?: string } | null): string {
  const language = nav === undefined ? (typeof navigator !== 'undefined' ? navigator.language : '') : nav?.language || '';
  return language || 'en-US';
}

/** Pick the largest sensible unit for an elapsed time and format it relative to now. */
export function formatUiRelativeFromNow(locale: string, timestampMs: number, nowMs = Date.now()): string {
  if (!Number.isFinite(timestampMs)) return '—';
  const diffSec = Math.round((timestampMs - nowMs) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 60) return formatUiRelativeTime(locale, diffSec, 'second');
  if (abs < 3600) return formatUiRelativeTime(locale, Math.round(diffSec / 60), 'minute');
  if (abs < 86400) return formatUiRelativeTime(locale, Math.round(diffSec / 3600), 'hour');
  if (abs < 30 * 86400) return formatUiRelativeTime(locale, Math.round(diffSec / 86400), 'day');
  if (abs < 365 * 86400) return formatUiRelativeTime(locale, Math.round(diffSec / (30 * 86400)), 'month');
  return formatUiRelativeTime(locale, Math.round(diffSec / (365 * 86400)), 'year');
}

export interface EdaNumberOptions {
  precision?: number;
  trimZeros?: boolean;
}

/** Expand exponent notation into plain decimal without ever using a comma. */
function toPlainDecimal(value: number): string {
  const text = String(value);
  const match = /^(-?)(\d+)(?:\.(\d+))?[eE]([+-]?\d+)$/.exec(text);
  if (!match) return text;
  const sign = match[1];
  const intPart = match[2] ?? '0';
  const fracPart = match[3] || '';
  const exponent = Number(match[4]);
  const digits = intPart + fracPart;
  const point = intPart.length + exponent;
  if (point <= 0) return `${sign}0.${'0'.repeat(-point)}${digits}`;
  if (point >= digits.length) return `${sign}${digits}${'0'.repeat(point - digits.length)}`;
  return `${sign}${digits.slice(0, point)}.${digits.slice(point)}`;
}

/**
 * Serialize a number for EDA files: ASCII digits, "." decimal, no grouping,
 * no exponent notation. This is the only form that may enter a netlist or CSV.
 */
export function formatEdaNumber(value: number, options: EdaNumberOptions = {}): string {
  if (!Number.isFinite(value)) return '0';
  const { precision, trimZeros = true } = options;
  let text = precision != null ? value.toFixed(precision) : toPlainDecimal(value);
  if (trimZeros && text.includes('.')) text = text.replace(/0+$/, '').replace(/\.$/, '');
  if (text === '-0') text = '0';
  return text;
}

const ASCII_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

/** Strict parser for EDA file numbers: rejects commas, grouping, localized digits. */
export function parseEdaNumber(text: string): number | null {
  const trimmed = String(text == null ? '' : text).trim();
  if (!trimmed || !ASCII_NUMBER.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

interface LocaleSymbols {
  decimal: string;
  group: string[];
  minus: string;
  digits: string[];
}

function localeSymbols(locale: string): LocaleSymbols {
  const parts = new Intl.NumberFormat(locale, { useGrouping: true }).formatToParts(-1234567.5);
  const decimal = parts.find((p) => p.type === 'decimal')?.value || '.';
  const minus = parts.find((p) => p.type === 'minusSign')?.value || '-';
  const group = parts.filter((p) => p.type === 'group').map((p) => p.value);
  const digits = Array.from({ length: 10 }, (_, i) => new Intl.NumberFormat(locale, { useGrouping: false }).format(i));
  return { decimal, group, minus, digits };
}

/** Parse text typed in a localized number field ("1.234,5" in de-DE). */
export function parseLocalizedNumber(locale: string, text: string): number | null {
  let input = String(text == null ? '' : text).trim();
  if (!input) return null;
  let symbols: LocaleSymbols;
  try {
    symbols = localeSymbols(locale);
  } catch {
    symbols = { decimal: '.', group: [','], minus: '-', digits: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] };
  }
  if (symbols.digits.length === 10) {
    const digitMap = new Map(symbols.digits.map((digit, i) => [digit, String(i)]));
    input = Array.from(input).map((ch) => digitMap.get(ch) ?? ch).join('');
  }
  for (const group of symbols.group) input = input.split(group).join('');
  input = input.replace(/\u00A0|\u202F|\s/g, '');
  input = input.split(symbols.decimal).join('.');
  input = input.split(symbols.minus).join('-').replace(/\u2212/g, '-');
  return parseEdaNumber(input);
}

/** The decimal separator a locale displays ("," for de-DE, "." for en-US). */
export function localeDecimalSeparator(locale: string): string {
  try {
    return localeSymbols(locale).decimal;
  } catch {
    return '.';
  }
}

const RTL_LANGUAGES = new Set(['ar', 'he', 'fa', 'ur', 'ps', 'sd', 'ug', 'yi', 'dv', 'ckb', 'ku', 'nqo']);

export function isRtlLocale(locale: string): boolean {
  const base = String(locale || '').toLowerCase().split(/[-_]/)[0];
  if (!base) return false;
  if (base === 'ku') return true;
  return RTL_LANGUAGES.has(base);
}

export function localeDirection(locale: string): 'ltr' | 'rtl' {
  return isRtlLocale(locale) ? 'rtl' : 'ltr';
}

/** Unicode bidi isolate so mixed-direction names cannot scramble surrounding UI. */
export function bidiIsolate(text: string, dir: 'auto' | 'ltr' | 'rtl' = 'auto'): string {
  const open = dir === 'ltr' ? '\u2066' : dir === 'rtl' ? '\u2067' : '\u2068';
  return `${open}${String(text == null ? '' : text)}\u2069`;
}
