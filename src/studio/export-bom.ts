/* BOM grouping, multi-format export and count reconciliation (0411, 0413, 0446).
 * Every grouping key includes value, tolerance, rating, footprint and all vendor part
 * numbers, so a consolidated BOM can never merge electrically different parts.
 */

import { escapeCsvCell } from './industrial-engine.ts';
import { buildZip, type ZipEntry } from './zip.ts';
import { stableStringify } from './helpers.ts';

export interface BomPartAttributes {
  value?: string;
  tolerance?: string;
  rating?: string;
  footprint?: string;
  mpn?: string;
  manufacturer?: string;
  lcsc?: string;
  digikey?: string;
  mouser?: string;
  lifecycle?: string;
  dnp?: boolean;
  mechanical?: boolean;
  virtual?: boolean;
}

export interface BomItem {
  ref: string;
  part: string;
  slug: string;
  attrs: BomPartAttributes;
}

export interface BomLine {
  refs: string[];
  qty: number;
  part: string;
  slug: string;
  attrs: Required<Pick<BomPartAttributes, 'value' | 'footprint' | 'dnp'>> & BomPartAttributes;
}

function normAttr(value: string | undefined): string {
  return String(value ?? '').trim();
}

/** Full identity key: any differing attribute produces a separate BOM line. */
export function bomGroupKey(item: BomItem): string {
  const a = item.attrs;
  return [
    item.slug,
    normAttr(a.value),
    normAttr(a.tolerance),
    normAttr(a.rating),
    normAttr(a.footprint),
    normAttr(a.mpn),
    normAttr(a.manufacturer),
    normAttr(a.lcsc),
    normAttr(a.digikey),
    normAttr(a.mouser),
    normAttr(a.lifecycle),
    a.dnp ? 'dnp' : 'pop'
  ].join('\u0001');
}

/** Group BOM items without ever merging differing values/tolerances/ratings/footprints/MPNs. */
export function groupBomLines(items: readonly BomItem[]): BomLine[] {
  const map = new Map<string, BomLine>();
  for (const item of items) {
    const key = bomGroupKey(item);
    const existing = map.get(key);
    if (existing) {
      existing.refs.push(item.ref);
      existing.qty += 1;
      continue;
    }
    map.set(key, {
      refs: [item.ref],
      qty: 1,
      part: item.part,
      slug: item.slug,
      attrs: {
        ...item.attrs,
        value: normAttr(item.attrs.value) || '—',
        footprint: normAttr(item.attrs.footprint) || 'UNKNOWN',
        dnp: item.attrs.dnp === true
      }
    });
  }
  return [...map.values()]
    .map((line) => ({ ...line, refs: [...line.refs].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) }))
    .sort((a, b) => Number(a.attrs.dnp) - Number(b.attrs.dnp) || b.qty - a.qty || a.part.localeCompare(b.part) || (a.refs[0] ?? '').localeCompare(b.refs[0] ?? ''));
}

export const BOM_COLUMNS = [
  'Designators',
  'Qty',
  'Value',
  'Footprint',
  'MPN',
  'Manufacturer',
  'LCSC',
  'DigiKey',
  'Mouser',
  'Lifecycle',
  'DNP'
] as const;

export type BomColumn = (typeof BOM_COLUMNS)[number];

export interface BomExportOptions {
  /** Include DNP lines (default true, flagged in the DNP column). */
  includeDnp?: boolean;
  /** Extra columns appended after the standard set. */
  extraColumns?: ReadonlyArray<{ header: string; value: (line: BomLine) => string }>;
}

/** RFC-4180 BOM CSV with formula-injection neutralization. */
export function bomToCsv(lines: readonly BomLine[], opts: BomExportOptions = {}): string {
  const extra = opts.extraColumns ?? [];
  const header = [...BOM_COLUMNS, ...extra.map((c) => c.header)];
  const rows: string[] = [header.map((h) => escapeCsvCell(h)).join(',')];
  for (const line of lines) {
    if (line.attrs.dnp && opts.includeDnp === false) continue;
    const cells: Array<string | number | boolean> = [
      line.refs.join(' '),
      line.qty,
      line.attrs.value,
      line.attrs.footprint,
      line.attrs.mpn ?? '',
      line.attrs.manufacturer ?? '',
      line.attrs.lcsc ?? '',
      line.attrs.digikey ?? '',
      line.attrs.mouser ?? '',
      line.attrs.lifecycle ?? '',
      line.attrs.dnp ? 'yes' : 'no'
    ];
    for (const col of extra) cells.push(col.value(line));
    rows.push(cells.map((c) => escapeCsvCell(c)).join(','));
  }
  return rows.join('\r\n') + '\r\n';
}

export interface BomJson {
  schema: 'schemarick.bom.v1';
  columns: readonly string[];
  lines: Array<Record<string, string | number | boolean>>;
  totals: { lines: number; parts: number; dnp: number };
}

export function bomToJson(lines: readonly BomLine[], opts: BomExportOptions = {}): string {
  const kept = lines.filter((l) => !(l.attrs.dnp && opts.includeDnp === false));
  const doc: BomJson = {
    schema: 'schemarick.bom.v1',
    columns: BOM_COLUMNS,
    lines: kept.map((l) => ({
      designators: l.refs.join(' '),
      qty: l.qty,
      value: l.attrs.value,
      footprint: l.attrs.footprint,
      mpn: l.attrs.mpn ?? '',
      manufacturer: l.attrs.manufacturer ?? '',
      lcsc: l.attrs.lcsc ?? '',
      digikey: l.attrs.digikey ?? '',
      mouser: l.attrs.mouser ?? '',
      lifecycle: l.attrs.lifecycle ?? '',
      dnp: l.attrs.dnp
    })),
    totals: {
      lines: kept.length,
      parts: kept.reduce((n, l) => n + l.qty, 0),
      dnp: kept.filter((l) => l.attrs.dnp).reduce((n, l) => n + l.qty, 0)
    }
  };
  return stableStringify(doc) + '\n';
}

function xmlEscape(value: string | number | boolean): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function columnName(index: number): string {
  let n = index;
  let name = '';
  do {
    name = String.fromCharCode(65 + (n % 26)) + name;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return name;
}

/**
 * Minimal but valid XLSX (SpreadsheetML) workbook: inline strings, one sheet,
 * deterministic ZIP packaging via zip.ts.
 */
export function bomToXlsx(lines: readonly BomLine[], opts: BomExportOptions = {}): Uint8Array {
  const extra = opts.extraColumns ?? [];
  const header: string[] = [...BOM_COLUMNS, ...extra.map((c) => c.header)];
  const data: Array<Array<string | number | boolean>> = [];
  for (const line of lines) {
    if (line.attrs.dnp && opts.includeDnp === false) continue;
    const row: Array<string | number | boolean> = [
      line.refs.join(' '),
      line.qty,
      line.attrs.value,
      line.attrs.footprint,
      line.attrs.mpn ?? '',
      line.attrs.manufacturer ?? '',
      line.attrs.lcsc ?? '',
      line.attrs.digikey ?? '',
      line.attrs.mouser ?? '',
      line.attrs.lifecycle ?? '',
      line.attrs.dnp ? 'yes' : 'no'
    ];
    for (const col of extra) row.push(col.value(line));
    data.push(row);
  }
  const sheetRows = [header, ...data].map((row, r) => {
    const cells = row.map((cell, c) => {
      const ref = `${columnName(c)}${r + 1}`;
      if (typeof cell === 'number' && Number.isFinite(cell)) return `<c r="${ref}"><v>${cell}</v></c>`;
      return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(cell)}</t></is></c>`;
    }).join('');
    return `<row r="${r + 1}">${cells}</row>`;
  }).join('');

  const entries: ZipEntry[] = [
    {
      name: '[Content_Types].xml',
      content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '</Types>'
    },
    {
      name: '_rels/.rels',
      content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>'
    },
    {
      name: 'xl/workbook.xml',
      content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="BOM" sheetId="1" r:id="rId1"/></sheets></workbook>'
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '</Relationships>'
    },
    {
      name: 'xl/worksheets/sheet1.xml',
      content: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:' +
        `${columnName(header.length - 1)}${data.length + 1}"/>` +
        `<sheetData>${sheetRows}</sheetData></worksheet>`
    }
  ];
  return buildZip(entries);
}

/* ------------------------------------------------------------------ */
/* 0446: BOM count reconciliation                                     */
/* ------------------------------------------------------------------ */

export interface BomCountSources {
  /** Populated parts counted in the exported BOM (qty of non-DNP lines). */
  bomPopulated: number;
  /** All instances in the schematic, including DNP/mechanical/virtual. */
  schematicInstances: number;
  dnp: number;
  mechanical: number;
  virtual: number;
}

export interface BomCountReconciliation {
  ok: boolean;
  expectedPopulated: number;
  actualPopulated: number;
  errors: string[];
}

/** Verify BOM part count equals schematic instances minus DNP/mechanical/virtual symbols. */
export function reconcileBomCounts(s: BomCountSources): BomCountReconciliation {
  const errors: string[] = [];
  for (const [name, value] of Object.entries(s)) {
    if (!Number.isInteger(value) || value < 0) errors.push(`${name} must be a non-negative integer (got ${String(value)}).`);
  }
  const expectedPopulated = s.schematicInstances - s.dnp - s.mechanical - s.virtual;
  if (expectedPopulated < 0) errors.push('DNP/mechanical/virtual counts exceed schematic instances.');
  if (s.bomPopulated !== expectedPopulated) {
    errors.push(`BOM populated parts ${s.bomPopulated} != schematic populated count ${expectedPopulated}.`);
  }
  return { ok: errors.length === 0, expectedPopulated, actualPopulated: s.bomPopulated, errors };
}
