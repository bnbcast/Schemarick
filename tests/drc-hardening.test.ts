import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function at<T>(items: readonly T[] | undefined, index: number): T {
  const item = items?.[index];
  assert.ok(item !== undefined, `expected item ${index}`);
  return item;
}

function profile(id: string) {
  const found = FAB_PROFILES[id];
  assert.ok(found, `missing fab profile ${id}`);
  return found;
}

import {
  DRC_RULES, FAB_PROFILES, getDrcRule, formatRuleReference, listDrcRuleIds,
  ipc2221RequiredWidthMm, ipc2152RequiredWidthMm, ipc2152CorrectionFactor, validatePowerTraceWidth,
  ipc2221SpacingMm, voltagePeakFromAc, IPC_2221_SPACING_TABLE,
  copperHeatSpreadingFactor, deratingThresholds, groupViolationsBySeverity,
  parseFabProfile, serializeFabProfile, resolveFabProfile,
  createRulePack, exportRulePack, importRulePack, resolveRulePackProfile, DrcRulePackError
} from '../src/studio/drc-rules.ts';
import {
  runDrc, makeViolation, IncrementalDrcEngine, runManufacturingReleaseDrc, createDrcDebouncer,
  checkCopperClearance, checkAnnularRing, checkHoleToHole, checkDrillAspectRatio,
  checkBoardEdgeClearance, checkMaskSliver, checkSilkscreen, checkCourtyardAndHeight,
  checkAirwires, checkShorts, checkIslandsAndStubs, checkStarvedThermals, checkPasteApertures,
  checkViaInPad, checkFiducials, checkTestPointCoverage, checkMountingHoles,
  checkCopperBalance, checkHolePlating, normalizeHolePlating, checkTombstoneRisk,
  checkDfmProfiles, checkImpedanceDocumentation, checkPowerTraces,
  normalizeDrcBoard, type DrcBoardInput, type DrcScheduler, type DrcReport
} from '../src/studio/drc-checks.ts';
import { Bvh2, countBroadPhasePairs, measureBvhScaling, makeScalingItems } from '../src/studio/drc-bvh.ts';
import {
  parseDrcParityCorpus, runDrcParityCase, compareDrcParity, verifyDrcParityCorpus, DrcParityError, DRC_PARITY_KINDS
} from '../src/studio/drc-parity.ts';
import {
  DrcCrossProbe, probeFromDrcViolation, probeFromFinding, probeTargetsFromFindings,
  groupDrcProbeTargets, drcProbeKey, type DrcProbeTarget
} from '../src/studio/drc-cross-probe.ts';
import {
  WaiverRegistry, createWaiver, verifyWaiverSignOff, evaluateBomComplianceGate,
  evaluateTestbenchGate, evaluateDrcReleaseGate, severityRank
} from '../src/studio/drc-waivers.ts';
import {
  toJsonReport, toCsvReport, toSarifReport, toPdfReport, exportDrcReport
} from '../src/studio/drc-report.ts';
import {
  cleanReferenceBoard, buildSyntheticNegativeCorpus, evaluateNegativeCorpus,
  buildKnownGoodCorpus, evaluateKnownGoodCorpus
} from '../src/studio/drc-corpus.ts';
import { runDrcCli, DRC_CLI_EXIT } from '../scripts/drc-cli.ts';

function mutate(fn: (b: DrcBoardInput) => void): DrcBoardInput {
  const board = cleanReferenceBoard();
  fn(board);
  return board;
}

function ruleIds(board: DrcBoardInput, options = {}): string[] {
  return [...new Set(runDrc(board, options).violations.map((v) => v.ruleId))];
}

// ---------------------------------------------------------------------------
// Rules, fab profiles & IPC calculators (0352-0355, 0370)
// ---------------------------------------------------------------------------
test('0352: fab capability profiles include vendors, IPC classes and custom JSON round-trip', () => {
  assert.ok(profile('jlcpcb') && FAB_PROFILES.pcbway && FAB_PROFILES.oshpark && FAB_PROFILES.eurocircuits);
  assert.ok(profile('ipc-class-2') && profile('ipc-class-3'));
  assert.ok(profile('ipc-class-3').minAnnularRingMm > profile('ipc-class-2').minAnnularRingMm);
  assert.equal(resolveFabProfile('pcbway').vendor, 'PCBWay');

  const custom = parseFabProfile(JSON.stringify({ id: 'acme', name: 'Acme', minTraceWidthMm: 0.075, minSpacingMm: 0.075 }));
  assert.equal(custom.id, 'acme');
  assert.equal(custom.minTraceWidthMm, 0.075);
  const roundTrip = parseFabProfile(serializeFabProfile(custom));
  assert.deepEqual(roundTrip, custom);
  assert.throws(() => parseFabProfile(JSON.stringify({ id: 'bad', minDrillMm: -1 })), /non-negative/);
  assert.throws(() => resolveFabProfile('nope'), /Unknown fab/);
});

test('0353: IPC-2221 width grows with current and shrinks with copper thickness; internal/external both supported', () => {
  const ext = ipc2221RequiredWidthMm({ currentA: 1, deltaTC: 10, copperThicknessMm: 0.035, internal: false });
  const int = ipc2221RequiredWidthMm({ currentA: 1, deltaTC: 10, copperThicknessMm: 0.035, internal: true });
  assert.ok(ext > 0.5 && ext < 1.0, `external 1A width ${ext}`);
  assert.ok(int > 0 && int < ext, 'internal copper is surrounded by dielectric and needs less area per IPC-2221 k factor');
  assert.ok(ipc2221RequiredWidthMm({ currentA: 2, deltaTC: 10 }) > ext);
  assert.ok(ipc2221RequiredWidthMm({ currentA: 1, deltaTC: 20 }) < ext);
  assert.ok(ipc2221RequiredWidthMm({ currentA: 1, deltaTC: 10, copperThicknessMm: 0.07 }) < ext);
  assert.equal(ipc2221RequiredWidthMm({ currentA: 0, deltaTC: 10 }), 0);
});

test('0354: IPC-2221 high-voltage spacing handles DC/AC peak, coating and altitude', () => {
  assert.ok(Math.abs(voltagePeakFromAc(230) - 230 * Math.SQRT2) < 0.001);
  let previous = -1;
  for (const row of IPC_2221_SPACING_TABLE) {
    const spacing = ipc2221SpacingMm({ peakVoltageV: row.maxV });
    assert.ok(spacing >= previous, 'spacing must be monotonic with voltage');
    previous = spacing;
  }
  const low = ipc2221SpacingMm({ peakVoltageV: 50 });
  const high = ipc2221SpacingMm({ peakVoltageV: 400 });
  assert.ok(high > low);
  assert.ok(ipc2221SpacingMm({ peakVoltageV: 400, altitudeM: 5000 }) > high);
  assert.ok(ipc2221SpacingMm({ peakVoltageV: 400, coated: true }) < high);
  assert.ok(ipc2221SpacingMm({ peakVoltageV: 800 }) > high, 'extrapolates above 500 V');
});

test('0355: IPC-2152 optional curve corrections and power-trace validation mode', () => {
  const base = { currentA: 2, deltaTC: 10, copperThicknessMm: 0.035 };
  const ipc2221 = validatePowerTraceWidth({ ...base, actualWidthMm: 1 });
  const ipc2152 = validatePowerTraceWidth({ ...base, actualWidthMm: 1, mode: 'ipc2152', boardThicknessMm: 3.2 });
  assert.equal(ipc2221.mode, 'ipc2221');
  assert.equal(ipc2152.mode, 'ipc2152');
  assert.ok(ipc2152.requiredMm > ipc2221.requiredMm);
  assert.ok(ipc2152RequiredWidthMm({ ...base, boardThicknessMm: 3.2 }) > ipc2152RequiredWidthMm({ ...base, boardThicknessMm: 0.8 }));
  assert.ok(ipc2152CorrectionFactor({ airflowLfm: 800 }) < ipc2152CorrectionFactor({ airflowLfm: 0 }));
  assert.equal(validatePowerTraceWidth({ ...base, actualWidthMm: 99 }).passes, true);
});

test('0370: copper heat-spreading factor and IPC/MIL derating thresholds', () => {
  const plain = copperHeatSpreadingFactor();
  assert.equal(plain, 1);
  const spread = copperHeatSpreadingFactor({ planeAreaMm2: 3000, copperWeightOz: 2, thermalViaCount: 8 });
  assert.ok(spread > 1.5);
  assert.equal(copperHeatSpreadingFactor({ spreadingFactor: 2.5 }), 2.5);
  assert.deepEqual(deratingThresholds('IPC'), { warnPct: 80, failPct: 100 });
  assert.deepEqual(deratingThresholds('MIL'), { warnPct: 70, failPct: 100 });
});

// ---------------------------------------------------------------------------
// Manufacturing geometry checks (0356-0363, 0379, 0382)
// ---------------------------------------------------------------------------
test('0356: annular ring enforces IPC-6012 Class 2 0.05 mm and Class 3 0.125 mm / teardrop', () => {
  const board = normalizeDrcBoard(mutate((b) => {
    b.vias = [{ id: 'V1', net: 'SIG', x: 20, y: 20, drillMm: 0.4, padMm: 0.52, fromLayer: 'top', toLayer: 'bottom' }];
  }));
  assert.equal(checkAnnularRing(board, profile('ipc-class-2')).length, 0, 'ring 0.06 passes Class 2');
  const class3 = checkAnnularRing(board, profile('ipc-class-3'));
  assert.equal(class3[0]?.ruleId, 'DRC-MFG-003');
  const teardrop = normalizeDrcBoard(mutate((b) => {
    b.vias = [{ id: 'V1', net: 'SIG', x: 20, y: 20, drillMm: 0.4, padMm: 0.52, fromLayer: 'top', toLayer: 'bottom', teardrop: true }];
  }));
  assert.equal(checkAnnularRing(teardrop, profile('ipc-class-3')).length, 0, 'teardrop allowed for Class 3 at 0.06');
});

test('0357: hole-to-hole uses stricter spacing across different nets', () => {
  const sameNet = normalizeDrcBoard(mutate((b) => {
    b.holes = [
      { id: 'H1', x: 20, y: 20, drillMm: 0.3, plated: true, net: 'GND' },
      { id: 'H2', x: 20.7, y: 20, drillMm: 0.3, plated: true, net: 'GND' }
    ];
  }));
  assert.equal(checkHoleToHole(sameNet, profile('jlcpcb')).length, 0, 'gap 0.4 >= same-net 0.25');
  const diffNet = normalizeDrcBoard(mutate((b) => {
    b.holes = [
      { id: 'H1', x: 20, y: 20, drillMm: 0.3, plated: true, net: 'GND' },
      { id: 'H2', x: 20.7, y: 20, drillMm: 0.3, plated: true, net: 'VCC' }
    ];
  }));
  const v = checkHoleToHole(diffNet, profile('jlcpcb'));
  assert.equal(v[0]?.ruleId, 'DRC-MFG-004');
  assert.equal(v[0]?.requiredMm, 0.5);
});

test('0358: drill aspect ratio flags thickness / smallest drill above fab limit', () => {
  const board = normalizeDrcBoard(mutate((b) => {
    b.thicknessMm = 3.2;
    b.holes = [{ id: 'H1', x: 10, y: 10, drillMm: 0.2, plated: false }];
  }));
  const v = checkDrillAspectRatio(board, profile('jlcpcb'));
  assert.equal(v[0]?.ruleId, 'DRC-MFG-005');
  assert.equal(v[0]?.actualMm, 16);
  assert.equal(v[0]?.requiredMm, 8);
});

test('0359: minimum trace width, spacing, pad-to-pad and pad-to-trace are enforced', () => {
  assert.ok(ruleIds(mutate((b) => {
    b.tracks = [{ id: 'TW', net: 'SIG', layer: 'top', widthMm: 0.05, points: [{ x: 10, y: 10 }, { x: 12, y: 10 }] }];
  })).includes('DRC-MFG-001'));
  assert.ok(ruleIds(mutate((b) => {
    b.pads?.push({ id: 'P3', ref: 'R2', pin: '1', net: 'OTHER', layer: 'top', x: 13.05, y: 10, widthMm: 1, heightMm: 1, smd: true });
  })).includes('DRC-CLR-001'));
  assert.ok(ruleIds(mutate((b) => {
    b.tracks = [{ id: 'TX', net: 'OTHER', layer: 'top', widthMm: 0.25, points: [{ x: 8.5, y: 10.78 }, { x: 11.0, y: 10.78 }] }];
  })).includes('DRC-CLR-003'));
  assert.ok(ruleIds(mutate((b) => {
    b.tracks = [
      { id: 'TA', net: 'A', layer: 'top', widthMm: 0.25, points: [{ x: 5, y: 5 }, { x: 15, y: 5 }] },
      { id: 'TB', net: 'B', layer: 'top', widthMm: 0.25, points: [{ x: 5, y: 5.35 }, { x: 15, y: 5.35 }] }
    ];
    b.pads = [];
    b.components = [];
  })).includes('DRC-CLR-002'));
});

test('0360: edge clearance distinguishes routed (0.2) from V-score (0.4)', () => {
  const routed = checkBoardEdgeClearance(normalizeDrcBoard(mutate((b) => {
    b.pads?.push({ id: 'PE', ref: 'R2', pin: '1', net: 'OTHER', layer: 'top', x: 0.2, y: 15, widthMm: 0.3, heightMm: 1, smd: true });
  })), profile('jlcpcb'));
  assert.equal(routed[0]?.ruleId, 'DRC-CLR-004');
  assert.equal(routed[0]?.requiredMm, 0.2);
  const vscore = checkBoardEdgeClearance(normalizeDrcBoard(mutate((b) => {
    b.edgeSegments = [
      { x1: 0, y1: 0, x2: 0, y2: 30, kind: 'vscore' },
      { x1: 0, y1: 0, x2: 30, y2: 0, kind: 'routed' },
      { x1: 30, y1: 0, x2: 30, y2: 30, kind: 'routed' },
      { x1: 0, y1: 30, x2: 30, y2: 30, kind: 'routed' }
    ];
    b.pads?.push({ id: 'PE', ref: 'R2', pin: '1', net: 'OTHER', layer: 'top', x: 0.5, y: 15, widthMm: 0.3, heightMm: 1, smd: true });
  })), profile('jlcpcb'));
  assert.equal(vscore[0]?.requiredMm, 0.4);
});

test('0361: mask sliver and mask registration margin', () => {
  const sliver = checkMaskSliver(normalizeDrcBoard(mutate((b) => {
    b.pads = [
      { id: 'M1', ref: 'R2', pin: '1', net: 'A', layer: 'top', x: 10, y: 10, widthMm: 1, heightMm: 1, smd: true },
      { id: 'M2', ref: 'R2', pin: '2', net: 'A', layer: 'top', x: 11.15, y: 10, widthMm: 1, heightMm: 1, smd: true }
    ];
    b.tracks = [];
    b.components = [];
  })), profile('jlcpcb'));
  assert.equal(sliver[0]?.ruleId, 'DRC-MFG-006');
  const registration = checkMaskSliver(normalizeDrcBoard(mutate((b) => { b.maskExpansionMm = 0; })), profile('jlcpcb'));
  assert.ok(registration.some((v) => v.ruleId === 'DRC-MFG-007'));
});

test('0362: silkscreen over pad, over untented via, and outside outline', () => {
  const overPad = checkSilkscreen(normalizeDrcBoard(mutate((b) => {
    b.silkscreen = [{ id: 'S1', minX: 9.6, minY: 9.5, maxX: 10.4, maxY: 10.5 }];
  })));
  assert.ok(overPad.some((v) => v.ruleId === 'DRC-ASY-001'));
  const overVia = checkSilkscreen(normalizeDrcBoard(mutate((b) => {
    b.vias = [{ id: 'V1', net: 'SIG', x: 20, y: 20, drillMm: 0.3, padMm: 0.6, fromLayer: 'top', toLayer: 'bottom' }];
    b.silkscreen = [{ id: 'S1', minX: 19.8, minY: 19.8, maxX: 20.2, maxY: 20.2 }];
  })));
  assert.ok(overVia.some((v) => v.ruleId === 'DRC-ASY-002'));
  const tented = checkSilkscreen(normalizeDrcBoard(mutate((b) => {
    b.vias = [{ id: 'V1', net: 'SIG', x: 20, y: 20, drillMm: 0.3, padMm: 0.6, fromLayer: 'top', toLayer: 'bottom', tented: true }];
    b.silkscreen = [{ id: 'S1', minX: 19.8, minY: 19.8, maxX: 20.2, maxY: 20.2 }];
  })));
  assert.equal(tented.length, 0);
  const outside = checkSilkscreen(normalizeDrcBoard(mutate((b) => {
    b.silkscreen = [{ id: 'S1', minX: -1, minY: 5, maxX: 1, maxY: 6 }];
  })));
  assert.ok(outside.some((v) => v.ruleId === 'DRC-ASY-003'));
});

test('0363: courtyard overlap and tall-component mechanical collision', () => {
  const overlap = checkCourtyardAndHeight(normalizeDrcBoard(mutate((b) => {
    b.components?.push({ ref: 'R2', x: 11, y: 10, widthMm: 3, depthMm: 1.5, heightMm: 0.5 });
  })));
  assert.equal(overlap[0]?.ruleId, 'DRC-ASY-004');
  const tall = checkCourtyardAndHeight(normalizeDrcBoard(mutate((b) => {
    b.components?.push({ ref: 'C2', x: 11, y: 10, widthMm: 3, depthMm: 1.5, heightMm: 3 });
    at(b.components, 0).heightMm = 4;
  })));
  assert.ok(tall.some((v) => v.message.includes('Mechanical collision')));
});

test('0379: component height validated against enclosure Z-height', () => {
  assert.ok(ruleIds(mutate((b) => { b.enclosureHeightMm = 0.4; })).includes('DRC-ASY-005'));
  assert.ok(!ruleIds(mutate((b) => { b.enclosureHeightMm = 10; })).includes('DRC-ASY-005'));
});

test('0382: mounting-hole copper keepout for screw head/washer', () => {
  const bad = checkMountingHoles(normalizeDrcBoard(mutate((b) => {
    b.mountingHoles = [{ id: 'MH1', x: 10, y: 10, holeDiameterMm: 3, headDiameterMm: 6, washerDiameterMm: 7, plated: false }];
  })));
  assert.equal(bad[0]?.ruleId, 'DRC-ASY-012');
  const good = checkMountingHoles(normalizeDrcBoard(mutate((b) => {
    b.mountingHoles = [{ id: 'MH1', x: 25, y: 25, holeDiameterMm: 3, headDiameterMm: 6, washerDiameterMm: 7, plated: false }];
  })));
  assert.equal(good.length, 0);
});

// ---------------------------------------------------------------------------
// Electrical checks (0364-0368)
// ---------------------------------------------------------------------------
test('0364: unrouted airwires are release-blocking BLOCKER violations', () => {
  const report = runDrc(mutate((b) => {
    b.airwires = [{ id: 'A1', netA: 'SIG', netB: 'OTHER', from: { x: 10, y: 10 }, to: { x: 20, y: 20 } }];
  }));
  const v = report.violations.find((x) => x.ruleId === 'DRC-ELE-001');
  assert.equal(v?.severity, 'BLOCKER');
  assert.equal(checkAirwires(normalizeDrcBoard(cleanReferenceBoard())).length, 0);
});

test('0365: shorts detected for pads, via-in-pad and overlapping polygon pours', () => {
  const padShort = checkShorts(normalizeDrcBoard(mutate((b) => {
    b.pads?.push({ id: 'P3', ref: 'R2', pin: '1', net: 'OTHER', layer: 'top', x: 12, y: 10, widthMm: 1, heightMm: 1.2, smd: true });
  })));
  assert.ok(padShort.some((v) => v.ruleId === 'DRC-ELE-002'));
  const viaShort = checkShorts(normalizeDrcBoard(mutate((b) => {
    b.vias = [{ id: 'V1', net: 'OTHER', x: 10, y: 10, drillMm: 0.3, padMm: 0.6, fromLayer: 'top', toLayer: 'bottom' }];
  })));
  assert.ok(viaShort.some((v) => v.message.includes('[via-in-pad]')));
  const pourShort = checkShorts(normalizeDrcBoard(mutate((b) => {
    b.pours = [
      { id: 'PA', net: 'GND', layer: 'inner1', minX: 0, minY: 0, maxX: 10, maxY: 10 },
      { id: 'PB', net: 'VCC', layer: 'inner1', minX: 5, minY: 5, maxX: 15, maxY: 15 }
    ];
  })));
  assert.ok(pourShort.some((v) => v.message.includes('[overlapping pours]')));
});

test('0366: isolated copper islands and dangling antenna stubs detected', () => {
  const island = checkIslandsAndStubs(normalizeDrcBoard(mutate((b) => {
    b.tracks?.push({ id: 'TI', net: 'ISO', layer: 'top', widthMm: 0.2, points: [{ x: 20, y: 20 }, { x: 24, y: 20 }, { x: 24, y: 24 }, { x: 20, y: 24 }, { x: 20, y: 20 }] });
  })));
  assert.ok(island.some((v) => v.ruleId === 'DRC-ELE-003'));
  const stub = checkIslandsAndStubs(normalizeDrcBoard(mutate((b) => {
    b.tracks?.push({ id: 'TS', net: 'SIG', layer: 'top', widthMm: 0.2, points: [{ x: 12, y: 10 }, { x: 15, y: 10 }] });
  })));
  assert.ok(stub.some((v) => v.ruleId === 'DRC-ELE-004'));
  assert.equal(checkIslandsAndStubs(normalizeDrcBoard(cleanReferenceBoard())).length, 0);
});

test('0367: starved thermal relief (fewer than four spokes)', () => {
  const board = normalizeDrcBoard(mutate((b) => {
    b.thermals = [{ id: 'TH1', padId: 'P1', net: 'SIG', spokes: 1 }];
  }));
  const v = checkStarvedThermals(board, 4);
  assert.equal(v[0]?.ruleId, 'DRC-ELE-005');
  assert.equal(checkStarvedThermals(normalizeDrcBoard(mutate((b) => {
    b.thermals = [{ id: 'TH1', padId: 'P1', net: 'SIG', spokes: 4 }];
  })), 4).length, 0);
});

test('0368: missing paste on SMD pads and unexpected paste on non-SMD pads', () => {
  const missing = checkPasteApertures(normalizeDrcBoard(mutate((b) => {
    if (b.pads?.[0]) b.pads[0].pasteAperture = false;
  })));
  assert.equal(missing[0]?.ruleId, 'DRC-ASY-006');
  const extra = checkPasteApertures(normalizeDrcBoard(mutate((b) => {
    b.pads?.push({ id: 'PTH1', ref: 'J1', pin: '1', net: 'SIG', layer: 'top', x: 20, y: 20, widthMm: 1.6, heightMm: 1.6, smd: false, drillMm: 0.8, plated: true, pasteAperture: true });
  })));
  assert.ok(extra.some((v) => v.ruleId === 'DRC-ASY-007'));
});

// ---------------------------------------------------------------------------
// Assembly / DFM checks (0380, 0381, 0392-0394)
// ---------------------------------------------------------------------------
test('0380: fiducials required for fine-pitch/BGA and diameter validated', () => {
  const board = mutate((b) => { at(b.components, 0).finePitchMm = 0.5; });
  assert.ok(ruleIds(board).includes('DRC-ASY-010'));
  const withFiducials = mutate((b) => {
    at(b.components, 0).hasBga = true;
    b.fiducials = [
      { id: 'F1', x: 2, y: 2, diameterMm: 1, layer: 'top' },
      { id: 'F2', x: 28, y: 2, diameterMm: 1, layer: 'top' },
      { id: 'F3', x: 2, y: 28, diameterMm: 1, layer: 'top' }
    ];
  });
  assert.ok(!ruleIds(withFiducials).includes('DRC-ASY-010'));
  const badDiameter = mutate((b) => {
    at(b.components, 0).hasBga = true;
    b.fiducials = [
      { id: 'F1', x: 2, y: 2, diameterMm: 3, layer: 'top' },
      { id: 'F2', x: 28, y: 2, diameterMm: 0.2, layer: 'top' },
      { id: 'F3', x: 2, y: 28, diameterMm: 1, layer: 'top' }
    ];
  });
  assert.ok(ruleIds(badDiameter).includes('DRC-ASY-010'));
});

test('0381: test-point coverage against configurable DFT target', () => {
  const board = mutate((b) => {
    b.pads?.push({ id: 'P3', ref: 'R2', pin: '1', net: 'OTHER', layer: 'top', x: 20, y: 20, widthMm: 1, heightMm: 1, smd: true });
    b.testPoints = [{ id: 'TP1', net: 'SIG', x: 10, y: 10, diameterMm: 1, accessible: true }];
  });
  assert.equal(checkTestPointCoverage(normalizeDrcBoard(board), 80)[0]?.ruleId, 'DRC-ASY-011');
  assert.equal(checkTestPointCoverage(normalizeDrcBoard(board), 50).length, 0);
  assert.equal(checkTestPointCoverage(normalizeDrcBoard(cleanReferenceBoard()), 0).length, 0);
});

test('0392: wave vs reflow DFM profiles', () => {
  const parallel = normalizeDrcBoard(cleanReferenceBoard());
  assert.ok(checkDfmProfiles(parallel, { process: 'wave', waveDirectionDeg: 0 }).some((v) => v.ruleId === 'DRC-ASY-013'));
  assert.equal(checkDfmProfiles(parallel, { process: 'wave', waveDirectionDeg: 90 }).length, 0);
  const tight = normalizeDrcBoard(mutate((b) => {
    at(b.pads, 1).x = 10.9;
  }));
  assert.ok(checkDfmProfiles(tight, { process: 'reflow' }).some((v) => v.message.includes('below reflow')));
  assert.equal(checkDfmProfiles(parallel, { process: 'reflow' }).length, 0);
});

test('0393: tombstone risk from asymmetric plane connection or pad area', () => {
  const plane = checkTombstoneRisk(normalizeDrcBoard(mutate((b) => { at(b.pads, 0).connectedToPlane = true; })));
  assert.equal(plane[0]?.ruleId, 'DRC-ASY-008');
  const skew = checkTombstoneRisk(normalizeDrcBoard(mutate((b) => { at(b.pads, 1).widthMm = 0.6; })));
  assert.equal(skew[0]?.ruleId, 'DRC-ASY-008');
  assert.equal(checkTombstoneRisk(normalizeDrcBoard(cleanReferenceBoard())).length, 0);
});

test('0394: via-in-pad warns without POFV cap or resin fill', () => {
  const uncapped = checkViaInPad(normalizeDrcBoard(mutate((b) => {
    b.vias = [{ id: 'V1', net: 'SIG', x: 10, y: 10, drillMm: 0.3, padMm: 0.6, fromLayer: 'top', toLayer: 'bottom', capped: false }];
  })));
  assert.equal(uncapped[0]?.ruleId, 'DRC-ASY-009');
  const cappedOnly = checkViaInPad(normalizeDrcBoard(mutate((b) => {
    b.vias = [{ id: 'V1', net: 'SIG', x: 10, y: 10, drillMm: 0.3, padMm: 0.6, fromLayer: 'top', toLayer: 'bottom', capped: true }];
  })));
  assert.ok(cappedOnly[0]?.message.includes('not resin-filled'));
  const done = checkViaInPad(normalizeDrcBoard(mutate((b) => {
    b.vias = [{ id: 'V1', net: 'SIG', x: 10, y: 10, drillMm: 0.3, padMm: 0.6, fromLayer: 'top', toLayer: 'bottom', capped: true, resinFilled: true }];
  })));
  assert.equal(done.length, 0);
});

test('0395: impedance-controlled layer documentation presence', () => {
  const missing = checkImpedanceDocumentation(normalizeDrcBoard(mutate((b) => {
    at(b.tracks, 0).controlledImpedanceOhm = 50;
  })), profile('jlcpcb'));
  assert.equal(missing[0]?.ruleId, 'DRC-DOC-001');
  const documented = checkImpedanceDocumentation(normalizeDrcBoard(mutate((b) => {
    at(b.tracks, 0).controlledImpedanceOhm = 50;
    b.impedanceNotes = [{ net: 'SIG', targetOhm: 50, widthMm: 0.25, layer: 'top', referencePlane: 'GND inner1' }];
  })), profile('jlcpcb'));
  assert.equal(documented.length, 0);
});

// ---------------------------------------------------------------------------
// Plating, balance & power (0383, 0384)
// ---------------------------------------------------------------------------
test('0383: copper balance warns on top/bottom and inner-layer imbalance', () => {
  const unbalanced = checkCopperBalance(normalizeDrcBoard(mutate((b) => {
    b.pours = [
      { id: 'PT', net: 'SIG', layer: 'top', minX: 0, minY: 0, maxX: 30, maxY: 30 },
      { id: 'PB', net: 'SIG', layer: 'bottom', minX: 0, minY: 0, maxX: 3, maxY: 3 }
    ];
  })));
  assert.equal(unbalanced[0]?.ruleId, 'DRC-ELE-006');
  const balanced = checkCopperBalance(normalizeDrcBoard(mutate((b) => {
    b.pours = [
      { id: 'PT', net: 'SIG', layer: 'top', minX: 0, minY: 0, maxX: 10, maxY: 10 },
      { id: 'PB', net: 'SIG', layer: 'bottom', minX: 0, minY: 0, maxX: 10, maxY: 10 }
    ];
  })));
  assert.equal(balanced.length, 0);
});

test('0384: plated vs non-plated hole tagging prevents erroneously plated mounting holes', () => {
  const platedMh = normalizeDrcBoard(mutate((b) => {
    b.mountingHoles = [{ id: 'MH1', x: 25, y: 25, holeDiameterMm: 3, headDiameterMm: 6, washerDiameterMm: 7, plated: true }];
  }));
  assert.equal(normalizeHolePlating(platedMh).find((t) => t.id === 'MH1')?.plating, 'PTH');
  assert.equal(checkHolePlating(platedMh)[0]?.ruleId, 'DRC-ELE-007');
  const npth = normalizeDrcBoard(mutate((b) => {
    b.mountingHoles = [{ id: 'MH1', x: 25, y: 25, holeDiameterMm: 3, headDiameterMm: 6, washerDiameterMm: 7, plated: false }];
  }));
  assert.equal(normalizeHolePlating(npth).find((t) => t.id === 'MH1')?.plating, 'NPTH');
  assert.equal(checkHolePlating(npth).length, 0);
  const npthWithNet = normalizeDrcBoard(mutate((b) => {
    b.holes = [{ id: 'H1', x: 25, y: 25, drillMm: 1, plated: false, net: 'GND' }];
  }));
  assert.ok(checkHolePlating(npthWithNet).some((v) => v.message.includes('non-plated')));
});

test('power trace validation flags undersized IPC traces', () => {
  const board = normalizeDrcBoard(mutate((b) => { at(b.tracks, 0).currentA = 3; }));
  const v = checkPowerTraces(board, { deltaTC: 10 });
  assert.equal(v[0]?.ruleId, 'DRC-IPC-001');
  assert.ok((v[0]?.requiredMm ?? 0) > 1);
  assert.equal(checkPowerTraces(normalizeDrcBoard(cleanReferenceBoard())).length, 0);
});

// ---------------------------------------------------------------------------
// Waivers, severities & release gate (0371-0374, 0385, 0386, 0388, 0400)
// ---------------------------------------------------------------------------
function dirtyBoardReport() {
  const board = mutate((b) => {
    b.pads?.push({ id: 'P3', ref: 'R2', pin: '1', net: 'OTHER', layer: 'top', x: 13.05, y: 10, widthMm: 1, heightMm: 1, smd: true });
  });
  const report = runDrc(board);
  const violation = report.violations.find((v) => v.ruleId === 'DRC-CLR-001');
  assert.ok(violation);
  return { board, report, violation: violation as DrcReport['violations'][number] };
}

test('0371: waiver requires approver, timestamp, reason and target fingerprint', () => {
  const { violation } = dirtyBoardReport();
  const valid = createWaiver({
    ruleId: violation.ruleId, fingerprint: violation.fingerprint, approver: 'Jane Doe',
    reason: 'Accepted 0.05 mm on a mechanical keepout', timestamp: '2026-01-02T03:04:05Z'
  });
  assert.match(valid.id, /^WV-/);
  assert.throws(() => createWaiver({ ...valid, approver: '' }), /approver/);
  assert.throws(() => createWaiver({ ...valid, reason: '' }), /reason/);
  assert.throws(() => createWaiver({ ...valid, timestamp: 'not-a-date' }), /timestamp/);
  assert.throws(() => createWaiver({ ...valid, fingerprint: '' }), /fingerprint/);
  assert.throws(() => createWaiver({ ...valid, ruleId: 'DRC-NOPE-999' }), /Unknown DRC rule/);
});

test('0372: stale waivers are invalidated when geometry or net changes', () => {
  const { board, violation } = dirtyBoardReport();
  const registry = new WaiverRegistry();
  registry.add(createWaiver({
    ruleId: violation.ruleId, fingerprint: violation.fingerprint, approver: 'Jane Doe',
    reason: 'temporary', timestamp: '2026-01-02T03:04:05Z'
  }));
  const waived = runDrc(board, { waiverRegistry: registry });
  assert.equal(waived.stats.waived, 1);
  assert.equal(waived.stats.total, 0);
  assert.equal(registry.count(), 1);

  const moved = JSON.parse(JSON.stringify(board)) as DrcBoardInput;
  const pad = moved.pads?.find((p) => p.id === 'P3');
  assert.ok(pad);
  pad.x += 0.5;
  const after = runDrc(moved, { waiverRegistry: registry });
  assert.equal(after.stats.waived, 0);
  assert.ok(after.stats.staleWaivers >= 1);
  assert.equal(registry.count(), 0, 'stale waiver is automatically removed');
});

test('0372: expired waivers are invalidated too', () => {
  const { violation } = dirtyBoardReport();
  const registry = new WaiverRegistry();
  registry.add(createWaiver({
    ruleId: violation.ruleId, fingerprint: violation.fingerprint, approver: 'Jane Doe',
    reason: 'temporary', timestamp: '2020-01-01T00:00:00Z', expiresAt: '2020-02-01T00:00:00Z'
  }));
  const result = registry.apply([violation], '2026-01-01T00:00:00Z');
  assert.equal(result.expired.length, 1);
  assert.equal(result.waived.length, 0);
  assert.equal(registry.count(), 0);
});

test('0373: waiver count and explicit sign-off required in release gate', () => {
  const { board, violation } = dirtyBoardReport();
  const registry = new WaiverRegistry();
  registry.add(createWaiver({
    ruleId: violation.ruleId, fingerprint: violation.fingerprint, approver: 'Jane Doe',
    reason: 'accepted', timestamp: '2026-01-02T03:04:05Z'
  }));
  const report = runDrc(board, { waiverRegistry: registry });
  const bomGate = evaluateBomComplianceGate([]);
  const testbench = evaluateTestbenchGate([], { netVoltagesV: {}, branchCurrentsMa: {}, partPowerW: {} });

  const unsigned = evaluateDrcReleaseGate({ report, ercErrors: 0, bomGate, testbench, signer: 'Alice' });
  assert.equal(unsigned.allowed, false);
  assert.equal(unsigned.checks.find((c) => c.id === 'waiver-signoff')?.passed, false);

  const signOff = registry.signOff('Jane Doe', '2026-01-02T04:00:00Z');
  assert.ok(verifyWaiverSignOff(signOff, registry.list()));
  const signed = evaluateDrcReleaseGate({ report, ercErrors: 0, bomGate, testbench, waiverSignOff: signOff, signer: 'Alice' });
  assert.equal(signed.allowed, true, JSON.stringify(signed.checks));
  assert.ok(signed.contentSignature);
  assert.ok(signed.summaryMarkdown.includes('waived'));
});

test('0374: violations grouped by severity and category', () => {
  const violations = [
    makeViolation({ ruleId: 'DRC-ELE-001', message: 'airwire', x: 1, y: 1 }),
    makeViolation({ ruleId: 'DRC-MFG-003', message: 'ring', x: 2, y: 2 }),
    makeViolation({ ruleId: 'DRC-MFG-006', message: 'sliver', x: 3, y: 3 }),
    makeViolation({ ruleId: 'DRC-ASY-009', message: 'via', x: 4, y: 4 })
  ];
  const groups = groupViolationsBySeverity(violations);
  assert.deepEqual(groups.map((g) => g.severity), ['BLOCKER', 'ERROR', 'WARNING', 'INFO']);
  assert.equal(groups[0]?.count, 1);
  assert.equal(groups[1]?.count, 1);
  assert.equal(groups[2]?.count, 2);
  assert.equal(groups[3]?.count, 0);
  assert.deepEqual(groups[2]?.categories, [{ category: 'assembly', count: 1 }, { category: 'manufacturing', count: 1 }]);
});

test('0385/0386: BOM lifecycle and compliance metadata gates block unless waived', () => {
  const items = [
    { slug: 'u1', qty: 1, unitPriceUsd: 3, lifecycle: 'NRND' as const, alternateCount: 0, rohs: true, reach: true, conflictMinerals: true },
    { slug: 'r1', qty: 10, unitPriceUsd: 0.01, lifecycle: 'Active' as const, alternateCount: 4, rohs: false, reach: true, conflictMinerals: false }
  ];
  const blocked = evaluateBomComplianceGate(items);
  assert.equal(blocked.blocked, true);
  assert.ok(blocked.violations.some((v) => v.ruleId === 'DRC-BOM-001'));
  assert.equal(blocked.violations.filter((v) => v.ruleId === 'DRC-BOM-002').length, 1);
  assert.ok(blocked.riskScore > 0);
  const waived = evaluateBomComplianceGate(items, ['u1', 'r1']);
  assert.equal(waived.blocked, false);
  assert.deepEqual(waived.waivedSlugs, ['u1', 'r1']);
});

test('0388: testbench assertions are deterministic and fail the gate on any unmet spec', () => {
  const assertions = [
    { id: 'v1', label: '5V rail', kind: 'netVoltageInRange' as const, target: '5V', min: 4.75, max: 5.25 }
  ];
  const pass = evaluateTestbenchGate(assertions, { netVoltagesV: { '5V': 5.01 }, branchCurrentsMa: {}, partPowerW: {} });
  assert.equal(pass.deterministic, true);
  assert.equal(pass.blocked, false);
  const fail = evaluateTestbenchGate(assertions, { netVoltagesV: { '5V': 3.3 }, branchCurrentsMa: {}, partPowerW: {} });
  assert.equal(fail.deterministic, true);
  assert.equal(fail.blocked, true);
  assert.equal(fail.failed, 1);
});

test('0400: release bundle locked behind signed DRC + ERC + BOM + testbench summary', () => {
  const cleanReport = runDrc(cleanReferenceBoard());
  const bomGate = evaluateBomComplianceGate([]);
  const testbench = evaluateTestbenchGate([], { netVoltagesV: {}, branchCurrentsMa: {}, partPowerW: {} });
  const ok = evaluateDrcReleaseGate({ report: cleanReport, ercErrors: 0, bomGate, testbench, signer: 'Alice' });
  assert.equal(ok.allowed, true);
  assert.ok(ok.contentSignature);
  const ercFail = evaluateDrcReleaseGate({ report: cleanReport, ercErrors: 2, bomGate, testbench, signer: 'Alice' });
  assert.equal(ercFail.allowed, false);
  assert.equal(ercFail.contentSignature, null);
  const unsigned = evaluateDrcReleaseGate({ report: cleanReport, ercErrors: 0, bomGate, testbench });
  assert.equal(unsigned.allowed, false);
  assert.equal(unsigned.checks.find((c) => c.id === 'signature')?.passed, false);
});

// ---------------------------------------------------------------------------
// Incremental, release sweep, debounce & BVH (0376, 0377, 0397, 0399)
// ---------------------------------------------------------------------------
function twoDefectBoard(): DrcBoardInput {
  return {
    widthMm: 100,
    heightMm: 100,
    thicknessMm: 1.6,
    pads: [
      { id: 'A1', ref: 'U1', pin: '1', net: 'A', layer: 'top', x: 10, y: 10, widthMm: 1, heightMm: 1, smd: true },
      { id: 'A2', ref: 'U1', pin: '2', net: 'B', layer: 'top', x: 11.05, y: 10, widthMm: 1, heightMm: 1, smd: true },
      { id: 'B1', ref: 'U2', pin: '1', net: 'C', layer: 'top', x: 80, y: 80, widthMm: 1, heightMm: 1, smd: true },
      { id: 'B2', ref: 'U2', pin: '2', net: 'D', layer: 'top', x: 81.05, y: 80, widthMm: 1, heightMm: 1, smd: true }
    ],
    components: [
      { ref: 'U1', x: 10.5, y: 10, widthMm: 2, depthMm: 2, heightMm: 0.5 },
      { ref: 'U2', x: 80.5, y: 80, widthMm: 2, depthMm: 2, heightMm: 0.5 }
    ]
  };
}

test('0376: incremental region DRC caches per region and invalidates on change', () => {
  const engine = new IncrementalDrcEngine(twoDefectBoard());
  const full = engine.run();
  assert.equal(full.stats.cacheHit, false);
  assert.ok(full.violations.length >= 2);
  const cached = engine.run();
  assert.equal(cached.stats.cacheHit, true);

  const region = { minX: 5, minY: 5, maxX: 20, maxY: 20 };
  const scoped = engine.run(region);
  assert.equal(scoped.stats.cacheHit, false);
  assert.ok(scoped.violations.length >= 1);
  assert.ok(scoped.violations.every((v) => v.x >= 5 && v.x <= 20 && v.y >= 5 && v.y <= 20));
  assert.ok(scoped.stats.itemsChecked < full.stats.itemsChecked, 'region run tests fewer copper items');
  assert.equal(engine.run(region).stats.cacheHit, true);

  engine.invalidate(region);
  assert.equal(engine.run(region).stats.cacheHit, false);
  engine.setBoard(twoDefectBoard());
  assert.equal(engine.cacheSize(), 0);
});

test('0377: manufacturing release always performs a full uncached DRC sweep', () => {
  const engine = new IncrementalDrcEngine(twoDefectBoard());
  engine.run();
  assert.equal(engine.run().stats.cacheHit, true);
  const release = runManufacturingReleaseDrc(engine);
  assert.equal(release.fullSweep, true);
  assert.equal(release.report.stats.cacheHit, false);
  assert.equal(release.allowed, false);
  assert.ok(release.errors + release.blockers > 0);
  const cleanRelease = runManufacturingReleaseDrc(new IncrementalDrcEngine(cleanReferenceBoard()));
  assert.equal(cleanRelease.allowed, true);
});

test('0397: debounce coalesces rapid DRC requests and supports flush/cancel', () => {
  const timers = new Map<number, () => void>();
  let nextId = 1;
  const scheduler: DrcScheduler = {
    setTimeout(fn) { const id = nextId++; timers.set(id, fn); return id; },
    clearTimeout(handle) { timers.delete(handle as number); }
  };
  let runs = 0;
  const debounced = createDrcDebouncer(() => { runs++; }, 50, scheduler);
  debounced.schedule();
  debounced.schedule();
  debounced.schedule();
  assert.equal(timers.size, 1, 'rapid edits keep a single pending timer');
  assert.equal(debounced.pending(), true);
  const firstTimer = [...timers.entries()][0];
  assert.ok(firstTimer);
  const [timerId, timerFn] = firstTimer;
  timers.delete(timerId);
  timerFn();
  assert.equal(runs, 1);
  assert.equal(debounced.pending(), false);
  debounced.schedule();
  debounced.flush();
  assert.equal(runs, 2);
  debounced.schedule();
  debounced.cancel();
  assert.equal(timers.size, 0);
  assert.equal(runs, 2);
  assert.equal(debounced.runCount(), 2);
});

test('0399: BVH broad phase scales sub-quadratically on large item sets', () => {
  const report = measureBvhScaling([100, 400, 1600], 2.5);
  assert.equal(report.subquadratic, true, report.details);
  for (const sample of report.samples.slice(1)) {
    assert.ok(sample.pairRatio < 16, `pair ratio ${sample.pairRatio} should beat quadratic 16x`);
  }
  const tree = Bvh2.build(makeScalingItems(64));
  assert.equal(tree.size, 64);
  assert.ok(tree.depth >= 2);
  const hits = tree.query({ minX: 0, minY: 0, maxX: 1, maxY: 1 });
  assert.ok(hits.length >= 1);
  assert.ok(hits.every((h) => h.maxX >= 0 && h.maxY >= 0));
  const pairs = countBroadPhasePairs(makeScalingItems(64), 2.5);
  assert.ok(pairs.pairs > 0);
  assert.ok(pairs.nodeVisits > 0);

  // 16x items must cost far less than 16x pairs *and* far less than 16x node visits.
  const large = measureBvhScaling([400, 1600, 6400], 2.5);
  assert.equal(large.subquadratic, true, large.details);
  for (const sample of large.samples.slice(1)) {
    assert.ok(sample.visitRatio < 16, `node-visit ratio ${sample.visitRatio} should beat quadratic 16x`);
    assert.ok(sample.candidatePairs < (sample.n * (sample.n - 1)) / 8, 'BVH prunes the naive all-pairs space');
  }

  // Both engines really route their checks through the spatial index.
  const checksSource = readFileSync(new URL('../src/studio/drc-checks.ts', import.meta.url), 'utf8');
  assert.match(checksSource, /Bvh2\.build/);
  const rustDrc = readFileSync(new URL('../crates/sim-core/src/drc.rs', import.meta.url), 'utf8');
  assert.match(rustDrc, /Bvh2::build/);
  assert.match(rustDrc, /query_clearance/);
  const rustBvh = readFileSync(new URL('../crates/sim-core/src/bvh.rs', import.meta.url), 'utf8');
  assert.match(rustBvh, /fn broad_phase_stays_subquadratic_on_large_sets/);
  assert.match(rustBvh, /pub fn depth/);
});

// ---------------------------------------------------------------------------
// Cross-engine parity with drc.rs (0351)
// ---------------------------------------------------------------------------
test('0351: drc.rs and JS DRC share rule definitions and yield identical violation lists', () => {
  const corpusText = readFileSync(new URL('../crates/sim-core/include/drc-parity-corpus.txt', import.meta.url), 'utf8');
  const corpus = parseDrcParityCorpus(corpusText);
  assert.equal(corpus.version, 1);
  assert.ok(corpus.cases.length >= 8, `expected a real corpus, got ${corpus.cases.length} cases`);
  assert.equal(corpus.rules.clearanceMm, 0.15);
  assert.equal(corpus.rules.boardEdgeMm, 0.3);
  const coveredKinds = new Set(corpus.cases.flatMap((testCase) => testCase.expected.map((violation) => violation.kind)));
  assert.deepEqual([...coveredKinds].sort(), [...DRC_PARITY_KINDS].sort(), 'corpus must exercise every shared rule kind');

  for (const testCase of corpus.cases) {
    const diff = compareDrcParity(runDrcParityCase(testCase, corpus.rules), testCase.expected);
    assert.equal(diff.equal, true, `${testCase.name}: ${diff.mismatches.join('; ')}`);
  }
  const verified = verifyDrcParityCorpus(corpusText);
  assert.equal(verified.pass, true);
  assert.equal(verified.diffs.length, corpus.cases.length);

  // Exactly-at-clearance is legal (strict '<' in both engines).
  const atLimit = corpus.cases.find((testCase) => testCase.name === 'clearance-exactly-at-limit-is-legal');
  assert.ok(atLimit);
  assert.deepEqual(runDrcParityCase(atLimit, corpus.rules), []);

  // Diagonal clearance uses the Euclidean AABB gap, not the Chebyshev broad-phase box:
  // a corner pair the BVH returns as a candidate must not become a violation.
  const diagonal = corpus.cases.find((testCase) => testCase.name === 'clearance-diagonal-euclidean');
  assert.ok(diagonal);
  const diagonalViolations = runDrcParityCase(diagonal, corpus.rules);
  assert.equal(diagonalViolations.length, 1);
  assert.ok(Math.abs((diagonalViolations[0]?.valueMm ?? 0) - Math.SQRT2 * 0.1) < 1e-5);
  const corner = corpus.cases.find((testCase) => testCase.name === 'corner-beyond-euclidean-clearance');
  assert.ok(corner);
  assert.deepEqual(runDrcParityCase(corner, corpus.rules), []);

  // The Rust engine consumes the very same corpus, so cargo test re-checks these goldens in CI.
  const rustSource = readFileSync(new URL('../crates/sim-core/src/drc.rs', import.meta.url), 'utf8');
  assert.match(rustSource, /include_str!\("\.\.\/include\/drc-parity-corpus\.txt"\)/);
  assert.match(rustSource, /fn from_shared_corpus/);
  assert.match(rustSource, /Self::from_shared_corpus\(PARITY_CORPUS\)/);
  assert.match(rustSource, /fn shared_parity_corpus_matches_js_engine/);
  for (const variant of ['Clearance', 'BoardEdge', 'MinDrill', 'AcidTrap']) {
    assert.match(rustSource, new RegExp(`\\b${variant}\\b`), `drc.rs must model the ${variant} rule`);
  }

  // Malformed corpora fail loudly instead of silently dropping cases.
  assert.throws(() => parseDrcParityCorpus('version 1\nrule clearance 0.15\ncase broken\nend\n'), DrcParityError);
  assert.throws(() => parseDrcParityCorpus(corpusText.replace('version 1', 'version 2')), DrcParityError);
  assert.throws(() => parseDrcParityCorpus(corpusText.replace('rule min-drill 0.3', 'rule min-drill nope')), DrcParityError);
});

// ---------------------------------------------------------------------------
// Cross-probing DRC errors between console, 2D canvas and 3D viewer (0375)
// ---------------------------------------------------------------------------
test('0375: DRC errors cross-probe consistently between console, 2D canvas and 3D viewer', () => {
  const violation = runDrc(twoDefectBoard()).violations.find((v) => v.ruleId === 'DRC-CLR-001');
  assert.ok(violation);
  const target = probeFromDrcViolation(violation);
  assert.equal(target.source, 'drc');
  assert.equal(target.ruleId, 'DRC-CLR-001');
  assert.deepEqual(target.nets, ['A', 'B']);
  assert.ok(target.refs.includes('A1') && target.refs.includes('A2'));
  assert.ok(target.point);
  assert.equal(target.key, drcProbeKey({ ruleId: target.ruleId, refs: target.refs, nets: target.nets, point: target.point }));
  assert.equal(probeFromDrcViolation(violation).key, target.key, 'same violation keeps the same identity');

  const probe = new DrcCrossProbe();
  assert.equal(probe.views(), null);
  probe.select(target);
  assert.equal(probe.selection.componentId, 'A1');
  assert.deepEqual(probe.views()?.viewer3d.focus, target.point);
  assert.equal(probe.views({ components: [{ ref: 'ZZ9', x: 0, y: 0 }] })?.viewer3d.focus, null, 'unresolved refs never leak schematic coords into the 3D view');
  const views = probe.views({ components: [{ ref: 'A1', x: 10, y: 10 }] });
  assert.ok(views);
  assert.equal(views.console.rowKey, target.key);
  assert.equal(views.console.active, true);
  assert.deepEqual(views.pcb2d.highlightRefs, target.refs);
  assert.deepEqual(views.pcb2d.highlightNets, ['A', 'B']);
  assert.deepEqual(views.viewer3d.focus, { x: 10, y: 10 });
  assert.ok(views.viewer3d.cameraDistanceMm >= 40);
  assert.equal(views.pcb2d.marker?.x, target.point?.x);

  // Selecting the same key from the console list resolves to the same target.
  assert.equal(probe.selectByKey(target.key, [target])?.key, target.key);

  // Stale probes are dropped when a fresh DRC run no longer contains them.
  assert.equal(probe.reconcile([]), false);
  assert.equal(probe.selected, null);
  assert.equal(probe.selection.componentId, null);

  // Net-only targets drive the net cross-probe instead of a component.
  const netOnly: DrcProbeTarget = {
    key: 'net-only', ruleId: 'DRC-ELE-002', severity: 'ERROR', message: 'Short between distinct nets',
    refs: [], nets: ['GND'], source: 'drc'
  };
  probe.select(netOnly);
  assert.equal(probe.selection.componentId, null);
  assert.equal(probe.selection.netName, 'GND');
  assert.equal(probe.views()?.viewer3d.focus, null);

  // Findings from the live board are grouped by severity and deduped for the console.
  const findings = [
    { kind: 'warn' as const, source: 'drc' as const, rule: 'clearance', message: 'Tight spacing', x: 4, y: 5, w: 2, h: 1, net: 3 },
    { kind: 'warn' as const, source: 'drc' as const, rule: 'clearance', message: 'Tight spacing', x: 4, y: 5, w: 2, h: 1, net: 3 },
    { kind: 'error' as const, source: 'drc' as const, rule: 'overlap', message: 'Overlap', x: 6, y: 7 }
  ];
  const targets = probeTargetsFromFindings(findings);
  assert.equal(targets.length, 2);
  const groups = groupDrcProbeTargets(targets);
  assert.equal(groups[0]?.severity, 'ERROR');
  assert.equal(groups[1]?.severity, 'WARNING');
  const firstFinding = findings[0];
  assert.ok(firstFinding);
  const warned = probeFromFinding(firstFinding);
  assert.deepEqual(warned.bounds, { x: 4, y: 5, w: 2, h: 1 });
  assert.deepEqual(warned.nets, ['N3']);
  assert.equal(warned.severity, 'WARNING');
});

// ---------------------------------------------------------------------------
// Reports (0378)
// ---------------------------------------------------------------------------
test('0378: JSON, CSV, SARIF and PDF exports carry coordinates, layer, nets and actual vs required', () => {
  const report = runDrc(twoDefectBoard());
  assert.ok(report.violations.length > 0);
  const sample = at(report.violations, 0);

  const json = JSON.parse(toJsonReport(report, { projectName: 'Demo' })) as { schemaVersion: string; violations: unknown[]; stats: { total: number } };
  assert.equal(json.schemaVersion, 'schemarick.drc-report/1');
  assert.equal(json.violations.length, report.violations.length);
  assert.equal(json.stats.total, report.stats.total);

  const csv = toCsvReport(report);
  assert.ok(csv.startsWith('ruleId,severity,category,layer,x_mm,y_mm'));
  assert.ok(csv.includes(sample.ruleId));
  assert.ok(csv.split('\n').length === report.violations.length + 1);

  const sarif = JSON.parse(toSarifReport(report, { artifactUri: 'demo.kicad_pcb' })) as {
    version: string;
    runs: Array<{ tool: { driver: { rules: Array<{ id: string }> } }; results: Array<{ ruleId: string; level: string; properties: Record<string, unknown> }> }>;
  };
  assert.equal(sarif.version, '2.1.0');
  assert.equal(at(sarif.runs, 0).results.length, report.violations.length);
  assert.ok(at(sarif.runs, 0).tool.driver.rules.some((r) => r.id === sample.ruleId));
  assert.ok('actualMm' in at(at(sarif.runs, 0).results, 0).properties);
  assert.ok(['error', 'warning', 'note'].includes(at(at(sarif.runs, 0).results, 0).level ?? ''));

  const pdf = new TextDecoder().decode(toPdfReport(report, { projectName: 'Demo' }));
  assert.ok(pdf.startsWith('%PDF-1.4'));
  assert.ok(pdf.includes('/Type /Catalog'));
  assert.ok(pdf.includes('xref'));
  assert.ok(pdf.includes('%%EOF'));
  assert.ok(pdf.includes(sample.ruleId));

  const exported = exportDrcReport(report, 'sarif');
  assert.equal(exported.extension, 'sarif');
  assert.equal(exported.mimeType, 'application/sarif+json');
  assert.throws(() => exportDrcReport(report, 'xml' as never), /Unsupported DRC report format/);
});

// ---------------------------------------------------------------------------
// Rule packs (0389) & references (0398)
// ---------------------------------------------------------------------------
test('0389: company rule packs export/import as versioned JSON and resolve profiles', () => {
  const pack = createRulePack({
    name: 'Acme Industrial', company: 'Acme', baseProfileId: 'ipc-class-3',
    fab: { minMaskSliverMm: 0.08 },
    severityOverrides: { 'DRC-CLR-001': 'BLOCKER' },
    disabledRules: ['DRC-ASY-011']
  });
  const json = exportRulePack(pack);
  const imported = importRulePack(json);
  assert.deepEqual(imported, pack);
  const profile = resolveRulePackProfile(imported);
  assert.equal(profile.minAnnularRingMm, 0.125);
  assert.equal(profile.minMaskSliverMm, 0.08);
  assert.ok(profile.id.startsWith('ipc-class-3-acme'));

  const report = runDrc(twoDefectBoard(), {
    profile,
    severityOverrides: imported.severityOverrides,
    disabledRules: imported.disabledRules
  });
  const clearance = report.violations.find((v) => v.ruleId === 'DRC-CLR-001');
  if (clearance) assert.equal(clearance.severity, 'BLOCKER');

  assert.throws(() => importRulePack(JSON.stringify({ ...pack, version: 99 })), DrcRulePackError);
  assert.throws(() => importRulePack(JSON.stringify({ ...pack, schema: 'other' })), DrcRulePackError);
  assert.throws(() => importRulePack(JSON.stringify({ ...pack, severityOverrides: { 'DRC-CLR-001': 'NOPE' } })), DrcRulePackError);
  assert.throws(() => importRulePack(JSON.stringify({ ...pack, disabledRules: ['DRC-NOPE'] })), DrcRulePackError);
  assert.throws(() => importRulePack('{'), DrcRulePackError);
});

test('0398: every violation carries a registered rule id and IPC/fab reference', () => {
  assert.equal(new Set(listDrcRuleIds()).size, DRC_RULES.length, 'rule ids are unique');
  const report = runDrc(twoDefectBoard());
  assert.ok(report.violations.length > 0);
  for (const violation of report.violations) {
    const rule = getDrcRule(violation.ruleId);
    assert.equal(violation.category, rule.category);
    assert.ok(formatRuleReference(violation.ruleId).startsWith(violation.ruleId));
  }
  assert.match(formatRuleReference('DRC-ELE-001'), /DRC-ELE-001/);
  assert.match(formatRuleReference('DRC-MFG-001', profile('jlcpcb')), /jlcpcb\.com/);
  assert.match(formatRuleReference('DRC-CLR-001'), /ipc\.org/);
});

// ---------------------------------------------------------------------------
// CLI exit codes (0396)
// ---------------------------------------------------------------------------
test('0396: headless CLI returns documented exit codes', () => {
  const dirty = JSON.stringify(twoDefectBoard());
  const clean = JSON.stringify(cleanReferenceBoard());
  const captured: string[] = [];
  const io = { stdin: dirty, stdout: (s: string) => captured.push(s), stderr: (s: string) => captured.push(s) };

  assert.equal(runDrcCli(['--help'], io), DRC_CLI_EXIT.OK);
  assert.equal(runDrcCli([], io), DRC_CLI_EXIT.USAGE);
  assert.equal(runDrcCli(['--stdin', '--format', 'xml'], { ...io, stdin: dirty }), DRC_CLI_EXIT.USAGE);
  assert.equal(runDrcCli(['--stdin'], { ...io, stdin: '{not json' }), DRC_CLI_EXIT.USAGE);
  assert.equal(runDrcCli(['--stdin', '--format', 'json'], { ...io, stdin: dirty }), DRC_CLI_EXIT.VIOLATIONS);
  assert.equal(runDrcCli(['--stdin', '--format', 'json'], { ...io, stdin: clean }), DRC_CLI_EXIT.OK);
  assert.equal(runDrcCli(['--stdin', '--format', 'csv', '--fail-on', 'BLOCKER'], { ...io, stdin: JSON.stringify({ ...cleanReferenceBoard(), pads: [] }) }), DRC_CLI_EXIT.OK);

  // End-to-end process exit codes (real CLI, real files)
  const dir = mkdtempSync(join(tmpdir(), 'schemarick-drc-'));
  const dirtyFile = join(dir, 'dirty.json');
  const cleanFile = join(dir, 'clean.json');
  writeFileSync(dirtyFile, dirty);
  writeFileSync(cleanFile, clean);
  const run = (args: string[]) => spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/drc-cli.ts', ...args], { cwd: process.cwd(), encoding: 'utf8' });
  const dirtyProc = run(['--board', dirtyFile, '--format', 'json']);
  assert.equal(dirtyProc.status, DRC_CLI_EXIT.VIOLATIONS, dirtyProc.stderr);
  const cleanProc = run(['--board', cleanFile, '--format', 'sarif']);
  assert.equal(cleanProc.status, DRC_CLI_EXIT.OK, cleanProc.stderr);
});

// ---------------------------------------------------------------------------
// Corpora (0390, 0391)
// ---------------------------------------------------------------------------
test('0390: 100-board synthetic negative corpus detects every intentional defect', () => {
  const cases = buildSyntheticNegativeCorpus(100);
  assert.equal(cases.length, 100);
  assert.equal(new Set(cases.map((c) => c.defect)).size >= 30, true, 'covers 30+ distinct defect classes');
  const result = evaluateNegativeCorpus(cases);
  assert.equal(result.total, 100);
  assert.deepEqual(result.missed, []);
  assert.equal(result.detected, 100);
  assert.equal(result.pass, true);
});

test('0391: 20-board known-good reference corpus yields zero false positives', () => {
  const boards = buildKnownGoodCorpus(20);
  assert.equal(boards.length, 20);
  const result = evaluateKnownGoodCorpus(boards);
  assert.deepEqual(result.failures, []);
  assert.equal(result.clean, 20);
  assert.equal(result.pass, true);
});
