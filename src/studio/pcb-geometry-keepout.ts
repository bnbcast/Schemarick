/* Layer/type-scoped keepout zones, fiducial & tooling-hole clearance, and panelization
 * metadata validation (strict TS, zero deps).
 */

import {
  pointInPolygon,
  pointPolygonDistance,
  polygonsIntersect,
  type Polygon,
  type Pt
} from './pcb-geometry-polygon.ts';
import { nearlyZero } from './numeric.ts';

/* ------------------------------------------------------------------ */
/* 0268: keepout zones scoped by layer and object type                 */
/* ------------------------------------------------------------------ */

export type KeepoutObjectType = 'copper' | 'via' | 'footprint' | 'pour';

export interface KeepoutZone {
  id: string;
  /** Copper layer name, or 'all' for every layer. */
  layer: string | 'all';
  /** Object types forbidden inside this zone. */
  types: KeepoutObjectType[];
  points: Polygon;
}

export interface KeepoutObject {
  id: string;
  type: KeepoutObjectType;
  layer: string;
  points: Polygon;
}

export interface KeepoutViolation {
  objectId: string;
  keepoutId: string;
  type: KeepoutObjectType;
  layer: string;
}

/** True when an object is forbidden by a specific keepout zone. */
export function violatesKeepout(obj: KeepoutObject, zone: KeepoutZone): boolean {
  if (!zone.types.includes(obj.type)) return false;
  if (zone.layer !== 'all' && zone.layer !== obj.layer) return false;
  return polygonsIntersect(obj.points, zone.points);
}

export function findKeepoutViolations(objects: KeepoutObject[], zones: KeepoutZone[]): KeepoutViolation[] {
  const out: KeepoutViolation[] = [];
  for (const obj of objects) {
    for (const zone of zones) {
      if (violatesKeepout(obj, zone)) out.push({ objectId: obj.id, keepoutId: zone.id, type: obj.type, layer: obj.layer });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* 0278: fiducials and tooling holes with keepout clearance           */
/* ------------------------------------------------------------------ */

export interface FiducialSpec {
  id: string;
  center: Pt;
  /** Copper dot radius (mm). */
  copperRadiusMm: number;
  /** Solder-mask opening radius; defaults to copper radius + 0.05. */
  maskOpeningRadiusMm?: number;
}

export interface ToolingHoleSpec {
  id: string;
  center: Pt;
  drillMm: number;
  plated?: boolean;
}

export interface FiducialRules {
  edgeClearanceMm: number;
  smdPadClearanceMm: number;
  toolingHoleEdgeClearanceMm: number;
  fiducialToHoleClearanceMm: number;
}

export const DEFAULT_FIDUCIAL_RULES: FiducialRules = {
  edgeClearanceMm: 1.0,
  smdPadClearanceMm: 0.5,
  toolingHoleEdgeClearanceMm: 0.5,
  fiducialToHoleClearanceMm: 1.0
};

export interface FiducialValidation {
  ok: boolean;
  errors: string[];
}

/** Validate fiducial and tooling-hole placement against board edges and SMD pads. */
export function validateFiducialsAndToolingHoles(input: {
  fiducials: FiducialSpec[];
  toolingHoles: ToolingHoleSpec[];
  board: { widthMm: number; heightMm: number };
  smdPads: Array<{ id: string; points: Polygon }>;
  rules?: Partial<FiducialRules>;
}): FiducialValidation {
  const rules: FiducialRules = { ...DEFAULT_FIDUCIAL_RULES, ...input.rules };
  const errors: string[] = [];
  const { widthMm, heightMm } = input.board;
  for (const f of input.fiducials) {
    const r = f.maskOpeningRadiusMm ?? f.copperRadiusMm + 0.05;
    if (!(f.copperRadiusMm > 0) || !Number.isFinite(r)) { errors.push(`Fiducial ${f.id} has invalid radius.`); continue; }
    const edge = Math.min(f.center.x, widthMm - f.center.x, f.center.y, heightMm - f.center.y) - r;
    if (edge < rules.edgeClearanceMm) errors.push(`Fiducial ${f.id} is ${edge.toFixed(3)} mm from the edge; requires ${rules.edgeClearanceMm} mm.`);
    for (const pad of input.smdPads) {
      if (pointInPolygon(f.center, pad.points)) { errors.push(`Fiducial ${f.id} sits on SMD pad ${pad.id}.`); continue; }
      const clear = pointPolygonDistance(f.center, pad.points) - r;
      if (clear < rules.smdPadClearanceMm) errors.push(`Fiducial ${f.id} is ${clear.toFixed(3)} mm from SMD pad ${pad.id}; requires ${rules.smdPadClearanceMm} mm.`);
    }
    for (const hole of input.toolingHoles) {
      const clear = Math.hypot(f.center.x - hole.center.x, f.center.y - hole.center.y) - r - hole.drillMm / 2;
      if (clear < rules.fiducialToHoleClearanceMm) errors.push(`Fiducial ${f.id} is too close to tooling hole ${hole.id}.`);
    }
  }
  for (const h of input.toolingHoles) {
    const r = h.drillMm / 2;
    if (!(h.drillMm > 0)) { errors.push(`Tooling hole ${h.id} has invalid drill.`); continue; }
    const edge = Math.min(h.center.x, widthMm - h.center.x, h.center.y, heightMm - h.center.y) - r;
    if (edge < rules.toolingHoleEdgeClearanceMm) errors.push(`Tooling hole ${h.id} is ${edge.toFixed(3)} mm from the edge; requires ${rules.toolingHoleEdgeClearanceMm} mm.`);
    for (const pad of input.smdPads) {
      const clear = pointPolygonDistance(h.center, pad.points) - r;
      if (clear < rules.smdPadClearanceMm) errors.push(`Tooling hole ${h.id} is ${clear.toFixed(3)} mm from SMD pad ${pad.id}.`);
    }
  }
  return { ok: errors.length === 0, errors };
}

/* ------------------------------------------------------------------ */
/* 0279: panelization metadata + edge-clearance validation             */
/* ------------------------------------------------------------------ */

export interface PanelizationPlan {
  panelW: number;
  panelH: number;
  boardW: number;
  boardH: number;
  cols: number;
  rows: number;
  mode: 'v-score' | 'mouse-bite';
  railMm: number;
  gapMm: number;
  vScoreLinesMm: { x: number[]; y: number[] };
  mouseBiteCentersMm: Array<{ x: number; y: number }>;
  /** Breakaway tab width for mouse-bite panels (mm). */
  tabWidthMm?: number;
  /** Minimum distance from board features to the routed edge (mm). */
  boardEdgeClearanceMm?: number;
  /** Component/pad polygons to check against the routed edge. */
  features?: Array<{ id: string; points: Polygon }>;
}

export interface PanelizationValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
  boardCount: number;
}

/** Validate panel rails, webs, V-score/mouse-bite metadata and board edge clearance. */
export function validatePanelization(
  plan: PanelizationPlan,
  limits?: { minRailMm?: number; minWebMm?: number; minTabWidthMm?: number }
): PanelizationValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const minRail = limits?.minRailMm ?? 3;
  const minWeb = limits?.minWebMm ?? 1.6;
  const minTab = limits?.minTabWidthMm ?? 5;
  const boardCount = plan.cols * plan.rows;
  if (!(plan.cols >= 1) || !(plan.rows >= 1)) errors.push('Panel needs at least one board in each direction.');
  if (!(plan.railMm >= minRail)) errors.push(`Rail ${plan.railMm} mm is below the ${minRail} mm minimum.`);
  if (plan.mode === 'mouse-bite') {
    if (!(plan.gapMm >= minWeb)) errors.push(`Board gap ${plan.gapMm} mm is below the ${minWeb} mm web minimum.`);
    const expectedTabs = Math.max(0, plan.cols - 1) * plan.rows;
    if (plan.mouseBiteCentersMm.length !== expectedTabs) errors.push(`Expected ${expectedTabs} mouse-bite tabs, got ${plan.mouseBiteCentersMm.length}.`);
    const tabW = plan.tabWidthMm ?? 0;
    if (!(tabW >= minTab)) errors.push(`Breakaway tab width ${tabW} mm is below the ${minTab} mm minimum.`);
  } else {
    if (!nearlyZero(plan.gapMm)) warnings.push('V-score panels normally have zero board gap.');
    const expectedX = plan.cols + 1;
    const expectedY = plan.rows + 1;
    if (plan.vScoreLinesMm.x.length !== expectedX || plan.vScoreLinesMm.y.length !== expectedY) {
      errors.push(`V-score line count mismatch (expected ${expectedX}×${expectedY}).`);
    }
  }
  const neededW = plan.railMm * 2 + plan.cols * plan.boardW + Math.max(0, plan.cols - 1) * plan.gapMm;
  const neededH = plan.railMm * 2 + plan.rows * plan.boardH + Math.max(0, plan.rows - 1) * plan.gapMm;
  if (Math.abs(neededW - plan.panelW) > 0.01 || Math.abs(neededH - plan.panelH) > 0.01) {
    errors.push(`Panel size ${plan.panelW}×${plan.panelH} does not match content ${neededW.toFixed(2)}×${neededH.toFixed(2)}.`);
  }
  const edgeClear = plan.boardEdgeClearanceMm ?? 0.3;
  for (const f of plan.features ?? []) {
    for (let c = 0; c < plan.cols; c++) {
      for (let r = 0; r < plan.rows; r++) {
        const x0 = plan.railMm + c * (plan.boardW + plan.gapMm);
        const y0 = plan.railMm + r * (plan.boardH + plan.gapMm);
        const local: Polygon = f.points.map((p) => ({ x: p.x + x0, y: p.y + y0 }));
        // Feature must keep the routed-edge clearance inside its own board cell.
        for (const p of local) {
          const edge = Math.min(p.x - x0, x0 + plan.boardW - p.x, p.y - y0, y0 + plan.boardH - p.y);
          if (edge < edgeClear) {
            errors.push(`Feature ${f.id} on board ${c},${r} is ${edge.toFixed(3)} mm from the routed edge; requires ${edgeClear} mm.`);
            break;
          }
        }
      }
    }
  }
  return { ok: errors.length === 0, errors, warnings, boardCount };
}
