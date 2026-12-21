/* Personal part library, favorites, recent history, inventory & comparison tools (strict TS, zero deps). */

import { validateCustomPartRecord, type SchemaIssue } from './library-schema.ts';

export type PartLifecycleStatus = 'Active' | 'NRND' | 'EOL' | 'Obsolete' | 'Custom';

interface CustomPartRecord {
  id: string;
  name: string;
  category: string;
  pins: string[];
  /** Pad numbers/ids, one per pin when the part has a footprint. */
  pads?: string[] | undefined;
  lifecycle?: PartLifecycleStatus;
  forkedFrom?: string;
  /** Independent symbol/footprint revisions (see library-versioning.ts). */
  symbolVersion?: string;
  footprintVersion?: string;
}

/** Personal "My Parts" in-memory/serializable custom part library. */
export class MyPartsLibrary {
  private parts = new Map<string, CustomPartRecord>();

  save(part: CustomPartRecord): void {
    this.parts.set(part.id, { ...part, pins: part.pins.slice(), pads: part.pads?.slice() });
  }

  /** Validate a part (schema + pin/pad consistency) and only persist it when clean. */
  saveChecked(part: CustomPartRecord): { ok: boolean; issues: SchemaIssue[] } {
    const issues = validateCustomPartForSave(part);
    if (issues.length === 0) this.save(part);
    return { ok: issues.length === 0, issues };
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
  private readonly maxItems: number;

  constructor(maxItems = 12) {
    this.maxItems = Number.isFinite(maxItems) ? Math.max(1, Math.floor(maxItems)) : 12;
  }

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
    pads: source.pads?.slice(),
    forkedFrom: source.id
  };
}

/** Badge styling metadata for component lifecycle status (0814). */
export const PART_LIFECYCLE_BADGES: Record<PartLifecycleStatus, { label: string; color: string }> = {
  Active: { label: 'Active', color: '#22c55e' },
  NRND: { label: 'NRND', color: '#eab308' },
  EOL: { label: 'EOL', color: '#f97316' },
  Obsolete: { label: 'Obsolete', color: '#ef4444' },
  Custom: { label: 'Custom', color: '#38bdf8' }
};

/** Lifecycle states that should warn before placement (0827). */
export function isDeprecatedLifecycle(status: PartLifecycleStatus | undefined): boolean {
  return status === 'NRND' || status === 'EOL' || status === 'Obsolete';
}

/** Return the badge for a lifecycle state, defaulting to `Custom` when absent. */
export function lifecycleBadge(status: PartLifecycleStatus | undefined): { label: string; color: string } {
  return PART_LIFECYCLE_BADGES[status ?? 'Custom'];
}

/* ------------------------------------------------------------------ */
/* 0809: verified-industrial vs community/unverified review flags      */
/* ------------------------------------------------------------------ */

export type PartVerificationLevel = 'verified-industrial' | 'community-unverified';

export interface PartReviewRecord {
  slug: string;
  level: PartVerificationLevel;
  reviewer?: string;
  reviewedAt?: string;
  notes?: string;
}

/** Create a review record. Only an explicit approval yields `verified-industrial`. */
export function createPartReviewRecord(
  slug: string,
  approved: boolean,
  meta: { reviewer?: string; reviewedAt?: string; notes?: string } = {}
): PartReviewRecord {
  const record: PartReviewRecord = { slug, level: approved ? 'verified-industrial' : 'community-unverified' };
  if (meta.reviewer) record.reviewer = meta.reviewer;
  if (meta.reviewedAt) record.reviewedAt = meta.reviewedAt;
  if (meta.notes) record.notes = meta.notes;
  return record;
}

/** A part is only "Verified Industrial" with an explicit approval record. */
export function isVerifiedIndustrial(record: PartReviewRecord | null | undefined): boolean {
  return record?.level === 'verified-industrial';
}

export const VERIFICATION_BADGES: Record<PartVerificationLevel, { label: string; color: string }> = {
  'verified-industrial': { label: 'Verified Industrial', color: '#22c55e' },
  'community-unverified': { label: 'Community / Unverified', color: '#94a3b8' }
};

/* ------------------------------------------------------------------ */
/* 0820: live pin-to-pad consistency before saving a custom part        */
/* ------------------------------------------------------------------ */

export interface PinPadConsistency {
  ok: boolean;
  issues: string[];
}

/** Every pin needs exactly one pad and every pad exactly one pin. */
export function checkPinPadConsistency(part: { pins?: string[]; pads?: string[] | undefined }): PinPadConsistency {
  const pins = part.pins ?? [];
  const pads = part.pads ?? [];
  const issues: string[] = [];
  if (pads.length === 0) {
    if (pins.length > 0) issues.push(`Part has ${pins.length} pin(s) but no pads.`);
    return { ok: issues.length === 0, issues };
  }
  if (pins.length !== pads.length) issues.push(`Pin count (${pins.length}) does not match pad count (${pads.length}).`);
  const dupPins = pins.filter((p, i) => pins.indexOf(p) !== i);
  if (dupPins.length) issues.push(`Duplicate pin ids: ${[...new Set(dupPins)].join(', ')}.`);
  const dupPads = pads.filter((p, i) => pads.indexOf(p) !== i);
  if (dupPads.length) issues.push(`Duplicate pad ids: ${[...new Set(dupPads)].join(', ')}.`);
  const orphanPads = pads.filter((p, i) => pins[i] === undefined && pads.indexOf(p) === i);
  if (orphanPads.length && pins.length < pads.length) issues.push(`Pads without a matching pin: ${orphanPads.join(', ')}.`);
  return { ok: issues.length === 0, issues };
}

/** Full pre-save gate for custom parts: schema plus pin/pad consistency. */
export function validateCustomPartForSave(part: unknown): SchemaIssue[] {
  const issues = validateCustomPartRecord(part);
  if (issues.length === 0) {
    const p = part as CustomPartRecord;
    for (const message of checkPinPadConsistency(p).issues) {
      issues.push({ path: 'pads', code: 'pin-pad-mismatch', severity: 'error', message });
    }
  }
  return issues;
}

const MAX_INVENTORY_ROWS = 50_000;

/** Parse a bulk inventory CSV (`slug,qty`) into a slug-to-quantity map. */
export function parseInventoryCsv(csv: string): Array<{ slug: string; qty: number }> {
  const rows: Array<{ slug: string; qty: number }> = [];
  if (typeof csv !== 'string' || csv.length === 0) return rows;
  const lines = csv.split(/\r?\n/);
  for (let i = 0; i < lines.length && rows.length < MAX_INVENTORY_ROWS; i++) {
    const line = (lines[i] ?? '').trim();
    if (!line || /^slug\s*,/i.test(line)) continue;
    const [slugPart, qtyPart] = line.split(',');
    const slug = (slugPart ?? '').trim().slice(0, 128);
    const parsedQty = Number(qtyPart);
    if (!slug || !Number.isFinite(parsedQty)) continue;
    const qty = Math.max(0, Math.floor(parsedQty));
    rows.push({ slug, qty });
  }
  return rows;
}

/** Track owned physical quantities of electronic components. */
export class InventoryQuantityTracker {
  private qty = new Map<string, number>();

  set(slug: string, count: number): void {
    if (!Number.isFinite(count)) return;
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
