/* Net-class-aware routing constraints, keepout/locked-item validation,
 * class-to-class clearance matrix, clearance-rule sanity checks, net-class
 * auditing & user-rule precedence, layer guards and the interactive clearance
 * halo model for Schemarick Studio.
 *
 * Strict TypeScript, zero dependencies. Deterministic (no clock/entropy).
 */
import { DEFAULT_NET_CLASSES, classifyNetName, type NetClassRule } from './industrial-engine.ts';
import { creepageRequirementMm, pointToSegmentDistance, segmentToSegmentDistance, type Pt, type Segment } from './pcb-si-integrity.ts';

export type CopperLayer =
  | 'F.Cu'
  | 'In1.Cu'
  | 'In2.Cu'
  | 'In3.Cu'
  | 'In4.Cu'
  | 'In5.Cu'
  | 'In6.Cu'
  | 'B.Cu';

export const COPPER_LAYER_ORDER: readonly CopperLayer[] = [
  'F.Cu',
  'In1.Cu',
  'In2.Cu',
  'In3.Cu',
  'In4.Cu',
  'In5.Cu',
  'In6.Cu',
  'B.Cu'
];

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round(value: number, digits = 3): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

// ---------------------------------------------------------------------------
// 1. Net-class constraints (width / clearance / via rules, inheritance)
// ---------------------------------------------------------------------------

export interface RouteNetClassRule {
  id: string;
  traceWidthMm: number;
  clearanceMm: number;
  viaDrillMm: number;
  viaPadMm: number;
  maxCurrentA?: number;
  maxVoltageV?: number;
  allowedLayers?: readonly CopperLayer[];
  extends?: string;
}

/**
 * Resolve a net class by id, following `extends` inheritance. Throws on an
 * unknown id or a cyclic inheritance chain (cycles are also reported by
 * `validateNetClassHierarchy` before routing starts).
 */
export function resolveNetClass(id: string, rules: readonly RouteNetClassRule[]): RouteNetClassRule {
  const byId = new Map(rules.map((r) => [r.id, r]));
  const seen = new Set<string>();
  const chain: RouteNetClassRule[] = [];
  let current = byId.get(id);
  if (!current) throw new Error(`Unknown net class "${id}"`);
  while (current) {
    if (seen.has(current.id)) throw new Error(`Cyclic net-class inheritance involving "${current.id}"`);
    seen.add(current.id);
    chain.unshift(current);
    current = current.extends ? byId.get(current.extends) : undefined;
    if (current === undefined) {
      const head = chain[0];
      if (head?.extends) throw new Error(`Net class "${head.id}" extends missing class "${head.extends}"`);
      break;
    }
  }
  const merged: RouteNetClassRule = {
    id,
    traceWidthMm: 0.25,
    clearanceMm: 0.2,
    viaDrillMm: 0.3,
    viaPadMm: 0.6
  };
  for (const r of chain) {
    Object.assign(merged, {
      ...r,
      id,
      allowedLayers: r.allowedLayers ?? merged.allowedLayers
    });
  }
  return merged;
}

/** Detect duplicate ids, missing parents and inheritance cycles in net-class rules. */
export function validateNetClassHierarchy(rules: readonly RouteNetClassRule[]): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const r of rules) {
    if (!r.id) errors.push('Net class with empty id.');
    if (ids.has(r.id)) errors.push(`Duplicate net class id "${r.id}".`);
    ids.add(r.id);
    for (const key of ['traceWidthMm', 'clearanceMm', 'viaDrillMm', 'viaPadMm'] as const) {
      const v = r[key];
      if (!Number.isFinite(v) || v <= 0) errors.push(`Net class "${r.id}" has invalid ${key}=${v}.`);
    }
    if (r.viaPadMm < r.viaDrillMm) errors.push(`Net class "${r.id}" via pad (${r.viaPadMm}) smaller than drill (${r.viaDrillMm}).`);
  }
  for (const r of rules) {
    if (r.extends && !ids.has(r.extends)) errors.push(`Net class "${r.id}" extends missing class "${r.extends}".`);
  }
  // Cycle detection (DFS colouring).
  const byId = new Map(rules.map((r) => [r.id, r]));
  const state = new Map<string, 0 | 1 | 2>();
  const visit = (id: string): boolean => {
    const st = state.get(id) ?? 0;
    if (st === 1) return true;
    if (st === 2) return false;
    state.set(id, 1);
    const parent = byId.get(id)?.extends;
    if (parent && byId.has(parent) && visit(parent)) return true;
    state.set(id, 2);
    return false;
  };
  for (const r of rules) {
    if (visit(r.id)) {
      errors.push(`Cyclic net-class inheritance detected at "${r.id}".`);
      break;
    }
  }
  return { ok: errors.length === 0, errors };
}

export interface TrackLike {
  widthMm: number;
  layer?: CopperLayer;
  via?: { drillMm: number; padMm: number };
}

export interface ConstraintViolation {
  kind: 'width' | 'via-drill' | 'via-pad' | 'via-annular' | 'layer';
  detail: string;
}

/** Check a routed track/via against a resolved net-class rule. */
export function validateTrackAgainstNetClass(track: TrackLike, rule: RouteNetClassRule): ConstraintViolation[] {
  const out: ConstraintViolation[] = [];
  const width = finiteOr(track.widthMm, 0);
  if (width < rule.traceWidthMm - 0.005) {
    out.push({ kind: 'width', detail: `Trace width ${round(width, 3)} mm is below ${rule.id} class minimum ${rule.traceWidthMm} mm.` });
  }
  if (track.layer && rule.allowedLayers && !rule.allowedLayers.includes(track.layer)) {
    out.push({ kind: 'layer', detail: `Layer ${track.layer} is not allowed for net class ${rule.id}.` });
  }
  if (track.via) {
    const drill = finiteOr(track.via.drillMm, 0);
    const pad = finiteOr(track.via.padMm, 0);
    if (drill < rule.viaDrillMm - 0.005) out.push({ kind: 'via-drill', detail: `Via drill ${drill} mm below ${rule.id} minimum ${rule.viaDrillMm} mm.` });
    if (pad < rule.viaPadMm - 0.005) out.push({ kind: 'via-pad', detail: `Via pad ${pad} mm below ${rule.id} minimum ${rule.viaPadMm} mm.` });
    if (pad - drill < 0.1) out.push({ kind: 'via-annular', detail: `Via annular ring ${round(pad - drill, 3)} mm is below 0.1 mm.` });
  }
  return out;
}

// ---------------------------------------------------------------------------
// 2. Keepouts, board edge clearance, locked items
// ---------------------------------------------------------------------------

export interface RouteKeepout {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  layers?: readonly CopperLayer[];
  kind?: 'keepout' | 'hot-loop' | 'crystal' | 'component';
  reason?: string;
}

export interface PathPoint {
  x: number;
  y: number;
  layer?: CopperLayer;
}

/** Liang-Barsky test: does segment `s` intersect axis-aligned rect? */
export function segmentIntersectsRect(s: Segment, r: { x: number; y: number; w: number; h: number }): boolean {
  const xmin = r.x;
  const xmax = r.x + r.w;
  const ymin = r.y;
  const ymax = r.y + r.h;
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number): boolean => {
    if (Math.abs(p) < 1e-12) return q >= 0;
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  return clip(-dx, s.x1 - xmin) && clip(dx, xmax - s.x1) && clip(-dy, s.y1 - ymin) && clip(dy, ymax - s.y1);
}

export interface ObstacleViolation {
  kind: 'keepout' | 'board-edge' | 'locked';
  id: string;
  at: { x: number; y: number };
  detail: string;
}

function keepoutApplies(keepout: RouteKeepout, layer?: CopperLayer): boolean {
  if (!keepout.layers || keepout.layers.length === 0) return true;
  return layer === undefined || keepout.layers.includes(layer);
}

/**
 * Validate a routed path against keepout rectangles, board-edge clearance and
 * locked tracks/vias. Path points are polyline vertices (optionally per layer).
 */
export function checkPathObstacles(
  path: readonly PathPoint[],
  keepouts: readonly RouteKeepout[],
  opts?: {
    board?: { width: number; height: number; edgeClearanceMm?: number };
    locked?: readonly LockableItem[];
    clearanceMm?: number;
  }
): ObstacleViolation[] {
  const violations: ObstacleViolation[] = [];
  const clearance = Math.max(0, finiteOr(opts?.clearanceMm ?? 0.2, 0.2));
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    if (a === undefined || b === undefined) continue;
    const seg: Segment = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
    const layer = b.layer ?? a.layer;
    for (const k of keepouts) {
      if (!keepoutApplies(k, layer)) continue;
      if (segmentIntersectsRect(seg, k)) {
        violations.push({
          kind: 'keepout',
          id: k.id,
          at: { x: a.x, y: a.y },
          detail: `Path enters ${k.kind ?? 'keepout'} zone "${k.id}"${k.reason ? ` (${k.reason})` : ''} on ${layer ?? 'any layer'}.`
        });
      }
    }
    if (opts?.board) {
      const edge = Math.max(0, finiteOr(opts.board.edgeClearanceMm ?? clearance, clearance));
      const dist = minEdgeDistance(seg, opts.board);
      if (dist < edge) {
        violations.push({
          kind: 'board-edge',
          id: 'board-edge',
          at: { x: a.x, y: a.y },
          detail: `Path is ${round(dist, 2)} mm from the board edge (minimum ${edge} mm).`
        });
      }
    }
    if (opts?.locked) {
      for (const item of opts.locked) {
        if (item.layer && layer && item.layer !== layer) continue;
        const d = lockableDistance(item, seg);
        if (d === null) continue;
        if (d < clearance) {
          violations.push({
            kind: 'locked',
            id: item.id,
            at: { x: a.x, y: a.y },
            detail: `Path passes ${round(d, 2)} mm from locked ${item.owner} item "${item.id}" (clearance ${clearance} mm).`
          });
        }
      }
    }
  }
  return violations;
}

function minEdgeDistance(s: Segment, board: { width: number; height: number }): number {
  let min = Number.POSITIVE_INFINITY;
  for (let i = 0; i <= 32; i++) {
    const t = i / 32;
    const x = s.x1 + (s.x2 - s.x1) * t;
    const y = s.y1 + (s.y2 - s.y1) * t;
    min = Math.min(min, x, board.width - x, y, board.height - y);
  }
  return min;
}

export interface LockableItem {
  id: string;
  owner: 'user' | 'autorouter';
  locked?: boolean | undefined;
  layer?: CopperLayer;
  segment?: Segment;
  via?: { x: number; y: number; padMm: number };
}

/** User-owned or explicitly locked items may not be ripped up. */
export function canRipUpItem(item: LockableItem, opts?: { forceUnlockUserTracks?: boolean }): boolean {
  if (item.locked) return false;
  if (item.owner === 'user') return Boolean(opts?.forceUnlockUserTracks);
  return true;
}

function lockableDistance(item: LockableItem, seg: Segment): number | null {
  if (item.segment) return segmentToSegmentDistance(item.segment, seg);
  if (item.via) {
    const d = pointToSegmentDistance(item.via.x, item.via.y, seg);
    return Math.max(0, d - item.via.padMm / 2);
  }
  return null;
}

/**
 * Serialize a path for deterministic routing seeds: stable, locale-independent
 * and independent of input array order.
 */
export function deterministicPathKey(path: readonly Pt[]): string {
  return path.map((p) => `${round(p.x, 4)},${round(p.y, 4)}`).join(';');
}

// ---------------------------------------------------------------------------
// 3. Sensitive-area avoidance (switching hot loops, crystals)
// ---------------------------------------------------------------------------

export interface SensitiveArea extends RouteKeepout {
  kind: 'hot-loop' | 'crystal';
  allowNetIds?: readonly string[];
}

/**
 * Flag signal traces routed through switching-regulator hot loops or under
 * crystal oscillators. Nets explicitly listed in `allowNetIds` (e.g. the
 * crystal's own XTAL_IN/XTAL_OUT) are permitted.
 */
export function checkSensitiveAreaRouting(
  path: readonly PathPoint[],
  areas: readonly SensitiveArea[],
  netId?: string
): ObstacleViolation[] {
  const active = areas.filter((a) => !a.allowNetIds || !netId || !a.allowNetIds.includes(netId));
  return checkPathObstacles(path, active).filter((v) => v.kind === 'keepout').map((v) => ({
    ...v,
    detail: v.detail.replace(/hot-loop zone|crystal zone|keepout zone/, 'sensitive zone')
  }));
}

// ---------------------------------------------------------------------------
// 4. Class-to-class clearance matrix
// ---------------------------------------------------------------------------

export interface ClearanceClass {
  id: string;
  clearanceMm: number;
  maxVoltageV?: number;
}

export interface ClearanceOverride {
  a: string;
  b: string;
  minMm: number;
  reason?: string;
}

export interface ClearanceCell {
  minMm: number;
  source: 'class' | 'override' | 'creepage';
}

export interface ClearanceMatrix {
  classIds: string[];
  cells: Record<string, Record<string, ClearanceCell>>;
  warnings: string[];
}

/**
 * Build a symmetric class-to-class clearance matrix. Each pair uses the larger
 * of the two class clearances, is raised to the required creepage when the
 * voltage difference demands it, and may be explicitly overridden.
 */
export function buildClearanceMatrix(
  classes: readonly ClearanceClass[],
  overrides: readonly ClearanceOverride[] = [],
  opts?: { coated?: boolean; pollutionDegree?: 1 | 2 | 3 | 4 }
): ClearanceMatrix {
  const warnings: string[] = [];
  const ids = classes.map((c) => c.id);
  const cells: Record<string, Record<string, ClearanceCell>> = {};
  for (const a of classes) {
    cells[a.id] = {};
    for (const b of classes) {
      const pairClearance = Math.max(0, finiteOr(a.clearanceMm, 0), finiteOr(b.clearanceMm, 0));
      const dv = Math.abs((a.maxVoltageV ?? 0) - (b.maxVoltageV ?? 0));
      const creepage = dv > 0 ? creepageRequirementMm(dv, { coated: opts?.coated ?? false, pollutionDegree: opts?.pollutionDegree ?? 2 }).requiredMm : 0;
      const override = overrides.find((o) => (o.a === a.id && o.b === b.id) || (o.a === b.id && o.b === a.id));
      let cell: ClearanceCell;
      if (override) {
        if (override.minMm < creepage) warnings.push(`Override ${override.a}/${override.b} = ${override.minMm} mm is below required creepage ${creepage} mm.`);
        cell = { minMm: round(Math.max(0, finiteOr(override.minMm, pairClearance)), 3), source: 'override' };
      } else if (creepage > pairClearance) {
        cell = { minMm: round(creepage, 3), source: 'creepage' };
      } else {
        cell = { minMm: round(pairClearance, 3), source: 'class' };
      }
      const row = cells[a.id] ?? (cells[a.id] = {});
      row[b.id] = cell;
    }
  }
  return { classIds: ids, cells, warnings };
}

/** Required clearance between two classes from a matrix (max if asymmetric). */
export function requiredClearanceMm(matrix: ClearanceMatrix, a: string, b: string): number {
  const ab = matrix.cells[a]?.[b]?.minMm ?? 0;
  const ba = matrix.cells[b]?.[a]?.minMm ?? 0;
  return Math.max(ab, ba);
}

// ---------------------------------------------------------------------------
// 5. Clearance-rule sanity (impossible / contradictory rules)
// ---------------------------------------------------------------------------

export interface ClearanceRuleInput {
  a: string;
  b: string;
  minMm: number;
  maxMm?: number | undefined;
}

export interface ClearanceRuleValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
  normalized: ClearanceRuleInput[];
}

/**
 * Reject impossible or contradictory clearance rules before the autorouter
 * runs: negative/NaN values, min > max, clearance larger than the board,
 * self-clearance, and asymmetric duplicate pair definitions (normalized to the
 * strictest value with a warning).
 */
export function validateClearanceRules(
  rules: readonly ClearanceRuleInput[],
  opts?: { boardDiagonalMm?: number }
): ClearanceRuleValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const normalized: ClearanceRuleInput[] = [];
  const byPair = new Map<string, ClearanceRuleInput>();
  for (const r of rules) {
    if (!r.a || !r.b) {
      errors.push('Clearance rule with empty class name.');
      continue;
    }
    if (!Number.isFinite(r.minMm) || r.minMm < 0) {
      errors.push(`Clearance ${r.a}/${r.b} has invalid min ${r.minMm}.`);
      continue;
    }
    if (r.maxMm !== undefined && (!Number.isFinite(r.maxMm) || r.maxMm < r.minMm)) {
      errors.push(`Clearance ${r.a}/${r.b} has min ${r.minMm} > max ${r.maxMm}.`);
      continue;
    }
    if (r.a === r.b && r.minMm > 0) {
      errors.push(`Clearance rule ${r.a}/${r.b} is a self-pair with non-zero clearance.`);
      continue;
    }
    if (opts?.boardDiagonalMm !== undefined && r.minMm > opts.boardDiagonalMm) {
      errors.push(`Clearance ${r.a}/${r.b} = ${r.minMm} mm exceeds the board diagonal ${round(opts.boardDiagonalMm, 2)} mm (impossible).`);
      continue;
    }
    const key = [r.a, r.b].sort().join('|');
    const prev = byPair.get(key);
    if (prev) {
      warnings.push(`Duplicate clearance for ${key}: ${prev.minMm} vs ${r.minMm}; keeping the strictest ${Math.max(prev.minMm, r.minMm)} mm.`);
      byPair.set(key, { ...prev, minMm: Math.max(prev.minMm, r.minMm), maxMm: r.maxMm ?? prev.maxMm });
    } else {
      byPair.set(key, { ...r });
    }
  }
  normalized.push(...byPair.values());
  return { ok: errors.length === 0, errors, warnings, normalized };
}

// ---------------------------------------------------------------------------
// 6. Layer guards (single / 2-layer routing)
// ---------------------------------------------------------------------------

/** Copper layers enabled for a 2/4/6/8-layer stackup. */
export function stackupLayersFor(layerCount: 2 | 4 | 6 | 8): CopperLayer[] {
  const n = layerCount;
  const inner: CopperLayer[] = ['In1.Cu', 'In2.Cu', 'In3.Cu', 'In4.Cu', 'In5.Cu', 'In6.Cu'];
  return ['F.Cu', ...inner.slice(0, n - 2), 'B.Cu'];
}

/**
 * Guard a routing request against emitting a layer that is not part of the
 * enabled stackup (e.g. an inner-layer track on a 2-layer board).
 */
export function assertRoutableLayer(
  layer: CopperLayer,
  layerCount: 2 | 4 | 6 | 8,
  opts?: { allowBlindBuriedVias?: boolean }
): { ok: boolean; error?: string } {
  const allowed = stackupLayersFor(layerCount);
  if (allowed.includes(layer)) return { ok: true };
  void opts;
  return { ok: false, error: `Layer ${layer} is not enabled in a ${layerCount}-layer stackup (allowed: ${allowed.join(', ')}).` };
}

// ---------------------------------------------------------------------------
// 7. Interactive clearance halo + length/impedance tooltip
// ---------------------------------------------------------------------------

export interface HaloObstacle {
  id: string;
  netId: string;
  classId?: string;
  layer?: CopperLayer;
  segment: Segment;
}

export interface RouteHud {
  haloRadiusMm: number;
  requiredClearanceMm: number;
  nearestObstacleMm: number | null;
  nearestObstacleId: string | null;
  status: 'clear' | 'warn' | 'violation';
  lengthMm: number;
  impedanceOhm: number | null;
  tooltip: string;
}

/**
 * Real-time routing HUD model: clearance halo radius, nearest-obstacle status,
 * routed length so far and optional impedance tooltip.
 */
export function computeRouteHud(
  cursor: { x: number; y: number; layer?: CopperLayer },
  pathSoFar: readonly Pt[],
  obstacles: readonly HaloObstacle[],
  rule: RouteNetClassRule,
  opts?: { matrix?: ClearanceMatrix; impedanceOhm?: number; warnFactor?: number }
): RouteHud {
  const warnFactor = Math.max(1, finiteOr(opts?.warnFactor ?? 1.5, 1.5));
  let nearest = Number.POSITIVE_INFINITY;
  let nearestId: string | null = null;
  let required = Math.max(0, finiteOr(rule.clearanceMm, 0.2));
  for (const obs of obstacles) {
    if (cursor.layer && obs.layer && obs.layer !== cursor.layer) continue;
    if (obs.netId === rule.id) continue;
    const d = pointToSegmentDistance(cursor.x, cursor.y, obs.segment);
    const pairReq = opts?.matrix && obs.classId ? requiredClearanceMm(opts.matrix, rule.id, obs.classId) : required;
    if (pairReq > required) required = pairReq;
    if (d < nearest) {
      nearest = d;
      nearestId = obs.id;
    }
  }
  const nearestMm = Number.isFinite(nearest) ? round(nearest, 3) : null;
  const status: RouteHud['status'] = nearestMm === null ? 'clear' : nearestMm < required ? 'violation' : nearestMm < required * warnFactor ? 'warn' : 'clear';
  let length = 0;
  for (let i = 1; i < pathSoFar.length; i++) {
    const cur = pathSoFar[i];
    const prev = pathSoFar[i - 1];
    if (cur === undefined || prev === undefined) continue;
    length += Math.hypot(cur.x - prev.x, cur.y - prev.y);
  }
  if (pathSoFar.length > 0) {
    const last = pathSoFar[pathSoFar.length - 1];
    if (last !== undefined) length += Math.hypot(cursor.x - last.x, cursor.y - last.y);
  }
  const impedance = opts?.impedanceOhm ?? null;
  return {
    haloRadiusMm: round(required, 3),
    requiredClearanceMm: round(required, 3),
    nearestObstacleMm: nearestMm,
    nearestObstacleId: nearestId,
    status,
    lengthMm: round(length, 3),
    impedanceOhm: impedance,
    tooltip: `L=${round(length, 2)} mm${impedance !== null ? ` · Z0=${round(impedance, 1)} Ω` : ''} · clearance ${round(required, 2)} mm${nearestMm !== null ? ` · nearest ${round(nearestMm, 2)} mm` : ''}`
  };
}

// ---------------------------------------------------------------------------
// 8. Net-class assignment audit
// ---------------------------------------------------------------------------

const CLASS_HINTS: ReadonlyArray<{ id: string; pattern: RegExp }> = [
  { id: 'high-voltage', pattern: /^(AC_|MAINS|HV_|LINE|NEUTRAL)/ },
  { id: 'diff-pair', pattern: /(^|_)(D[PM]|USB|CAN_[HL]|TX[PN]|RX[PN]|_P$|_N$)/ },
  { id: 'high-speed', pattern: /(CLK|SCK|SCLK|MCLK|XTAL|SDIO)/ },
  { id: 'power', pattern: /(^|_)(VCC|VDD|5V|3V3|3\.3V|12V|VBAT|VIN|GND|AGND|DGND|PGND)/ },
  { id: 'analog', pattern: /(^|_)(ADC|AIN|A\d+|SENSE|VREF|TEMP|LDR)/ }
];

export interface NetClassAuditEntry {
  netName: string;
  assignedClassId: string;
  confidence: 'high' | 'medium' | 'low';
  ambiguous: boolean;
  matches: string[];
  reason: string;
}

export interface NetClassAudit {
  entries: NetClassAuditEntry[];
  ambiguousCount: number;
  lowConfidenceCount: number;
  summary: string;
}

/**
 * Audit automatic net-class assignment: flag names matching several class
 * hints (e.g. `USB_VCC`), unlisted voltage tokens (`48V`) and bare HV tokens
 * that `classifyNetName` misses.
 */
export function auditNetClassAssignments(
  netNames: readonly string[],
  classify: (name: string) => NetClassRule = classifyNetName
): NetClassAudit {
  const entries = netNames.map((name): NetClassAuditEntry => {
    const u = name.toUpperCase().trim();
    const matches = CLASS_HINTS.filter((h) => h.pattern.test(u)).map((h) => h.id);
    const assigned = classify(name).id;
    let ambiguous = matches.length > 1;
    let reason = matches.length > 0 ? `matches ${matches.join(', ')}` : 'no class hint';
    if (assigned === 'default') {
      const voltageToken = /(^|_)(\d+(?:\.\d+)?V)(_|$)/.exec(u);
      const voltageLabel = voltageToken?.[2] ?? '';
      const knownVoltages = new Set(['5V', '3V3', '12V']);
      if (voltageToken && !knownVoltages.has(voltageLabel)) {
        ambiguous = true;
        reason += `; unlisted voltage token ${voltageLabel}`;
      }
      if (/(^|_)(HV|HIGH_VOLTAGE|MAINS)(_|$)/.test(u) && !matches.includes('high-voltage')) {
        ambiguous = true;
        reason += '; bare HV token not matched by classifier';
      }
    }
    const generic = /^(NET-\(|N\$|UNCONNECTED|PAD)/i.test(u) || /^[A-Z]+\d+$/.test(u);
    let confidence: NetClassAuditEntry['confidence'];
    if (ambiguous) confidence = 'low';
    else if (matches.length === 1) confidence = 'high';
    else confidence = generic ? 'high' : 'medium';
    return { netName: name, assignedClassId: assigned, confidence, ambiguous, matches, reason };
  });
  const ambiguousCount = entries.filter((e) => e.ambiguous).length;
  const lowConfidenceCount = entries.filter((e) => e.confidence === 'low').length;
  return {
    entries,
    ambiguousCount,
    lowConfidenceCount,
    summary: `${entries.length} net(s) audited: ${ambiguousCount} ambiguous, ${lowConfidenceCount} low confidence.`
  };
}

// ---------------------------------------------------------------------------
// 9. Custom net-class rules: precedence + project persistence
// ---------------------------------------------------------------------------

export interface CustomNetClassRule {
  id: string;
  pattern: string;
  classId: string;
  priority?: number;
  enabled?: boolean;
}

/** Default regex classification, overridden by the highest-priority matching custom rule. */
export function resolveNetClassWithOverrides(
  netName: string,
  customRules: readonly CustomNetClassRule[],
  defaults: readonly NetClassRule[] = DEFAULT_NET_CLASSES
): { classId: string; source: 'custom' | 'default'; ruleId?: string; errors: string[] } {
  const errors: string[] = [];
  const validIds = new Set(defaults.map((d) => d.id));
  const candidates = customRules
    .map((r, index) => ({ r, index }))
    .filter(({ r }) => r.enabled !== false)
    .sort((a, b) => (b.r.priority ?? 0) - (a.r.priority ?? 0) || a.index - b.index);
  for (const { r } of candidates) {
    if (!validIds.has(r.classId)) {
      errors.push(`Rule "${r.id}" targets unknown class "${r.classId}".`);
      continue;
    }
    let re: RegExp;
    try {
      re = new RegExp(r.pattern, 'i');
    } catch {
      errors.push(`Rule "${r.id}" has invalid pattern "${r.pattern}".`);
      continue;
    }
    if (re.test(netName)) return { classId: r.classId, source: 'custom', ruleId: r.id, errors };
  }
  return { classId: classifyNetName(netName).id, source: 'default', errors };
}

/** Serialize custom rules for storage in a project file (stable key order). */
export function serializeNetClassRules(rules: readonly CustomNetClassRule[]): string {
  return JSON.stringify(
    rules.map((r) => ({
      id: r.id,
      pattern: r.pattern,
      classId: r.classId,
      priority: r.priority ?? 0,
      enabled: r.enabled !== false
    })),
    null,
    2
  );
}

/** Parse custom rules from a project file, reporting malformed entries. */
export function deserializeNetClassRules(json: string): { rules: CustomNetClassRule[]; errors: string[] } {
  const errors: string[] = [];
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { rules: [], errors: ['Invalid JSON for net-class rules.'] };
  }
  if (!Array.isArray(raw)) return { rules: [], errors: ['Net-class rules must be a JSON array.'] };
  const rules: CustomNetClassRule[] = [];
  raw.forEach((entry, i) => {
    if (!entry || typeof entry !== 'object') {
      errors.push(`Entry ${i} is not an object.`);
      return;
    }
    const e = entry as Record<string, unknown>;
    if (typeof e.id !== 'string' || typeof e.pattern !== 'string' || typeof e.classId !== 'string') {
      errors.push(`Entry ${i} is missing id/pattern/classId.`);
      return;
    }
    rules.push({
      id: e.id,
      pattern: e.pattern,
      classId: e.classId,
      priority: typeof e.priority === 'number' && Number.isFinite(e.priority) ? e.priority : 0,
      enabled: e.enabled !== false
    });
  });
  return { rules, errors };
}
