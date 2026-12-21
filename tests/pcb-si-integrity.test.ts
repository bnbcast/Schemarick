import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findAcidTraps,
  detectReferencePlaneDiscontinuities,
  recommendStitchingVias,
  estimateCrosstalk,
  planTraceTaper,
  checkStubLengths,
  dcIrDrop,
  planeIrDrop,
  currentDensityHotspots,
  traceLoopInductanceNh,
  viaLoopInductanceNh,
  decouplingLoopInductanceNh,
  planGuardRing,
  creepageRequirementMm,
  boardEdgeEmiWarnings,
  pointToSegmentDistance,
  segmentToSegmentDistance
} from '../src/studio/pcb-si-integrity.ts';

function at<T>(items: readonly T[] | undefined, index: number): T {
  const item = items?.[index];
  assert.ok(item !== undefined, `expected item ${index}`);
  return item;
}

/* 0341: acute-angle trace junctions (<90° inside angle) flagged as acid traps. */
test('0341 acute-angle copper corners are flagged as acid traps', () => {
  assert.deepEqual(findAcidTraps([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 5 }]), []);
  assert.deepEqual(findAcidTraps([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0 }]), []);
  const moderate = findAcidTraps([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 4.5, y: 2 }]);
  assert.equal(moderate.length, 1);
  assert.equal(at(moderate, 0).severity, 'warn');
  assert.ok(at(moderate, 0).interiorAngleDeg < 90 && at(moderate, 0).interiorAngleDeg > 60);
  const critical = findAcidTraps([{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 0.2, y: 0.2 }]);
  assert.equal(critical.length, 1);
  assert.equal(at(critical, 0).severity, 'critical');
  assert.match(at(critical, 0).message, /etchant/);
});

/* 0320: reference-plane discontinuities (traces crossing plane splits) are detected. */
test('0320 trace over a reference-plane split and reference change are detected', () => {
  const trace = { id: 'T1', netId: 'SIG', layer: 'F.Cu', points: [{ x: 1, y: 2 }, { x: 11, y: 2 }] };
  const plane = { layer: 'In1.Cu', netId: 'GND', rects: [{ x: 0, y: 0, w: 8, h: 10 }] };
  const warnings = detectReferencePlaneDiscontinuities([trace], [plane], [], { 'F.Cu': 'In1.Cu' }, { sampleStepMm: 0.25 });
  assert.equal(warnings.length, 1);
  assert.equal(at(warnings, 0).kind, 'split-crossing');
  assert.ok(at(warnings, 0).lengthMm > 2 && at(warnings, 0).lengthMm < 3.5, `split length ${at(warnings, 0).lengthMm}`);

  // Layer transition between reference planes with no stitching via.
  const fullPlaneA = { layer: 'In1.Cu', netId: 'GND', rects: [{ x: 0, y: 0, w: 20, h: 10 }] };
  const fullPlaneB = { layer: 'In2.Cu', netId: 'PWR', rects: [{ x: 0, y: 0, w: 20, h: 10 }] };
  const traces = [
    { id: 'T2', netId: 'HS', layer: 'F.Cu', points: [{ x: 1, y: 5 }, { x: 10, y: 5 }] },
    { id: 'T3', netId: 'HS', layer: 'B.Cu', points: [{ x: 10, y: 5 }, { x: 15, y: 5 }] }
  ];
  const vias = [{ x: 10, y: 5, netId: 'HS', fromLayer: 'F.Cu', toLayer: 'B.Cu' }];
  const map = { 'F.Cu': 'In1.Cu', 'B.Cu': 'In2.Cu' };
  const refWarnings = detectReferencePlaneDiscontinuities(traces, [fullPlaneA, fullPlaneB], vias, map);
  assert.ok(refWarnings.some((w) => w.kind === 'reference-change'));
  const stitchedWarnings = detectReferencePlaneDiscontinuities(
    traces,
    [fullPlaneA, fullPlaneB],
    [...vias, { x: 10.5, y: 5, netId: 'GND', fromLayer: 'F.Cu', toLayer: 'B.Cu' }],
    map
  );
  assert.equal(stitchedWarnings.some((w) => w.kind === 'reference-change'), false);
});

/* 0321: stitching-via recommendations near high-speed layer transitions. */
test('0321 stitching vias are recommended at λ/20 spacing around layer transitions', () => {
  const plan = recommendStitchingVias({ x: 10, y: 10, fromLayer: 'F.Cu', toLayer: 'In1.Cu' }, { frequencyGhz: 1, er: 4.4 });
  assert.ok(plan.vias.length >= 4);
  assert.ok(plan.requiredSpacingMm <= 3);
  for (const v of plan.vias) {
    const d = Math.hypot(v.x - 10, v.y - 10);
    assert.ok(Math.abs(d - plan.ringRadiusMm) < 1e-6);
    assert.match(v.reason, /Return-path stitch/);
  }
  const withExisting = recommendStitchingVias(
    { x: 10, y: 10, fromLayer: 'F.Cu', toLayer: 'In1.Cu' },
    { frequencyGhz: 1, er: 4.4, existingGroundVias: plan.vias.map((v) => ({ x: v.x, y: v.y })) }
  );
  assert.equal(withExisting.vias.length, 0);
});

/* 0322: crosstalk risk for parallel aggressor/victim traces over coupling thresholds. */
test('0322 crosstalk rises with closer spacing and longer coupling; thresholds flag risk', () => {
  const base = { dielectricHeightMm: 0.2, er: 4.4, coupledLengthMm: 20, riseTimePs: 100 };
  const far = estimateCrosstalk({ ...base, spacingMm: 0.6 });
  const near = estimateCrosstalk({ ...base, spacingMm: 0.1 });
  assert.ok(near.nextPct > far.nextPct);
  assert.ok(near.fextPct > far.fextPct);
  const short = estimateCrosstalk({ ...base, spacingMm: 0.1, coupledLengthMm: 5 });
  assert.ok(near.nextPct > short.nextPct);
  assert.equal(short.exceedsThreshold, false);
  assert.equal(near.exceedsThreshold, true);
  const risky = estimateCrosstalk({ spacingMm: 0.05, dielectricHeightMm: 0.2, er: 4.4, coupledLengthMm: 50, riseTimePs: 20 });
  assert.equal(risky.riskLevel, 'high');
  assert.ok(risky.nextPct > 5);
  assert.ok(risky.saturationLengthMm > 0);
});

/* 0323: trace tapering into fine-pitch neck-down regions. */
test('0323 taper planning validates length, manufacturing minimum and current capacity', () => {
  const good = planTraceTaper({ fromWidthMm: 0.25, toWidthMm: 0.1, availableLengthMm: 3 });
  assert.equal(good.ok, true);
  assert.equal(good.segments.length, 3);
  assert.ok(at(good.segments, 0).widthMm > at(good.segments, 1).widthMm && at(good.segments, 1).widthMm > at(good.segments, 2).widthMm);
  assert.ok(Math.abs(good.segments.reduce((n, s) => n + s.lengthMm, 0) - 3) < 1e-6);
  const shortTaper = planTraceTaper({ fromWidthMm: 0.25, toWidthMm: 0.1, availableLengthMm: 0.2 });
  assert.equal(shortTaper.ok, false);
  assert.ok(shortTaper.warnings.some((w) => /impedance discontinuity/.test(w)));
  const hot = planTraceTaper({ fromWidthMm: 0.4, toWidthMm: 0.12, availableLengthMm: 3, currentA: 1.5, copperOz: 1 });
  assert.ok(hot.warnings.some((w) => /current/.test(w)));
  const fine = planTraceTaper({ fromWidthMm: 0.25, toWidthMm: 0.05, availableLengthMm: 3 });
  assert.ok(fine.warnings.some((w) => /manufacturing minimum/.test(w)));
});

/* 0324: maximum stub-length warnings for high-speed differential and clock nets. */
test('0324 stub lengths are bounded by λ/20 (λ/40 for clock/diff) and rise time', () => {
  const results = checkStubLengths([
    { netId: 'CLK', stubLengthMm: 50, psPerMm: 6, frequencyMhz: 100, riseTimePs: 500, kind: 'clock' },
    { netId: 'DQ0', stubLengthMm: 5, psPerMm: 6, frequencyMhz: 100, riseTimePs: 500, kind: 'data' },
    { netId: 'BAD', stubLengthMm: 200, psPerMm: 6, frequencyMhz: 100, riseTimePs: 100, kind: 'diff' }
  ]);
  assert.equal(at(results, 0).severity, 'warn');
  assert.equal(at(results, 1).severity, 'ok');
  assert.equal(at(results, 2).severity, 'error');
  assert.ok(at(results, 0).maxMm > 0 && at(results, 0).maxMm < at(results, 1).maxMm);
  assert.match(at(results, 2).message, /back-drill|remove/);
});

/* 0325: DC IR drop across power traces and planes. */
test('0325 DC IR drop from net current, copper weight and plane sheet resistance', () => {
  const r = dcIrDrop({ lengthMm: 100, widthMm: 1, copperOz: 1, currentA: 1 });
  assert.ok(Math.abs(r.resistanceOhm - 0.0494) < 0.005, `R=${r.resistanceOhm}`);
  assert.ok(Math.abs(r.dropMv - 49.4) < 5, `drop=${r.dropMv} mV`);
  assert.ok(Math.abs(r.powerMw - 49.4) < 5);
  assert.ok(Math.abs(r.currentDensityAmm2 - 28.7) < 0.5);
  assert.ok(dcIrDrop({ lengthMm: 100, widthMm: 2, copperOz: 1, currentA: 1 }).resistanceOhm < r.resistanceOhm);
  assert.ok(dcIrDrop({ lengthMm: 100, widthMm: 1, copperOz: 2, currentA: 1 }).resistanceOhm < r.resistanceOhm);
  assert.ok(dcIrDrop({ lengthMm: 100, widthMm: 1, copperOz: 1, currentA: 1 }, { temperatureC: 100 }).resistanceOhm > r.resistanceOhm);
  const plane = planeIrDrop({ sheetResistanceOhmPerSquare: 5e-4, currentA: 1, distanceMm: 10, widthMm: 2 });
  assert.ok(Math.abs(plane.squares - 5) < 1e-9);
  assert.ok(Math.abs(plane.dropMv - 2.5) < 1e-6);
});

/* 0326: current-density hotspots exceeding IPC-2221 temperature-rise limits. */
test('0326 IPC-2221 current-density hotspots are flagged above the ΔT limit', () => {
  const { results, hotspots } = currentDensityHotspots([
    { id: 'WIDE', widthMm: 1, currentA: 0.5, copperOz: 1, layer: 'outer' },
    { id: 'NARROW', widthMm: 0.25, currentA: 2, copperOz: 1, layer: 'outer' },
    { id: 'INNER', widthMm: 0.25, currentA: 1, copperOz: 1, layer: 'inner' }
  ], { maxTempRiseC: 10 });
  assert.deepEqual(hotspots, ['NARROW', 'INNER']);
  assert.equal(at(results, 0).status, 'ok');
  assert.ok(at(results, 1).tempRiseC > 10);
  assert.ok(at(results, 2).allowedCurrentA < at(results, 1).allowedCurrentA);
  assert.match(at(results, 1).message, /widen or parallel/);
});

/* 0327: trace and via loop-inductance estimates. */
test('0327 trace, via and decoupling loop inductance estimates', () => {
  const lTrace = traceLoopInductanceNh({ lengthMm: 10, z0Ohm: 50, psPerMm: 6 });
  assert.ok(Math.abs(lTrace - 3) < 1e-6);
  assert.ok(traceLoopInductanceNh({ lengthMm: 20, z0Ohm: 50, psPerMm: 6 }) > lTrace);
  const lVia = viaLoopInductanceNh(1.6, 0.3);
  assert.ok(lVia > 0.5 && lVia < 3, `via L ${lVia} nH`);
  assert.ok(viaLoopInductanceNh(3.2, 0.3) > lVia);
  const loop = decouplingLoopInductanceNh({ viaLengthMm: 1.6, viaDiameterMm: 0.3, traceLengthMm: 5, traceWidthMm: 0.3, planeHeightMm: 0.2 });
  assert.ok(loop.totalNh > loop.viaNh);
  assert.ok(loop.viaNh > 0 && loop.traceNh > 0 && loop.planeSpreadNh > 0);
  assert.ok(Math.abs(loop.totalNh - (loop.viaNh + loop.traceNh + loop.planeSpreadNh)) < 1e-3);
});

/* 0329: guard-ring / via-fence generation keeps clearance rules intact. */
test('0329 guard-ring via fence respects trace clearance and skips colliding pads', () => {
  const plan = planGuardRing([{ x: 0, y: 0 }, { x: 10, y: 0 }], { frequencyGhz: 1, er: 4.4, clearanceMm: 0.25, viaPadMm: 0.5 }, [{ x: 4, y: 0.5, r: 0.3 }]);
  assert.ok(plan.vias.length >= 4);
  assert.ok(plan.pitchMm <= 2);
  for (const v of plan.vias) {
    assert.ok(Math.abs(v.y) >= 0.49, `via at y=${v.y} too close to trace`);
  }
  assert.ok(plan.violations.length >= 1);
  const left = plan.vias.filter((v) => v.side === 'left');
  const right = plan.vias.filter((v) => v.side === 'right');
  assert.ok(left.length > 0 && right.length > 0);
});

/* 0342: high-voltage creepage distinguishes coated/uncoated and pollution degree. */
test('0342 creepage distinguishes coated vs uncoated surfaces and pollution degree', () => {
  const bare = creepageRequirementMm(250, { coated: false, pollutionDegree: 2 });
  assert.equal(bare.requiredMm, 1.25);
  assert.equal(bare.coated, false);
  const coated = creepageRequirementMm(250, { coated: true, pollutionDegree: 2 });
  assert.ok(coated.requiredMm < bare.requiredMm);
  assert.equal(coated.requiredMm, 0.625);
  const pd1 = creepageRequirementMm(250, { coated: false, pollutionDegree: 1 });
  const pd3 = creepageRequirementMm(250, { coated: false, pollutionDegree: 3 });
  const pd4 = creepageRequirementMm(250, { coated: false, pollutionDegree: 4 });
  assert.ok(pd1.requiredMm < bare.requiredMm && bare.requiredMm < pd3.requiredMm && pd3.requiredMm < pd4.requiredMm);
  assert.ok(creepageRequirementMm(500, { coated: false }).requiredMm > creepageRequirementMm(100, { coated: false }).requiredMm);
  assert.ok(creepageRequirementMm(1000, { coated: false }).requiredMm > creepageRequirementMm(500, { coated: false }).requiredMm);
  assert.ok(creepageRequirementMm(250, { coated: false, altitudeM: 5000 }).requiredMm > bare.requiredMm);
  assert.match(bare.basis, /PD2.*uncoated/);
});

/* 0346: high-speed traces too close to the board edge produce EMI warnings. */
test('0346 board-edge EMI warnings scale with net speed and edge distance', () => {
  const board = { width: 50, height: 40 };
  const results = boardEdgeEmiWarnings(
    [
      { id: 'T1', netId: 'SIG', kind: 'high-speed', points: [{ x: 0.2, y: 20 }, { x: 10, y: 20 }], dielectricHeightMm: 0.2 },
      { id: 'T2', netId: 'SIG2', kind: 'high-speed', points: [{ x: 0.5, y: 20 }, { x: 10, y: 20 }], dielectricHeightMm: 0.2 },
      { id: 'T3', netId: 'CLK', kind: 'clock', points: [{ x: 2, y: 20 }, { x: 10, y: 20 }], dielectricHeightMm: 0.2 },
      { id: 'T4', netId: 'SAFE', kind: 'signal', points: [{ x: 25, y: 20 }, { x: 30, y: 20 }], dielectricHeightMm: 0.2 }
    ],
    board
  );
  assert.equal(at(results, 0).severity, 'error');
  assert.equal(at(results, 1).severity, 'warn');
  assert.equal(at(results, 2).severity, 'warn');
  assert.equal(at(results, 3).severity, 'ok');
  assert.ok(at(results, 2).recommendedMm > at(results, 1).recommendedMm, 'clock nets demand more edge clearance');
  assert.ok(Math.abs(at(results, 0).minEdgeDistanceMm - 0.2) < 0.05);
});

test('geometry helpers: point/segment distances are exact and symmetric', () => {
  const seg = { x1: 0, y1: 0, x2: 10, y2: 0 };
  assert.equal(pointToSegmentDistance(5, 3, seg), 3);
  assert.equal(pointToSegmentDistance(-2, 0, seg), 2);
  assert.equal(segmentToSegmentDistance(seg, { x1: 5, y1: -1, x2: 5, y2: 1 }), 0);
  assert.equal(segmentToSegmentDistance(seg, { x1: 0, y1: 2, x2: 10, y2: 2 }), 2);
});
