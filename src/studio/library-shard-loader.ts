// SPDX-License-Identifier: MIT
/* Lazy loader for sharded mega-catalog exports produced by
 * `notebooks/schemarick_mega_catalog_pipeline.ipynb` (`shards/index.json`,
 * `shards/catalog/*.json.gz`, and deterministic `SCHB v1` binary shards).
 * Pure TypeScript, zero DOM/React dependencies; works with any CDN/R2 base URL.
 */
import { decodeCatalogBin, type BinPart } from './library-catalog-bin.ts';

export interface CatalogShardEntry {
  readonly category: string;
  readonly file: string;
  readonly count: number;
  readonly bytes: number;
  readonly sha256: string;
}

export interface SchbShardEntry {
  readonly category: string;
  readonly file: string;
  readonly count: number;
  readonly bytes: number;
}

export interface ShardIndex {
  readonly version: number;
  readonly shardSize: number;
  readonly totalParts: number;
  readonly shards: readonly CatalogShardEntry[];
  readonly schb: readonly SchbShardEntry[];
}

export type FetchLike = (url: string) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  arrayBuffer(): Promise<ArrayBuffer>;
}>;

/** Reject unsafe relative shard paths (absolute URLs, backslashes, or `..`). */
export function isSafeShardPath(relPath: string): boolean {
  if (!relPath || relPath.startsWith('/') || relPath.startsWith('\\')) return false;
  if (relPath.includes('\\') || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(relPath)) return false;
  const parts = relPath.split('/');
  return parts.every((seg) => seg.length > 0 && seg !== '.' && seg !== '..');
}

/** Validate and narrow a parsed `shards/index.json` manifest. */
export function parseShardIndex(raw: unknown): ShardIndex {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('Shard index must be a JSON object.');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.version !== 1) {
    throw new Error(`Unsupported shard index version: ${String(obj.version)}`);
  }
  if (typeof obj.shardSize !== 'number' || !Number.isInteger(obj.shardSize) || obj.shardSize <= 0) {
    throw new Error('Shard index shardSize must be a positive integer.');
  }
  if (typeof obj.totalParts !== 'number' || !Number.isInteger(obj.totalParts) || obj.totalParts < 0) {
    throw new Error('Shard index totalParts must be a non-negative integer.');
  }
  if (!Array.isArray(obj.shards) || !Array.isArray(obj.schb)) {
    throw new Error('Shard index must include shards and schb arrays.');
  }

  const shards: CatalogShardEntry[] = obj.shards.map((item, i) => {
    if (typeof item !== 'object' || item === null) throw new Error(`Invalid shard entry at #${i}.`);
    const s = item as Record<string, unknown>;
    if (typeof s.file !== 'string' || !isSafeShardPath(s.file)) {
      throw new Error(`Unsafe shard file path at #${i}: ${String(s.file)}`);
    }
    return {
      category: String(s.category ?? 'other'),
      file: s.file,
      count: Number(s.count ?? 0),
      bytes: Number(s.bytes ?? 0),
      sha256: String(s.sha256 ?? '')
    };
  });

  const schb: SchbShardEntry[] = obj.schb.map((item, i) => {
    if (typeof item !== 'object' || item === null) throw new Error(`Invalid schb entry at #${i}.`);
    const s = item as Record<string, unknown>;
    if (typeof s.file !== 'string' || !isSafeShardPath(s.file)) {
      throw new Error(`Unsafe schb file path at #${i}: ${String(s.file)}`);
    }
    return {
      category: String(s.category ?? 'other'),
      file: s.file,
      count: Number(s.count ?? 0),
      bytes: Number(s.bytes ?? 0)
    };
  });

  return { version: 1, shardSize: obj.shardSize, totalParts: obj.totalParts, shards, schb };
}

function joinBaseUrl(baseUrl: string, relPath: string): string {
  if (!isSafeShardPath(relPath)) throw new Error(`Refusing unsafe shard path: ${relPath}`);
  return `${baseUrl.replace(/\/+$/, '')}/${relPath}`;
}

/** Fetch and validate `index.json` from a shard host (CDN, R2, or local dev server). */
export async function fetchShardIndex(baseUrl: string, fetchImpl: FetchLike = fetch): Promise<ShardIndex> {
  const url = joinBaseUrl(baseUrl, 'index.json');
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`Failed to fetch shard index (${res.status}): ${url}`);
  return parseShardIndex(await res.json());
}

/** Fetch and decode one deterministic `SCHB v1` binary index shard. */
export async function loadSchbShard(
  baseUrl: string,
  entry: Pick<SchbShardEntry, 'file'>,
  fetchImpl: FetchLike = fetch
): Promise<BinPart[]> {
  const url = joinBaseUrl(baseUrl, entry.file);
  const res = await fetchImpl(url);
  if (!res.ok) throw new Error(`Failed to fetch SCHB shard (${res.status}): ${url}`);
  const decoded = decodeCatalogBin(new Uint8Array(await res.arrayBuffer()));
  if (!decoded.ok) throw new Error(`Invalid SCHB shard (${entry.file}): ${decoded.error}`);
  return decoded.parts;
}

/** List shard entries matching a category slug (case-insensitive). */
export function filterShardsByCategory<T extends { readonly category: string }>(
  entries: readonly T[],
  category: string
): T[] {
  const target = category.trim().toLowerCase();
  return entries.filter((e) => e.category.toLowerCase() === target);
}
