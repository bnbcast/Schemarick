/* Industrial-grade EDA engineering engine for Schemarick Studio.
 * Net classes, IPC-2221 / thermal derating, differential-pair SI calculator,
 * BOM risk/lifecycle rollup, release-readiness gate, testbench assertions & JSONL audit log.
 * Strict TypeScript, zero dependencies.
 */

// ---------------------------------------------------------------------------
// 1. Net Class Manager & Compliance Checker
// ---------------------------------------------------------------------------
export interface NetClassRule {
  id: string;
  name: string;
  traceWidthMm: number;
  clearanceMm: number;
  viaDrillMm: number;
  viaPadMm: number;
  maxCurrentA: number;
  targetImpedanceOhm?: number;
  description: string;
}

export const DEFAULT_NET_CLASSES: ReadonlyArray<NetClassRule> = [
  { id: 'default', name: 'Default', traceWidthMm: 0.25, clearanceMm: 0.2, viaDrillMm: 0.3, viaPadMm: 0.6, maxCurrentA: 0.8, description: 'General-purpose low-speed signals.' },
  { id: 'power', name: 'Power', traceWidthMm: 0.6, clearanceMm: 0.25, viaDrillMm: 0.4, viaPadMm: 0.8, maxCurrentA: 2.5, description: 'VCC, 5V, 3V3, VBAT & GND distribution rails.' },
  { id: 'high-speed', name: 'High-Speed', traceWidthMm: 0.2, clearanceMm: 0.25, viaDrillMm: 0.25, viaPadMm: 0.5, maxCurrentA: 0.4, targetImpedanceOhm: 50, description: 'SPI/SDIO clocks & fast digital edges.' },
  { id: 'diff-pair', name: 'Differential Pair', traceWidthMm: 0.18, clearanceMm: 0.15, viaDrillMm: 0.25, viaPadMm: 0.5, maxCurrentA: 0.3, targetImpedanceOhm: 90, description: 'USB D+/D-, CAN, RS-485 & LVDS pairs.' },
  { id: 'analog', name: 'Analog Sensitive', traceWidthMm: 0.25, clearanceMm: 0.35, viaDrillMm: 0.3, viaPadMm: 0.6, maxCurrentA: 0.3, description: 'ADC inputs, op-amp summing nodes & sensor leads.' },
  { id: 'high-voltage', name: 'High-Voltage', traceWidthMm: 0.8, clearanceMm: 2.5, viaDrillMm: 0.5, viaPadMm: 1.0, maxCurrentA: 3.0, description: 'Mains / isolated primary-side creepage clearance.' }
];

export function classifyNetName(netName: string): NetClassRule {
  const u = netName.toUpperCase().trim();
  if (/^(AC_|MAINS|HV_|LINE|NEUTRAL)/.test(u)) return DEFAULT_NET_CLASSES[5];
  if (/(^|_)(D[PM]|USB|CAN_[HL]|TX[PN]|RX[PN]|_P$|_N$)/.test(u)) return DEFAULT_NET_CLASSES[3];
  if (/(CLK|SCK|SCLK|MCLK|XTAL|SDIO)/.test(u)) return DEFAULT_NET_CLASSES[2];
  if (/(^|_)(VCC|VDD|5V|3V3|3\.3V|12V|VBAT|VIN|GND|AGND|DGND|PGND)/.test(u)) return DEFAULT_NET_CLASSES[1];
  if (/(^|_)(ADC|AIN|A\d+|SENSE|VREF|TEMP|LDR)/.test(u)) return DEFAULT_NET_CLASSES[4];
  return DEFAULT_NET_CLASSES[0];
}

// ---------------------------------------------------------------------------
// 2. Thermal & Junction Derating Analyzer
// ---------------------------------------------------------------------------
export interface ThermalPartInput {
  ref: string;
  name: string;
  powerW: number;
  thetaJaCPerW: number;
  maxJunctionC: number;
}

export interface ThermalDeratingResult extends ThermalPartInput {
  junctionC: number;
  marginC: number;
  utilizationPct: number;
  status: 'OK' | 'DERATE_WARN' | 'OVER_TEMP';
}

export function analyzeThermalDerating(
  parts: ReadonlyArray<ThermalPartInput>,
  ambientC = 25
): ThermalDeratingResult[] {
  return parts.map((p) => {
    const safePower = Math.max(0, p.powerW);
    const junctionC = ambientC + safePower * Math.max(0.1, p.thetaJaCPerW);
    const marginC = p.maxJunctionC - junctionC;
    const headRoom = Math.max(1, p.maxJunctionC - ambientC);
    const utilizationPct = Math.round(((junctionC - ambientC) / headRoom) * 100);
    const status = junctionC >= p.maxJunctionC
      ? 'OVER_TEMP'
      : utilizationPct >= 80
        ? 'DERATE_WARN'
        : 'OK';
    return {
      ...p,
      junctionC: Number(junctionC.toFixed(1)),
      marginC: Number(marginC.toFixed(1)),
      utilizationPct,
      status
    };
  });
}

// ---------------------------------------------------------------------------
// 3. Signal Integrity & Microstrip / Differential Pair Calculator
// ---------------------------------------------------------------------------
export interface MicrostripParams {
  traceWidthMm: number;
  dielectricHeightMm: number;
  copperThicknessMm?: number;
  relativePermittivity?: number; // FR-4 default ~4.3
  pairSpacingMm?: number;
}

export interface MicrostripResult {
  z0Ohm: number;
  zDiffOhm: number;
  effectiveEr: number;
  propDelayPsPerMm: number;
}

export function computeMicrostripImpedance(params: MicrostripParams): MicrostripResult {
  const w = Math.max(0.02, params.traceWidthMm);
  const h = Math.max(0.02, params.dielectricHeightMm);
  const t = Math.max(0.005, params.copperThicknessMm ?? 0.035); // 1 oz copper
  const er = Math.max(1.0, params.relativePermittivity ?? 4.3);
  const s = Math.max(0.05, params.pairSpacingMm ?? w * 1.2);

  // IPC-2141 / Hammerstad-style microstrip approximation
  const z0 = (87 / Math.sqrt(er + 1.41)) * Math.log((5.98 * h) / (0.8 * w + t));
  const z0Clamped = Math.max(5, Math.min(250, z0));
  const zDiff = 2 * z0Clamped * (1 - 0.48 * Math.exp(-0.96 * (s / h)));
  const effEr = (er + 1) / 2 + ((er - 1) / 2) / Math.sqrt(1 + 12 * (h / w));
  // Speed of light in vacuum ~ 0.3 mm/ps => delay = sqrt(er_eff) / 0.3 ps/mm
  const propDelayPsPerMm = Math.sqrt(effEr) / 0.299792;

  return {
    z0Ohm: Number(z0Clamped.toFixed(2)),
    zDiffOhm: Number(Math.max(10, zDiff).toFixed(2)),
    effectiveEr: Number(effEr.toFixed(2)),
    propDelayPsPerMm: Number(propDelayPsPerMm.toFixed(2))
  };
}

export function checkLengthSkewPs(
  lengthAMm: number,
  lengthBMm: number,
  propDelayPsPerMm: number,
  maxSkewPs = 50
): { deltaMm: number; skewPs: number; withinBudget: boolean } {
  const deltaMm = Math.abs(lengthAMm - lengthBMm);
  const skewPs = deltaMm * propDelayPsPerMm;
  return {
    deltaMm: Number(deltaMm.toFixed(3)),
    skewPs: Number(skewPs.toFixed(1)),
    withinBudget: skewPs <= maxSkewPs
  };
}

// ---------------------------------------------------------------------------
// 4. BOM Cost, Lifecycle & Single-Source Risk Rollup
// ---------------------------------------------------------------------------
export interface BomRiskItem {
  slug: string;
  qty: number;
  unitPriceUsd: number;
  lifecycle: 'Active' | 'NRND' | 'Obsolete';
  alternateCount: number;
}

export interface BomRiskSummary {
  totalParts: number;
  uniqueSkus: number;
  extendedCostUsd: number;
  atRiskSkus: number;
  singleSourceSkus: number;
  riskScore: number; // 0 (best) .. 100 (highest risk)
}

export function analyzeBomRisk(items: ReadonlyArray<BomRiskItem>): BomRiskSummary {
  let totalParts = 0;
  let extendedCostUsd = 0;
  let atRiskSkus = 0;
  let singleSourceSkus = 0;
  for (const item of items) {
    totalParts += item.qty;
    extendedCostUsd += item.qty * item.unitPriceUsd;
    if (item.lifecycle !== 'Active') atRiskSkus++;
    if (item.alternateCount <= 0) singleSourceSkus++;
  }
  const uniqueSkus = items.length;
  const riskRaw = uniqueSkus === 0 ? 0 : ((atRiskSkus * 40 + singleSourceSkus * 20) / uniqueSkus);
  return {
    totalParts,
    uniqueSkus,
    extendedCostUsd: Number(extendedCostUsd.toFixed(2)),
    atRiskSkus,
    singleSourceSkus,
    riskScore: Math.min(100, Math.round(riskRaw))
  };
}

// ---------------------------------------------------------------------------
// 5. Manufacturing Release-Readiness Gate (Pre-Fab Sign-Off)
// ---------------------------------------------------------------------------
export interface ReleaseGateInput {
  ercErrors: number;
  drcErrors: number;
  unroutedAirwires: number;
  overTempParts: number;
  dnpReviewed: boolean;
  silkscreenChecked: boolean;
  fiducialsPlaced: boolean;
  gerbersGenerated: boolean;
}

export interface ReleaseGateCheck {
  id: string;
  label: string;
  passed: boolean;
  blocking: boolean;
  detail: string;
}

export interface ReleaseGateReport {
  status: 'READY' | 'BLOCKED';
  scorePct: number;
  checks: ReleaseGateCheck[];
}

export function evaluateReleaseGate(input: ReleaseGateInput): ReleaseGateReport {
  const checks: ReleaseGateCheck[] = [
    { id: 'erc', label: 'ERC zero errors', passed: input.ercErrors === 0, blocking: true, detail: `${input.ercErrors} error(s)` },
    { id: 'drc', label: 'DRC zero errors', passed: input.drcErrors === 0, blocking: true, detail: `${input.drcErrors} error(s)` },
    { id: 'ratsnest', label: 'All nets routed', passed: input.unroutedAirwires === 0, blocking: true, detail: `${input.unroutedAirwires} unrouted` },
    { id: 'thermal', label: 'Thermal SOA safe', passed: input.overTempParts === 0, blocking: true, detail: `${input.overTempParts} over-temp part(s)` },
    { id: 'dnp', label: 'DNP variants reviewed', passed: input.dnpReviewed, blocking: false, detail: input.dnpReviewed ? 'Confirmed' : 'Pending review' },
    { id: 'silk', label: 'Silkscreen verified', passed: input.silkscreenChecked, blocking: false, detail: input.silkscreenChecked ? 'Checked' : 'Unverified' },
    { id: 'fiducials', label: 'SMT fiducials placed', passed: input.fiducialsPlaced, blocking: false, detail: input.fiducialsPlaced ? 'Placed' : 'Recommended for SMT' },
    { id: 'gerbers', label: 'Fab outputs generated', passed: input.gerbersGenerated, blocking: true, detail: input.gerbersGenerated ? 'Ready' : 'Run export' }
  ];
  const passedCount = checks.filter((c) => c.passed).length;
  const blocked = checks.some((c) => c.blocking && !c.passed);
  return {
    status: blocked ? 'BLOCKED' : 'READY',
    scorePct: Math.round((passedCount / checks.length) * 100),
    checks
  };
}

// ---------------------------------------------------------------------------
// 6. Declarative Electrical Testbench Assertion Runner
// ---------------------------------------------------------------------------
export interface ElectricalAssertion {
  id: string;
  label: string;
  kind: 'netVoltageInRange' | 'currentUnderMax' | 'powerUnderRating';
  target: string;
  min?: number;
  max: number;
}

export interface SimulationSnapshot {
  netVoltagesV: Record<string, number | null>;
  branchCurrentsMa: Record<string, number>;
  partPowerW: Record<string, number>;
}

export interface AssertionResult {
  id: string;
  label: string;
  passed: boolean;
  measured: number | null;
  detail: string;
}

export function runElectricalAssertions(
  assertions: ReadonlyArray<ElectricalAssertion>,
  snapshot: SimulationSnapshot
): { passed: number; failed: number; results: AssertionResult[] } {
  const results: AssertionResult[] = assertions.map((a) => {
    if (a.kind === 'netVoltageInRange') {
      const v = snapshot.netVoltagesV[a.target] ?? null;
      const min = a.min ?? -Infinity;
      const ok = v !== null && v >= min && v <= a.max;
      return { id: a.id, label: a.label, passed: ok, measured: v, detail: v === null ? 'Floating / null' : `${v.toFixed(3)} V (expect ${min}..${a.max} V)` };
    }
    if (a.kind === 'currentUnderMax') {
      const i = snapshot.branchCurrentsMa[a.target] ?? 0;
      const ok = i <= a.max;
      return { id: a.id, label: a.label, passed: ok, measured: i, detail: `${i.toFixed(2)} mA (max ${a.max} mA)` };
    }
    const p = snapshot.partPowerW[a.target] ?? 0;
    const ok = p <= a.max;
    return { id: a.id, label: a.label, passed: ok, measured: p, detail: `${(p * 1000).toFixed(1)} mW (max ${(a.max * 1000).toFixed(1)} mW)` };
  });
  const passed = results.filter((r) => r.passed).length;
  return { passed, failed: results.length - passed, results };
}

// ---------------------------------------------------------------------------
// 7. Immutable JSONL Audit Log & Sign-Off Report Export
// ---------------------------------------------------------------------------
export interface AuditEntry {
  ts: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  subsystem: string;
  event: string;
  meta?: Record<string, unknown>;
}

export class IndustrialAuditLog {
  private entries: AuditEntry[] = [];
  private readonly maxEntries: number;

  constructor(maxEntries = 500) {
    this.maxEntries = Math.max(10, maxEntries);
  }

  record(level: AuditEntry['level'], subsystem: string, event: string, meta?: Record<string, unknown>): AuditEntry {
    const entry: AuditEntry = { ts: new Date().toISOString(), level, subsystem, event, ...(meta ? { meta } : {}) };
    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.splice(0, this.entries.length - this.maxEntries);
    }
    return entry;
  }

  list(): ReadonlyArray<AuditEntry> {
    return this.entries;
  }

  toJsonl(): string {
    return this.entries.map((e) => JSON.stringify(e)).join('\n');
  }
}

export function formatSignOffMarkdown(
  projectName: string,
  gate: ReleaseGateReport,
  thermal: ReadonlyArray<ThermalDeratingResult>
): string {
  const lines: string[] = [
    `# Engineering Sign-Off Report — ${projectName}`,
    '',
    `- **Status:** ${gate.status} (${gate.scorePct}%)`,
    `- **Generated:** ${new Date().toISOString()}`,
    '',
    '## Release Gate Checklist',
    ...gate.checks.map((c) => `- [${c.passed ? 'x' : ' '}] **${c.label}** — ${c.detail}${c.blocking ? ' *(blocking)*' : ''}`),
    '',
    '## Thermal Derating Summary',
    '| Ref | Component | Power (W) | Tj (°C) | Margin (°C) | Utilization | Status |',
    '| --- | --- | ---: | ---: | ---: | ---: | --- |',
    ...thermal.map((t) => `| ${t.ref} | ${t.name} | ${t.powerW.toFixed(3)} | ${t.junctionC} | ${t.marginC} | ${t.utilizationPct}% | ${t.status} |`)
  ];
  return lines.join('\n');
}
