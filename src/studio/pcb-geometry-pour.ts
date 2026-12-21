/* Copper pour robustness: floating-island policy, thermal-relief spoke limits and
 * deterministic, round-trip-safe pour priority ordering (strict TS, zero deps).
 */

import { polygonBBox, polygonSignedArea, type Polygon } from './pcb-geometry-polygon.ts';
import { Bvh2 } from './drc-bvh.ts';
import { aabbOverlap, aabbUnion, type Aabb2 } from './drc-util.ts';
import { runCooperativeSteps, type CooperativeRunStats } from './perf-utils.ts';

export interface CopperIsland {
  id: string;
  points: Polygon;
  /** Net name of the island, if it is electrically connected to anything. */
  net?: string;
  /** True when the island touches at least one pad/via of its net. */
  connected?: boolean;
  /** Explicit user/DRC permission to keep a floating island (e.g. shield copper). */
  floatingAllowed?: boolean;
}

export interface IslandPolicy {
  /** Global switch: keep every floating island (default false). */
  allowFloating?: boolean;
  /** Drop islands smaller than this area even when connected (mm²). */
  minAreaMm2?: number;
}

export interface IslandResolution {
  kept: CopperIsland[];
  removed: Array<{ id: string; reason: 'floating' | 'too-small'; areaMm2: number }>;
}

function islandAreaMm2(island: CopperIsland): number {
  return Math.abs(polygonSignedArea(island.points));
}

/**
 * Resolve pour islands: dead/floating copper is removed unless explicitly permitted,
 * either globally (`allowFloating`) or per island (`floatingAllowed`). Tiny slivers
 * below `minAreaMm2` are removed as well.
 */
export function resolvePourIslands(islands: CopperIsland[], policy: IslandPolicy = {}): IslandResolution {
  const kept: CopperIsland[] = [];
  const removed: IslandResolution['removed'] = [];
  for (const island of islands) {
    const areaMm2 = Math.round(islandAreaMm2(island) * 1e6) / 1e6;
    const floating = !island.net || island.connected === false;
    if (floating && !policy.allowFloating && !island.floatingAllowed) {
      removed.push({ id: island.id, reason: 'floating', areaMm2 });
      continue;
    }
    if (policy.minAreaMm2 !== undefined && areaMm2 < policy.minAreaMm2) {
      removed.push({ id: island.id, reason: 'too-small', areaMm2 });
      continue;
    }
    kept.push(island);
  }
  return { kept, removed };
}

/* ------------------------------------------------------------------ */
/* 0254: thermal relief spoke width, gap and pad clearance             */
/* ------------------------------------------------------------------ */

export interface ThermalReliefSpec {
  /** Pad radius (mm). */
  padRadiusMm: number;
  /** Anti-pad clearance between pad copper and pour (mm). */
  clearanceMm: number;
  /** Length of each spoke bridging the clearance gap (mm). */
  spokeLengthMm: number;
  spokeWidthMm: number;
  spokeCount?: number;
}

export interface ThermalReliefLimits {
  minSpokeWidthMm: number;
  minGapMm: number;
  minPadClearanceMm: number;
}

export const DEFAULT_THERMAL_LIMITS: ThermalReliefLimits = {
  minSpokeWidthMm: 0.25,
  minGapMm: 0.2,
  minPadClearanceMm: 0.2
};

export interface ThermalReliefValidation {
  ok: boolean;
  errors: string[];
  /** Arc gap between adjacent spokes measured at the pad edge (mm). */
  gapAtPadMm: number;
  /** Radial copper-free distance from pad to pour (mm). */
  padClearanceMm: number;
  spokeWidthMm: number;
}

/**
 * Validate a thermal relief: spokes must be wide enough, separated by a minimum
 * angular gap at the pad edge, and bridge a minimum radial pad clearance.
 */
export function validateThermalRelief(
  spec: ThermalReliefSpec,
  limits: ThermalReliefLimits = DEFAULT_THERMAL_LIMITS
): ThermalReliefValidation {
  const errors: string[] = [];
  const spokes = Math.max(1, Math.floor(spec.spokeCount ?? 4));
  const padClearanceMm = Math.max(0, spec.clearanceMm);
  const circumferenceAtPad = 2 * Math.PI * Math.max(0, spec.padRadiusMm);
  const gapAtPadMm = Math.max(0, circumferenceAtPad / spokes - spec.spokeWidthMm);
  if (!(spec.spokeWidthMm >= limits.minSpokeWidthMm)) {
    errors.push(`Spoke width ${spec.spokeWidthMm} mm is below ${limits.minSpokeWidthMm} mm.`);
  }
  if (!(gapAtPadMm >= limits.minGapMm)) {
    errors.push(`Spoke gap ${gapAtPadMm.toFixed(3)} mm is below ${limits.minGapMm} mm.`);
  }
  if (!(padClearanceMm >= limits.minPadClearanceMm)) {
    errors.push(`Pad clearance ${padClearanceMm} mm is below ${limits.minPadClearanceMm} mm.`);
  }
  if (!(spec.spokeLengthMm >= padClearanceMm)) {
    errors.push('Spoke length must span the full clearance gap.');
  }
  return {
    ok: errors.length === 0,
    errors,
    gapAtPadMm: Math.round(gapAtPadMm * 1000) / 1000,
    padClearanceMm,
    spokeWidthMm: spec.spokeWidthMm
  };
}

export interface ThermalSpoke {
  angleDeg: number;
  inner: { x: number; y: number };
  outer: { x: number; y: number };
  widthMm: number;
}

/** Generate 4 (or N) thermal spokes only when the relief passes all limits. */
export function generateValidatedThermalSpokes(
  center: { x: number; y: number },
  spec: ThermalReliefSpec,
  limits: ThermalReliefLimits = DEFAULT_THERMAL_LIMITS
): { ok: boolean; validation: ThermalReliefValidation; spokes: ThermalSpoke[] } {
  const validation = validateThermalRelief(spec, limits);
  const spokes: ThermalSpoke[] = [];
  if (validation.ok) {
    const count = Math.max(1, Math.floor(spec.spokeCount ?? 4));
    const innerR = spec.padRadiusMm;
    const outerR = spec.padRadiusMm + spec.clearanceMm;
    for (let i = 0; i < count; i++) {
      const angleDeg = (360 / count) * i;
      const a = (angleDeg * Math.PI) / 180;
      spokes.push({
        angleDeg,
        inner: { x: center.x + Math.cos(a) * innerR, y: center.y + Math.sin(a) * innerR },
        outer: { x: center.x + Math.cos(a) * outerR, y: center.y + Math.sin(a) * outerR },
        widthMm: spec.spokeWidthMm
      });
    }
  }
  return { ok: validation.ok, validation, spokes };
}

/* ------------------------------------------------------------------ */
/* 0255: deterministic pour priority + save/load round-trip            */
/* ------------------------------------------------------------------ */

export interface CopperPour {
  id: string;
  /** Higher priority pours are rebuilt/rendered first and win overlaps. */
  priority: number;
  net: string;
  layer: string;
  points: Polygon;
}

/** Deterministic ordering: priority desc, then net, then layer, then id. */
export function sortPoursByPriority(pours: readonly CopperPour[]): CopperPour[] {
  return [...pours].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    if (a.net !== b.net) return a.net < b.net ? -1 : 1;
    if (a.layer !== b.layer) return a.layer < b.layer ? -1 : 1;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

export interface SerializedPours {
  version: 1;
  pours: Array<{ id: string; priority: number; net: string; layer: string; points: Array<[number, number]> }>;
}

export function serializePours(pours: readonly CopperPour[]): string {
  const doc: SerializedPours = {
    version: 1,
    pours: sortPoursByPriority(pours).map((p) => ({
      id: p.id,
      priority: p.priority,
      net: p.net,
      layer: p.layer,
      points: p.points.map((pt) => [pt.x, pt.y] as [number, number])
    }))
  };
  return JSON.stringify(doc);
}

export function deserializePours(json: string): { ok: boolean; pours: CopperPour[]; error?: string } {
  try {
    const doc = JSON.parse(json) as Partial<SerializedPours>;
    if (doc.version !== 1 || !Array.isArray(doc.pours)) return { ok: false, pours: [], error: 'Unsupported pour document.' };
    const pours: CopperPour[] = doc.pours.map((p, i) => ({
      id: String(p.id ?? `pour-${i}`),
      priority: Number.isFinite(p.priority) ? p.priority : 0,
      net: String(p.net ?? ''),
      layer: String(p.layer ?? 'F.Cu'),
      points: Array.isArray(p.points)
        ? p.points.filter((pt) => Array.isArray(pt) && pt.length === 2).map((pt) => ({ x: Number(pt[0]) || 0, y: Number(pt[1]) || 0 }))
        : []
    }));
    return { ok: true, pours: sortPoursByPriority(pours) };
  } catch {
    return { ok: false, pours: [], error: 'Invalid pour document JSON.' };
  }
}

/** Detect priority ties that would make overlap resolution ambiguous. */
export function findPourPriorityConflicts(pours: readonly CopperPour[]): Array<{ ids: string[]; priority: number; layer: string }> {
  const groups = new Map<string, CopperPour[]>();
  for (const p of pours) {
    const key = `${p.layer}\u0000${p.priority}`;
    const list = groups.get(key) ?? [];
    list.push(p);
    groups.set(key, list);
  }
  const conflicts: Array<{ ids: string[]; priority: number; layer: string }> = [];
  for (const list of groups.values()) {
    if (list.length > 1) {
      const head = list[0];
      if (!head) continue;
      conflicts.push({ ids: list.map((p) => p.id).sort(), priority: head.priority, layer: head.layer });
    }
  }
  return conflicts.sort((a, b) => a.layer.localeCompare(b.layer) || a.priority - b.priority);
}

/* ------------------------------------------------------------------ */
/* 0282: BVH-culled, dirty-region incremental repour with a time cap   */
/* ------------------------------------------------------------------ */

export interface PourRebuildRegion {
  /** Pour id; must be unique within one plan. */
  id: string;
  points: Polygon;
}

export interface RepourPlan {
  /** Regions overlapping at least one dirty box, in input (priority) order. */
  rebuild: PourRebuildRegion[];
  /** Regions culled by the BVH; their copper is untouched. */
  untouched: PourRebuildRegion[];
  /** Merged dirty boxes actually queried against the BVH. */
  dirtyBoxes: Aabb2[];
  /** Region boxes returned by BVH queries (the work a repour actually considers). */
  bvhCandidates: number;
  /** Tests an unculled dirty × region scan would perform. */
  naiveCandidates: number;
}

function regionAabb(region: PourRebuildRegion): Aabb2 {
  return polygonBBox(region.points) ?? { minX: 0, minY: 0, maxX: 0, maxY: 0 };
}

/** Merge overlapping or touching dirty boxes so the BVH is queried once per cluster. */
export function mergeDirtyRegions(boxes: ReadonlyArray<Aabb2>): Aabb2[] {
  const merged: Aabb2[] = [];
  for (const box of boxes) {
    if (![box.minX, box.minY, box.maxX, box.maxY].every(Number.isFinite)) continue;
    let current: Aabb2 = { ...box };
    for (let i = merged.length - 1; i >= 0; i--) {
      const other = merged[i];
      if (other && aabbOverlap(current, other)) {
        current = aabbUnion(current, other);
        merged.splice(i, 1);
      }
    }
    merged.push(current);
  }
  return merged.sort((a, b) => a.minX - b.minX || a.minY - b.minY);
}

/**
 * Plan an incremental copper-pour repour: a spatial BVH over pour bounding boxes
 * culls every region that no dirty box touches, so only genuinely affected pours
 * are rebuilt.
 */
export function planIncrementalRepour(
  regions: ReadonlyArray<PourRebuildRegion>,
  dirtyBoxes: ReadonlyArray<Aabb2>,
  opts: { marginMm?: number } = {}
): RepourPlan {
  const margin = Math.max(0, opts.marginMm ?? 0);
  const mergedDirty = mergeDirtyRegions(dirtyBoxes);
  if (mergedDirty.length === 0 || regions.length === 0) {
    return { rebuild: [], untouched: [...regions], dirtyBoxes: mergedDirty, bvhCandidates: 0, naiveCandidates: mergedDirty.length * regions.length };
  }
  const boxes = regions.map(regionAabb);
  const tree = Bvh2.build(regions.map((region, i) => ({ id: region.id, ...boxes[i]! })));
  const hitIds = new Set<string>();
  let bvhCandidates = 0;
  for (const dirty of mergedDirty) {
    const hits = tree.query(dirty, margin);
    bvhCandidates += hits.length;
    for (const hit of hits) hitIds.add(hit.id);
  }
  const rebuild: PourRebuildRegion[] = [];
  const untouched: PourRebuildRegion[] = [];
  for (const region of regions) (hitIds.has(region.id) ? rebuild : untouched).push(region);
  return { rebuild, untouched, dirtyBoxes: mergedDirty, bvhCandidates, naiveCandidates: mergedDirty.length * regions.length };
}

export interface RepourExecution {
  completedIds: string[];
  skippedIds: string[];
  elapsedMs: number;
  /** True when the time cap stopped the repour before every region was rebuilt. */
  capped: boolean;
}

/**
 * Execute a repour plan under a wall-clock cap. The budget is checked before each
 * region, so a single region may overrun but no further work starts after it.
 * `now` is injectable for deterministic tests.
 */
export function executeIncrementalRepour(
  plan: RepourPlan,
  rebuild: (region: PourRebuildRegion) => void,
  opts: { maxRebuildMs?: number; now?: () => number } = {}
): RepourExecution {
  const now = opts.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  const maxMs = Math.max(0, opts.maxRebuildMs ?? Number.POSITIVE_INFINITY);
  const started = now();
  const completedIds: string[] = [];
  let capped = false;
  for (let i = 0; i < plan.rebuild.length; i++) {
    const region = plan.rebuild[i];
    if (!region) continue;
    if (now() - started >= maxMs) {
      capped = true;
      return {
        completedIds,
        skippedIds: plan.rebuild.slice(i).map((r) => r.id),
        elapsedMs: now() - started,
        capped
      };
    }
    rebuild(region);
    completedIds.push(region.id);
  }
  return { completedIds, skippedIds: [], elapsedMs: now() - started, capped };
}

/**
 * 0714: cooperative repour. Regions are rebuilt in time-sliced steps and the
 * runner yields whenever the budget is spent, keeping each main-thread task
 * short. The wall-clock cap behaves like executeIncrementalRepour.
 */
export async function executeIncrementalRepourCooperative(
  plan: RepourPlan,
  rebuild: (region: PourRebuildRegion) => void,
  opts: { maxRebuildMs?: number; budgetMs?: number; now?: () => number; yieldFn?: () => Promise<void> } = {}
): Promise<{ execution: RepourExecution; stats: CooperativeRunStats }> {
  const now = opts.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
  const maxMs = Math.max(0, opts.maxRebuildMs ?? Number.POSITIVE_INFINITY);
  const started = now();
  const completedIds: string[] = [];
  let capped = false;
  const regions = plan.rebuild;
  const stats = await runCooperativeSteps(
    regions.map((region) => () => {
      if (now() - started >= maxMs) {
        capped = true;
        return;
      }
      rebuild(region);
      completedIds.push(region.id);
    }),
    {
      ...(opts.budgetMs !== undefined ? { budgetMs: opts.budgetMs } : {}),
      now,
      ...(opts.yieldFn ? { yieldFn: opts.yieldFn } : {})
    }
  );
  const skippedIds = regions.map((r) => r.id).filter((id) => !completedIds.includes(id));
  return { execution: { completedIds, skippedIds, elapsedMs: now() - started, capped }, stats };
}

/* ------------------------------------------------------------------ */
/* 0283: cancellable repour (latest user edit wins, no stale results)  */
/* ------------------------------------------------------------------ */

export type RepourOutcome<T> =
  | { status: 'idle'; generation: number }
  | { status: 'cancelled'; generation: number; discardedIds: string[]; reason: 'superseded' | 'cancelled' }
  | { status: 'applied'; generation: number; completedIds: string[]; results: T[] };

/**
 * Coordinates asynchronous copper-pour repours. A new edit supersedes the running
 * job: it is cancelled cooperatively, its partial output is discarded (never
 * applied), and its dirty regions are folded into the next generation so no
 * change is lost.
 */
export class CopperPourRebuilder<T = unknown> {
  private generation = 0;
  private active: { generation: number; dirty: Aabb2[]; cancelled: boolean } | null = null;
  private pendingDirty: Aabb2[] = [];
  private appliedGeneration = 0;

  get currentGeneration(): number {
    return this.generation;
  }

  get lastAppliedGeneration(): number {
    return this.appliedGeneration;
  }

  get busy(): boolean {
    return this.active !== null;
  }

  /** Start (or supersede) a repour for the given dirty regions. Returns the new generation. */
  begin(dirtyBoxes: ReadonlyArray<Aabb2>): number {
    const carried = this.active ? [...this.active.dirty, ...this.pendingDirty] : this.pendingDirty;
    this.pendingDirty = [];
    if (this.active) this.active.cancelled = true;
    this.generation++;
    this.active = { generation: this.generation, dirty: mergeDirtyRegions([...carried, ...dirtyBoxes]), cancelled: false };
    return this.generation;
  }

  /** Cooperative cancellation without a replacement edit. */
  cancel(): void {
    if (!this.active) return;
    this.active.cancelled = true;
    this.pendingDirty = mergeDirtyRegions([...this.pendingDirty, ...this.active.dirty]);
  }

  /**
   * Run a plan for the active generation. Cancellation is checked before each
   * region; on cancellation the collected results are discarded and the dirty
   * regions stay pending for the next generation.
   */
  run(plan: RepourPlan, rebuild: (region: PourRebuildRegion) => T): RepourOutcome<T> {
    const job = this.active;
    if (!job) return { status: 'idle', generation: this.generation };
    const results: T[] = [];
    const completedIds: string[] = [];
    const cancelled = (): RepourOutcome<T> => {
      if (this.active === job) this.active = null; // explicit cancel: dirty regions already pending
      return { status: 'cancelled', generation: job.generation, discardedIds: completedIds, reason: job.generation !== this.generation ? 'superseded' : 'cancelled' };
    };
    for (const region of plan.rebuild) {
      if (job.cancelled || job.generation !== this.generation) return cancelled();
      results.push(rebuild(region));
      completedIds.push(region.id);
    }
    if (job.cancelled || job.generation !== this.generation) return cancelled();
    this.appliedGeneration = job.generation;
    this.active = null;
    return { status: 'applied', generation: job.generation, completedIds, results };
  }

  /** Dirty regions carried over from a cancelled generation. */
  pendingRegions(): Aabb2[] {
    return [...this.pendingDirty];
  }

  /** Dirty regions the active generation (or the pending carry-over) must repour. */
  inFlightRegions(): Aabb2[] {
    return this.active ? [...this.active.dirty] : [...this.pendingDirty];
  }
}
