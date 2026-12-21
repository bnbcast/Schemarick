/* Import/export data hardening: encoding detection (UTF-8/BOM/Latin-1/CP1252),
 * line-ending normalization, local-path stripping, import size limits with
 * progress, CSV parsing, BOM import with fuzzy columns, recursive SPICE
 * include resolution with bomb limits, MIME/magic-byte sniffing, staged
 * imports, duplicate-name policies, footprint quarantine, vendorExt bags and
 * multi-file drag-and-drop grouping. Strict TS, zero deps.
 */

import { sanitizeZipEntryName } from './zip.ts';
import { nearlyEqual } from './numeric.ts';

/** Compare optional millimetre coordinates with tolerance (0070). */
function sameMm(a: number | undefined, b: number | undefined): boolean {
  return a === undefined || b === undefined ? a === b : nearlyEqual(a, b);
}

/* ------------------------------------------------------------------------- *
 * Text encodings                                                            *
 * ------------------------------------------------------------------------- */

export type TextEncoding = 'utf-8' | 'utf-8-bom' | 'utf-16le' | 'utf-16be' | 'windows-1252' | 'latin-1';

export interface EncodingDetection {
  encoding: TextEncoding;
  bom: boolean;
  confidence: number;
  reasons: string[];
  warnings: string[];
}

const CP1252_HIGH: Readonly<Record<number, number>> = {
  0x80: 0x20ac, 0x81: 0x81, 0x82: 0x201a, 0x83: 0x0192, 0x84: 0x201e, 0x85: 0x2026, 0x86: 0x2020, 0x87: 0x2021,
  0x88: 0x02c6, 0x89: 0x2030, 0x8a: 0x0160, 0x8b: 0x2039, 0x8c: 0x0152, 0x8d: 0x8d, 0x8e: 0x017d, 0x8f: 0x8f,
  0x90: 0x90, 0x91: 0x2018, 0x92: 0x2019, 0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014,
  0x98: 0x02dc, 0x99: 0x2122, 0x9a: 0x0161, 0x9b: 0x203a, 0x9c: 0x0153, 0x9d: 0x9d, 0x9e: 0x017e, 0x9f: 0x0178
};
const CP1252_REVERSE: ReadonlyMap<number, number> = new Map(Object.entries(CP1252_HIGH).map(([byte, cp]) => [cp, Number(byte)]));

function isValidUtf8(bytes: Uint8Array): boolean {
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i] ?? 0;
    if (b < 0x80) { i++; continue; }
    let needed: number;
    let cp: number;
    let min: number;
    if ((b & 0xe0) === 0xc0) { needed = 1; cp = b & 0x1f; min = 0x80; }
    else if ((b & 0xf0) === 0xe0) { needed = 2; cp = b & 0x0f; min = 0x800; }
    else if ((b & 0xf8) === 0xf0) { needed = 3; cp = b & 0x07; min = 0x10000; }
    else return false;
    if (i + needed >= bytes.length) return false;
    for (let k = 1; k <= needed; k++) {
      const c = bytes[i + k] ?? 0;
      if ((c & 0xc0) !== 0x80) return false;
      cp = (cp << 6) | (c & 0x3f);
    }
    if (cp < min || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return false;
    i += needed + 1;
  }
  return true;
}

/** Detect text encoding from BOM, UTF-8 validity and legacy high-byte patterns. */
export function detectEncoding(bytes: Uint8Array): EncodingDetection {
  const reasons: string[] = [];
  const warnings: string[] = [];
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { encoding: 'utf-8-bom', bom: true, confidence: 1, reasons: ['UTF-8 BOM (EF BB BF).'], warnings };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return { encoding: 'utf-16le', bom: true, confidence: 1, reasons: ['UTF-16 LE BOM (FF FE).'], warnings };
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return { encoding: 'utf-16be', bom: true, confidence: 1, reasons: ['UTF-16 BE BOM (FE FF).'], warnings };
  let hasHigh = false;
  let hasC1 = false;
  for (const b of bytes) {
    if (b >= 0x80) hasHigh = true;
    if (b >= 0x80 && b <= 0x9f) hasC1 = true;
  }
  if (!hasHigh) return { encoding: 'utf-8', bom: false, confidence: 0.6, reasons: ['Pure ASCII is valid UTF-8 (and every legacy encoding).'], warnings };
  if (isValidUtf8(bytes)) return { encoding: 'utf-8', bom: false, confidence: 0.95, reasons: ['Byte sequence is valid multi-byte UTF-8.'], warnings };
  if (hasC1) {
    reasons.push('Bytes in 0x80-0x9F map to printable Windows-1252 glyphs.');
    return { encoding: 'windows-1252', bom: false, confidence: 0.8, reasons, warnings };
  }
  reasons.push('Invalid UTF-8 without C1 bytes; legacy single-byte encoding assumed.');
  warnings.push('Latin-1 and Windows-1252 are indistinguishable for these bytes; Windows-1252 was assumed. Pass an explicit encoding to override.');
  return { encoding: 'windows-1252', bom: false, confidence: 0.55, reasons, warnings };
}

function decodeUtf16(bytes: Uint8Array, littleEndian: boolean): string {
  const parts: string[] = [];
  const start = bytes.length >= 2 && ((littleEndian && bytes[0] === 0xff && bytes[1] === 0xfe) || (!littleEndian && bytes[0] === 0xfe && bytes[1] === 0xff)) ? 2 : 0;
  for (let i = start; i + 1 < bytes.length; i += 2) {
    const lo = bytes[i] ?? 0;
    const hi = bytes[i + 1] ?? 0;
    const unit = littleEndian ? lo | (hi << 8) : (lo << 8) | hi;
    parts.push(String.fromCharCode(unit));
  }
  return parts.join('');
}

/** Decode bytes with the detected (or explicitly requested) encoding. */
export function decodeTextBytes(bytes: Uint8Array, encodingOverride?: TextEncoding): { text: string; encoding: TextEncoding; warnings: string[] } {
  const detection = detectEncoding(bytes);
  const encoding = encodingOverride ?? detection.encoding;
  const warnings = [...detection.warnings];
  let text: string;
  switch (encoding) {
    case 'utf-16le': text = decodeUtf16(bytes, true); break;
    case 'utf-16be': text = decodeUtf16(bytes, false); break;
    case 'latin-1': {
      const parts: string[] = [];
      for (const b of bytes) parts.push(String.fromCharCode(b));
      text = parts.join('');
      break;
    }
    case 'windows-1252': {
      const parts: string[] = [];
      for (const b of bytes) parts.push(String.fromCharCode(CP1252_HIGH[b] ?? b));
      text = parts.join('');
      break;
    }
    default: {
      const slice = encoding === 'utf-8-bom' ? bytes.subarray(3) : bytes;
      try {
        text = new TextDecoder('utf-8', { fatal: true }).decode(slice);
      } catch {
        warnings.push('Invalid UTF-8 sequence replaced with U+FFFD.');
        text = new TextDecoder('utf-8').decode(slice);
      }
    }
  }
  return { text, encoding, warnings };
}

/** Characters that cannot be represented in an encoding (before replacement). */
export function findUnencodableChars(text: string, encoding: TextEncoding): string[] {
  if (encoding.startsWith('utf')) return [];
  const out = new Set<string>();
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if (encoding === 'latin-1') { if (cp > 0xff) out.add(ch); }
    else if (cp > 0xff && !CP1252_REVERSE.has(cp)) out.add(ch);
  }
  return [...out];
}

/** Encode text back into an encoding (round-tripping legacy CAD files). */
export function encodeTextBytes(text: string, encoding: TextEncoding): Uint8Array {
  if (encoding === 'utf-8') return new TextEncoder().encode(text);
  if (encoding === 'utf-8-bom') {
    const body = new TextEncoder().encode(text);
    const out = new Uint8Array(body.length + 3);
    out.set([0xef, 0xbb, 0xbf], 0);
    out.set(body, 3);
    return out;
  }
  const units: number[] = [];
  for (let i = 0; i < text.length; i++) units.push(text.charCodeAt(i));
  if (encoding === 'utf-16le' || encoding === 'utf-16be') {
    const out = new Uint8Array(units.length * 2);
    units.forEach((u, i) => {
      if (encoding === 'utf-16le') { out[i * 2] = u & 0xff; out[i * 2 + 1] = u >> 8; }
      else { out[i * 2] = u >> 8; out[i * 2 + 1] = u & 0xff; }
    });
    return out;
  }
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const cp = text.codePointAt(i) ?? 0;
    if (encoding === 'latin-1') out.push(cp <= 0xff ? cp : 0x3f);
    else if (cp <= 0xff && !(cp >= 0x80 && cp <= 0x9f)) out.push(cp);
    else out.push(CP1252_REVERSE.get(cp) ?? 0x3f);
    if (cp > 0xffff) i++;
  }
  return Uint8Array.from(out);
}

/* ------------------------------------------------------------------------- *
 * Line endings and local paths                                              *
 * ------------------------------------------------------------------------- */

export interface LineEndingStats { style: 'lf' | 'crlf' | 'cr' | 'mixed' | 'none'; crlf: number; lf: number; cr: number }

export function detectLineEndings(text: string): LineEndingStats {
  const crlf = (text.match(/\r\n/g) ?? []).length;
  const loneLf = (text.match(/(?<!\r)\n/g) ?? []).length;
  const loneCr = (text.match(/\r(?!\n)/g) ?? []).length;
  const styles = [crlf > 0 ? 'crlf' : null, loneLf > 0 ? 'lf' : null, loneCr > 0 ? 'cr' : null].filter(Boolean);
  const style: LineEndingStats['style'] = styles.length === 0 ? 'none' : styles.length === 1 ? (styles[0] as LineEndingStats['style']) : 'mixed';
  return { style, crlf, lf: loneLf, cr: loneCr };
}

/** Normalize `\r\n`, `\r` and `\n` to a single line ending. */
export function normalizeLineEndings(text: string, eol: '\n' | '\r\n' = '\n'): string {
  const normalized = String(text ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  return eol === '\n' ? normalized : normalized.replace(/\n/g, '\r\n');
}

export interface PathStripResult {
  text: string;
  stripped: Array<{ path: string; kind: string }>;
}

const LOCAL_PATH_PATTERNS: ReadonlyArray<{ re: RegExp; kind: string }> = [
  { re: /file:\/\/[^\s"'<>]+/g, kind: 'file-url' },
  { re: /(["'])(?:[A-Za-z]:[\\/]|\/(?:Users|home|root|Volumes|mnt)\/)[^"']*\1/g, kind: 'quoted-path' },
  { re: /\b[A-Za-z]:[\\/](?:[^\\/\s"'<>]+[\\/])*[^\\/\s"'<>]*/g, kind: 'windows' },
  { re: /\\\\(?:[^\\\s"'<>]+)\\(?:[^\\\s"'<>]+)(?:\\[^\s"'<>]+)*/g, kind: 'unc' },
  { re: /\/(?:Users|home|root|Volumes|mnt)\/[^\s"'<>]+/g, kind: 'posix' }
];

/** Strip or placeholder absolute local filesystem paths embedded in imports. */
export function stripLocalPaths(text: string): PathStripResult {
  let out = String(text ?? '');
  const stripped: Array<{ path: string; kind: string }> = [];
  for (const { re, kind } of LOCAL_PATH_PATTERNS) {
    out = out.replace(re, (match) => {
      stripped.push({ path: match, kind });
      if (kind === 'quoted-path') {
        const quote = match[0];
        return `${quote}<local-path>${quote}`;
      }
      return '<local-path>';
    });
  }
  return { text: out, stripped };
}

/* ------------------------------------------------------------------------- *
 * Import size limits and progress                                           *
 * ------------------------------------------------------------------------- */

export type ImportKind =
  | 'kicad-schematic' | 'kicad-pcb' | 'kicad-library' | 'gerber' | 'excellon' | 'dxf' | 'svg'
  | 'fritzing' | 'spice' | 'bom-csv' | 'capture' | 'arduino-sketch' | 'model-3d' | 'archive' | 'json';

export const IMPORT_SIZE_LIMITS: Readonly<Record<ImportKind, number>> = Object.freeze({
  'kicad-schematic': 64 * 1024 * 1024,
  'kicad-pcb': 128 * 1024 * 1024,
  'kicad-library': 32 * 1024 * 1024,
  gerber: 32 * 1024 * 1024,
  excellon: 32 * 1024 * 1024,
  dxf: 64 * 1024 * 1024,
  svg: 8 * 1024 * 1024,
  fritzing: 64 * 1024 * 1024,
  spice: 16 * 1024 * 1024,
  'bom-csv': 32 * 1024 * 1024,
  capture: 256 * 1024 * 1024,
  'arduino-sketch': 32 * 1024 * 1024,
  'model-3d': 256 * 1024 * 1024,
  archive: 256 * 1024 * 1024,
  json: 64 * 1024 * 1024
});

export function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
}

export interface ImportSizeCheck {
  ok: boolean;
  level: 'ok' | 'warn' | 'error';
  kind: ImportKind;
  size: number;
  limit: number;
  guidance: string;
}

const SIZE_GUIDANCE: Readonly<Record<ImportKind, string>> = {
  'kicad-schematic': 'Remove unused embedded images or split the hierarchy into sheets.',
  'kicad-pcb': 'Remove embedded 3D models or split the board before importing.',
  'kicad-library': 'Import only the symbols you need, not the whole library.',
  gerber: 'Import one fabrication set at a time and drop unused layers.',
  excellon: 'Import the drill file on its own; merge tool lists first.',
  dxf: 'Purge unused blocks and layers in your CAD tool before exporting.',
  svg: 'Simplify the artwork or convert text to paths and remove embedded bitmaps.',
  fritzing: 'Import the .fzp part instead of the whole bundle, or trim unused views.',
  spice: 'Inline includes or raise the SPICE limit in Settings.',
  'bom-csv': 'Export only the columns you need from your PLM system.',
  capture: 'Downsample the capture or split it by channel.',
  'arduino-sketch': 'Exclude build output and library caches from the folder.',
  'model-3d': 'Simplify the mesh or export with Draco compression.',
  archive: 'Remove large assets from the project before exporting.',
  json: 'Trim unused project data before importing.'
};

/** Check an import against its per-format size ceiling with user guidance. */
export function checkImportSize(kind: ImportKind, size: number): ImportSizeCheck {
  const limit = IMPORT_SIZE_LIMITS[kind] ?? IMPORT_SIZE_LIMITS.json;
  const safeSize = Number.isFinite(size) && size > 0 ? size : 0;
  if (safeSize > limit) {
    return {
      ok: false, level: 'error', kind, size: safeSize, limit,
      guidance: `${formatByteSize(safeSize)} exceeds the ${formatByteSize(limit)} limit for ${kind} imports. ${SIZE_GUIDANCE[kind]}`
    };
  }
  if (safeSize > limit * 0.75) {
    return {
      ok: true, level: 'warn', kind, size: safeSize, limit,
      guidance: `${formatByteSize(safeSize)} is close to the ${formatByteSize(limit)} limit; import may take a while.`
    };
  }
  return { ok: true, level: 'ok', kind, size: safeSize, limit, guidance: 'Within the import size limit.' };
}

export type ImportPhase = 'validate' | 'decode' | 'parse' | 'stage' | 'commit' | 'done';

export interface ImportProgress {
  phase: ImportPhase;
  processed: number;
  total: number;
  percent: number;
  message: string;
}

export interface ProgressReporter {
  readonly last: ImportProgress | null;
  readonly history: ImportProgress[];
  report(phase: ImportPhase, processed: number, message?: string): ImportProgress;
}

/** Create a monotonic, clamped progress reporter for streaming imports. */
export function createProgressReporter(totalBytes: number, sink?: (progress: ImportProgress) => void): ProgressReporter {
  const total = Number.isFinite(totalBytes) && totalBytes > 0 ? totalBytes : 0;
  const history: ImportProgress[] = [];
  const reporter: ProgressReporter = {
    get last() { return history.length ? (history[history.length - 1] ?? null) : null; },
    history,
    report(phase, processed, message = '') {
      const clamped = Math.max(0, Math.min(total || processed, Number.isFinite(processed) ? processed : 0));
      const percent = total > 0 ? Math.round((clamped / total) * 1000) / 10 : 0;
      const progress: ImportProgress = { phase, processed: clamped, total, percent, message };
      history.push(progress);
      if (sink) sink(progress);
      return progress;
    }
  };
  return reporter;
}

/* ------------------------------------------------------------------------- *
 * CSV parsing                                                               *
 * ------------------------------------------------------------------------- */

export type CsvDelimiter = ',' | '\t' | ';' | '|';

export interface CsvTable {
  headers: string[];
  rows: string[][];
  delimiter: CsvDelimiter;
  errors: string[];
  warnings: string[];
  truncated: boolean;
}

function detectDelimiter(line: string): CsvDelimiter {
  const candidates: CsvDelimiter[] = [',', '\t', ';', '|'];
  let best: CsvDelimiter = ',';
  let bestCount = -1;
  for (const d of candidates) {
    const count = line.split(d).length - 1;
    if (count > bestCount) { best = d; bestCount = count; }
  }
  return bestCount > 0 ? best : ',';
}

/** RFC 4180-style CSV/TSV parser with quoting, limits and delimiter detection. */
export function parseCsvTable(text: string, opts?: { delimiter?: CsvDelimiter; maxRows?: number; maxColumns?: number }): CsvTable {
  const maxRows = opts?.maxRows ?? 200_000;
  const maxColumns = opts?.maxColumns ?? 512;
  const errors: string[] = [];
  const warnings: string[] = [];
  const src = normalizeLineEndings(String(text ?? '').replace(/^\uFEFF/, ''), '\n');
  const firstLine = src.split('\n').find((l) => l.trim() !== '') ?? '';
  const delimiter = opts?.delimiter ?? detectDelimiter(firstLine);
  const rawRows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let truncated = false;
  const pushRow = (): void => {
    row.push(field);
    field = '';
    if (row.length === 1 && row[0] === '') { row = []; return; }
    if (rawRows.length >= maxRows) { truncated = true; row = []; return; }
    if (row.length > maxColumns) {
      warnings.push(`Row ${rawRows.length + 1} has ${row.length} columns; truncated to ${maxColumns}.`);
      row = row.slice(0, maxColumns);
    }
    rawRows.push(row);
    row = [];
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
      continue;
    }
    if (ch === '"' && field === '') { inQuotes = true; continue; }
    if (ch === delimiter) { row.push(field); field = ''; continue; }
    if (ch === '\n') { pushRow(); continue; }
    field += ch;
  }
  if (inQuotes) errors.push('CSV ends inside a quoted field.');
  if (field !== '' || row.length > 0) pushRow();
  if (truncated) warnings.push(`CSV exceeds ${maxRows} rows; extra rows were dropped.`);
  if (!rawRows.length) return { headers: [], rows: [], delimiter, errors: [...errors, 'CSV is empty.'], warnings, truncated };
  const headers = (rawRows[0] ?? []).map((h) => h.trim());
  if (new Set(headers.filter(Boolean)).size !== headers.filter(Boolean).length) warnings.push('CSV has duplicate header names.');
  return { headers, rows: rawRows.slice(1), delimiter, errors, warnings, truncated };
}

/** Escape a single CSV field (RFC 4180): quotes doubled, fields with separators/newlines quoted. */
export function escapeCsvField(value: string | number, delimiter: CsvDelimiter = ','): string {
  const s = String(value ?? '');
  if (s.includes('"') || s.includes(delimiter) || /[\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Serialize a CSV table with proper escaping and normalized line endings. */
export function exportCsvTable(headers: readonly string[], rows: ReadonlyArray<ReadonlyArray<string | number>>, delimiter: CsvDelimiter = ','): string {
  const lines = [headers.map((h) => escapeCsvField(h, delimiter)).join(delimiter)];
  for (const row of rows) lines.push(row.map((cell) => escapeCsvField(cell, delimiter)).join(delimiter));
  return lines.join('\n') + '\n';
}

/** Export BOM rows to CSV with all special characters escaped. */
export function exportBomCsv(rows: ReadonlyArray<{ refs: readonly string[]; value?: string; footprint?: string; qty?: number; mpn?: string; manufacturer?: string }>): string {
  return exportCsvTable(
    ['Refs', 'Value', 'Footprint', 'Qty', 'MPN', 'Manufacturer'],
    rows.map((row) => [row.refs.join(' '), row.value ?? '', row.footprint ?? '', row.qty ?? row.refs.length, row.mpn ?? '', row.manufacturer ?? ''])
  );
}

/* ------------------------------------------------------------------------- *
 * BOM import                                                                *
 * ------------------------------------------------------------------------- */

export type BomField = 'refs' | 'value' | 'footprint' | 'qty' | 'mpn' | 'manufacturer';

export interface BomImportRow {
  line: number;
  refs: string[];
  value: string;
  footprint: string;
  qty: number;
  mpn: string;
  manufacturer: string;
  errors: string[];
  warnings: string[];
}

export interface BomImportPreview {
  ok: boolean;
  delimiter: CsvDelimiter;
  headers: string[];
  mapping: Record<BomField, string | null>;
  unmappedColumns: string[];
  rows: BomImportRow[];
  errors: string[];
  warnings: string[];
  stats: { total: number; valid: number; invalid: number; duplicateRefs: string[] };
}

const BOM_FIELD_PATTERNS: Readonly<Record<BomField, ReadonlyArray<{ re: RegExp; score: number }>>> = {
  refs: [
    { re: /^(refs?|references?|designators?|refdes)$/, score: 1 },
    { re: /^(partref|componentref|comp|components)$/, score: 0.8 },
    { re: /(ref|designator)/, score: 0.6 }
  ],
  value: [
    { re: /^(value|val|comment)$/, score: 1 },
    { re: /^(partvalue|description)$/, score: 0.7 },
    { re: /value/, score: 0.5 }
  ],
  footprint: [
    { re: /^(footprint|package|case|pcbfootprint|landpattern)$/, score: 1 },
    { re: /^(fp|pkg)$/, score: 0.8 },
    { re: /(footprint|package)/, score: 0.6 }
  ],
  qty: [
    { re: /^(qty|quantity|count|amount)$/, score: 1 },
    { re: /^(number|num)$/, score: 0.6 }
  ],
  mpn: [
    { re: /^(mpn|manufacturerpart(number)?|mfrpart(number)?|partnumber|partno|part#|pn|ordercode)$/, score: 1 },
    { re: /(mpn|partnumber|partno|order)/, score: 0.7 }
  ],
  manufacturer: [
    { re: /^(manufacturer|mfr|maker|vendor|brand)$/, score: 1 },
    { re: /(manufacturer|vendor|mfr)/, score: 0.6 }
  ]
};

function normalizeHeaderKey(header: string): string {
  return header.toLowerCase().replace(/[^a-z0-9#]+/g, '');
}

function mapBomColumns(headers: readonly string[]): Record<BomField, string | null> {
  const mapping: Record<BomField, string | null> = { refs: null, value: null, footprint: null, qty: null, mpn: null, manufacturer: null };
  const used = new Set<string>();
  const order: BomField[] = ['refs', 'value', 'footprint', 'qty', 'mpn', 'manufacturer'];
  for (const field of order) {
    let best: { header: string; score: number } | null = null;
    for (const header of headers) {
      if (!header || used.has(header)) continue;
      const key = normalizeHeaderKey(header);
      for (const pattern of BOM_FIELD_PATTERNS[field]) {
        if (pattern.re.test(key) && (!best || pattern.score > best.score)) best = { header, score: pattern.score };
      }
    }
    if (best) { mapping[field] = best.header; used.add(best.header); }
  }
  return mapping;
}

/** Expand `R1-R4` style reference ranges (capped to avoid bombs). */
export function expandRefList(raw: string, maxRefs = 4096): string[] {
  const out: string[] = [];
  for (const token of String(raw ?? '').split(/[,;\s]+/).map((t) => t.trim()).filter(Boolean)) {
    const range = /^([A-Za-z_]+)(\d+)-([A-Za-z_]+)?(\d+)$/.exec(token);
    if (range && (!range[3] || range[3] === range[1])) {
      const start = Number.parseInt(range[2] ?? '', 10);
      const end = Number.parseInt(range[4] ?? '', 10);
      if (Number.isFinite(start) && Number.isFinite(end) && end >= start && end - start <= 1000) {
        for (let n = start; n <= end && out.length < maxRefs; n++) out.push(`${range[1]}${n}`);
        continue;
      }
    }
    if (out.length < maxRefs) out.push(token);
  }
  return [...new Set(out)];
}

/** Import a BOM CSV/TSV with fuzzy column mapping and a validation preview. */
export function importBomTable(text: string): BomImportPreview {
  const table = parseCsvTable(text, { maxRows: 100_000, maxColumns: 256 });
  const mapping = mapBomColumns(table.headers);
  const errors = [...table.errors];
  const warnings = [...table.warnings];
  if (!mapping.refs) errors.push('No reference/designator column found; cannot import a BOM without references.');
  const unmappedColumns = table.headers.filter((h) => h && !Object.values(mapping).includes(h));
  const colIndex = (header: string | null): number => (header ? table.headers.indexOf(header) : -1);
  const cell = (row: readonly string[], header: string | null): string => {
    const idx = colIndex(header);
    return idx >= 0 ? (row[idx] ?? '').trim() : '';
  };
  const rows: BomImportRow[] = [];
  const refOwner = new Map<string, number>();
  const duplicateRefs = new Set<string>();
  table.rows.forEach((raw, index) => {
    const line = index + 2;
    const rowErrors: string[] = [];
    const rowWarnings: string[] = [];
    const refs = expandRefList(cell(raw, mapping.refs));
    const qtyText = cell(raw, mapping.qty);
    const qty = qtyText ? Number.parseFloat(qtyText) : refs.length;
    if (!refs.length) rowErrors.push('Row has no references.');
    if (qtyText && (!Number.isFinite(qty) || qty <= 0)) rowErrors.push(`Invalid quantity "${qtyText}".`);
    else if (Number.isFinite(qty) && refs.length && Math.round(qty) !== refs.length) {
      rowWarnings.push(`Quantity ${qty} does not match ${refs.length} reference(s).`);
    }
    for (const ref of refs) {
      const owner = refOwner.get(ref);
      if (owner !== undefined) {
        duplicateRefs.add(ref);
        rowErrors.push(`Reference ${ref} already appeared on line ${owner}.`);
      } else refOwner.set(ref, line);
    }
    if (!cell(raw, mapping.value)) rowWarnings.push('Row has no value.');
    rows.push({
      line,
      refs,
      value: cell(raw, mapping.value),
      footprint: cell(raw, mapping.footprint),
      qty: Number.isFinite(qty) ? qty : refs.length,
      mpn: cell(raw, mapping.mpn),
      manufacturer: cell(raw, mapping.manufacturer),
      errors: rowErrors,
      warnings: rowWarnings
    });
  });
  const valid = rows.filter((r) => r.errors.length === 0).length;
  const invalid = rows.length - valid;
  if (!rows.length) warnings.push('BOM contains no data rows.');
  if (invalid > 0) warnings.push(`${invalid} BOM row(s) have validation errors.`);
  return {
    ok: Boolean(mapping.refs) && errors.length === 0 && rows.length > 0 && invalid === 0,
    delimiter: table.delimiter,
    headers: table.headers,
    mapping,
    unmappedColumns,
    rows,
    errors,
    warnings,
    stats: { total: rows.length, valid, invalid, duplicateRefs: [...duplicateRefs].sort() }
  };
}

/* ------------------------------------------------------------------------- *
 * SPICE include resolution                                                  *
 * ------------------------------------------------------------------------- */

export interface SpiceLimits {
  maxDepth: number;
  maxFiles: number;
  maxLines: number;
  maxBytes: number;
  maxLineLength: number;
}

export const DEFAULT_SPICE_LIMITS: Readonly<SpiceLimits> = Object.freeze({
  maxDepth: 8,
  maxFiles: 64,
  maxLines: 500_000,
  maxBytes: 16 * 1024 * 1024,
  maxLineLength: 100_000
});

export interface SpiceFileRecord { path: string; depth: number; lines: number; bytes: number; includedBy: string | null }

export interface SpiceResolveResult {
  lines: string[];
  files: SpiceFileRecord[];
  errors: string[];
  warnings: string[];
  truncated: boolean;
  stats: { maxDepth: number; files: number; lines: number; bytes: number };
}

function canonicalSpicePath(path: string): string {
  return String(path ?? '').trim().replace(/\\/g, '/').replace(/\/+/g, '/').toLowerCase();
}

function extractSpiceSection(lines: readonly string[], section: string): string[] | null {
  const target = section.toLowerCase();
  const start = lines.findIndex((l) => new RegExp(`^\\s*\\.lib\\s+${target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'i').test(l));
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && /^\s*\.endl\b/i.test(l));
  return lines.slice(start + 1, end < 0 ? lines.length : end);
}

/**
 * Inline SPICE `.include`/`.inc`/`.lib` directives with cycle detection and
 * hard depth/file/line/byte limits, so recursive include bombs terminate.
 */
export function resolveSpiceIncludes(
  source: string,
  readFile: (path: string, from: string) => string | null | undefined,
  limits?: Partial<SpiceLimits>,
  sourceName = '<spice>'
): SpiceResolveResult {
  const lim: SpiceLimits = { ...DEFAULT_SPICE_LIMITS };
  if (limits) {
    for (const key of Object.keys(lim) as Array<keyof SpiceLimits>) {
      const v = limits[key];
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) lim[key] = Math.floor(v);
    }
  }
  const lines: string[] = [];
  const files: SpiceFileRecord[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  let truncated = false;
  let bytes = 0;
  let maxDepth = 0;
  const stack: string[] = [];
  const seen = new Set<string>();

  const visit = (path: string, content: string, depth: number, includedBy: string | null): void => {
    const key = canonicalSpicePath(path);
    if (stack.includes(key)) {
      errors.push(`Recursive SPICE include detected: ${[...stack, key].join(' -> ')}.`);
      truncated = true;
      return;
    }
    if (depth > lim.maxDepth) {
      errors.push(`SPICE include depth ${depth} exceeds the ${lim.maxDepth} limit at "${path}".`);
      truncated = true;
      return;
    }
    if (files.length >= lim.maxFiles) {
      errors.push(`SPICE include file limit (${lim.maxFiles}) exceeded at "${path}".`);
      truncated = true;
      return;
    }
    if (seen.has(key)) {
      warnings.push(`SPICE file "${path}" is included more than once; second include skipped.`);
      return;
    }
    seen.add(key);
    stack.push(key);
    maxDepth = Math.max(maxDepth, depth);
    const normalized = normalizeLineEndings(content, '\n');
    const fileLines = normalized.split('\n');
    bytes += normalized.length;
    files.push({ path, depth, lines: fileLines.length, bytes: normalized.length, includedBy });
    if (bytes > lim.maxBytes) {
      errors.push(`SPICE includes exceed the ${lim.maxBytes}-byte limit.`);
      truncated = true;
    }
    for (const rawLine of fileLines) {
      if (truncated && lines.length >= lim.maxLines) break;
      if (lines.length >= lim.maxLines) {
        errors.push(`SPICE line limit (${lim.maxLines}) exceeded.`);
        truncated = true;
        break;
      }
      let line = rawLine;
      if (line.length > lim.maxLineLength) {
        warnings.push(`SPICE line in "${path}" is ${line.length} chars; truncated to ${lim.maxLineLength}.`);
        line = line.slice(0, lim.maxLineLength);
      }
      const m = /^\s*\.(include|inc|lib)\s+(?:"([^"]+)"|'([^']+)'|(\S+))(.*)$/i.exec(line);
      if (!m) {
        lines.push(line);
        continue;
      }
      const includePath = m[2] ?? m[3] ?? m[4] ?? '';
      const section = (m[5] ?? '').trim();
      if (!includePath) {
        warnings.push(`Empty SPICE include directive in "${path}" ignored.`);
        continue;
      }
      const included = readFile(includePath, path);
      if (included === null || included === undefined) {
        errors.push(`SPICE include "${includePath}" (from "${path}") could not be read.`);
        continue;
      }
      let body = included;
      if (section && /^lib$/i.test(m[1] ?? '')) {
        const extracted = extractSpiceSection(normalizeLineEndings(included, '\n').split('\n'), section);
        if (extracted) body = extracted.join('\n');
        else warnings.push(`SPICE section "${section}" not found in "${includePath}"; including the whole file.`);
      }
      lines.push(`* --- begin include ${includePath}${section ? ` [${section}]` : ''} (depth ${depth + 1}) ---`);
      visit(includePath, body, depth + 1, path);
      lines.push(`* --- end include ${includePath} ---`);
      if (truncated && lines.length >= lim.maxLines) break;
    }
    stack.pop();
  };

  visit(sourceName, String(source ?? ''), 0, null);
  return { lines, files, errors, warnings, truncated, stats: { maxDepth, files: files.length, lines: lines.length, bytes } };
}

/* ------------------------------------------------------------------------- *
 * MIME / magic bytes                                                        *
 * ------------------------------------------------------------------------- */

export type InteropFileKind =
  | 'kicad-schematic' | 'kicad-pcb' | 'kicad-symbol' | 'kicad-footprint'
  | 'gerber' | 'excellon' | 'dxf' | 'svg' | 'xml' | 'fritzing-bundle' | 'zip'
  | 'json' | 'csv' | 'spice' | 'step' | 'obj' | 'gltf' | 'glb' | 'vcd'
  | 'text' | 'binary' | 'empty' | 'unknown';

export interface MagicCheck {
  kind: InteropFileKind;
  mime: string;
  label: string;
  confidence: 'high' | 'medium' | 'low';
  declaredExtension: string | null;
  extensionMatches: boolean;
  warnings: string[];
}

const KIND_MIME: Readonly<Record<InteropFileKind, string>> = {
  'kicad-schematic': 'application/x-kicad-schematic',
  'kicad-pcb': 'application/x-kicad-pcb',
  'kicad-symbol': 'application/x-kicad-symbol',
  'kicad-footprint': 'application/x-kicad-footprint',
  gerber: 'application/vnd.gerber',
  excellon: 'application/x-excellon',
  dxf: 'image/vnd.dxf',
  svg: 'image/svg+xml',
  xml: 'application/xml',
  'fritzing-bundle': 'application/x-fritzing',
  zip: 'application/zip',
  json: 'application/json',
  csv: 'text/csv',
  spice: 'application/x-spice',
  step: 'model/step',
  obj: 'model/obj',
  gltf: 'model/gltf+json',
  glb: 'model/gltf-binary',
  vcd: 'text/x-vcd',
  text: 'text/plain',
  binary: 'application/octet-stream',
  empty: 'application/x-empty',
  unknown: 'application/octet-stream'
};

const EXTENSION_KIND: Readonly<Record<string, InteropFileKind>> = {
  kicad_sch: 'kicad-schematic', kicad_pcb: 'kicad-pcb', kicad_sym: 'kicad-symbol', kicad_mod: 'kicad-footprint',
  gtl: 'gerber', gbl: 'gerber', gts: 'gerber', gbs: 'gerber', gto: 'gerber', gbo: 'gerber', gtp: 'gerber', gbp: 'gerber',
  gko: 'gerber', gm1: 'gerber', g1: 'gerber', g2: 'gerber', g3: 'gerber',
  drl: 'excellon', xln: 'excellon', exc: 'excellon', nc: 'excellon', tap: 'excellon',
  dxf: 'dxf', svg: 'svg', xml: 'xml', fzp: 'xml', fzz: 'zip', zip: 'zip',
  json: 'json', csv: 'csv', tsv: 'csv', cir: 'spice', lib: 'spice', sub: 'spice', mod: 'spice', spice: 'spice',
  step: 'step', stp: 'step', obj: 'obj', gltf: 'gltf', glb: 'glb', vcd: 'vcd',
  ino: 'text', h: 'text', hpp: 'text', cpp: 'text', c: 'text', txt: 'text', md: 'text'
};

function asciiPrefix(bytes: Uint8Array, length = 256): string {
  let out = '';
  for (let i = 0; i < Math.min(bytes.length, length); i++) out += String.fromCharCode(bytes[i] ?? 0);
  return out;
}

/** Sniff a file's real type from magic bytes/content, cross-checking the extension. */
export function sniffFileType(bytes: Uint8Array, name?: string): MagicCheck {
  const lowerName = String(name ?? '').toLowerCase();
  const compoundExtension = ['kicad_sch', 'kicad_pcb', 'kicad_sym', 'kicad_mod'].find((e) => lowerName.endsWith(`.${e}`));
  const declaredExtension = compoundExtension ?? (/\.([A-Za-z0-9]+)$/.exec(lowerName)?.[1] ?? null);
  const expected = declaredExtension ? EXTENSION_KIND[declaredExtension] : undefined;
  const warnings: string[] = [];
  let kind: InteropFileKind = 'unknown';
  let confidence: MagicCheck['confidence'] = 'low';
  let label = 'unknown';
  if (!bytes || bytes.length === 0) {
    kind = 'empty'; confidence = 'high'; label = 'empty file';
  } else if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04) {
    kind = expected === 'zip' && declaredExtension === 'fzz' ? 'fritzing-bundle' : 'zip';
    confidence = 'high'; label = 'ZIP archive';
  } else if (bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46) {
    kind = 'glb'; confidence = 'high'; label = 'glTF binary';
  } else if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    kind = 'binary'; confidence = 'high'; label = 'PNG image';
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    kind = 'binary'; confidence = 'high'; label = 'JPEG image';
  } else if (asciiPrefix(bytes, 4) === '%PDF') {
    kind = 'binary'; confidence = 'high'; label = 'PDF document';
  } else {
    const prefix = asciiPrefix(bytes, 1024);
    const trimmed = prefix.replace(/^\uFEFF/, '').trimStart();
    const lower = trimmed.toLowerCase();
    if (trimmed.startsWith('ISO-10303-21')) { kind = 'step'; confidence = 'high'; label = 'STEP model'; }
    else if (/^\(kicad_sch\b/.test(trimmed)) { kind = 'kicad-schematic'; confidence = 'high'; label = 'KiCad schematic'; }
    else if (/^\(kicad_pcb\b/.test(trimmed)) { kind = 'kicad-pcb'; confidence = 'high'; label = 'KiCad PCB'; }
    else if (/^\(kicad_symbol_lib\b/.test(trimmed)) { kind = 'kicad-symbol'; confidence = 'high'; label = 'KiCad symbol library'; }
    else if (/^\((footprint|module)\b/.test(trimmed)) { kind = 'kicad-footprint'; confidence = 'high'; label = 'KiCad footprint'; }
    else if (/^<\?xml/.test(trimmed) || trimmed.startsWith('<')) {
      kind = /<svg[\s>]/i.test(prefix) ? 'svg' : 'xml';
      confidence = 'high'; label = kind === 'svg' ? 'SVG document' : 'XML document';
    }
    else if (/^(\{|\[)/.test(trimmed)) {
      kind = expected === 'gltf' ? 'gltf' : 'json';
      confidence = 'high'; label = 'JSON document';
    }
    else if (/^\$date|^\$version|^\$timescale|^\$enddefinitions/m.test(trimmed)) { kind = 'vcd'; confidence = 'high'; label = 'VCD dump'; }
    else if (/^M48\b/.test(trimmed) || (/^(METRIC|INCH)/m.test(prefix) && /T\d+C[\d.]+/.test(prefix))) { kind = 'excellon'; confidence = 'high'; label = 'Excellon drill'; }
    else if (/%FS[A-Z]*X\d\dY\d\d\*%|%MO(MM|IN)\*%|%ADD\d+/.test(prefix)) { kind = 'gerber'; confidence = 'high'; label = 'Gerber layer'; }
    else if (/^0\s*\r?\n\s*SECTION/m.test(prefix) || lower.includes('$acadver')) { kind = 'dxf'; confidence = 'high'; label = 'DXF drawing'; }
    else if (/^#\s|^v\s+-?\d|^o\s|^mtllib\s/m.test(trimmed)) { kind = 'obj'; confidence = 'medium'; label = 'Wavefront OBJ'; }
    else if (/^\*|^\.(title|include|lib|subckt|model|end)\b/mi.test(trimmed) && expected === 'spice') { kind = 'spice'; confidence = 'medium'; label = 'SPICE netlist'; }
    else if (prefix.includes(',') || prefix.includes('\t')) { kind = 'csv'; confidence = 'low'; label = 'Delimited text'; }
    else if (/^[\x09\x0a\x0d\x20-\x7e\u00a0-\uffff]*$/.test(prefix)) { kind = 'text'; confidence = 'low'; label = 'Plain text'; }
    else { kind = 'binary'; confidence = 'medium'; label = 'Binary data'; }
  }
  const extensionMatches = !expected || expected === kind || (expected === 'zip' && kind === 'fritzing-bundle') ||
    (expected === 'xml' && (kind === 'svg' || kind === 'xml')) || (expected === 'text' && (kind === 'text' || kind === 'spice')) ||
    (expected === 'spice' && kind === 'text' && declaredExtension === 'mod');
  if (!extensionMatches && expected) warnings.push(`Extension .${declaredExtension} suggests ${expected}, but content is ${kind}.`);
  if (kind === 'binary' && expected && expected !== 'binary') warnings.push('Binary content will be rejected by text parsers.');
  return { kind, mime: KIND_MIME[kind], label, confidence, declaredExtension, extensionMatches, warnings };
}

/* ------------------------------------------------------------------------- *
 * Staged imports                                                            *
 * ------------------------------------------------------------------------- */

export type StagedStatus = 'staged' | 'validated' | 'failed' | 'committed' | 'discarded';

export interface StagedImport {
  id: string;
  name: string;
  kind: string;
  byteLength: number;
  status: StagedStatus;
  errors: string[];
  warnings: string[];
}

interface StagedRecord { meta: StagedImport; data: unknown }

/**
 * Import into a staging buffer first: nothing reaches the open project until
 * the staged payload has been validated and explicitly committed.
 */
export class ImportStagingArea {
  private records = new Map<string, StagedRecord>();
  private seq = 0;

  stage(name: string, kind: string, byteLength: number, loader: () => unknown): StagedImport {
    this.seq++;
    const id = `staged-${this.seq}`;
    const rawName = String(name ?? '');
    const stripped = stripLocalPaths(rawName);
    const basename = rawName.split(/[\\/]/).pop() ?? rawName;
    const displayName = stripped.stripped.length ? basename || '<local-path>' : rawName;
    const meta: StagedImport = {
      id, name: displayName, kind, byteLength: Math.max(0, Math.floor(byteLength) || 0), status: 'staged', errors: [],
      warnings: stripped.stripped.length ? [`Stripped ${stripped.stripped.length} local filesystem path(s) from the import name.`] : []
    };
    try {
      const data = loader();
      this.records.set(id, { meta, data });
    } catch (error) {
      meta.status = 'failed';
      meta.errors.push(error instanceof Error ? error.message : String(error));
      this.records.set(id, { meta, data: undefined });
    }
    return { ...meta, errors: [...meta.errors], warnings: [...meta.warnings] };
  }

  validate(id: string, validator: (data: unknown) => string[]): { ok: boolean; errors: string[] } {
    const record = this.records.get(id);
    if (!record) return { ok: false, errors: [`Unknown staged import "${id}".`] };
    if (record.meta.status === 'failed' || record.meta.status === 'discarded' || record.meta.status === 'committed') {
      return { ok: false, errors: [`Staged import "${id}" is ${record.meta.status} and cannot be validated.`] };
    }
    let errors: string[] = [];
    try {
      errors = validator(record.data) ?? [];
    } catch (error) {
      errors = [error instanceof Error ? error.message : String(error)];
    }
    record.meta.errors = [...errors];
    record.meta.status = errors.length ? 'failed' : 'validated';
    return { ok: errors.length === 0, errors: [...errors] };
  }

  commit(id: string, target: { merge: (data: unknown) => void }): { committed: boolean; errors: string[] } {
    const record = this.records.get(id);
    if (!record) return { committed: false, errors: [`Unknown staged import "${id}".`] };
    if (record.meta.status !== 'validated') {
      return { committed: false, errors: [`Staged import "${id}" is ${record.meta.status}; validate it before committing.`] };
    }
    try {
      target.merge(record.data);
      record.meta.status = 'committed';
      return { committed: true, errors: [] };
    } catch (error) {
      record.meta.status = 'failed';
      const message = error instanceof Error ? error.message : String(error);
      record.meta.errors.push(message);
      return { committed: false, errors: [message] };
    }
  }

  /**
   * Diff a staged import against the current project entities before the
   * caller commits it, so the merge can be previewed (added/removed/changed)
   * instead of applied blind. Never mutates the staged payload or project.
   */
  previewMerge(id: string, current: Readonly<Record<string, string>>): { ok: boolean; preview: MergePreview | null; errors: string[] } {
    const record = this.records.get(id);
    if (!record) return { ok: false, preview: null, errors: [`Unknown staged import "${id}".`] };
    if (record.meta.status !== 'staged' && record.meta.status !== 'validated') {
      return { ok: false, preview: null, errors: [`Staged import "${id}" is ${record.meta.status}; only staged or validated imports can be previewed.`] };
    }
    const data = record.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return { ok: false, preview: null, errors: [`Staged import "${id}" is not a keyed entity record and cannot be diffed.`] };
    }
    const incoming: Record<string, string> = {};
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      incoming[key] = typeof value === 'string' ? value : JSON.stringify(value);
    }
    return { ok: true, preview: buildMergePreview(current, incoming), errors: [] };
  }

  discard(id: string): boolean {
    const record = this.records.get(id);
    if (!record) return false;
    if (record.meta.status === 'committed') return false;
    record.meta.status = 'discarded';
    return true;
  }

  list(): StagedImport[] {
    return [...this.records.values()].map((r) => ({ ...r.meta, errors: [...r.meta.errors], warnings: [...r.meta.warnings] }));
  }

  get(id: string): StagedImport | null {
    const record = this.records.get(id);
    return record ? { ...record.meta, errors: [...record.meta.errors], warnings: [...record.meta.warnings] } : null;
  }
}

/* ------------------------------------------------------------------------- *
 * Merge preview                                                             *
 * ------------------------------------------------------------------------- */

export interface MergePreview {
  added: string[];
  removed: string[];
  changed: Array<{ key: string; before: string; after: string }>;
  unchanged: number;
  hasChanges: boolean;
  summary: string;
}

/** Build a visual-diff model for merging an imported sub-circuit or library. */
export function buildMergePreview(current: Readonly<Record<string, string>>, incoming: Readonly<Record<string, string>>): MergePreview {
  const added: string[] = [];
  const removed: string[] = [];
  const changed: Array<{ key: string; before: string; after: string }> = [];
  let unchanged = 0;
  const keys = new Set([...Object.keys(current), ...Object.keys(incoming)]);
  for (const key of [...keys].sort()) {
    const before = current[key];
    const after = incoming[key];
    if (before === undefined && after !== undefined) added.push(key);
    else if (before !== undefined && after === undefined) removed.push(key);
    else if (before !== after && before !== undefined && after !== undefined) changed.push({ key, before, after });
    else unchanged++;
  }
  const hasChanges = added.length + removed.length + changed.length > 0;
  return {
    added, removed, changed, unchanged, hasChanges,
    summary: `${added.length} added, ${removed.length} removed, ${changed.length} changed, ${unchanged} unchanged`
  };
}

/* ------------------------------------------------------------------------- *
 * Duplicate names                                                           *
 * ------------------------------------------------------------------------- */

export type DuplicatePolicy = 'rename' | 'skip' | 'overwrite';

export interface DuplicateResolution {
  accepted: Array<{ original: string; final: string; action: 'add' | 'rename' | 'skip' | 'overwrite' }>;
  renamed: Array<{ from: string; to: string }>;
  skipped: string[];
  overwritten: string[];
}

/** Resolve duplicate library/footprint names with an explicit rename/skip/overwrite policy. */
export function resolveDuplicateNames(existing: readonly string[], incoming: readonly string[], policy: DuplicatePolicy = 'rename', opts: { caseSensitive?: boolean } = {}): DuplicateResolution {
  const caseSensitive = opts.caseSensitive !== false;
  const keyOf = (name: string): string => (caseSensitive ? name : name.toLowerCase());
  const used = new Set(existing.map(keyOf));
  const accepted: DuplicateResolution['accepted'] = [];
  const renamed: DuplicateResolution['renamed'] = [];
  const skipped: string[] = [];
  const overwritten: string[] = [];
  for (const original of incoming) {
    const key = keyOf(original);
    if (!used.has(key)) {
      used.add(key);
      accepted.push({ original, final: original, action: 'add' });
      continue;
    }
    if (policy === 'skip') { skipped.push(original); accepted.push({ original, final: original, action: 'skip' }); continue; }
    if (policy === 'overwrite') { overwritten.push(original); accepted.push({ original, final: original, action: 'overwrite' }); continue; }
    let n = 2;
    let candidate = `${original}__${n}`;
    while (used.has(keyOf(candidate))) { n++; candidate = `${original}__${n}`; }
    used.add(keyOf(candidate));
    renamed.push({ from: original, to: candidate });
    accepted.push({ original, final: candidate, action: 'rename' });
  }
  return { accepted, renamed, skipped, overwritten };
}

/* ------------------------------------------------------------------------- *
 * Footprint sanity & quarantine                                             *
 * ------------------------------------------------------------------------- */

export type PadShape = 'circle' | 'rect' | 'oval' | 'roundrect' | 'trapezoid' | 'custom' | 'polygon';
const KNOWN_PAD_SHAPES = new Set<string>(['circle', 'rect', 'oval', 'roundrect', 'trapezoid', 'custom', 'polygon']);

export interface PadSpec {
  number: string;
  shape: PadShape | string;
  widthMm: number;
  heightMm: number;
  drillMm?: number;
  plated?: boolean;
  layers?: readonly string[];
  xMm?: number;
  yMm?: number;
}

export interface CourtyardSpec { xMm: number; yMm: number; widthMm: number; heightMm: number }

export interface FootprintSpec {
  name: string;
  pads: readonly PadSpec[];
  courtyard?: CourtyardSpec | null;
  attributes?: Readonly<Record<string, string>>;
}

export interface FootprintValidation {
  name: string;
  ok: boolean;
  quarantined: boolean;
  errors: string[];
  warnings: string[];
}

/** Validate pad numbers/shapes/drill sizes and courtyard bounds on ingest. */
export function validateFootprint(footprint: FootprintSpec): FootprintValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const name = String(footprint?.name ?? '').trim();
  if (!name) errors.push('Footprint has no name.');
  if (/[\\/]/.test(name) || name.includes('..')) errors.push('Footprint name contains a path separator.');
  if (name.length > 128) errors.push('Footprint name exceeds 128 characters.');
  const pads = footprint?.pads ?? [];
  if (!pads.length) errors.push('Footprint has no pads.');
  const numbers = new Map<string, PadSpec>();
  pads.forEach((pad, index) => {
    const tag = `Pad ${index + 1}${pad.number ? ` (${pad.number})` : ''}`;
    if (!String(pad.number ?? '').trim()) errors.push(`${tag} has an empty pad number.`);
    if (!KNOWN_PAD_SHAPES.has(String(pad.shape))) warnings.push(`${tag} uses unknown pad shape "${pad.shape}".`);
    const w = Number(pad.widthMm);
    const h = Number(pad.heightMm);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) errors.push(`${tag} has non-positive pad dimensions.`);
    else {
      if (w > 100 || h > 100) errors.push(`${tag} is absurdly large (${w} x ${h} mm).`);
      else if (w > 30 || h > 30) warnings.push(`${tag} is unusually large (${w} x ${h} mm).`);
    }
    const drill = pad.drillMm;
    if (drill !== undefined) {
      if (!Number.isFinite(drill) || drill <= 0) errors.push(`${tag} has a non-positive drill size.`);
      else {
        const minSide = Math.min(w, h);
        const annular = (minSide - drill) / 2;
        if (drill >= minSide) errors.push(`${tag} drill ${drill} mm is not smaller than the pad (${w} x ${h} mm).`);
        else if (annular < 0.05) errors.push(`${tag} annular ring is ${annular.toFixed(3)} mm (< 0.05 mm).`);
        if (drill > 6.5) warnings.push(`${tag} drill ${drill} mm exceeds common fabrication tooling (6.5 mm).`);
        if (drill > 20) errors.push(`${tag} drill ${drill} mm is implausible.`);
      }
    }
    const key = String(pad.number ?? '');
    const previous = numbers.get(key);
    if (previous && sameMm(previous.xMm, pad.xMm) && sameMm(previous.yMm, pad.yMm) && previous.shape === pad.shape) {
      errors.push(`${tag} duplicates pad number ${key} at the same position.`);
    }
    numbers.set(key, pad);
    if (pad.xMm !== undefined && !Number.isFinite(pad.xMm)) errors.push(`${tag} has a non-finite X position.`);
    if (pad.yMm !== undefined && !Number.isFinite(pad.yMm)) errors.push(`${tag} has a non-finite Y position.`);
  });
  const courtyard = footprint?.courtyard;
  if (!courtyard) {
    warnings.push('Footprint has no courtyard; add one before placing it.');
  } else {
    if (!(courtyard.widthMm > 0) || !(courtyard.heightMm > 0)) errors.push('Courtyard has non-positive dimensions.');
    const minX = courtyard.xMm;
    const maxX = courtyard.xMm + courtyard.widthMm;
    const minY = courtyard.yMm;
    const maxY = courtyard.yMm + courtyard.heightMm;
    for (const pad of pads) {
      if (pad.xMm === undefined || pad.yMm === undefined) continue;
      const tol = 0.01;
      if (pad.xMm < minX - tol || pad.xMm > maxX + tol || pad.yMm < minY - tol || pad.yMm > maxY + tol) {
        errors.push(`Pad ${pad.number} at (${pad.xMm}, ${pad.yMm}) lies outside the courtyard.`);
      }
    }
  }
  return { name, ok: errors.length === 0, quarantined: errors.length > 0, errors, warnings };
}

export interface FootprintQuarantineResult {
  accepted: FootprintSpec[];
  quarantined: FootprintValidation[];
  summary: { accepted: number; quarantined: number };
}

/** Split imported footprints into accepted and quarantined (never crashing). */
export function quarantineFootprints(footprints: readonly FootprintSpec[]): FootprintQuarantineResult {
  const accepted: FootprintSpec[] = [];
  const quarantined: FootprintValidation[] = [];
  for (const footprint of footprints) {
    const validation = validateFootprint(footprint);
    if (validation.quarantined) quarantined.push(validation);
    else accepted.push(footprint);
  }
  return { accepted, quarantined, summary: { accepted: accepted.length, quarantined: quarantined.length } };
}

/* ------------------------------------------------------------------------- *
 * vendorExt bag                                                             *
 * ------------------------------------------------------------------------- */

export interface VendorExtEntry { format: string; key: string; payload: unknown; origin?: string | undefined }

export class VendorExtBag {
  private entries: VendorExtEntry[] = [];

  add(entry: VendorExtEntry): this {
    const format = String(entry.format ?? '').trim();
    const key = String(entry.key ?? '').trim();
    if (!format || !key) throw new Error('vendorExt entries need a format and key.');
    this.entries.push({ ...entry, format, key });
    return this;
  }

  merge(other: VendorExtBag | readonly VendorExtEntry[]): this {
    const list = other instanceof VendorExtBag ? other.list() : other;
    for (const entry of list) this.add(entry);
    return this;
  }

  list(): VendorExtEntry[] {
    return this.entries.map((e) => ({ ...e }));
  }

  get(format: string, key?: string): VendorExtEntry[] {
    return this.entries.filter((e) => e.format === format && (key === undefined || e.key === key)).map((e) => ({ ...e }));
  }

  toRecord(): Record<string, unknown[]> {
    const out: Record<string, unknown[]> = {};
    for (const entry of this.entries) (out[`${entry.format}:${entry.key}`] ??= []).push(entry.payload);
    return out;
  }

  static fromRecord(record: Readonly<Record<string, unknown>>, format: string, origin?: string): VendorExtBag {
    const bag = new VendorExtBag();
    for (const [compound, value] of Object.entries(record)) {
      const idx = compound.indexOf(':');
      const entryFormat = idx >= 0 ? compound.slice(0, idx) : format;
      const key = idx >= 0 ? compound.slice(idx + 1) : compound;
      // toRecord always stores an array of payloads per key; expand it back.
      const payloads = Array.isArray(value) ? value : [value];
      for (const payload of payloads) bag.add({ format: entryFormat, key, payload, origin });
    }
    return bag;
  }
}

/** Serialize a vendorExt bag with a hard size cap (never inflating imports unbounded). */
export function serializeVendorExt(bag: VendorExtBag, maxBytes = 1024 * 1024): { json: string; truncated: boolean; errors: string[] } {
  const errors: string[] = [];
  let entries = bag.list();
  let json = JSON.stringify(entries);
  let truncated = false;
  while (json.length > maxBytes && entries.length > 0) {
    entries = entries.slice(0, -1);
    truncated = true;
    json = JSON.stringify(entries);
  }
  if (truncated) errors.push(`vendorExt exceeded ${maxBytes} bytes and was truncated to ${entries.length} entries.`);
  return { json, truncated, errors };
}

/* ------------------------------------------------------------------------- *
 * Multi-file drag & drop ingest                                             *
 * ------------------------------------------------------------------------- */

export interface DroppedFile { name: string; bytes: Uint8Array }

export type IngestGroupKind = 'gerber-set' | 'kicad-project' | 'fritzing-bundle' | 'arduino-sketch' | 'logic-capture' | 'bom' | 'spice-set' | 'dxf-set' | 'mixed' | 'unknown';

export interface IngestGroup {
  id: string;
  kind: IngestGroupKind;
  root: string;
  files: Array<{ name: string; relativePath: string; size: number; type: InteropFileKind }>;
  warnings: string[];
}

export interface MultiFileIngestResult {
  groups: IngestGroup[];
  errors: string[];
  warnings: string[];
}

function groupKindFor(file: DroppedFile, type: InteropFileKind, ext: string): IngestGroupKind {
  if (type === 'gerber' || type === 'excellon') return 'gerber-set';
  if (type.startsWith('kicad-')) return 'kicad-project';
  if (ext === 'fzz' || ext === 'fzp') return 'fritzing-bundle';
  if (['ino', 'h', 'hpp', 'cpp', 'c'].includes(ext)) return 'arduino-sketch';
  if (['vcd', 'sr', 'sal', 'logicdata'].includes(ext)) return 'logic-capture';
  if (ext === 'csv' || ext === 'tsv') return 'bom';
  if (type === 'spice') return 'spice-set';
  if (type === 'dxf') return 'dxf-set';
  return 'unknown';
}

/** Group a multi-file drop (Gerber set, KiCad folder, sketch, BOM...) into import units. */
export function groupDroppedFiles(files: readonly DroppedFile[], opts?: { maxFiles?: number; maxTotalBytes?: number }): MultiFileIngestResult {
  const maxFiles = opts?.maxFiles ?? 2000;
  const maxTotalBytes = opts?.maxTotalBytes ?? 512 * 1024 * 1024;
  const errors: string[] = [];
  const warnings: string[] = [];
  if (files.length === 0) return { groups: [], errors: ['No files were dropped.'], warnings };
  if (files.length > maxFiles) errors.push(`Too many files dropped (${files.length} > ${maxFiles}).`);
  let totalBytes = 0;
  const groups = new Map<string, IngestGroup>();
  const seenPaths = new Set<string>();
  for (const file of files) {
    const size = file.bytes?.byteLength ?? 0;
    totalBytes += size;
    const relativePath = sanitizeZipEntryName(file.name);
    const parts = relativePath.split('/');
    const basename = parts[parts.length - 1] ?? relativePath;
    const root = parts.length > 1 ? parts[0] : '';
    const ext = (/\.([A-Za-z0-9]+)$/.exec(basename)?.[1] ?? '').toLowerCase();
    const magic = sniffFileType(file.bytes, basename);
    if (magic.warnings.length) warnings.push(...magic.warnings.map((w) => `${relativePath}: ${w}`));
    const kind = groupKindFor(file, magic.kind, ext);
    const groupRoot = root || (kind === 'gerber-set' ? '.' : basename);
    const id = `${kind}:${groupRoot}`;
    let group = groups.get(id);
    if (!group) { group = { id, kind, root: groupRoot, files: [], warnings: [] }; groups.set(id, group); }
    if (seenPaths.has(relativePath)) {
      warnings.push(`Duplicate dropped path "${relativePath}"; the later file wins.`);
      group.files = group.files.filter((f) => f.relativePath !== relativePath);
    }
    seenPaths.add(relativePath);
    group.files.push({ name: basename, relativePath, size, type: magic.kind });
  }
  if (totalBytes > maxTotalBytes) errors.push(`Dropped files total ${formatByteSize(totalBytes)}, exceeding the ${formatByteSize(maxTotalBytes)} limit.`);
  for (const group of groups.values()) {
    group.files.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
    if (group.kind === 'gerber-set' && group.files.length < 2) group.warnings.push('A fabrication set usually contains at least copper, drill and outline files.');
    if (group.kind === 'kicad-project' && !group.files.some((f) => /\.kicad_pcb$|\.kicad_sch$/i.test(f.relativePath))) {
      group.warnings.push('KiCad group has no .kicad_pcb or .kicad_sch entry.');
    }
    if (group.kind === 'arduino-sketch' && !group.files.some((f) => /\.ino$/i.test(f.relativePath))) group.warnings.push('Sketch group has no .ino file.');
  }
  const ordered = [...groups.values()].sort((a, b) => a.id.localeCompare(b.id));
  return { groups: ordered, errors, warnings: [...new Set(warnings)] };
}
