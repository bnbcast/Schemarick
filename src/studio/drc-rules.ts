/* DRC rule registry, fabrication capability profiles and IPC-2221/2152 engineering
 * calculators for Schemarick Studio. Zero dependencies; deterministic tables.
 *
 * Standards note: the IPC tables below are engineering approximations of the published
 * curves, adequate for interactive DRC and unit-tested for monotonicity. They are not a
 * substitute for the official IPC documents or a fab's DFM report.
 */
import { clamp, finiteOr, roundMm, stableHash, unique } from './drc-util.ts';
import { SchemarickError } from './errors.ts';

// ---------------------------------------------------------------------------
// Rule identity, severity & references (every violation links back to one rule)
// ---------------------------------------------------------------------------
export type DrcSeverity = 'BLOCKER' | 'ERROR' | 'WARNING' | 'INFO';

export type DrcRuleCategory =
  | 'clearance'
  | 'manufacturing'
  | 'ipc'
  | 'assembly'
  | 'dfm'
  | 'electrical'
  | 'documentation'
  | 'bom';

export interface DrcRuleDefinition {
  id: string;
  title: string;
  severity: DrcSeverity;
  category: DrcRuleCategory;
  /** IPC / industry clause, when the rule encodes a standard. */
  ipcRef?: string;
  /** Fabricator capability reference, when the rule is fab-driven. */
  fabRef?: string;
  /** Human-readable remediation hint. */
  hint: string;
}

export const DRC_RULES: ReadonlyArray<DrcRuleDefinition> = [
  { id: 'DRC-CLR-001', title: 'Pad-to-pad clearance', severity: 'ERROR', category: 'clearance', ipcRef: 'IPC-2221B §6.3', hint: 'Increase pad spacing or reduce pad size.' },
  { id: 'DRC-CLR-002', title: 'Track-to-track clearance', severity: 'ERROR', category: 'clearance', ipcRef: 'IPC-2221B §6.3', hint: 'Reroute or narrow the traces.' },
  { id: 'DRC-CLR-003', title: 'Pad-to-track clearance', severity: 'ERROR', category: 'clearance', ipcRef: 'IPC-2221B §6.3', hint: 'Move the trace away from the pad.' },
  { id: 'DRC-CLR-004', title: 'Copper-to-board-edge clearance', severity: 'ERROR', category: 'manufacturing', ipcRef: 'IPC-2221B §6.3', hint: 'Pull copper inside the routed or V-scored edge.' },
  { id: 'DRC-CLR-005', title: 'High-voltage spacing (IPC-2221)', severity: 'BLOCKER', category: 'ipc', ipcRef: 'IPC-2221B Table 6-1', hint: 'Increase spacing or add conformal coating / slotting.' },
  { id: 'DRC-MFG-001', title: 'Minimum trace width', severity: 'ERROR', category: 'manufacturing', fabRef: 'Fab minimum trace width', hint: 'Widen the trace or select a finer-line fab.' },
  { id: 'DRC-MFG-002', title: 'Minimum drill diameter', severity: 'ERROR', category: 'manufacturing', fabRef: 'Fab minimum drill', hint: 'Use a larger drill or a fab with microvias.' },
  { id: 'DRC-MFG-003', title: 'Minimum annular ring', severity: 'ERROR', category: 'manufacturing', ipcRef: 'IPC-6012 Class 2/3', hint: 'Enlarge the pad or reduce the drill.' },
  { id: 'DRC-MFG-004', title: 'Hole-to-hole clearance', severity: 'ERROR', category: 'manufacturing', fabRef: 'Fab hole-to-hole spacing', hint: 'Move the holes apart to avoid drill-wall blowout.' },
  { id: 'DRC-MFG-005', title: 'Drill aspect ratio', severity: 'ERROR', category: 'manufacturing', fabRef: 'Fab maximum aspect ratio', hint: 'Thin the board or enlarge the drill.' },
  { id: 'DRC-MFG-006', title: 'Solder-mask sliver', severity: 'WARNING', category: 'manufacturing', fabRef: 'Fab minimum mask sliver', hint: 'Merge the mask openings or increase pad spacing.' },
  { id: 'DRC-MFG-007', title: 'Solder-mask registration margin', severity: 'WARNING', category: 'manufacturing', fabRef: 'Fab mask registration', hint: 'Increase mask expansion or verify registration.' },
  { id: 'DRC-IPC-001', title: 'Trace current-carrying capacity', severity: 'ERROR', category: 'ipc', ipcRef: 'IPC-2221B §6.2 / IPC-2152', hint: 'Widen the trace, add copper, or lower the current.' },
  { id: 'DRC-IPC-002', title: 'Plane thermal spreading margin', severity: 'WARNING', category: 'ipc', ipcRef: 'IPC-2152 / MIL-HDBK-1547', hint: 'Add copper area or thermal vias to spread heat.' },
  { id: 'DRC-ASY-001', title: 'Silkscreen over pad', severity: 'WARNING', category: 'assembly', hint: 'Clip silkscreen away from exposed pads.' },
  { id: 'DRC-ASY-002', title: 'Silkscreen over untented via', severity: 'WARNING', category: 'assembly', hint: 'Tent the via or remove the silk.' },
  { id: 'DRC-ASY-003', title: 'Silkscreen outside board outline', severity: 'WARNING', category: 'assembly', hint: 'Move the legend inside the board outline.' },
  { id: 'DRC-ASY-004', title: 'Courtyard overlap / collision', severity: 'WARNING', category: 'assembly', ipcRef: 'IPC-7351 courtyard', hint: 'Increase placement spacing.' },
  { id: 'DRC-ASY-005', title: 'Component height exceeds enclosure', severity: 'ERROR', category: 'assembly', hint: 'Lower the part or raise the enclosure Z-height.' },
  { id: 'DRC-ASY-006', title: 'SMD pad missing paste aperture', severity: 'ERROR', category: 'assembly', ipcRef: 'IPC-7525 stencil design', hint: 'Add a paste aperture or mark the pad no-paste intentionally.' },
  { id: 'DRC-ASY-007', title: 'Paste aperture on non-SMD pad', severity: 'WARNING', category: 'assembly', ipcRef: 'IPC-7525 stencil design', hint: 'Remove the paste aperture from through-hole pads.' },
  { id: 'DRC-ASY-008', title: 'Tombstone thermal imbalance', severity: 'WARNING', category: 'assembly', ipcRef: 'IPC-7351 land pattern', hint: 'Balance thermal relief / copper on both pads.' },
  { id: 'DRC-ASY-009', title: 'Via-in-pad requires POFV or resin fill', severity: 'WARNING', category: 'assembly', ipcRef: 'IPC-4761', hint: 'Cap and fill the via or move it out of the pad.' },
  { id: 'DRC-ASY-010', title: 'Fiducial presence / diameter', severity: 'WARNING', category: 'assembly', ipcRef: 'IPC-7351 fiducials', hint: 'Add three 1 mm fiducials for fine-pitch/BGA assembly.' },
  { id: 'DRC-ASY-011', title: 'Test-point coverage below DFT target', severity: 'WARNING', category: 'assembly', ipcRef: 'IPC-2222 DFT', hint: 'Add accessible test points or lower the DFT target.' },
  { id: 'DRC-ASY-012', title: 'Mounting-hole copper clearance', severity: 'ERROR', category: 'assembly', hint: 'Clear copper under the screw head / washer.' },
  { id: 'DRC-ASY-013', title: 'DFM profile mismatch (wave/reflow)', severity: 'WARNING', category: 'dfm', ipcRef: 'IPC-7351 / IPC-2222', hint: 'Rotate or respace pads for the chosen soldering process.' },
  { id: 'DRC-ELE-001', title: 'Unrouted airwire', severity: 'BLOCKER', category: 'electrical', hint: 'Route the connection before release.' },
  { id: 'DRC-ELE-002', title: 'Short between distinct nets', severity: 'BLOCKER', category: 'electrical', hint: 'Remove the overlapping copper or merge the nets intentionally.' },
  { id: 'DRC-ELE-003', title: 'Isolated copper island', severity: 'WARNING', category: 'electrical', hint: 'Delete the island or stitch it to a net.' },
  { id: 'DRC-ELE-004', title: 'Dangling trace stub (antenna)', severity: 'WARNING', category: 'electrical', hint: 'Remove the stub or terminate it on a pad/via.' },
  { id: 'DRC-ELE-005', title: 'Starved thermal relief', severity: 'WARNING', category: 'electrical', hint: 'Add spokes (typically 4) to the plane relief.' },
  { id: 'DRC-ELE-006', title: 'Copper imbalance (board bow/twist)', severity: 'WARNING', category: 'electrical', ipcRef: 'IPC-6012 warp/twist', hint: 'Balance copper or add thieving on the light side.' },
  { id: 'DRC-ELE-007', title: 'Plated / non-plated hole tagging', severity: 'ERROR', category: 'manufacturing', ipcRef: 'IPC-6012 §3.2', hint: 'Tag mounting holes NPTH unless intentionally grounded.' },
  { id: 'DRC-DOC-001', title: 'Impedance-controlled layer documentation', severity: 'WARNING', category: 'documentation', ipcRef: 'IPC-2221B §6.4', hint: 'Add target Ω, width, layer and reference plane to the fab notes.' },
  { id: 'DRC-BOM-001', title: 'BOM lifecycle risk (NRND/EOL)', severity: 'ERROR', category: 'bom', hint: 'Find an alternate part or approve an explicit waiver.' },
  { id: 'DRC-BOM-002', title: 'BOM compliance metadata', severity: 'ERROR', category: 'bom', hint: 'Record RoHS/REACH/conflict-mineral status or waive it.' }
];

const RULE_INDEX = new Map(DRC_RULES.map((r) => [r.id, r]));

export function getDrcRule(id: string): DrcRuleDefinition {
  const rule = RULE_INDEX.get(id);
  if (!rule) throw new Error(`Unknown DRC rule id: ${id}`);
  return rule;
}

export function listDrcRuleIds(): string[] {
  return DRC_RULES.map((r) => r.id);
}

/** Reference line shown next to a violation (rule ID + IPC/fab clause + link). */
export function ruleReferenceUrl(id: string, profile?: FabCapabilityProfile): string {
  const rule = getDrcRule(id);
  if (rule.fabRef && profile) return profile.docsUrl;
  return 'https://www.ipc.org/';
}

export function formatRuleReference(id: string, profile?: FabCapabilityProfile): string {
  const rule = getDrcRule(id);
  const refs = [rule.ipcRef, rule.fabRef].filter((r): r is string => Boolean(r));
  const url = ruleReferenceUrl(id, profile);
  return `${rule.id}${refs.length > 0 ? ` (${refs.join('; ')})` : ''} <${url}>`;
}

// ---------------------------------------------------------------------------
// Fabrication capability profiles
// ---------------------------------------------------------------------------
export interface FabCapabilityProfile {
  id: string;
  name: string;
  vendor: string;
  /** Copper feature limits. */
  minTraceWidthMm: number;
  minSpacingMm: number;
  minPadToPadMm: number;
  minPadToTraceMm: number;
  minDrillMm: number;
  maxAspectRatio: number;
  minAnnularRingMm: number;
  /** Hole wall integrity. */
  minHoleToHoleSameNetMm: number;
  minHoleToHoleDifferentNetMm: number;
  /** IPC-6012 performance class when the profile encodes one. */
  ipcClass?: 2 | 3;
  /** Mechanical clearances. */
  minEdgeClearanceRoutedMm: number;
  minEdgeClearanceVscoreMm: number;
  minBoardThicknessMm: number;
  maxBoardThicknessMm: number;
  /** Solder mask. */
  minMaskSliverMm: number;
  minMaskRegistrationMm: number;
  /** Process capabilities. */
  supportsVscore: boolean;
  viaInPadRequiresFill: boolean;
  impedanceDocsRequired: boolean;
  docsUrl: string;
}

export const FAB_PROFILES: Readonly<Record<string, FabCapabilityProfile>> = {
  jlcpcb: {
    id: 'jlcpcb', name: 'JLCPCB Standard', vendor: 'JLCPCB',
    minTraceWidthMm: 0.127, minSpacingMm: 0.127, minPadToPadMm: 0.15, minPadToTraceMm: 0.127,
    minDrillMm: 0.2, maxAspectRatio: 8, minAnnularRingMm: 0.13,
    minHoleToHoleSameNetMm: 0.25, minHoleToHoleDifferentNetMm: 0.5,
    minEdgeClearanceRoutedMm: 0.2, minEdgeClearanceVscoreMm: 0.4,
    minBoardThicknessMm: 0.4, maxBoardThicknessMm: 3.2,
    minMaskSliverMm: 0.1, minMaskRegistrationMm: 0.05,
    supportsVscore: true, viaInPadRequiresFill: true, impedanceDocsRequired: true,
    docsUrl: 'https://jlcpcb.com/capabilities/pcb-capabilities'
  },
  pcbway: {
    id: 'pcbway', name: 'PCBWay Standard', vendor: 'PCBWay',
    minTraceWidthMm: 0.1, minSpacingMm: 0.1, minPadToPadMm: 0.15, minPadToTraceMm: 0.1,
    minDrillMm: 0.2, maxAspectRatio: 10, minAnnularRingMm: 0.13,
    minHoleToHoleSameNetMm: 0.25, minHoleToHoleDifferentNetMm: 0.5,
    minEdgeClearanceRoutedMm: 0.2, minEdgeClearanceVscoreMm: 0.4,
    minBoardThicknessMm: 0.4, maxBoardThicknessMm: 3.2,
    minMaskSliverMm: 0.1, minMaskRegistrationMm: 0.05,
    supportsVscore: true, viaInPadRequiresFill: true, impedanceDocsRequired: true,
    docsUrl: 'https://www.pcbway.com/pcb_prototype/PCB_Manufacturing_Capability.html'
  },
  oshpark: {
    id: 'oshpark', name: 'OSH Park 4-layer', vendor: 'OSH Park',
    minTraceWidthMm: 0.1524, minSpacingMm: 0.1524, minPadToPadMm: 0.1524, minPadToTraceMm: 0.1524,
    minDrillMm: 0.254, maxAspectRatio: 8, minAnnularRingMm: 0.127,
    minHoleToHoleSameNetMm: 0.254, minHoleToHoleDifferentNetMm: 0.508,
    minEdgeClearanceRoutedMm: 0.254, minEdgeClearanceVscoreMm: 0.508,
    minBoardThicknessMm: 0.8, maxBoardThicknessMm: 1.6,
    minMaskSliverMm: 0.1524, minMaskRegistrationMm: 0.0762,
    supportsVscore: false, viaInPadRequiresFill: true, impedanceDocsRequired: true,
    docsUrl: 'https://oshpark.com/'
  },
  eurocircuits: {
    id: 'eurocircuits', name: 'Eurocircuits Pool', vendor: 'Eurocircuits',
    minTraceWidthMm: 0.1, minSpacingMm: 0.1, minPadToPadMm: 0.15, minPadToTraceMm: 0.1,
    minDrillMm: 0.2, maxAspectRatio: 8, minAnnularRingMm: 0.1,
    minHoleToHoleSameNetMm: 0.3, minHoleToHoleDifferentNetMm: 0.5,
    minEdgeClearanceRoutedMm: 0.3, minEdgeClearanceVscoreMm: 0.5,
    minBoardThicknessMm: 0.4, maxBoardThicknessMm: 4.0,
    minMaskSliverMm: 0.1, minMaskRegistrationMm: 0.05,
    supportsVscore: true, viaInPadRequiresFill: true, impedanceDocsRequired: true,
    docsUrl: 'https://www.eurocircuits.com/'
  },
  'ipc-class-2': {
    id: 'ipc-class-2', name: 'IPC-6012 Class 2', vendor: 'IPC', ipcClass: 2,
    minTraceWidthMm: 0.1, minSpacingMm: 0.1, minPadToPadMm: 0.125, minPadToTraceMm: 0.1,
    minDrillMm: 0.2, maxAspectRatio: 10, minAnnularRingMm: 0.05,
    minHoleToHoleSameNetMm: 0.25, minHoleToHoleDifferentNetMm: 0.5,
    minEdgeClearanceRoutedMm: 0.3, minEdgeClearanceVscoreMm: 0.5,
    minBoardThicknessMm: 0.4, maxBoardThicknessMm: 3.2,
    minMaskSliverMm: 0.1, minMaskRegistrationMm: 0.05,
    supportsVscore: true, viaInPadRequiresFill: true, impedanceDocsRequired: true,
    docsUrl: 'https://www.ipc.org/'
  },
  'ipc-class-3': {
    id: 'ipc-class-3', name: 'IPC-6012 Class 3', vendor: 'IPC', ipcClass: 3,
    minTraceWidthMm: 0.1, minSpacingMm: 0.1, minPadToPadMm: 0.125, minPadToTraceMm: 0.1,
    minDrillMm: 0.2, maxAspectRatio: 10, minAnnularRingMm: 0.125,
    minHoleToHoleSameNetMm: 0.25, minHoleToHoleDifferentNetMm: 0.5,
    minEdgeClearanceRoutedMm: 0.3, minEdgeClearanceVscoreMm: 0.5,
    minBoardThicknessMm: 0.4, maxBoardThicknessMm: 3.2,
    minMaskSliverMm: 0.1, minMaskRegistrationMm: 0.05,
    supportsVscore: true, viaInPadRequiresFill: true, impedanceDocsRequired: true,
    docsUrl: 'https://www.ipc.org/'
  }
};

export function resolveFabProfile(idOrProfile?: string | FabCapabilityProfile): FabCapabilityProfile {
  if (idOrProfile && typeof idOrProfile === 'object') return idOrProfile;
  const id = idOrProfile ?? 'jlcpcb';
  const found = FAB_PROFILES[id];
  if (!found) throw new Error(`Unknown fab capability profile: ${id}`);
  return found;
}

const PROFILE_NUMBER_KEYS = [
  'minTraceWidthMm', 'minSpacingMm', 'minPadToPadMm', 'minPadToTraceMm', 'minDrillMm',
  'maxAspectRatio', 'minAnnularRingMm', 'minHoleToHoleSameNetMm', 'minHoleToHoleDifferentNetMm',
  'minEdgeClearanceRoutedMm', 'minEdgeClearanceVscoreMm', 'minBoardThicknessMm', 'maxBoardThicknessMm',
  'minMaskSliverMm', 'minMaskRegistrationMm'
] as const satisfies ReadonlyArray<keyof FabCapabilityProfile>;

export function parseFabProfile(json: string): FabCapabilityProfile {
  const raw = JSON.parse(json) as Partial<FabCapabilityProfile>;
  if (typeof raw.id !== 'string' || raw.id.length === 0) throw new TypeError('Fab profile requires a string id');
  const base = FAB_PROFILES[raw.id] ?? FAB_PROFILES.jlcpcb;
  if (!base) throw new TypeError('No built-in fab profile is available as a merge base');
  const merged: FabCapabilityProfile = {
    ...base,
    id: raw.id,
    name: raw.name ?? base.name,
    vendor: raw.vendor ?? base.vendor,
    docsUrl: raw.docsUrl ?? base.docsUrl,
    supportsVscore: raw.supportsVscore ?? base.supportsVscore,
    viaInPadRequiresFill: raw.viaInPadRequiresFill ?? base.viaInPadRequiresFill,
    impedanceDocsRequired: raw.impedanceDocsRequired ?? base.impedanceDocsRequired
  };
  for (const key of PROFILE_NUMBER_KEYS) {
    const value = raw[key];
    if (typeof value === 'number') merged[key] = value;
  }
  if (raw.ipcClass !== undefined) merged.ipcClass = raw.ipcClass;
  for (const key of PROFILE_NUMBER_KEYS) {
    const value = merged[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw new TypeError(`Fab profile field ${String(key)} must be a non-negative finite number`);
    }
  }
  return merged;
}

export function serializeFabProfile(profile: FabCapabilityProfile): string {
  return JSON.stringify(profile, Object.keys(profile).sort(), 2);
}

// ---------------------------------------------------------------------------
// IPC-2221 current-carrying capacity (external & internal copper)
// ---------------------------------------------------------------------------
export interface Ipc2221CurrentParams {
  currentA: number;
  deltaTC: number;
  /** Finished copper thickness in mm (1 oz ≈ 0.035 mm). */
  copperThicknessMm?: number;
  internal?: boolean;
}

/**
 * IPC-2221B §6.2: I = k · ΔT^0.44 · A^0.725 (A in mil², k=0.024 external / 0.048 internal).
 * Solved for the minimum conductor width in mm.
 */
export function ipc2221RequiredWidthMm(params: Ipc2221CurrentParams): number {
  const currentA = Math.max(0, finiteOr(params.currentA, 0));
  if (currentA === 0) return 0;
  const deltaT = Math.max(1, finiteOr(params.deltaTC, 10));
  const thicknessMm = Math.max(0.001, finiteOr(params.copperThicknessMm, 0.035));
  const k = params.internal ? 0.048 : 0.024;
  const areaMil2 = (currentA / (k * deltaT ** 0.44)) ** (1 / 0.725);
  const thicknessMil = thicknessMm / 0.0254;
  return roundMm((areaMil2 / thicknessMil) * 0.0254);
}

/**
 * IPC-2152 (2009) is chart-based; this optional curve applies the documented trend
 * corrections (internal copper, board thickness, copper weight) to the IPC-2221 area.
 */
export interface Ipc2152Params extends Ipc2221CurrentParams {
  boardThicknessMm?: number;
  copperWeightOz?: number;
  airflowLfm?: number;
}

export function ipc2152CorrectionFactor(params: Omit<Ipc2152Params, 'currentA' | 'deltaTC'> = {}): number {
  const boardThickness = clamp(finiteOr(params.boardThicknessMm, 1.6), 0.4, 6);
  const copperOz = clamp(finiteOr(params.copperWeightOz, 1), 0.25, 6);
  const airflow = clamp(finiteOr(params.airflowLfm, 0), 0, 1000);
  let factor = 0.8 + (boardThickness / 1.6) * 0.2; // thicker board → less spreading
  factor *= 1 + (1 - Math.min(1, copperOz)) * 0.15; // thinner copper → wider trace
  factor *= params.internal ? 1.08 : 1; // internal layers slightly hotter under IPC-2152
  factor *= 1 - Math.min(0.25, airflow / 4000); // forced air helps
  return Math.round(factor * 1000) / 1000;
}

export function ipc2152RequiredWidthMm(params: Ipc2152Params): number {
  const base = ipc2221RequiredWidthMm(params);
  return roundMm(base * ipc2152CorrectionFactor(params));
}

export function validatePowerTraceWidth(
  params: Ipc2221CurrentParams & { actualWidthMm: number; mode?: 'ipc2221' | 'ipc2152'; boardThicknessMm?: number; copperWeightOz?: number; airflowLfm?: number }
): { requiredMm: number; actualMm: number; passes: boolean; mode: 'ipc2221' | 'ipc2152' } {
  const mode = params.mode ?? 'ipc2221';
  const requiredMm = mode === 'ipc2152'
    ? ipc2152RequiredWidthMm(params)
    : ipc2221RequiredWidthMm(params);
  const actualMm = Math.max(0, finiteOr(params.actualWidthMm, 0));
  return { requiredMm, actualMm, passes: actualMm + 1e-9 >= requiredMm, mode };
}

// ---------------------------------------------------------------------------
// IPC-2221 high-voltage spacing table (DC / AC peak, coated/uncoated, altitude)
// ---------------------------------------------------------------------------
export interface Ipc2221SpacingRow {
  minV: number;
  maxV: number;
  /** External conductors, no coating (mm). */
  externalUncoatedMm: number;
  /** Internal conductors (mm). */
  internalMm: number;
  /** External conductors with conformal coating (mm). */
  coatedMm: number;
}

export const IPC_2221_SPACING_TABLE: ReadonlyArray<Ipc2221SpacingRow> = [
  { minV: 0, maxV: 15, externalUncoatedMm: 0.05, internalMm: 0.05, coatedMm: 0.05 },
  { minV: 15.000001, maxV: 30, externalUncoatedMm: 0.05, internalMm: 0.1, coatedMm: 0.05 },
  { minV: 30.000001, maxV: 50, externalUncoatedMm: 0.1, internalMm: 0.1, coatedMm: 0.05 },
  { minV: 50.000001, maxV: 100, externalUncoatedMm: 0.1, internalMm: 0.1, coatedMm: 0.05 },
  { minV: 100.000001, maxV: 150, externalUncoatedMm: 0.2, internalMm: 0.2, coatedMm: 0.1 },
  { minV: 150.000001, maxV: 170, externalUncoatedMm: 0.2, internalMm: 0.2, coatedMm: 0.1 },
  { minV: 170.000001, maxV: 250, externalUncoatedMm: 0.2, internalMm: 0.2, coatedMm: 0.1 },
  { minV: 250.000001, maxV: 300, externalUncoatedMm: 0.2, internalMm: 0.2, coatedMm: 0.1 },
  { minV: 300.000001, maxV: 500, externalUncoatedMm: 0.3, internalMm: 0.3, coatedMm: 0.2 }
];

export const IPC_2221_ABOVE_TABLE_MM_PER_V = 0.0025;

export interface Ipc2221SpacingParams {
  peakVoltageV: number;
  altitudeM?: number;
  coated?: boolean;
  internal?: boolean;
}

export function ipc2221SpacingMm(params: Ipc2221SpacingParams): number {
  const v = Math.max(0, finiteOr(params.peakVoltageV, 0));
  const row = IPC_2221_SPACING_TABLE.find((r) => v >= r.minV && v <= r.maxV)
    ?? IPC_2221_SPACING_TABLE[IPC_2221_SPACING_TABLE.length - 1];
  if (!row) throw new Error('IPC-2221 spacing table is empty.');
  let base = params.coated ? row.coatedMm : params.internal ? row.internalMm : row.externalUncoatedMm;
  if (v > 500) base += (v - 500) * IPC_2221_ABOVE_TABLE_MM_PER_V;
  const altitude = Math.max(0, finiteOr(params.altitudeM, 0));
  const altitudeFactor = 1 + Math.max(0, altitude - 2000) / 10000;
  return roundMm(base * altitudeFactor);
}

/** AC RMS → peak voltage used for IPC-2221 spacing lookups. */
export function voltagePeakFromAc(rmsV: number): number {
  return roundMm(Math.max(0, finiteOr(rmsV, 0)) * Math.SQRT2);
}

// ---------------------------------------------------------------------------
// Copper heat spreading & derating margins (IPC-2152 / MIL-HDBK-1547 style)
// ---------------------------------------------------------------------------
export interface HeatSpreadingOptions {
  planeAreaMm2?: number;
  copperWeightOz?: number;
  thermalViaCount?: number;
  /** Override the computed multiplier entirely. */
  spreadingFactor?: number;
}

export function copperHeatSpreadingFactor(options: HeatSpreadingOptions = {}): number {
  if (options.spreadingFactor !== undefined) return Math.max(1, finiteOr(options.spreadingFactor, 1));
  const area = Math.max(0, finiteOr(options.planeAreaMm2, 0));
  const oz = clamp(finiteOr(options.copperWeightOz, 1), 0.25, 6);
  const vias = Math.max(0, finiteOr(options.thermalViaCount, 0));
  const areaBoost = Math.min(1.5, area / 2000); // 2000 mm² of plane ≈ +1.5x
  const viaBoost = Math.min(0.6, vias * 0.075);
  const weightBoost = Math.min(0.3, Math.max(0, (oz - 1) * 0.1));
  return Math.round((1 + areaBoost + viaBoost + weightBoost) * 1000) / 1000;
}

export type DeratingStandard = 'IPC' | 'MIL';

export interface DeratingThresholds {
  warnPct: number;
  failPct: number;
}

/** Margin thresholds as a fraction of the junction-to-ambient headroom. */
export function deratingThresholds(standard: DeratingStandard = 'IPC'): DeratingThresholds {
  return standard === 'MIL' ? { warnPct: 70, failPct: 100 } : { warnPct: 80, failPct: 100 };
}

// ---------------------------------------------------------------------------
// Severity / category grouping
// ---------------------------------------------------------------------------
export const SEVERITY_ORDER: ReadonlyArray<DrcSeverity> = ['BLOCKER', 'ERROR', 'WARNING', 'INFO'];

export interface SeverityGroup<T> {
  severity: DrcSeverity;
  count: number;
  categories: Array<{ category: DrcRuleCategory; count: number }>;
  violations: T[];
}

export function groupViolationsBySeverity<T extends { severity: DrcSeverity; category: DrcRuleCategory }>(
  violations: ReadonlyArray<T>
): SeverityGroup<T>[] {
  return SEVERITY_ORDER.map((severity) => {
    const items = violations.filter((v) => v.severity === severity);
    const categories = unique(items.map((v) => v.category)).sort().map((category) => ({
      category,
      count: items.filter((v) => v.category === category).length
    }));
    return { severity, count: items.length, categories, violations: items };
  });
}

// ---------------------------------------------------------------------------
// Company rule packs (versioned JSON import/export)
// ---------------------------------------------------------------------------
export const RULE_PACK_SCHEMA = 'schemarick.drc-rulepack';
export const RULE_PACK_VERSION = 1;

export interface DrcRulePack {
  schema: typeof RULE_PACK_SCHEMA;
  version: typeof RULE_PACK_VERSION;
  name: string;
  company: string;
  /** Partial fab capability overrides applied on top of a base profile. */
  fab: Partial<FabCapabilityProfile> & { baseProfileId?: string };
  /** Per-rule severity overrides, validated against the rule registry. */
  severityOverrides: Record<string, DrcSeverity>;
  /** Rule ids disabled for this company pack. */
  disabledRules: string[];
}

export interface DrcRulePackMeta {
  name: string;
  company: string;
  baseProfileId?: string;
  fab?: Partial<FabCapabilityProfile>;
  severityOverrides?: Record<string, DrcSeverity>;
  disabledRules?: string[];
}

export function createRulePack(meta: DrcRulePackMeta): DrcRulePack {
  return {
    schema: RULE_PACK_SCHEMA,
    version: RULE_PACK_VERSION,
    name: meta.name,
    company: meta.company,
    fab: { ...(meta.fab ?? {}), ...(meta.baseProfileId ? { baseProfileId: meta.baseProfileId } : {}) },
    severityOverrides: { ...(meta.severityOverrides ?? {}) },
    disabledRules: [...(meta.disabledRules ?? [])]
  };
}

export function exportRulePack(pack: DrcRulePack): string {
  const canonical: DrcRulePack = {
    ...pack,
    severityOverrides: Object.fromEntries(Object.entries(pack.severityOverrides).sort(([a], [b]) => a.localeCompare(b))),
    disabledRules: [...pack.disabledRules].sort()
  };
  return JSON.stringify(canonical, null, 2);
}

export class DrcRulePackError extends SchemarickError {
  constructor(message: string) {
    super('DRC_RULE_PACK_INVALID', message, { recoverable: true });
    this.name = 'DrcRulePackError';
  }
}

export function importRulePack(json: string): DrcRulePack {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new DrcRulePackError('Rule pack is not valid JSON');
  }
  const pack = raw as Partial<DrcRulePack>;
  if (pack.schema !== RULE_PACK_SCHEMA) throw new DrcRulePackError(`Unsupported rule pack schema: ${String(pack.schema)}`);
  if (pack.version !== RULE_PACK_VERSION) throw new DrcRulePackError(`Unsupported rule pack version: ${String(pack.version)}`);
  if (typeof pack.name !== 'string' || pack.name.trim() === '') throw new DrcRulePackError('Rule pack name is required');
  if (typeof pack.company !== 'string' || pack.company.trim() === '') throw new DrcRulePackError('Rule pack company is required');
  const severityOverrides = pack.severityOverrides ?? {};
  for (const [ruleId, severity] of Object.entries(severityOverrides)) {
    try {
      getDrcRule(ruleId);
    } catch {
      throw new DrcRulePackError(`Unknown rule id in severityOverrides: ${ruleId}`);
    }
    if (!SEVERITY_ORDER.includes(severity)) throw new DrcRulePackError(`Invalid severity for ${ruleId}: ${String(severity)}`);
  }
  const disabledRules = pack.disabledRules ?? [];
  for (const ruleId of disabledRules) {
    try {
      getDrcRule(ruleId);
    } catch {
      throw new DrcRulePackError(`Unknown rule id in disabledRules: ${ruleId}`);
    }
  }
  return {
    schema: RULE_PACK_SCHEMA,
    version: RULE_PACK_VERSION,
    name: pack.name,
    company: pack.company,
    fab: pack.fab ?? {},
    severityOverrides,
    disabledRules
  };
}

export function resolveRulePackProfile(pack: DrcRulePack): FabCapabilityProfile {
  const baseId = pack.fab.baseProfileId ?? 'jlcpcb';
  const base = resolveFabProfile(baseId);
  const { baseProfileId: _ignored, ...overrides } = pack.fab;
  const merged: FabCapabilityProfile = { ...base, ...overrides, id: pack.fab.id ?? `${base.id}-${pack.company.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` };
  for (const key of PROFILE_NUMBER_KEYS) {
    const value = merged[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw new DrcRulePackError(`Rule pack fab field ${String(key)} must be a non-negative finite number`);
    }
  }
  return merged;
}

/** Stable identity of a resolved rule configuration for cache keys and reports. */
export function rulePackFingerprint(pack: DrcRulePack): string {
  return stableHash(exportRulePack(pack));
}
