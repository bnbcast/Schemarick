import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSiReport, buildConsoleSiReport, siReportToJson, siReportToCsv, parseSiReportCsv } from '../src/studio/pcb-si-report.ts';
import { crossCheckMicrostripImpedance } from '../src/studio/pcb-si-impedance.ts';
import { creepageRequirementMm, dcIrDrop, estimateCrosstalk, boardEdgeEmiWarnings, checkStubLengths } from '../src/studio/pcb-si-integrity.ts';
import { matchByteLaneDelays } from '../src/studio/pcb-diff-pair.ts';

/* 0345: structured SI/impedance/IR-drop report export (JSON + CSV). */
test('0345 SI report aggregates findings and exports structured JSON and CSV', () => {
  const report = buildSiReport({
    projectName: 'Demo',
    impedance: [crossCheckMicrostripImpedance(0.35, 0.21, 0.035, 4.3)],
    irDrop: [{ id: 'VCC_RAIL', result: dcIrDrop({ lengthMm: 100, widthMm: 1, copperOz: 1, currentA: 1 }) }],
    crosstalk: [{ id: 'SPI', result: estimateCrosstalk({ spacingMm: 0.05, dielectricHeightMm: 0.2, er: 4.4, coupledLengthMm: 50, riseTimePs: 20 }) }],
    byteLanes: matchByteLaneDelays([
      { id: 'DDR', psPerMm: 6, maxSkewPs: 20, members: [{ net: 'DQ0', lengthMm: 50 }, { net: 'DQ1', lengthMm: 52 }] }
    ]),
    creepage: [{ id: 'MAINS', result: creepageRequirementMm(250, { coated: false, pollutionDegree: 2 }) }],
    emi: boardEdgeEmiWarnings([{ id: 'CLK', netId: 'CLK', kind: 'clock', points: [{ x: 2, y: 10 }, { x: 8, y: 10 }], dielectricHeightMm: 0.2 }], { width: 40, height: 30 }),
    stubWarnings: checkStubLengths([{ netId: 'CLK', stubLengthMm: 50, psPerMm: 6, frequencyMhz: 100, riseTimePs: 500, kind: 'clock' }])
  });
  assert.equal(report.title, 'Signal Integrity / IR-Drop Report');
  assert.equal(report.projectName, 'Demo');
  assert.equal(report.formatVersion, 1);
  assert.deepEqual(report.sections.map((s) => s.id), ['impedance', 'ir-drop', 'crosstalk', 'length-matching', 'creepage', 'emi', 'stubs']);
  const creepage = report.sections.find((s) => s.id === 'creepage');
  assert.equal(creepage?.rows[0]?.fields.requiredMm, 1.25);
  const lanes = report.sections.find((s) => s.id === 'length-matching');
  assert.equal(lanes?.rows.length, 3, 'group row + one row per member');
  assert.equal(lanes?.rows[1]?.fields.deltaPs, 12);
  assert.ok(report.summary.warnings >= 1, 'near-edge clock + risky crosstalk + stub should warn');
  assert.ok(report.summary.errors >= 1, 'high crosstalk risk counts as an error');
  assert.equal(report.summary.pass, false);

  const json = siReportToJson(report);
  const parsed = JSON.parse(json) as typeof report;
  assert.deepEqual(parsed, report);
  assert.match(json, /"formatVersion": 1/);

  const csv = siReportToCsv(report);
  assert.match(csv, /^section,item,field,value/);
  assert.match(csv, /\r\n/);
  const rows = parseSiReportCsv(csv);
  const expectedFields = report.sections.reduce((n, s) => n + s.rows.reduce((m, r) => m + Object.keys(r.fields).length, 0), 0);
  assert.equal(rows.length, expectedFields);
  assert.ok(rows.some((r) => r.section === 'creepage' && r.field === 'requiredMm' && r.value === '1.25'));
  assert.ok(rows.some((r) => r.section === 'stubs' && r.field === 'severity' && r.value === 'warn'));
  // Commas inside values must be quoted and survive the CSV round-trip.
  assert.ok(csv.includes('"'));
  const basisRow = rows.find((r) => r.section === 'creepage' && r.field === 'basis');
  assert.ok(basisRow && basisRow.value.includes(','), 'creepage basis carries a comma and must round-trip');
});

test('0345 console SI report assembles the SI tab values into exportable sections', () => {
  const report = buildConsoleSiReport({
    projectName: 'Console',
    traceWidthMm: 0.25,
    dielectricHeightMm: 0.21,
    pairGapMm: 0.2,
    lengthAMm: 42,
    lengthBMm: 43.2,
    irCurrentA: 0.5,
    creepageVoltageV: 50,
    probeNet: 'USB_DP',
    psPerMm: 6
  });
  assert.deepEqual(report.sections.map((s) => s.id), ['impedance', 'ir-drop', 'crosstalk', 'length-matching', 'creepage', 'stubs']);
  const json = JSON.parse(siReportToJson(report)) as typeof report;
  assert.equal(json.projectName, 'Console');
  assert.equal(json.sections.find((s) => s.id === 'ir-drop')?.rows[0]?.item, 'IR:USB_DP');
  assert.ok(Number(json.sections.find((s) => s.id === 'ir-drop')?.rows[0]?.fields.dropMv ?? 0) > 0);
  const lanes = json.sections.find((s) => s.id === 'length-matching');
  assert.equal(lanes?.rows[0]?.fields.skewPs, 7.2);
  assert.equal(json.sections.find((s) => s.id === 'creepage')?.rows[0]?.fields.voltageV, 50);
  assert.equal(json.sections.find((s) => s.id === 'stubs')?.rows[0]?.fields.stubLengthMm, 1.2);
  const rows = parseSiReportCsv(siReportToCsv(report));
  assert.ok(rows.some((r) => r.section === 'impedance' && r.field === 'withinTolerance'));
  assert.ok(rows.some((r) => r.section === 'stubs' && r.field === 'severity'));
  const noCreepage = buildConsoleSiReport({
    projectName: 'Console',
    traceWidthMm: 0.25,
    dielectricHeightMm: 0.21,
    pairGapMm: 0.2,
    lengthAMm: 10,
    lengthBMm: 10,
    irCurrentA: 0,
    creepageVoltageV: 0,
    probeNet: 'N',
    psPerMm: 6
  });
  assert.equal(noCreepage.sections.some((s) => s.id === 'creepage'), false);
});

test('0345 empty input produces a valid empty report', () => {
  const report = buildSiReport({ projectName: 'Empty' });
  assert.deepEqual(report.sections, []);
  assert.deepEqual(report.summary, { warnings: 0, errors: 0, pass: true });
  assert.equal(parseSiReportCsv(siReportToCsv(report)).length, 0);
  assert.doesNotThrow(() => JSON.parse(siReportToJson(report)));
});
