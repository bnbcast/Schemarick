import test from 'node:test';
import assert from 'node:assert/strict';
import {
  copperThicknessFromOz,
  copperOzFromThickness,
  effectiveWidthMm,
  effectiveErMicrostrip,
  erAtFrequency,
  effectiveErWithSolderMask,
  microstripImpedanceIpc2141Ohm,
  microstripImpedanceWaddellOhm,
  striplineImpedanceIpc2141Ohm,
  striplineImpedanceWaddellOhm,
  crossCheckMicrostripImpedance,
  crossCheckStriplineImpedance,
  edgeCoupledMicrostripDiffOhm,
  edgeCoupledStriplineDiffOhm,
  solveCoupledMicrostripDiffImpedance,
  validateEdgeCoupledDiffImpedance,
  propagationDelayPsPerMm,
  SPEED_OF_LIGHT_MM_PER_PS
} from '../src/studio/pcb-si-impedance.ts';
import { computeMicrostripImpedance } from '../src/studio/industrial-engine.ts';

/* 0317: microstrip/stripline impedance equations validated against IPC-2141 / Waddell reference values. */
test('0317 microstrip & stripline impedance cross-check IPC-2141 vs Waddell within documented tolerance', () => {
  // A typical 50 Ω FR-4 microstrip: 0.35 mm trace over 0.21 mm dielectric.
  const ipc = microstripImpedanceIpc2141Ohm(0.35, 0.21, 0.035, 4.3);
  const waddell = microstripImpedanceWaddellOhm(0.35, 0.21, 0.035, 4.3);
  assert.ok(ipc > 40 && ipc < 65, `IPC-2141 microstrip ${ipc} Ω should be near the 50 Ω reference`);
  assert.ok(waddell > 40 && waddell < 70, `Waddell microstrip ${waddell} Ω should be near the 50 Ω reference`);
  const zc = crossCheckMicrostripImpedance(0.35, 0.21, 0.035, 4.3, 20);
  assert.equal(zc.kind, 'microstrip');
  assert.ok(zc.deltaPct < 20, `documented accuracy exceeded: ${zc.deltaPct}%`);
  assert.equal(zc.withinTolerance, true);
  assert.equal(zc.referenceModel, 'waddell');

  // Monotonicity: widening the trace lowers impedance in both models.
  assert.ok(microstripImpedanceIpc2141Ohm(0.6, 0.21) < ipc);
  assert.ok(microstripImpedanceWaddellOhm(0.6, 0.21) < waddell);

  // Stripline: 0.11 mm trace in a 0.4 mm plane pair is a ~50 Ω line.
  const slIpc = striplineImpedanceIpc2141Ohm(0.11, 0.4, 0.035, 4.3);
  const slWad = striplineImpedanceWaddellOhm(0.11, 0.4, 0.035, 4.3);
  assert.ok(slIpc > 35 && slIpc < 75, `IPC stripline ${slIpc} Ω`);
  assert.ok(slWad > 35 && slWad < 75, `Waddell stripline ${slWad} Ω`);
  const sc = crossCheckStriplineImpedance(0.11, 0.4, 0.035, 4.3, 20);
  assert.equal(sc.kind, 'stripline');
  assert.equal(sc.withinTolerance, true, `stripline delta ${sc.deltaPct}% > 20%`);

  // The existing industrial-engine microstrip helper matches the IPC-2141 reference.
  const ie = computeMicrostripImpedance({ traceWidthMm: 0.35, dielectricHeightMm: 0.21, relativePermittivity: 4.3 });
  assert.ok(Math.abs(ie.z0Ohm - ipc) < 0.2, `industrial-engine ${ie.z0Ohm} Ω vs IPC-2141 ${ipc} Ω`);
  assert.ok(Math.abs(ie.z0Ohm - waddell) / waddell < 0.2, 'industrial-engine within Waddell documented accuracy');
  assert.ok(ie.zDiffOhm > ie.z0Ohm);
  assert.ok(ie.propDelayPsPerMm > 4 && ie.propDelayPsPerMm < 10);
});

/* 0318: edge-coupled differential impedance validated against an independent field solver. */
test('0318 edge-coupled differential impedance matches an independent 2-D field solver within documented accuracy', () => {
  const analytic = edgeCoupledMicrostripDiffOhm(0.25, 0.2, 0.2, 0.035, 4.4);
  const solver = solveCoupledMicrostripDiffImpedance({ widthMm: 0.25, gapMm: 0.2, heightMm: 0.2, er: 4.4, gridX: 121, gridY: 61, maxIterations: 3500 });
  assert.ok(solver.zDiffOhm > 20 && solver.zDiffOhm < 400, `solver Zdiff ${solver.zDiffOhm} Ω`);
  assert.ok(solver.cOddPfPerM > 0);
  assert.ok(solver.cOddAirPfPerM > 0 && solver.cOddAirPfPerM < solver.cOddPfPerM);
  const v = validateEdgeCoupledDiffImpedance(0.25, 0.2, 0.2, { er: 4.4, tolerancePct: 25, gridX: 121, gridY: 61, maxIterations: 3500 });
  assert.ok(v.deltaPct <= 25, `analytic ${v.analyticOhm} Ω vs solver ${v.fieldSolverOhm} Ω (${v.deltaPct}%)`);
  assert.equal(v.withinDocumentedAccuracy, true);
  // Larger gap → higher differential impedance.
  assert.ok(edgeCoupledMicrostripDiffOhm(0.25, 0.4, 0.2) > analytic);
  assert.ok(edgeCoupledStriplineDiffOhm(0.2, 0.2, 0.4) > 10);
});

/* 0319: copper thickness, solder mask and εr dispersion corrections. */
test('0319 SI estimates account for copper thickness, solder mask and εr dispersion', () => {
  assert.ok(Math.abs(copperThicknessFromOz(1) - 0.0348) < 1e-6);
  assert.ok(Math.abs(copperOzFromThickness(0.0348) - 1) < 1e-6);
  assert.ok(copperThicknessFromOz(2) > copperThicknessFromOz(1));
  // Effective width grows with copper thickness.
  assert.ok(effectiveWidthMm(0.25, 0.07, 0.2) > effectiveWidthMm(0.25, 0.035, 0.2));
  // Dispersion: εr falls above the anchor frequency and never below the floor.
  assert.equal(erAtFrequency(4.4, 1), 4.4);
  assert.ok(erAtFrequency(4.4, 10) < 4.4);
  assert.ok(erAtFrequency(4.4, 100) < erAtFrequency(4.4, 10));
  assert.ok(erAtFrequency(4.4, 1e6) >= 1);
  // Solder mask raises effective εr; zero thickness is a no-op.
  assert.equal(effectiveErWithSolderMask(4.4, 0, 0.2), 4.4);
  assert.ok(effectiveErWithSolderMask(4.4, 0.03, 0.2) > 4.4);
  assert.ok(effectiveErWithSolderMask(4.4, 0.06, 0.2) > effectiveErWithSolderMask(4.4, 0.03, 0.2));
  assert.ok(effectiveErMicrostrip(0.25, 0.2, 4.4) > 1 && effectiveErMicrostrip(0.25, 0.2, 4.4) < 4.4);
});

/* 0330: propagation delay in ps/mm per layer using effective εr for outer/inner layers. */
test('0330 propagation delay ps/mm per layer for outer and inner layers', () => {
  const outer = propagationDelayPsPerMm('outer', 4.4, { widthMm: 0.25, heightMm: 0.2 });
  const inner = propagationDelayPsPerMm('inner', 4.4);
  assert.ok(outer.delayPsPerMm > 4 && outer.delayPsPerMm < 7, `outer ${outer.delayPsPerMm} ps/mm`);
  assert.ok(inner.delayPsPerMm > outer.delayPsPerMm, 'stripline (fully embedded) is slower than microstrip');
  assert.ok(Math.abs(inner.delayPsPerMm - Math.sqrt(4.4) / SPEED_OF_LIGHT_MM_PER_PS) < 0.01);
  assert.ok(Math.abs(outer.delayPsPerMm - Math.sqrt(outer.effectiveEr) / SPEED_OF_LIGHT_MM_PER_PS) < 0.01);
  // Higher εr → slower propagation.
  assert.ok(propagationDelayPsPerMm('inner', 6).delayPsPerMm > inner.delayPsPerMm);
  // Non-finite input is neutralised.
  assert.ok(Number.isFinite(propagationDelayPsPerMm('inner', Number.NaN).delayPsPerMm));
});
