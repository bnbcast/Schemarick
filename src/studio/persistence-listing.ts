/* Instant, deterministic project listing: search/filter/sort plus pagination
 * and a virtual-scroll window helper (0532/0541). No locale-dependent
 * comparisons, so the same input always produces the same order.
 */

export interface ProjectListEntry {
  id: string;
  name: string;
  ts: number;
  count?: number;
  pinned?: boolean;
  updatedAt?: number;
}

/** Unicode-aware, locale-independent normalization (NFC, lowercase, collapsed spaces). */
export function normalizeSearchText(value: string): string {
  return String(value ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function codeUnitCompare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export type ProjectSort = 'updated' | 'created' | 'name' | 'parts';
export type SortDirection = 'asc' | 'desc';

function timestampOf(entry: ProjectListEntry): number {
  return Number.isFinite(entry.updatedAt) ? Number(entry.updatedAt) : Number(entry.ts) || 0;
}

export interface FilterOptions {
  query?: string;
  pinnedOnly?: boolean;
  minParts?: number;
  maxParts?: number;
  ids?: string[];
}

export function filterProjects<T extends ProjectListEntry>(list: readonly T[], opts: FilterOptions = {}): T[] {
  const q = normalizeSearchText(opts.query ?? '');
  const tokens = q ? q.split(' ') : [];
  const idSet = opts.ids ? new Set(opts.ids) : null;
  return list.filter((entry) => {
    if (opts.pinnedOnly && !entry.pinned) return false;
    if (idSet && !idSet.has(entry.id)) return false;
    const count = Number(entry.count) || 0;
    if (opts.minParts != null && count < opts.minParts) return false;
    if (opts.maxParts != null && count > opts.maxParts) return false;
    if (!tokens.length) return true;
    const haystack = normalizeSearchText(`${entry.name} ${entry.id}`);
    return tokens.every((token) => haystack.includes(token));
  });
}

/** Stable sort with the entry id as the final tie-breaker, so order is fully deterministic. */
export function sortProjects<T extends ProjectListEntry>(list: readonly T[], sort: ProjectSort = 'updated', direction?: SortDirection): T[] {
  const dir: SortDirection = direction ?? (sort === 'name' ? 'asc' : 'desc');
  const sign = dir === 'asc' ? 1 : -1;
  const copy = list.slice();
  copy.sort((a, b) => {
    let primary = 0;
    if (sort === 'name') primary = codeUnitCompare(normalizeSearchText(a.name), normalizeSearchText(b.name));
    else if (sort === 'parts') primary = (Number(a.count) || 0) - (Number(b.count) || 0);
    else if (sort === 'created') primary = (Number(a.ts) || 0) - (Number(b.ts) || 0);
    else primary = timestampOf(a) - timestampOf(b);
    if (primary !== 0) return primary * sign;
    return codeUnitCompare(a.id, b.id);
  });
  return copy;
}

export interface PageOptions {
  page?: number;
  pageSize?: number;
  maxPageSize?: number;
}

export interface ProjectPage<T> {
  items: T[];
  page: number;
  pageSize: number;
  pageCount: number;
  total: number;
  hasPrev: boolean;
  hasNext: boolean;
}

/** 1-based page slicing with clamped page numbers and a bounded page size. */
export function paginateProjects<T>(list: readonly T[], opts: PageOptions = {}): ProjectPage<T> {
  const pageSize = Math.min(opts.maxPageSize ?? 200, Math.max(1, Math.floor(opts.pageSize ?? 25)));
  const total = list.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pageCount, Math.max(1, Math.floor(opts.page ?? 1)));
  const start = (page - 1) * pageSize;
  return {
    items: list.slice(start, start + pageSize),
    page,
    pageSize,
    pageCount,
    total,
    hasPrev: page > 1,
    hasNext: page < pageCount
  };
}

export interface VirtualWindowOptions {
  scrollTop: number;
  viewportHeight: number;
  itemHeight: number;
  totalItems: number;
  overscan?: number;
}

export interface VirtualWindow {
  startIndex: number;
  endIndex: number;
  offsetTop: number;
  totalHeight: number;
  visibleCount: number;
}

/** Index range to render for a fixed-height virtual list, clamped to the data. */
export function virtualWindow(opts: VirtualWindowOptions): VirtualWindow {
  const itemHeight = Math.max(1, opts.itemHeight);
  const viewportHeight = Math.max(0, opts.viewportHeight);
  const totalItems = Math.max(0, Math.floor(opts.totalItems));
  const overscan = Math.max(0, Math.floor(opts.overscan ?? 3));
  const maxScroll = Math.max(0, totalItems * itemHeight - viewportHeight);
  const scrollTop = Math.min(maxScroll, Math.max(0, opts.scrollTop));
  const first = Math.floor(scrollTop / itemHeight);
  const visibleCount = Math.ceil(viewportHeight / itemHeight);
  const startIndex = Math.max(0, first - overscan);
  const endIndex = Math.min(totalItems, first + visibleCount + overscan);
  return { startIndex, endIndex, offsetTop: startIndex * itemHeight, totalHeight: totalItems * itemHeight, visibleCount };
}

/** One-call listing pipeline used by WorkspaceStartPage (filter → sort → paginate). */
export function buildProjectListing<T extends ProjectListEntry>(
  list: readonly T[],
  opts: FilterOptions & { sort?: ProjectSort; direction?: SortDirection } & PageOptions = {}
): ProjectPage<T> {
  return paginateProjects(sortProjects(filterProjects(list, opts), opts.sort, opts.direction), opts);
}
