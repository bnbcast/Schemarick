/* Copper pour robustness: floating-island policy, thermal-relief spoke limits and
 * deterministic, round-trip-safe pour priority ordering (strict TS, zero deps).
 */

import { polygonSignedArea, type Polygon } from './pcb-geometry-polygon.ts';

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
