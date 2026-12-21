/* Industrial-grade EDA engineering engine for Schemarick Studio.
 * Net classes, IPC-2221 / thermal derating, differential-pair SI calculator,
 * BOM risk/lifecycle rollup, release-readiness gate, testbench assertions & JSONL audit log.
 * Strict TypeScript, zero dependencies.
 */
import { freezeInDev } from './immutable.ts';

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

const NET_CLASS_DEFAULTS = {
  default: { id: 'default', name: 'Default', traceWidthMm: 0.25, clearanceMm: 0.2, viaDrillMm: 0.3, viaPadMm: 0.6, maxCurrentA: 0.8, description: 'General-purpose low-speed signals.' },
  power: { id: 'power', name: 'Power', traceWidthMm: 0.6, clearanceMm: 0.25, viaDrillMm: 0.4, viaPadMm: 0.8, maxCurrentA: 2.5, description: 'VCC, 5V, 3V3, VBAT & GND distribution rails.' },
  'high-speed': { id: 'high-speed', name: 'High-Speed', traceWidthMm: 0.2, clearanceMm: 0.25, viaDrillMm: 0.25, viaPadMm: 0.5, maxCurrentA: 0.4, targetImpedanceOhm: 50, description: 'SPI/SDIO clocks & fast digital edges.' },
  'diff-pair': { id: 'diff-pair', name: 'Differential Pair', traceWidthMm: 0.18, clearanceMm: 0.15, viaDrillMm: 0.25, viaPadMm: 0.5, maxCurrentA: 0.3, targetImpedanceOhm: 90, description: 'USB D+/D-, CAN, RS-485 & LVDS pairs.' },
  analog: { id: 'analog', name: 'Analog Sensitive', traceWidthMm: 0.25, clearanceMm: 0.35, viaDrillMm: 0.3, viaPadMm: 0.6, maxCurrentA: 0.3, description: 'ADC inputs, op-amp summing nodes & sensor leads.' },
  'high-voltage': { id: 'high-voltage', name: 'High-Voltage', traceWidthMm: 0.8, clearanceMm: 2.5, viaDrillMm: 0.5, viaPadMm: 1.0, maxCurrentA: 3.0, description: 'Mains / isolated primary-side creepage clearance.' }
} satisfies Record<string, NetClassRule>;

export const DEFAULT_NET_CLASSES: ReadonlyArray<NetClassRule> = [
  NET_CLASS_DEFAULTS.default,
  NET_CLASS_DEFAULTS.power,
  NET_CLASS_DEFAULTS['high-speed'],
  NET_CLASS_DEFAULTS['diff-pair'],
  NET_CLASS_DEFAULTS.analog,
  NET_CLASS_DEFAULTS['high-voltage']
];
freezeInDev(DEFAULT_NET_CLASSES);

export function classifyNetName(netName: string): NetClassRule {
  const u = netName.toUpperCase().trim();
  if (/^(AC_|MAINS|HV_|LINE|NEUTRAL)/.test(u)) return NET_CLASS_DEFAULTS['high-voltage'];
  if (/(^|_)(D[PM]|USB|CAN_[HL]|TX[PN]|RX[PN]|_P$|_N$)/.test(u)) return NET_CLASS_DEFAULTS['diff-pair'];
  if (/(CLK|SCK|SCLK|MCLK|XTAL|SDIO)/.test(u)) return NET_CLASS_DEFAULTS['high-speed'];
  if (/(^|_)(VCC|VDD|5V|3V3|3\.3V|12V|VBAT|VIN|GND|AGND|DGND|PGND)/.test(u)) return NET_CLASS_DEFAULTS.power;
  if (/(^|_)(ADC|AIN|A\d+|SENSE|VREF|TEMP|LDR)/.test(u)) return NET_CLASS_DEFAULTS.analog;
  return NET_CLASS_DEFAULTS.default;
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

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

/** Escape a CSV cell per RFC-4180 and neutralize spreadsheet formula injection (=, +, -, @, tab, CR). */
export function escapeCsvCell(raw: string | number | boolean | null | undefined): string {
  const s = raw == null ? '' : String(raw);
  const neutralized = /^[=+\-@\t\r]/.test(s) && !(typeof raw === 'number' && Number.isFinite(raw))
    ? `'${s}`
    : s;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

/**
 * Junction-temperature derating for a set of parts (steady state, no transients).
 *
 * @param parts - Each part's dissipation `powerW` in watts (W), thermal resistance
 *   `thetaJaCPerW` in degrees Celsius per watt (°C/W) and `maxJunctionC` in °C.
 * @param ambientC - Ambient temperature in degrees Celsius (°C). Non-finite values fall back to 25 °C.
 * @returns Per part: `junctionC` and `marginC` in °C, `utilizationPct` as a percentage of the
 *   ambient→max-junction headroom, and an `OK | DERATE_WARN | OVER_TEMP` status.
 */
export function analyzeThermalDerating(
  parts: ReadonlyArray<ThermalPartInput>,
  ambientC = 25
): ThermalDeratingResult[] {
  const safeAmbient = finiteOr(ambientC, 25);
  return parts.map((p) => {
    const safePower = Math.max(0, finiteOr(p.powerW, 0));
    const safeTheta = Math.max(0.1, finiteOr(p.thetaJaCPerW, 0.1));
    const safeMaxJ = finiteOr(p.maxJunctionC, 125);
    const junctionC = safeAmbient + safePower * safeTheta;
    const marginC = safeMaxJ - junctionC;
    const headRoom = safeMaxJ - safeAmbient;
    const utilizationPct = headRoom <= 0
      ? 100
      : Math.round(((junctionC - safeAmbient) / headRoom) * 100);
    const status = junctionC >= safeMaxJ || headRoom <= 0
      ? 'OVER_TEMP'
      : utilizationPct >= 80
        ? 'DERATE_WARN'
        : 'OK';
    return {
      ...p,
      powerW: safePower,
      thetaJaCPerW: safeTheta,
      maxJunctionC: safeMaxJ,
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

/**
 * IPC-2141 / Hammerstad-style microstrip (and edge-coupled pair) impedance estimate.
 *
 * @param params - Geometry in millimetres (mm): trace width, dielectric height, copper
 *   thickness (default 0.035 mm ≈ 1 oz) and pair spacing; relative permittivity is dimensionless.
 * @returns `z0Ohm` and `zDiffOhm` in ohms (Ω), `effectiveEr` (dimensionless) and
 *   `propDelayPsPerMm` in picoseconds per millimetre (ps/mm).
 */
export function computeMicrostripImpedance(params: MicrostripParams): MicrostripResult {
  const w = Math.max(0.02, finiteOr(params.traceWidthMm, 0.25));
  const h = Math.max(0.02, finiteOr(params.dielectricHeightMm, 0.2));
  const t = Math.max(0.005, finiteOr(params.copperThicknessMm ?? 0.035, 0.035)); // 1 oz copper
  const er = Math.max(1.0, finiteOr(params.relativePermittivity ?? 4.3, 4.3));
  const s = Math.max(0.05, finiteOr(params.pairSpacingMm ?? w * 1.2, w * 1.2));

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

/**
 * Length-mismatch to timing-skew conversion for a matched pair.
 *
 * @param lengthAMm - Length of net A in millimetres (mm).
 * @param lengthBMm - Length of net B in millimetres (mm).
 * @param propDelayPsPerMm - Propagation delay in picoseconds per millimetre (ps/mm), from
 *   {@link computeMicrostripImpedance}.
 * @param maxSkewPs - Allowed skew budget in picoseconds (ps).
 * @returns `deltaMm` in mm, `skewPs` in ps, and whether the skew fits the budget.
 */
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

/**
 * BOM cost, lifecycle and single-source risk rollup.
 *
 * @param items - Per-SKU quantities, unit prices in US dollars (USD), lifecycle state and alternate count.
 * @returns `extendedCostUsd` in USD, part/SKU counts, and a 0..100 risk score (higher is riskier).
 */
export function analyzeBomRisk(items: ReadonlyArray<BomRiskItem>): BomRiskSummary {
  let totalParts = 0;
  let extendedCostUsd = 0;
  let atRiskSkus = 0;
  let singleSourceSkus = 0;
  for (const item of items) {
    const qty = Math.max(0, Math.floor(finiteOr(item.qty, 0)));
    const price = Math.max(0, finiteOr(item.unitPriceUsd, 0));
    totalParts += qty;
    extendedCostUsd += qty * price;
    if (item.lifecycle !== 'Active') atRiskSkus++;
    if (finiteOr(item.alternateCount, 0) <= 0) singleSourceSkus++;
  }
  const uniqueSkus = items.length;
  const riskRaw = uniqueSkus === 0 ? 0 : ((atRiskSkus * 60 + singleSourceSkus * 40) / uniqueSkus);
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

/**
 * Pre-fabrication release gate: evaluates every sign-off check.
 *
 * @param input - Error/unrouted/over-temperature counts (unitless item counts) and review booleans.
 * @returns `scorePct` as a percentage of checks passed and the per-check detail list.
 */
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

/**
 * Run declarative electrical assertions against a simulation snapshot.
 *
 * @param assertions - Range/max checks; `min`/`max` carry the unit of the measured quantity
 *   (V for voltages, mA for branch currents, W for part power).
 * @param snapshot - Net voltages in volts (V), branch currents in milliamps (mA) and part
 *   power in watts (W).
 * @returns Pass/fail counts and per-assertion measured values in the same units.
 */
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
// 7. Immutable Hash-Chained JSONL Audit Log & Sign-Off Report Export
// ---------------------------------------------------------------------------
export interface AuditEntry {
  ts: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  subsystem: string;
  event: string;
  meta?: Record<string, unknown>;
  prevHash: string;
  hash: string;
}

function hashAuditPayload(payload: string): string {
  // Deterministic 64-bit split FNV-1a digest rendered as 16 lowercase hex chars (sync, zero deps).
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= ch ^ ((i + 1) & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

function computeEntryHash(e: Omit<AuditEntry, 'hash'>): string {
  return hashAuditPayload(`${e.prevHash}|${e.ts}|${e.level}|${e.subsystem}|${e.event}|${e.meta ? JSON.stringify(e.meta) : ''}`);
}

export class IndustrialAuditLog {
  private entries: AuditEntry[] = [];
  private readonly maxEntries: number;
  private tipHash = '0000000000000000';

  constructor(maxEntries = 500) {
    this.maxEntries = Math.max(10, maxEntries);
  }

  record(level: AuditEntry['level'], subsystem: string, event: string, meta?: Record<string, unknown>): AuditEntry {
    const body: Omit<AuditEntry, 'hash'> = {
      ts: new Date().toISOString(),
      level,
      subsystem,
      event,
      ...(meta ? { meta } : {}),
      prevHash: this.tipHash
    };
    const hash = computeEntryHash(body);
    const entry: AuditEntry = { ...body, hash };
    this.tipHash = hash;
    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.splice(0, this.entries.length - this.maxEntries);
    }
    return entry;
  }

  /** Verify the tamper-evident hash chain across all retained entries. */
  verifyChain(): { valid: boolean; brokenIndex: number | null } {
    for (let i = 0; i < this.entries.length; i++) {
      const entry = this.entries[i];
      if (!entry) continue;
      const prev = i > 0 ? this.entries[i - 1] : undefined;
      if (i > 0 && entry.prevHash !== prev?.hash) {
        return { valid: false, brokenIndex: i };
      }
      const { hash, ...body } = entry;
      if (computeEntryHash(body) !== hash) {
        return { valid: false, brokenIndex: i };
      }
    }
    return { valid: true, brokenIndex: null };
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
