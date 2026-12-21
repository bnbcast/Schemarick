/* PCB DRC board model, geometric checks and incremental runner for Schemarick Studio.
 * Pure TypeScript; pairs with drc-rules.ts (rule registry / IPC tables), drc-bvh.ts
 * (broad phase), drc-waivers.ts (waiver workflow) and drc-report.ts (exports).
 */
import {
  aabbDistance, aabbExpand, aabbFromCenter, aabbOverlap, clamp, distancePointToSegment, finiteOr, pointInAabb,
  polylineAabb, polylineLength, polylineSegments, roundMm, segmentDistance,
  stableHash, type Aabb2, type Point2
} from './drc-util.ts';
import {
  getDrcRule, groupViolationsBySeverity, ipc2221SpacingMm, resolveFabProfile, validatePowerTraceWidth,
  type DrcRuleCategory, type DrcSeverity, type FabCapabilityProfile, type SeverityGroup
} from './drc-rules.ts';
import { Bvh2, type BvhItem } from './drc-bvh.ts';
import type { DrcWaiver } from './drc-contracts.ts';
import { runCooperativeSteps, type CooperativeRunStats } from './perf-utils.ts';

// ---------------------------------------------------------------------------
// Board model
// ---------------------------------------------------------------------------
export type CopperLayer = string; // 'top' | 'bottom' | 'inner1' | ...

export interface DrcPad {
  id: string;
  ref: string;
  pin: string;
  net: string;
  layer: CopperLayer;
  x: number;
  y: number;
  widthMm: number;
  heightMm: number;
  shape?: 'rect' | 'circle' | 'oval';
  smd: boolean;
  drillMm?: number;
  plated?: boolean;
  pasteAperture?: boolean;
  pasteWidthMm?: number;
  pasteHeightMm?: number;
  rotationDeg?: number;
  teardrop?: boolean;
  connectedToPlane?: boolean;
  impedanceTargetOhm?: number;
}

export interface DrcTrack {
  id: string;
  net: string;
  layer: CopperLayer;
  widthMm: number;
  points: Point2[];
  currentA?: number;
  controlledImpedanceOhm?: number;
}

export interface DrcVia {
  id: string;
  net: string;
  x: number;
  y: number;
  drillMm: number;
  padMm: number;
  fromLayer: CopperLayer;
  toLayer: CopperLayer;
  plated?: boolean;
  capped?: boolean;
  resinFilled?: boolean;
  teardrop?: boolean;
  tented?: boolean;
}

export interface DrcHole {
  id: string;
  x: number;
  y: number;
  drillMm: number;
  plated: boolean;
  net?: string;
  ref?: string;
}

export interface DrcComponent {
  ref: string;
  x: number;
  y: number;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  courtyardMarginMm?: number;
  finePitchMm?: number;
  hasBga?: boolean;
  twoPadPassive?: boolean;
  orientationDeg?: number;
  packageType?: 'smd' | 'tht' | 'mixed';
}

export interface DrcPour {
  id: string;
  net: string;
  layer: CopperLayer;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface DrcThermal {
  id: string;
  padId: string;
  net: string;
  spokes: number;
}

export interface DrcAirwire {
  id: string;
  netA: string;
  netB: string;
  from: Point2;
  to: Point2;
}

export interface DrcEdgeSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'routed' | 'vscore';
}

export interface DrcSilk {
  id: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface DrcFiducial {
  id: string;
  x: number;
  y: number;
  diameterMm: number;
  layer: 'top' | 'bottom';
}

export interface DrcTestPoint {
  id: string;
  net: string;
  x: number;
  y: number;
  diameterMm: number;
  accessible: boolean;
}

export interface DrcMountingHole {
  id: string;
  x: number;
  y: number;
  holeDiameterMm: number;
  headDiameterMm: number;
  washerDiameterMm: number;
  plated: boolean;
  net?: string;
}

export interface DrcImpedanceNote {
  net: string;
  targetOhm: number;
  widthMm: number;
  layer: string;
  referencePlane: string;
}

export interface DrcBoardInput {
  widthMm: number;
  heightMm: number;
  thicknessMm?: number;
  pads?: DrcPad[];
  tracks?: DrcTrack[];
  vias?: DrcVia[];
  holes?: DrcHole[];
  components?: DrcComponent[];
  pours?: DrcPour[];
  thermals?: DrcThermal[];
  airwires?: DrcAirwire[];
  edgeSegments?: DrcEdgeSegment[];
  silkscreen?: DrcSilk[];
  fiducials?: DrcFiducial[];
  testPoints?: DrcTestPoint[];
  mountingHoles?: DrcMountingHole[];
  maskExpansionMm?: number;
  enclosureHeightMm?: number;
  impedanceNotes?: DrcImpedanceNote[];
  netClearanceMm?: Record<string, number>;
  netVoltagesV?: Record<string, number>;
  altitudeM?: number;
  conformalCoating?: boolean;
}

export interface DrcBoard {
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  pads: DrcPad[];
  tracks: DrcTrack[];
  vias: DrcVia[];
  holes: DrcHole[];
  components: DrcComponent[];
  pours: DrcPour[];
  thermals: DrcThermal[];
  airwires: DrcAirwire[];
  edgeSegments: DrcEdgeSegment[];
  silkscreen: DrcSilk[];
  fiducials: DrcFiducial[];
  testPoints: DrcTestPoint[];
  mountingHoles: DrcMountingHole[];
  maskExpansionMm: number;
  enclosureHeightMm?: number;
  impedanceNotes: DrcImpedanceNote[];
  netClearanceMm: Record<string, number>;
  netVoltagesV: Record<string, number>;
  altitudeM: number;
  conformalCoating: boolean;
}

function rectEdges(board: { widthMm: number; heightMm: number }): DrcEdgeSegment[] {
  const w = board.widthMm;
  const h = board.heightMm;
  return [
    { x1: 0, y1: 0, x2: w, y2: 0, kind: 'routed' },
    { x1: w, y1: 0, x2: w, y2: h, kind: 'routed' },
    { x1: w, y1: h, x2: 0, y2: h, kind: 'routed' },
    { x1: 0, y1: h, x2: 0, y2: 0, kind: 'routed' }
  ];
}

export function normalizeDrcBoard(input: DrcBoardInput): DrcBoard {
  if (!Number.isFinite(input.widthMm) || input.widthMm <= 0) throw new TypeError('Board widthMm must be positive');
  if (!Number.isFinite(input.heightMm) || input.heightMm <= 0) throw new TypeError('Board heightMm must be positive');
  const thicknessMm = Math.max(0.1, finiteOr(input.thicknessMm, 1.6));
  return {
    widthMm: input.widthMm,
    heightMm: input.heightMm,
    thicknessMm,
    pads: input.pads ?? [],
    tracks: input.tracks ?? [],
    vias: input.vias ?? [],
    holes: input.holes ?? [],
    components: input.components ?? [],
    pours: input.pours ?? [],
    thermals: input.thermals ?? [],
    airwires: input.airwires ?? [],
    edgeSegments: input.edgeSegments && input.edgeSegments.length > 0 ? input.edgeSegments : rectEdges(input),
    silkscreen: input.silkscreen ?? [],
    fiducials: input.fiducials ?? [],
    testPoints: input.testPoints ?? [],
    mountingHoles: input.mountingHoles ?? [],
    maskExpansionMm: Math.max(0, finiteOr(input.maskExpansionMm, 0.05)),
    ...(input.enclosureHeightMm !== undefined ? { enclosureHeightMm: input.enclosureHeightMm } : {}),
    impedanceNotes: input.impedanceNotes ?? [],
    netClearanceMm: input.netClearanceMm ?? {},
    netVoltagesV: input.netVoltagesV ?? {},
    altitudeM: Math.max(0, finiteOr(input.altitudeM, 0)),
    conformalCoating: input.conformalCoating ?? false
  };
}

export function boardFingerprint(board: DrcBoard): string {
  return stableHash(JSON.stringify(board));
}

// ---------------------------------------------------------------------------
// Violations
// ---------------------------------------------------------------------------
export interface DrcViolation {
  id: string;
  ruleId: string;
  severity: DrcSeverity;
  category: DrcRuleCategory;
  message: string;
  layer?: string;
  x: number;
  y: number;
  itemA?: string;
  itemB?: string;
  nets: string[];
  actualMm?: number;
  requiredMm?: number;
  fingerprint: string;
}

export interface DrcViolationInput {
  ruleId: string;
  message: string;
  x: number;
  y: number;
  layer?: string;
  itemA?: string | undefined;
  itemB?: string;
  nets?: string[];
  actualMm?: number;
  requiredMm?: number;
}

export function makeViolation(input: DrcViolationInput): DrcViolation {
  const rule = getDrcRule(input.ruleId);
  const nets = [...(input.nets ?? [])].sort();
  const fingerprint = stableHash([
    rule.id,
    input.itemA ?? '',
    input.itemB ?? '',
    input.layer ?? '',
    roundMm(input.x, 3).toFixed(3),
    roundMm(input.y, 3).toFixed(3),
    nets.join('+'),
    input.requiredMm !== undefined ? roundMm(input.requiredMm, 3).toFixed(3) : ''
  ].join('|'));
  return {
    id: `${rule.id}-${fingerprint.slice(0, 8)}`,
    ruleId: rule.id,
    severity: rule.severity,
    category: rule.category,
    message: input.message,
    ...(input.layer !== undefined ? { layer: input.layer } : {}),
    x: roundMm(input.x, 4),
    y: roundMm(input.y, 4),
    ...(input.itemA !== undefined ? { itemA: input.itemA } : {}),
    ...(input.itemB !== undefined ? { itemB: input.itemB } : {}),
    nets,
    ...(input.actualMm !== undefined ? { actualMm: roundMm(input.actualMm, 4) } : {}),
    ...(input.requiredMm !== undefined ? { requiredMm: roundMm(input.requiredMm, 4) } : {}),
    fingerprint
  };
}

function dedupeViolations(violations: ReadonlyArray<DrcViolation>): DrcViolation[] {
  const seen = new Map<string, DrcViolation>();
  for (const v of violations) if (!seen.has(v.id)) seen.set(v.id, v);
  return [...seen.values()];
}

// ---------------------------------------------------------------------------
// Copper abstraction & shape distances
// ---------------------------------------------------------------------------
type CopperShape =
  | { kind: 'rect'; box: Aabb2 }
  | { kind: 'circle'; x: number; y: number; radius: number }
  | { kind: 'polyline'; points: Point2[]; widthMm: number };

interface CopperItem {
  id: string;
  net: string;
  layers: CopperLayer[];
  itemKind: 'pad' | 'track' | 'via' | 'pour';
  shape: CopperShape;
  box: Aabb2;
}

function shapeBox(shape: CopperShape): Aabb2 {
  if (shape.kind === 'rect') return shape.box;
  if (shape.kind === 'circle') return aabbFromCenter(shape.x, shape.y, shape.radius * 2, shape.radius * 2);
  return polylineAabb(shape.points, shape.widthMm);
}

function pointRectDistance(p: Point2, box: Aabb2): number {
  const dx = Math.max(box.minX - p.x, 0, p.x - box.maxX);
  const dy = Math.max(box.minY - p.y, 0, p.y - box.maxY);
  return Math.hypot(dx, dy);
}

function segmentRectDistance(a: Point2, b: Point2, box: Aabb2): number {
  if (pointInAabb(a, box) || pointInAabb(b, box)) return 0;
  const corners: Point2[] = [
    { x: box.minX, y: box.minY }, { x: box.maxX, y: box.minY },
    { x: box.maxX, y: box.maxY }, { x: box.minX, y: box.maxY }
  ];
  let best = Infinity;
  for (let i = 0; i < corners.length; i++) {
    const c0 = corners[i];
    const c1 = corners[(i + 1) % corners.length];
    if (c0 === undefined || c1 === undefined) continue;
    best = Math.min(best, segmentDistance(a, b, c0, c1));
  }
  return best;
}

function shapeDistance(a: CopperShape, b: CopperShape): number {
  let d: number;
  if (a.kind === 'rect' && b.kind === 'rect') {
    d = aabbDistance(a.box, b.box);
  } else if (a.kind === 'circle' && b.kind === 'circle') {
    d = Math.hypot(a.x - b.x, a.y - b.y) - a.radius - b.radius;
  } else if (a.kind === 'circle' && b.kind === 'rect') {
    d = pointRectDistance(a, b.box) - a.radius;
  } else if (a.kind === 'rect' && b.kind === 'circle') {
    d = pointRectDistance(b, a.box) - b.radius;
  } else if (a.kind === 'polyline' && b.kind === 'polyline') {
    d = Infinity;
    for (const [a1, a2] of polylineSegments(a.points)) {
      for (const [b1, b2] of polylineSegments(b.points)) d = Math.min(d, segmentDistance(a1, a2, b1, b2));
    }
    d -= (a.widthMm + b.widthMm) / 2;
  } else if (a.kind === 'polyline' && b.kind === 'rect') {
    d = Infinity;
    for (const [p1, p2] of polylineSegments(a.points)) d = Math.min(d, segmentRectDistance(p1, p2, b.box));
    d -= a.widthMm / 2;
  } else if (a.kind === 'rect' && b.kind === 'polyline') {
    d = shapeDistance(b, a);
  } else if (a.kind === 'polyline' && b.kind === 'circle') {
    d = Infinity;
    for (const [p1, p2] of polylineSegments(a.points)) d = Math.min(d, distancePointToSegment(b, p1, p2));
    d -= b.radius + a.widthMm / 2;
  } else if (a.kind === 'circle' && b.kind === 'polyline') {
    d = shapeDistance(b, a);
  } else {
    d = 0;
  }
  return Math.max(0, d);
}

function viaLayers(via: DrcVia): CopperLayer[] {
  if (via.fromLayer === via.toLayer) return [via.fromLayer];
  const isThrough = (via.fromLayer === 'top' && via.toLayer === 'bottom') || (via.fromLayer === 'bottom' && via.toLayer === 'top');
  if (isThrough) return ['top', 'bottom'];
  return [via.fromLayer, via.toLayer];
}

function buildCopperItems(board: DrcBoard): CopperItem[] {
  const items: CopperItem[] = [];
  for (const pad of board.pads) {
    const shape: CopperShape = pad.shape === 'circle'
      ? { kind: 'circle', x: pad.x, y: pad.y, radius: Math.min(pad.widthMm, pad.heightMm) / 2 }
      : { kind: 'rect', box: aabbFromCenter(pad.x, pad.y, pad.widthMm, pad.heightMm) };
    items.push({ id: pad.id, net: pad.net, layers: [pad.layer], itemKind: 'pad', shape, box: shapeBox(shape) });
  }
  for (const track of board.tracks) {
    if (track.points.length < 2) continue;
    const shape: CopperShape = { kind: 'polyline', points: track.points, widthMm: track.widthMm };
    items.push({ id: track.id, net: track.net, layers: [track.layer], itemKind: 'track', shape, box: shapeBox(shape) });
  }
  for (const via of board.vias) {
    const shape: CopperShape = { kind: 'circle', x: via.x, y: via.y, radius: via.padMm / 2 };
    items.push({ id: via.id, net: via.net, layers: viaLayers(via), itemKind: 'via', shape, box: shapeBox(shape) });
  }
  for (const pour of board.pours) {
    const shape: CopperShape = { kind: 'rect', box: { minX: pour.minX, minY: pour.minY, maxX: pour.maxX, maxY: pour.maxY } };
    items.push({ id: pour.id, net: pour.net, layers: [pour.layer], itemKind: 'pour', shape, box: shapeBox(shape) });
  }
  return items;
}

function itemPairBox(a: CopperItem, b: CopperItem): Aabb2 {
  return {
    minX: Math.min(a.box.minX, b.box.minX),
    minY: Math.min(a.box.minY, b.box.minY),
    maxX: Math.max(a.box.maxX, b.box.maxX),
    maxY: Math.max(a.box.maxY, b.box.maxY)
  };
}

function regionAllows(region: Aabb2 | undefined, box: Aabb2): boolean {
  return !region || aabbOverlap(box, region);
}

function edgeDistance(shape: CopperShape, edge: DrcEdgeSegment): number {
  const a: Point2 = { x: edge.x1, y: edge.y1 };
  const b: Point2 = { x: edge.x2, y: edge.y2 };
  if (shape.kind === 'rect') return segmentRectDistance(a, b, shape.box);
  if (shape.kind === 'circle') return Math.max(0, segmentDistance(a, b, { x: shape.x, y: shape.y }, { x: shape.x, y: shape.y }) - shape.radius);
  let best = Infinity;
  for (const [p1, p2] of polylineSegments(shape.points)) best = Math.min(best, segmentDistance(p1, p2, a, b));
  return Math.max(0, best - shape.widthMm / 2);
}

// ---------------------------------------------------------------------------
// Individual checks
// ---------------------------------------------------------------------------
export interface DrcCheckStats {
  itemsChecked: number;
}

export interface ClearanceOptions {
  region?: Aabb2;
  netVoltagesV?: Record<string, number>;
  stats?: DrcCheckStats;
}

export function checkCopperClearance(board: DrcBoard, profile: FabCapabilityProfile, options: ClearanceOptions = {}): DrcViolation[] {
  const violations: DrcViolation[] = [];
  const items = buildCopperItems(board);
  const byLayer = new Map<CopperLayer, CopperItem[]>();
  for (const item of items) {
    for (const layer of item.layers) {
      const list = byLayer.get(layer) ?? [];
      list.push(item);
      byLayer.set(layer, list);
    }
  }
  const voltages = { ...board.netVoltagesV, ...(options.netVoltagesV ?? {}) };
  const maxMargin = Math.max(profile.minSpacingMm, profile.minPadToPadMm, 2.5);
  if (options.stats) {
    options.stats.itemsChecked += options.region
      ? items.filter((item) => aabbOverlap(item.box, aabbExpand(options.region as Aabb2, maxMargin))).length
      : items.length;
  }
  const seen = new Set<string>();
  for (const [layer, layerItems] of byLayer) {
    const scoped = options.region
      ? layerItems.filter((item) => aabbOverlap(item.box, aabbExpand(options.region as Aabb2, maxMargin)))
      : layerItems;
    const bvh = Bvh2.build(scoped.map((item): BvhItem => ({ id: item.id, ...item.box })));
    const byId = new Map(scoped.map((item) => [item.id, item]));
    for (const item of scoped) {
      for (const hit of bvh.query(item.box, maxMargin)) {
        if (hit.id <= item.id) continue;
        const other = byId.get(hit.id);
        if (!other || other.net === item.net) continue;
        const pairKey = `${item.id}|${other.id}`;
        if (seen.has(pairKey)) continue;
        seen.add(pairKey);
        const pairBox = itemPairBox(item, other);
        if (!regionAllows(options.region, pairBox)) continue;
        const distance = shapeDistance(item.shape, other.shape);
        if (distance <= 1e-6) continue; // shorts are reported by checkShorts
        const kindRule = item.itemKind === 'pad' && other.itemKind === 'pad'
          ? 'DRC-CLR-001'
          : item.itemKind === 'track' && other.itemKind === 'track'
            ? 'DRC-CLR-002'
            : 'DRC-CLR-003';
        const baseRequired = item.itemKind === 'pad' || other.itemKind === 'pad'
          ? Math.max(profile.minSpacingMm, profile.minPadToPadMm, profile.minPadToTraceMm)
          : profile.minSpacingMm;
        const netRequired = Math.max(board.netClearanceMm[item.net] ?? 0, board.netClearanceMm[other.net] ?? 0);
        let required = Math.max(baseRequired, netRequired);
        let ruleId = kindRule;
        const va = voltages[item.net];
        const vb = voltages[other.net];
        if (va !== undefined && vb !== undefined) {
          const hvRequired = ipc2221SpacingMm({
            peakVoltageV: Math.abs(va - vb),
            altitudeM: board.altitudeM,
            coated: board.conformalCoating,
            internal: layer !== 'top' && layer !== 'bottom'
          });
          if (hvRequired > required) {
            required = hvRequired;
            ruleId = 'DRC-CLR-005';
          }
        }
        if (distance + 1e-9 < required) {
          violations.push(makeViolation({
            ruleId,
            message: `${item.itemKind} ${item.id} (${item.net}) to ${other.itemKind} ${other.id} (${other.net}) on ${layer}: ${roundMm(distance, 3)} mm < ${roundMm(required, 3)} mm`,
            x: (pairBox.minX + pairBox.maxX) / 2,
            y: (pairBox.minY + pairBox.maxY) / 2,
            layer,
            itemA: item.id,
            itemB: other.id,
            nets: [item.net, other.net],
            actualMm: distance,
            requiredMm: required
          }));
        }
      }
    }
  }
  return violations;
}

export function checkMinTraceWidth(board: DrcBoard, profile: FabCapabilityProfile): DrcViolation[] {
  const out: DrcViolation[] = [];
  for (const track of board.tracks) {
    if (track.widthMm + 1e-9 < profile.minTraceWidthMm) {
      const mid = track.points[Math.floor(track.points.length / 2)] ?? { x: 0, y: 0 };
      out.push(makeViolation({
        ruleId: 'DRC-MFG-001',
        message: `Track ${track.id} (${track.net}) is ${roundMm(track.widthMm, 3)} mm wide; fab minimum is ${profile.minTraceWidthMm} mm`,
        x: mid.x, y: mid.y, layer: track.layer, itemA: track.id, nets: [track.net],
        actualMm: track.widthMm, requiredMm: profile.minTraceWidthMm
      }));
    }
  }
  return out;
}

export function checkMinDrill(board: DrcBoard, profile: FabCapabilityProfile): DrcViolation[] {
  const out: DrcViolation[] = [];
  const drills: Array<{ id: string; x: number; y: number; drillMm: number; net?: string | undefined }> = [
    ...board.holes.map((h) => ({ id: h.id, x: h.x, y: h.y, drillMm: h.drillMm, net: h.net })),
    ...board.vias.map((v) => ({ id: v.id, x: v.x, y: v.y, drillMm: v.drillMm, net: v.net })),
    ...board.pads.filter((p) => p.drillMm !== undefined).map((p) => ({ id: p.id, x: p.x, y: p.y, drillMm: p.drillMm as number, net: p.net }))
  ];
  for (const d of drills) {
    if (d.drillMm + 1e-9 < profile.minDrillMm) {
      out.push(makeViolation({
        ruleId: 'DRC-MFG-002',
        message: `Drill ${d.id} is ${roundMm(d.drillMm, 3)} mm; fab minimum is ${profile.minDrillMm} mm`,
        x: d.x, y: d.y, itemA: d.id, nets: d.net ? [d.net] : [],
        actualMm: d.drillMm, requiredMm: profile.minDrillMm
      }));
    }
  }
  return out;
}

export function checkAnnularRing(board: DrcBoard, profile: FabCapabilityProfile): DrcViolation[] {
  const out: DrcViolation[] = [];
  const entries: Array<{ id: string; x: number; y: number; padMm: number; drillMm: number; net: string; teardrop?: boolean }> = [];
  for (const via of board.vias) entries.push({ id: via.id, x: via.x, y: via.y, padMm: via.padMm, drillMm: via.drillMm, net: via.net, ...(via.teardrop !== undefined ? { teardrop: via.teardrop } : {}) });
  for (const pad of board.pads) {
    if (pad.drillMm !== undefined) entries.push({ id: pad.id, x: pad.x, y: pad.y, padMm: Math.min(pad.widthMm, pad.heightMm), drillMm: pad.drillMm, net: pad.net, ...(pad.teardrop !== undefined ? { teardrop: pad.teardrop } : {}) });
  }
  for (const e of entries) {
    const ring = Math.max(0, (e.padMm - e.drillMm) / 2);
    const class3 = profile.ipcClass === 3;
    const target = class3 ? (e.teardrop ? 0.05 : 0.125) : profile.minAnnularRingMm;
    if (ring + 1e-9 < target) {
      out.push(makeViolation({
        ruleId: 'DRC-MFG-003',
        message: `Annular ring on ${e.id} is ${roundMm(ring, 3)} mm; ${class3 ? 'IPC Class 3 target' : 'fab/IPC Class 2 minimum'} is ${target} mm${e.teardrop ? ' (teardrop exempt)' : ''}`,
        x: e.x, y: e.y, itemA: e.id, nets: [e.net], actualMm: ring, requiredMm: target
      }));
    }
  }
  return out;
}

export function checkHoleToHole(board: DrcBoard, profile: FabCapabilityProfile): DrcViolation[] {
  const holes: Array<{ id: string; x: number; y: number; r: number; net?: string }> = [
    ...board.holes.map((h) => ({ id: h.id, x: h.x, y: h.y, r: h.drillMm / 2, ...(h.net !== undefined ? { net: h.net } : {}) })),
    ...board.vias.map((v) => ({ id: v.id, x: v.x, y: v.y, r: v.drillMm / 2, net: v.net })),
    ...board.pads.filter((p) => p.drillMm !== undefined).map((p) => ({ id: p.id, x: p.x, y: p.y, r: (p.drillMm as number) / 2, net: p.net }))
  ];
  const out: DrcViolation[] = [];
  for (let i = 0; i < holes.length; i++) {
    for (let j = i + 1; j < holes.length; j++) {
      const a = holes[i];
      const b = holes[j];
      if (a === undefined || b === undefined) continue;
      const gap = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
      const sameNet = a.net !== undefined && a.net === b.net;
      const required = sameNet ? profile.minHoleToHoleSameNetMm : profile.minHoleToHoleDifferentNetMm;
      if (gap + 1e-9 < required) {
        out.push(makeViolation({
          ruleId: 'DRC-MFG-004',
          message: `Holes ${a.id} and ${b.id} (${sameNet ? 'same net' : 'different net'}) are ${roundMm(Math.max(0, gap), 3)} mm apart; require ${required} mm`,
          x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, itemA: a.id, itemB: b.id,
          nets: [a.net, b.net].filter((n): n is string => n !== undefined),
          actualMm: Math.max(0, gap), requiredMm: required
        }));
      }
    }
  }
  return out;
}

export function checkDrillAspectRatio(board: DrcBoard, profile: FabCapabilityProfile): DrcViolation[] {
  const out: DrcViolation[] = [];
  const drills: Array<{ id: string; x: number; y: number; drillMm: number }> = [
    ...board.holes.map((h) => ({ id: h.id, x: h.x, y: h.y, drillMm: h.drillMm })),
    ...board.vias.map((v) => ({ id: v.id, x: v.x, y: v.y, drillMm: v.drillMm })),
    ...board.pads.filter((p) => p.drillMm !== undefined).map((p) => ({ id: p.id, x: p.x, y: p.y, drillMm: p.drillMm as number }))
  ];
  for (const d of drills) {
    if (d.drillMm <= 0) continue;
    const ratio = board.thicknessMm / d.drillMm;
    if (ratio > profile.maxAspectRatio + 1e-9) {
      out.push(makeViolation({
        ruleId: 'DRC-MFG-005',
        message: `Drill ${d.id}: aspect ratio ${ratio.toFixed(1)}:1 exceeds fab limit ${profile.maxAspectRatio}:1 (${board.thicknessMm} mm / ${d.drillMm} mm)`,
        x: d.x, y: d.y, itemA: d.id, actualMm: roundMm(ratio, 2), requiredMm: profile.maxAspectRatio
      }));
    }
  }
  return out;
}

export function checkBoardEdgeClearance(board: DrcBoard, profile: FabCapabilityProfile, stats?: DrcCheckStats): DrcViolation[] {
  const out: DrcViolation[] = [];
  const items = buildCopperItems(board);
  if (stats) stats.itemsChecked += items.length;
  for (const item of items) {
    let worst = { distance: Infinity, edge: board.edgeSegments[0] };
    for (const edge of board.edgeSegments) {
      const distance = edgeDistance(item.shape, edge);
      if (distance < worst.distance) worst = { distance, edge };
    }
    if (!worst.edge) continue;
    const required = worst.edge.kind === 'vscore' ? profile.minEdgeClearanceVscoreMm : profile.minEdgeClearanceRoutedMm;
    if (worst.distance + 1e-9 < required) {
      out.push(makeViolation({
        ruleId: 'DRC-CLR-004',
        message: `Copper ${item.id} (${item.net}) is ${roundMm(worst.distance, 3)} mm from ${worst.edge.kind} board edge; require ${required} mm`,
        x: item.box.minX, y: item.box.minY, itemA: item.id, nets: [item.net],
        actualMm: worst.distance, requiredMm: required
      }));
    }
  }
  return out;
}

export function checkMaskSliver(board: DrcBoard, profile: FabCapabilityProfile): DrcViolation[] {
  const out: DrcViolation[] = [];
  for (const pad of board.pads) {
    if (board.maskExpansionMm + 1e-9 < profile.minMaskRegistrationMm) {
      out.push(makeViolation({
        ruleId: 'DRC-MFG-007',
        message: `Mask expansion ${board.maskExpansionMm} mm on ${pad.id} is below registration margin ${profile.minMaskRegistrationMm} mm`,
        x: pad.x, y: pad.y, layer: pad.layer, itemA: pad.id, nets: [pad.net],
        actualMm: board.maskExpansionMm, requiredMm: profile.minMaskRegistrationMm
      }));
    }
  }
  const byLayer = new Map<CopperLayer, DrcPad[]>();
  for (const pad of board.pads) {
    const list = byLayer.get(pad.layer) ?? [];
    list.push(pad);
    byLayer.set(pad.layer, list);
  }
  const expansion = board.maskExpansionMm;
  const margin = profile.minMaskSliverMm + expansion * 2;
  for (const [layer, pads] of byLayer) {
    const boxes = pads.map((p) => ({ pad: p, box: aabbExpand(aabbFromCenter(p.x, p.y, p.widthMm, p.heightMm), expansion) }));
    const bvh = Bvh2.build(boxes.map((b): BvhItem => ({ id: b.pad.id, ...b.box })));
    const byId = new Map(boxes.map((b) => [b.pad.id, b]));
    const seen = new Set<string>();
    for (const b of boxes) {
      for (const hit of bvh.query(b.box, margin)) {
        if (hit.id <= b.pad.id) continue;
        const other = byId.get(hit.id);
        if (!other) continue;
        const key = `${b.pad.id}|${other.pad.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const gap = aabbDistance(b.box, other.box);
        if (gap > 1e-6 && gap + 1e-9 < profile.minMaskSliverMm) {
          out.push(makeViolation({
            ruleId: 'DRC-MFG-006',
            message: `Mask sliver ${roundMm(gap, 3)} mm between ${b.pad.id} and ${other.pad.id} on ${layer}; fab minimum ${profile.minMaskSliverMm} mm`,
            x: (b.pad.x + other.pad.x) / 2, y: (b.pad.y + other.pad.y) / 2, layer,
            itemA: b.pad.id, itemB: other.pad.id, nets: [b.pad.net, other.pad.net],
            actualMm: gap, requiredMm: profile.minMaskSliverMm
          }));
        }
      }
    }
  }
  return out;
}

export function checkSilkscreen(board: DrcBoard): DrcViolation[] {
  const out: DrcViolation[] = [];
  const boardBox: Aabb2 = { minX: 0, minY: 0, maxX: board.widthMm, maxY: board.heightMm };
  for (const silk of board.silkscreen) {
    const silkBox: Aabb2 = { minX: silk.minX, minY: silk.minY, maxX: silk.maxX, maxY: silk.maxY };
    const sx = (silk.minX + silk.maxX) / 2;
    const sy = (silk.minY + silk.maxY) / 2;
    if (silk.minX < boardBox.minX || silk.minY < boardBox.minY || silk.maxX > boardBox.maxX || silk.maxY > boardBox.maxY) {
      out.push(makeViolation({ ruleId: 'DRC-ASY-003', message: `Silkscreen ${silk.id} extends outside the board outline`, x: sx, y: sy, itemA: silk.id }));
    }
    for (const pad of board.pads) {
      const padBox = aabbFromCenter(pad.x, pad.y, pad.widthMm, pad.heightMm);
      if (aabbOverlap(silkBox, padBox)) {
        out.push(makeViolation({
          ruleId: 'DRC-ASY-001', message: `Silkscreen ${silk.id} overlaps pad ${pad.id}`, x: sx, y: sy,
          itemA: silk.id, itemB: pad.id, nets: [pad.net]
        }));
      }
    }
    for (const via of board.vias) {
      if (via.tented) continue;
      const viaBox = aabbFromCenter(via.x, via.y, via.padMm, via.padMm);
      if (aabbOverlap(silkBox, viaBox)) {
        out.push(makeViolation({
          ruleId: 'DRC-ASY-002', message: `Silkscreen ${silk.id} overlaps untented via ${via.id}`, x: sx, y: sy,
          itemA: silk.id, itemB: via.id, nets: [via.net]
        }));
      }
    }
  }
  return out;
}

export function componentCourtyard(c: DrcComponent): Aabb2 {
  const margin = c.courtyardMarginMm ?? 0.25;
  return aabbExpand(aabbFromCenter(c.x, c.y, c.widthMm, c.depthMm), margin);
}

export function checkCourtyardAndHeight(board: DrcBoard): DrcViolation[] {
  const out: DrcViolation[] = [];
  const comps = board.components.map((c) => ({ c, box: componentCourtyard(c) }));
  for (let i = 0; i < comps.length; i++) {
    const compA = comps[i];
    if (compA === undefined) continue;
    for (let j = i + 1; j < comps.length; j++) {
      const a = compA;
      const b = comps[j];
      if (b === undefined) continue;
      if (!aabbOverlap(a.box, b.box)) continue;
      const tallCollision = a.c.heightMm >= 2 && b.c.heightMm >= 2;
      out.push(makeViolation({
        ruleId: 'DRC-ASY-004',
        message: tallCollision
          ? `Mechanical collision: ${a.c.ref} (${a.c.heightMm} mm) and ${b.c.ref} (${b.c.heightMm} mm) courtyards overlap`
          : `Courtyards of ${a.c.ref} and ${b.c.ref} overlap`,
        x: (a.c.x + b.c.x) / 2, y: (a.c.y + b.c.y) / 2, itemA: a.c.ref, itemB: b.c.ref
      }));
    }
    if (board.enclosureHeightMm !== undefined && compA.c.heightMm > board.enclosureHeightMm + 1e-9) {
      out.push(makeViolation({
        ruleId: 'DRC-ASY-005',
        message: `${compA.c.ref} is ${compA.c.heightMm} mm tall; enclosure Z-height is ${board.enclosureHeightMm} mm`,
        x: compA.c.x, y: compA.c.y, itemA: compA.c.ref,
        actualMm: compA.c.heightMm, requiredMm: board.enclosureHeightMm
      }));
    }
  }
  return out;
}

export function checkAirwires(board: DrcBoard): DrcViolation[] {
  return board.airwires.map((a) => makeViolation({
    ruleId: 'DRC-ELE-001',
    message: `Unrouted airwire ${a.id}: ${a.netA} → ${a.netB}`,
    x: (a.from.x + a.to.x) / 2, y: (a.from.y + a.to.y) / 2,
    itemA: a.id, nets: [a.netA, a.netB]
  }));
}

export function checkShorts(board: DrcBoard, stats?: DrcCheckStats): DrcViolation[] {
  const out: DrcViolation[] = [];
  const items = buildCopperItems(board);
  if (stats) stats.itemsChecked += items.length;
  const seen = new Set<string>();
  const order = new Map<CopperItem, number>(items.map((item, index) => [item, index]));
  const pairKey = (a: CopperItem, b: CopperItem): string => {
    const ia = order.get(a) ?? 0;
    const ib = order.get(b) ?? 0;
    const [first, second, fi, si] = ia <= ib ? [a, b, ia, ib] : [b, a, ib, ia];
    return `${first.id}|${second.id}|${fi}|${si}`;
  };
  /* 0714/0741: BVH broad phase per copper layer. Only bounding boxes that
   * overlap can carry shapes closer than 1e-6, so the exact (and much more
   * expensive) shapeDistance runs on candidates instead of every pair. */
  const byLayer = new Map<CopperLayer, CopperItem[]>();
  for (const item of items) {
    for (const layer of item.layers) {
      const list = byLayer.get(layer) ?? [];
      list.push(item);
      byLayer.set(layer, list);
    }
  }
  for (const [layer, layerItems] of byLayer) {
    if (layerItems.length < 2) continue;
    const entries = layerItems.map((item, index) => ({ item, bvhId: `${index}:${item.id}` }));
    const tree = Bvh2.build(entries.map(({ item, bvhId }): BvhItem => ({ id: bvhId, ...item.box })));
    const byBvhId = new Map(entries.map(({ item, bvhId }) => [bvhId, item]));
    for (const a of layerItems) {
      for (const hit of tree.query(a.box, 1e-6)) {
        const b = byBvhId.get(hit.id);
        if (!b || b === a) continue;
        if (a.net === b.net) continue;
        if (shapeDistance(a.shape, b.shape) > 1e-6) continue;
        const key = pairKey(a, b);
        if (seen.has(key)) continue;
        seen.add(key);
        const viaInPad = (a.itemKind === 'via' && b.itemKind === 'pad') || (b.itemKind === 'via' && a.itemKind === 'pad');
        const pourOverlap = a.itemKind === 'pour' && b.itemKind === 'pour';
        out.push(makeViolation({
          ruleId: 'DRC-ELE-002',
          message: `Short on ${layer}: ${a.id} (${a.net}) overlaps ${b.id} (${b.net})${viaInPad ? ' [via-in-pad]' : pourOverlap ? ' [overlapping pours]' : ''}`,
          x: (a.box.minX + b.box.maxX) / 2, y: (a.box.minY + b.box.maxY) / 2, layer,
          itemA: a.id, itemB: b.id, nets: [a.net, b.net]
        }));
      }
    }
  }
  return out;
}

function endpointKey(p: Point2): string {
  return `${roundMm(p.x, 3).toFixed(3)},${roundMm(p.y, 3).toFixed(3)}`;
}

export function checkIslandsAndStubs(board: DrcBoard): DrcViolation[] {
  const out: DrcViolation[] = [];
  if (board.tracks.length === 0) return out;
  const adjacency = new Map<string, Set<string>>();
  const trackEndpoints = new Map<string, string[]>();
  const pointOf = new Map<string, Point2>();
  const addNode = (key: string): void => {
    if (!adjacency.has(key)) adjacency.set(key, new Set());
  };
  for (const track of board.tracks) {
    if (track.points.length < 2) continue;
    const firstPt = track.points[0];
    const lastPt = track.points[track.points.length - 1];
    if (firstPt === undefined || lastPt === undefined) continue;
    const keys = [endpointKey(firstPt), endpointKey(lastPt)];
    trackEndpoints.set(track.id, keys);
    for (let i = 0; i < track.points.length; i++) {
      const pt = track.points[i];
      if (pt === undefined) continue;
      const key = endpointKey(pt);
      pointOf.set(key, pt);
      addNode(key);
      if (i > 0) {
        const prevPt = track.points[i - 1];
        if (prevPt === undefined) continue;
        const prev = endpointKey(prevPt);
        adjacency.get(prev)?.add(key);
        adjacency.get(key)?.add(prev);
      }
    }
  }
  const connectedPoints = new Set<string>();
  /* Spatial hash of track vertices so pads/vias only test nearby endpoints
   * instead of every node (500-part boards have 1,000+ nodes). */
  const CELL_MM = 5;
  const cellKey = (x: number, y: number): string => `${Math.floor(x / CELL_MM)},${Math.floor(y / CELL_MM)}`;
  const pointGrid = new Map<string, string[]>();
  for (const key of adjacency.keys()) {
    const p = pointOf.get(key);
    if (!p) continue;
    const bucket = pointGrid.get(cellKey(p.x, p.y)) ?? [];
    bucket.push(key);
    pointGrid.set(cellKey(p.x, p.y), bucket);
  }
  const forEachPointNear = (minX: number, minY: number, maxX: number, maxY: number, visit: (key: string, p: Point2) => void): void => {
    const x0 = Math.floor(minX / CELL_MM);
    const x1 = Math.floor(maxX / CELL_MM);
    const y0 = Math.floor(minY / CELL_MM);
    const y1 = Math.floor(maxY / CELL_MM);
    for (let cx = x0; cx <= x1; cx++) {
      for (let cy = y0; cy <= y1; cy++) {
        for (const key of pointGrid.get(`${cx},${cy}`) ?? []) {
          const p = pointOf.get(key);
          if (p) visit(key, p);
        }
      }
    }
  };
  for (const pad of board.pads) {
    const key = endpointKey({ x: pad.x, y: pad.y });
    if (adjacency.has(key)) connectedPoints.add(key);
    const padBox = aabbFromCenter(pad.x, pad.y, pad.widthMm, pad.heightMm);
    forEachPointNear(padBox.minX, padBox.minY, padBox.maxX, padBox.maxY, (existing, p) => {
      if (pointInAabb(p, padBox)) connectedPoints.add(existing);
    });
  }
  for (const via of board.vias) {
    const key = endpointKey({ x: via.x, y: via.y });
    if (adjacency.has(key)) connectedPoints.add(key);
    const radius = via.padMm / 2;
    forEachPointNear(via.x - radius, via.y - radius, via.x + radius, via.y + radius, (existing, p) => {
      if (Math.hypot(p.x - via.x, p.y - via.y) <= radius) connectedPoints.add(existing);
    });
  }
  for (const [key, neighbors] of adjacency) {
    if (neighbors.size === 1 && !connectedPoints.has(key)) {
      const p = pointOf.get(key) ?? { x: 0, y: 0 };
      out.push(makeViolation({
        ruleId: 'DRC-ELE-004', message: `Dangling trace stub ends at (${p.x}, ${p.y}) with no pad or via`,
        x: p.x, y: p.y, itemA: key
      }));
    }
  }
  const visited = new Set<string>();
  for (const start of adjacency.keys()) {
    if (visited.has(start)) continue;
    const stack = [start];
    const component: string[] = [];
    let touchesPad = false;
    while (stack.length > 0) {
      const node = stack.pop() as string;
      if (visited.has(node)) continue;
      visited.add(node);
      component.push(node);
      if (connectedPoints.has(node)) touchesPad = true;
      for (const next of adjacency.get(node) ?? []) if (!visited.has(next)) stack.push(next);
    }
    if (!touchesPad && component.length > 0) {
      const pts = component.map((k) => pointOf.get(k) ?? { x: 0, y: 0 });
      const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
      const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
      out.push(makeViolation({
        ruleId: 'DRC-ELE-003', message: `Isolated copper island (${component.length} node(s)) is not connected to any pad or via`,
        x: cx, y: cy, itemA: component[0]
      }));
    }
  }
  return out;
}

export function checkStarvedThermals(board: DrcBoard, minSpokes = 4): DrcViolation[] {
  return board.thermals
    .filter((t) => t.spokes < minSpokes)
    .map((t) => makeViolation({
      ruleId: 'DRC-ELE-005',
      message: `Thermal relief for pad ${t.padId} (${t.net}) has ${t.spokes} spoke(s); minimum ${minSpokes}`,
      x: board.pads.find((p) => p.id === t.padId)?.x ?? 0,
      y: board.pads.find((p) => p.id === t.padId)?.y ?? 0,
      itemA: t.padId, nets: [t.net], actualMm: t.spokes, requiredMm: minSpokes
    }));
}

export function checkPasteApertures(board: DrcBoard): DrcViolation[] {
  const out: DrcViolation[] = [];
  for (const pad of board.pads) {
    if (pad.smd && pad.pasteAperture === false) {
      out.push(makeViolation({
        ruleId: 'DRC-ASY-006', message: `SMD pad ${pad.id} (${pad.ref}.${pad.pin}) has no solder-paste aperture`,
        x: pad.x, y: pad.y, layer: pad.layer, itemA: pad.id, nets: [pad.net]
      }));
    }
    if (!pad.smd && pad.pasteAperture === true) {
      out.push(makeViolation({
        ruleId: 'DRC-ASY-007', message: `Non-SMD pad ${pad.id} (${pad.ref}.${pad.pin}) unexpectedly has a paste aperture`,
        x: pad.x, y: pad.y, layer: pad.layer, itemA: pad.id, nets: [pad.net]
      }));
    }
  }
  return out;
}

function padContains(pad: DrcPad, x: number, y: number): boolean {
  const hw = pad.widthMm / 2;
  const hh = pad.heightMm / 2;
  if (pad.shape === 'circle') return Math.hypot(x - pad.x, y - pad.y) <= Math.min(hw, hh);
  return x >= pad.x - hw && x <= pad.x + hw && y >= pad.y - hh && y <= pad.y + hh;
}

export function checkViaInPad(board: DrcBoard): DrcViolation[] {
  const out: DrcViolation[] = [];
  for (const via of board.vias) {
    for (const pad of board.pads) {
      if (!pad.smd) continue;
      if (!padContains(pad, via.x, via.y)) continue;
      if (via.net !== pad.net) continue;
      if (!via.capped) {
        out.push(makeViolation({
          ruleId: 'DRC-ASY-009', message: `Via ${via.id} in pad ${pad.id} is not capped (POFV recommended)`,
          x: via.x, y: via.y, layer: pad.layer, itemA: via.id, itemB: pad.id, nets: [via.net]
        }));
      } else if (!via.resinFilled) {
        out.push(makeViolation({
          ruleId: 'DRC-ASY-009', message: `Via ${via.id} in pad ${pad.id} is capped but not resin-filled`,
          x: via.x, y: via.y, layer: pad.layer, itemA: via.id, itemB: pad.id, nets: [via.net]
        }));
      }
    }
  }
  return out;
}

export function checkFiducials(board: DrcBoard): DrcViolation[] {
  const needsFiducial = board.components.some((c) => (c.finePitchMm !== undefined && c.finePitchMm < 0.65) || c.hasBga);
  if (!needsFiducial) return [];
  const out: DrcViolation[] = [];
  const top = board.fiducials.filter((f) => f.layer === 'top');
  const bottom = board.fiducials.filter((f) => f.layer === 'bottom');
  const good = (f: DrcFiducial): boolean => f.diameterMm >= 0.5 && f.diameterMm <= 2.0;
  if (top.length < 3 && bottom.length < 3) {
    out.push(makeViolation({
      ruleId: 'DRC-ASY-010',
      message: `Fine-pitch/BGA board has ${top.length} top and ${bottom.length} bottom fiducials; need at least three on the assembly side`,
      x: 0, y: 0
    }));
  }
  for (const f of board.fiducials) {
    if (!good(f)) {
      out.push(makeViolation({
        ruleId: 'DRC-ASY-010', message: `Fiducial ${f.id} diameter ${f.diameterMm} mm is outside 0.5–2.0 mm`,
        x: f.x, y: f.y, itemA: f.id, actualMm: f.diameterMm, requiredMm: 0.5
      }));
    }
  }
  return out;
}

export function checkTestPointCoverage(board: DrcBoard, targetPct = 0): DrcViolation[] {
  if (targetPct <= 0) return [];
  const nets = new Set<string>();
  for (const pad of board.pads) nets.add(pad.net);
  for (const track of board.tracks) nets.add(track.net);
  if (nets.size === 0) return [];
  const covered = new Set(board.testPoints.filter((t) => t.accessible).map((t) => t.net));
  const pct = (covered.size / nets.size) * 100;
  if (pct + 1e-9 >= targetPct) return [];
  return [makeViolation({
    ruleId: 'DRC-ASY-011',
    message: `Test-point coverage ${pct.toFixed(1)}% is below DFT target ${targetPct}% (${covered.size}/${nets.size} nets)`,
    x: 0, y: 0, actualMm: roundMm(pct, 2), requiredMm: targetPct
  })];
}

export function checkMountingHoles(board: DrcBoard): DrcViolation[] {
  const out: DrcViolation[] = [];
  const items = buildCopperItems(board);
  for (const hole of board.mountingHoles) {
    const keepoutRadius = Math.max(hole.headDiameterMm, hole.washerDiameterMm) / 2;
    for (const item of items) {
      const distance = aabbDistance(item.box, aabbFromCenter(hole.x, hole.y, keepoutRadius * 2, keepoutRadius * 2));
      if (distance > 1e-6) continue;
      const intentionalGround = hole.plated && hole.net !== undefined && item.net === hole.net;
      if (intentionalGround) continue;
      out.push(makeViolation({
        ruleId: 'DRC-ASY-012',
        message: `Copper ${item.id} (${item.net}) lies under mounting hole ${hole.id} screw head/washer keepout (${keepoutRadius * 2} mm)`,
        x: hole.x, y: hole.y, itemA: hole.id, itemB: item.id, nets: [item.net]
      }));
    }
  }
  return out;
}

export function layerCopperAreaMm2(board: DrcBoard, layer: CopperLayer): number {
  let area = 0;
  for (const track of board.tracks) {
    if (track.layer === layer) area += polylineLength(track.points) * track.widthMm;
  }
  for (const pad of board.pads) {
    if (pad.layer !== layer) continue;
    area += pad.shape === 'circle' ? Math.PI * (Math.min(pad.widthMm, pad.heightMm) / 2) ** 2 : pad.widthMm * pad.heightMm;
  }
  for (const via of board.vias) {
    if (viaLayers(via).includes(layer)) area += Math.PI * (via.padMm / 2) ** 2;
  }
  for (const pour of board.pours) {
    if (pour.layer === layer) area += Math.max(0, pour.maxX - pour.minX) * Math.max(0, pour.maxY - pour.minY);
  }
  return area;
}

export function checkCopperBalance(board: DrcBoard, maxImbalancePct = 15): DrcViolation[] {
  const layers = new Set<CopperLayer>();
  for (const t of board.tracks) layers.add(t.layer);
  for (const p of board.pads) layers.add(p.layer);
  for (const p of board.pours) layers.add(p.layer);
  for (const v of board.vias) for (const l of viaLayers(v)) layers.add(l);
  const areas = [...layers].map((layer) => ({ layer, area: layerCopperAreaMm2(board, layer) })).filter((a) => a.area > 0);
  if (areas.length < 2) return [];
  const max = Math.max(...areas.map((a) => a.area));
  const min = Math.min(...areas.map((a) => a.area));
  const imbalance = ((max - min) / max) * 100;
  if (imbalance <= maxImbalancePct + 1e-9) return [];
  return [makeViolation({
    ruleId: 'DRC-ELE-006',
    message: `Copper imbalance ${imbalance.toFixed(1)}% (max ${max.toFixed(1)} mm², min ${min.toFixed(1)} mm²) exceeds ${maxImbalancePct}%`,
    x: board.widthMm / 2, y: board.heightMm / 2, actualMm: roundMm(imbalance, 2), requiredMm: maxImbalancePct
  })];
}

export interface DrcHoleTag {
  id: string;
  x: number;
  y: number;
  drillMm: number;
  plating: 'PTH' | 'NPTH';
  net?: string;
  source: 'hole' | 'via' | 'pad' | 'mounting';
}

export function normalizeHolePlating(board: DrcBoard): DrcHoleTag[] {
  const tags: DrcHoleTag[] = [];
  for (const h of board.holes) tags.push({ id: h.id, x: h.x, y: h.y, drillMm: h.drillMm, plating: h.plated ? 'PTH' : 'NPTH', ...(h.net !== undefined ? { net: h.net } : {}), source: 'hole' });
  for (const v of board.vias) tags.push({ id: v.id, x: v.x, y: v.y, drillMm: v.drillMm, plating: v.plated === false ? 'NPTH' : 'PTH', net: v.net, source: 'via' });
  for (const p of board.pads) if (p.drillMm !== undefined) tags.push({ id: p.id, x: p.x, y: p.y, drillMm: p.drillMm, plating: p.plated === false ? 'NPTH' : 'PTH', net: p.net, source: 'pad' });
  for (const m of board.mountingHoles) tags.push({ id: m.id, x: m.x, y: m.y, drillMm: m.holeDiameterMm, plating: m.plated ? 'PTH' : 'NPTH', ...(m.net !== undefined ? { net: m.net } : {}), source: 'mounting' });
  return tags;
}

export function checkHolePlating(board: DrcBoard): DrcViolation[] {
  const out: DrcViolation[] = [];
  for (const tag of normalizeHolePlating(board)) {
    if (tag.plating === 'PTH' && tag.net === undefined) {
      out.push(makeViolation({
        ruleId: 'DRC-ELE-007',
        message: `${tag.source} hole ${tag.id} is plated (PTH) but has no net${tag.source === 'mounting' ? '; mounting holes should be NPTH unless intentionally grounded' : ''}`,
        x: tag.x, y: tag.y, itemA: tag.id
      }));
    } else if (tag.plating === 'NPTH' && tag.net !== undefined) {
      out.push(makeViolation({
        ruleId: 'DRC-ELE-007',
        message: `${tag.source} hole ${tag.id} is non-plated (NPTH) but assigned to net ${tag.net}`,
        x: tag.x, y: tag.y, itemA: tag.id, nets: [tag.net]
      }));
    }
  }
  return out;
}

export function checkTombstoneRisk(board: DrcBoard): DrcViolation[] {
  const out: DrcViolation[] = [];
  for (const component of board.components) {
    if (!component.twoPadPassive) continue;
    const pads = board.pads.filter((p) => p.ref === component.ref);
    if (pads.length !== 2) continue;
    const pad0 = pads[0];
    const pad1 = pads[1];
    if (pad0 === undefined || pad1 === undefined) continue;
    const planePads = pads.filter((p) => p.connectedToPlane);
    const areaA = pad0.widthMm * pad0.heightMm;
    const areaB = pad1.widthMm * pad1.heightMm;
    const areaSkew = Math.abs(areaA - areaB) / Math.max(areaA, areaB);
    if (planePads.length === 1 || areaSkew > 0.25) {
      out.push(makeViolation({
        ruleId: 'DRC-ASY-008',
        message: `Tombstone risk on ${component.ref}: ${planePads.length === 1 ? 'only one pad connects to a plane' : `pad areas differ by ${(areaSkew * 100).toFixed(0)}%`}`,
        x: component.x, y: component.y, itemA: component.ref,
        actualMm: planePads.length === 1 ? 1 : roundMm(areaSkew * 100, 2), requiredMm: planePads.length === 1 ? 0 : 25
      }));
    }
  }
  return out;
}

export interface DfmProfileOptions {
  process: 'wave' | 'reflow';
  waveDirectionDeg?: number;
}

export function checkDfmProfiles(board: DrcBoard, options: DfmProfileOptions): DrcViolation[] {
  const out: DrcViolation[] = [];
  const waveDir = options.waveDirectionDeg ?? 0;
  for (const component of board.components) {
    const pads = board.pads.filter((p) => p.ref === component.ref);
    if (pads.length !== 2) continue;
    const a = pads[0];
    const b = pads[1];
    if (a === undefined || b === undefined) continue;
    const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    const gap = Math.max(0, Math.hypot(b.x - a.x, b.y - a.y) - (a.widthMm + b.widthMm) / 2);
    const orientation = Math.abs(((angle - waveDir) % 180 + 180) % 180);
    if (options.process === 'wave') {
      if (orientation < 30 || orientation > 150) {
        out.push(makeViolation({
          ruleId: 'DRC-ASY-013', message: `${component.ref}: two-pad passive is parallel to the wave direction (${orientation.toFixed(0)}°); rotate 90° to reduce bridging`,
          x: component.x, y: component.y, itemA: component.ref, actualMm: roundMm(orientation, 1), requiredMm: 90
        }));
      }
      if (gap < 0.3) {
        out.push(makeViolation({
          ruleId: 'DRC-ASY-013', message: `${component.ref}: pad gap ${roundMm(gap, 3)} mm is tight for wave soldering (min 0.3 mm)`,
          x: component.x, y: component.y, itemA: component.ref, actualMm: gap, requiredMm: 0.3
        }));
      }
    } else {
      if (gap < 0.15) {
        out.push(makeViolation({
          ruleId: 'DRC-ASY-013', message: `${component.ref}: pad gap ${roundMm(gap, 3)} mm is below reflow DFM minimum 0.15 mm`,
          x: component.x, y: component.y, itemA: component.ref, actualMm: gap, requiredMm: 0.15
        }));
      }
      const widthSkew = Math.abs(a.widthMm - b.widthMm) / Math.max(a.widthMm, b.widthMm);
      if (widthSkew > 0.1) {
        out.push(makeViolation({
          ruleId: 'DRC-ASY-013', message: `${component.ref}: pad widths differ by ${(widthSkew * 100).toFixed(0)}% (reflow balance)`,
          x: component.x, y: component.y, itemA: component.ref, actualMm: roundMm(widthSkew * 100, 1), requiredMm: 10
        }));
      }
    }
  }
  return out;
}

export function checkImpedanceDocumentation(board: DrcBoard, profile: FabCapabilityProfile): DrcViolation[] {
  const out: DrcViolation[] = [];
  const controlled = new Map<string, { targetOhm: number; widthMm?: number; layer?: string }>();
  for (const track of board.tracks) {
    if (track.controlledImpedanceOhm !== undefined) {
      controlled.set(track.net, { targetOhm: track.controlledImpedanceOhm, widthMm: track.widthMm, layer: track.layer });
    }
  }
  for (const pad of board.pads) {
    if (pad.impedanceTargetOhm !== undefined && !controlled.has(pad.net)) {
      controlled.set(pad.net, { targetOhm: pad.impedanceTargetOhm, layer: pad.layer });
    }
  }
  for (const [net, spec] of controlled) {
    const note = board.impedanceNotes.find((n) => n.net === net && n.referencePlane.trim().length > 0);
    const ok = note !== undefined
      && Math.abs(note.targetOhm - spec.targetOhm) <= 1
      && (spec.layer === undefined || note.layer === spec.layer)
      && (spec.widthMm === undefined || Math.abs(note.widthMm - spec.widthMm) <= Math.max(0.01, spec.widthMm * 0.1));
    if (!ok) {
      out.push(makeViolation({
        ruleId: 'DRC-DOC-001',
        message: `Impedance-controlled net ${net} (${spec.targetOhm} Ω${spec.widthMm !== undefined ? `, ${spec.widthMm} mm` : ''}${spec.layer ? `, ${spec.layer}` : ''}) lacks matching fab-note documentation${profile.impedanceDocsRequired ? '' : ' (profile marks it optional)'}`,
        x: 0, y: 0, nets: [net], requiredMm: spec.targetOhm
      }));
    }
  }
  return out;
}

export interface PowerTraceOptions {
  mode?: 'ipc2221' | 'ipc2152';
  deltaTC?: number;
  copperThicknessMm?: number;
  internal?: boolean;
  boardThicknessMm?: number;
  copperWeightOz?: number;
  airflowLfm?: number;
}

export function checkPowerTraces(board: DrcBoard, options: PowerTraceOptions = {}): DrcViolation[] {
  const out: DrcViolation[] = [];
  for (const track of board.tracks) {
    if (track.currentA === undefined || track.currentA <= 0) continue;
    const result = validatePowerTraceWidth({
      currentA: track.currentA,
      actualWidthMm: track.widthMm,
      deltaTC: options.deltaTC ?? 10,
      copperThicknessMm: options.copperThicknessMm ?? 0.035,
      internal: options.internal ?? (track.layer !== 'top' && track.layer !== 'bottom'),
      mode: options.mode ?? 'ipc2221',
      ...(options.boardThicknessMm !== undefined ? { boardThicknessMm: options.boardThicknessMm } : {}),
      ...(options.copperWeightOz !== undefined ? { copperWeightOz: options.copperWeightOz } : {}),
      ...(options.airflowLfm !== undefined ? { airflowLfm: options.airflowLfm } : {})
    });
    if (!result.passes) {
      const mid = track.points[Math.floor(track.points.length / 2)] ?? { x: 0, y: 0 };
      out.push(makeViolation({
        ruleId: 'DRC-IPC-001',
        message: `Track ${track.id} carries ${track.currentA} A at ${track.widthMm} mm; ${result.mode} requires ${result.requiredMm} mm`,
        x: mid.x, y: mid.y, layer: track.layer, itemA: track.id, nets: [track.net],
        actualMm: track.widthMm, requiredMm: result.requiredMm
      }));
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Report & runner
// ---------------------------------------------------------------------------
export interface DrcWaivedEntry {
  violation: DrcViolation;
  waiverId: string;
}

export interface DrcStats {
  total: number;
  blockers: number;
  errors: number;
  warnings: number;
  infos: number;
  waived: number;
  staleWaivers: number;
  checksRun: number;
  itemsChecked: number;
  elapsedMs: number;
  cacheHit: boolean;
}

export interface DrcReport {
  boardFingerprint: string;
  profileId: string;
  violations: DrcViolation[];
  waived: DrcWaivedEntry[];
  staleWaivers: DrcWaiver[];
  groups: SeverityGroup<DrcViolation>[];
  stats: DrcStats;
}

/** Structural contract for the waiver workflow (WaiverRegistry satisfies it). */
export interface DrcWaiverApplier {
  apply(violations: ReadonlyArray<DrcViolation>, nowIso?: string): {
    active: DrcViolation[];
    waived: DrcWaivedEntry[];
    stale: DrcWaiver[];
    expired: DrcWaiver[];
  };
}

export interface DrcRunOptions {
  profile?: FabCapabilityProfile | string;
  region?: Aabb2;
  waiverRegistry?: DrcWaiverApplier;
  severityOverrides?: Record<string, DrcSeverity>;
  disabledRules?: string[];
  netVoltagesV?: Record<string, number>;
  power?: PowerTraceOptions;
  testPointTargetPct?: number;
  dfmProcess?: 'wave' | 'reflow';
  waveDirectionDeg?: number;
  copperBalanceThresholdPct?: number;
  minThermalSpokes?: number;
  maskExpansionMm?: number;
}

export function runDrc(input: DrcBoardInput | DrcBoard, options: DrcRunOptions = {}): DrcReport {
  const startedAt = performance.now();
  const board = normalizeDrcBoard(input as DrcBoardInput);
  const profile = resolveFabProfile(options.profile);
  const stats: DrcCheckStats = { itemsChecked: 0 };
  const raw: DrcViolation[] = [];
  const steps = buildDrcCheckSteps(board, profile, options, stats);
  for (const step of steps) raw.push(...step.run());
  return finalizeDrcReport(board, profile, raw, stats, steps.length, performance.now() - startedAt, options);
}

/**
 * 0714: the same DRC checks, run cooperatively. Each independent check is one
 * step; control yields to the main thread whenever the slice budget is spent,
 * so a large board no longer produces one multi-hundred-millisecond task.
 * `now`/`yieldFn` are injectable for deterministic tests.
 */
export async function runDrcCooperative(
  input: DrcBoardInput | DrcBoard,
  options: DrcRunOptions = {},
  opts: {
    budgetMs?: number;
    now?: () => number;
    yieldFn?: () => Promise<void>;
    onSlice?: (info: { steps: number; sliceMs: number }) => void;
  } = {}
): Promise<{ report: DrcReport; stats: CooperativeRunStats }> {
  const now = opts.now ?? (() => performance.now());
  const startedAt = now();
  const board = normalizeDrcBoard(input as DrcBoardInput);
  const profile = resolveFabProfile(options.profile);
  const stats: DrcCheckStats = { itemsChecked: 0 };
  const raw: DrcViolation[] = [];
  const steps = buildDrcCheckSteps(board, profile, options, stats);
  const runStats = await runCooperativeSteps(
    steps.map((step) => () => {
      raw.push(...step.run());
    }),
    {
      ...(opts.budgetMs !== undefined ? { budgetMs: opts.budgetMs } : {}),
      now,
      ...(opts.yieldFn ? { yieldFn: opts.yieldFn } : {}),
      ...(opts.onSlice ? { onSlice: opts.onSlice } : {})
    }
  );
  const report = finalizeDrcReport(board, profile, raw, stats, steps.length, now() - startedAt, options);
  return { report, stats: runStats };
}

interface DrcCheckStep {
  id: string;
  run: () => DrcViolation[];
}

/** 0714: every independent DRC rule as a separately schedulable step. */
function buildDrcCheckSteps(board: DrcBoard, profile: FabCapabilityProfile, options: DrcRunOptions, stats: DrcCheckStats): DrcCheckStep[] {
  const steps: DrcCheckStep[] = [
    { id: 'copper-clearance', run: () => checkCopperClearance(board, profile, { ...(options.region ? { region: options.region } : {}), ...(options.netVoltagesV ? { netVoltagesV: options.netVoltagesV } : {}), stats }) },
    { id: 'min-trace-width', run: () => checkMinTraceWidth(board, profile) },
    { id: 'min-drill', run: () => checkMinDrill(board, profile) },
    { id: 'annular-ring', run: () => checkAnnularRing(board, profile) },
    { id: 'hole-to-hole', run: () => checkHoleToHole(board, profile) },
    { id: 'drill-aspect-ratio', run: () => checkDrillAspectRatio(board, profile) },
    { id: 'board-edge-clearance', run: () => checkBoardEdgeClearance(board, profile, stats) },
    { id: 'mask-sliver', run: () => checkMaskSliver(board, profile) },
    { id: 'silkscreen', run: () => checkSilkscreen(board) },
    { id: 'courtyard-height', run: () => checkCourtyardAndHeight(board) },
    { id: 'airwires', run: () => checkAirwires(board) },
    { id: 'shorts', run: () => checkShorts(board, stats) },
    { id: 'islands-stubs', run: () => checkIslandsAndStubs(board) },
    { id: 'starved-thermals', run: () => checkStarvedThermals(board, options.minThermalSpokes ?? 4) },
    { id: 'paste-apertures', run: () => checkPasteApertures(board) },
    { id: 'via-in-pad', run: () => checkViaInPad(board) },
    { id: 'fiducials', run: () => checkFiducials(board) },
    { id: 'test-point-coverage', run: () => checkTestPointCoverage(board, options.testPointTargetPct ?? 0) },
    { id: 'mounting-holes', run: () => checkMountingHoles(board) },
    { id: 'copper-balance', run: () => checkCopperBalance(board, options.copperBalanceThresholdPct ?? 15) },
    { id: 'hole-plating', run: () => checkHolePlating(board) },
    { id: 'tombstone-risk', run: () => checkTombstoneRisk(board) }
  ];
  if (options.dfmProcess) {
    steps.push({ id: 'dfm-profiles', run: () => checkDfmProfiles(board, { process: options.dfmProcess as 'wave' | 'reflow', ...(options.waveDirectionDeg !== undefined ? { waveDirectionDeg: options.waveDirectionDeg } : {}) }) });
  }
  steps.push(
    { id: 'impedance-documentation', run: () => checkImpedanceDocumentation(board, profile) },
    { id: 'power-traces', run: () => checkPowerTraces(board, options.power ?? {}) }
  );
  return steps;
}

function finalizeDrcReport(
  board: DrcBoard,
  profile: FabCapabilityProfile,
  raw: DrcViolation[],
  stats: DrcCheckStats,
  checksRun: number,
  elapsedMs: number,
  options: DrcRunOptions
): DrcReport {
  let violations = dedupeViolations(raw)
    .map((v) => {
      const severity = options.severityOverrides?.[v.ruleId];
      return severity ? { ...v, severity } : v;
    })
    .filter((v) => !(options.disabledRules ?? []).includes(v.ruleId));
  if (options.region) violations = violations.filter((v) => pointInAabb({ x: v.x, y: v.y }, options.region as Aabb2, 1e-6));

  const waiverResult = options.waiverRegistry
    ? options.waiverRegistry.apply(violations)
    : { active: violations, waived: [] as DrcWaivedEntry[], stale: [] as DrcWaiver[], expired: [] as DrcWaiver[] };
  const active = waiverResult.active;
  const staleWaivers = [...waiverResult.stale, ...waiverResult.expired];
  const groups = groupViolationsBySeverity(active);
  const count = (severity: DrcSeverity): number => active.filter((v) => v.severity === severity).length;
  return {
    boardFingerprint: boardFingerprint(board),
    profileId: profile.id,
    violations: active,
    waived: waiverResult.waived,
    staleWaivers,
    groups,
    stats: {
      total: active.length,
      blockers: count('BLOCKER'),
      errors: count('ERROR'),
      warnings: count('WARNING'),
      infos: count('INFO'),
      waived: waiverResult.waived.length,
      staleWaivers: staleWaivers.length,
      checksRun,
      itemsChecked: stats.itemsChecked,
      elapsedMs: Math.round(Math.max(0, elapsedMs) * 1000) / 1000,
      cacheHit: false
    }
  };
}

function regionKey(region?: Aabb2): string {
  if (!region) return 'all';
  return [region.minX, region.minY, region.maxX, region.maxY].map((v) => roundMm(v, 3).toFixed(3)).join(',');
}

/** Incremental DRC cache keyed by region; invalidated when the board or a region changes. */
export class IncrementalDrcEngine {
  private board: DrcBoard;
  private readonly options: DrcRunOptions;
  private cache = new Map<string, DrcReport>();

  constructor(board: DrcBoardInput | DrcBoard, options: DrcRunOptions = {}) {
    this.board = normalizeDrcBoard(board);
    this.options = options;
  }

  getBoard(): DrcBoard {
    return this.board;
  }

  setBoard(board: DrcBoardInput | DrcBoard): void {
    this.board = normalizeDrcBoard(board);
    this.cache.clear();
  }

  invalidate(region?: Aabb2): void {
    if (!region) {
      this.cache.clear();
      return;
    }
    for (const key of [...this.cache.keys()]) {
      if (key === 'all') {
        this.cache.delete(key);
        continue;
      }
      const parts = key.split(',').map(Number);
      const cachedRegion: Aabb2 = { minX: parts[0] ?? 0, minY: parts[1] ?? 0, maxX: parts[2] ?? 0, maxY: parts[3] ?? 0 };
      if (aabbOverlap(cachedRegion, region)) this.cache.delete(key);
    }
  }

  run(region?: Aabb2): DrcReport {
    const key = regionKey(region);
    const cached = this.cache.get(key);
    if (cached) return { ...cached, stats: { ...cached.stats, cacheHit: true } };
    const report = runDrc(this.board, { ...this.options, ...(region ? { region } : {}) });
    this.cache.set(key, report);
    return report;
  }

  /** Full, uncached sweep required before manufacturing release export. */
  runUncached(region?: Aabb2): DrcReport {
    const report = runDrc(this.board, { ...this.options, ...(region ? { region } : {}) });
    this.cache.set(regionKey(region), report);
    return report;
  }

  cacheSize(): number {
    return this.cache.size;
  }
}

export interface ManufacturingReleaseDrc {
  report: DrcReport;
  fullSweep: true;
  allowed: boolean;
  blockers: number;
  errors: number;
}

/** Item 0377: manufacturing export always forces a full uncached DRC sweep. */
export function runManufacturingReleaseDrc(engine: IncrementalDrcEngine): ManufacturingReleaseDrc {
  engine.run(); // warm cache deliberately ignored
  const report = engine.runUncached();
  return {
    report,
    fullSweep: true,
    allowed: report.violations.length === 0 && report.staleWaivers.length === 0,
    blockers: report.stats.blockers,
    errors: report.stats.errors
  };
}

// ---------------------------------------------------------------------------
// Debounce helper for live DRC while dragging (frame-rate protection)
// ---------------------------------------------------------------------------
export interface DrcScheduler {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export interface DrcDebouncer {
  schedule(): void;
  flush(): void;
  cancel(): void;
  pending(): boolean;
  runCount(): number;
}

const defaultScheduler: DrcScheduler = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>)
};

export function createDrcDebouncer(run: () => void, delayMs = 120, scheduler: DrcScheduler = defaultScheduler): DrcDebouncer {
  let handle: unknown = null;
  let runs = 0;
  const execute = (): void => {
    handle = null;
    runs++;
    run();
  };
  return {
    schedule(): void {
      if (handle !== null) scheduler.clearTimeout(handle);
      handle = scheduler.setTimeout(execute, Math.max(0, delayMs));
    },
    flush(): void {
      if (handle !== null) {
        scheduler.clearTimeout(handle);
        execute();
      }
    },
    cancel(): void {
      if (handle !== null) scheduler.clearTimeout(handle);
      handle = null;
    },
    pending(): boolean {
      return handle !== null;
    },
    runCount(): number {
      return runs;
    }
  };
}

/** Clamp a requested DRC region to the board rectangle. */
export function clampRegion(region: Aabb2, board: DrcBoard): Aabb2 {
  return {
    minX: clamp(region.minX, 0, board.widthMm),
    minY: clamp(region.minY, 0, board.heightMm),
    maxX: clamp(region.maxX, 0, board.widthMm),
    maxY: clamp(region.maxY, 0, board.heightMm)
  };
}
