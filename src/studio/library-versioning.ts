/* Independent asset versioning, embedded library snapshots, sync/diff and
 * deprecation aliases for the part library (hardening domain 17: 0810 / 0811 / 0812 / 0849). */

/* ------------------------------------------------------------------ */
/* 0810: independent symbol / footprint / 3D model versions            */
/* ------------------------------------------------------------------ */

export interface AssetVersion {
  version: string;
  updatedAt?: string;
  /** Content hash or vendor revision identifier. */
  hash?: string;
}

export interface PartVersionSet {
  slug: string;
  symbol: AssetVersion;
  footprint: AssetVersion;
  model3d?: AssetVersion;
}

export type VersionedAsset = 'symbol' | 'footprint' | 'model3d';

/** Parse `1.2.3` (optional leading `v`) into comparable numbers. */
export function parseVersion(version: string): [number, number, number] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/.exec(String(version).trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** Semver-ish comparison: negative when a < b, 0 when equal, positive when a > b. */
export function compareVersions(a: string, b: string): number {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return String(a).localeCompare(String(b));
  for (let i = 0; i < 3; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va !== vb) return va - vb;
  }
  return 0;
}

/** Bump one asset's version without touching the sibling assets (immutable copy). */
export function bumpAssetVersion(set: PartVersionSet, asset: VersionedAsset, next: AssetVersion): PartVersionSet {
  const copy: PartVersionSet = {
    slug: set.slug,
    symbol: { ...set.symbol },
    footprint: { ...set.footprint },
    ...(set.model3d ? { model3d: { ...set.model3d } } : {})
  };
  if (asset === 'model3d') copy.model3d = { ...next };
  else copy[asset] = { ...next };
  return copy;
}

/** Which assets changed between two version sets (independent per asset). */
export function changedAssets(before: PartVersionSet, after: PartVersionSet): VersionedAsset[] {
  const changed: VersionedAsset[] = [];
  if (compareVersions(before.symbol.version, after.symbol.version) !== 0) changed.push('symbol');
  if (compareVersions(before.footprint.version, after.footprint.version) !== 0) changed.push('footprint');
  if (before.model3d || after.model3d) {
    if (!before.model3d || !after.model3d || compareVersions(before.model3d.version, after.model3d.version) !== 0) changed.push('model3d');
  }
  return changed;
}

/* ------------------------------------------------------------------ */
/* 0811: embedded library snapshots inside project files               */
/* ------------------------------------------------------------------ */

export interface LibraryPartSnapshot {
  slug: string;
  name: string;
  mpn?: string;
  lifecycle?: string;
  symbol: AssetVersion & { data?: unknown };
  footprint: AssetVersion & { data?: unknown };
  model3d?: AssetVersion & { data?: unknown };
  metadata?: Record<string, string | number | boolean>;
}

export interface EmbeddedLibrarySnapshot {
  format: 'schemarick-lib-snapshot';
  formatVersion: 1;
  projectId: string;
  createdAt: string;
  parts: LibraryPartSnapshot[];
}

export interface ProjectLibrary {
  get(slug: string): LibraryPartSnapshot | null;
  list(): LibraryPartSnapshot[];
}

/** Snapshot exactly the parts a project uses so it stays reproducible years later. */
export function snapshotLibraryParts(
  projectId: string,
  usedSlugs: readonly string[],
  library: ProjectLibrary,
  createdAt: string = new Date().toISOString()
): EmbeddedLibrarySnapshot {
  const parts: LibraryPartSnapshot[] = [];
  for (const slug of [...new Set(usedSlugs)].sort()) {
    const part = library.get(slug);
    if (part) parts.push(JSON.parse(JSON.stringify(part)) as LibraryPartSnapshot);
  }
  return { format: 'schemarick-lib-snapshot', formatVersion: 1, projectId, createdAt, parts };
}

/** Validate and read a snapshot from a project file. */
export function readEmbeddedSnapshot(raw: unknown): EmbeddedLibrarySnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<EmbeddedLibrarySnapshot>;
  if (obj.format !== 'schemarick-lib-snapshot' || obj.formatVersion !== 1 || !Array.isArray(obj.parts)) return null;
  return {
    format: 'schemarick-lib-snapshot',
    formatVersion: 1,
    projectId: String(obj.projectId ?? ''),
    createdAt: String(obj.createdAt ?? ''),
    parts: obj.parts.filter((p): p is LibraryPartSnapshot => Boolean(p && typeof p.slug === 'string'))
  };
}

/* ------------------------------------------------------------------ */
/* 0812: library sync / diff                                          */
/* ------------------------------------------------------------------ */

export interface PartDiff {
  slug: string;
  status: 'unchanged' | 'newer-in-library' | 'newer-in-project' | 'diverged' | 'missing-in-library' | 'not-embedded';
  changed: VersionedAsset[];
  symbol: { embedded: string | null; library: string | null };
  footprint: { embedded: string | null; library: string | null };
  model3d: { embedded: string | null; library: string | null };
}

export interface LibrarySyncDiff {
  parts: PartDiff[];
  newerInLibrary: string[];
  diverged: string[];
  missingInLibrary: string[];
  unchanged: number;
}

function compareAsset(embedded: AssetVersion | undefined, library: AssetVersion | undefined): number {
  if (!embedded && !library) return 0;
  if (!embedded) return -1;
  if (!library) return 1;
  return compareVersions(embedded.version, library.version);
}

/** Diff an embedded project snapshot against the current library revision. */
export function diffEmbeddedAgainstLibrary(snapshot: EmbeddedLibrarySnapshot, library: ProjectLibrary): LibrarySyncDiff {
  const diffs: PartDiff[] = [];
  for (const embedded of snapshot.parts) {
    const current = library.get(embedded.slug);
    if (!current) {
      diffs.push({
        slug: embedded.slug, status: 'missing-in-library', changed: [],
        symbol: { embedded: embedded.symbol.version, library: null },
        footprint: { embedded: embedded.footprint.version, library: null },
        model3d: { embedded: embedded.model3d ? embedded.model3d.version : null, library: null }
      });
      continue;
    }
    const changed: VersionedAsset[] = [];
    const sym = compareAsset(embedded.symbol, current.symbol);
    const fp = compareAsset(embedded.footprint, current.footprint);
    const m3 = compareAsset(embedded.model3d, current.model3d);
    if (sym !== 0) changed.push('symbol');
    if (fp !== 0) changed.push('footprint');
    if (m3 !== 0) changed.push('model3d');
    const deltas = [sym, fp, m3].filter((d) => d !== 0);
    const status: PartDiff['status'] = changed.length === 0
      ? 'unchanged'
      : deltas.every((d) => d < 0) ? 'newer-in-library'
        : deltas.every((d) => d > 0) ? 'newer-in-project'
          : 'diverged';
    diffs.push({
      slug: embedded.slug, status, changed,
      symbol: { embedded: embedded.symbol.version, library: current.symbol.version },
      footprint: { embedded: embedded.footprint.version, library: current.footprint.version },
      model3d: { embedded: embedded.model3d?.version ?? null, library: current.model3d?.version ?? null }
    });
  }
  diffs.sort((a, b) => a.slug.localeCompare(b.slug));
  return {
    parts: diffs,
    newerInLibrary: diffs.filter((d) => d.status === 'newer-in-library').map((d) => d.slug),
    diverged: diffs.filter((d) => d.status === 'diverged').map((d) => d.slug),
    missingInLibrary: diffs.filter((d) => d.status === 'missing-in-library').map((d) => d.slug),
    unchanged: diffs.filter((d) => d.status === 'unchanged').length
  };
}

/* ------------------------------------------------------------------ */
/* 0849: deprecation policy & aliases                                   */
/* ------------------------------------------------------------------ */

export interface DeprecationRecord {
  oldId: string;
  newId: string | null;
  reason: string;
  deprecatedAt: string;
  /** Optional date after which the alias may be removed. */
  removeAfter?: string;
}

export interface ResolvedPartId {
  id: string;
  canonicalId: string;
  deprecated: boolean;
  record?: DeprecationRecord;
}

/**
 * Registry of retired/renamed catalog IDs. Old project files resolve through the
 * alias chain to the current part, and cycles are rejected at registration time.
 */
export class PartIdAliasRegistry {
  private records = new Map<string, DeprecationRecord>();

  register(record: DeprecationRecord): void {
    if (!record.oldId) throw new Error('Deprecation record requires an oldId');
    if (record.newId === record.oldId) throw new Error(`Cannot alias "${record.oldId}" to itself`);
    let cursor: string | null = record.newId;
    const seen = new Set<string>([record.oldId]);
    while (cursor) {
      if (seen.has(cursor)) throw new Error(`Deprecation cycle detected at "${cursor}"`);
      seen.add(cursor);
      cursor = this.records.get(cursor)?.newId ?? null;
    }
    this.records.set(record.oldId, { ...record });
  }

  /** Resolve an ID through the alias chain, reporting whether it was deprecated. */
  resolve(id: string): ResolvedPartId {
    const first = this.records.get(id);
    if (!first) return { id, canonicalId: id, deprecated: false };
    let canonical = first.newId ?? id;
    const seen = new Set<string>([id]);
    let cursor = canonical;
    while (cursor && this.records.has(cursor) && !seen.has(cursor)) {
      seen.add(cursor);
      const record = this.records.get(cursor);
      if (!record) break;
      const next = record.newId;
      if (!next) break;
      canonical = next;
      cursor = next;
    }
    return { id, canonicalId: canonical, deprecated: true, record: first };
  }

  list(): DeprecationRecord[] {
    return [...this.records.values()].sort((a, b) => a.oldId.localeCompare(b.oldId));
  }
}
