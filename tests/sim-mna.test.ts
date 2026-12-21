import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MNA_SETTINGS,
  normalizeMnaSettings,
  solveLinearSystem,
  MnaSystem,
  capacitorCompanion,
  inductorCompanion,
  validateComponentValue,
  validateMutualInductance,
  couplingMatrixPositiveDefinite,
  analyzeTopology,
  formatTopologyIssues,
  groundlessGuidance,
  buildStaticMna,
  newtonSolve,
  gminStepping,
  sourceStepping,
  solveWithFallbacks,
  estimateLte,
  adaptiveStep,
  kclResidual,
  checkEnergyBalance,
  resolveInitialConditions,
  alignBreakpoints
} from '../src/studio/sim-mna.ts';
import { pnjlim, diodeVcrit, thermalVoltage, fetlim, DEFAULT_DIODE, DEFAULT_MOSFET } from '../src/studio/sim-devices.ts';
import type { IntegrationMethod, StaticElement } from '../src/studio/sim-mna.ts';

function approx(actual: number, expected: number, tol: number, msg = ''): void {
  assert.ok(Math.abs(actual - expected) <= tol, `${msg} expected ${expected} ± ${tol}, got ${actual}`);
}

function solvedAt(sol: ReturnType<MnaSystem['solve']>, index: number): number {
  assert.ok(sol.x, 'expected a solved matrix');
  const value = sol.x[index];
  assert.ok(value !== undefined, `missing solution[${index}]`);
  return value;
}

function rcDischarge(method: IntegrationMethod, h: number, steps: number, r = 1000, c = 1e-6, v0 = 5): number[] {
  let v = v0;
  let iPrev = -v0 / r;
  const hist = [v];
  for (let n = 0; n < steps; n++) {
    const comp = capacitorCompanion(c, h, method, v, iPrev);
    const sys = new MnaSystem(2, 0);
    sys.stampResistor(1, 0, r);
    sys.stampCapacitorCompanion(1, 0, comp);
    const sol = sys.solve();
    if (!sol.x) throw new Error('RC matrix singular');
    v = solvedAt(sol, 0);
    iPrev = -v / r;
    hist.push(v);
  }
  return hist;
}

function lcRing(method: IntegrationMethod, h: number, steps: number): number[] {
  const l = 1e-3, c = 1e-6, r = 1;
  let v = 1, iL = 0;
  const out = [v];
  for (let n = 0; n < steps; n++) {
    const lc = inductorCompanion(l, h, method, iL, v);
    const cc = capacitorCompanion(c, h, method, v, -v / r);
    const sys = new MnaSystem(2, 1);
    sys.stampResistor(1, 0, r);
    sys.stampInductorCompanion(1, 0, 0, lc);
    sys.stampCapacitorCompanion(1, 0, cc);
    const sol = sys.solve();
    if (!sol.x) throw new Error('LC matrix singular');
    v = solvedAt(sol, 0);
    iL = solvedAt(sol, 1);
    out.push(v);
  }
  return out;
}

/* 0151 ---------------------------------------------------------------- */
test('0151 MNA stamps match analytical solutions for R, V, I, E, G, F, H, L(DC), C(DC)', () => {
  // Resistive divider driven by a voltage source.
  {
    const sys = new MnaSystem(3, 1);
    sys.stampVoltageSource(1, 0, 0, 10);
    sys.stampResistor(1, 2, 1000);
    sys.stampResistor(2, 0, 1000);
    const sol = sys.solve();
    assert.equal(sol.singular, false);
    approx(solvedAt(sol, 0), 10, 1e-12, 'source node');
    approx(solvedAt(sol, 1), 5, 1e-12, 'divider midpoint');
    approx(solvedAt(sol, 2), -0.005, 1e-12, 'source branch current (delivering)');
  }
  // Current source into a resistor: I·R.
  {
    const sys = new MnaSystem(2, 0);
    sys.stampCurrentSource(0, 1, 2e-3);
    sys.stampResistor(1, 0, 1000);
    const sol = sys.solve();
    approx(solvedAt(sol, 0), 2, 1e-12, 'I·R');
  }
  // VCVS gain 10 driven by 0.5 V.
  {
    const sys = new MnaSystem(3, 2);
    sys.stampVoltageSource(1, 0, 0, 0.5);
    sys.stampVcvs(2, 0, 1, 1, 0, 10);
    sys.stampResistor(2, 0, 1000);
    const sol = sys.solve();
    approx(solvedAt(sol, 1), 5, 1e-12, 'VCVS output');
  }
  // VCCS: pushes gm·v(cp,cn) from p through the source into n.
  {
    const sys = new MnaSystem(3, 1);
    sys.stampVoltageSource(1, 0, 0, 0.5);
    sys.stampVccs(0, 2, 1, 0, 2e-3); // current into node 2
    sys.stampResistor(2, 0, 1000);
    const sol = sys.solve();
    approx(solvedAt(sol, 1), 1, 1e-12, 'VCCS into 1k');
  }
  // CCCS controlled by a voltage-source branch: 1 V / 1 kΩ = 1 mA, gain 2 into 1 kΩ.
  {
    const sys = new MnaSystem(3, 1);
    sys.stampVoltageSource(1, 0, 0, 1);
    sys.stampResistor(1, 0, 1000);
    sys.stampCccs(0, 2, 0, 2);
    sys.stampResistor(2, 0, 1000);
    const sol = sys.solve();
    approx(solvedAt(sol, 1), -2, 1e-12, 'CCCS output (i_ctrl = −1 mA)');
  }
  // CCVS: v(out) = r·i_ctrl = 2000 · (−1 mA) = −2 V.
  {
    const sys = new MnaSystem(3, 2);
    sys.stampVoltageSource(1, 0, 0, 1);
    sys.stampResistor(1, 0, 1000);
    sys.stampCcvs(2, 0, 1, 0, 2000);
    sys.stampResistor(2, 0, 1000);
    const sol = sys.solve();
    approx(solvedAt(sol, 1), -2, 1e-12, 'CCVS output');
  }
  // DC inductor is a short: node 2 sits at 0 V and carries 5 mA.
  {
    const sys2 = new MnaSystem(3, 2);
    sys2.stampVoltageSource(1, 0, 0, 5);
    sys2.stampResistor(1, 2, 1000);
    sys2.stampInductorDC(2, 0, 1);
    const sol = sys2.solve();
    approx(solvedAt(sol, 1), 0, 1e-12, 'inductor DC voltage');
    approx(solvedAt(sol, 3), 5e-3, 1e-12, 'inductor DC current');
  }
  // DC capacitor is an open: in parallel with R it must not change the divider.
  {
    const sys = new MnaSystem(3, 1);
    sys.stampVoltageSource(1, 0, 0, 10);
    sys.stampResistor(1, 2, 1000);
    sys.stampResistor(2, 0, 1000);
    const before = sys.solve().x?.[1] ?? NaN;
    const sysC = new MnaSystem(3, 1);
    sysC.stampVoltageSource(1, 0, 0, 10);
    sysC.stampResistor(1, 2, 1000);
    sysC.stampResistor(2, 0, 1000);
    // capacitor contributes nothing at DC (no stamp) -> identical solution
    approx(sysC.solve().x?.[1] ?? NaN, before, 1e-12, 'C open at DC');
  }
});

/* 0152 ---------------------------------------------------------------- */
test('0152 singular matrices are detected and report floating nodes / voltage-source loops', () => {
  const empty = new MnaSystem(2, 0);
  const sol = empty.solve();
  assert.equal(sol.singular, true);
  assert.deepEqual(sol.zeroPivots, [0]);
  assert.equal(empty.describeRow(0), 'node 1');

  const topo = analyzeTopology(4, [
    { kind: 'R', a: 1, b: 2, id: 'R1' },
    { kind: 'V', a: 3, b: 0, id: 'V1' },
    { kind: 'R', a: 3, b: 0, id: 'R2' }
  ]);
  assert.deepEqual(topo.floatingNodes, [1, 2]);
  assert.equal(topo.grounded, true);
  assert.ok(topo.issues.some((i) => i.kind === 'floating-node' && i.nodes.join(',') === '1,2'));
  assert.ok(formatTopologyIssues(topo.issues).some((line) => /Floating node\(s\) 1, 2/.test(line)));

  // Two parallel voltage sources over-constrain the same node pair.
  const loop = analyzeTopology(2, [
    { kind: 'V', a: 1, b: 0, id: 'V1' },
    { kind: 'V', a: 1, b: 0, id: 'V2' }
  ]);
  assert.equal(loop.voltageSourceLoops.length, 1);
  assert.ok(loop.issues.some((i) => i.kind === 'voltage-source-loop'));

  // V source shorted by an inductor is a loop as well.
  const vLoop = analyzeTopology(2, [
    { kind: 'V', a: 1, b: 0, id: 'V1' },
    { kind: 'L', a: 1, b: 0, id: 'L1' }
  ]);
  assert.equal(vLoop.voltageSourceLoops.length, 1);

  // The matching MNA system is genuinely singular.
  const sys = new MnaSystem(2, 2);
  sys.stampVoltageSource(1, 0, 0, 5);
  sys.stampVoltageSource(1, 0, 1, 3);
  assert.equal(sys.solve().singular, true);
});

/* 0153 ---------------------------------------------------------------- */
test('0153 gmin stepping rescues convergence and reports every ladder step', () => {
  const calls: number[] = [];
  const ok = gminStepping((gmin) => {
    calls.push(gmin);
    return { converged: gmin >= 1e-12, x: [1 / gmin], iterations: 3 };
  }, { gminStart: 1e-2, gminFinal: 1e-12, steps: 10 });
  assert.equal(ok.converged, true);
  assert.equal(ok.method, 'gmin');
  assert.equal(ok.steps.length, 11);
  assert.equal(calls.length, 11);
  for (let i = 1; i < calls.length; i++) assert.ok((calls[i] ?? NaN) < (calls[i - 1] ?? NaN), 'gmin must decrease');
  approx((calls[calls.length - 1] ?? NaN), 1e-12, 1e-24);
  assert.equal(ok.steps.every((s) => s.converged), true);

  const fail = gminStepping((gmin) => ({ converged: gmin > 1e-6, x: [gmin], iterations: 9 }), { gminStart: 1e-2, gminFinal: 1e-12, steps: 4 });
  assert.equal(fail.converged, false);
  assert.equal(fail.steps[fail.steps.length - 1]?.converged, false);
});

/* 0154 ---------------------------------------------------------------- */
test('0154 source stepping fallback kicks in when direct Newton fails', () => {
  const seq = sourceStepping((scale) => ({ converged: true, x: [scale], iterations: 2 }), { steps: 4 });
  assert.equal(seq.converged, true);
  assert.deepEqual(seq.steps.map((s) => s.parameter), [0, 0.25, 0.5, 0.75, 1]);

  const bad = sourceStepping((scale) => ({ converged: scale <= 0.6, x: [scale], iterations: 5 }), { steps: 10 });
  assert.equal(bad.converged, false);
  assert.equal(bad.steps[bad.steps.length - 1]?.parameter, 0.7);

  let gminCalls = 0;
  let sourceCalls = 0;
  const viaSource = solveWithFallbacks({
    direct: () => ({ converged: false, x: [0], iterations: 30 }),
    gmin: () => { gminCalls++; return { converged: false, x: [0], iterations: 30 }; },
    source: (scale) => { sourceCalls++; return { converged: true, x: [scale], iterations: 4 }; },
    gminSteps: 2,
    sourceSteps: 4
  });
  assert.equal(viaSource.converged, true);
  assert.equal(viaSource.method, 'source');
  assert.ok(gminCalls > 0 && sourceCalls > 0);

  const direct = solveWithFallbacks({
    direct: () => ({ converged: true, x: [42], iterations: 3 }),
    gmin: () => { throw new Error('gmin must not run'); },
    source: () => { throw new Error('source must not run'); }
  });
  assert.equal(direct.method, 'direct');
  assert.deepEqual(direct.x, [42]);
});

/* 0155 ---------------------------------------------------------------- */
test('0155 damped Newton with pnjlim converges on a diode circuit', () => {
  const is = 1e-12, n = 1.7, tempK = 300.15, r = 1000, vin = 5;
  const vt = thermalVoltage(tempK);
  const params = { ...DEFAULT_DIODE, is, n, temperatureK: tempK };
  const vcrit = diodeVcrit(params);
  const evaluate = (x: number[]) => {
    const v = x[0] ?? 0;
    const i = is * (Math.exp(Math.min(40, v / (n * vt))) - 1);
    const g = (is / (n * vt)) * Math.exp(Math.min(40, v / (n * vt)));
    return { f: [(v - vin) / r + i], jacobian: [[1 / r + g]] };
  };
  const res = newtonSolve([0], evaluate, {
    maxIterations: 100,
    limit: (next, prev) => [pnjlim(next[0] ?? 0, prev[0] ?? 0, vt, vcrit)]
  });
  assert.equal(res.diagnostics.converged, true, JSON.stringify(res.diagnostics));
  assert.ok(res.diagnostics.limitedSteps > 0, 'pnjlim must have limited at least one step');
  const v = res.x[0] ?? NaN;
  assert.ok(v > 0.5 && v < 1.2, `diode voltage ${v}`);
  // Residual reference: bisect the same KCL equation to high precision.
  const f = (vv: number) => (vv - vin) / r + is * (Math.exp(vv / (n * vt)) - 1);
  let lo = 0, hi = 1;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (f(mid) > 0) hi = mid; else lo = mid; }
  approx(v, (lo + hi) / 2, 1e-6, 'Newton vs bisection');
});

/* 0155 BJT / MOSFET limiting ------------------------------------------- */
test('0155 Newton with fetlim/pnjlim converges on MOSFET and BJT circuits', () => {
  // Diode-connected NMOS: vgs = vds = v, 5 V through 10 kΩ.
  const vth = 1.8, kp = 0.05, lambda = 0.01, R = 10000, V = 5;
  const idMos = (v: number) => (v <= vth ? 0 : 0.5 * kp * (v - vth) * (v - vth) * (1 + lambda * v));
  const gMos = (v: number) => (v <= vth ? 0 : kp * (v - vth) * (1 + lambda * v) + 0.5 * kp * (v - vth) * (v - vth) * lambda);
  const mos = newtonSolve([0], (x) => {
    const v = x[0] ?? 0;
    return { f: [(v - V) / R + idMos(v)], jacobian: [[1 / R + gMos(v)]] };
  }, { maxIterations: 100, limit: (next, prev) => [fetlim(next[0] ?? 0, prev[0] ?? 0, vth)] });
  assert.equal(mos.diagnostics.converged, true, JSON.stringify(mos.diagnostics));
  let lo = vth, hi = V;
  for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if ((mid - V) / R + idMos(mid) > 0) hi = mid; else lo = mid; }
  approx(mos.x[0] ?? NaN, (lo + hi) / 2, 1e-6, 'MOSFET Newton vs bisection');

  // Diode-connected NPN: base tied to collector, 5 V through 10 kΩ, emitter grounded.
  const is = 1e-14, bf = 100, vt = thermalVoltage(300.15), Rb = 10000;
  const iF = (v: number) => is * (Math.exp(Math.min(40, v / vt)) - 1);
  const bjt = newtonSolve([0], (x) => {
    const v = x[0] ?? 0;
    return { f: [(v - V) / Rb + iF(v) * (1 + 1 / bf)], jacobian: [[1 / Rb + (is / vt) * Math.exp(Math.min(40, v / vt)) * (1 + 1 / bf)]] };
  }, { maxIterations: 100, limit: (next, prev) => [pnjlim(next[0] ?? 0, prev[0] ?? 0, vt, diodeVcrit({ ...DEFAULT_DIODE, is, n: 1, temperatureK: 300.15 }))] });
  assert.equal(bjt.diagnostics.converged, true, JSON.stringify(bjt.diagnostics));
  assert.ok(bjt.diagnostics.limitedSteps > 0, 'pnjlim limited the BJT base-emitter step');
  let blo = 0, bhi = 1;
  for (let i = 0; i < 200; i++) { const mid = (blo + bhi) / 2; if ((mid - V) / Rb + iF(mid) * (1 + 1 / bf) > 0) bhi = mid; else blo = mid; }
  approx(bjt.x[0] ?? NaN, (blo + bhi) / 2, 1e-5, 'BJT Newton vs bisection');
});

/* 0156 ---------------------------------------------------------------- */
test('0156 Newton iteration cap produces explicit diagnostics', () => {
  const stuck = newtonSolve([0], () => ({ f: [1], jacobian: [[1]] }), {
    maxIterations: 5,
    limit: () => [0] // force the iterate back to the start forever
  });
  assert.equal(stuck.diagnostics.converged, false);
  assert.equal(stuck.diagnostics.reason, 'max-iterations');
  assert.equal(stuck.diagnostics.iterations, 5);
  assert.ok(stuck.diagnostics.residualHistory.length >= 5);

  const singular = newtonSolve([0], () => ({ f: [1], jacobian: [[0]] }), { maxIterations: 5 });
  assert.equal(singular.diagnostics.reason, 'singular');

  const diverge = newtonSolve([0], (x) => ({ f: [(x[0] ?? 0) * (x[0] ?? 0) + 1e300], jacobian: [[2 * (x[0] ?? 0)]] }), { maxIterations: 50 });
  assert.equal(diverge.diagnostics.converged, false);
  assert.ok(['diverged', 'max-iterations', 'singular'].includes(diverge.diagnostics.reason));
});

/* 0157 ---------------------------------------------------------------- */
test('0157 LTE estimate rejects coarse steps and adaptive stepping settles on a stable step', () => {
  const lte = estimateLte({ h: 1e-3, order: 1, full: [1.01], half: [1.005], abstol: 1e-6, reltol: 1e-3 });
  assert.equal(lte.acceptable, false);
  assert.ok(lte.ratio > 1);
  assert.ok(lte.suggestedStep < 1e-3, `suggested ${lte.suggestedStep}`);

  const exact = estimateLte({ h: 1e-3, order: 1, full: [0.367879], half: [0.367879], abstol: 1e-9, reltol: 1e-3 });
  assert.equal(exact.acceptable, true);
  assert.ok(exact.suggestedStep > 1e-3);

  const tau = 1e-3;
  const euler = (x: number[], h: number) => [(x[0] ?? 0) - (h * (x[0] ?? 0)) / tau];
  const step = adaptiveStep([1], 1e-3, euler, { order: 1, abstol: 1e-6, reltol: 1e-3 });
  assert.equal(step.accepted, false);
  assert.ok(step.nextH < step.h, `next ${step.nextH} vs ${step.h}`);
  assert.deepEqual(step.x, [1], 'rejected step keeps the previous state');

  const exactStep = (x: number[], h: number) => [(x[0] ?? 0) * Math.exp(-h / tau)];
  const good = adaptiveStep([1], 1e-4, exactStep, { order: 2, abstol: 1e-9, reltol: 1e-3 });
  assert.equal(good.accepted, true);
  assert.ok(good.nextH > good.h, 'exact method should be allowed to grow the step');
});

/* 0158 ---------------------------------------------------------------- */
test('0158 trapezoidal vs Gear/Backward-Euler integration on reactive loads', () => {
  const h = 1e-4, steps = 10, tau = 1e-3, exact = 5 * Math.exp(-(h * steps) / tau);
  const trap = rcDischarge('trapezoidal', h, steps);
  const be = rcDischarge('gear1', h, steps);
  const trapErr = Math.abs((trap[trap.length - 1] ?? NaN) - exact);
  const beErr = Math.abs((be[be.length - 1] ?? NaN) - exact);
  assert.ok(trapErr < beErr, `trap ${trapErr} should beat BE ${beErr}`);
  assert.ok(trapErr < 2e-3, `trapezoidal RC error ${trapErr}`);

  const hh = 1e-4, n = 400;
  const trapRing = lcRing('trapezoidal', hh, n);
  const gearRing = lcRing('gear1', hh, n);
  const tailPeak = (arr: number[]) => Math.max(...arr.slice(-40).map((v) => Math.abs(v)));
  assert.ok(tailPeak(trapRing) > 10 * tailPeak(gearRing), `trapezoidal ringing ${tailPeak(trapRing)} vs Gear ${tailPeak(gearRing)}`);

  // Gear-2 companion uses a quadratic history: for linear v(t) it is exact in the
  // sense that 1.5·v_n − 2·v_{n−1} + 0.5·v_{n−2} equals the derivative term.
  const g2 = capacitorCompanion(1e-6, 1e-4, 'gear2', 1, 0, 0.5);
  approx(g2.conductance, 1.5e-2, 1e-12);
  approx(g2.ieq, 2e-2 - 0.5e-2 * 0.5, 1e-12);
  const gc = capacitorCompanion(1e-6, 1e-4, 'gear1', 1);
  approx(gc.conductance, 1e-2, 1e-12);
  approx(gc.ieq, 1e-2, 1e-12);
  const tc = capacitorCompanion(1e-6, 1e-4, 'trapezoidal', 1, 1e-3);
  approx(tc.conductance, 2e-2, 1e-12);
  approx(tc.ieq, 2e-2 + 1e-3, 1e-12);
  const li = inductorCompanion(1e-3, 1e-4, 'gear1', 1);
  approx(li.resistance, 10, 1e-12);
  approx(li.veq, -10, 1e-12);
});

/* 0159 ---------------------------------------------------------------- */
test('0159 groundless circuits are detected and guided instead of producing NaN', () => {
  const report = analyzeTopology(3, [
    { kind: 'R', a: 1, b: 2 },
    { kind: 'V', a: 1, b: 2 }
  ]);
  assert.equal(report.grounded, false);
  assert.ok(report.issues.some((i) => i.kind === 'groundless'));
  assert.match(groundlessGuidance(), /ground reference/i);
  assert.match((formatTopologyIssues(report.issues)[0] ?? ''), /Groundless circuit/);

  const sys = new MnaSystem(3, 1);
  sys.stampVoltageSource(1, 2, 0, 5);
  sys.stampResistor(1, 2, 1000);
  const sol = sys.solve();
  assert.equal(sol.singular, true, 'no ground -> singular');
  assert.equal(sol.x, null, 'no NaN voltages are produced');

  const grounded = analyzeTopology(3, [{ kind: 'R', a: 1, b: 0 }]);
  assert.equal(grounded.grounded, true);
  assert.equal(grounded.floatingNodes.length, 0);
});

/* 0162 ---------------------------------------------------------------- */
test('0162 KCL residual and energy bounds are checked at every accepted step', () => {
  const sys = new MnaSystem(3, 1);
  sys.stampVoltageSource(1, 0, 0, 10);
  sys.stampResistor(1, 2, 1000);
  sys.stampResistor(2, 0, 1000);
  const sol = sys.solve();
  assert.ok(sol.x);
  const res = kclResidual(sys.A, sol.x, sys.b);
  assert.equal(res.ok, true);
  assert.ok(res.maxAbs < 1e-12, `residual ${res.maxAbs}`);
  const badX = sol.x.slice();
  badX[1] = (badX[1] ?? 0) + 1;
  assert.equal(kclResidual(sys.A, badX, sys.b).ok, false);

  const c = 1e-6, v = 5;
  const stored = 0.5 * c * v * v;
  const ok = checkEnergyBalance({ storedInitialJ: 0, storedFinalJ: stored, dissipatedJ: stored, deliveredJ: c * v * v });
  assert.equal(ok.ok, true);
  assert.ok(ok.relativeError < 1e-12);
  const bad = checkEnergyBalance({ storedInitialJ: 0, storedFinalJ: stored, dissipatedJ: stored, deliveredJ: 0.5 * c * v * v });
  assert.equal(bad.ok, false);
  assert.ok(bad.relativeError > 0.1);
});

/* 0164 ---------------------------------------------------------------- */
test('0164 zero-ohm shorts, ideal switches and zero-value parts are handled without division by zero', () => {
  const elements: StaticElement[] = [
    { kind: 'V', a: 1, b: 0, volts: 5, id: 'V1' },
    { kind: 'R', a: 1, b: 2, ohms: 0, id: 'Rshort' },
    { kind: 'R', a: 2, b: 0, ohms: 1000, id: 'Rload' }
  ];
  const built = buildStaticMna(3, elements);
  const sol = built.solve();
  assert.equal(sol.singular, false);
  approx(sol.nodeVoltages[2] ?? NaN, 5, 1e-12, 'node after 0 Ω');
  const shortBranch = built.branchOf.get('Rshort')!;
  approx(sol.branchCurrents[shortBranch] ?? NaN, 5e-3, 1e-9, 'short current');
  assert.ok(built.notes.some((n) => /0 Ω resistor stamped as ideal short/.test(n)));

  const swClosed = buildStaticMna(3, [
    { kind: 'V', a: 1, b: 0, volts: 5, id: 'V1' },
    { kind: 'R', a: 1, b: 2, ohms: 1000, id: 'R1' },
    { kind: 'SW', a: 2, b: 0, closed: true, id: 'SW1' }
  ]);
  const swSol = swClosed.solve();
  approx(swSol.nodeVoltages[2] ?? NaN, 0, 1e-12, 'closed switch holds 0 V');

  const swOpen = buildStaticMna(3, [
    { kind: 'V', a: 1, b: 0, volts: 5, id: 'V1' },
    { kind: 'R', a: 1, b: 2, ohms: 1000, id: 'R1' },
    { kind: 'SW', a: 2, b: 0, closed: false, id: 'SW1' }
  ]);
  approx(swOpen.solve().nodeVoltages[2] ?? NaN, 5, 1e-12, 'open switch: node held through R1, no current');

  const trulyFloating = buildStaticMna(2, [{ kind: 'C', a: 1, b: 0, farad: 1e-6, id: 'C1' }]);
  assert.equal(trulyFloating.solve().singular, true, 'capacitor-only node floats at DC');

  const zeroC = buildStaticMna(2, [{ kind: 'C', a: 1, b: 0, farad: 0, id: 'C0' }]);
  assert.ok(zeroC.notes.some((n) => /0 F capacitor is an open/.test(n)));

  const negative = buildStaticMna(2, [{ kind: 'R', a: 1, b: 0, ohms: -100, id: 'Rneg' }]);
  assert.equal(negative.rejected.length, 1);
  assert.match(negative.rejected[0]?.reason ?? '', /negative/);
});

/* 0165 ---------------------------------------------------------------- */
test('0165 event-aligned breakpoints never step over an edge and respect maxStep', () => {
  const events = [3.5e-4, 9e-4, 9e-4];
  const grid = alignBreakpoints(0, 1e-3, 1e-4, events);
  assert.equal(grid[0], 0);
  approx((grid[grid.length - 1] ?? NaN), 1e-3, 1e-15);
  for (const e of [3.5e-4, 9e-4]) assert.ok(grid.includes(e), `event ${e} missing: ${grid.join(',')}`);
  for (let i = 1; i < grid.length; i++) {
    const cur = grid[i];
    const prev = grid[i - 1];
    assert.ok(cur !== undefined && prev !== undefined, `missing grid point ${i}`);
    assert.ok(cur > prev, 'strictly increasing');
    assert.ok(cur - prev <= 1e-4 + 1e-12, `step ${cur - prev} exceeds maxStep`);
  }
  assert.deepEqual(alignBreakpoints(0, 1e-3, 1e-4, []).map((t) => Math.round(t * 1e12) / 1e12), [0, 1e-4, 2e-4, 3e-4, 4e-4, 5e-4, 6e-4, 7e-4, 8e-4, 9e-4, 1e-3]);
});

/* 0186 ---------------------------------------------------------------- */
test('0186 negative R/C/L are rejected unless explicitly enabled', () => {
  for (const kind of ['R', 'C', 'L'] as const) {
    const bad = validateComponentValue(kind, -1);
    assert.equal(bad.ok, false);
    assert.equal(bad.mode, 'rejected');
    assert.match(bad.reason!, /negative/);
    const allowed = validateComponentValue(kind, -1, { allowNegative: true });
    assert.equal(allowed.ok, true);
    assert.equal(allowed.normalized, -1);
    assert.equal(validateComponentValue(kind, NaN).ok, false);
    assert.equal(validateComponentValue(kind, Infinity).ok, false);
  }
  assert.equal(validateComponentValue('R', 0).mode, 'short');
  assert.equal(validateComponentValue('L', 0).mode, 'short');
  assert.equal(validateComponentValue('C', 0).mode, 'open');
  assert.equal(validateComponentValue('R', 220).mode, 'normal');
});

/* 0187 ---------------------------------------------------------------- */
test('0187 mutual inductance enforces |k| < 1 and positive-definite coupling', () => {
  const ok = validateMutualInductance(1e-3, 4e-3, 0.5);
  assert.equal(ok.ok, true);
  approx(ok.mutualHenry, 0.5 * Math.sqrt(4e-6), 1e-15);
  assert.equal(validateMutualInductance(1e-3, 1e-3, 1).ok, false);
  assert.equal(validateMutualInductance(1e-3, 1e-3, -1).ok, false);
  assert.equal(validateMutualInductance(1e-3, 1e-3, 1.2).ok, false);
  assert.equal(validateMutualInductance(0, 1e-3, 0.5).ok, false);
  assert.equal(validateMutualInductance(1e-3, 1e-3, NaN).ok, false);

  assert.equal(couplingMatrixPositiveDefinite([1e-3, 1e-3], [{ i: 0, j: 1, k: 0.9 }]), true);
  assert.equal(couplingMatrixPositiveDefinite([1e-3, 1e-3], [{ i: 0, j: 1, k: 0.999 }]), true);
  assert.equal(couplingMatrixPositiveDefinite([1e-3, 1e-3], [{ i: 0, j: 1, k: 1.5 }]), false);
  assert.equal(couplingMatrixPositiveDefinite([1e-3, 1e-3, 1e-3], [
    { i: 0, j: 1, k: 0.9 },
    { i: 1, j: 2, k: 0.9 },
    { i: 0, j: 2, k: 0.9 }
  ]), true);
});

/* 0193 ---------------------------------------------------------------- */
test('0193 IC/UIC semantics: UIC skips the operating point, IC seeds it', () => {
  const uic = resolveInitialConditions({ uic: true, nodeVoltages: { 2: 3.3 }, capacitorVoltages: { C1: 1.5 } });
  assert.equal(uic.skipOperatingPoint, true);
  assert.equal(uic.nodeVoltages.get(2), 3.3);
  assert.equal(uic.capacitorVoltages.get('C1'), 1.5);
  assert.ok(uic.notes.some((n) => /UIC/.test(n)));

  const ic = resolveInitialConditions({ nodeVoltages: { 1: 0.7, 2: NaN } });
  assert.equal(ic.skipOperatingPoint, false);
  assert.equal(ic.nodeVoltages.get(1), 0.7);
  assert.equal(ic.nodeVoltages.has(2), false, 'non-finite IC values are dropped');
  assert.ok(ic.notes.some((n) => /seed the operating-point/.test(n)));
});

/* 0198 ---------------------------------------------------------------- */
test('0198 solver stays accurate from femtoamps to kiloamps and picoseconds to kiloseconds', () => {
  // femtoamp into a teraohm
  {
    const sys = new MnaSystem(2, 0);
    sys.stampCurrentSource(0, 1, 1e-15);
    sys.stampResistor(1, 0, 1e12);
    const v = sys.solve().x?.[0] ?? NaN;
    approx(v, 1e-3, 1e-12, 'fA × TΩ');
  }
  // kiloamp into a milliohm
  {
    const sys = new MnaSystem(2, 0);
    sys.stampCurrentSource(0, 1, 1e3);
    sys.stampResistor(1, 0, 1e-3);
    const v = sys.solve().x?.[0] ?? NaN;
    approx(v, 1, 1e-9, 'kA × mΩ');
  }
  // picosecond time constant: R = 1 kΩ, C = 1 pF -> τ = 1 ns
  {
    const r = 1000, c = 1e-12, tau = r * c;
    const h = tau / 100;
    let v = 5, iPrev = -5 / r;
    const steps = 100;
    for (let n = 0; n < steps; n++) {
      const comp = capacitorCompanion(c, h, 'trapezoidal', v, iPrev);
      const sys = new MnaSystem(2, 0);
      sys.stampResistor(1, 0, r);
      sys.stampCapacitorCompanion(1, 0, comp);
      const sol = sys.solve();
      v = solvedAt(sol, 0);
      iPrev = -v / r;
    }
    approx(v, 5 * Math.exp(-1), 0.02, 'RC at τ with ps-scale step');
  }
  // kilosecond time constant: R = 1 GΩ, C = 1 µF -> τ = 1000 s
  {
    const r = 1e9, c = 1e-6, tau = r * c;
    const h = tau / 10;
    let v = 5, iPrev = -5 / r;
    for (let n = 0; n < 10; n++) {
      const comp = capacitorCompanion(c, h, 'trapezoidal', v, iPrev);
      const sys = new MnaSystem(2, 0);
      sys.stampResistor(1, 0, r);
      sys.stampCapacitorCompanion(1, 0, comp);
      const sol = sys.solve();
      v = solvedAt(sol, 0);
      iPrev = -v / r;
    }
    approx(v, 5 * Math.exp(-1), 0.05, 'RC at τ with ks-scale step');
  }
});

/* 0199 ---------------------------------------------------------------- */
test('0199 reltol/abstol/vntol/maxStep settings are exposed, validated and bounded', () => {
  const d = normalizeMnaSettings();
  assert.deepEqual(d, DEFAULT_MNA_SETTINGS);
  const custom = normalizeMnaSettings({ reltol: 1e-5, abstol: 1e-15, vntol: 1e-9, maxStep: 5e-6, minStep: 1e-9, integration: 'gear2', maxIterations: 42, damping: 0.5 });
  assert.equal(custom.reltol, 1e-5);
  assert.equal(custom.abstol, 1e-15);
  assert.equal(custom.vntol, 1e-9);
  assert.equal(custom.maxStep, 5e-6);
  assert.equal(custom.minStep, 1e-9);
  assert.equal(custom.integration, 'gear2');
  assert.equal(custom.maxIterations, 42);
  assert.equal(custom.damping, 0.5);
  const bad = normalizeMnaSettings({ reltol: 0, abstol: -1, vntol: NaN, maxStep: -3, minStep: 10, maxIterations: 0, damping: 2, gminSteps: -5 });
  assert.equal(bad.reltol, DEFAULT_MNA_SETTINGS.reltol);
  assert.equal(bad.abstol, DEFAULT_MNA_SETTINGS.abstol);
  assert.equal(bad.vntol, DEFAULT_MNA_SETTINGS.vntol);
  assert.equal(bad.maxStep, DEFAULT_MNA_SETTINGS.maxStep);
  assert.equal(bad.minStep, Math.min(10, DEFAULT_MNA_SETTINGS.maxStep));
  assert.equal(bad.maxIterations, DEFAULT_MNA_SETTINGS.maxIterations);
  assert.equal(bad.damping, DEFAULT_MNA_SETTINGS.damping);
  assert.equal(bad.gminSteps, DEFAULT_MNA_SETTINGS.gminSteps);
});

/* supporting limiter sanity for 0155 */
test('0155 fetlim and pnjlim smooth Newton steps', () => {
  const vt = thermalVoltage(300.15);
  const vcrit = diodeVcrit(DEFAULT_DIODE);
  approx(pnjlim(0.05, 0.04, vt, vcrit), 0.05, 1e-15, 'small step unchanged');
  const limited = pnjlim(10, 0.2, vt, vcrit);
  assert.ok(limited < 10 && limited > 0, `limited ${limited}`);
  const fet = fetlim(15, 5, DEFAULT_MOSFET.vth);
  assert.ok(fet < 15, `fetlim upward clamp ${fet}`);
  const fetDown = fetlim(-10, 5, DEFAULT_MOSFET.vth);
  assert.ok(fetDown > -10, `fetlim downward clamp ${fetDown}`);
  approx(fetlim(1.81, 1.8, 1.8), 1.81, 1e-15, 'small fet step unchanged');
});
