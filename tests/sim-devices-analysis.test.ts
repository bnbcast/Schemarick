import test from 'node:test';
import assert from 'node:assert/strict';
import {
  capacitorImpedance,
  capacitorEffectiveFarad,
  thermalNoiseDensityVPerSqrtHz,
  thermalNoiseDensityAPerSqrtHz,
  shotNoiseDensityAPerSqrtHz,
  integratedNoiseRms,
  checkSoa,
  SoaMonitor,
  OpAmpModel,
  opAmpClosedLoopBandwidth,
  opAmpFullPowerBandwidth,
  classifyBjtRegion,
  bjtCurrents,
  classifyMosfetRegion,
  parseSpiceNumber,
  parseSpiceModelLine,
  validateSpiceModel,
  parseSubcktHeader,
  validateSubcktDefinition,
  DEFAULT_BJT,
  DEFAULT_MOSFET
} from '../src/studio/sim-devices.ts';
import {
  acSweep,
  unwrapPhaseDeg,
  bodeMargins,
  fftSpectrum,
  coherentSamplingWarning,
  monteCarloSweep,
  defaultCorners,
  cornerAnalysis,
  integratePower,
  mosfetLevel1Id
} from '../src/studio/sim-analysis.ts';

function approx(actual: number, expected: number, tol: number, msg = ''): void {
  assert.ok(Math.abs(actual - expected) <= tol, `${msg} expected ${expected} ± ${tol}, got ${actual}`);
}

/* 0166 ---------------------------------------------------------------- */
test('0166 ESR/ESL parasitics match the complex impedance model and self-resonance', () => {
  const c = 100e-6, esr = 0.01, esl = 1e-9;
  const srf = 1 / (2 * Math.PI * Math.sqrt(esl * c));
  const low = capacitorImpedance(1000, c, { esrOhm: esr, eslHenry: esl });
  approx(low.magnitude, 1 / (2 * Math.PI * 1000 * c), 0.05, 'capacitive at 1 kHz');
  approx(low.selfResonantHz, srf, 1e-3, 'SRF');
  const atSrf = capacitorImpedance(srf, c, { esrOhm: esr, eslHenry: esl });
  approx(atSrf.magnitude, esr, 1e-6, 'purely resistive at SRF');
  const high = capacitorImpedance(10e6, c, { esrOhm: esr, eslHenry: esl });
  approx(high.magnitude, 2 * Math.PI * 10e6 * esl, 1e-3, 'inductive at 10 MHz');
  approx(capacitorEffectiveFarad(1000, c, { esrOhm: esr, eslHenry: esl }), c, 1e-9, 'effective C below SRF');
  assert.equal(capacitorImpedance(0, c, { esrOhm: esr }).magnitude, Infinity);
});

/* 0167 ---------------------------------------------------------------- */
test('0167 thermal and shot noise densities match 4kTR and 2qI', () => {
  const k = 1.380649e-23, q = 1.602176634e-19, T = 300;
  const vn = thermalNoiseDensityVPerSqrtHz(1000, T);
  approx(vn, Math.sqrt(4 * k * T * 1000), 1e-15, '4kTR');
  approx(vn, 4.07e-9, 0.02e-9, 'textbook 1 kΩ @ 300 K');
  approx(thermalNoiseDensityVPerSqrtHz(4000, T), 2 * vn, 1e-15, '√R scaling');
  approx(thermalNoiseDensityAPerSqrtHz(1000, T), vn / 1000, 1e-18);
  const inoise = shotNoiseDensityAPerSqrtHz(1e-3);
  approx(inoise, Math.sqrt(2 * q * 1e-3), 1e-15, '2qI');
  approx(shotNoiseDensityAPerSqrtHz(4e-3), 2 * inoise, 1e-15, '√I scaling');
  approx(shotNoiseDensityAPerSqrtHz(-1e-3), inoise, 1e-18, 'absolute current');
  approx(integratedNoiseRms(vn, 1e6), vn * 1000, 1e-18, '√BW');
});

/* 0170 ---------------------------------------------------------------- */
test('0170 SOA flags voltage, current, power and junction temperature live', () => {
  const ratings = { maxVoltageV: 20, maxCurrentA: 1, maxPowerW: 1, maxJunctionC: 125, thetaJaCPerW: 100 };
  const hot = checkSoa({ voltageV: 15, currentA: 0.5, ambientC: 25 }, ratings);
  assert.equal(hot.power, true);
  assert.equal(hot.temperature, true);
  assert.equal(hot.voltage, false);
  assert.equal(hot.current, false);
  assert.equal(hot.any, true);
  assert.ok(hot.messages.some((m) => /power/.test(m)));
  assert.ok(hot.messages.some((m) => /junction/.test(m)));

  const all = checkSoa({ voltageV: -25, currentA: 2, ambientC: 25 }, ratings);
  assert.equal(all.voltage, true);
  assert.equal(all.current, true);
  assert.equal(all.power, true);
  assert.equal(all.temperature, true);

  const fine = checkSoa({ voltageV: 5, currentA: 0.1, ambientC: 25 }, ratings);
  assert.equal(fine.any, false);

  const monitor = new SoaMonitor(ratings);
  monitor.update({ voltageV: 15, currentA: 0.5 });
  const second = monitor.update({ voltageV: 19, currentA: 0.9 });
  assert.equal(monitor.violations, 2);
  assert.equal(second.any, true);
  assert.ok(monitor.worst && monitor.worst.powerW >= 1);
  monitor.reset();
  assert.equal(monitor.violations, 0);
});

/* 0171 ---------------------------------------------------------------- */
test('0171 op-amp clamps to rails, slews, offsets and rolls off at GBW', () => {
  const op = new OpAmpModel({ gain: 1e5, gbwHz: 1e6, slewVPerUs: 0.5, offsetV: 0, vPosRail: 5, vNegRail: 0, headroomV: 0.05 });
  approx(op.acGain(0), 1e5, 1e-6);
  approx(op.acGain(1e6), 1, 1e-3, 'unity at GBW');
  approx(op.acGain(10), 1e5 / Math.SQRT2, 1, 'pole at GBW/gain');
  // small-signal DC: 1 µV × 1e5 = 0.1 V
  for (let i = 0; i < 5000; i++) op.step(1e-6, 0, 1e-4);
  approx(op.out, 0.1, 1e-3, 'linear gain');

  const clip = new OpAmpModel({ gain: 1e5, gbwHz: 1e6, slewVPerUs: 1e9, vPosRail: 5, vNegRail: 0, headroomV: 0.05 });
  for (let i = 0; i < 5000; i++) clip.step(1e-3, 0, 1e-4);
  approx(clip.out, 4.95, 1e-9, 'positive rail clip');
  for (let i = 0; i < 5000; i++) clip.step(-1e-3, 0, 1e-4);
  approx(clip.out, 0.05, 1e-9, 'negative rail clip');

  const offset = new OpAmpModel({ gain: 1e3, gbwHz: 1e6, slewVPerUs: 1e9, offsetV: 1e-3, vPosRail: 5, vNegRail: 0, headroomV: 0.05 });
  for (let i = 0; i < 5000; i++) offset.step(0, 0, 1e-4);
  approx(offset.out, 1, 1e-3, 'offset amplified by gain');

  const slew = new OpAmpModel({ gain: 1e5, gbwHz: 1e6, slewVPerUs: 1e-4, vPosRail: 5, vNegRail: 0, headroomV: 0.05 });
  const first = slew.step(1e-3, 0, 1e-3);
  assert.equal(first.slewing, true);
  approx(first.out, 0.1, 1e-9, 'slew rate 0.0001 V/µs × 1 ms = 0.1 V');

  approx(opAmpClosedLoopBandwidth(1e6, 10), 1e5, 1e-6);
  approx(opAmpFullPowerBandwidth(1, 0.5), 0.5e6 / (2 * Math.PI), 1e-6);
});

/* 0172 ---------------------------------------------------------------- */
test('0172 BJT/MOSFET regions match analytical Ebers-Moll and square-law operating points', () => {
  assert.equal(classifyBjtRegion(0.2, -5, DEFAULT_BJT), 'cutoff');
  assert.equal(classifyBjtRegion(0.65, -5, DEFAULT_BJT), 'forward-active');
  assert.equal(classifyBjtRegion(0.7, 0.6, DEFAULT_BJT), 'saturation');
  assert.equal(classifyBjtRegion(-5, 0.65, DEFAULT_BJT), 'reverse-active');
  assert.equal(classifyBjtRegion(0.65, -45, DEFAULT_BJT), 'breakdown');
  const pnp = { ...DEFAULT_BJT, npn: false };
  assert.equal(classifyBjtRegion(-0.65, 5, pnp), 'forward-active');

  const cur = bjtCurrents(0.65, -5, DEFAULT_BJT);
  assert.ok(cur.ic > 0 && cur.ib > 0 && cur.ie < 0, JSON.stringify(cur));
  approx(cur.ic + cur.ib + cur.ie, 0, 1e-18, 'KCL at the BJT');
  assert.ok(cur.ic > 50 * cur.ib, 'forward beta');

  assert.equal(classifyMosfetRegion(1.0, 1.0, DEFAULT_MOSFET), 'cutoff');
  assert.equal(classifyMosfetRegion(2.5, 0.2, DEFAULT_MOSFET), 'triode');
  assert.equal(classifyMosfetRegion(2.5, 2.0, DEFAULT_MOSFET), 'saturation');
  assert.equal(classifyMosfetRegion(2.5, 25, DEFAULT_MOSFET), 'breakdown');
  const pmos = { ...DEFAULT_MOSFET, pmos: true, vth: 0.8 };
  assert.equal(classifyMosfetRegion(-2.5, -2.0, pmos), 'saturation');
  for (const [vgs, vds] of [[2.5, 0.2], [2.5, 2.0], [1.0, 1.0]] as Array<[number, number]>) {
    const model = mosfetLevel1Id(vgs, vds, DEFAULT_MOSFET.vth, DEFAULT_MOSFET.kp, DEFAULT_MOSFET.lambda);
    assert.equal(classifyMosfetRegion(vgs, vds, DEFAULT_MOSFET), model.region, `region ${vgs}/${vds}`);
  }
});

/* 0185 ---------------------------------------------------------------- */
test('0185 .model/.subckt parameters are parsed and bounds-validated before stamping', () => {
  approx(parseSpiceNumber('1k')!, 1000, 1e-12);
  approx(parseSpiceNumber('2.5n')!, 2.5e-9, 1e-24);
  approx(parseSpiceNumber('10meg')!, 1e7, 1e-6);
  approx(parseSpiceNumber('4u7')!, 4.7e-6, 1e-18);
  approx(parseSpiceNumber('2m')!, 2e-3, 1e-18);
  assert.equal(parseSpiceNumber('abc'), null);

  const parsed = parseSpiceModelLine('.model D1N4148 D(Is=2.5n N=1.75 Cjo=4p)');
  assert.ok(parsed);
  assert.equal(parsed!.name, 'D1N4148');
  assert.equal(parsed!.type, 'D');
  approx(parsed!.params.is as number, 2.5e-9, 1e-24);
  const valid = validateSpiceModel(parsed!);
  assert.equal(valid.ok, true);
  assert.deepEqual(valid.errors, []);

  const bad = validateSpiceModel({ name: 'X', type: 'D', params: { n: 25, is: 1e-12 } });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => /"n"/.test(e)));
  const unknown = validateSpiceModel({ name: 'X', type: 'D', params: { frobnicate: 1 } });
  assert.equal(unknown.ok, true);
  assert.ok(unknown.warnings.some((w) => /unknown model parameter/.test(w)));
  const nonNumeric = validateSpiceModel({ name: 'X', type: 'D', params: { bf: 'abc' } });
  assert.equal(nonNumeric.ok, false);

  const header = parseSubcktHeader('.subckt divider in out gnd gain=2');
  assert.ok(header);
  assert.deepEqual(header!.pins, ['in', 'out', 'gnd']);
  assert.equal(header!.params.gain, '2');
  assert.equal(validateSubcktDefinition('divider', ['in', 'out', 'gnd'], ['R1 in out 1k', '.ends divider']).ok, true);
  assert.equal(validateSubcktDefinition('divider', ['in', 'in'], ['.ends']).ok, false);
  assert.equal(validateSubcktDefinition('divider', ['in'], ['X1 in out divider', '.ends']).ok, false);
  assert.equal(validateSubcktDefinition('divider', ['in'], ['R1 in out 1k']).ok, false);
});

/* 0160 ---------------------------------------------------------------- */
test('0160 AC sweep guards DC, unwraps phase and scales dB', () => {
  const r = 1000, c = 1e-6, fc = 1 / (2 * Math.PI * r * c);
  const lowpass = (f: number) => {
    const w = 2 * Math.PI * f * r * c;
    const den = 1 + w * w;
    return { re: 1 / den, im: -w / den };
  };
  const pts = acSweep([0, 10, fc, 1e4, 1e6], lowpass);
  approx(pts[0]?.magDb ?? NaN, 0, 1e-12, 'DC gain 1 (0 dB)');
  assert.equal(pts[0]?.phaseDeg, 0);
  assert.equal(pts[0]?.guard, false, 'healthy DC point is not flagged');
  approx(pts[2]?.magDb ?? NaN, -3.0103, 1e-3, '−3 dB at fc');
  approx(pts[2]?.phaseDeg ?? NaN, -45, 1e-9, '−45° at fc');

  const highpass = (f: number) => {
    const w = 2 * Math.PI * f * r * c;
    const den = 1 + w * w;
    return { re: w * w / den, im: w / den };
  };
  const hp0 = acSweep([0], highpass)[0];
  assert.ok(hp0);
  assert.equal(hp0.guard, true, '0 Hz high-pass is guarded');
  assert.equal(hp0.phaseDeg, 0);
  assert.ok(Number.isFinite(hp0.magDb));
  assert.equal(hp0.magDb, -400);

  const nan = acSweep([100], () => ({ re: NaN, im: 0 }))[0];
  assert.ok(nan);
  assert.equal(nan.guard, true);
  assert.equal(nan.magDb, -400);
  assert.ok(Number.isFinite(nan.phaseDeg));

  assert.deepEqual(unwrapPhaseDeg([170, -170, -150]), [170, 190, 210]);
  assert.deepEqual(unwrapPhaseDeg([-170, 170, 150]), [-170, -190, -210]);
  const wrapped = acSweep([10, 100, 1000], (f) => {
    const w = 2 * Math.PI * f * r * c;
    const den = 1 + w * w;
    return { re: 1 / den, im: -w / den };
  });
  for (let i = 1; i < wrapped.length; i++) assert.ok(Math.abs((wrapped[i]?.phaseDeg ?? NaN) - (wrapped[i - 1]?.phaseDeg ?? NaN)) < 180);
});

/* 0161 ---------------------------------------------------------------- */
test('0161 FFT windows, DC removal and coherent sampling warnings', () => {
  const N = 8;
  const sine = Array.from({ length: N }, (_, n) => Math.sin((2 * Math.PI * n) / N));
  const rect = fftSpectrum(sine);
  approx(rect.magnitude[1] ?? NaN, 1, 1e-12, 'bin-centred sine amplitude');
  assert.ok(rect.magnitude.filter((m, k) => k !== 1).every((m) => m < 1e-12), 'no leakage when coherent');
  assert.equal(rect.bins, N);

  const dc = fftSpectrum([2, 2, 2, 2, 2, 2, 2, 2]);
  approx(dc.magnitude[0] ?? NaN, 2, 1e-12);
  const noDc = fftSpectrum([2, 2, 2, 2, 2, 2, 2, 2], { removeDc: true });
  assert.ok(noDc.magnitude.every((m) => m < 1e-12), 'DC removed');
  assert.equal(noDc.dcRemoved, true);

  const hann = fftSpectrum(sine, { window: 'hann' });
  assert.equal(hann.window, 'hann');
  assert.ok(hann.coherentGain > 0 && hann.coherentGain < 1);

  // Non-coherent tone: windowing must reduce energy outside the main lobe.
  const leaky = Array.from({ length: 64 }, (_, n) => Math.sin((2 * Math.PI * 9.5 * n) / 64));
  const outside = (mags: number[], excluded: Set<number>) => mags.reduce((sum, m, k) => (excluded.has(k) ? sum : sum + m * m), 0);
  const narrow = new Set([9, 10]);
  const wide = new Set([7, 8, 9, 10, 11, 12]);
  const rectLeak = outside(fftSpectrum(leaky).magnitude, narrow);
  const hannLeak = outside(fftSpectrum(leaky, { window: 'hann' }).magnitude, narrow);
  const hammingLeak = outside(fftSpectrum(leaky, { window: 'hamming' }).magnitude, narrow);
  assert.ok(hannLeak < rectLeak, `hann ${hannLeak} < rect ${rectLeak}`);
  assert.ok(hammingLeak < rectLeak);
  const blackmanFar = outside(fftSpectrum(leaky, { window: 'blackman' }).magnitude, wide);
  const hannFar = outside(fftSpectrum(leaky, { window: 'hann' }).magnitude, wide);
  assert.ok(blackmanFar < hannFar, `blackman far sidelobes ${blackmanFar} < hann ${hannFar}`);

  const coh = coherentSamplingWarning(1024, 100, 1024);
  assert.equal(coh.coherent, true);
  assert.equal(coh.nearestBin, 100);
  assert.equal(coh.warning, null);
  const non = coherentSamplingWarning(1024, 100.5, 1024);
  assert.equal(non.coherent, false);
  assert.match(non.warning!, /leakage/);

  assert.throws(() => fftSpectrum([1, 2, 3]), /power of two/);
});

/* 0168 ---------------------------------------------------------------- */
test('0168 Monte Carlo sweeps are deterministic and bounded for 1/5/10% tolerances', () => {
  const run = (seed: number, tolerancePct: number, distribution: 'uniform' | 'gaussian' = 'uniform') =>
    monteCarloSweep(100, (v) => 2 * v, { samples: 500, tolerancePct, distribution, seed });
  for (const tol of [1, 5, 10]) {
    const a = run(7, tol);
    const b = run(7, tol);
    assert.deepEqual(a.values, b.values, `seed reproducibility at ${tol}%`);
    assert.equal(a.seed, 7);
    const lo = 200 * (1 - tol / 100), hi = 200 * (1 + tol / 100);
    assert.ok(a.values.every((v) => v >= lo - 1e-9 && v <= hi + 1e-9), `${tol}% bounds`);
    assert.ok(a.max > a.min, 'spread exists');
    assert.ok(Math.abs(a.mean - 200) < 2, 'mean near nominal');
  }
  assert.notDeepEqual(run(7, 5).values, run(8, 5).values, 'different seed changes the draw');
  const gauss = run(7, 5, 'gaussian');
  assert.equal(gauss.distribution, 'gaussian');
  assert.notDeepEqual(gauss.values, run(7, 5, 'uniform').values);
  assert.ok(gauss.values.every((v) => v >= 190 - 1e-9 && v <= 210 + 1e-9), 'gaussian truncated at tolerance');
});

/* 0169 ---------------------------------------------------------------- */
test('0169 corner analysis sweeps temperature, supply and tolerance bounds', () => {
  const corners = defaultCorners({ supplyV: 5, tolerancePct: 5, temperatureC: 25 });
  assert.equal(corners.length, 5);
  assert.equal(corners[0]?.name, 'typical');
  assert.equal(corners[0]?.tolerancePct, 0);
  const report = cornerAnalysis(corners, (c) => c.supplyV * (1 + c.tolerancePct / 100) * (1 + (c.temperatureC - 25) * 2e-3));
  assert.equal(report.results.length, 5);
  assert.equal(report.results.filter((r) => r.isMin).length, 1);
  assert.equal(report.results.filter((r) => r.isMax).length, 1);
  assert.ok(report.max.result >= report.min.result);
  assert.ok(report.spreadPct > 0);
  // Deterministic order and values.
  const again = cornerAnalysis(corners, (c) => c.supplyV * (1 + c.tolerancePct / 100) * (1 + (c.temperatureC - 25) * 2e-3));
  assert.deepEqual(again.results.map((r) => r.result), report.results.map((r) => r.result));
});

/* 0188 ---------------------------------------------------------------- */
test('0188 power integration: average, RMS, peak and energy over complete cycles', () => {
  const f = 50, T = 1 / f, vp = 10, ip = 2, n = 4001;
  const inPhase = Array.from({ length: n }, (_, i) => {
    const t = (2 * T * i) / (n - 1);
    return { t, v: vp * Math.sin(2 * Math.PI * f * t), i: ip * Math.sin(2 * Math.PI * f * t) };
  });
  const p = integratePower(inPhase);
  approx(p.averageW, (vp * ip) / 2, 1e-4, 'Pavg');
  approx(p.rmsV, vp / Math.SQRT2, 1e-4, 'Vrms');
  approx(p.rmsI, ip / Math.SQRT2, 1e-4, 'Irms');
  approx(p.powerFactor, 1, 1e-4);
  assert.ok(p.peakW <= vp * ip + 1e-9 && p.peakW > (vp * ip) * 0.999, `peak ${p.peakW}`);
  approx(p.energyJ, ((vp * ip) / 2) * 2 * T, 1e-5, 'energy over 2 cycles');
  assert.equal(p.periodic, true);

  const shifted = Array.from({ length: n }, (_, i) => {
    const t = (2 * T * i) / (n - 1);
    return { t, v: vp * Math.sin(2 * Math.PI * f * t), i: ip * Math.sin(2 * Math.PI * f * t - Math.PI / 3) };
  });
  const ps = integratePower(shifted);
  approx(ps.powerFactor, 0.5, 1e-4, 'cos 60°');
  approx(ps.averageW, 5, 1e-4);

  const ramp = integratePower([{ t: 0, v: 0, i: 1 }, { t: 1, v: 1, i: 1 }]);
  assert.equal(ramp.periodic, false);
  approx(ramp.averageW, 0.5, 1e-12);
});

/* 0192 ---------------------------------------------------------------- */
test('0192 Bode gain/phase margins on RC and synthetic loop responses', () => {
  const r = 1000, c = 1e-6;
  const freqs = Array.from({ length: 401 }, (_, i) => Math.pow(10, (4 * i) / 400)); // 1 Hz .. 10 kHz
  const rc = acSweep(freqs, (f) => {
    const w = 2 * Math.PI * f * r * c;
    const den = 1 + w * w;
    return { re: 10 / den, im: (-10 * w) / den }; // loop gain 10/(1+jw)
  });
  const m = bodeMargins(rc);
  assert.ok(m.gainCrossoverHz != null);
  approx(m.phaseMarginDeg!, 180 - (Math.atan(Math.sqrt(99)) * 180) / Math.PI, 1, 'RC loop phase margin');
  assert.equal(m.gainMarginDb, null, 'first-order phase never reaches −180°');
  assert.equal(m.stable, true);

  const synthetic = [
    { freqHz: 10, mag: 10, magDb: 20, phaseDeg: -90, guard: false },
    { freqHz: 100, mag: 1, magDb: 0, phaseDeg: -135, guard: false },
    { freqHz: 1000, mag: 0.1, magDb: -20, phaseDeg: -180, guard: false },
    { freqHz: 10000, mag: 0.01, magDb: -40, phaseDeg: -225, guard: false }
  ];
  const sm = bodeMargins(synthetic);
  approx(sm.gainCrossoverHz!, 100, 1e-9);
  approx(sm.phaseMarginDeg!, 45, 1e-9);
  approx(sm.phaseCrossoverHz!, 1000, 1e-9);
  approx(sm.gainMarginDb!, 20, 1e-9);
  assert.equal(sm.stable, true);

  const unstable = synthetic.map((p) => ({ ...p, magDb: p.magDb + 30, mag: p.mag * Math.pow(10, 1.5) }));
  const um = bodeMargins(unstable);
  assert.ok(um.gainMarginDb != null && um.gainMarginDb < 0, `gain margin ${um.gainMarginDb}`);
  assert.equal(um.stable, false);

  const empty = bodeMargins([]);
  assert.equal(empty.gainCrossoverHz, null);
  assert.equal(empty.stable, null);
});
