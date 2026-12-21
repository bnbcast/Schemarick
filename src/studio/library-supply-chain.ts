/* Supply-chain integrity for the part library: alternate MPNs, AVL import, bulk CSV
 * edits, price breaks / MOQ rollup, unknown pricing states and virtual-part BOM
 * exclusion (hardening domain 17: 0813 / 0815 / 0828 / 0829 / 0830 / 0847). */

import { normalizePartNumber } from './library-search.ts';
import type { PartLifecycleStatus } from './part-library-tools.ts';

/* ------------------------------------------------------------------ */
/* CSV parsing                                                         */
/* ------------------------------------------------------------------ */

/** RFC-4180-style CSV row parser (quotes, escaped quotes, CRLF, embedded newlines). */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const src = String(text ?? '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
      continue;
    }
    if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.length > 1 || (r[0] ?? '').trim().length > 0);
}

function headerKey(row: string[]): string[] {
  return row.map((c) => c.trim().toLowerCase());
}

/* ------------------------------------------------------------------ */
/* 0813 / 0815: alternate MPNs + company AVL                            */
/* ------------------------------------------------------------------ */

export interface AvlEntry {
  mpn: string;
  manufacturer?: string;
  supplier?: string;
  preferred: boolean;
  notes?: string;
}

export interface AvlImportResult {
  entries: AvlEntry[];
  errors: string[];
  duplicates: string[];
}

/** Import a company AVL CSV (`MPN,Manufacturer,Supplier,Preferred,Notes`; header optional). */
export function parseAvlCsv(csv: string): AvlImportResult {
  const entries: AvlEntry[] = [];
  const errors: string[] = [];
  const duplicates: string[] = [];
  const seen = new Set<string>();
  const rows = parseCsvRows(csv);
  rows.forEach((row, i) => {
    const cells = row.map((c) => c.trim());
    const head = headerKey(row);
    if (i === 0 && head[0] === 'mpn') return;
    if (!cells[0]) { errors.push(`row ${i + 1}: missing MPN`); return; }
    if (cells[0].length > 64) { errors.push(`row ${i + 1}: MPN too long`); return; }
    const preferredRaw = (cells[3] ?? '').toLowerCase();
    if (preferredRaw && !['true', 'false', 'yes', 'no', '1', '0', 'y', 'n'].includes(preferredRaw)) {
      errors.push(`row ${i + 1}: invalid Preferred value "${cells[3]}"`);
      return;
    }
    const entry: AvlEntry = {
      mpn: cells[0],
      preferred: ['true', 'yes', '1', 'y'].includes(preferredRaw)
    };
    if (cells[1]) entry.manufacturer = cells[1];
    if (cells[2]) entry.supplier = cells[2];
    if (cells[4]) entry.notes = cells[4];
    const key = `${normalizePartNumber(entry.mpn)}|${entry.supplier ?? ''}`;
    if (seen.has(key)) duplicates.push(entry.mpn);
    else { seen.add(key); entries.push(entry); }
  });
  return { entries, errors, duplicates };
}

/** Merge AVL entries, preferring the newer `preferred` flag and deduplicating by MPN+supplier. */
export function mergeAvl(existing: readonly AvlEntry[], imported: readonly AvlEntry[]): AvlEntry[] {
  const map = new Map<string, AvlEntry>();
  for (const e of [...existing, ...imported]) {
    const key = `${normalizePartNumber(e.mpn)}|${e.supplier ?? ''}`;
    const prev = map.get(key);
    map.set(key, prev ? { ...prev, ...e, preferred: e.preferred || prev.preferred } : { ...e });
  }
  return [...map.values()];
}

/** Alternate/second-source MPNs for one BOM line, primary first and deduplicated. */
export function alternateMpns(line: { mpn?: string | null; alternates?: string[] }): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const mpn of [line.mpn ?? '', ...(line.alternates ?? [])]) {
    const key = normalizePartNumber(mpn);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(mpn.trim());
  }
  return out;
}

export interface AlternateAvailability {
  mpn: string;
  stock: number;
  lifecycle?: PartLifecycleStatus;
  unitPrice?: number | null;
}

/** Rank alternates: in-stock active parts first, then lifecycle risk, then price. */
export function rankAlternates(alternates: readonly string[], availability: readonly AlternateAvailability[]): AlternateAvailability[] {
  const byMpn = new Map(availability.map((a) => [normalizePartNumber(a.mpn), a]));
  const risk = (s?: PartLifecycleStatus): number => (s === 'Active' || s === undefined ? 0 : s === 'NRND' ? 1 : s === 'EOL' ? 2 : s === 'Obsolete' ? 3 : 1);
  return alternates
    .map((mpn) => byMpn.get(normalizePartNumber(mpn)) ?? { mpn, stock: 0 })
    .sort((a, b) =>
      Number(b.stock > 0) - Number(a.stock > 0) ||
      risk(a.lifecycle) - risk(b.lifecycle) ||
      (a.unitPrice ?? Infinity) - (b.unitPrice ?? Infinity) ||
      a.mpn.localeCompare(b.mpn)
    );
}

/* ------------------------------------------------------------------ */
/* 0829 / 0830: price breaks, MOQ, explicit unknown pricing            */
/* ------------------------------------------------------------------ */

export const PRICE_STALE_DAYS = 30;

export interface PriceBreak {
  /** Minimum order quantity for this unit price. */
  qty: number;
  unitPrice: number | null;
  currency?: string;
}

export type PriceState = 'known' | 'unknown' | 'stale';

export const UNKNOWN_PRICE_LABEL = 'Unknown / Quote Required';

export interface PricedLine {
  ref: string;
  qty: number;
  mpn?: string | null;
  unitPrice?: number | null;
  priceBreaks?: PriceBreak[];
  moq?: number;
  currency?: string;
  updatedAt?: string | null;
  virtual?: boolean;
  kind?: BomLineKind;
}

/** Validate a price-break ladder: positive integer quantities, ascending, one currency. */
export function validatePriceBreaks(breaks: readonly PriceBreak[]): string[] {
  const issues: string[] = [];
  let prev = -Infinity;
  const currencies = new Set<string>();
  breaks.forEach((b, i) => {
    if (!Number.isInteger(b.qty) || b.qty <= 0) issues.push(`break[${i}]: qty must be a positive integer`);
    if (b.qty <= prev) issues.push(`break[${i}]: qty ${b.qty} must be greater than previous ${prev}`);
    prev = b.qty;
    if (b.unitPrice !== null && (!Number.isFinite(b.unitPrice) || b.unitPrice < 0)) issues.push(`break[${i}]: unit price must be >= 0 or null`);
    if (b.currency) currencies.add(b.currency.toUpperCase());
  });
  if (currencies.size > 1) issues.push(`mixed currencies in one ladder: ${[...currencies].join(', ')}`);
  return issues;
}

/** Unit price for an order quantity (highest break at or below qty). */
export function selectPriceBreak(breaks: readonly PriceBreak[], qty: number): PriceBreak | null {
  const ordered = breaks.slice().sort((a, b) => a.qty - b.qty);
  let match: PriceBreak | null = null;
  for (const b of ordered) {
    if (b.qty <= qty) match = b;
    else break;
  }
  return match;
}

/** Determine whether a line's price is known, unknown, or stale (never silently $0.00). */
export function priceState(line: PricedLine, nowIso: string = new Date().toISOString()): PriceState {
  const hasPrice = (typeof line.unitPrice === 'number' && Number.isFinite(line.unitPrice)) || (line.priceBreaks ?? []).some((b) => b.unitPrice !== null && Number.isFinite(b.unitPrice));
  if (!hasPrice) return 'unknown';
  if (line.updatedAt) {
    const then = Date.parse(line.updatedAt);
    const now = Date.parse(nowIso);
    if (Number.isFinite(then) && Number.isFinite(now) && now - then > PRICE_STALE_DAYS * 86_400_000) return 'stale';
  }
  return 'known';
}

/** Human-readable unit price with explicit currency; unknown pricing is spelled out. */
export function formatUnitPrice(line: PricedLine, nowIso?: string): string {
  const state = priceState(line, nowIso);
  if (state === 'unknown') return UNKNOWN_PRICE_LABEL;
  const qty = Math.max(1, line.moq ?? 1);
  const fromBreaks = selectPriceBreak(line.priceBreaks ?? [], qty);
  const price = fromBreaks?.unitPrice ?? line.unitPrice ?? null;
  if (price === null) return UNKNOWN_PRICE_LABEL;
  const currency = (fromBreaks?.currency ?? line.currency ?? 'USD').toUpperCase();
  const text = `${currency} ${price.toFixed(price < 0.01 ? 4 : 2)}`;
  return state === 'stale' ? `${text} (stale)` : text;
}

export interface BomLineCost {
  ref: string;
  qty: number;
  orderQty: number;
  unitPrice: number | null;
  currency: string | null;
  state: PriceState;
  extended: number | null;
  purchase: number | null;
  excluded: boolean;
  reason?: string;
}

export interface BomCostRollup {
  lines: BomLineCost[];
  totalsByCurrency: Record<string, number>;
  unknownLines: string[];
  staleLines: string[];
  excludedVirtual: string[];
  /** True when lines in different currencies cannot be summed into one figure. */
  mixedCurrency: boolean;
  warnings: string[];
}

/** Roll up BOM cost using price breaks and MOQ, excluding virtual parts (0847). */
export function rollupBomCost(lines: readonly PricedLine[], nowIso?: string): BomCostRollup {
  const out: BomLineCost[] = [];
  const totalsByCurrency: Record<string, number> = {};
  const unknownLines: string[] = [];
  const staleLines: string[] = [];
  const excludedVirtual: string[] = [];
  const warnings: string[] = [];
  for (const line of lines) {
    if (isVirtualPart(line)) {
      excludedVirtual.push(line.ref);
      out.push({ ref: line.ref, qty: line.qty, orderQty: 0, unitPrice: null, currency: null, state: 'unknown', extended: null, purchase: null, excluded: true, reason: line.kind ?? 'virtual' });
      continue;
    }
    const qty = Math.max(0, Math.floor(line.qty));
    const orderQty = Math.max(qty, Math.max(1, Math.floor(line.moq ?? 1)));
    const state = priceState(line, nowIso);
    if (state === 'unknown') unknownLines.push(line.ref);
    if (state === 'stale') staleLines.push(line.ref);
    const fromBreaks = selectPriceBreak(line.priceBreaks ?? [], orderQty);
    const unitPrice = fromBreaks?.unitPrice ?? (typeof line.unitPrice === 'number' ? line.unitPrice : null);
    const currency = unitPrice === null ? null : (fromBreaks?.currency ?? line.currency ?? 'USD').toUpperCase();
    if (line.priceBreaks?.length) {
      for (const issue of validatePriceBreaks(line.priceBreaks)) warnings.push(`${line.ref}: ${issue}`);
    }
    const extended = unitPrice === null ? null : roundMoney(unitPrice * qty);
    const purchase = unitPrice === null ? null : roundMoney(unitPrice * orderQty);
    if (currency && purchase !== null) totalsByCurrency[currency] = roundMoney((totalsByCurrency[currency] ?? 0) + purchase);
    out.push({ ref: line.ref, qty, orderQty, unitPrice, currency, state, extended, purchase, excluded: false });
  }
  const mixedCurrency = Object.keys(totalsByCurrency).length > 1;
  if (mixedCurrency) warnings.push(`Multiple currencies present (${Object.keys(totalsByCurrency).join(', ')}); totals are not summed across currencies.`);
  return { lines: out, totalsByCurrency, unknownLines, staleLines, excludedVirtual, mixedCurrency, warnings };
}

function roundMoney(v: number): number {
  return Math.round(v * 10000) / 10000;
}

/* ------------------------------------------------------------------ */
/* 0847: virtual / non-physical parts                                  */
/* ------------------------------------------------------------------ */

export type BomLineKind = 'part' | 'testpoint' | 'fiducial' | 'net-tie' | 'mounting-hole' | 'mechanical' | 'virtual';

export const NON_PHYSICAL_KINDS: ReadonlySet<BomLineKind> = new Set<BomLineKind>(['testpoint', 'fiducial', 'net-tie', 'mounting-hole', 'mechanical', 'virtual']);

/** Virtual/non-physical parts are excluded from BOM cost rollups. */
export function isVirtualPart(line: { virtual?: boolean; kind?: BomLineKind; cat?: string }): boolean {
  if (line.virtual) return true;
  if (line.kind && NON_PHYSICAL_KINDS.has(line.kind)) return true;
  return /\b(test\s*point|fiducial|net\s*tie|mounting\s*hole|mechanical|virtual)\b/i.test(line.cat ?? '');
}

/* ------------------------------------------------------------------ */
/* 0828: bulk CSV editing of custom part attributes                     */
/* ------------------------------------------------------------------ */

export type EditablePartField = 'MPN' | 'Cost' | 'Supplier' | 'Stock' | 'Notes';

export const EDITABLE_PART_FIELDS: readonly EditablePartField[] = ['MPN', 'Cost', 'Supplier', 'Stock', 'Notes'];

export interface PartEditRecord {
  slug: string;
  fields: Partial<Record<EditablePartField, string>>;
}

export interface PartEditChange {
  slug: string;
  field: EditablePartField;
  from: string | number | null;
  to: string | number | null;
}

export interface PartEditPreview {
  changes: PartEditChange[];
  errors: string[];
  unchanged: number;
  missing: string[];
}

/**
 * Parse a bulk edit CSV (`Slug,Field,Value`) and preview the changes against the
 * current parts. Nothing is applied until the preview is accepted.
 */
export function parsePartEditCsv(csv: string, currentParts: readonly PartEditRecord[]): PartEditPreview {
  const bySlug = new Map(currentParts.map((p) => [p.slug.toLowerCase(), p]));
  const changes: PartEditChange[] = [];
  const errors: string[] = [];
  const missing: string[] = [];
  let unchanged = 0;
  const rows = parseCsvRows(csv);
  rows.forEach((row, i) => {
    const cells = row.map((c) => c.trim());
    const head = headerKey(row);
    if (i === 0 && head[0] === 'slug') return;
    const [slug, fieldRaw, ...rest] = cells;
    const value = rest.join(',').trim();
    if (!slug) { errors.push(`row ${i + 1}: missing slug`); return; }
    if (!fieldRaw) { errors.push(`row ${i + 1}: missing field`); return; }
    const field = EDITABLE_PART_FIELDS.find((f) => f.toLowerCase() === fieldRaw.toLowerCase());
    if (!field) { errors.push(`row ${i + 1}: unknown field "${fieldRaw}"`); return; }
    const part = bySlug.get(slug.toLowerCase());
    if (!part) { missing.push(slug); errors.push(`row ${i + 1}: unknown part "${slug}"`); return; }
    let normalized: string | number | null = value || null;
    if (field === 'Cost') {
      const n = Number(value);
      if (!value || !Number.isFinite(n) || n < 0) { errors.push(`row ${i + 1}: Cost must be a non-negative number`); return; }
      normalized = Math.round(n * 10000) / 10000;
    } else if (field === 'Stock') {
      if (!value || !Number.isInteger(Number(value)) || Number(value) < 0) { errors.push(`row ${i + 1}: Stock must be a non-negative integer`); return; }
      normalized = Number(value);
    } else if (field === 'MPN' && value.length > 64) {
      errors.push(`row ${i + 1}: MPN exceeds 64 characters`); return;
    }
    const from = part.fields[field] ?? null;
    if (String(from ?? '') === String(normalized ?? '')) { unchanged++; return; }
    changes.push({ slug: part.slug, field, from, to: normalized });
  });
  return { changes, errors, unchanged, missing };
}

/** Apply an accepted edit preview, returning updated copies of the touched parts. */
export function applyPartEdits(parts: readonly PartEditRecord[], preview: PartEditPreview): PartEditRecord[] {
  const next = parts.map((p) => ({ slug: p.slug, fields: { ...p.fields } }));
  const bySlug = new Map(next.map((p) => [p.slug, p]));
  for (const change of preview.changes) {
    const part = bySlug.get(change.slug);
    if (!part) continue;
    if (change.to === null) delete part.fields[change.field];
    else part.fields[change.field] = String(change.to);
  }
  return next;
}
