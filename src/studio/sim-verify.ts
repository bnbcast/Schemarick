/* Verification & presentation: waveform CSV export with metadata, display clamping
   that never hides solver divergence, and the solver verification report used by the
   release checklist. Pure TypeScript, zero dependencies. */

import { MnaSystem, capacitorCompanion, inductorCompanion, solveLinearSystem } from './sim-mna.ts';
import { acSweep, bodeMargins, integratePower } from './sim-analysis.ts';

/* ------------------------------------------------------------ CSV export */

export interface WaveformColumn {
  name: string;
  /** ISO unit, e.g. V, A, s, Ω, F, H, °C, Hz. */
  unit: string;
  values: number[];
}

export interface WaveformCsvMetadata {
  solver?: string;
  timestepSec?: number;
  reltol?: number;
  abstol?: number;
  vntol?: number;
  maxStep?: number;
  integration?: string;
  temperatureC?: number;
  notes?: string;
}

function metaLine(key: string, value: string | number | undefined): string | null {
  if (value === undefined || value === '') return null;
  return `# ${key}=${typeof value === 'number' ? value.toExponential(6) : value}`;
}

function csvNumber(v: number, precision: number): string {
  if (Number.isNaN(v)) return 'NaN';
  if (v === Infinity) return 'Inf';
  if (v === -Infinity) return '-Inf';
  return v.toPrecision(precision);
}

/**
 * Export waveform columns as CSV with a metadata header (solver, timestep,
 * tolerances) and explicit ISO units on every column. Non-finite samples are
 * written literally as NaN/Inf rather than silently blanked.
 */
export function waveformToCsv(columns: WaveformColumn[], meta: WaveformCsvMetadata = {}, opts: { precision?: number } = {}): string {
  if (!columns.length) throw new Error('waveformToCsv: no columns');
  const precision = Math.max(1, Math.min(17, Math.floor(opts.precision ?? 9)));
  const rows = Math.min(...columns.map((c) => c.values.length));
  const lines: string[] = ['# Schemarick waveform export'];
  const metaEntries: Array<[string, string | number | undefined]> = [
    ['solver', meta.solver ?? 'mna'],
    ['timestep_s', meta.timestepSec],
    ['reltol', meta.reltol],
    ['abstol', meta.abstol],
    ['vntol', meta.vntol],
    ['max_step_s', meta.maxStep],
    ['integration', meta.integration],
    ['temperature_c', meta.temperatureC],
    ['points', String(rows)],
    ['notes', meta.notes]
  ];
  for (const [k, v] of metaEntries) {
    const line = metaLine(k, v);
    if (line) lines.push(line);
  }
  const truncated = columns.some((c) => c.values.length !== rows);
  if (truncated) lines.push('# warning=columns had different lengths; truncated to the shortest');
  lines.push(columns.map((c) => `${c.name} [${c.unit}]`).join(','));
  for (let i = 0; i < rows; i++) lines.push(columns.map((c) => csvNumber(c.values[i] ?? NaN, precision)).join(','));
  return lines.join('\n');
}

/* ------------------------------------------------------- display clamping */

export interface DisplayClamp {
  text: string;
  /** Value safe for plotting (clamped into range). */
  value: number;
  clamped: boolean;
  divergent: boolean;
}

/**
 * Clamp only what is drawn, never what is known: the returned text always states
 * when a value was off-scale, and flags divergence when it is orders of magnitude
 * outside the range or non-finite.
 */
export function clampForDisplay(
  value: number,
  range: { min: number; max: number },
  opts: { unit?: string; divergentFactor?: number } = {}
): DisplayClamp {
  const unit = opts.unit ? ` ${opts.unit}` : '';
  const lo = Math.min(range.min, range.max);
  const hi = Math.max(range.min, range.max);
  const span = Math.max(1e-12, hi - lo);
  const factor = opts.divergentFactor ?? 100;
  if (!Number.isFinite(value)) {
    return { text: `⚠ ${Number.isNaN(value) ? 'NaN' : value > 0 ? '+∞' : '−∞'}${unit} (diverged)`, value: lo, clamped: true, divergent: true };
  }
  if (value < lo || value > hi) {
    const clamped = Math.max(lo, Math.min(hi, value));
    const divergent = Math.abs(value) > Math.max(Math.abs(lo), Math.abs(hi), span) * factor;
    const arrow = value > hi ? '>' : '<';
    return {
      text: divergent ? `⚠ ${value.toPrecision(3)}${unit} (diverged, display clamped)` : `${arrow} ${clamped.toPrecision(3)}${unit} (off-scale: ${value.toPrecision(3)}${unit})`,
      value: clamped,
      clamped: true,
      divergent
    };
  }
  return { text: `${value.toPrecision(4)}${unit}`, value, clamped: false, divergent: false };
}

/* --------------------------------------------------- verification report */

export interface VerificationCase {
  id: string;
  name: string;
  domain?: string;
  expected: number;
  actual: number;
  /** Relative tolerance unless absolute is set. */
  tolerance: number;
  absolute?: boolean;
  unit?: string | undefined;
}

export interface VerificationResult extends VerificationCase {
  passed: boolean;
  error: number;
}

/**
 * Collects solver results checked against analytical references and renders the
 * report as Markdown/CSV. Every entry carries its expected value and tolerance.
 */
export class SolverVerificationReport {
  readonly cases: VerificationCase[] = [];

  add(c: VerificationCase): void {
    this.cases.push(c);
  }

  results(): VerificationResult[] {
    return this.cases.map((c) => {
      const error = Math.abs(c.actual - c.expected);
      const allowed = c.absolute ? c.tolerance : c.tolerance * Math.max(Math.abs(c.expected), 1e-12);
      return { ...c, passed: error <= allowed, error };
    });
  }

  summary(): { total: number; passed: number; failed: number; passRate: number } {
    const rs = this.results();
    const passed = rs.filter((r) => r.passed).length;
    return { total: rs.length, passed, failed: rs.length - passed, passRate: rs.length ? passed / rs.length : 0 };
  }

  toMarkdown(): string {
    const s = this.summary();
    const lines = [
      '# Solver verification report',
      '',
      `Cases: ${s.total} · passed: ${s.passed} · failed: ${s.failed} · pass rate: ${(s.passRate * 100).toFixed(1)}%`,
      '',
      '| ID | Case | Expected | Actual | Tolerance | Result |',
      '|---|---|---|---|---|---|'
    ];
    for (const r of this.results()) {
      lines.push(`| ${r.id} | ${r.name} | ${r.expected.toPrecision(6)}${r.unit ? ' ' + r.unit : ''} | ${r.actual.toPrecision(6)}${r.unit ? ' ' + r.unit : ''} | ${r.tolerance}${r.absolute ? ' (abs)' : ' (rel)'} | ${r.passed ? 'PASS' : 'FAIL'} |`);
    }
    return lines.join('\n');
  }

  toCsv(): string {
    const lines = ['id,name,domain,expected,actual,tolerance,absolute,unit,error,passed'];
    for (const r of this.results()) {
      lines.push([r.id, r.name, r.domain ?? '', r.expected, r.actual, r.tolerance, r.absolute ? 1 : 0, r.unit ?? '', r.error, r.passed ? 1 : 0].join(','));
    }
    return lines.join('\n');
  }
}

/**
 * Analytical self-check suite: each case has a closed-form answer. This is the
 * content of the release verification report (publication itself is a CI step).
 */
export function buildSolverVerificationReport(): SolverVerificationReport {
  const report = new SolverVerificationReport();
  const approx = (id: string, name: string, expected: number, actual: number, tolerance = 1e-6, unit?: string, domain = 'sim') =>
    report.add({ id, name, expected, actual, tolerance, unit, domain });

  // 1) resistive divider with an ideal voltage source: Vmid = 10 · 1k/(1k+1k) = 5 V
  {
    const sys = new MnaSystem(3, 1);
    sys.stampVoltageSource(1, 0, 0, 10);
    sys.stampResistor(1, 2, 1000);
    sys.stampResistor(2, 0, 1000);
    const sol = sys.solve();
    approx('R-DIV', 'resistive divider', 5, sol.x?.[1] ?? NaN);
  }

  // 2) current source into a resistor: 2 mA · 1 kΩ = 2 V
  {
    const sys = new MnaSystem(2, 0);
    sys.stampCurrentSource(0, 1, 2e-3);
    sys.stampResistor(1, 0, 1000);
    const sol = sys.solve();
    approx('I-R', 'current source × resistor', 2, sol.x?.[0] ?? NaN);
  }

  // 3) VCVS with gain 10 driven by 0.5 V
  {
    const sys = new MnaSystem(3, 2);
    sys.stampVoltageSource(1, 0, 0, 0.5);
    sys.stampVcvs(2, 0, 1, 1, 0, 10);
    sys.stampResistor(2, 0, 1000);
    const sol = sys.solve();
    approx('VCVS', 'voltage-controlled voltage source', 5, sol.x?.[1] ?? NaN);
  }

  // 4) RC charging at t = τ: v = 5·(1 − e⁻¹)
  {
    const r = 1000, c = 1e-6, h = 1e-6, vTarget = 5;
    let v = 0;
    let iPrev = vTarget / r;
    for (let i = 0; i < Math.round(1e-3 / h); i++) {
      const comp = capacitorCompanion(c, h, 'trapezoidal', v, iPrev);
      const sys = new MnaSystem(3, 1);
      sys.stampVoltageSource(1, 0, 0, vTarget);
      sys.stampResistor(1, 2, r);
      sys.stampCapacitorCompanion(2, 0, comp);
      const sol = sys.solve();
      v = sol.x?.[1] ?? NaN;
      iPrev = (vTarget - v) / r;
    }
    approx('RC-τ', 'RC charge at one time constant', vTarget * (1 - Math.exp(-1)), v, 2e-3);
  }

  // 5) RL decay at t = τ: i = i0·e⁻¹
  {
    const l = 1e-3, r = 10, h = 1e-7;
    let i = 1;
    let lastV = 0;
    for (let step = 0; step < Math.round(1e-4 / h); step++) {
      const comp = inductorCompanion(l, h, 'trapezoidal', i, lastV);
      const sys = new MnaSystem(2, 1);
      sys.stampResistor(1, 0, r);
      sys.stampInductorCompanion(1, 0, 0, comp);
      const sol = sys.solve();
      if (!sol.x) { i = NaN; break; }
      i = sol.x[1] ?? sol.x[0] ?? NaN;
      lastV = sol.x[0] ?? NaN;
    }
    approx('RL-τ', 'RL decay at one time constant', Math.exp(-1), i, 5e-3);
  }

  // 6) first-order RC low-pass at fc: −3.01 dB and −45°; loop gain 10 → PM = 180° − atan(√99)
  {
    const r = 1000, c = 1e-6;
    const fc = 1 / (2 * Math.PI * r * c);
    const pts = acSweep([fc], (f) => {
      const z = { re: 1, im: 2 * Math.PI * f * r * c };
      const den = z.re * z.re + z.im * z.im;
      return { re: z.re / den, im: -z.im / den };
    });
    const acPoint = pts[0];
    approx('AC-DB', 'RC low-pass magnitude at fc', -3.0103, acPoint ? acPoint.magDb : NaN, 1e-3, 'dB');
    approx('AC-PH', 'RC low-pass phase at fc', -45, acPoint ? acPoint.phaseDeg : NaN, 1e-3, '°');
    const grid = Array.from({ length: 401 }, (_, i) => Math.pow(10, (5 * i) / 400));
    const loop = acSweep(grid, (f) => {
      const w = 2 * Math.PI * f * r * c;
      const den = 1 + w * w;
      return { re: 10 / den, im: (-10 * w) / den };
    });
    const pm = bodeMargins(loop).phaseMarginDeg ?? NaN;
    approx('AC-PM', 'RC loop phase margin (gain 10)', 180 - (Math.atan(Math.sqrt(99)) * 180) / Math.PI, pm, 1, '°');
  }

  // 7) power of a sine: Pavg = Vp·Ip/2
  {
    const vp = 10, ip = 2, f = 50, n = 4000, T = 1 / f;
    const samples = Array.from({ length: n }, (_, i) => {
      const t = (2 * T * i) / (n - 1);
      return { t, v: vp * Math.sin(2 * Math.PI * f * t), i: ip * Math.sin(2 * Math.PI * f * t) };
    });
    const p = integratePower(samples);
    approx('P-SIN', 'average power of sine', (vp * ip) / 2, p.averageW, 1e-4, 'W');
    approx('V-RMS', 'RMS voltage of sine', vp / Math.SQRT2, p.rmsV, 1e-4, 'V');
  }

  // 8) linear solve residual on a Hilbert-like system
  {
    const A = [[2, 1, 0], [1, 3, 1], [0, 1, 4]];
    const b = [3, 5, 6];
    const sol = solveLinearSystem(A, b);
    approx('LU', '3×3 linear system residual', 0, sol.residual, 1, undefined);
    approx('LU-X', '3×3 linear system x0', 19 / 18, sol.x?.[0] ?? NaN, 1e-9);
  }

  return report;
}
