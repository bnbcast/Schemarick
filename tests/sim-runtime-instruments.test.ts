import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  VirtualClock,
  SimulationWatchdog,
  SimulationSession,
  MultiRateScheduler,
  createTransientState,
  resetTransientAfterTopologyEdit,
  unifyMixedModeTimestamp,
  cursorDeltaNs,
  formatTimeDelta,
  ConvergenceTelemetry,
  buildConvergencePanel,
  guardPlotValue,
  sanitizePlotSamples
} from '../src/studio/sim-runtime.ts';
import {
  ScopeRingBuffer,
  adcConvert,
  dacConvert,
  sampleAnalogSequence,
  formatSiValue,
  scopeScaleReadout
} from '../src/studio/sim-instruments.ts';
import { settleCombinational, detectAlgebraicLoops, checkNyquistAliasing } from '../src/studio/control-logic-tools.ts';
import { SENSOR_PHYSICAL_RANGES, validateSensorReading } from '../src/studio/sensor-models.ts';
import {
  escPwmToThrottle,
  differentialDriveMix,
  soilMoistureToAdc,
  gasPpmToVoltage,
  solenoidStrokePosition
} from '../src/studio/robotics-sensors.ts';
import { HardwareTimerState } from '../src/studio/compiler-runtime.ts';
import SIM from '../src/studio-sim.ts';

function approx(actual: number, expected: number, tol: number, msg = ''): void {
  assert.ok(Math.abs(actual - expected) <= tol, `${msg} expected ${expected} ± ${tol}, got ${actual}`);
}

/* 0176 ---------------------------------------------------------------- */
test('0176 scope ring buffer caps memory and never drops trigger markers', () => {
  const buf = new ScopeRingBuffer(8);
  for (let i = 0; i < 20; i++) buf.push(i, i === 5 || i === 12);
  const stats = buf.stats();
  assert.equal(stats.length, 8);
  assert.equal(stats.capacity, 8);
  assert.equal(stats.dropped, 12);
  assert.equal(stats.triggerMarkers, 2, 'both trigger markers survived overflow');
  assert.deepEqual(buf.triggerIndices(), [0, 1]);
  const arr = buf.toArray();
  assert.equal(arr[0], 5, 'trigger at the oldest retained slot');
  assert.equal(arr[1], 12, 'second trigger retained after overflow');
  assert.equal(arr[arr.length - 1], 19);
  assert.deepEqual(buf.latest(2), [18, 19]);

  const triggersOnly = new ScopeRingBuffer(3);
  for (let i = 0; i < 4; i++) triggersOnly.push(i, true);
  const st = triggersOnly.stats();
  assert.equal(st.triggerMarkers, 3);
  assert.equal(st.forcedTriggerDrops, 1, 'documented last resort when every slot is a trigger');

  buf.clear();
  assert.equal(buf.stats().length, 0);
  assert.equal(buf.stats().triggerMarkers, 0);

  const big = new ScopeRingBuffer(100);
  for (let i = 0; i < 100000; i++) big.push(i, i % 10000 === 0);
  assert.equal(big.stats().length, 100, 'memory bounded after 100k samples');
  assert.ok(big.stats().triggerMarkers <= 100);
});

/* 0177 ---------------------------------------------------------------- */
test('0177 SI readouts and scope scales match simulated units under zoom and pause', () => {
  assert.equal(formatSiValue(0.00047, 'V'), '470 µV');
  assert.equal(formatSiValue(4700, 'Ω'), '4.7 kΩ');
  assert.equal(formatSiValue(1e-12, 'F'), '1 pF');
  assert.equal(formatSiValue(1e-15, 'A'), '1 fA');
  assert.equal(formatSiValue(1e9, 'Hz'), '1 GHz');
  assert.equal(formatSiValue(-0.0025, 'A'), '-2.5 mA');
  assert.equal(formatSiValue(0, 'V'), '0 V');
  assert.equal(formatSiValue(NaN, 'V'), 'NaN V');
  assert.equal(formatSiValue(Infinity, 'V'), '∞ V');

  const base = scopeScaleReadout({ sampleRateHz: 1e6, samplesPerDiv: 100, voltsPerDiv: 0.5 });
  assert.equal(base.timePerDivSec, 1e-4);
  assert.equal(base.timeLabel, '100 µs/div');
  assert.equal(base.voltsLabel, '500 mV/div');
  assert.equal(base.paused, false);
  const zoomed = scopeScaleReadout({ sampleRateHz: 1e6, samplesPerDiv: 100, voltsPerDiv: 0.5, zoom: 2 });
  approx(zoomed.timePerDivSec, 5e-5, 1e-18, 'zoom in halves time/div');
  assert.equal(zoomed.voltsPerDivV, base.voltsPerDivV, 'zoom does not change vertical scale');
  const paused = scopeScaleReadout({ sampleRateHz: 1e6, samplesPerDiv: 100, voltsPerDiv: 0.5, zoom: 2, paused: true });
  assert.equal(paused.paused, true);
  assert.equal(paused.timeLabel, zoomed.timeLabel, 'pause freezes the readout');
});

/* 0175 ---------------------------------------------------------------- */
test('0175 ADC/DAC quantization, references, sampling rate and aliasing', () => {
  const a = adcConvert(2.5, 10, 5);
  assert.equal(a.code, 512);
  approx(a.lsbV, 5 / 1023, 1e-15);
  approx(a.quantizedV, (512 / 1023) * 5, 1e-12);
  approx(a.errorV, 2.5 - a.quantizedV, 1e-12);
  assert.ok(Math.abs(a.errorV) <= a.lsbV / 2 + 1e-15, 'quantization error within ±½ LSB');
  assert.equal(a.clipped, 'none');

  const low = adcConvert(-1, 10, 5);
  assert.equal(low.code, 0);
  assert.equal(low.clipped, 'low');
  const high = adcConvert(6, 10, 5);
  assert.equal(high.code, 1023);
  assert.equal(high.clipped, 'high');
  const badRef = adcConvert(1, 10, 0);
  approx(badRef.lsbV, 5 / 1023, 1e-15, 'invalid reference falls back to 5 V');

  const d = dacConvert(512, 10, 5);
  approx(d.voltageV, (512 / 1023) * 5, 1e-12);
  assert.equal(dacConvert(-10, 10, 5).code, 0);
  assert.equal(dacConvert(5000, 10, 5).code, 1023);
  for (const v of [0.01, 1.25, 3.3, 4.99]) approx(dacConvert(adcConvert(v, 10, 5).code, 10, 5).voltageV, v, 5 / 1023, 'round trip');

  const fs = 1000, fSig = 900, n = 100;
  const samples = sampleAnalogSequence((t) => Math.sin(2 * Math.PI * fSig * t), fs, n);
  const alias = checkNyquistAliasing(fSig, fs);
  assert.equal(alias.aliased, true);
  assert.equal(alias.aliasHz, 100);
  for (let k = 0; k < n; k++) {
    approx(samples[k] ?? NaN, -Math.sin((2 * Math.PI * alias.aliasHz * k) / fs), 1e-9, 'sampled alias (phase inverted)');
  }
  const slow = sampleAnalogSequence((t) => Math.sin(2 * Math.PI * 50 * t), fs, 10);
  assert.ok(slow.every((v) => Math.abs(v) <= 1));
});

/* 0178 ---------------------------------------------------------------- */
test('0178 mixed-mode timestamps unify analog/digital probes with exact cursor deltas', () => {
  const analog = unifyMixedModeTimestamp({ kind: 'analog', timeSec: 0.0005, probe: 'A0' });
  assert.equal(analog.timeNs, 500000);
  const digital = unifyMixedModeTimestamp({ kind: 'digital', tick: 500, tickPeriodSec: 1e-6, probe: 'D9' });
  assert.equal(digital.timeNs, 500000);
  assert.equal(digital.driftNs, 0);
  assert.equal(cursorDeltaNs(analog, digital), 0, 'same instant -> exactly zero delta');

  const later = unifyMixedModeTimestamp({ kind: 'digital', tick: 750, tickPeriodSec: 1e-6, probe: 'D9' });
  assert.equal(cursorDeltaNs(digital, later), 250000);
  assert.equal(formatTimeDelta(250000), '250 µs');
  assert.equal(formatTimeDelta(500), '500 ns');
  assert.equal(formatTimeDelta(2e6), '2 ms');
  assert.equal(formatTimeDelta(1e9), '1 s');

  const third = unifyMixedModeTimestamp({ kind: 'digital', tick: 3, tickPeriodSec: 1 / 3e6, probe: 'CLK' });
  assert.equal(third.timeNs, 999);
  approx(third.driftNs, 1, 1e-9, 'sub-nanosecond tick period drift is reported, not hidden');
});

/* 0179 ---------------------------------------------------------------- */
test('0179 MCU timer clock produces deterministic virtual ticks (compiler-runtime.ts)', () => {
  const timer = new HardwareTimerState(16_000_000);
  timer.advanceCycles(16_000_000);
  assert.equal(timer.micros(), 1_000_000);
  assert.equal(timer.millis(), 1000);
  timer.advanceCycles(-5);
  timer.advanceCycles(NaN);
  timer.advanceCycles(Infinity);
  assert.equal(timer.totalCycles, 16_000_000, 'invalid cycle counts are ignored');
  const other = new HardwareTimerState(16_000_000);
  for (let i = 0; i < 1_000_000; i++) other.advanceCycles(16);
  assert.equal(other.micros(), 1_000_000);
  assert.equal(other.millis(), 1000);
  assert.equal(other.totalCycles, timer.totalCycles, 'identical tick sequences are identical');
  const slow = new HardwareTimerState(8_000_000);
  slow.advanceCycles(8_000_000);
  assert.equal(slow.millis(), 1000);
  const frac = new HardwareTimerState(16_000_000);
  frac.advanceCycles(15);
  assert.equal(frac.micros(), 0, 'partial microseconds floor');
});

/* 0180 ---------------------------------------------------------------- */
test('0180 virtual clock is exact and independent of wall-clock jitter', () => {
  const clock = new VirtualClock();
  for (let i = 0; i < 1_000_000; i++) clock.advanceSeconds(1e-6);
  assert.equal(clock.nanoseconds, 1_000_000_000);
  assert.equal(clock.seconds, 1, 'exactly 1 s after a million 1 µs ticks');
  let floatSum = 0;
  for (let i = 0; i < 1_000_000; i++) floatSum += 1e-6;
  assert.notEqual(floatSum, 1, 'naive float accumulation drifts');
  clock.reset();
  assert.equal(clock.seconds, 0);
  clock.advanceNs(1500);
  assert.equal(clock.seconds, 1.5e-6);
});

/* 0181 ---------------------------------------------------------------- */
test('0181 watchdog trips on runaway simulation speed and resets cleanly', () => {
  const wd = new SimulationWatchdog({ maxStepsPerWallSecond: 1000 });
  assert.equal(wd.record(100, 10).tripped, true, '10k steps/s > budget');
  wd.reset();
  assert.equal(wd.record(10, 10).tripped, false, '1k steps/s == budget');
  const fresh = new SimulationWatchdog({ maxStepsPerWallSecond: 1000 });
  assert.equal(fresh.record(5, 0).tripped, false, 'no wall time -> cannot trip');
  assert.equal(wd.tripped, false);
  const fast = new SimulationWatchdog({ maxStepsPerWallSecond: 100 });
  const verdict = fast.record(1000, 1);
  assert.equal(verdict.tripped, true);
  assert.match(verdict.reason!, /exceeds budget/);
});

/* 0182 ---------------------------------------------------------------- */
test('0182 pause, single-step, rewind and snapshot restore the simulation state', () => {
  const state = { value: 0 };
  const session = new SimulationSession<{ value: number }>({
    snapshot: () => ({ ...state }),
    restore: (s) => { state.value = s.value; },
    step: () => { state.value += 1; },
    historyLimit: 100
  });
  assert.equal(session.advance(5), 5);
  assert.equal(state.value, 5);
  session.pause();
  assert.equal(session.advance(3), 0, 'no advance while paused');
  assert.equal(state.value, 5);
  assert.equal(session.stepOnce(), true);
  assert.equal(state.value, 6);
  assert.equal(session.rewind(2), 2);
  assert.equal(state.value, 4);
  assert.equal(session.redo(1), 1);
  assert.equal(state.value, 5);
  session.snapshot('five');
  session.resume();
  session.advance(3);
  assert.equal(state.value, 8);
  assert.equal(session.restoreSnapshot('five'), true);
  assert.equal(state.value, 5);
  assert.equal(session.restoreSnapshot('missing'), false);
  assert.deepEqual(session.snapshotLabels(), ['five']);

  const limited = new SimulationSession<number>({ snapshot: () => state.value, restore: (v) => { state.value = v; }, step: () => { state.value += 1; }, historyLimit: 3 });
  limited.advance(10);
  assert.equal(limited.historyDepth().undo, 3);
  assert.equal(limited.rewind(10), 3, 'history is capped');
});

/* 0183 ---------------------------------------------------------------- */
test('0183 topology edit clears capacitor/inductor/filter history and restarts cleanly', () => {
  const st = createTransientState();
  st.timeSec = 1.25;
  st.nodeVoltages.set(1, 5);
  st.capacitorVoltages.set('C1', 3.3);
  st.inductorCurrents.set('L1', 0.02);
  st.filterHistory.set('LP', [1, 2, 3]);
  st.integrationHistory.set('trap', [4, 5]);
  const { state, cleared } = resetTransientAfterTopologyEdit(st);
  assert.equal(cleared.length, 5);
  assert.equal(state.timeSec, 1.25, 'time preserved unless restartTime is requested');
  assert.equal(state.nodeVoltages.size, 0);
  assert.equal(state.capacitorVoltages.size, 0);
  assert.equal(state.inductorCurrents.size, 0);
  assert.equal(state.filterHistory.size, 0);
  assert.equal(state.integrationHistory.size, 0);
  assert.equal(st.capacitorVoltages.get('C1'), 3.3, 'original state is not mutated');
  assert.equal(state.capacitorVoltages.get('C1'), undefined);
  const restarted = resetTransientAfterTopologyEdit(st, { restartTime: true });
  assert.equal(restarted.state.timeSec, 0);
});

/* 0195 ---------------------------------------------------------------- */
test('0195 multi-rate fast/slow loops stay aligned without drift', () => {
  const sched = new MultiRateScheduler(1000, 10);
  let fast = 0, slow = 0;
  for (let i = 0; i < 1000; i++) {
    const tick = sched.advance(1e-3);
    fast += tick.fastTicks;
    slow += tick.slowTicks;
  }
  assert.equal(fast, 1000);
  assert.equal(slow, 10);
  assert.ok(Math.abs(sched.advance(1e-12).driftSec) < 1e-9);

  const odd = new MultiRateScheduler(1000, 7);
  let f = 0, s = 0;
  for (let i = 0; i < 3000; i++) {
    const tick = odd.advance(1 / 3000);
    f += tick.fastTicks;
    s += tick.slowTicks;
  }
  assert.equal(f, 1000, 'fast loop exactly 1 s worth of ticks');
  assert.equal(s, 7, 'slow loop exactly 7 ticks');
  odd.reset();
  assert.equal(odd.advance(1).fastTicks, 1000);
});

/* 0196 ---------------------------------------------------------------- */
test('0196 NaN/Infinity never enter the oscilloscope plot buffers', () => {
  assert.deepEqual(guardPlotValue(NaN), { value: 0, guarded: true, reason: 'nan' });
  assert.deepEqual(guardPlotValue(Infinity), { value: 0, guarded: true, reason: 'infinity' });
  assert.deepEqual(guardPlotValue(-Infinity, -1), { value: -1, guarded: true, reason: 'infinity' });
  assert.deepEqual(guardPlotValue(1e300), { value: 1e300, guarded: false, reason: null }, 'huge finite values pass');
  const s = sanitizePlotSamples([1, NaN, Infinity, 2, -Infinity]);
  assert.deepEqual(s.values, [1, 0, 0, 2, 0]);
  assert.equal(s.guardedCount, 3);

  const fakeState = { plot: [] as number[] };
  assert.equal(SIM.pushPlotSample(fakeState, NaN), false);
  assert.equal(SIM.pushPlotSample(fakeState, Infinity), false);
  assert.equal(fakeState.plot.length, 0);
  assert.equal(SIM.pushPlotSample(fakeState, 1.5), true);
  for (let i = 0; i < 200; i++) SIM.pushPlotSample(fakeState, i);
  assert.equal(fakeState.plot.length, 140, 'plot buffer capped at 140');
  assert.equal(fakeState.plot[fakeState.plot.length - 1], 199);
  assert.ok(fakeState.plot.every((v) => Number.isFinite(v)));
});

/* 0197 ---------------------------------------------------------------- */
test('0197 soak: 1,000,000 timesteps without drift, leak or crash', () => {
  const clock = new VirtualClock();
  const ring = new ScopeRingBuffer(140);
  const tau = 1, h = 1e-6;
  let v = 5;
  let min = Infinity, max = -Infinity;
  const history: number[] = [];
  for (let i = 0; i < 1_000_000; i++) {
    clock.advanceSeconds(h);
    v = (v * (2 * tau - h)) / (2 * tau + h); // exact trapezoidal RC decay
    ring.push(v);
    if (v < min) min = v;
    if (v > max) max = v;
    if (history.length < 2) history.push(v);
  }
  assert.equal(clock.nanoseconds, 1_000_000_000, 'clock exact after 1M steps');
  assert.equal(clock.seconds, 1);
  assert.ok(Number.isFinite(v) && v >= 0, `final value ${v}`);
  assert.ok(Math.abs(v - 5 * Math.exp(-1)) < 1e-5, `drift after 1M steps: ${v} vs ${5 * Math.exp(-1)}`);
  assert.equal(ring.stats().length, 140, 'ring memory bounded');
  assert.ok(min >= 0 && max <= 5);
  assert.equal(history.length, 2, 'no unbounded history');
});

/* 0174 ---------------------------------------------------------------- */
test('0174 delta-cycle cap stops combinational oscillation', () => {
  const inv = settleCombinational([0], (vals) => [1 - (vals[0] ?? 0)], { maxDeltaCycles: 100 });
  assert.equal(inv.stable, false);
  assert.equal(inv.oscillating, true, 'repeated state proves oscillation');
  assert.ok(inv.iterations < inv.cap, 'detected before the cap');
  assert.equal(inv.cap, 100);

  const stable = settleCombinational([0], (vals) => [Math.min(1, (vals[0] ?? 0) + 0.5)], { maxDeltaCycles: 10 });
  assert.equal(stable.stable, true);
  assert.deepEqual(stable.values, [1]);

  const cap = settleCombinational([0], (vals) => [0.5 * ((vals[0] ?? 0) + 1)], { maxDeltaCycles: 3, tolerance: 1e-12 });
  assert.equal(cap.stable, false);
  assert.equal(cap.oscillating, false);
  assert.equal(cap.capHit, true);
  assert.equal(cap.iterations, 3);
});

/* 0190 ---------------------------------------------------------------- */
test('0190 algebraic loops in control blocks are detected and delays break them', () => {
  const loop = detectAlgebraicLoops([
    { id: 'A', inputs: ['x'], outputs: ['y'] },
    { id: 'B', inputs: ['y'], outputs: ['x'] }
  ]);
  assert.equal(loop.hasLoop, true);
  assert.equal(loop.loops.length, 1);
  assert.deepEqual(loop.loops[0], ['x', 'y', 'x']);

  const delayed = detectAlgebraicLoops([
    { id: 'A', inputs: ['x'], outputs: ['y'] },
    { id: 'B', inputs: ['y'], outputs: ['x'], hasDelay: true }
  ]);
  assert.equal(delayed.hasLoop, false);

  const selfLoop = detectAlgebraicLoops([{ id: 'C', inputs: ['q'], outputs: ['q'] }]);
  assert.equal(selfLoop.hasLoop, true);
  assert.deepEqual(selfLoop.loops[0], ['q', 'q']);

  const twoLoops = detectAlgebraicLoops([
    { id: 'A', inputs: ['a'], outputs: ['b'] },
    { id: 'B', inputs: ['b'], outputs: ['a'] },
    { id: 'C', inputs: ['c'], outputs: ['d'] },
    { id: 'D', inputs: ['d'], outputs: ['c'] }
  ]);
  assert.equal(twoLoops.loops.length, 2);

  const acyclic = detectAlgebraicLoops([
    { id: 'A', inputs: ['in'], outputs: ['mid'] },
    { id: 'B', inputs: ['mid'], outputs: ['out'] }
  ]);
  assert.equal(acyclic.hasLoop, false);
});

/* 0194 ---------------------------------------------------------------- */
test('0194 sensor models stay within physical operating ranges', () => {
  assert.equal(SENSOR_PHYSICAL_RANGES.temperatureC?.min, -55);
  assert.equal(SENSOR_PHYSICAL_RANGES.humidityPct?.max, 100);
  const ok = validateSensorReading('temperatureC', 25);
  assert.equal(ok.inRange, true);
  assert.equal(ok.clamped, false);
  const hot = validateSensorReading('temperatureC', 200);
  assert.equal(hot.inRange, false);
  assert.equal(hot.clamped, true);
  assert.equal(hot.value, 150);
  assert.match(hot.note!, /outside physical range/);
  assert.equal(validateSensorReading('humidityPct', -5).value, 0);
  assert.equal(validateSensorReading('humidityPct', 150).value, 100);
  assert.equal(validateSensorReading('lightLux', Infinity).clamped, true);
  assert.match(validateSensorReading('nope', 1).note!, /unknown sensor/);

  for (const us of [-100, 0, 500, 1000, 1500, 2000, 3000]) {
    const r = escPwmToThrottle(us);
    assert.ok(r.throttle01 >= 0 && r.throttle01 <= 1, `throttle ${r.throttle01}`);
    assert.ok(r.rpm >= 0 && r.rpm <= 12000);
  }
  for (const [thr, steer] of [[-1, -1], [0, 0], [1, 1], [-1, 1], [0.5, -0.7]] as Array<[number, number]>) {
    const mix = differentialDriveMix(thr, steer);
    assert.ok(Math.abs(mix.left) <= 1 && Math.abs(mix.right) <= 1, JSON.stringify(mix));
  }
  for (const pct of [-20, 0, 50, 100, 120]) {
    const code = soilMoistureToAdc(pct);
    assert.ok(code >= 0 && code <= 1023, `moisture ${pct} -> ${code}`);
  }
  for (const ppm of [-10, 0, 500, 5000, 1e9]) {
    const volts = gasPpmToVoltage(ppm);
    assert.ok(volts >= 0 && volts <= 5, `gas ${ppm} -> ${volts}`);
  }
  let stroke = 0;
  for (let i = 0; i < 50; i++) {
    stroke = solenoidStrokePosition(stroke, true, 0.25);
    assert.ok(stroke >= 0 && stroke <= 1, `stroke ${stroke}`);
  }
  approx(stroke, 1, 2e-3, 'solenoid settles at full stroke');
});

/* 0189 model */
test('0189 convergence telemetry aggregates iterations, rejected steps, step size and KCL residual', () => {
  const tel = new ConvergenceTelemetry(3);
  tel.record({ iterations: 4, converged: true, rejected: false, stepSec: 1e-6, kclResidual: 1e-12 });
  tel.record({ iterations: 30, converged: false, rejected: true, stepSec: 2e-7, kclResidual: 1e-3 });
  tel.record({ iterations: 3, converged: true, rejected: false, stepSec: 1e-6, kclResidual: 2e-12 });
  tel.record({ iterations: 5, converged: true, rejected: false, stepSec: 5e-7, kclResidual: 1e-9 });
  const s = tel.summary();
  assert.equal(s.solves, 3, 'capacity drops the oldest record');
  assert.equal(s.converged, 2);
  assert.equal(s.failed, 1);
  assert.equal(s.rejectedSteps, 1);
  approx(s.maxIterations, 30, 1e-12, 'oldest record dropped by capacity');
  approx(s.minStepSec, 2e-7, 1e-30);
  approx(s.maxStepSec, 1e-6, 1e-30);
  assert.ok(s.maxKclResidual >= 1e-3);
  const lines = tel.toConsoleLines();
  assert.equal(lines.length, 4);
  assert.match(lines[0] ?? '', /solves=3/);
  const csv = tel.toCsv().split('\n');
  assert.equal(csv[0], 'iterations,converged,rejected,step_s,kcl_residual');
  assert.equal(csv.length, 4);
  assert.deepEqual(tel.recent(2).map((r) => r.iterations), [3, 5]);
  assert.equal(tel.recent(1)[0]?.stepSec, 5e-7);
  tel.reset();
  assert.equal(tel.summary().solves, 0);

  // Console panel model: aggregates, export payload and the newest records for the table.
  const panel = buildConvergencePanel([
    { iterations: 4, converged: true, rejected: false, stepSec: 1e-6, kclResidual: 1e-12 },
    { iterations: 30, converged: false, rejected: true, stepSec: 2e-7, kclResidual: 1e-3 },
    { iterations: 6, converged: true, rejected: false, stepSec: 8e-7, kclResidual: 1e-10 }
  ], { recentLimit: 2 });
  assert.equal(panel.summary.solves, 3);
  assert.equal(panel.summary.rejectedSteps, 1);
  assert.equal(panel.summary.failed, 1);
  assert.match(panel.lines[0] ?? '', /solves=3 .*rejected=1/);
  assert.equal(panel.csv.split('\n').length, 4);
  assert.deepEqual(panel.recent.map((r) => r.iterations), [30, 6], 'newest records kept, oldest first');

  // The Industrial Console renders the telemetry tab fed by solve records.
  const consoleSource = readFileSync(new URL('../src/studio/IndustrialConsole.tsx', import.meta.url), 'utf8');
  for (const needle of ['buildConvergencePanel', 'solveRecords', 'Rejected Steps', 'KCL Residual', 'Export Convergence CSV']) {
    assert.ok(consoleSource.includes(needle), `IndustrialConsole is missing ${needle}`);
  }
});
