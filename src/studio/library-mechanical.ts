/* Mechanical & safety integration audits for library footprints:
 * connector board-edge / mating geometry, RF antenna keepouts and
 * high-voltage creepage. (hardening domain 17: 0832 / 0833 / 0834)
 *
 * The dimensional tables are nominal engineering values taken from the
 * connector/module families' published outlines; always re-check the exact
 * vendor drawing before releasing a panel. Creepage bands follow
 * IEC 60664-1 Table 2 (material group IIIa, FR-4) for insulation coordination.
 */

import { rectsOverlap, type RectMm } from './library-footprint.ts';

function round3(v: number): number {
  return Math.round(v * 1000) / 1000;
}

/* ------------------------------------------------------------------ */
/* 0832: connector overhang, board-edge alignment & mating clearance     */
/* ------------------------------------------------------------------ */

export type ConnectorEdge = 'left' | 'right' | 'top' | 'bottom';

export interface ConnectorMechanicalSpec {
  id: string;
  /** Opening in the board edge (mm). */
  cutoutWidthMm: number;
  cutoutHeightMm: number;
  cutoutDepthMm: number;
  /** Connector body depth measured from the board edge onto the PCB (mm). */
  bodyDepthMm: number;
  /** Maximum allowed body overhang past the board edge (mm). */
  maxOverhangMm: number;
  /** Free space required in front of the mating face for the plug (mm). */
  matingClearanceMm: number;
  /** Positional tolerance for edge alignment (mm). */
  edgeToleranceMm: number;
}

/**
 * Nominal mechanical envelopes for the connector families shipped in the
 * library. Cutout sizes match `CONNECTOR_CUTOUT_SPECS` in pcb-footprint-extras;
 * mating clearances are plug + cable-bend allowances, not connector-only.
 */
export const CONNECTOR_MECHANICAL_SPECS: Readonly<Record<
  'usb-c' | 'micro-usb' | 'usb-b' | 'rj45' | 'hdmi' | 'barrel-jack' | 'jst-ph' | 'screw-terminal',
  ConnectorMechanicalSpec
>> = Object.freeze({
  'usb-c': { id: 'usb-c', cutoutWidthMm: 8.94, cutoutHeightMm: 3.26, cutoutDepthMm: 7.35, bodyDepthMm: 7.35, maxOverhangMm: 0.3, matingClearanceMm: 10, edgeToleranceMm: 0.2 },
  'micro-usb': { id: 'micro-usb', cutoutWidthMm: 7.8, cutoutHeightMm: 2.65, cutoutDepthMm: 5.5, bodyDepthMm: 5.5, maxOverhangMm: 0.3, matingClearanceMm: 8, edgeToleranceMm: 0.2 },
  'usb-b': { id: 'usb-b', cutoutWidthMm: 12.0, cutoutHeightMm: 11.0, cutoutDepthMm: 16.4, bodyDepthMm: 16.4, maxOverhangMm: 0.5, matingClearanceMm: 15, edgeToleranceMm: 0.3 },
  rj45: { id: 'rj45', cutoutWidthMm: 16.0, cutoutHeightMm: 13.5, cutoutDepthMm: 21.3, bodyDepthMm: 21.3, maxOverhangMm: 0.5, matingClearanceMm: 25, edgeToleranceMm: 0.3 },
  hdmi: { id: 'hdmi', cutoutWidthMm: 15.0, cutoutHeightMm: 5.5, cutoutDepthMm: 11.5, bodyDepthMm: 11.5, maxOverhangMm: 0.3, matingClearanceMm: 12, edgeToleranceMm: 0.2 },
  'barrel-jack': { id: 'barrel-jack', cutoutWidthMm: 9.0, cutoutHeightMm: 11.0, cutoutDepthMm: 14.4, bodyDepthMm: 14.4, maxOverhangMm: 0.5, matingClearanceMm: 15, edgeToleranceMm: 0.3 },
  'jst-ph': { id: 'jst-ph', cutoutWidthMm: 4.5, cutoutHeightMm: 3.5, cutoutDepthMm: 6.0, bodyDepthMm: 6.0, maxOverhangMm: 0.2, matingClearanceMm: 6, edgeToleranceMm: 0.2 },
  'screw-terminal': { id: 'screw-terminal', cutoutWidthMm: 0, cutoutHeightMm: 0, cutoutDepthMm: 0, bodyDepthMm: 7.6, maxOverhangMm: 0.2, matingClearanceMm: 8, edgeToleranceMm: 0.3 }
});

export interface ConnectorPlacementInput {
  spec: ConnectorMechanicalSpec;
  /** Board outline (mm). */
  board: RectMm;
  /** Connector body outline on the PCB (may extend past the board edge). */
  body: RectMm;
  edge: ConnectorEdge;
  /** Copper, tall components or enclosure features that must stay out of the mating envelope. */
  obstacles?: ReadonlyArray<RectMm>;
}

export interface ConnectorPlacementAudit {
  ok: boolean;
  issues: string[];
  /** Region in front of the connector that the plug sweeps through. */
  matingZone: RectMm;
  /** Positive = body extends past the board edge. */
  overhangMm: number;
}

function connectorMatingZone(spec: ConnectorMechanicalSpec, board: RectMm, body: RectMm, edge: ConnectorEdge): RectMm {
  const clearance = spec.matingClearanceMm;
  const width = spec.cutoutWidthMm > 0 ? spec.cutoutWidthMm : (edge === 'left' || edge === 'right' ? body.h : body.w);
  const centreX = body.x + body.w / 2;
  const centreY = body.y + body.h / 2;
  switch (edge) {
    case 'left': return { x: board.x - clearance, y: centreY - width / 2, w: clearance, h: width };
    case 'right': return { x: board.x + board.w, y: centreY - width / 2, w: clearance, h: width };
    case 'top': return { x: centreX - width / 2, y: board.y - clearance, w: width, h: clearance };
    case 'bottom': return { x: centreX - width / 2, y: board.y + board.h, w: width, h: clearance };
  }
}

/**
 * Verify a connector is edge-aligned, does not overhang more than its housing
 * allows, keeps its cutout inside the body, and leaves the mating envelope free.
 */
export function auditConnectorPlacement(input: ConnectorPlacementInput): ConnectorPlacementAudit {
  const { spec, board, body, edge } = input;
  const issues: string[] = [];
  const tol = spec.edgeToleranceMm;
  const overhangMm = edge === 'left' ? board.x - body.x
    : edge === 'right' ? body.x + body.w - (board.x + board.w)
      : edge === 'top' ? board.y - body.y
        : body.y + body.h - (board.y + board.h);
  if (overhangMm < -tol) issues.push(`Connector is inset ${round3(-overhangMm)} mm from the ${edge} board edge; the cutout will not open`);
  if (overhangMm > spec.maxOverhangMm + tol) issues.push(`Connector overhangs the ${edge} edge by ${round3(overhangMm)} mm (max ${spec.maxOverhangMm} mm)`);
  // Perpendicular alignment: the housing must sit fully on the board.
  if (edge === 'left' || edge === 'right') {
    if (body.y < board.y - tol || body.y + body.h > board.y + board.h + tol) issues.push(`Connector body is not aligned with the ${edge} board edge`);
  } else if (body.x < board.x - tol || body.x + body.w > board.x + board.w + tol) {
    issues.push(`Connector body is not aligned with the ${edge} board edge`);
  }
  // Cutout sanity: the opening must be inside the housing and no deeper than it.
  if (spec.cutoutWidthMm > 0) {
    const spanAlongEdge = edge === 'left' || edge === 'right' ? body.h : body.w;
    if (spec.cutoutWidthMm > spanAlongEdge + tol) issues.push(`Cutout width ${spec.cutoutWidthMm} mm exceeds connector body span ${round3(spanAlongEdge)} mm`);
    if (spec.cutoutDepthMm > spec.bodyDepthMm + tol) issues.push(`Cutout depth ${spec.cutoutDepthMm} mm exceeds connector body depth ${spec.bodyDepthMm} mm`);
  }
  const matingZone = connectorMatingZone(spec, board, body, edge);
  (input.obstacles ?? []).forEach((obstacle, index) => {
    if (rectsOverlap(obstacle, matingZone)) issues.push(`Mating clearance blocked by obstacle ${index} (${round3(obstacle.x)},${round3(obstacle.y)} ${round3(obstacle.w)}x${round3(obstacle.h)} mm)`);
  });
  return { ok: issues.length === 0, issues, matingZone, overhangMm: round3(overhangMm) };
}

/* ------------------------------------------------------------------ */
/* 0833: RF module antenna keepouts                                    */
/* ------------------------------------------------------------------ */

export type RfAntennaKind = 'pcb-trace' | 'chip' | 'external-connector' | 'none';
export type ModuleEdge = 'top' | 'bottom' | 'left' | 'right';

export interface RfModuleSpec {
  id: string;
  name: string;
  bodyWidthMm: number;
  bodyHeightMm: number;
  antennaKind: RfAntennaKind;
  antennaEdge: ModuleEdge;
  /** [width along the edge, depth outward] in mm; mandatory for PCB/chip antennas. */
  keepoutMm: [number, number] | null;
  note?: string;
}

/** RF modules in the library with their mandatory host-PCB keepout requirement. */
export const RF_MODULE_SPECS: Readonly<Record<string, RfModuleSpec>> = Object.freeze({
  'esp32-wroom-32': { id: 'esp32-wroom-32', name: 'ESP32-WROOM-32', bodyWidthMm: 18.0, bodyHeightMm: 25.5, antennaKind: 'pcb-trace', antennaEdge: 'top', keepoutMm: [18.0, 6.0] },
  'esp32-wroom-32ue': { id: 'esp32-wroom-32ue', name: 'ESP32-WROOM-32UE', bodyWidthMm: 18.0, bodyHeightMm: 19.2, antennaKind: 'external-connector', antennaEdge: 'top', keepoutMm: null, note: 'Ships without antenna; U.FL connector needs no PCB keepout.' },
  'esp-01s': { id: 'esp-01s', name: 'ESP-01S', bodyWidthMm: 14.4, bodyHeightMm: 24.6, antennaKind: 'pcb-trace', antennaEdge: 'top', keepoutMm: [14.4, 6.0] },
  'nrf24l01-pa-lna': { id: 'nrf24l01-pa-lna', name: 'nRF24L01+ PA/LNA', bodyWidthMm: 16.5, bodyHeightMm: 45.5, antennaKind: 'external-connector', antennaEdge: 'top', keepoutMm: null, note: 'RP-SMA connector; antenna is external.' },
  'ra-02-lora': { id: 'ra-02-lora', name: 'Ra-02 SX1278 LoRa', bodyWidthMm: 17.5, bodyHeightMm: 16.0, antennaKind: 'external-connector', antennaEdge: 'top', keepoutMm: null, note: 'IPEX/u.FL antenna pad.' },
  'rfm95w': { id: 'rfm95w', name: 'RFM95W LoRa', bodyWidthMm: 16.0, bodyHeightMm: 16.0, antennaKind: 'pcb-trace', antennaEdge: 'top', keepoutMm: [16.0, 5.0] },
  'hc-05': { id: 'hc-05', name: 'HC-05 Bluetooth', bodyWidthMm: 15.0, bodyHeightMm: 27.0, antennaKind: 'pcb-trace', antennaEdge: 'top', keepoutMm: [15.0, 5.0] }
});

/** Host-PCB keepout rectangle for a module placed with its body centred at `origin`. */
export function antennaKeepoutRect(spec: RfModuleSpec, origin: { x: number; y: number } = { x: 0, y: 0 }): RectMm | null {
  if (!spec.keepoutMm) return null;
  const [width, depth] = spec.keepoutMm;
  if (!(width > 0) || !(depth > 0)) return null;
  const halfW = spec.bodyWidthMm / 2;
  const halfH = spec.bodyHeightMm / 2;
  switch (spec.antennaEdge) {
    case 'top': return { x: origin.x - width / 2, y: origin.y + halfH, w: width, h: depth };
    case 'bottom': return { x: origin.x - width / 2, y: origin.y - halfH - depth, w: width, h: depth };
    case 'left': return { x: origin.x - halfW - depth, y: origin.y - width / 2, w: depth, h: width };
    case 'right': return { x: origin.x + halfW, y: origin.y - width / 2, w: depth, h: width };
  }
}

export interface RfKeepoutAudit {
  ok: boolean;
  keepout: RectMm | null;
  issues: string[];
}

/**
 * Verify a module's antenna keepout is declared, well-formed and free of
 * copper, ground pour, components or metal that would detune the antenna.
 */
export function auditRfAntennaKeepout(spec: RfModuleSpec, obstacles: ReadonlyArray<RectMm> = [], origin: { x: number; y: number } = { x: 0, y: 0 }): RfKeepoutAudit {
  const issues: string[] = [];
  if (spec.antennaKind === 'pcb-trace' || spec.antennaKind === 'chip') {
    if (!spec.keepoutMm) issues.push(`${spec.id}: ${spec.antennaKind} antenna has no mandatory keepout`);
  }
  const keepout = antennaKeepoutRect(spec, origin);
  if (spec.keepoutMm && !keepout) issues.push(`${spec.id}: keepout dimensions must be positive`);
  if (keepout) {
    obstacles.forEach((obstacle, index) => {
      if (rectsOverlap(obstacle, keepout)) issues.push(`${spec.id}: obstacle ${index} overlaps antenna keepout`);
    });
  }
  return { ok: issues.length === 0, keepout, issues };
}

/* ------------------------------------------------------------------ */
/* 0834: high-voltage creepage & slots                                 */
/* ------------------------------------------------------------------ */

export interface CreepageBand {
  maxVoltageV: number;
  /** Minimum creepage, pollution degree 2 (mm). */
  pollution2Mm: number;
  /** Minimum creepage, pollution degree 3 (mm). */
  pollution3Mm: number;
}

/** IEC 60664-1 Table 2 creepage for material group IIIa (FR-4), 1 mm working voltage bands. */
export const CREEPAGE_BANDS: ReadonlyArray<CreepageBand> = Object.freeze([
  { maxVoltageV: 10, pollution2Mm: 0.08, pollution3Mm: 0.4 },
  { maxVoltageV: 50, pollution2Mm: 0.6, pollution3Mm: 1.5 },
  { maxVoltageV: 100, pollution2Mm: 0.6, pollution3Mm: 1.5 },
  { maxVoltageV: 125, pollution2Mm: 0.6, pollution3Mm: 1.5 },
  { maxVoltageV: 160, pollution2Mm: 1.0, pollution3Mm: 2.0 },
  { maxVoltageV: 250, pollution2Mm: 1.25, pollution3Mm: 2.5 },
  { maxVoltageV: 320, pollution2Mm: 1.6, pollution3Mm: 3.2 },
  { maxVoltageV: 400, pollution2Mm: 2.0, pollution3Mm: 4.0 },
  { maxVoltageV: 500, pollution2Mm: 2.5, pollution3Mm: 5.0 },
  { maxVoltageV: 630, pollution2Mm: 3.2, pollution3Mm: 6.4 },
  { maxVoltageV: 800, pollution2Mm: 4.0, pollution3Mm: 8.0 },
  { maxVoltageV: 1000, pollution2Mm: 5.0, pollution3Mm: 10.0 }
]);

export interface CreepageOptions {
  pollutionDegree?: 1 | 2 | 3;
  /** Conformal coating reduces surface creepage toward clearance. */
  coated?: boolean;
}

/** Minimum surface creepage (mm) for a working voltage; interpolates linearly above 1 kV. */
export function creepageMmForVoltage(workingVoltageV: number, opts: CreepageOptions = {}): number {
  const voltage = Number.isFinite(workingVoltageV) ? Math.max(0, workingVoltageV) : 0;
  const band = CREEPAGE_BANDS.find((b) => voltage <= b.maxVoltageV);
  let base: number;
  if (band) {
    base = opts.pollutionDegree === 3 ? band.pollution3Mm : opts.pollutionDegree === 1 ? band.pollution2Mm * 0.5 : band.pollution2Mm;
  } else {
    const last = CREEPAGE_BANDS[CREEPAGE_BANDS.length - 1];
    const lastV = last?.maxVoltageV ?? 1000;
    const lastMm = last ? (opts.pollutionDegree === 3 ? last.pollution3Mm : last.pollution2Mm) : 5;
    base = lastMm + (voltage - lastV) * 0.005;
  }
  return round3(opts.coated ? Math.max(0.05, base / 2) : base);
}

/** Shortest edge-to-edge distance between two rectangles (0 when they overlap). */
export function rectEdgeGapMm(a: RectMm, b: RectMm): number {
  const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
  return round3(Math.hypot(dx, dy));
}

export interface CreepageInput {
  workingVoltageV: number;
  padA: RectMm;
  padB: RectMm;
  /** Depth of a milled slot between the conductors (mm); surface path counts it twice. */
  slotDepthMm?: number;
  coated?: boolean;
  pollutionDegree?: 1 | 2 | 3;
}

export interface CreepageAudit {
  ok: boolean;
  requiredMm: number;
  airGapMm: number;
  surfacePathMm: number;
  issues: string[];
}

/**
 * Verify two conductors at different potentials meet the required creepage.
 * A slot between them lengthens the surface path by twice its depth.
 */
export function auditCreepage(input: CreepageInput): CreepageAudit {
  const requiredMm = creepageMmForVoltage(input.workingVoltageV, {
    ...(input.coated !== undefined ? { coated: input.coated } : {}),
    ...(input.pollutionDegree !== undefined ? { pollutionDegree: input.pollutionDegree } : {})
  });
  const airGapMm = rectEdgeGapMm(input.padA, input.padB);
  const slotDepthMm = Math.max(0, input.slotDepthMm ?? 0);
  const surfacePathMm = round3(airGapMm + 2 * slotDepthMm);
  const issues: string[] = [];
  if (airGapMm <= 0) {
    issues.push(`Conductors overlap (air gap ${airGapMm} mm) — this is a short, not a creepage problem`);
  } else {
    if (airGapMm < 0.2) issues.push(`Air gap ${airGapMm} mm is below the 0.2 mm fabrication minimum`);
    if (surfacePathMm < requiredMm) {
      if (slotDepthMm <= 0) issues.push(`Surface path ${airGapMm} mm < required ${requiredMm} mm at ${input.workingVoltageV} V; add a creepage slot or increase spacing`);
      else issues.push(`Surface path ${surfacePathMm} mm < required ${requiredMm} mm at ${input.workingVoltageV} V; deepen the slot or increase spacing`);
    }
  }
  return { ok: issues.length === 0, requiredMm, airGapMm, surfacePathMm, issues };
}

export interface HighVoltagePartSpec {
  id: string;
  name: string;
  workingVoltageV: number;
  /** Edge-to-edge surface gap between the opposite-polarity conductors (mm). */
  padGapMm: number;
  /** Milled slot depth between the conductors (mm). */
  slotDepthMm?: number;
  /** Isolation is inside the package (optocoupler); external creepage does not apply. */
  packageIsolated?: boolean;
}

/** High-voltage parts shipped in the library, with their spacing data. */
export const HIGH_VOLTAGE_PART_SPECS: ReadonlyArray<HighVoltagePartSpec> = Object.freeze([
  { id: 'relay-spdt-srd', name: 'SRD SPDT relay (coil → contact)', workingVoltageV: 250, padGapMm: 6.0, slotDepthMm: 1.0 },
  { id: 'optocoupler-pc817', name: 'PC817 optocoupler', workingVoltageV: 3750, padGapMm: 5.0, packageIsolated: true },
  { id: 'mains-terminal-5.08', name: '5.08 mm screw terminal (L → N)', workingVoltageV: 250, padGapMm: 3.5 },
  { id: 'fuse-5x20', name: '5×20 fuse holder', workingVoltageV: 250, padGapMm: 20.0 },
  { id: 'mov-14d471k', name: 'MOV 14D471K', workingVoltageV: 300, padGapMm: 8.0 },
  { id: 'bridge-rb400vam', name: 'RB400VAM bridge (AC1 → AC2)', workingVoltageV: 400, padGapMm: 2.0, slotDepthMm: 1.5 }
]);

export interface HighVoltagePartAudit extends CreepageAudit {
  id: string;
  name: string;
}

/** Run the creepage audit across the built-in high-voltage parts. */
export function auditHighVoltageParts(specs: ReadonlyArray<HighVoltagePartSpec> = HIGH_VOLTAGE_PART_SPECS): HighVoltagePartAudit[] {
  return specs.map((spec) => {
    const base: CreepageAudit = spec.packageIsolated
      ? { ok: true, requiredMm: 0, airGapMm: spec.padGapMm, surfacePathMm: spec.padGapMm, issues: [] }
      : auditCreepage({
        workingVoltageV: spec.workingVoltageV,
        padA: { x: 0, y: 0, w: 1, h: 1 },
        padB: { x: spec.padGapMm + 1, y: 0, w: 1, h: 1 },
        ...(spec.slotDepthMm !== undefined ? { slotDepthMm: spec.slotDepthMm } : {})
      });
    return { id: spec.id, name: spec.name, ...base };
  });
}
