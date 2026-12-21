/* MNA circuit solver core: matrix stamps, LU with singularity diagnostics, topology
   analysis (floating nodes / voltage-source loops / groundless circuits), Newton with
   damping and device limiting hooks, gmin & source stepping, trapezoidal/Gear integration,
   LTE adaptive stepping, KCL residuals, IC/UIC semantics and solver settings.
   Pure TypeScript, zero dependencies - every routine is verifiable against an analytical
   reference in Node. */

import { assertNever } from './invariants.ts';

/* ------------------------------------------------------------------ settings */

/** Bounds-checked array read: throws instead of returning `undefined` on an invariant violation. */
function mustAt<T>(arr: readonly T[], i: number): T {
  const v = arr[i];
  if (v === undefined) throw new RangeError(`Index ${i} out of bounds (length ${arr.length})`);
  return v;
}

/** Bounds-checked matrix read with a neutral 0 fallback for structurally sparse rows. */
function cell(m: readonly (readonly number[])[], i: number, j: number): number {
  return m[i]?.[j] ?? 0;
}

export type IntegrationMethod = 'trapezoidal' | 'gear1' | 'gear2';

export interface MnaSettings {
  /** Relative tolerance for Newton convergence. */
  reltol: number;
  /** Absolute current tolerance (A). */
  abstol: number;
  /** Absolute voltage tolerance (V). */
  vntol: number;
  /** Minimum conductance to ground used by gmin stepping. */
  gmin: number;
  /** Maximum Newton iterations per timestep. */
  maxIterations: number;
  /** Largest allowed timestep (s). */
  maxStep: number;
  /** Smallest allowed timestep (s). */
  minStep: number;
  /** Integration method for reactive elements. */
  integration: IntegrationMethod;
  /** gmin ladder steps. */
  gminSteps: number;
  /** Source ladder steps. */
  sourceSteps: number;
  /** Newton damping factor in (0, 1]. */
  damping: number;
  /** Simulation temperature (K). */
  temperatureK: number;
}

export const DEFAULT_MNA_SETTINGS: MnaSettings = {
  reltol: 1e-3,
  abstol: 1e-12,
  vntol: 1e-6,
  gmin: 1e-12,
  maxIterations: 100,
  maxStep: 1e-3,
  minStep: 1e-12,
  integration: 'trapezoidal',
  gminSteps: 10,
  sourceSteps: 10,
  damping: 1,
  temperatureK: 300.15
};

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Validate & clamp a partial settings object. Invalid entries fall back to the documented default. */
export function normalizeMnaSettings(partial: Partial<MnaSettings> = {}): MnaSettings {
  const d = DEFAULT_MNA_SETTINGS;
  const reltol = finiteOr(partial.reltol, d.reltol);
  const abstol = finiteOr(partial.abstol, d.abstol);
  const vntol = finiteOr(partial.vntol, d.vntol);
  const gmin = finiteOr(partial.gmin, d.gmin);
  const maxIterations = Math.floor(finiteOr(partial.maxIterations, d.maxIterations));
  const maxStep = finiteOr(partial.maxStep, d.maxStep);
  const minStep = finiteOr(partial.minStep, d.minStep);
  const gminSteps = Math.floor(finiteOr(partial.gminSteps, d.gminSteps));
  const sourceSteps = Math.floor(finiteOr(partial.sourceSteps, d.sourceSteps));
  const damping = finiteOr(partial.damping, d.damping);
  const temperatureK = finiteOr(partial.temperatureK, d.temperatureK);
  const integration = partial.integration === 'trapezoidal' || partial.integration === 'gear1' || partial.integration === 'gear2' ? partial.integration : d.integration;
  const effMaxStep = maxStep > 0 ? maxStep : d.maxStep;
  const effMinStep = minStep > 0 ? Math.min(minStep, effMaxStep) : Math.min(d.minStep, effMaxStep);
  return {
    reltol: reltol > 1e-12 && reltol < 1 ? reltol : d.reltol,
    abstol: abstol > 0 ? abstol : d.abstol,
    vntol: vntol > 0 ? vntol : d.vntol,
    gmin: gmin >= 0 ? gmin : d.gmin,
    maxIterations: maxIterations >= 1 ? Math.min(maxIterations, 100000) : d.maxIterations,
    maxStep: effMaxStep,
    minStep: effMinStep,
    integration,
    gminSteps: gminSteps >= 1 ? Math.min(gminSteps, 1000) : d.gminSteps,
    sourceSteps: sourceSteps >= 1 ? Math.min(sourceSteps, 1000) : d.sourceSteps,
    damping: damping > 0 && damping <= 1 ? damping : d.damping,
    temperatureK: temperatureK > 0 ? temperatureK : d.temperatureK
  };
}

/* ------------------------------------------------------------ linear algebra */

export interface LinearSolveResult {
  /** Solution vector, or null when the matrix is singular. */
  x: number[] | null;
  singular: boolean;
  /** Original equation row indices whose pivot vanished (floating nodes / source loops). */
  zeroPivots: number[];
  /** Smallest pivot magnitude over the largest, after pivoting. */
  pivotRatio: number;
  /** Infinity norm of A·x − b for the returned solution (Infinity when singular). */
  residual: number;
}

function maxAbs(values: number[]): number {
  let m = 0;
  for (const v of values) {
    const a = Math.abs(v);
    if (a > m) m = a;
  }
  return m;
}

/** Dense LU solve with scaled partial pivoting. Reports singular pivots instead of returning NaN. */
export function solveLinearSystem(A: number[][], b: number[]): LinearSolveResult {
  const n = A.length;
  if (n === 0 || b.length !== n) {
    return { x: null, singular: true, zeroPivots: [], pivotRatio: 0, residual: Infinity };
  }
  const M = A.map((row) => row.slice());
  const rhs = b.slice();
  const scale = M.map((row) => Math.max(1, maxAbs(row)));
  const perm = Array.from({ length: n }, (_, i) => i);
  const zeroPivots: number[] = [];
  let minPivot = Infinity;
  let maxPivot = 0;

  for (let k = 0; k < n; k++) {
    let piv = -1;
    let best = 0;
    for (let i = k; i < n; i++) {
      const ratio = Math.abs(cell(M, i, k)) / mustAt(scale, mustAt(perm, i));
      if (ratio > best) {
        best = ratio;
        piv = i;
      }
    }
    if (piv < 0 || best <= 1e-14) {
      for (let i = k; i < n; i++) {
        if (Math.abs(cell(M, i, k)) <= 1e-14 * mustAt(scale, mustAt(perm, i))) {
          const idx = mustAt(perm, i);
          if (!zeroPivots.includes(idx)) zeroPivots.push(idx);
        }
      }
      return { x: null, singular: true, zeroPivots: zeroPivots.sort((p, q) => p - q), pivotRatio: 0, residual: Infinity };
    }
    if (piv !== k) {
      const tmp = mustAt(M, k); M[k] = mustAt(M, piv); M[piv] = tmp;
      const tb = mustAt(rhs, k); rhs[k] = mustAt(rhs, piv); rhs[piv] = tb;
      const tp = mustAt(perm, k); perm[k] = mustAt(perm, piv); perm[piv] = tp;
    }
    const p = Math.abs(cell(M, k, k));
    if (p < minPivot) minPivot = p;
    if (p > maxPivot) maxPivot = p;
    for (let i = k + 1; i < n; i++) {
      const f = cell(M, i, k) / cell(M, k, k);
      if (f === 0) continue;
      for (let j = k; j < n; j++) {
        const row = mustAt(M, i);
        row[j] = (row[j] ?? 0) - f * cell(M, k, j);
      }
      rhs[i] = mustAt(rhs, i) - f * mustAt(rhs, k);
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s: number = mustAt(rhs, i);
    for (let j = i + 1; j < n; j++) s -= cell(M, i, j) * mustAt(x, j);
    const diag = cell(M, i, i);
    x[i] = s / diag;
  }
  let residual = 0;
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < n; j++) s += cell(A, i, j) * mustAt(x, j);
    residual = Math.max(residual, Math.abs(s - mustAt(b, i)));
  }
  return {
    x,
    singular: false,
    zeroPivots: [],
    pivotRatio: maxPivot > 0 ? minPivot / maxPivot : 0,
    residual
  };
}

/* -------------------------------------------------------------- MNA stamps */

/**
 * Modified nodal analysis matrix builder. Node 0 is ground and is not an unknown;
 * nodes 1..nodeCount-1 map to rows 0..nodeCount-2, branches follow.
 */
export class MnaSystem {
  readonly nodeCount: number;
  readonly branchCount: number;
  readonly size: number;
  readonly A: number[][];
  readonly b: number[];

  constructor(nodeCount: number, branchCount = 0) {
    this.nodeCount = Math.max(1, Math.floor(nodeCount));
    this.branchCount = Math.max(0, Math.floor(branchCount));
    this.size = this.nodeCount - 1 + this.branchCount;
    this.A = Array.from({ length: this.size }, () => new Array<number>(this.size).fill(0));
    this.b = new Array<number>(this.size).fill(0);
  }

  /** Row index for a node (ground -> -1). */
  rowOf(node: number): number {
    return node >= 1 && node < this.nodeCount ? node - 1 : -1;
  }

  branchRow(branch: number): number {
    return this.nodeCount - 1 + branch;
  }

  /** Descriptive name of an equation row (for singular-matrix reports). */
  describeRow(row: number): string {
    if (row < this.nodeCount - 1) return `node ${row + 1}`;
    return `branch current ${row - (this.nodeCount - 1)}`;
  }

  /** Bounds-checked stamp into A[i][j] (rows/cols are validated against the matrix size). */
  private stampAdd(i: number, j: number, value: number): void {
    const row = this.A[i];
    if (row === undefined) throw new RangeError(`MNA row ${i} out of range (size ${this.size})`);
    row[j] = (row[j] ?? 0) + value;
  }

  stampConductance(a: number, b: number, g: number): void {
    if (!Number.isFinite(g) || g === 0) return;
    const ia = this.rowOf(a);
    const ib = this.rowOf(b);
    if (ia >= 0) this.stampAdd(ia, ia, g);
    if (ib >= 0) this.stampAdd(ib, ib, g);
    if (ia >= 0 && ib >= 0) {
      this.stampAdd(ia, ib, -g);
      this.stampAdd(ib, ia, -g);
    }
  }

  /** Resistor stamp. Rejects negative/zero values here; buildStaticMna maps zero to a short. */
  stampResistor(a: number, b: number, ohms: number): void {
    if (!(ohms > 0) || !Number.isFinite(ohms)) {
      throw new Error(`stampResistor: invalid resistance ${ohms} (use stampShort for 0 Ω)`);
    }
    this.stampConductance(a, b, 1 / ohms);
  }

  /** Current source pushing `amps` from node `from` through the source into node `to`. */
  stampCurrentSource(from: number, to: number, amps: number): void {
    if (!Number.isFinite(amps) || amps === 0) return;
    const iF = this.rowOf(from);
    const iT = this.rowOf(to);
    if (iF >= 0) this.b[iF] = (this.b[iF] ?? 0) - amps;
    if (iT >= 0) this.b[iT] = (this.b[iT] ?? 0) + amps;
  }

  /** Independent voltage source v(p) − v(n) = volts, with its branch current unknown. */
  stampVoltageSource(p: number, n: number, branch: number, volts: number): void {
    const ip = this.rowOf(p);
    const inn = this.rowOf(n);
    const ib = this.branchRow(branch);
    if (ip >= 0) {
      this.stampAdd(ip, ib, 1);
      this.stampAdd(ib, ip, 1);
    }
    if (inn >= 0) {
      this.stampAdd(inn, ib, -1);
      this.stampAdd(ib, inn, -1);
    }
    this.b[ib] = (this.b[ib] ?? 0) + volts;
  }

  /** Zero-volt source: an ideal short / closed switch / DC inductor. */
  stampShort(p: number, n: number, branch: number): void {
    this.stampVoltageSource(p, n, branch, 0);
  }

  /** Voltage-controlled voltage source: branch k spans p,n and enforces v(p,n) = gain·v(cp,cn). */
  stampVcvs(p: number, n: number, branch: number, cp: number, cn: number, gain: number): void {
    this.stampVoltageSource(p, n, branch, 0);
    const ib = this.branchRow(branch);
    const icp = this.rowOf(cp);
    const icn = this.rowOf(cn);
    if (icp >= 0) this.stampAdd(ib, icp, -gain);
    if (icn >= 0) this.stampAdd(ib, icn, gain);
  }

  /** Voltage-controlled current source: pushes gm·v(cp,cn) from p through the source into n. */
  stampVccs(p: number, n: number, cp: number, cn: number, gm: number): void {
    const ip = this.rowOf(p);
    const inn = this.rowOf(n);
    const icp = this.rowOf(cp);
    const icn = this.rowOf(cn);
    if (ip >= 0 && icp >= 0) this.stampAdd(ip, icp, gm);
    if (ip >= 0 && icn >= 0) this.stampAdd(ip, icn, -gm);
    if (inn >= 0 && icp >= 0) this.stampAdd(inn, icp, -gm);
    if (inn >= 0 && icn >= 0) this.stampAdd(inn, icn, gm);
  }

  /** Current-controlled current source: gain·i(controlBranch) from p through the source into n. */
  stampCccs(p: number, n: number, controlBranch: number, gain: number): void {
    const ip = this.rowOf(p);
    const inn = this.rowOf(n);
    const ic = this.branchRow(controlBranch);
    if (ip >= 0) this.stampAdd(ip, ic, gain);
    if (inn >= 0) this.stampAdd(inn, ic, -gain);
  }

  /** Current-controlled voltage source: v(p,n) = r·i(controlBranch). */
  stampCcvs(p: number, n: number, branch: number, controlBranch: number, r: number): void {
    this.stampVoltageSource(p, n, branch, 0);
    const ib = this.branchRow(branch);
    const ic = this.branchRow(controlBranch);
    this.stampAdd(ib, ic, -r);
  }

  /** DC inductor: a short. Transient behaviour uses stampInductorCompanion. */
  stampInductorDC(p: number, n: number, branch: number): void {
    this.stampShort(p, n, branch);
  }

  /** Capacitor companion (trapezoidal/Gear/Backward Euler): G between a,b plus Ieq injected at a. */
  stampCapacitorCompanion(a: number, b: number, companion: CapacitorCompanion): void {
    this.stampConductance(a, b, companion.conductance);
    this.stampCurrentSource(b, a, companion.ieq);
  }

  /** Inductor companion as branch equation v(p,n) − R·i = veq. */
  stampInductorCompanion(p: number, n: number, branch: number, companion: InductorCompanion): void {
    const ip = this.rowOf(p);
    const inn = this.rowOf(n);
    const ib = this.branchRow(branch);
    if (ip >= 0) {
      this.stampAdd(ip, ib, 1);
      this.stampAdd(ib, ip, 1);
    }
    if (inn >= 0) {
      this.stampAdd(inn, ib, -1);
      this.stampAdd(ib, inn, -1);
    }
    this.stampAdd(ib, ib, -companion.resistance);
    this.b[ib] = (this.b[ib] ?? 0) + companion.veq;
  }

  solve(): LinearSolveResult {
    return solveLinearSystem(this.A, this.b);
  }
}

/* --------------------------------------------------- integration companions */

export interface CapacitorCompanion {
  conductance: number;
  ieq: number;
}

/**
 * Companion model for i = C·dv/dt.
 * Backward Euler: G = C/h, Ieq = G·v_prev.
 * Trapezoidal:   G = 2C/h, Ieq = G·v_prev + i_prev.
 * Gear-2:        G = 1.5C/h, Ieq = 2C/h·v_prev − 0.5C/h·v_prev2.
 */
export function capacitorCompanion(
  cFarad: number,
  hSec: number,
  method: IntegrationMethod = 'trapezoidal',
  vPrev = 0,
  iPrev = 0,
  vPrev2 = 0
): CapacitorCompanion {
  const c = Math.max(0, Number.isFinite(cFarad) ? cFarad : 0);
  const h = Math.max(1e-18, Number.isFinite(hSec) ? hSec : 1e-18);
  if (method === 'gear1') return { conductance: c / h, ieq: (c / h) * vPrev };
  if (method === 'gear2') return { conductance: (1.5 * c) / h, ieq: ((2 * c) / h) * vPrev - ((0.5 * c) / h) * vPrev2 };
  return { conductance: (2 * c) / h, ieq: ((2 * c) / h) * vPrev + iPrev };
}

export interface InductorCompanion {
  resistance: number;
  veq: number;
}

/**
 * Companion model for v = L·di/dt expressed as v − R·i = veq.
 * Backward Euler: R = L/h, veq = −R·i_prev.
 * Trapezoidal:   R = 2L/h, veq = −(R·i_prev + v_prev).
 * Gear-2:        R = 1.5L/h, veq = −(2L/h·i_prev − 0.5L/h·i_prev2).
 */
export function inductorCompanion(
  lHenry: number,
  hSec: number,
  method: IntegrationMethod = 'trapezoidal',
  iPrev = 0,
  vPrev = 0,
  iPrev2 = 0
): InductorCompanion {
  const l = Math.max(0, Number.isFinite(lHenry) ? lHenry : 0);
  const h = Math.max(1e-18, Number.isFinite(hSec) ? hSec : 1e-18);
  if (method === 'gear1') return { resistance: l / h, veq: -(l / h) * iPrev };
  if (method === 'gear2') return { resistance: (1.5 * l) / h, veq: -(((2 * l) / h) * iPrev - ((0.5 * l) / h) * iPrev2) };
  return { resistance: (2 * l) / h, veq: -(((2 * l) / h) * iPrev + vPrev) };
}

/* --------------------------------------------------------------- validation */

export interface ComponentValueCheck {
  ok: boolean;
  normalized: number;
  mode: 'normal' | 'short' | 'open' | 'rejected';
  reason?: string;
}

/**
 * Validate a passive value. Negative/NaN values are rejected unless explicitly allowed;
 * zero is mapped to a short (R, L) or open (C) instead of dividing by zero.
 */
export function validateComponentValue(kind: 'R' | 'C' | 'L', value: number, opts: { allowNegative?: boolean } = {}): ComponentValueCheck {
  if (!Number.isFinite(value)) return { ok: false, normalized: 0, mode: 'rejected', reason: `${kind} value must be finite (got ${value})` };
  if (value < 0 && !opts.allowNegative) {
    return { ok: false, normalized: 0, mode: 'rejected', reason: `negative ${kind} value ${value} rejected (set allowNegative to model it explicitly)` };
  }
  if (value === 0) {
    if (kind === 'C') return { ok: true, normalized: 0, mode: 'open', reason: '0 F capacitor is an open circuit' };
    return { ok: true, normalized: 0, mode: 'short', reason: `0 ${kind === 'R' ? 'Ω' : 'H'} is an ideal short` };
  }
  return { ok: true, normalized: value, mode: 'normal' };
}

export interface MutualInductanceCheck {
  ok: boolean;
  mutualHenry: number;
  reason?: string;
}

/** Coupling coefficient must satisfy |k| < 1 for a positive-definite inductance matrix. */
export function validateMutualInductance(l1Henry: number, l2Henry: number, k: number): MutualInductanceCheck {
  if (!(l1Henry > 0) || !(l2Henry > 0) || !Number.isFinite(l1Henry) || !Number.isFinite(l2Henry)) {
    return { ok: false, mutualHenry: 0, reason: 'both inductances must be finite and positive' };
  }
  if (!Number.isFinite(k)) return { ok: false, mutualHenry: 0, reason: 'coupling coefficient must be finite' };
  if (Math.abs(k) >= 1) return { ok: false, mutualHenry: 0, reason: `|k| = ${Math.abs(k)} must be < 1 (perfect coupling is singular)` };
  return { ok: true, mutualHenry: k * Math.sqrt(l1Henry * l2Henry) };
}

/** Cholesky check: an inductance matrix with couplings is positive definite iff this succeeds. */
export function couplingMatrixPositiveDefinite(inductances: number[], couplings: Array<{ i: number; j: number; k: number }>): boolean {
  const n = inductances.length;
  if (!n) return false;
  const M = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    const li = inductances[i];
    if (li === undefined || !(li > 0)) return false;
    mustAt(M, i)[i] = li;
  }
  for (const c of couplings) {
    if (c.i < 0 || c.j < 0 || c.i >= n || c.j >= n || c.i === c.j) return false;
    if (Math.abs(c.k) >= 1) return false;
    const li = inductances[c.i];
    const lj = inductances[c.j];
    if (li === undefined || lj === undefined) return false;
    const m = c.k * Math.sqrt(li * lj);
    mustAt(M, c.i)[c.j] = m;
    mustAt(M, c.j)[c.i] = m;
  }
  const Lc = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = cell(M, i, j);
      for (let k = 0; k < j; k++) s -= cell(Lc, i, k) * cell(Lc, j, k);
      if (i === j) {
        if (!(s > 0)) return false;
        mustAt(Lc, i)[i] = Math.sqrt(s);
      } else {
        mustAt(Lc, i)[j] = s / cell(Lc, j, j);
      }
    }
  }
  return true;
}

/* ---------------------------------------------------------------- topology */

export type TopologyKind = 'floating-node' | 'voltage-source-loop' | 'groundless';

export interface TopologyElement {
  kind: 'R' | 'C' | 'L' | 'V' | 'I' | 'D' | 'Q' | 'M' | 'SW' | 'E' | 'G' | 'H' | 'F';
  a?: number;
  b?: number;
  nodes?: number[];
  id?: string;
  closed?: boolean;
}

export interface TopologyIssue {
  kind: TopologyKind;
  nodes: number[];
  detail: string;
  elementIds: string[];
}

export interface TopologyReport {
  issues: TopologyIssue[];
  floatingNodes: number[];
  voltageSourceLoops: number[][];
  grounded: boolean;
}

function makeUnionFind() {
  const parent = new Map<number, number>();
  const find = (x: number): number => {
    let r = x;
    while (parent.get(r) !== undefined && parent.get(r) !== r) r = parent.get(r) as number;
    let cur = x;
    while (parent.get(cur) !== undefined && parent.get(cur) !== r) {
      const next = parent.get(cur) as number;
      parent.set(cur, r);
      cur = next;
    }
    return r;
  };
  const ensure = (x: number) => { if (!parent.has(x)) parent.set(x, x); };
  const union = (x: number, y: number): boolean => {
    ensure(x); ensure(y);
    const rx = find(x), ry = find(y);
    if (rx === ry) return false;
    parent.set(rx, ry);
    return true;
  };
  return { find, ensure, union, parent };
}

function nodesOf(el: TopologyElement): number[] {
  const out: number[] = [];
  if (el.nodes) out.push(...el.nodes);
  if (el.a !== undefined) out.push(el.a);
  if (el.b !== undefined) out.push(el.b);
  return out.filter((n) => Number.isFinite(n));
}

/**
 * Analyse circuit connectivity:
 *  - groundless: no element touches the ground node at all;
 *  - floating-node: a connected component of conducting elements with no ground reference;
 *  - voltage-source-loop: a cycle of voltage-defining elements (V sources, inductors, closed switches).
 */
export function analyzeTopology(nodeCount: number, elements: TopologyElement[], opts: { ground?: number } = {}): TopologyReport {
  const ground = opts.ground ?? 0;
  const count = Math.max(1, Math.floor(nodeCount));
  const allNodes = new Set<number>();
  const issues: TopologyIssue[] = [];
  const conductanceUF = makeUnionFind();
  const voltageUF = makeUnionFind();
  let touchesGround = false;

  for (let i = 0; i < count; i++) {
    conductanceUF.ensure(i);
    voltageUF.ensure(i);
  }
  for (const el of elements) {
    const ns = nodesOf(el);
    ns.forEach((n) => allNodes.add(n));
    if (ns.includes(ground)) touchesGround = true;
    if (el.kind === 'I') continue; // current sources do not define potential
    if (el.kind === 'SW' && el.closed === false) continue;
    // dependent sources: control nodes are part of the element for connectivity purposes
    const firstNode = ns[0];
    if (firstNode !== undefined) {
      for (let i = 1; i < ns.length; i++) {
        const other = ns[i];
        if (other !== undefined) conductanceUF.union(firstNode, other);
      }
    }
    const definesVoltage = el.kind === 'V' || el.kind === 'L' || el.kind === 'E' || el.kind === 'H' || (el.kind === 'SW' && el.closed !== false);
    if (definesVoltage && ns.length >= 2) {
      const a = ns[0];
      const b = ns[1];
      if (a === undefined || b === undefined) continue;
      if (!voltageUF.union(a, b)) {
        const loop = [a, b];
        issues.push({
          kind: 'voltage-source-loop',
          nodes: loop,
          detail: `voltage-defining elements form a loop between nodes ${a} and ${b} (parallel voltage sources/inductors/shorts over-constrain the node voltages)`,
          elementIds: el.id ? [el.id] : []
        });
      }
    }
  }

  const grounded = touchesGround || allNodes.size === 0;
  if (!grounded && allNodes.size > 0) {
    issues.push({
      kind: 'groundless',
      nodes: [...allNodes].sort((a, b) => a - b),
      detail: 'no node is connected to ground - node voltages are only defined up to a constant offset',
      elementIds: []
    });
  } else {
    const byRoot = new Map<number, number[]>();
    allNodes.forEach((n) => {
      const r = conductanceUF.find(n);
      if (!byRoot.has(r)) byRoot.set(r, []);
      (byRoot.get(r) as number[]).push(n);
    });
    const groundRoot = conductanceUF.find(ground);
    byRoot.forEach((nodes, root) => {
      if (root === groundRoot) return;
      const sorted = [...nodes].sort((a, b) => a - b);
      issues.push({
        kind: 'floating-node',
        nodes: sorted,
        detail: `nets ${sorted.join(', ')} have no conductive path to ground`,
        elementIds: []
      });
    });
  }

  const floatingNodes = [...new Set(issues.filter((i) => i.kind === 'floating-node').flatMap((i) => i.nodes))].sort((a, b) => a - b);
  const voltageSourceLoops = issues.filter((i) => i.kind === 'voltage-source-loop').map((i) => i.nodes);
  return { issues, floatingNodes, voltageSourceLoops, grounded };
}

/** Human-readable topology diagnostics for the solver status panel. */
export function formatTopologyIssues(issues: TopologyIssue[]): string[] {
  return issues.map((i) => {
    if (i.kind === 'groundless') return `Groundless circuit: ${i.detail}. Add a GND connection.`;
    if (i.kind === 'voltage-source-loop') return `Singular matrix: ${i.detail}.`;
    return `Floating node(s) ${i.nodes.join(', ')}: ${i.detail}. Tie them to a source or ground.`;
  });
}

/** Guidance shown when a circuit has no ground reference. */
export function groundlessGuidance(): string {
  return 'This circuit has no ground reference. Connect any net to GND (or mark a net as ground) so node voltages are defined; otherwise every voltage is floating and the solver cannot produce a unique answer.';
}

/* ------------------------------------------------------------ static MNA */

export type StaticElement =
  | { kind: 'R'; a: number; b: number; ohms: number; id?: string }
  | { kind: 'C'; a: number; b: number; farad: number; id?: string }
  | { kind: 'L'; a: number; b: number; henry: number; id?: string }
  | { kind: 'V'; a: number; b: number; volts: number; id?: string }
  | { kind: 'I'; a: number; b: number; amps: number; id?: string }
  | { kind: 'E'; a: number; b: number; cp: number; cn: number; gain: number; id?: string }
  | { kind: 'G'; a: number; b: number; cp: number; cn: number; gm: number; id?: string }
  | { kind: 'F'; a: number; b: number; control: string; gain: number; id?: string }
  | { kind: 'H'; a: number; b: number; control: string; r: number; id?: string }
  | { kind: 'SW'; a: number; b: number; closed: boolean; id?: string };

export interface StaticMnaSolution extends LinearSolveResult {
  nodeVoltages: number[];
  branchCurrents: number[];
}

export interface StaticMnaCircuit {
  system: MnaSystem;
  branchOf: Map<string, number>;
  notes: string[];
  rejected: Array<{ id: string; reason: string }>;
  solve(): StaticMnaSolution;
}

/**
 * Build a DC MNA system from a netlist fragment. Zero-ohm resistors, DC inductors and
 * closed switches become short branches instead of dividing by zero. Negative passives are
 * rejected with a reason. Capacitors are opens in DC.
 */
export function buildStaticMna(nodeCount: number, elements: StaticElement[]): StaticMnaCircuit {
  const notes: string[] = [];
  const rejected: Array<{ id: string; reason: string }> = [];
  const branchOf = new Map<string, number>();
  let branches = 0;
  const shortIds = new Set<string>();
  const branchIds = new Set<string>();
  const controlIds = new Set<string>();

  elements.forEach((el, i) => {
    const id = el.id ?? `#${i}`;
    if (el.kind === 'E' || el.kind === 'H' || el.kind === 'V') branchIds.add(id);
    if (el.kind === 'F' || el.kind === 'H') controlIds.add(el.control);
    if (el.kind === 'SW' && el.closed) shortIds.add(id);
    if (el.kind === 'L') shortIds.add(id);
    if (el.kind === 'R') {
      const chk = validateComponentValue('R', el.ohms);
      if (!chk.ok) rejected.push({ id, reason: chk.reason ?? 'invalid resistance' });
      else if (chk.mode === 'short') shortIds.add(id);
    }
    if (el.kind === 'C') {
      const chk = validateComponentValue('C', el.farad);
      if (!chk.ok) rejected.push({ id, reason: chk.reason ?? 'invalid capacitance' });
    }
  });
  if (controlIds.size) {
    controlIds.forEach((cid) => {
      if (!branchIds.has(cid) && !shortIds.has(cid)) rejected.push({ id: cid, reason: `dependent source control "${cid}" has no voltage-source/inductor branch` });
    });
  }
  const shortBranches = [...shortIds];
  const voltageBranches = [...branchIds];
  const totalBranches = shortBranches.length + voltageBranches.length;
  const system = new MnaSystem(nodeCount, totalBranches);
  shortBranches.forEach((id, k) => branchOf.set(id, k));
  voltageBranches.forEach((id, k) => branchOf.set(id, shortBranches.length + k));

  elements.forEach((el, i) => {
    const id = el.id ?? `#${i}`;
    if (rejected.some((r) => r.id === id)) return;
    switch (el.kind) {
      case 'R': {
        const chk = validateComponentValue('R', el.ohms);
        if (chk.mode === 'short') {
          const br = branchOf.get(id) as number;
          system.stampShort(el.a, el.b, br);
          notes.push(`${id}: 0 Ω resistor stamped as ideal short`);
        } else if (chk.mode === 'normal') {
          system.stampResistor(el.a, el.b, el.ohms);
        }
        break;
      }
      case 'C':
        if (el.farad === 0) notes.push(`${id}: 0 F capacitor is an open`);
        break;
      case 'L': {
        const br = branchOf.get(id) as number;
        system.stampInductorDC(el.a, el.b, br);
        notes.push(`${id}: inductor is a short at DC`);
        break;
      }
      case 'V':
        system.stampVoltageSource(el.a, el.b, branchOf.get(id) as number, el.volts);
        break;
      case 'I':
        system.stampCurrentSource(el.a, el.b, el.amps);
        break;
      case 'E':
        system.stampVcvs(el.a, el.b, branchOf.get(id) as number, el.cp, el.cn, el.gain);
        break;
      case 'G':
        system.stampVccs(el.a, el.b, el.cp, el.cn, el.gm);
        break;
      case 'F':
        system.stampCccs(el.a, el.b, branchOf.get(el.control) as number, el.gain);
        break;
      case 'H':
        system.stampCcvs(el.a, el.b, branchOf.get(id) as number, branchOf.get(el.control) as number, el.r);
        break;
      case 'SW':
        if (el.closed) {
          system.stampShort(el.a, el.b, branchOf.get(id) as number);
          notes.push(`${id}: closed switch is an ideal short`);
        } else {
          notes.push(`${id}: open switch is an open`);
        }
        break;
      default:
        assertNever(el);
    }
  });

  return {
    system,
    branchOf,
    notes,
    rejected,
    solve(): StaticMnaSolution {
      const res = system.solve();
      const nodeVoltages = new Array<number>(nodeCount).fill(0);
      nodeVoltages[0] = 0;
      const branchCurrents = new Array<number>(totalBranches).fill(0);
      if (res.x) {
        for (let n = 1; n < nodeCount; n++) nodeVoltages[n] = res.x[n - 1] ?? 0;
        for (let k = 0; k < totalBranches; k++) branchCurrents[k] = res.x[nodeCount - 1 + k] ?? 0;
      }
      return { ...res, nodeVoltages, branchCurrents };
    }
  };
}

/* ---------------------------------------------------------------- Newton */

export interface NewtonEvaluation {
  f: number[];
  jacobian: number[][];
}

export interface NewtonOptions {
  maxIterations?: number;
  reltol?: number;
  abstol?: number;
  vntol?: number;
  damping?: number;
  /** Device limiter, e.g. pnjlim/fetlim applied per unknown. */
  limit?: (next: number[], prev: number[]) => number[];
}

export type NewtonReason = 'converged' | 'max-iterations' | 'singular' | 'diverged';

export interface NewtonDiagnostics {
  iterations: number;
  converged: boolean;
  reason: NewtonReason;
  residual: number;
  residualHistory: number[];
  limitedSteps: number;
  dampingApplied: number;
}

/**
 * Damped Newton-Raphson with an optional device limiter and explicit iteration cap.
 * Convergence requires both a small update (reltol/vntol/abstol) and a small residual.
 */
export function newtonSolve(
  initial: number[],
  evaluate: (x: number[]) => NewtonEvaluation,
  opts: NewtonOptions = {}
): { x: number[]; diagnostics: NewtonDiagnostics } {
  const maxIterations = Math.max(1, Math.floor(opts.maxIterations ?? 100));
  const reltol = opts.reltol ?? 1e-3;
  const abstol = opts.abstol ?? 1e-12;
  const vntol = opts.vntol ?? 1e-6;
  const damping = opts.damping != null && opts.damping > 0 && opts.damping <= 1 ? opts.damping : 1;
  const limit = opts.limit;
  let x = initial.slice();
  const history: number[] = [];
  let limitedSteps = 0;
  let firstResidual = Infinity;

  for (let iter = 1; iter <= maxIterations; iter++) {
    const ev = evaluate(x);
    if (ev.f.length !== x.length || ev.jacobian.length !== x.length) {
      return { x, diagnostics: { iterations: iter, converged: false, reason: 'singular', residual: Infinity, residualHistory: history, limitedSteps, dampingApplied: damping } };
    }
    const residual = maxAbs(ev.f);
    history.push(residual);
    if (iter === 1) firstResidual = residual;
    if (!Number.isFinite(residual)) {
      return { x, diagnostics: { iterations: iter, converged: false, reason: 'diverged', residual, residualHistory: history, limitedSteps, dampingApplied: damping } };
    }
    if (residual <= abstol) {
      return { x, diagnostics: { iterations: iter, converged: true, reason: 'converged', residual, residualHistory: history, limitedSteps, dampingApplied: damping } };
    }
    if (firstResidual > 0 && residual > 1e12 * firstResidual + 1e12) {
      return { x, diagnostics: { iterations: iter, converged: false, reason: 'diverged', residual, residualHistory: history, limitedSteps, dampingApplied: damping } };
    }
    const lin = solveLinearSystem(ev.jacobian, ev.f.map((v) => -v));
    if (lin.singular || !lin.x) {
      return { x, diagnostics: { iterations: iter, converged: false, reason: 'singular', residual, residualHistory: history, limitedSteps, dampingApplied: damping } };
    }
    let next = x.map((v, i) => v + (lin.x?.[i] ?? 0));
    if (limit) {
      const limited = limit(next, x);
      if (limited.some((v, i) => v !== next[i])) limitedSteps++;
      next = limited;
    }
    if (damping < 1) next = x.map((v, i) => v + damping * ((next[i] ?? v) - v));
    const smallUpdate = next.every((v, i) => {
      const tol = (i < 1 ? vntol : abstol) + reltol * Math.max(Math.abs(v), Math.abs(x[i] ?? 0));
      return Math.abs(v - (x[i] ?? v)) <= tol;
    });
    x = next;
    if (smallUpdate) {
      const check = evaluate(x);
      const res2 = maxAbs(check.f);
      history.push(res2);
      if (res2 <= abstol + reltol * Math.max(1, maxAbs(x))) {
        return { x, diagnostics: { iterations: iter, converged: true, reason: 'converged', residual: res2, residualHistory: history, limitedSteps, dampingApplied: damping } };
      }
    }
  }
  const last = history.length ? (history[history.length - 1] ?? Infinity) : Infinity;
  return { x, diagnostics: { iterations: maxIterations, converged: false, reason: 'max-iterations', residual: last, residualHistory: history, limitedSteps, dampingApplied: damping } };
}

/* -------------------------------------------------------------- homotopy */

export interface HomotopyStep {
  parameter: number;
  converged: boolean;
  iterations: number;
}

export interface HomotopyResult {
  method: 'direct' | 'gmin' | 'source';
  converged: boolean;
  x: number[] | null;
  steps: HomotopyStep[];
}

export interface SolveAttempt {
  converged: boolean;
  x: number[];
  iterations: number;
}

/**
 * gmin ladder: solve with a large conductance to ground, then shrink it by decades.
 * Each solution seeds the next one, which rescues stiff nonlinear operating points.
 */
export function gminStepping(
  solveAt: (gmin: number) => SolveAttempt,
  opts: { gminStart?: number | undefined; gminFinal?: number | undefined; steps?: number | undefined } = {}
): HomotopyResult {
  const start = Math.max(1e-15, opts.gminStart ?? 1e-2);
  const final = Math.max(1e-15, Math.min(start, opts.gminFinal ?? 1e-12));
  const steps = Math.max(1, Math.floor(opts.steps ?? 10));
  const factor = Math.pow(final / start, 1 / steps);
  const log: HomotopyStep[] = [];
  let g = start;
  let last: number[] | null = null;
  for (let k = 0; k <= steps; k++) {
    const attempt = solveAt(g);
    log.push({ parameter: g, converged: attempt.converged, iterations: attempt.iterations });
    if (!attempt.converged) return { method: 'gmin', converged: false, x: null, steps: log };
    last = attempt.x;
    g = g * factor;
    if (g < final) g = final;
  }
  return { method: 'gmin', converged: true, x: last, steps: log };
}

/** Source ladder: scale independent sources 0 → 1, using each solution as the next guess. */
export function sourceStepping(
  solveAt: (scale: number) => SolveAttempt,
  opts: { steps?: number | undefined } = {}
): HomotopyResult {
  const steps = Math.max(1, Math.floor(opts.steps ?? 10));
  const log: HomotopyStep[] = [];
  let last: number[] | null = null;
  for (let k = 0; k <= steps; k++) {
    const scale = k / steps;
    const attempt = solveAt(scale);
    log.push({ parameter: scale, converged: attempt.converged, iterations: attempt.iterations });
    if (!attempt.converged) return { method: 'source', converged: false, x: null, steps: log };
    last = attempt.x;
  }
  return { method: 'source', converged: true, x: last, steps: log };
}

/** Try direct Newton first, then gmin stepping, then source stepping. */
export function solveWithFallbacks(opts: {
  direct: () => SolveAttempt;
  gmin: (gmin: number) => SolveAttempt;
  source: (scale: number) => SolveAttempt;
  gminStart?: number;
  gminFinal?: number;
  gminSteps?: number;
  sourceSteps?: number;
}): HomotopyResult {
  const d = opts.direct();
  if (d.converged) return { method: 'direct', converged: true, x: d.x, steps: [{ parameter: 1, converged: true, iterations: d.iterations }] };
  const g = gminStepping(opts.gmin, { gminStart: opts.gminStart, gminFinal: opts.gminFinal, steps: opts.gminSteps });
  if (g.converged) return g;
  const s = sourceStepping(opts.source, { steps: opts.sourceSteps });
  if (s.converged) return s;
  return { method: 'source', converged: false, x: null, steps: [...g.steps, ...s.steps] };
}

/* ------------------------------------------------------- LTE / adaptivity */

export interface LteEstimate {
  error: number;
  tolerance: number;
  ratio: number;
  acceptable: boolean;
  suggestedStep: number;
}

/**
 * Richardson LTE estimate from one full step and two half steps.
 * error ≈ |x_full − x_half| / (2^order − 1); the step is accepted when the
 * normalised error ratio is ≤ 1 and the next step is scaled accordingly.
 */
export function estimateLte(opts: {
  h: number;
  order?: number | undefined;
  full: number[];
  half: number[];
  abstol?: number | undefined;
  reltol?: number | undefined;
  vntol?: number | undefined;
  minStep?: number | undefined;
  maxStep?: number | undefined;
}): LteEstimate {
  const order = Math.max(1, Math.floor(opts.order ?? 2));
  const abstol = opts.abstol ?? 1e-9;
  const reltol = opts.reltol ?? 1e-3;
  const vntol = opts.vntol ?? 1e-6;
  const denom = Math.pow(2, order) - 1;
  let error = 0;
  let tolerance = 0;
  let ratio = 0;
  const n = Math.min(opts.full.length, opts.half.length);
  for (let i = 0; i < n; i++) {
    const e = Math.abs((opts.full[i] ?? 0) - (opts.half[i] ?? 0)) / denom;
    const tol = (i === 0 ? vntol : abstol) + reltol * Math.max(Math.abs(opts.full[i] ?? 0), Math.abs(opts.half[i] ?? 0));
    error = Math.max(error, e);
    tolerance = Math.max(tolerance, tol);
    ratio = Math.max(ratio, e / tol);
  }
  const h = Math.max(1e-18, opts.h);
  const minStep = opts.minStep ?? 1e-15;
  const maxStep = opts.maxStep ?? 1;
  const factor = ratio > 0 ? Math.pow(1 / ratio, 1 / (order + 1)) : 5;
  const suggestedStep = Math.min(maxStep, Math.max(minStep, h * Math.min(5, Math.max(0.2, factor))));
  return { error, tolerance, ratio, acceptable: ratio <= 1, suggestedStep };
}

export interface AdaptiveStepResult {
  accepted: boolean;
  h: number;
  nextH: number;
  lte: number;
  x: number[];
}

/** One adaptive timestep: step-doubling, LTE acceptance and next-step sizing. */
export function adaptiveStep(
  x: number[],
  h: number,
  stepFn: (state: number[], step: number) => number[],
  opts: { order?: number; abstol?: number; reltol?: number; vntol?: number; minStep?: number; maxStep?: number } = {}
): AdaptiveStepResult {
  const full = stepFn(x, h);
  const half1 = stepFn(x, h / 2);
  const half = stepFn(half1, h / 2);
  const est = estimateLte({ h, order: opts.order ?? 1, full, half, abstol: opts.abstol, reltol: opts.reltol, vntol: opts.vntol, minStep: opts.minStep, maxStep: opts.maxStep });
  if (est.acceptable) return { accepted: true, h, nextH: est.suggestedStep, lte: est.error, x: half };
  return { accepted: false, h, nextH: est.suggestedStep, lte: est.error, x };
}

/* ------------------------------------------------------- residuals/energy */

export interface KclResidual {
  maxAbs: number;
  normalized: number;
  perRow: number[];
  ok: boolean;
}

/** Residual ‖A·x − b‖∞ with per-row values; a converged solve should be far below tolerances. */
export function kclResidual(A: number[][], x: number[], b: number[], tolerance = 1e-9): KclResidual {
  const n = A.length;
  const perRow: number[] = [];
  let maxAbsRes = 0;
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < (A[i]?.length ?? 0); j++) s += cell(A, i, j) * (x[j] ?? 0);
    const r = Math.abs(s - (b[i] ?? 0));
    perRow.push(r);
    maxAbsRes = Math.max(maxAbsRes, r);
  }
  let scale = 1;
  for (const v of b) scale = Math.max(scale, Math.abs(v));
  return { maxAbs: maxAbsRes, normalized: maxAbsRes / scale, perRow, ok: maxAbsRes <= tolerance };
}

export interface EnergyBalance {
  storedJ: number;
  dissipatedJ: number;
  deliveredJ: number;
  errorJ: number;
  relativeError: number;
  ok: boolean;
}

/**
 * Energy audit: delivered energy must equal the change in stored energy plus dissipation.
 * A large relative error means the integrator is not conserving energy.
 */
export function checkEnergyBalance(opts: {
  storedInitialJ: number;
  storedFinalJ: number;
  dissipatedJ: number;
  deliveredJ: number;
  tolerance?: number;
}): EnergyBalance {
  const storedJ = opts.storedFinalJ;
  const deltaStored = opts.storedFinalJ - opts.storedInitialJ;
  const errorJ = opts.deliveredJ - (deltaStored + opts.dissipatedJ);
  const scale = Math.max(Math.abs(opts.deliveredJ), Math.abs(deltaStored) + Math.abs(opts.dissipatedJ), 1e-18);
  const relativeError = Math.abs(errorJ) / scale;
  return {
    storedJ,
    dissipatedJ: opts.dissipatedJ,
    deliveredJ: opts.deliveredJ,
    errorJ,
    relativeError,
    ok: relativeError <= (opts.tolerance ?? 1e-6)
  };
}

/* --------------------------------------------------------- IC / UIC rules */

export interface InitialConditionSpec {
  /** Use Initial Conditions directly and skip the DC operating point. */
  uic?: boolean;
  nodeVoltages?: Record<number, number>;
  capacitorVoltages?: Record<string, number>;
}

export interface ResolvedInitialConditions {
  skipOperatingPoint: boolean;
  nodeVoltages: Map<number, number>;
  capacitorVoltages: Map<string, number>;
  notes: string[];
}

/**
 * SPICE semantics:
 *  - `IC=v` without UIC seeds the operating-point iteration; the DC solution still wins.
 *  - `UIC` skips the operating point entirely and starts from the IC values (0 for unspecified).
 */
export function resolveInitialConditions(spec: InitialConditionSpec): ResolvedInitialConditions {
  const nodeVoltages = new Map<number, number>();
  const capacitorVoltages = new Map<string, number>();
  Object.entries(spec.nodeVoltages ?? {}).forEach(([k, v]) => { if (Number.isFinite(v)) nodeVoltages.set(Number(k), v); });
  Object.entries(spec.capacitorVoltages ?? {}).forEach(([k, v]) => { if (Number.isFinite(v)) capacitorVoltages.set(k, v); });
  const skipOperatingPoint = Boolean(spec.uic);
  const notes: string[] = [];
  if (skipOperatingPoint) notes.push('UIC: operating point skipped; unspecified nodes and capacitors start at 0');
  else notes.push('IC values seed the operating-point iteration; without UIC the DC solution determines t=0');
  if (capacitorVoltages.size) notes.push('capacitor IC= values override stored charge at t=0');
  return { skipOperatingPoint, nodeVoltages, capacitorVoltages, notes };
}

/* ------------------------------------------------------ event breakpoints */

/**
 * Build a timestep grid that never steps over an event (switch edge, PWM transition,
 * bounce) and never exceeds maxStep. Event times appear exactly on the grid.
 */
export function alignBreakpoints(tStart: number, tEnd: number, maxStep: number, breakpoints: number[]): number[] {
  if (!(tEnd > tStart) || !(maxStep > 0)) return [tStart];
  const events = [...new Set(breakpoints.filter((t) => Number.isFinite(t) && t > tStart && t < tEnd))].sort((a, b) => a - b);
  const targets = [...events, tEnd];
  const out = [tStart];
  let t = tStart;
  for (const target of targets) {
    while (target - t > maxStep * (1 + 1e-12)) {
      t += maxStep;
      out.push(t);
    }
    if (target - t > 1e-15) out.push(target);
    t = target;
  }
  return out;
}
