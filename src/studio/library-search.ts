/* Part-number normalization, parametric catalog filtering, a lazy catalog index and
 * immediate-refresh change feed (hardening domain 17: 0817 / 0819 / 0827 / 0839 / 0845). */

export interface SearchablePart {
  slug: string;
  name: string;
  cat?: string;
  aliases?: string[];
  specs?: Array<[string, string]>;
  params?: Record<string, unknown>;
  lifecycle?: string;
  [key: string]: unknown;
}

/* ------------------------------------------------------------------ */
/* 0819: part-number & alias normalization                             */
/* ------------------------------------------------------------------ */

function normalizePrefix(p: string): string {
  if (p === 'M') return 'meg';
  const lower = p.toLowerCase().replace(/[µμ]/g, 'u');
  return lower === 'r' ? '' : lower;
}

const MAX_PARSER_INPUT = 256;

/** Canonicalize an SI-style token (`10K`, `4K7`, `0R1`, `100nF`) without changing its magnitude. */
function normalizeSiValue(raw: string): string | null {
  const compact = raw.trim().replace(/\s+/g, '').replace(',', '.');
  // 4K7 / 0R1 / 2M2 shorthand: the prefix sits where the decimal separator belongs.
  // Restricted to resistor-style prefixes so diode part numbers like 1N4148 stay intact.
  const shorthand = /^(\d+)([kKmMrR])(\d+)$/.exec(compact);
  if (shorthand) {
    const whole = shorthand[1];
    const prefixChar = shorthand[2];
    const frac = shorthand[3];
    if (whole !== undefined && prefixChar !== undefined && frac !== undefined) {
      return `${trimNum(Number(`${whole}.${frac}`))}${normalizePrefix(prefixChar)}`;
    }
  }
  const m = /^(-?\d+(?:\.\d+)?)([kKmMrRnNpPuUµμ]?)([a-zA-ZµμΩΩ]*)$/.exec(compact);
  if (!m) return null;
  const prefix = m[2] ? normalizePrefix(m[2]) : '';
  const suffix = (m[3] ?? '').toLowerCase().replace(/[ωΩ]/g, 'ω');
  if (!prefix && !suffix) return null;
  return `${trimNum(Number(m[1]))}${prefix}${suffix}`;
}

function trimNum(v: number): string {
  return String(Math.round(v * 1e6) / 1e6);
}

/**
 * Canonical part-number / value form for search and dedupe:
 * `10K` → `10k`, `4K7` → `4.7k`, `GRM188…` → uppercase alphanumeric.
 */
export function normalizePartNumber(raw: string): string {
  const s = String(raw ?? '').trim();
  if (!s) return '';
  const si = s.length <= MAX_PARSER_INPUT ? normalizeSiValue(s) : null;
  if (si) return si;
  return s.replace(/\s+/g, '').toUpperCase();
}

export interface AliasIndex {
  /** normalized alias → sorted unique slugs */
  byAlias: Map<string, string[]>;
  /** normalized part number → sorted unique slugs (slug itself included) */
  byPartNumber: Map<string, string[]>;
  duplicateAliases: Array<{ alias: string; slugs: string[] }>;
}

function pushIndex(map: Map<string, string[]>, key: string, slug: string): void {
  if (!key) return;
  const cur = map.get(key);
  if (!cur) map.set(key, [slug]);
  else if (!cur.includes(slug)) cur.push(slug);
}

/** Build a deduplicated alias index; conflicting aliases are reported, not silently dropped. */
export function buildAliasIndex(parts: readonly SearchablePart[]): AliasIndex {
  const byAlias = new Map<string, string[]>();
  const byPartNumber = new Map<string, string[]>();
  for (const part of parts) {
    pushIndex(byAlias, normalizePartNumber(part.slug), part.slug);
    pushIndex(byPartNumber, normalizePartNumber(part.slug), part.slug);
    pushIndex(byPartNumber, normalizePartNumber(part.name), part.slug);
    for (const alias of part.aliases ?? []) pushIndex(byAlias, normalizePartNumber(alias), part.slug);
  }
  const duplicateAliases: Array<{ alias: string; slugs: string[] }> = [];
  for (const [alias, slugs] of byAlias) if (slugs.length > 1) duplicateAliases.push({ alias, slugs: slugs.slice().sort() });
  duplicateAliases.sort((a, b) => a.alias.localeCompare(b.alias));
  for (const list of byAlias.values()) list.sort();
  for (const list of byPartNumber.values()) list.sort();
  return { byAlias, byPartNumber, duplicateAliases };
}

/** Resolve an alias/MPN to every matching slug (empty when unknown). */
export function resolvePartAlias(index: AliasIndex, query: string): string[] {
  const key = normalizePartNumber(query);
  return index.byAlias.get(key) ?? index.byPartNumber.get(key) ?? [];
}

/* ------------------------------------------------------------------ */
/* 0817: parametric search filters                                    */
/* ------------------------------------------------------------------ */

export type MountingType = 'SMD' | 'THT' | 'mixed';

export interface ParametricFilters {
  category?: string;
  /** Package names, case-insensitive exact match (e.g. `0805 SMD`, `DIP-8`). */
  package?: string[];
  minVoltageV?: number;
  maxVoltageV?: number;
  tolerancePct?: number;
  dielectric?: string[];
  minTempC?: number;
  maxTempC?: number;
  mounting?: MountingType;
  rohs?: boolean;
  lifecycle?: string[];
}

/** Parse a voltage-like string (`100V`, `6.3 V`, `3V3`) into volts. */
export function parseVoltageV(text: unknown): number | null {
  if (typeof text === 'number' && Number.isFinite(text)) return text;
  const s = String(text ?? '');
  if (s.length > MAX_PARSER_INPUT) return null;
  const m = /(-?\d+(?:\.\d+)?)\s*([kKmM]?)\s*V\b/.exec(s);
  if (m) {
    const prefix = (m[2] ?? '').toLowerCase();
    const mult = prefix === 'k' ? 1e3 : prefix === 'm' ? 1e-3 : 1;
    return Number(m[1]) * mult;
  }
  const v3 = /\b(\d)V(\d)\b/.exec(s);
  if (v3) return Number(`${v3[1]}.${v3[2]}`);
  return null;
}

/** Parse a temperature range (`-40…85 °C`, `-40 to 85 C`, `85°C`) into [min, max]. */
export function parseTempRangeC(text: unknown): [number, number] | null {
  const s = String(text ?? '').trim();
  if (!s) return null;
  if (s.length > MAX_PARSER_INPUT) return null;
  if (/^-?\d+(?:\.\d+)?$/.test(s)) {
    const v = Number(s);
    if (!Number.isFinite(v)) return null;
    return [v, v];
  }
  const range = /^(-?\d+(?:\.\d+)?)\s*(?:…|\.\.|to|~|–|—)\s*(-?\d+(?:\.\d+)?)\s*(?:°\s*C|C)?$/i.exec(s);
  if (range) {
    const a = Number(range[1]);
    const b = Number(range[2]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return [Math.min(a, b), Math.max(a, b)];
  }
  const nums = [...s.matchAll(/(-?\d+(?:\.\d+)?)\s*(?:°\s*C|C\b)/g)].map((m) => Number(m[1])).filter((n) => Number.isFinite(n));
  const first = nums[0];
  const second = nums[1];
  if (first !== undefined && second !== undefined) return [Math.min(first, second), Math.max(first, second)];
  if (first !== undefined) return [first, first];
  return null;
}

function specValue(part: SearchablePart, labelRe: RegExp): string | null {
  for (const row of part.specs ?? []) {
    if (Array.isArray(row) && labelRe.test(String(row[0]))) return String(row[1]);
  }
  return null;
}

/** Derive the filterable attributes of one part. */
export function derivePartAttributes(part: SearchablePart): {
  package: string | null;
  voltageV: number | null;
  tolerancePct: number | null;
  dielectric: string | null;
  tempRangeC: [number, number] | null;
  mounting: MountingType | null;
  rohs: boolean | null;
} {
  const params = part.params ?? {};
  const pkg = typeof params.pkg === 'string' ? params.pkg : specValue(part, /^(package|footprint|case)$/i);
  const voltageV = parseVoltageV(params.wv) ?? parseVoltageV(params.vMax) ?? parseVoltageV(params.voltage) ?? parseVoltageV(specValue(part, /(voltage|rating)/i));
  const tolRaw = params.tolPct ?? specValue(part, /tolerance/i);
  const tolMatch = /(-?\d+(?:\.\d+)?)/.exec(String(tolRaw ?? ''));
  const tolerancePct = tolMatch ? Number(tolMatch[1]) : null;
  const dielectric = typeof params.dielectric === 'string' ? params.dielectric : specValue(part, /dielectric/i);
  const tempRangeC = parseTempRangeC(params.tempC) ?? parseTempRangeC(specValue(part, /temperature|temp range|operating temp/i));
  let mounting: MountingType | null = null;
  if (pkg) {
    if (/SMD|SMT|SOIC|TSSOP|QFN|QFP|BGA|0402|0603|0805|1206|1210/i.test(pkg)) mounting = 'SMD';
    else if (/DIP|THT|PTH|radial|axial|through/i.test(pkg)) mounting = 'THT';
  }
  const rohs = params.rohs === true || /\bRoHS\b/i.test(String(params.rohs ?? '')) || /RoHS.{0,12}(compliant|yes)/i.test(specValue(part, /RoHS/i) ?? '')
    ? true
    : params.rohs === false || /non-rohs|not rohs/i.test(String(params.rohs ?? '')) ? false : null;
  return { package: pkg, voltageV, tolerancePct, dielectric, tempRangeC, mounting, rohs };
}

/** True when a part satisfies every supplied parametric filter. */
export function matchesParametricFilters(part: SearchablePart, filters: ParametricFilters): boolean {
  const a = derivePartAttributes(part);
  if (filters.category && (part.cat ?? '').toLowerCase() !== filters.category.toLowerCase()) return false;
  if (filters.package?.length) {
    const pkg = a.package;
    if (!pkg || !filters.package.some((p) => p.toLowerCase() === pkg.toLowerCase())) return false;
  }
  if (filters.minVoltageV !== undefined || filters.maxVoltageV !== undefined) {
    if (a.voltageV === null) return false;
    if (filters.minVoltageV !== undefined && a.voltageV < filters.minVoltageV) return false;
    if (filters.maxVoltageV !== undefined && a.voltageV > filters.maxVoltageV) return false;
  }
  if (filters.tolerancePct !== undefined) {
    if (a.tolerancePct === null || a.tolerancePct > filters.tolerancePct) return false;
  }
  if (filters.dielectric?.length) {
    const dielectric = a.dielectric;
    if (!dielectric || !filters.dielectric.some((d) => d.toLowerCase() === dielectric.toLowerCase())) return false;
  }
  if (filters.minTempC !== undefined || filters.maxTempC !== undefined) {
    if (a.tempRangeC === null) return false;
    if (filters.minTempC !== undefined && a.tempRangeC[0] > filters.minTempC) return false;
    if (filters.maxTempC !== undefined && a.tempRangeC[1] < filters.maxTempC) return false;
  }
  if (filters.mounting && a.mounting !== filters.mounting) return false;
  if (filters.rohs !== undefined && a.rohs !== filters.rohs) return false;
  if (filters.lifecycle?.length && !filters.lifecycle.includes(part.lifecycle ?? 'Custom')) return false;
  return true;
}

/** Filter a catalog by name/slug/alias text plus parametric attributes. */
export function searchCatalog<T extends SearchablePart>(
  parts: readonly T[],
  query = '',
  filters: ParametricFilters = {}
): T[] {
  const q = normalizePartNumber(query);
  const words = String(query ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  return parts.filter((part) => {
    if (!matchesParametricFilters(part, filters)) return false;
    if (!words.length) return true;
    const hay = `${part.slug} ${part.name} ${(part.aliases ?? []).join(' ')}`.toLowerCase();
    const normalizedHay = normalizePartNumber(`${part.slug} ${(part.aliases ?? []).join(' ')}`);
    return words.every((w) => hay.includes(w)) || (q.length > 0 && normalizedHay.includes(q));
  });
}

/* ------------------------------------------------------------------ */
/* 0827: deprecated-part placement warning                            */
/* ------------------------------------------------------------------ */

/** Warning text shown before placing a deprecated part, or null for active parts. */
export function placementWarning(part: { slug: string; lifecycle?: string }): string | null {
  switch (part.lifecycle) {
    case 'Obsolete': return `${part.slug} is Obsolete: do not use in new designs.`;
    case 'EOL': return `${part.slug} is End-of-Life: stock is finite, plan a replacement.`;
    case 'NRND': return `${part.slug} is NRND (not recommended for new designs).`;
    default: return null;
  }
}

/* ------------------------------------------------------------------ */
/* 0839: immediate search refresh after library mutations             */
/* ------------------------------------------------------------------ */

export type LibraryMutation = 'create' | 'rename' | 'edit' | 'import' | 'remove';

/** Observable part index: every mutation bumps the revision and invalidates caches synchronously. */
export class LibraryChangeFeed<T extends SearchablePart> {
  private items: T[];
  private listeners = new Set<(revision: number, mutation: LibraryMutation) => void>();
  private _revision = 0;
  private aliasIndexCache: AliasIndex | null = null;

  constructor(items: readonly T[] = []) {
    this.items = items.slice();
  }

  get revision(): number { return this._revision; }
  list(): T[] { return this.items.slice(); }

  subscribe(listener: (revision: number, mutation: LibraryMutation) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private commit(mutation: LibraryMutation): void {
    this._revision++;
    this.aliasIndexCache = null;
    for (const listener of this.listeners) listener(this._revision, mutation);
  }

  upsert(part: T): void {
    const i = this.items.findIndex((p) => p.slug === part.slug);
    if (i >= 0) this.items[i] = part;
    else this.items.push(part);
    this.commit(i >= 0 ? 'edit' : 'create');
  }

  rename(oldSlug: string, newSlug: string, newName?: string): boolean {
    const part = this.items.find((p) => p.slug === oldSlug);
    if (!part) return false;
    part.slug = newSlug;
    if (newName) part.name = newName;
    part.aliases = Array.from(new Set([...(part.aliases ?? []), oldSlug]));
    this.commit('rename');
    return true;
  }

  importMany(parts: readonly T[]): number {
    let added = 0;
    for (const part of parts) {
      if (!this.items.some((p) => p.slug === part.slug)) { this.items.push(part); added++; }
    }
    if (added) this.commit('import');
    return added;
  }

  remove(slug: string): boolean {
    const i = this.items.findIndex((p) => p.slug === slug);
    if (i < 0) return false;
    this.items.splice(i, 1);
    this.commit('remove');
    return true;
  }

  aliasIndex(): AliasIndex {
    return (this.aliasIndexCache ??= buildAliasIndex(this.items));
  }

  search(query = '', filters: ParametricFilters = {}): T[] {
    return searchCatalog(this.items, query, filters);
  }
}

/* ------------------------------------------------------------------ */
/* 0845: lazy catalog index                                           */
/* ------------------------------------------------------------------ */

export interface LazyIndexStats {
  entries: number;
  built: boolean;
  /** Number of times the heavyweight index was (re)built. */
  builds: number;
  /** Rough retained size of the index maps in bytes. */
  estimatedBytes: number;
}

/**
 * Index a huge vendor catalog on first use instead of at startup.
 * Construction is O(1); the alias/slug maps are built only when a query needs them.
 */
export class LazyCatalogIndex<T extends SearchablePart> {
  private readonly items: readonly T[];
  private slugMap: Map<string, T> | null = null;
  private aliasIndex: AliasIndex | null = null;
  private builds = 0;

  constructor(items: readonly T[]) {
    this.items = items;
  }

  get size(): number { return this.items.length; }
  get built(): boolean { return this.slugMap !== null; }

  /** Build (once) and return the slug map. */
  ensureBuilt(): void {
    if (this.slugMap) return;
    const slugMap = new Map<string, T>();
    for (const item of this.items) slugMap.set(item.slug, item);
    this.slugMap = slugMap;
    this.aliasIndex = buildAliasIndex(this.items);
    this.builds++;
  }

  get(slug: string): T | null {
    this.ensureBuilt();
    return this.slugMap?.get(slug) ?? null;
  }

  resolve(query: string): T[] {
    this.ensureBuilt();
    const aliasIndex = this.aliasIndex;
    if (!aliasIndex) return [];
    return resolvePartAlias(aliasIndex, query).map((slug) => this.slugMap?.get(slug)).filter((p): p is T => Boolean(p));
  }

  search(query = '', filters: ParametricFilters = {}): T[] {
    this.ensureBuilt();
    return searchCatalog(this.items, query, filters);
  }

  invalidate(): void {
    this.slugMap = null;
    this.aliasIndex = null;
  }

  stats(): LazyIndexStats {
    const entries = this.items.length;
    // Map overhead ≈ 48 B/slot + strings already owned by the catalog.
    const estimatedBytes = this.slugMap ? entries * 48 + (this.aliasIndex ? this.aliasIndex.byAlias.size * 72 : 0) : 0;
    return { entries, built: this.built, builds: this.builds, estimatedBytes };
  }
}
