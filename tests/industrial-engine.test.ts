import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_NET_CLASSES,
  classifyNetName,
  analyzeThermalDerating,
  computeMicrostripImpedance,
  checkLengthSkewPs,
  analyzeBomRisk,
  evaluateReleaseGate,
  runElectricalAssertions,
  IndustrialAuditLog,
  formatSignOffMarkdown
} from '../src/studio/industrial-engine.ts';

test('net class manager classifies power, diff-pair, high-speed, analog and HV nets', () => {
  assert.ok(DEFAULT_NET_CLASSES.length >= 6);
  assert.equal(classifyNetName('VCC').id, 'power');
  assert.equal(classifyNetName('USB_DP').id, 'diff-pair');
  assert.equal(classifyNetName('SPI_SCLK').id, 'high-speed');
  assert.equal(classifyNetName('ADC_SENSE').id, 'analog');
  assert.equal(classifyNetName('AC_MAINS').id, 'high-voltage');
  assert.equal(classifyNetName('NET_42').id, 'default');
});

test('thermal derating flags OK, DERATE_WARN and OVER_TEMP accurately', () => {
  const res = analyzeThermalDerating([
    { ref: 'R1', name: '220R', powerW: 0.05, thetaJaCPerW: 100, maxJunctionC: 150 },
    { ref: 'U1', name: 'LDO', powerW: 1.0, thetaJaCPerW: 90, maxJunctionC: 125 },
    { ref: 'U2', name: 'HOT', powerW: 2.0, thetaJaCPerW: 80, maxJunctionC: 125 }
  ], 25);
  assert.equal(res[0]?.status, 'OK');
  assert.equal(res[1]?.status, 'DERATE_WARN');
  assert.equal(res[2]?.status, 'OVER_TEMP');
});

test('microstrip SI impedance and length skew budget calculations', () => {
  const si = computeMicrostripImpedance({ traceWidthMm: 0.35, dielectricHeightMm: 0.21, pairSpacingMm: 0.2 });
  assert.ok(si.z0Ohm > 30 && si.z0Ohm < 100);
  assert.ok(si.zDiffOhm > si.z0Ohm);
  assert.ok(si.propDelayPsPerMm > 4 && si.propDelayPsPerMm < 10);

  const ok = checkLengthSkewPs(50, 52, si.propDelayPsPerMm, 50);
  assert.equal(ok.withinBudget, true);
  const bad = checkLengthSkewPs(50, 70, si.propDelayPsPerMm, 50);
  assert.equal(bad.withinBudget, false);
});

test('BOM risk rollup counts lifecycle and single-source exposure', () => {
  const risk = analyzeBomRisk([
    { slug: 'r1', qty: 10, unitPriceUsd: 0.01, lifecycle: 'Active', alternateCount: 5 },
    { slug: 'ic1', qty: 1, unitPriceUsd: 2.5, lifecycle: 'NRND', alternateCount: 0 }
  ]);
  assert.equal(risk.totalParts, 11);
  assert.equal(risk.atRiskSkus, 1);
  assert.equal(risk.singleSourceSkus, 1);
  assert.ok(risk.riskScore > 0);
  assert.equal(risk.extendedCostUsd, 2.6);
});

test('release gate blocks on critical failures and passes when clean', () => {
  const blocked = evaluateReleaseGate({
    ercErrors: 1, drcErrors: 0, unroutedAirwires: 0, overTempParts: 0,
    dnpReviewed: true, silkscreenChecked: true, fiducialsPlaced: true, gerbersGenerated: true
  });
  assert.equal(blocked.status, 'BLOCKED');

  const ready = evaluateReleaseGate({
    ercErrors: 0, drcErrors: 0, unroutedAirwires: 0, overTempParts: 0,
    dnpReviewed: true, silkscreenChecked: true, fiducialsPlaced: true, gerbersGenerated: true
  });
  assert.equal(ready.status, 'READY');
  assert.equal(ready.scorePct, 100);
  assert.ok(formatSignOffMarkdown('Demo', ready, []).includes('READY (100%)'));
});

test('electrical assertion runner and JSONL audit log', () => {
  const out = runElectricalAssertions([
    { id: 'v1', label: '5V rail', kind: 'netVoltageInRange', target: '5V', min: 4.75, max: 5.25 },
    { id: 'i1', label: 'LED current', kind: 'currentUnderMax', target: 'LED1', max: 20 },
    { id: 'p1', label: 'R1 power', kind: 'powerUnderRating', target: 'R1', max: 0.25 }
  ], {
    netVoltagesV: { '5V': 5.01 },
    branchCurrentsMa: { LED1: 14.2 },
    partPowerW: { R1: 0.06 }
  });
  assert.equal(out.passed, 3);
  assert.equal(out.failed, 0);

  const log = new IndustrialAuditLog(10);
  log.record('INFO', 'ERC', 'scan-complete', { errors: 0 });
  assert.equal(log.list().length, 1);
  assert.ok(log.toJsonl().includes('scan-complete'));
});
