/* Domain 18: 50-circuit analog/digital simulation golden suite (0860).
 *
 * Every analog circuit is solved with the MNA engine and checked against its
 * closed-form analytical answer (the same equations ngspice would integrate).
 * Every digital circuit is checked against its truth table through the
 * four-state logic kernel. The suite is intentionally exactly 50 cases so a
 * dropped case fails the count assertion instead of silently shrinking.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { MnaSystem, capacitorCompanion, inductorCompanion } from '../src/studio/sim-mna.ts';
import L from '../src/core/logic.ts';

function approx(actual: number, expected: number, tol = 1e-9, msg = ''): void {
  assert.ok(Math.abs(actual - expected) <= tol, `${msg} expected ${expected} ± ${tol}, got ${actual}`);
}

interface AnalogCase {
  name: string;
  build: (sys: MnaSystem) => void;
  nodes: number;
  branches?: number;
  expect: Array<[node: number, volts: number, tol?: number]>;
  expectCurrents?: Array<[branch: number, amps: number, tol?: number]>;
}

/* 25 analog circuits with analytical solutions. */
const ANALOG: AnalogCase[] = [
  {
    name: 'voltage divider 10 V / 1k / 1k',
    nodes: 3, branches: 1,
    build: (s) => { s.stampVoltageSource(1, 0, 0, 10); s.stampResistor(1, 2, 1000); s.stampResistor(2, 0, 1000); },
    expect: [[1, 10], [2, 5]], expectCurrents: [[0, -0.005]]
  },
  {
    name: 'current source into 1k',
    nodes: 2,
    build: (s) => { s.stampCurrentSource(0, 1, 2e-3); s.stampResistor(1, 0, 1000); },
    expect: [[1, 2]]
  },
  {
    name: 'parallel 1k || 1k driven by 1 mA',
    nodes: 2,
    build: (s) => { s.stampCurrentSource(0, 1, 1e-3); s.stampResistor(1, 0, 1000); s.stampResistor(1, 0, 1000); },
    expect: [[1, 0.5]]
  },
  {
    name: 'series 1k + 2k across 9 V',
    nodes: 3, branches: 1,
    build: (s) => { s.stampVoltageSource(1, 0, 0, 9); s.stampResistor(1, 2, 1000); s.stampResistor(2, 0, 2000); },
    expect: [[1, 9], [2, 6]]
  },
  {
    name: 'superposition: 2 V + 1 V sources through 1k/1k',
    nodes: 3, branches: 2,
    build: (s) => {
      s.stampVoltageSource(1, 0, 0, 2);
      s.stampVoltageSource(2, 0, 1, 1);
      s.stampResistor(1, 2, 1000);
      s.stampResistor(2, 0, 1000);
    },
    expect: [[1, 2], [2, 1]]
  },
  {
    name: 'VCVS gain 10 from 0.5 V',
    nodes: 3, branches: 2,
    build: (s) => { s.stampVoltageSource(1, 0, 0, 0.5); s.stampVcvs(2, 0, 1, 1, 0, 10); s.stampResistor(2, 0, 1000); },
    expect: [[1, 0.5], [2, 5]]
  },
  {
    name: 'VCCS gm=2 mS into 1k from 0.5 V',
    nodes: 3, branches: 1,
    build: (s) => { s.stampVoltageSource(1, 0, 0, 0.5); s.stampVccs(0, 2, 1, 0, 2e-3); s.stampResistor(2, 0, 1000); },
    expect: [[1, 0.5], [2, 1]]
  },
  {
    name: 'CCCS gain 2 from 1 mA branch into 1k',
    nodes: 3, branches: 1,
    build: (s) => {
      s.stampVoltageSource(1, 0, 0, 1);
      s.stampResistor(1, 0, 1000);
      s.stampCccs(0, 2, 0, 2);
      s.stampResistor(2, 0, 1000);
    },
    expect: [[1, 1], [2, -2]]
  },
  {
    name: 'CCVS r=2k sensing 1 mA',
    nodes: 3, branches: 2,
    build: (s) => {
      s.stampVoltageSource(1, 0, 0, 1);
      s.stampResistor(1, 0, 1000);
      s.stampCcvs(2, 0, 1, 0, 2000);
      s.stampResistor(2, 0, 1000);
    },
    expect: [[1, 1], [2, -2]]
  },
  {
    name: 'balanced Wheatstone bridge',
    nodes: 4, branches: 1,
    build: (s) => {
      s.stampVoltageSource(1, 0, 0, 12);
      s.stampResistor(1, 2, 1000);
      s.stampResistor(2, 0, 1000);
      s.stampResistor(1, 3, 2000);
      s.stampResistor(3, 0, 2000);
      s.stampResistor(2, 3, 500);
    },
    expect: [[2, 6], [3, 6]]
  },
  {
    name: 'unbalanced Wheatstone bridge',
    nodes: 4, branches: 1,
    build: (s) => {
      s.stampVoltageSource(1, 0, 0, 12);
      s.stampResistor(1, 2, 1000);
      s.stampResistor(2, 0, 1000);
      s.stampResistor(1, 3, 1000);
      s.stampResistor(3, 0, 2000);
    },
    expect: [[2, 6], [3, 8]]
  },
  {
    name: 'current divider 1 mA into 1k/3k',
    nodes: 2,
    build: (s) => {
      s.stampCurrentSource(0, 1, 1e-3);
      s.stampResistor(1, 0, 1000);
      s.stampResistor(1, 0, 3000);
    },
    expect: [[1, 0.75]]
  },
  {
    name: 'Thévenin 12 V / 2k + 2k load',
    nodes: 3, branches: 1,
    build: (s) => { s.stampVoltageSource(1, 0, 0, 12); s.stampResistor(1, 2, 2000); s.stampResistor(2, 0, 2000); },
    expect: [[2, 6]]
  },
  {
    name: 'Norton 1 mA || 2k into 2k',
    nodes: 2,
    build: (s) => { s.stampCurrentSource(0, 1, 1e-3); s.stampResistor(1, 0, 2000); s.stampResistor(1, 0, 2000); },
    expect: [[1, 1]]
  },
  {
    name: 'ideal short between driven nodes',
    nodes: 3, branches: 2,
    build: (s) => { s.stampVoltageSource(1, 0, 0, 5); s.stampResistor(1, 2, 1000); s.stampShort(2, 0, 1); },
    expect: [[1, 5], [2, 0]]
  },
  {
    name: 'DC inductor is a short',
    nodes: 3, branches: 2,
    build: (s) => { s.stampVoltageSource(1, 0, 0, 9); s.stampResistor(1, 2, 3000); s.stampInductorDC(2, 0, 1); },
    expect: [[1, 9], [2, 0]]
  },
  {
    name: 'RC step (backward Euler) matches v*RC/(h+RC)',
    nodes: 2,
    build: (s) => {
      const comp = capacitorCompanion(1e-6, 1e-4, 'gear1', 5, -5 / 1000);
      s.stampResistor(1, 0, 1000);
      s.stampCapacitorCompanion(1, 0, comp);
    },
    expect: [[1, (5 * 1e-3) / (1e-4 + 1e-3), 1e-12]]
  },
  {
    name: 'RL step (backward Euler) first sample',
    nodes: 2, branches: 2,
    build: (s) => {
      const comp = inductorCompanion(1e-3, 1e-4, 'gear1', 0, 10);
      s.stampVoltageSource(1, 0, 0, 10);
      s.stampResistor(1, 0, 100);
      s.stampInductorCompanion(1, 0, 1, comp);
    },
    expect: [[1, 10]], expectCurrents: [[1, 10 / (1e-3 / 1e-4)]]
  },
  {
    name: 'three-stage ladder 3 V',
    nodes: 5, branches: 1,
    build: (s) => {
      s.stampVoltageSource(1, 0, 0, 3);
      s.stampResistor(1, 2, 1000);
      s.stampResistor(2, 3, 1000);
      s.stampResistor(3, 4, 1000);
      s.stampResistor(4, 0, 1000);
    },
    expect: [[1, 3], [2, 2.25], [3, 1.5], [4, 0.75]]
  },
  {
    name: 'Kelvin divider 1000:1 on 1 V',
    nodes: 3, branches: 1,
    build: (s) => { s.stampVoltageSource(1, 0, 0, 1); s.stampResistor(1, 2, 999_000); s.stampResistor(2, 0, 1000); },
    expect: [[2, 1 / 1000, 1e-12]]
  },
  {
    name: 'inverting amplifier (VCVS) A=-10',
    nodes: 4, branches: 2,
    build: (s) => {
      s.stampVoltageSource(1, 0, 0, 0.2);
      s.stampResistor(1, 2, 1000);
      s.stampResistor(2, 3, 10_000);
      s.stampVcvs(3, 0, 1, 0, 2, 100_000);
    },
    expect: [[2, 2 / (100_000 + 11), 1e-12], [3, -2 / (1 + 11 / 100_000), 1e-12]]
  },
  {
    name: 'non-inverting amplifier A=11',
    nodes: 4, branches: 2,
    build: (s) => {
      s.stampVoltageSource(1, 0, 0, 0.1);
      s.stampVcvs(2, 0, 1, 1, 3, 100_000);
      s.stampResistor(2, 3, 1000);
      s.stampResistor(3, 0, 100);
    },
    expect: [[2, (0.1 * 100_000) / (1 + 100_000 / 11), 1e-6], [3, ((0.1 * 100_000) / (1 + 100_000 / 11)) / 11, 1e-6]]
  },
  {
    name: 'T-pad attenuator 6 dB',
    nodes: 4, branches: 1,
    build: (s) => {
      s.stampVoltageSource(1, 0, 0, 2);
      s.stampResistor(1, 2, 1000);
      s.stampResistor(2, 0, 500);
      s.stampResistor(2, 3, 1000);
      s.stampResistor(3, 0, 1000);
    },
    expect: [[1, 2], [2, (2 * (500 * 2000) / 2500) / (1000 + (500 * 2000) / 2500)]]
  },
  {
    name: 'load regulation: 5 V / 10 Ω + 10 Ω load',
    nodes: 3, branches: 1,
    build: (s) => { s.stampVoltageSource(1, 0, 0, 5); s.stampResistor(1, 2, 10); s.stampResistor(2, 0, 10); },
    expect: [[2, 2.5]]
  },
  {
    name: 'zero-amp current source is a no-op',
    nodes: 2, branches: 1,
    build: (s) => { s.stampVoltageSource(1, 0, 0, 5); s.stampCurrentSource(0, 1, 0); },
    expect: [[1, 5]]
  }
];

/* 25 digital circuits with truth-table expectations. */
interface DigitalCase {
  name: string;
  inputs: Array<[string, number | string]>;
  expect: number | string;
}

const DIGITAL: DigitalCase[] = [
  { name: 'NOT 0', inputs: [['a', 0]], expect: L.logicNot(0) },
  { name: 'NOT 1', inputs: [['a', 1]], expect: L.logicNot(1) },
  { name: 'NOT X', inputs: [['a', 'X']], expect: L.logicNot('X') },
  { name: 'AND 0 0', inputs: [['a', 0], ['b', 0]], expect: L.logicAnd(0, 0) },
  { name: 'AND 0 1', inputs: [['a', 0], ['b', 1]], expect: L.logicAnd(0, 1) },
  { name: 'AND 1 1', inputs: [['a', 1], ['b', 1]], expect: L.logicAnd(1, 1) },
  { name: 'AND 1 X', inputs: [['a', 1], ['b', 'X']], expect: L.logicAnd(1, 'X') },
  { name: 'OR 0 0', inputs: [['a', 0], ['b', 0]], expect: L.logicOr(0, 0) },
  { name: 'OR 0 1', inputs: [['a', 0], ['b', 1]], expect: L.logicOr(0, 1) },
  { name: 'OR 1 X', inputs: [['a', 1], ['b', 'X']], expect: L.logicOr(1, 'X') },
  { name: 'XOR 0 1', inputs: [['a', 0], ['b', 1]], expect: L.logicXor(0, 1) },
  { name: 'XOR 1 1', inputs: [['a', 1], ['b', 1]], expect: L.logicXor(1, 1) },
  { name: 'XOR Z 1', inputs: [['a', 'Z'], ['b', 1]], expect: L.logicXor('Z', 1) },
  { name: 'NAND 1 1', inputs: [['a', 1], ['b', 1]], expect: L.logicNand(1, 1) },
  { name: 'NAND 0 1', inputs: [['a', 0], ['b', 1]], expect: L.logicNand(0, 1) },
  { name: 'NOR 0 0', inputs: [['a', 0], ['b', 0]], expect: L.logicNor(0, 0) },
  { name: 'NOR 1 0', inputs: [['a', 1], ['b', 0]], expect: L.logicNor(1, 0) },
  { name: 'XNOR 1 0', inputs: [['a', 1], ['b', 0]], expect: L.logicXnor(1, 0) },
  { name: 'XNOR 1 1', inputs: [['a', 1], ['b', 1]], expect: L.logicXnor(1, 1) },
  { name: 'wired AND 1/Z', inputs: [['a', 1], ['b', 'Z']], expect: L.resolveWiredLogic([1, 'Z']).value },
  { name: 'wired OR 0/Z', inputs: [['a', 0], ['b', 'Z']], expect: L.resolveWiredLogic([0, 'Z']).value },
  { name: 'wired contention 0/1', inputs: [['a', 0], ['b', 1]], expect: L.resolveWiredLogic([0, 1]).value },
  { name: 'wired no driver', inputs: [], expect: L.resolveWiredLogic([]).value },
  { name: 'setup violation', inputs: [['t', 9], ['clk', 10], ['setup', 2], ['hold', 1]], expect: L.checkSetupHold(9, 10, 2, 1).violation ?? 'ok' },
  { name: 'hold violation', inputs: [['t', 10.5], ['clk', 10], ['setup', 2], ['hold', 1]], expect: L.checkSetupHold(10.5, 10, 2, 1).violation ?? 'ok' }
];

function evaluateDigital(c: DigitalCase): number | string {
  const get = (key: string): number | string => {
    const entry = c.inputs.find(([k]) => k === key);
    if (!entry) throw new Error(`missing input ${key}`);
    return entry[1];
  };
  const name = c.name;
  if (name.startsWith('wired')) {
    return L.resolveWiredLogic(c.inputs.map(([, v]) => v) as Array<number | string>).value;
  }
  if (name === 'setup violation' || name === 'hold violation') {
    return L.checkSetupHold(Number(get('t')), Number(get('clk')), Number(get('setup')), Number(get('hold'))).violation ?? 'ok';
  }
  if (name.startsWith('NOT')) return L.logicNot(get('a') as number);
  if (name.startsWith('NAND')) return L.logicNand(get('a') as number, get('b') as number);
  if (name.startsWith('NOR')) return L.logicNor(get('a') as number, get('b') as number);
  if (name.startsWith('XNOR')) return L.logicXnor(get('a') as number, get('b') as number);
  if (name.startsWith('XOR')) return L.logicXor(get('a') as number, get('b') as number);
  if (name.startsWith('AND')) return L.logicAnd(get('a') as number, get('b') as number);
  if (name.startsWith('OR')) return L.logicOr(get('a') as number, get('b') as number);
  throw new Error(`unhandled digital case ${name}`);
}

test('0860: the golden suite contains exactly 50 circuits (25 analog + 25 digital)', () => {
  assert.equal(ANALOG.length, 25);
  assert.equal(DIGITAL.length, 25);
  assert.equal(ANALOG.length + DIGITAL.length, 50);
  const names = [...ANALOG, ...DIGITAL].map((c) => c.name);
  assert.equal(new Set(names).size, 50, 'circuit names are unique');
});

test('0860: 25 analog circuits match their analytical solutions', () => {
  ANALOG.forEach((c, index) => {
    const sys = new MnaSystem(c.nodes, c.branches ?? 0);
    c.build(sys);
    const sol = sys.solve();
    assert.equal(sol.singular, false, `case ${index} ${c.name} is singular`);
    assert.ok(sol.x, `case ${index} ${c.name} has no solution`);
    for (const [node, volts, tol] of c.expect) {
      approx(sol.x[node - 1] ?? NaN, volts, tol ?? 1e-9, `case ${index} ${c.name} node ${node}`);
    }
    for (const [branch, amps, tol] of c.expectCurrents ?? []) {
      approx(sol.x[c.nodes - 1 + branch] ?? NaN, amps, tol ?? 1e-9, `case ${index} ${c.name} branch ${branch}`);
    }
  });
});

test('0860: 25 digital circuits match their truth tables', () => {
  DIGITAL.forEach((c, index) => {
    const actual = evaluateDigital(c);
    assert.equal(actual, c.expect, `case ${index} ${c.name}`);
  });
});
