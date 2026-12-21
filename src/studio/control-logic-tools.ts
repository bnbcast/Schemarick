/* Circuit diff/changelog, control filters, logic truth tables & engineering tools (strict TS, zero deps). */

interface CircuitSnapshot {
  version?: string;
  parts: Array<{ id: string; slug: string; k?: string; x: number; y: number }>;
  wires?: Array<{ id?: string; from: string; to: string }>;
}

interface CircuitDiff {
  addedParts: string[];
  removedParts: string[];
  movedParts: string[];
  addedWires: number;
  removedWires: number;
}

/** Compute a structural diff between two saved circuit snapshots. */
export function diffCircuits(before: CircuitSnapshot, after: CircuitSnapshot): CircuitDiff {
  const bMap = new Map(before.parts.map((p) => [p.id, p]));
  const aMap = new Map(after.parts.map((p) => [p.id, p]));
  const addedParts: string[] = [];
  const removedParts: string[] = [];
  const movedParts: string[] = [];

  for (const [id, p] of aMap) {
    const prev = bMap.get(id);
    if (!prev) addedParts.push(p.k || id);
    else if (prev.x !== p.x || prev.y !== p.y) movedParts.push(p.k || id);
  }
  for (const [id, p] of bMap) {
    if (!aMap.has(id)) removedParts.push(p.k || id);
  }
  const bKeys = new Set((before.wires ?? []).map((w) => `${w.from}->${w.to}`));
  const aKeys = new Set((after.wires ?? []).map((w) => `${w.from}->${w.to}`));
  let addedWires = 0;
  let removedWires = 0;
  for (const k of aKeys) if (!bKeys.has(k)) addedWires++;
  for (const k of bKeys) if (!aKeys.has(k)) removedWires++;
  return { addedParts, removedParts, movedParts, addedWires, removedWires };
}

/** Format a human-readable Markdown changelog summarizing a `CircuitDiff`. */
export function formatRevisionChangelog(before: CircuitSnapshot, after: CircuitSnapshot): string {
  const d = diffCircuits(before, after);
  const lines = [`### Revision ${before.version ?? 'prev'} → ${after.version ?? 'next'}`];
  if (d.addedParts.length) lines.push(`- Added parts: ${d.addedParts.join(', ')}`);
  if (d.removedParts.length) lines.push(`- Removed parts: ${d.removedParts.join(', ')}`);
  if (d.movedParts.length) lines.push(`- Moved parts: ${d.movedParts.join(', ')}`);
  if (d.addedWires || d.removedWires) lines.push(`- Wires: +${d.addedWires} / -${d.removedWires}`);
  if (lines.length === 1) lines.push('- No structural changes.');
  return lines.join('\n');
}

/** Solve Wheatstone bridge differential output voltage (V) and balance state. */
export function solveWheatstoneBridge(
  vinV: number,
  r1Ohm: number,
  r2Ohm: number,
  r3Ohm: number,
  rxOhm: number
): { vBridge: number; balanced: boolean; rxForBalanceOhm: number } {
  const v = Number.isFinite(vinV) ? vinV : 0;
  const r1 = Number.isFinite(r1Ohm) ? Math.max(1e-9, r1Ohm) : 1;
  const r2 = Number.isFinite(r2Ohm) ? Math.max(0, r2Ohm) : 0;
  const r3 = Number.isFinite(r3Ohm) ? Math.max(0, r3Ohm) : 0;
  const rx = Number.isFinite(rxOhm) ? Math.max(0, rxOhm) : 0;
  const va = v * (r2 / Math.max(1e-9, r1 + r2));
  const vb = v * (rx / Math.max(1e-9, r3 + rx));
  const vBridge = va - vb;
  const rxForBalanceOhm = (r2 * r3) / r1;
  return {
    vBridge: Math.round(vBridge * 10000) / 10000,
    balanced: Math.abs(vBridge) < 1e-3,
    rxForBalanceOhm: Math.round(rxForBalanceOhm * 100) / 100
  };
}

/** Single-layer air-core solenoid inductance (µH) via Wheeler's formula (dimensions in mm). */
export function solenoidInductanceUh(turns: number, coilRadiusMm: number, coilLengthMm: number): number {
  const n = Number.isFinite(turns) ? Math.max(0, turns) : 0;
  const rIn = Number.isFinite(coilRadiusMm) ? Math.max(0, coilRadiusMm / 25.4) : 0;
  const lIn = Number.isFinite(coilLengthMm) ? Math.max(0.01, coilLengthMm / 25.4) : 0.01;
  const denom = Math.max(1e-6, 9 * rIn + 10 * lIn);
  const uH = (rIn * rIn * n * n) / denom;
  return Math.round(uH * 1000) / 1000;
}

interface FlashcardItem {
  id: string;
  intervalDays: number;
  ease: number;
  reps: number;
}

/** Lightweight SM-2 spaced-repetition scheduler for electronics symbol flashcards. */
export class SpacedRepetitionDeck {
  private cards = new Map<string, FlashcardItem>();

  register(id: string): void {
    if (!this.cards.has(id)) this.cards.set(id, { id, intervalDays: 1, ease: 2.5, reps: 0 });
  }

  review(id: string, quality: 0 | 1 | 2 | 3 | 4 | 5): FlashcardItem {
    this.register(id);
    const c = this.cards.get(id) as FlashcardItem;
    if (quality < 3) {
      c.reps = 0;
      c.intervalDays = 1;
    } else {
      c.intervalDays = c.reps === 0 ? 1 : c.reps === 1 ? 6 : Math.round(c.intervalDays * c.ease);
      c.reps += 1;
    }
    c.ease = Math.max(1.3, Math.round((c.ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))) * 100) / 100);
    return { ...c };
  }
}

/** Detect Nyquist aliasing and compute the folded alias frequency (Hz). */
export function checkNyquistAliasing(signalHz: number, sampleRateHz: number): {
  nyquistHz: number;
  aliased: boolean;
  aliasHz: number;
} {
  const fs = Math.max(1e-6, sampleRateHz);
  const nyquistHz = fs / 2;
  const aliased = signalHz > nyquistHz;
  const mod = signalHz % fs;
  const aliasHz = mod > nyquistHz ? fs - mod : mod;
  return {
    nyquistHz: Math.round(nyquistHz * 100) / 100,
    aliased,
    aliasHz: Math.round(aliasHz * 100) / 100
  };
}

/** Build a complete Boolean truth table for a 1–4 input combinational logic function. */
export function buildTruthTable(inputCount: number, fn: (bits: number[]) => 0 | 1): Array<{ inputs: number[]; output: 0 | 1 }> {
  const n = Math.max(1, Math.min(4, Math.floor(inputCount)));
  const rows: Array<{ inputs: number[]; output: 0 | 1 }> = [];
  for (let mask = 0; mask < 1 << n; mask++) {
    const inputs: number[] = [];
    for (let i = n - 1; i >= 0; i--) inputs.push((mask >> i) & 1);
    rows.push({ inputs, output: fn(inputs) });
  }
  return rows;
}

/** Complementary filter fusing accelerometer tilt angle (deg) and gyro rate (deg/s). */
export class ComplementaryImuFilter {
  public angleDeg = 0;
  private readonly alpha: number;

  constructor(alpha = 0.96) {
    this.alpha = Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 0.96;
  }

  update(accelAngleDeg: number, gyroRateDegPerSec: number, dtSec: number): number {
    if (!Number.isFinite(accelAngleDeg) || !Number.isFinite(gyroRateDegPerSec) || !Number.isFinite(dtSec)) {
      return this.angleDeg;
    }
    this.angleDeg = this.alpha * (this.angleDeg + gyroRateDegPerSec * dtSec) + (1 - this.alpha) * accelAngleDeg;
    return this.angleDeg;
  }
}

/** Compute normalized bipolar stepper coil A/B currents for a given microstep index. */
export function stepperMicrostepCurrents(stepIndex: number, microstepsPerFull = 16): { coilA: number; coilB: number } {
  const theta = (stepIndex / Math.max(1, microstepsPerFull)) * (Math.PI / 2);
  return {
    coilA: Math.round(Math.cos(theta) * 1000) / 1000,
    coilB: Math.round(Math.sin(theta) * 1000) / 1000
  };
}

/** Solve a Zener shunt voltage regulator under a given load resistance (Ohm). */
export function solveZenerRegulator(
  vinV: number,
  rSeriesOhm: number,
  vzV: number,
  rLoadOhm: number
): { vOutV: number; iSourceMa: number; iZenerMa: number; iLoadMa: number; regulating: boolean } {
  const rs = Math.max(1e-6, rSeriesOhm);
  const rl = Math.max(1e-6, rLoadOhm);
  const vUnclamped = vinV * (rl / (rs + rl));
  if (vUnclamped <= vzV) {
    const i = vinV / (rs + rl);
    return {
      vOutV: Math.round(vUnclamped * 1000) / 1000,
      iSourceMa: Math.round(i * 100000) / 100,
      iZenerMa: 0,
      iLoadMa: Math.round(i * 100000) / 100,
      regulating: false
    };
  }
  const iSrc = (vinV - vzV) / rs;
  const iLoad = vzV / rl;
  const iZ = iSrc - iLoad;
  return {
    vOutV: vzV,
    iSourceMa: Math.round(iSrc * 100000) / 100,
    iZenerMa: Math.round(iZ * 100000) / 100,
    iLoadMa: Math.round(iLoad * 100000) / 100,
    regulating: true
  };
}

/* --------------------------------------------- digital delta-cycle settling */

export interface DeltaCycleResult {
  /** Values settled within tolerance. */
  stable: boolean;
  /** A repeated state was detected (combinational oscillation). */
  oscillating: boolean;
  /** The delta-cycle cap was reached before settling. */
  capHit: boolean;
  iterations: number;
  values: number[];
  cap: number;
}

/**
 * Evaluate a combinational network delta-cycle by delta-cycle until it settles or
 * hits the cap. A repeated state proves oscillation (e.g. an inverter feeding itself),
 * so mixed-mode/digital simulation can never hang on a combinational loop.
 */
export function settleCombinational(
  initial: number[],
  evaluate: (values: number[]) => number[],
  opts: { maxDeltaCycles?: number; tolerance?: number } = {}
): DeltaCycleResult {
  const cap = Math.max(1, Math.floor(opts.maxDeltaCycles ?? 100));
  const tol = opts.tolerance ?? 1e-9;
  let values = initial.slice();
  const seen = new Set<string>([values.join(',')]);
  for (let iter = 1; iter <= cap; iter++) {
    const next = evaluate(values.slice());
    if (next.length !== values.length) throw new Error('settleCombinational: evaluate() changed the node count');
    const settled = next.every((v, i) => Math.abs(v - (values[i] ?? 0)) <= tol);
    values = next;
    if (settled) return { stable: true, oscillating: false, capHit: false, iterations: iter, values, cap };
    const key = values.join(',');
    if (seen.has(key)) return { stable: false, oscillating: true, capHit: false, iterations: iter, values, cap };
    seen.add(key);
  }
  return { stable: false, oscillating: false, capHit: true, iterations: cap, values, cap };
}

/* ------------------------------------------- algebraic loop detection */

export interface ControlBlock {
  id: string;
  /** Input signal names. */
  inputs: string[];
  /** Output signal names. */
  outputs: string[];
  /** A unit delay/register breaks algebraic loops. */
  hasDelay?: boolean;
}

/**
 * Find algebraic loops among behavioural/control blocks: a cycle of direct
 * feed-through dependencies (no delay) has no evaluation order and must be
 * broken with a delay or rejected before running.
 */
export function detectAlgebraicLoops(blocks: ControlBlock[]): { loops: string[][]; hasLoop: boolean } {
  const adj = new Map<string, string[]>();
  const addEdge = (from: string, to: string) => {
    if (!adj.has(from)) adj.set(from, []);
    (adj.get(from) as string[]).push(to);
  };
  for (const b of blocks) {
    if (b.hasDelay) continue; // delayed outputs are state, not algebraic
    for (const input of b.inputs) for (const output of b.outputs) addEdge(input, output);
  }
  const cycles: string[][] = [];
  const color = new Map<string, 1 | 2>(); // 1 = visiting, 2 = done
  const stack: string[] = [];
  const seenCycles = new Set<string>();
  const visit = (node: string) => {
    const state = color.get(node);
    if (state === 1) {
      const start = stack.indexOf(node);
      const cycle = [...stack.slice(start), node];
      const key = [...new Set(cycle)].sort().join('|');
      if (!seenCycles.has(key)) {
        seenCycles.add(key);
        cycles.push(cycle);
      }
      return;
    }
    if (state === 2) return;
    color.set(node, 1);
    stack.push(node);
    for (const next of adj.get(node) ?? []) visit(next);
    stack.pop();
    color.set(node, 2);
  };
  for (const node of adj.keys()) visit(node);
  return { loops: cycles, hasLoop: cycles.length > 0 };
}
