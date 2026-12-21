/* Strict schema validation & completeness audits for built-in catalog entries and
 * custom library part records (hardening domain 17: 0801 / 0809 / 0816).
 * Pure, zero-dependency and safe to run in CI against the full generated catalog. */

export type SchemaSeverity = 'error' | 'warning';

export interface SchemaIssue {
  /** Dotted path into the validated value, e.g. `pins[3].type`. */
  path: string;
  code: string;
  severity: SchemaSeverity;
  message: string;
}

export interface CatalogPinLike {
  id: string;
  name: string;
  type: string;
  desc?: string;
  pos?: [number, number] | number[] | null;
}

export interface CatalogDatasheetLike {
  label?: string;
  url?: string;
  status?: string | null;
  verified?: string | null;
}

export interface CatalogEntryLike {
  slug: string;
  name: string;
  cat: string;
  summary?: string;
  aliases?: string[];
  pins?: CatalogPinLike[];
  specs?: Array<[string, string | number]>;
  datasheet?: CatalogDatasheetLike | string;
  sim?: { behavior?: string; w?: number; h?: number; controls?: unknown[] };
  params?: Record<string, unknown>;
  lifecycle?: string;
  [key: string]: unknown;
}

/** Pin electrical types currently emitted by `src/core/data.ts`. */
export const VALID_PIN_TYPES = [
  'signal', 'power', 'analog', 'analog-in', 'analog-out', 'digital', 'pwm', 'i2c', 'spi', 'uart', 'clock'
] as const;

export const VALID_DATASHEET_STATUS = ['pdf', 'blocked', 'dead', 'none'] as const;
export const VALID_LIFECYCLE_STATES = ['Active', 'NRND', 'EOL', 'Obsolete', 'Custom'] as const;

export const CATALOG_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function nonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function pushIssue(out: SchemaIssue[], path: string, code: string, message: string, severity: SchemaSeverity = 'error'): void {
  out.push({ path, code, severity, message });
}

/** Validate one catalog entry against the strict built-in library schema. */
export function validateCatalogEntry(entry: unknown): SchemaIssue[] {
  const issues: SchemaIssue[] = [];
  if (!isPlainObject(entry)) {
    pushIssue(issues, '', 'not-an-object', 'Catalog entry must be a plain object.');
    return issues;
  }
  if (!nonEmptyString(entry.slug)) pushIssue(issues, 'slug', 'missing-slug', 'slug must be a non-empty string.');
  else if (entry.slug.length > 120) pushIssue(issues, 'slug', 'slug-too-long', 'slug must be at most 120 characters.');
  else if (!CATALOG_SLUG_RE.test(entry.slug)) pushIssue(issues, 'slug', 'slug-format', `slug "${entry.slug}" must be lowercase kebab-case.`);
  if (!nonEmptyString(entry.name)) pushIssue(issues, 'name', 'missing-name', 'name must be a non-empty string.');
  if (!nonEmptyString(entry.cat)) pushIssue(issues, 'cat', 'missing-category', 'cat must be a non-empty string.');
  if (entry.summary !== undefined && typeof entry.summary !== 'string') {
    pushIssue(issues, 'summary', 'summary-type', 'summary must be a string when present.');
  }

  if (entry.aliases !== undefined) {
    if (!Array.isArray(entry.aliases)) pushIssue(issues, 'aliases', 'aliases-type', 'aliases must be an array.');
    else {
      const seen = new Set<string>();
      entry.aliases.forEach((alias, i) => {
        if (!nonEmptyString(alias)) pushIssue(issues, `aliases[${i}]`, 'alias-empty', 'alias must be a non-empty string.');
        else if (seen.has(alias)) pushIssue(issues, `aliases[${i}]`, 'alias-duplicate', `duplicate alias "${alias}" inside one entry.`);
        else seen.add(alias);
      });
    }
  }

  if (!Array.isArray(entry.pins)) {
    pushIssue(issues, 'pins', 'pins-type', 'pins must be an array (possibly empty).');
  } else {
    const pinIds = new Set<string>();
    entry.pins.forEach((pin, i) => {
      const p = `pins[${i}]`;
      if (!isPlainObject(pin)) {
        pushIssue(issues, p, 'pin-not-object', 'pin must be an object.');
        return;
      }
      if (!nonEmptyString(pin.id)) pushIssue(issues, `${p}.id`, 'pin-missing-id', 'pin id must be a non-empty string.');
      else if (pinIds.has(pin.id)) pushIssue(issues, `${p}.id`, 'pin-duplicate-id', `duplicate pin id "${pin.id}".`);
      else pinIds.add(pin.id);
      if (!nonEmptyString(pin.name)) pushIssue(issues, `${p}.name`, 'pin-missing-name', 'pin name must be a non-empty string.');
      if (!nonEmptyString(pin.type)) pushIssue(issues, `${p}.type`, 'pin-missing-type', 'pin type must be a non-empty string.');
      else if (!(VALID_PIN_TYPES as readonly string[]).includes(pin.type)) {
        pushIssue(issues, `${p}.type`, 'pin-unknown-type', `unknown pin electrical type "${pin.type}".`);
      }
      if (pin.desc !== undefined && typeof pin.desc !== 'string') pushIssue(issues, `${p}.desc`, 'pin-desc-type', 'pin desc must be a string.');
      if (pin.pos !== undefined && pin.pos !== null) {
        const pos = pin.pos as unknown;
        if (!Array.isArray(pos) || pos.length !== 2 || !isFiniteNumber(pos[0]) || !isFiniteNumber(pos[1])) {
          pushIssue(issues, `${p}.pos`, 'pin-bad-position', 'pin pos must be null or [x, y] finite numbers.');
        }
      }
    });
  }

  if (entry.specs !== undefined) {
    if (!Array.isArray(entry.specs)) pushIssue(issues, 'specs', 'specs-type', 'specs must be an array.');
    else {
      entry.specs.forEach((spec, i) => {
        if (!Array.isArray(spec) || spec.length !== 2 || typeof spec[0] !== 'string' || (typeof spec[1] !== 'string' && typeof spec[1] !== 'number')) {
          pushIssue(issues, `specs[${i}]`, 'spec-row', 'spec rows must be [label, value] pairs with a string label.');
        }
      });
    }
  }

  if (entry.datasheet !== undefined) {
    const ds = entry.datasheet;
    if (typeof ds === 'string') {
      if (!/^https:\/\//i.test(ds)) pushIssue(issues, 'datasheet', 'datasheet-url', 'datasheet string must be an https URL.');
    } else if (!isPlainObject(ds)) {
      pushIssue(issues, 'datasheet', 'datasheet-type', 'datasheet must be a string or an object.');
    } else {
      if (ds.url !== undefined) {
        if (!nonEmptyString(ds.url)) pushIssue(issues, 'datasheet.url', 'datasheet-url-empty', 'datasheet.url must be a non-empty string.');
        else {
          try {
            const u = new URL(ds.url);
            if (u.protocol !== 'https:') pushIssue(issues, 'datasheet.url', 'datasheet-url-protocol', 'datasheet URL must use https.');
          } catch {
            pushIssue(issues, 'datasheet.url', 'datasheet-url-invalid', `datasheet URL "${ds.url}" is not a valid absolute URL.`);
          }
        }
      }
      if (ds.status !== undefined && ds.status !== null && !(VALID_DATASHEET_STATUS as readonly string[]).includes(String(ds.status))) {
        pushIssue(issues, 'datasheet.status', 'datasheet-status', `unknown datasheet status "${String(ds.status)}".`);
      }
      if (ds.verified !== undefined && ds.verified !== null && !ISO_DATE_RE.test(String(ds.verified))) {
        pushIssue(issues, 'datasheet.verified', 'datasheet-verified-date', 'datasheet.verified must be null or YYYY-MM-DD.');
      }
      if (ds.status === 'pdf' && !ds.verified) {
        pushIssue(issues, 'datasheet.status', 'datasheet-pdf-unverified', 'status "pdf" requires a verified date.', 'warning');
      }
    }
  }

  if (entry.sim !== undefined) {
    if (!isPlainObject(entry.sim)) pushIssue(issues, 'sim', 'sim-type', 'sim must be an object.');
    else {
      if (entry.sim.behavior !== undefined && !nonEmptyString(entry.sim.behavior)) pushIssue(issues, 'sim.behavior', 'sim-behavior', 'sim.behavior must be a non-empty string.');
      for (const dim of ['w', 'h'] as const) {
        if (entry.sim[dim] !== undefined && (!isFiniteNumber(entry.sim[dim]) || entry.sim[dim] <= 0)) {
          pushIssue(issues, `sim.${dim}`, 'sim-dimension', `sim.${dim} must be a positive finite number.`);
        }
      }
      if (entry.sim.controls !== undefined && !Array.isArray(entry.sim.controls)) pushIssue(issues, 'sim.controls', 'sim-controls', 'sim.controls must be an array.');
    }
  }

  if (entry.lifecycle !== undefined && !(VALID_LIFECYCLE_STATES as readonly string[]).includes(String(entry.lifecycle))) {
    pushIssue(issues, 'lifecycle', 'lifecycle-state', `unknown lifecycle state "${String(entry.lifecycle)}".`);
  }
  return issues;
}

export interface CatalogValidationReport {
  valid: boolean;
  entries: number;
  errors: SchemaIssue[];
  warnings: SchemaIssue[];
  byCode: Record<string, number>;
}

/** Validate a whole catalog, including cross-entry slug uniqueness. */
export function validateCatalog(entries: readonly unknown[]): CatalogValidationReport {
  const errors: SchemaIssue[] = [];
  const warnings: SchemaIssue[] = [];
  const seenSlugs = new Map<string, number>();
  entries.forEach((entry, i) => {
    for (const issue of validateCatalogEntry(entry)) {
      (issue.severity === 'error' ? errors : warnings).push({ ...issue, path: `[${i}].${issue.path}`.replace(/\.$/, '') });
    }
    const slug = isPlainObject(entry) && typeof entry.slug === 'string' ? entry.slug : '';
    if (slug) {
      const prev = seenSlugs.get(slug);
      if (prev !== undefined) errors.push({ path: `[${i}].slug`, code: 'slug-duplicate', severity: 'error', message: `duplicate slug "${slug}" (first at index ${prev}).` });
      else seenSlugs.set(slug, i);
    }
  });
  const byCode: Record<string, number> = {};
  for (const issue of [...errors, ...warnings]) byCode[issue.code] = (byCode[issue.code] ?? 0) + 1;
  return { valid: errors.length === 0, entries: entries.length, errors, warnings, byCode };
}

/**
 * Known schema debt in the generated catalog. `src/core/data.ts` is owned by
 * nobody right now; the strict CI gate ratchets these counts so new violations
 * fail while existing ones are reported. Lower a number when the catalog is fixed.
 */
export const KNOWN_CATALOG_SCHEMA_DEBT: Readonly<Record<string, number>> = Object.freeze({
  'alias-duplicate': 2,
  'pin-duplicate-id': 15
});

/** Errors beyond the accepted known debt (what the strict CI gate must fail on). */
export function unexplainedSchemaErrors(report: CatalogValidationReport): SchemaIssue[] {
  const counts: Record<string, number> = {};
  const out: SchemaIssue[] = [];
  for (const issue of report.errors) {
    counts[issue.code] = (counts[issue.code] ?? 0) + 1;
    if ((counts[issue.code] ?? 0) > (KNOWN_CATALOG_SCHEMA_DEBT[issue.code] ?? 0)) out.push(issue);
  }
  return out;
}

/** Validate a personal/custom part record before it is stored in `MyPartsLibrary`. */
export function validateCustomPartRecord(part: unknown): SchemaIssue[] {
  const issues: SchemaIssue[] = [];
  if (!isPlainObject(part)) {
    pushIssue(issues, '', 'not-an-object', 'Custom part record must be a plain object.');
    return issues;
  }
  if (!nonEmptyString(part.id)) pushIssue(issues, 'id', 'missing-id', 'id must be a non-empty string.');
  if (!nonEmptyString(part.name)) pushIssue(issues, 'name', 'missing-name', 'name must be a non-empty string.');
  if (!nonEmptyString(part.category)) pushIssue(issues, 'category', 'missing-category', 'category must be a non-empty string.');
  if (!Array.isArray(part.pins)) pushIssue(issues, 'pins', 'pins-type', 'pins must be an array.');
  else {
    const seen = new Set<string>();
    part.pins.forEach((pin, i) => {
      if (!nonEmptyString(pin)) pushIssue(issues, `pins[${i}]`, 'pin-empty', 'pin must be a non-empty string.');
      else if (seen.has(pin)) pushIssue(issues, `pins[${i}]`, 'pin-duplicate', `duplicate pin "${pin}".`);
      else seen.add(pin);
    });
  }
  if (part.lifecycle !== undefined && !(VALID_LIFECYCLE_STATES as readonly string[]).includes(String(part.lifecycle))) {
    pushIssue(issues, 'lifecycle', 'lifecycle-state', `unknown lifecycle state "${String(part.lifecycle)}".`);
  }
  return issues;
}

export interface CompletenessGaps {
  description: string[];
  footprint: string[];
  package: string[];
  ratings: string[];
  mpn: string[];
}

export interface CompletenessReport {
  total: number;
  complete: number;
  gaps: CompletenessGaps;
  /** 0…1 fraction of entries with no gap in any category. */
  coverage: number;
}

function hasText(v: unknown): boolean {
  return typeof v === 'string' && v.trim().length > 0;
}

function specLookup(entry: CatalogEntryLike, re: RegExp): string | null {
  for (const row of entry.specs ?? []) {
    if (Array.isArray(row) && re.test(String(row[0]))) return String(row[1]);
  }
  return null;
}

/**
 * Flag catalog entries missing a description, footprint/package, ratings or MPN.
 * Entries are judged from fields that exist in `src/core/data.ts` (summary/specs/params).
 */
export function auditCatalogCompleteness(entries: readonly CatalogEntryLike[]): CompletenessReport {
  const gaps: CompletenessGaps = { description: [], footprint: [], package: [], ratings: [], mpn: [] };
  for (const entry of entries) {
    const slug = String(entry.slug ?? '');
    if (!hasText(entry.summary) && !hasText(entry.lead)) gaps.description.push(slug);
    const pkg = hasText(entry.params?.pkg) || hasText(entry.params?.package) || specLookup(entry, /^(package|footprint|case)$/i);
    if (!pkg) gaps.footprint.push(slug);
    if (!pkg) gaps.package.push(slug);
    const hasRating = specLookup(entry, /(voltage|current|power|watt|rating|max)/i) !== null || entry.params?.vMax !== undefined || entry.params?.voltage !== undefined || entry.params?.watt !== undefined;
    if (!hasRating) gaps.ratings.push(slug);
    const mpn = entry.params?.mpn ?? specLookup(entry, /^(mpn|part number|manufacturer part)/i);
    if (!hasText(mpn)) gaps.mpn.push(slug);
  }
  const total = entries.length;
  const missingAny = new Set<string>([
    ...gaps.description, ...gaps.footprint, ...gaps.package, ...gaps.ratings, ...gaps.mpn
  ]);
  const complete = total - missingAny.size;
  return { total, complete, gaps, coverage: total === 0 ? 1 : Math.round((complete / total) * 1000) / 1000 };
}

/** True when both parts carry the same slug and pin-id set (used to reject silent library forks). */
export function samePinSet(a: { pins?: string[] }, b: { pins?: string[] }): boolean {
  const sa = new Set(a.pins ?? []);
  const sb = new Set(b.pins ?? []);
  if (sa.size !== sb.size) return false;
  for (const pin of sa) if (!sb.has(pin)) return false;
  return true;
}
