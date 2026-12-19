/* Personal part library, favorites, recent history, inventory & comparison tools (strict TS, zero deps). */

export interface CustomPartRecord {
  id: string;
  name: string;
  category: string;
  pins: string[];
  lifecycle?: 'Active' | 'NRND' | 'Obsolete';
  forkedFrom?: string;
}

/** Personal "My Parts" in-memory/serializable custom part library. */
export class MyPartsLibrary {
  private parts = new Map<string, CustomPartRecord>();

  save(part: CustomPartRecord): void {
    this.parts.set(part.id, { ...part, pins: part.pins.slice() });
  }

  get(id: string): CustomPartRecord | null {
    return this.parts.get(id) ?? null;
  }

  remove(id: string): void {
    this.parts.delete(id);
  }

  list(): CustomPartRecord[] {
    return Array.from(this.parts.values());
  }

  toJson(): string {
    return JSON.stringify(this.list());
  }
}

/** Track pinned/favorite part slugs for quick access in Studio. */
export class FavoritePartsShelf {
  private slugs = new Set<string>();

  toggle(slug: string): boolean {
    if (this.slugs.has(slug)) {
      this.slugs.delete(slug);
      return false;
    }
    this.slugs.add(slug);
    return true;
  }

  has(slug: string): boolean {
    return this.slugs.has(slug);
  }

  list(): string[] {
    return Array.from(this.slugs);
  }
}

/** Bounded LRU-like recently used parts history strip. */
export class RecentPartsHistory {
  private items: string[] = [];

  constructor(private readonly maxItems = 12) {}

  record(slug: string): void {
    this.items = [slug, ...this.items.filter((s) => s !== slug)].slice(0, this.maxItems);
  }

  list(): string[] {
    return this.items.slice();
  }
}

/** Duplicate and fork a built-in part record so it can be edited independently. */
export function forkCatalogPart(source: CustomPartRecord, newId: string, newName?: string): CustomPartRecord {
  return {
    ...source,
    id: newId,
    name: newName ?? `${source.name} (Custom)`,
    pins: source.pins.slice(),
    forkedFrom: source.id
  };
}

/** Badge styling metadata for component lifecycle status. */
export const PART_LIFECYCLE_BADGES: Record<'Active' | 'NRND' | 'Obsolete', { label: string; color: string }> = {
  Active: { label: 'Active', color: '#22c55e' },
  NRND: { label: 'NRND', color: '#eab308' },
  Obsolete: { label: 'Obsolete', color: '#ef4444' }
};

/** Parse a bulk inventory CSV (`slug,qty`) into a slug-to-quantity map. */
export function parseInventoryCsv(csv: string): Array<{ slug: string; qty: number }> {
  const rows: Array<{ slug: string; qty: number }> = [];
  for (const raw of csv.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || /^slug\s*,/i.test(line)) continue;
    const [slugPart, qtyPart] = line.split(',');
    const slug = (slugPart ?? '').trim();
    const qty = Math.max(0, Math.floor(Number(qtyPart)));
    if (slug && Number.isFinite(qty)) rows.push({ slug, qty });
  }
  return rows;
}

/** Track owned physical quantities of electronic components. */
export class InventoryQuantityTracker {
  private qty = new Map<string, number>();

  set(slug: string, count: number): void {
    const n = Math.max(0, Math.floor(count));
    if (n === 0) this.qty.delete(slug);
    else this.qty.set(slug, n);
  }

  get(slug: string): number {
    return this.qty.get(slug) ?? 0;
  }

  isOwned(slug: string): boolean {
    return this.get(slug) > 0;
  }
}

/** Filter a catalog array to only parts currently marked as owned in inventory. */
export function filterPartsOwned<T extends { slug: string }>(parts: T[], tracker: InventoryQuantityTracker): T[] {
  return parts.filter((p) => tracker.isOwned(p.slug));
}

/** Build a structured side-by-side comparison matrix for 2–4 part objects. */
export function comparePartsTable(
  parts: Array<Record<string, unknown>>,
  fields: string[]
): Array<{ field: string; values: unknown[] }> {
  const slice = parts.slice(0, 4);
  return fields.map((field) => ({
    field,
    values: slice.map((p) => p[field] ?? null)
  }));
}

/** Compare pin label compatibility between two MCU boards or connectors. */
export function checkPinoutCompatibility(
  pinsA: string[],
  pinsB: string[]
): { matchRatio: number; matched: string[]; onlyA: string[]; onlyB: string[] } {
  const setA = new Set(pinsA.map((p) => p.toUpperCase()));
  const setB = new Set(pinsB.map((p) => p.toUpperCase()));
  const matched = Array.from(setA).filter((p) => setB.has(p));
  const onlyA = Array.from(setA).filter((p) => !setB.has(p));
  const onlyB = Array.from(setB).filter((p) => !setA.has(p));
  const denom = Math.max(1, new Set([...setA, ...setB]).size);
  return {
    matchRatio: Math.round((matched.length / denom) * 1000) / 1000,
    matched,
    onlyA,
    onlyB
  };
}
