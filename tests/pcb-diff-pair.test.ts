import test from 'node:test';
import assert from 'node:assert/strict';
import {
  routeDifferentialPair,
  analyzeDifferentialPair,
  viaBarrelLengthMm,
  electricalNetLength,
  matchByteLaneDelays,
  byteLaneHudLines,
  validateMeanderSpec,
  buildMeanderPath,
  meanderMinSelfClearance
} from '../src/studio/pcb-diff-pair.ts';

/* 0312: paired differential routing keeps a constant gap with symmetric entries/exits and coupled bends. */
test('0312 differential pair routing maintains constant gap through coupled bends', () => {
  const centerline = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
  const pair = routeDifferentialPair(centerline, { gapMm: 0.2, widthMm: 0.2, maxGapDeviationMm: 0.05 });
  assert.equal(pair.ok, true, pair.errors.join('; '));
  assert.equal(pair.entriesSymmetric, true);
  assert.equal(pair.exitsSymmetric, true);
  assert.equal(pair.coupledBends, 1);
  assert.ok(pair.pos.length >= 3 && pair.neg.length >= 3);
  assert.ok(Math.abs(pair.minGapMm - 0.2) < 0.05, `min gap ${pair.minGapMm}`);
  assert.ok(Math.abs(pair.maxGapMm - 0.2) < 0.05, `max gap ${pair.maxGapMm}`);
  // Endpoints sit (gap+width)/2 either side of the centerline.
  const expectedOffset = (0.2 + 0.2) / 2;
  const d0 = Math.hypot((pair.pos[0]?.x ?? NaN) - 0, (pair.pos[0]?.y ?? NaN) - 0);
  assert.ok(Math.abs(d0 - expectedOffset) < 1e-3, `entry offset ${d0}`);
});

/* 0313: uncoupled length, phase skew and asymmetric via transitions are flagged. */
test('0313 uncoupled length, skew and asymmetric vias are flagged accurately', () => {
  const pos = [{ x: 0, y: 0 }, { x: 10, y: 0 }];
  const neg = [{ x: 0, y: 0.4 }, { x: 8, y: 0.4 }];
  const analysis = analyzeDifferentialPair(pos, neg, {
    gapMm: 0.2,
    traceWidthMm: 0.2,
    toleranceMm: 0.05,
    psPerMm: 6,
    maxUncoupledMm: 1,
    maxSkewPs: 5,
    posVias: [{ x: 5, y: 0, fromLayer: 'F.Cu', toLayer: 'In1.Cu' }]
  });
  assert.ok(analysis.uncoupledLengthMm > 1.5, `uncoupled ${analysis.uncoupledLengthMm}`);
  assert.ok(analysis.coupledPct < 100 && analysis.coupledPct > 50);
  assert.equal(analysis.skewPs, 12);
  assert.equal(analysis.posLengthMm, 10);
  assert.equal(analysis.negLengthMm, 8);
  assert.equal(analysis.asymmetricViaCount, 1);
  assert.ok(analysis.flags.some((f) => /Uncoupled/.test(f)));
  assert.ok(analysis.flags.some((f) => /skew/.test(f)));
  assert.ok(analysis.flags.some((f) => /asymmetric via/.test(f)));
  const symmetric = analyzeDifferentialPair(pos, neg, {
    gapMm: 0.2,
    psPerMm: 6,
    posVias: [{ x: 5, y: 0, fromLayer: 'F.Cu', toLayer: 'In1.Cu' }],
    negVias: [{ x: 5.2, y: 0.4, fromLayer: 'F.Cu', toLayer: 'In1.Cu' }],
    maxUncoupledMm: 100,
    maxSkewPs: 100
  });
  assert.equal(symmetric.asymmetricViaCount, 0);
});

/* 0314: meander serpentines respect self-clearance, amplitude bounds and bend radius (TS mirror). */
test('0314 meander tuning validates self-clearance, amplitude bounds and rounded bend radius', () => {
  const good = { amplitudeMm: 1, spacingMm: 0.5, bendRadiusMm: 0.1, traceWidthMm: 0.2, clearanceMm: 0.2 };
  const ok = validateMeanderSpec(good);
  assert.equal(ok.ok, true, ok.errors.join('; '));
  assert.equal(ok.requiredSpacingMm, 0.4);
  assert.equal(ok.minBendRadiusMm, 0.1);
  const tight = validateMeanderSpec({ ...good, spacingMm: 0.3 });
  assert.equal(tight.ok, false);
  assert.ok(tight.errors.some((e) => /self-clearance/.test(e)));
  const flat = validateMeanderSpec({ ...good, amplitudeMm: 0.1 });
  assert.equal(flat.ok, false);
  assert.ok(flat.errors.some((e) => /rounded bends/.test(e)));
  const sharp = validateMeanderSpec({ ...good, bendRadiusMm: 0.02 });
  assert.equal(sharp.ok, false);
  assert.ok(sharp.errors.some((e) => /Bend radius/.test(e)));
  const path = buildMeanderPath({ x: 0, y: 0 }, { x: 1, y: 0 }, 4, good);
  assert.ok(path.length > 5);
  assert.ok(meanderMinSelfClearance(path) >= 0.4 - 1e-6, `self clearance ${meanderMinSelfClearance(path)}`);
});

/* 0315: via barrel length is included in electrical net length and delay. */
test('0315 via barrel length is included in total net length and delay', () => {
  const stackup = [
    { layer: 'F.Cu', copperMm: 0.035, dielectricToNextMm: 0.1 },
    { layer: 'In1.Cu', copperMm: 0.035, dielectricToNextMm: 0.2 },
    { layer: 'B.Cu', copperMm: 0.035, dielectricToNextMm: 0 }
  ];
  const barrel = viaBarrelLengthMm(stackup, 'F.Cu', 'B.Cu');
  assert.ok(Math.abs(barrel - (0.105 + 0.3)) < 1e-6, `barrel ${barrel}`);
  assert.equal(viaBarrelLengthMm(stackup, 'B.Cu', 'F.Cu'), barrel);
  assert.equal(viaBarrelLengthMm(stackup, 'F.Cu', 'F.Cu'), 0);
  const viaOnly = electricalNetLength({
    segments: [],
    vias: [{ fromLayer: 'F.Cu', toLayer: 'B.Cu', count: 2 }],
    stackup,
    psPerMm: 6
  });
  assert.ok(Math.abs(viaOnly.viaMm - barrel * 2) < 1e-6);
  assert.equal(viaOnly.planarMm, 0);
  assert.ok(viaOnly.delayPs > 0);
  const full = electricalNetLength({
    segments: [[{ x: 0, y: 0 }, { x: 10, y: 0 }]],
    vias: [{ fromLayer: 'F.Cu', toLayer: 'In1.Cu' }],
    stackup,
    psPerMm: 6
  });
  assert.ok(Math.abs(full.totalMm - (10 + 0.035 + 0.035 + 0.1)) < 1e-6);
  assert.ok(Math.abs(full.delayPs - full.totalMm * 6) < 1e-6);
  assert.ok(full.totalMm > 10);
});

/* 0316: pin-to-pin delay matching across byte lanes with live HUD deltas. */
test('0316 byte-lane delay matching reports per-bit skew and HUD deltas', () => {
  const match = matchByteLaneDelays([
    { id: 'DDR_DQ0', psPerMm: 6, maxSkewPs: 20, members: [{ net: 'DQ0', lengthMm: 50 }, { net: 'DQ1', lengthMm: 52 }, { net: 'DQS', lengthMm: 51 }] },
    { id: 'RMII', psPerMm: 6, maxSkewPs: 5, members: [{ net: 'TXD0', lengthMm: 30 }, { net: 'TXD1', lengthMm: 31 }] }
  ]);
  assert.equal(match.groups.length, 2);
  const ddr = match.groups[0];
  assert.ok(ddr);
  assert.equal(ddr.targetMm, 52);
  assert.equal(ddr.skewPs, 12);
  assert.equal(ddr.withinBudget, true);
  assert.equal(ddr.members.find((m) => m.net === 'DQ0')?.deltaPs, 12);
  assert.equal(ddr.members.find((m) => m.net === 'DQ0')?.suggestedMeanderMm, 2);
  assert.equal(ddr.members.find((m) => m.net === 'DQ1')?.deltaPs, 0);
  const rmii = match.groups[1];
  assert.ok(rmii);
  assert.equal(rmii.skewPs, 6);
  assert.equal(rmii.withinBudget, false);
  assert.equal(match.allWithinBudget, false);
  const hud = byteLaneHudLines(match);
  assert.ok(hud.some((l) => /DDR_DQ0/.test(l)));
  assert.ok(hud.some((l) => /DQ0: \+12 ps/.test(l)));
  assert.ok(hud.some((l) => /RMII.*OVER BUDGET/.test(l)));
});
