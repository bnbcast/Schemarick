import test from 'node:test';
import assert from 'node:assert/strict';
import type { CircuitInstance, ComponentDef, Netlist } from '../src/types/schemarick.d.ts';
import {
  annotateInstances,
  checkDuplicateRefdes,
  checkDanglingNets,
  checkHiddenPowerPins,
  checkIndustrialMetadata,
  checkMultiUnitConflicts,
  checkNoConnectPins,
  checkOutputConflicts,
  checkPinPadMapping,
  checkUndrivenPowerInputs,
  classifyPinElectricalType,
  ercReportCsv,
  ercReportJson,
  ercReportPdf,
  ercReportSarif,
  ErcProfileStore,
  ErcWaiverList,
  lintComponentValues,
  normalizePinElectricalType,
  parseSiValue,
  renderTitleBlockSvg,
  validateFootprintMappings,
  type AnnotationInstance,
  type ErcIssue
} from '../src/studio/schematic-tools.ts';
import {
  checkGroundDomainShorts,
  checkOffGridPins,
  cleanWirePolyline,
  computeJunctionDots,
  findOffGridPins,
  findOverlappingWireSegments,
  isGroundDomain,
  isOnSchematicGrid,
  powerRailRule,
  renderNoteBoxSvg,
  samePowerDomain
} from '../src/studio/schematic-extras.ts';
import {
  dedupeSheetReferences,
  detectSheetCycles,
  diffKicadNetlists,
  diffPairBase,
  expandBusNotation,
  exportKicadNetlistSExpr,
  findNetNameCollisions,
  normalizeNetName,
  OffPageConnectorRegistry,
  pairDifferentialNets,
  parseBusExpression,
  parseKicadNetlistSExpr,
  resolveNetLabelCollisions,
  sanitizeNetNameAscii,
  scopeNetLabel,
  sheetScopedPrefix,
  snapSchematicGrid,
  validateBusEntry,
  validateBusSyntax,
  validateSheetPins,
  type SheetEdge
} from '../src/studio/eda-format-tools.ts';
import {
  buildBomRows,
  exportBomCsv,
  exportCplCsv,
  exportInteractiveHtmlBom,
  exportIpcD356,
  exportKicadNetlist,
  exportSpiceNetlist,
  netNameMapFromLabels,
  renderSchematicSvg,
  resolveExportNetNames,
  runErc,
  type LogicFmtLike
} from '../src/studio/schematic.ts';

function makeNetlist(groups: Array<Array<{ inst: string; pin: string }>>): Netlist {
  const list = groups.map((pins) => ({ pins, volts: null as number | null }));
  const index = new Map<string, number>();
  list.forEach((net, i) => net.pins.forEach((p) => index.set(`${p.inst}:${p.pin}`, i)));
  return { list, netOf: (instId, pinId) => index.get(`${instId}:${pinId}`) ?? -1 };
}

const fmt: LogicFmtLike = {
  fmtOhms: (o) => `${o}Ω`,
  fmtFarad: (f) => `${f}F`,
  fmtHenry: (h) => `${h}H`
};

const resistorDef: ComponentDef = {
  slug: 'r-1k',
  name: 'Resistor',
  cat: 'Passive Components',
  pins: [
    { id: '1', name: '1', type: 'passive' },
    { id: '2', name: '2', type: 'passive' }
  ],
  sim: { behavior: 'resistor' }
};

const bySlug = new Map<string, ComponentDef>([['r-1k', resistorDef]]);

const instA: CircuitInstance = { id: 'a', k: 'R1', slug: 'r-1k', x: 0, y: 0, params: { ohms: 1000 } };
const instB: CircuitInstance = { id: 'b', k: 'R2', slug: 'r-1k', x: 100, y: 0, params: { ohms: 2200 } };

/* ------------------------- annotation & reference designators ------------------------- */

test('annotateInstances preserves locked refs and keeps multi-unit suffixes on one number', () => {
  const out = annotateInstances([
    { id: '1', k: 'U1A', slug: 'opamp', x: 0, y: 0, params: {} },
    { id: '2', k: 'U1B', slug: 'opamp', x: 10, y: 0, params: {} },
    { id: '3', k: 'R5', slug: 'resistor-1k', x: 0, y: 10, params: {}, locked: true },
    { id: '4', k: 'R?', slug: 'resistor-1k', x: 10, y: 10, params: {} }
  ] as AnnotationInstance[]);
  const ref = (id: string) => out.find((i) => i.id === id)?.k;
  assert.equal(ref('1'), 'U1A');
  assert.equal(ref('2'), 'U1B');
  assert.equal(ref('3'), 'R5');
  assert.equal(ref('4'), 'R1', 'new refs must skip the locked R5 number');
});

test('annotateInstances lets a locked unit pin the shared base for its sibling units', () => {
  const out = annotateInstances([
    { id: 'a', k: 'U7B', slug: 'opamp', x: 0, y: 0, params: {}, locked: true, unit: 'B', partGroup: 'g1' },
    { id: 'b', k: 'U?A', slug: 'opamp', x: 1, y: 0, params: {}, unit: 'A', partGroup: 'g1' }
  ] as AnnotationInstance[]);
  assert.equal(out.find((i) => i.id === 'a')?.k, 'U7B');
  assert.equal(out.find((i) => i.id === 'b')?.k, 'U7A');
});

test('checkDuplicateRefdes flags duplicates across sheets but not distinct multi-units', () => {
  const issues = checkDuplicateRefdes([
    { id: '1', k: 'R1', sheet: 'A' },
    { id: '2', k: 'R1', sheet: 'B' },
    { id: '3', k: 'U2A' },
    { id: '4', k: 'U2B' }
  ]);
  assert.equal(issues.length, 1);
  assert.match(issues[0]?.message ?? '', /R1/);
  assert.match(issues[0]?.message ?? '', /A, B/);
  assert.equal(issues[0]?.severity, 'error');
});

test('checkMultiUnitConflicts reports duplicate/missing units, mixed symbols and footprints', () => {
  const issues = checkMultiUnitConflicts([
    {
      partGroup: 'g1',
      refBase: 'U1',
      requiredUnits: ['P'],
      members: [
        { instanceId: 'a', unit: 'A', slug: 'opamp', footprint: 'SOIC-8' },
        { instanceId: 'b', unit: 'A', slug: 'opamp', footprint: 'DIP-8' }
      ]
    },
    { partGroup: 'g2', refBase: 'U1', members: [{ instanceId: 'c', unit: 'A', slug: 'opamp' }] }
  ]);
  const rules = issues.map((i) => i.rule);
  for (const expected of ['MULTI_UNIT_DUPLICATE', 'MULTI_UNIT_MISSING', 'MULTI_UNIT_FOOTPRINT_MISMATCH', 'MULTI_UNIT_REF_CONFLICT']) {
    assert.ok(rules.includes(expected), `missing ${expected} in ${rules.join(',')}`);
  }
  const symbolIssues = checkMultiUnitConflicts([
    {
      partGroup: 'g',
      refBase: 'U9',
      members: [
        { instanceId: 'x', unit: 'A', slug: 'opamp' },
        { instanceId: 'y', unit: 'B', slug: 'comparator' }
      ]
    }
  ]);
  assert.ok(symbolIssues.some((i) => i.rule === 'MULTI_UNIT_SYMBOL_MISMATCH'));
});

/* ------------------------------- pin electrical types ------------------------------- */

test('pin electrical types cover all nine categories with alias normalization', () => {
  assert.equal(normalizePinElectricalType('tri-state'), 'tri_state');
  assert.equal(normalizePinElectricalType('open collector'), 'open_collector');
  assert.equal(normalizePinElectricalType('PWR_OUT'), 'power_out');
  assert.equal(normalizePinElectricalType('bogus'), null);
  assert.equal(classifyPinElectricalType({ id: 'VCC', type: 'power' }), 'power_in');
  assert.equal(classifyPinElectricalType({ id: 'GND', type: 'gnd' }), 'power_in');
  assert.equal(classifyPinElectricalType({ id: 'SDA', type: 'i2c' }), 'bidirectional');
  assert.equal(classifyPinElectricalType({ id: 'AO', type: 'analog-out' }), 'output');
  assert.equal(classifyPinElectricalType({ id: 'AI', type: 'analog-in' }), 'input');
  assert.equal(classifyPinElectricalType({ id: 'NC1', name: 'NC' }), 'no_connect');
  assert.equal(classifyPinElectricalType({ id: 'X', electricalType: 'open-collector' }), 'open_collector');
  assert.equal(classifyPinElectricalType({ id: 'TX' }), 'output');
});

test('checkOutputConflicts separates output and power-output conflicts with configurable severity', () => {
  const pins = [
    { instanceId: 'U1', pin: '1', net: 'SIG', direction: 'out' as const },
    { instanceId: 'U2', pin: '1', net: 'SIG', direction: 'out' as const },
    { instanceId: 'PS1', pin: '1', net: 'PWR', direction: 'pwr_out' as const },
    { instanceId: 'PS2', pin: '1', net: 'PWR', direction: 'pwr_out' as const }
  ];
  const found = checkOutputConflicts(pins);
  assert.equal(found.filter((f) => f.code === 'OUT_CONFLICT').length, 1);
  assert.equal(found.filter((f) => f.code === 'PWR_CONFLICT').length, 1);
  const off = checkOutputConflicts(pins, { outputSeverity: 'off' });
  assert.equal(off.some((f) => f.code === 'OUT_CONFLICT' && f.net === 'SIG'), false);
  const warning = checkOutputConflicts(pins, { outputSeverity: 'warning' });
  assert.equal(warning.find((f) => f.code === 'OUT_CONFLICT' && f.net === 'SIG')?.severity, 'warning');
  const openCollector = checkOutputConflicts([
    { instanceId: 'A', pin: '1', net: 'I2C', direction: 'open_collector' as never },
    { instanceId: 'B', pin: '1', net: 'I2C', direction: 'open_collector' as never }
  ]);
  assert.equal(openCollector.length, 0, 'wired-AND open collectors are not a conflict');
});

test('checkUndrivenPowerInputs honours PWR_FLAG and real drivers', () => {
  const undriven = checkUndrivenPowerInputs([
    { instanceId: 'U1', pin: 'VCC', net: 'VCC', direction: 'pwr_in' },
    { instanceId: 'U2', pin: 'IN', net: 'SIG', direction: 'in' }
  ]);
  assert.ok(undriven.some((f) => f.code === 'UNDRIVEN_PWR'));
  assert.ok(undriven.some((f) => f.code === 'UNDRIVEN_INPUT'));

  assert.equal(
    checkUndrivenPowerInputs([{ instanceId: 'U1', pin: 'VCC', net: 'VCC', direction: 'pwr_in' }], {
      pwrFlagNets: ['vcc']
    }).length,
    0
  );
  assert.equal(
    checkUndrivenPowerInputs([
      { instanceId: 'U1', pin: 'VCC', net: 'VCC', direction: 'pwr_in' },
      { instanceId: 'PS1', pin: 'OUT', net: 'VCC', direction: 'pwr_out' }
    ]).length,
    0
  );
});

test('checkNoConnectPins enforces zero attachments on X-flagged pins', () => {
  assert.equal(checkNoConnectPins([{ instanceId: 'U1', pin: '5', noConnect: true }]).length, 0);
  assert.equal(checkNoConnectPins([{ instanceId: 'U1', pin: '5', noConnect: true, attachedWires: 1 }]).length, 1);
  assert.equal(checkNoConnectPins([{ instanceId: 'U1', pin: '5', noConnect: true, attachedLabels: 2 }]).length, 1);
  assert.equal(checkNoConnectPins([{ instanceId: 'U1', pin: '5', noConnect: false, attachedWires: 1 }]).length, 0);
});

test('checkDanglingNets reports single-pin nets, self wires, empty nets and loose labels', () => {
  const issues = checkDanglingNets({
    nets: [
      { id: 1, pins: ['U1.1'] },
      { id: 2, pins: [] }
    ],
    wires: [{ a: 'U1.1', b: 'U1.1' }],
    labels: [{ name: 'CLK', attachedPins: 0 }]
  });
  assert.deepEqual(issues.map((i) => i.rule).sort(), ['DANGLING_NET', 'EMPTY_NET', 'SINGLE_NODE_WIRE', 'UNCONNECTED_LABEL']);
});

/* ---------------------------- footprints, pads and values ---------------------------- */

test('validateFootprintMappings rejects missing and malformed footprints', () => {
  const issues = validateFootprintMappings([
    { id: '1', k: 'R1', slug: 'r', params: { footprint: 'R_0805' } },
    { id: '2', k: 'R2', slug: 'r', params: {} },
    { id: '3', k: 'R3', slug: 'r', footprint: 'bad footprint' }
  ]);
  assert.deepEqual(issues.map((i) => i.rule), ['MISSING_FOOTPRINT', 'INVALID_FOOTPRINT']);
});

test('checkPinPadMapping verifies 100% symbol-pin to footprint-pad coverage', () => {
  assert.deepEqual(checkPinPadMapping(['1', '2', '3'], ['1', '2']), {
    ok: false,
    unmappedPins: ['3'],
    extraPads: [],
    duplicatePins: []
  });
  assert.deepEqual(checkPinPadMapping(['1', '2'], ['1', '2', '3']).extraPads, ['3']);
  assert.equal(checkPinPadMapping(['1', '1'], ['1']).ok, false);
  assert.equal(checkPinPadMapping(['1', '2'], ['1', '2']).ok, true);
});

test('parseSiValue parses strict SI notation and rejects garbage', () => {
  const cases: Array<[string, number, string]> = [
    ['4k7', 4700, 'resistance'],
    ['2M2', 2.2e6, 'resistance'],
    ['10uF', 10e-6, 'capacitance'],
    ['100n', 100e-9, 'capacitance'],
    ['1R5', 1.5, 'resistance'],
    ['1n5', 1.5e-9, 'capacitance'],
    ['2.2k', 2200, 'resistance']
  ];
  for (const [raw, expected, kind] of cases) {
    const parsed = parseSiValue(raw);
    assert.equal(parsed.valid, true, raw);
    assert.ok(Math.abs((parsed.value ?? 0) - expected) / Math.max(1e-30, Math.abs(expected)) < 1e-9, raw);
    assert.equal(parsed.kind, kind, raw);
  }
  assert.equal(parseSiValue('').valid, false);
  assert.equal(parseSiValue('10k7k').valid, false);
  assert.equal(parseSiValue('4x7').valid, false);
  assert.equal(parseSiValue('-1k').valid, false);
  assert.equal(parseSiValue('1'.repeat(40)).valid, false);
  assert.equal(parseSiValue('10M').ambiguous, true);
  assert.equal(parseSiValue('10m').ambiguous, true);
  assert.equal(parseSiValue('10F').ambiguous, true);
  assert.equal(parseSiValue('10uF').ambiguous, false);
});

test('lintComponentValues flags invalid, ambiguous and zero values', () => {
  const issues = lintComponentValues([
    { ref: 'R1', value: '10M' },
    { ref: 'R2', value: 'banana' },
    { ref: 'R3', value: '0R' }
  ]);
  assert.deepEqual(issues.map((i) => i.rule).sort(), ['VALUE_AMBIGUOUS', 'VALUE_INVALID', 'VALUE_ZERO']);
});

/* ---------------------------------- ERC exclusions ---------------------------------- */

test('ErcWaiverList scoped exclusions reject blank/global disables and round-trip the audit trail', () => {
  const waivers = new ErcWaiverList();
  assert.equal(waivers.addExclusion('', { instanceId: 'U1' }, 'reason'), false);
  assert.equal(waivers.addExclusion('*', { instanceId: 'U1' }, 'reason'), false);
  assert.equal(waivers.addExclusion('DUPLICATE_REFDES', {}, 'reason'), false);
  assert.equal(waivers.addExclusion('DUPLICATE_REFDES', { instanceId: 'U1' }, '   '), false);
  assert.equal(waivers.addExclusion('DUPLICATE_REFDES', { instanceId: 'U1', pin: '3' }, 'known split part', '2026-01-01'), true);
  assert.equal(waivers.addExclusion('DUPLICATE_REFDES', { instanceId: 'U1', pin: '3' }, 'again'), false, 'duplicates rejected');
  assert.equal(waivers.isExcluded('duplicate_refdes', { instanceId: 'U1', pin: '3', net: 'X' }), true);
  assert.equal(waivers.isExcluded('DUPLICATE_REFDES', { instanceId: 'U1', pin: '4' }), false);
  assert.equal(waivers.isExcluded('OTHER_RULE', { instanceId: 'U1', pin: '3' }), false);

  const restored = ErcWaiverList.fromJSON(waivers.toJSON());
  assert.deepEqual(restored.auditTrail(), waivers.auditTrail());
  assert.equal(restored.auditTrail()[0]?.reason, 'known split part');
});

/* --------------------------------- title block --------------------------------- */

test('renderTitleBlockSvg auto-populates fields and escapes XML while keeping Unicode text', () => {
  const svg = renderTitleBlockSvg(
    {
      title: 'A&B <main>',
      author: 'Zoë Ünïcode',
      company: 'ACME & Sons',
      approval: 'QA <Lead>',
      revision: 'B',
      date: '2026-01-02',
      sheetIndex: 2,
      sheetTotal: 5
    },
    0,
    0
  );
  assert.match(svg, /A&amp;B &lt;main&gt;/);
  assert.match(svg, /Author: Zoë Ünïcode/);
  assert.match(svg, /ACME &amp; Sons/);
  assert.match(svg, /Approval: QA &lt;Lead&gt;/);
  assert.match(svg, /Rev: B/);
  assert.match(svg, /Sheet 2 \/ 5/);
  assert.match(svg, /Date: 2026-01-02/);
  assert.match(renderNoteBoxSvg('Résumé <ok> & more', 0, 0), /Résumé &lt;ok&gt; &amp; more/);
});

/* ------------------------------ ERC report formats ------------------------------ */

const sampleIssues: ErcIssue[] = [
  {
    rule: 'DUPLICATE_REFDES',
    severity: 'error',
    message: 'Duplicate R1, with "quotes" and, commas',
    location: { instanceId: 'a', sheet: 'root' }
  },
  { rule: 'VALUE_AMBIGUOUS', severity: 'warning', message: 'R2: 10M is ambiguous', location: { instanceId: 'b', pin: '1' } },
  { rule: 'DANGLING_NET', severity: 'info', message: 'Net 9 has one pin', location: { net: '9' } }
];

test('ERC report exports produce valid JSON, CSV, SARIF and PDF', () => {
  const meta = { project: 'demo', generatedAt: '2026-01-01T00:00:00.000Z', toolVersion: '3.5.2' };

  const json = JSON.parse(ercReportJson(sampleIssues, meta));
  assert.equal(json.summary.error, 1);
  assert.equal(json.summary.warning, 1);
  assert.equal(json.summary.info, 1);
  assert.equal(json.issues.length, 3);

  const csv = ercReportCsv(sampleIssues);
  assert.ok(csv.startsWith('Rule,Severity,Message,Instance,Pin,Net,Sheet\n'));
  assert.ok(csv.includes('"Duplicate R1, with ""quotes"" and, commas"'));
  assert.equal(csv.trim().split('\n').length, 4);

  const sarif = JSON.parse(ercReportSarif(sampleIssues, meta));
  assert.equal(sarif.version, '2.1.0');
  assert.equal(sarif.runs[0]?.tool.driver.name, 'Schemarick Studio');
  assert.equal(sarif.runs[0]?.results.length, 3);
  assert.deepEqual(sarif.runs[0]?.tool.driver.rules.map((r: { id: string }) => r.id), [
    'DANGLING_NET',
    'DUPLICATE_REFDES',
    'VALUE_AMBIGUOUS'
  ]);
  assert.equal(sarif.runs[0]?.results.find((r: { ruleId: string }) => r.ruleId === 'DUPLICATE_REFDES').level, 'error');

  const pdf = ercReportPdf(sampleIssues, meta);
  assert.ok(pdf.startsWith('%PDF-1.4'));
  assert.ok(pdf.endsWith('%%EOF\n'));
  assert.match(pdf, /\/Type \/Catalog/);
  const xref = /startxref\n(\d+)/.exec(pdf);
  assert.ok(xref, 'PDF has a startxref offset');
  assert.equal(pdf.slice(Number(xref[1]), Number(xref[1]) + 4), 'xref');
  assert.match(pdf, /Summary: 1 error\\\(s\\\), 1 warning\\\(s\\\), 1 info/);
  assert.equal(/[^\x00-\x7F]/.test(pdf), false, 'PDF stays byte-safe ASCII');
});

test('ERC PDF paginates large reports and still ends with a valid xref', () => {
  const many: ErcIssue[] = Array.from({ length: 120 }, (_, i) => ({
    rule: 'R',
    severity: 'warning',
    message: `Issue number ${i} with a reasonably long message to exercise wrapping behavior in the PDF writer.`
  }));
  const pdf = ercReportPdf(many, { generatedAt: '2026-01-01T00:00:00.000Z' });
  assert.ok((pdf.match(/\/Type \/Page\b/g) ?? []).length >= 3, 'multi-page output');
  const xref = /startxref\n(\d+)/.exec(pdf);
  assert.ok(xref);
  assert.equal(pdf.slice(Number(xref[1]), Number(xref[1]) + 4), 'xref');
});

/* ------------------------------- ERC rule profiles ------------------------------- */

test('ErcProfileStore persists per-project profiles and applies overrides', () => {
  const store = new ErcProfileStore();
  assert.equal(store.get('p1'), 'strict-industrial');
  store.set('p1', 'relaxed-prototyping');
  store.set('p2', 'strict-industrial');
  assert.equal(store.get('p1'), 'relaxed-prototyping');

  const restored = ErcProfileStore.fromJSON(store.toJSON());
  assert.deepEqual(restored.list(), store.list());
  assert.equal(restored.get('p1'), 'relaxed-prototyping');

  const relaxed = restored.apply('p1', sampleIssues);
  assert.equal(relaxed.find((i) => i.rule === 'VALUE_AMBIGUOUS')?.severity, 'warning');
  const strict = restored.apply('p2', sampleIssues);
  assert.equal(strict.find((i) => i.rule === 'VALUE_AMBIGUOUS')?.severity, 'error');
  assert.equal(strict.find((i) => i.rule === 'DUPLICATE_REFDES')?.severity, 'error');

  const bad = ErcProfileStore.fromJSON('{not json');
  assert.deepEqual(bad.list(), []);
});

/* ------------------------- hidden power pins & industrial meta ------------------------- */

test('checkHiddenPowerPins warns on unmapped and off-rail hidden VCC/GND pins', () => {
  const issues = checkHiddenPowerPins(
    [
      { instanceId: 'u1', ref: 'U1', pin: 'VCC', unit: 'A', net: '5V' },
      { instanceId: 'u2', ref: 'U2', pin: 'GND', unit: 'B', net: 'GND' },
      { instanceId: 'u3', ref: 'U3', pin: 'VCC', unit: 'C' },
      { instanceId: 'u4', ref: 'U4', pin: 'VCC', unit: 'A', net: 'SIG' }
    ],
    ['5V', 'GND', '3V3']
  );
  assert.equal(issues.length, 2);
  assert.deepEqual(issues.map((i) => i.rule), ['HIDDEN_POWER_UNMAPPED', 'HIDDEN_POWER_OFF_RAIL']);
  assert.match(issues[1]?.message ?? '', /U4A\.VCC/);
});

test('checkIndustrialMetadata escalates missing MPN/ratings under the strict profile', () => {
  const strict = checkIndustrialMetadata([{ id: '1', k: 'R1', meta: {} }], 'strict-industrial');
  assert.deepEqual(strict.map((i) => i.rule), ['MISSING_MPN', 'MISSING_VOLTAGE_RATING', 'MISSING_POWER_RATING']);
  assert.equal(strict[0]?.severity, 'error');

  const relaxed = checkIndustrialMetadata([{ id: '1', k: 'R1', meta: {} }], 'relaxed-prototyping');
  assert.equal(relaxed.every((i) => i.severity === 'info'), true);

  const complete = checkIndustrialMetadata(
    [{ id: '1', k: 'R1', meta: { mpn: 'RC0805-1K', voltageRatingV: 50, powerRatingW: 0.125 } }],
    'strict-industrial'
  );
  assert.deepEqual(complete, []);

  const invalid = checkIndustrialMetadata(
    [{ id: '1', k: 'R1', meta: { mpn: 'X', voltageRatingV: Number.NaN, powerRatingW: -1 } }],
    'strict-industrial'
  );
  assert.equal(invalid.filter((i) => i.rule !== 'MISSING_MPN').length, 2);
});

/* ---------------------------------- power domains ---------------------------------- */

test('power rail domain rules cover all global rails and grounds explicitly', () => {
  for (const net of ['VCC', '3V3', '5V', '12V', 'VBAT']) {
    const rule = powerRailRule(net);
    assert.equal(rule.ground, false, net);
    assert.notEqual(rule.domain, 'unknown', net);
    assert.equal(typeof rule.voltageV, 'number', net);
  }
  for (const net of ['GND', 'AGND', 'DGND', 'PGND']) {
    const rule = powerRailRule(net);
    assert.equal(rule.ground, true, net);
    assert.equal(isGroundDomain(rule.domain), true, net);
    assert.equal(rule.voltageV, 0, net);
  }
  assert.equal(powerRailRule('+5V').domain, 'rail5v');
  assert.equal(powerRailRule('vss').domain, 'gnd');
  assert.equal(powerRailRule('weird').domain, 'unknown');
  assert.equal(samePowerDomain('+3V3', '3.3V'), true);
  assert.equal(samePowerDomain('AGND', 'DGND'), false);
  assert.equal(samePowerDomain('GND', 'AGND'), false);
});

test('checkGroundDomainShorts requires a net tie between distinct ground domains', () => {
  const shorted = checkGroundDomainShorts([{ netId: 1, labels: ['AGND', 'DGND'] }]);
  assert.equal(shorted.length, 1);
  assert.equal(shorted[0]?.rule, 'GROUND_DOMAIN_SHORT');
  assert.equal(shorted[0]?.severity, 'error');

  assert.equal(
    checkGroundDomainShorts([{ netId: 1, labels: ['AGND', 'DGND'] }], [{ netA: 'AGND', netB: 'DGND' }]).length,
    0
  );
  assert.equal(
    checkGroundDomainShorts([{ netId: 1, labels: ['AGND', 'GND'] }], [{ netA: 'AGND', netB: 'DGND' }]).length,
    1
  );
  assert.equal(checkGroundDomainShorts([{ netId: 1, labels: ['GND', 'GND'] }]).length, 0);
  assert.equal(checkGroundDomainShorts([{ netId: 1, labels: ['5V', '3V3'] }]).length, 0);
});

/* ------------------------------ junctions & wire cleanup ------------------------------ */

test('computeJunctionDots creates a dot iff 3+ wire/pin endpoints coincide', () => {
  assert.deepEqual(computeJunctionDots([{ x: 0, y: 0 }, { x: 0, y: 0 }]), []);
  assert.deepEqual(computeJunctionDots([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }]), [{ x: 0, y: 0, count: 3 }]);
  assert.deepEqual(computeJunctionDots([{ x: 0, y: 0 }, { x: 0, y: 0 }], [{ x: 0, y: 0 }]), [{ x: 0, y: 0, count: 3 }]);
  assert.deepEqual(computeJunctionDots([{ x: 0, y: 0 }, { x: 10, y: 10 }], [{ x: 0, y: 0 }]), []);
  assert.deepEqual(
    computeJunctionDots([{ x: Number.NaN, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }]),
    [{ x: 0, y: 0, count: 3 }]
  );
  // crossing wires at their midpoints share no endpoint: never a junction
  assert.deepEqual(computeJunctionDots([{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 }]), []);
});

test('renderSchematicSvg draws a junction dot for a pin with two wires and none for a plain pin', () => {
  const instances: CircuitInstance[] = [
    { id: 'a', k: 'R1', slug: 'r-1k', x: 0, y: 0, params: {} },
    { id: 'b', k: 'R2', slug: 'r-1k', x: 100, y: 0, params: {} }
  ];
  const twoWires = [
    { a: { inst: 'a', pin: '1' }, b: { inst: 'b', pin: '1' } },
    { a: { inst: 'a', pin: '1' }, b: { inst: 'b', pin: '2' } }
  ];
  const svg = renderSchematicSvg(instances, twoWires, null, bySlug, fmt);
  assert.equal(typeof svg, 'string');
  assert.equal(((svg as string).match(/<circle[^>]*r="3\.4"/g) ?? []).length, 1);

  const firstWire = twoWires[0];
  assert.ok(firstWire);
  const oneWire = [firstWire];
  const plain = renderSchematicSvg(instances, oneWire, null, bySlug, fmt) as string;
  assert.equal((plain.match(/<circle[^>]*r="3\.4"/g) ?? []).length, 0);
});

test('cleanWirePolyline removes zero-length and collinear vertices but keeps reversals', () => {
  const cleaned = cleanWirePolyline([
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 5, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 5 }
  ]);
  assert.deepEqual(cleaned.points, [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }]);
  assert.equal(cleaned.removedZeroLength, 1);
  assert.equal(cleaned.removedCollinear, 1);
  assert.deepEqual(cleanWirePolyline([{ x: 0, y: 0 }, { x: 0, y: 0 }]).points, []);
  assert.deepEqual(
    cleanWirePolyline([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 0 }]).points,
    [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 0 }]
  );
});

test('findOverlappingWireSegments reports duplicates and partial collinear overlaps only', () => {
  const overlaps = findOverlappingWireSegments([
    { wire: 1, a: { x: 0, y: 0 }, b: { x: 10, y: 0 } },
    { wire: 2, a: { x: 10, y: 0 }, b: { x: 0, y: 0 } },
    { wire: 3, a: { x: 5, y: 0 }, b: { x: 15, y: 0 } },
    { wire: 4, a: { x: 0, y: 5 }, b: { x: 10, y: 5 } },
    { wire: 5, a: { x: 10, y: 0 }, b: { x: 20, y: 0 } }
  ]);
  assert.deepEqual(overlaps, [
    { a: 1, b: 2, kind: 'duplicate' },
    { a: 1, b: 3, kind: 'overlap' },
    { a: 2, b: 3, kind: 'overlap' },
    { a: 3, b: 5, kind: 'overlap' }
  ]);
});

test('grid helpers detect off-grid pins and tolerate float noise', () => {
  assert.deepEqual(snapSchematicGrid(123, 188, 100), { x: 100, y: 200 });
  assert.deepEqual(snapSchematicGrid(13, 26, 25), { x: 25, y: 25 });
  assert.equal(isOnSchematicGrid(100), true);
  assert.equal(isOnSchematicGrid(100.0000001), true);
  assert.equal(isOnSchematicGrid(150), false);
  assert.equal(isOnSchematicGrid(Number.NaN), false);
  assert.deepEqual(
    findOffGridPins([
      { ref: 'U1', pin: '1', x: 100, y: 200 },
      { ref: 'U1', pin: '2', x: 123, y: 200 }
    ]),
    [{ ref: 'U1', pin: '2', x: 123, y: 200, dx: 23, dy: 0 }]
  );
  const erc = checkOffGridPins([
    { ref: 'U1', pin: '1', x: 100, y: 200 },
    { ref: 'U1', pin: '2', x: 123, y: 200 }
  ]);
  assert.equal(erc.length, 1);
  assert.equal(erc[0]?.rule, 'OFF_GRID_PIN');
  assert.equal(erc[0]?.severity, 'warning');
});

/* ------------------------------------ bus syntax ------------------------------------ */

test('bus parser handles [0..7], [15:0], reversed ranges, and rejects malformed or huge buses', () => {
  assert.deepEqual(expandBusNotation('D[0..3]'), ['D0', 'D1', 'D2', 'D3']);
  assert.deepEqual(expandBusNotation('D[3..0]'), ['D3', 'D2', 'D1', 'D0']);
  assert.deepEqual(expandBusNotation('ADDR[15:0]').slice(0, 2), ['ADDR15', 'ADDR14']);
  assert.equal(expandBusNotation('ADDR[15:0]').length, 16);
  assert.equal(validateBusSyntax('D[0..7]').ok, true);
  assert.equal(validateBusSyntax('D[7:0]').width, 8);
  assert.equal(validateBusSyntax('D[0..7').ok, false);
  assert.equal(validateBusSyntax('D[7..0..3]').ok, false);
  assert.equal(validateBusSyntax('D[0..999999]').ok, false, 'width cap enforced');
  assert.equal(validateBusSyntax('CLK').ok, false, 'a scalar is not a bus');
  assert.equal(parseBusExpression('').ok, false);
});

test('validateBusEntry checks scalar membership, prefix, index range and sub-bus width', () => {
  assert.equal(validateBusEntry('D[0..7]', 'D3').ok, true);
  assert.equal(validateBusEntry('D[0..7]', 'D0').ok, true);
  assert.equal(validateBusEntry('D[0..7]', 'D9').ok, false);
  assert.match(validateBusEntry('D[0..7]', 'D9').errors[0] ?? '', /outside/);
  assert.equal(validateBusEntry('D[0..7]', 'A1').ok, false);
  assert.equal(validateBusEntry('D[0..7]', 'D').ok, false);
  assert.equal(validateBusEntry('D[0..7]', 'D[0..3]').ok, true);
  assert.equal(validateBusEntry('D[0..7]', 'D[0..15]').ok, false);
  assert.equal(validateBusEntry('bad', 'D1').ok, false);
});

/* ------------------------------ net-name normalization ------------------------------ */

test('net-name policy is explicit and collisions are reported instead of silently merged', () => {
  assert.equal(normalizeNetName('  USB_D+ '), 'usb_d+');
  assert.equal(normalizeNetName('Clk', 'case-sensitive'), 'Clk');
  assert.equal(normalizeNetName('Clk'), 'clk');
  const collisions = findNetNameCollisions(['CLK', 'clk', 'CLK ', 'DATA']);
  assert.equal(collisions.length, 1);
  assert.deepEqual(collisions[0]?.originals.slice().sort(), ['CLK', 'CLK ', 'clk'].sort());
  assert.deepEqual(findNetNameCollisions(['A', 'a'], 'case-sensitive'), []);
});

test('resolveNetLabelCollisions scopes colliding labels by deterministic hierarchical sheet path', () => {
  assert.equal(sheetScopedPrefix(['root', 'power']), '/root/power');
  assert.equal(sheetScopedPrefix(''), '');
  assert.equal(scopeNetLabel('CLK', 'root/power'), '/root/power/CLK');
  assert.equal(scopeNetLabel('CLK', ''), 'CLK');
  const resolved = resolveNetLabelCollisions([
    { label: 'CLK', sheetPath: 'root/b' },
    { label: 'CLK', sheetPath: 'root/a' },
    { label: 'clk', sheetPath: 'root/a' },
    { label: 'DATA', sheetPath: 'root/a' },
    { label: 'DATA', sheetPath: 'root/a' }
  ]);
  assert.equal(resolved[0]?.collision, true);
  assert.equal(resolved[0]?.scoped, '/root/b/CLK');
  assert.equal(resolved[1]?.scoped, '/root/a/CLK');
  assert.equal(resolved[2]?.scoped, '/root/a/clk');
  assert.deepEqual(resolved[0]?.sheets, ['/root/a', '/root/b']);
  assert.equal(resolved[3]?.collision, false);
  assert.equal(resolved[3]?.scoped, 'DATA');
  assert.equal(resolved[4]?.scoped, 'DATA');
});

test('sanitizeNetNameAscii transliterates and keeps EDA identifiers ASCII-safe', () => {
  assert.equal(sanitizeNetNameAscii('Café +5V'), 'Cafe_+5V');
  assert.equal(sanitizeNetNameAscii('Ω-net'), 'N_-net');
  assert.equal(sanitizeNetNameAscii('', 'NET'), 'NET');
  assert.equal(sanitizeNetNameAscii('123'), 'N_123');
  assert.equal(sanitizeNetNameAscii('a'.repeat(100)).length, 64);
});

/* ------------------------------ hierarchical sheets ------------------------------ */

test('validateSheetPins matches names, directions and counts 1:1', () => {
  const result = validateSheetPins(
    [
      { name: 'CLK', direction: 'input' },
      { name: 'DATA', direction: 'output' },
      { name: 'ONLY_PARENT', direction: 'input' }
    ],
    [
      { name: 'CLK', direction: 'in' },
      { name: 'DATA', direction: 'output' },
      { name: 'ONLY_CHILD', direction: 'bidirectional' }
    ]
  );
  assert.equal(result.ok, false);
  assert.deepEqual(result.unmatchedParentPins, ['ONLY_PARENT']);
  assert.deepEqual(result.unmatchedChildPorts, ['ONLY_CHILD']);
  assert.equal(result.directionMismatches.length, 0);

  const duplicate = validateSheetPins(
    [{ name: 'A', direction: 'input' }, { name: 'A', direction: 'input' }],
    [{ name: 'A', direction: 'input' }]
  );
  assert.equal(duplicate.ok, false);
  assert.deepEqual(duplicate.duplicateNames, ['A']);

  const mismatch = validateSheetPins([{ name: 'X', direction: 'input' }], [{ name: 'X', direction: 'output' }]);
  assert.equal(mismatch.directionMismatches.length, 1);
  assert.equal(validateSheetPins([{ name: 'X', direction: 'bidirectional' }], [{ name: 'X', direction: 'bidirectional' }]).ok, true);
});

test('detectSheetCycles returns full cycle paths, ignores diamonds, and handles deep hierarchies iteratively', () => {
  const cyclic = detectSheetCycles([
    { sheet: 'A', children: ['B'] },
    { sheet: 'B', children: ['C'] },
    { sheet: 'C', children: ['A'] },
    { sheet: 'D', children: ['B'] }
  ]);
  assert.equal(cyclic.cycles.length, 1);
  assert.deepEqual(cyclic.cycles[0], ['A', 'B', 'C', 'A']);
  assert.match(cyclic.errors[0] ?? '', /A -> B -> C -> A/);

  const diamond = detectSheetCycles([
    { sheet: 'root', children: ['a', 'b'] },
    { sheet: 'a', children: ['leaf'] },
    { sheet: 'b', children: ['leaf'] }
  ]);
  assert.equal(diamond.cycles.length, 0);
  assert.deepEqual(detectSheetCycles([{ sheet: 'X', children: ['X'] }]).cycles[0], ['X', 'X']);

  const deep: SheetEdge[] = [];
  for (let i = 0; i < 5000; i++) deep.push({ sheet: `S${i}`, children: [`S${i + 1}`] });
  const deepResult = detectSheetCycles(deep);
  assert.deepEqual(deepResult.cycles, []);
  assert.deepEqual(deepResult.errors, []);
});

test('OffPageConnectorRegistry validates pairing/directions and renumbers pages deterministically', () => {
  const registry = new OffPageConnectorRegistry();
  registry.add('CLK', 0, 'output', 'sheetA');
  registry.add('CLK', 0, 'output', 'sheetB');
  registry.add('LONE', 0, 'input', 'sheetA');
  const validation = registry.validate();
  assert.equal(validation.ok, false);
  assert.deepEqual(validation.unpaired, ['LONE']);

  const pages = registry.autoAssignPages(3);
  assert.deepEqual(pages, { CLK: 3, LONE: 4 });
  assert.deepEqual(registry.list().map((c) => c.page), [3, 3, 4]);

  const mismatched = new OffPageConnectorRegistry();
  mismatched.add('D', 1, 'input', 'a');
  mismatched.add('D', 2, 'output', 'b');
  assert.deepEqual(mismatched.validate().directionMismatches, ['D']);

  const duplicate = new OffPageConnectorRegistry();
  duplicate.add('P', 1, 'input', 'a');
  duplicate.add('P', 1, 'input', 'a');
  assert.deepEqual(duplicate.validate().duplicateNames, ['P']);
});

test('dedupeSheetReferences remaps pasted hierarchical sheet ids and paths deterministically', () => {
  const result = dedupeSheetReferences(
    [
      { id: 's1', name: 'Power', path: 'root/s1' },
      { id: 's1', name: 'Power copy', path: 'root/s1' },
      { id: 's2', name: 'Logic', path: 'root/s2' }
    ],
    ['s1']
  );
  assert.deepEqual(result.remapped, [
    { from: 's1', to: 's1__paste2' },
    { from: 's1', to: 's1__paste3' }
  ]);
  assert.deepEqual(result.refs.map((r) => r.id), ['s1__paste2', 's1__paste3', 's2']);
  assert.equal(result.refs[0]?.path, 'root/s1__paste2');
  assert.equal(result.refs[2]?.path, 'root/s2');
});

/* ------------------------- differential pairs & net-name exports ------------------------- */

test('pairDifferentialNets supports _P/_N and +/- while ignoring one-character bases', () => {
  assert.deepEqual(pairDifferentialNets(['USB_P', 'USB_N']), [{ base: 'USB', pos: 'USB_P', neg: 'USB_N' }]);
  assert.deepEqual(pairDifferentialNets(['RX+', 'RX-']), [{ base: 'RX', pos: 'RX+', neg: 'RX-' }]);
  assert.deepEqual(pairDifferentialNets(['V+', 'V-']), []);
  assert.deepEqual(pairDifferentialNets(['A_P']), []);
  assert.equal(diffPairBase('USB_D+')?.base, 'USB_D');
  assert.equal(diffPairBase('CLK'), null);
});

test('resolveExportNetNames dedupes aliases case-insensitively and keeps names ASCII-safe', () => {
  const names = resolveExportNetNames(4, { 0: 'CLK', 1: 'clk', 2: 'USB_D+', 3: '  ' });
  assert.deepEqual([...names.entries()], [
    [0, 'CLK'],
    [1, 'clk_2'],
    [2, 'USB_D+'],
    [3, 'N3']
  ]);
  assert.deepEqual([...resolveExportNetNames(-3).entries()], []);
});

test('netNameMapFromLabels preserves differential-pair labels deterministically', () => {
  const nets = makeNetlist([[{ inst: 'a', pin: '1' }], [{ inst: 'a', pin: '2' }]]);
  const map = netNameMapFromLabels(nets, {
    'USB_D-': ['a.2'],
    'USB_D+': ['a.1'],
    ZZZ: ['missing.1']
  });
  assert.equal(map.get(0), 'USB_D+');
  assert.equal(map.get(1), 'USB_D-');
  assert.equal(map.size, 2);
});

test('SPICE/KiCad/IPC exports carry aliases, dedupe duplicates, and honour DNP filtering', () => {  const netlist = makeNetlist([
    [{ inst: 'a', pin: '1' }, { inst: 'b', pin: '1' }],
    [{ inst: 'a', pin: '2' }]
  ]);
  const aliases = new Map<number, string>([
    [0, 'CLK'],
    [1, 'CLK']
  ]);

  const spice = exportSpiceNetlist([instA, instB], netlist, bySlug, {
    netNames: aliases,
    dnpIds: new Set(['b']),
    markDnp: true
  });
  assert.match(spice, /R_R1 CLK CLK_2 1000/);
  assert.match(spice, /\* DNP R2/);
  assert.equal(spice.includes('R_b'), false);

  const kicad = exportKicadNetlist([instA, instB], netlist, bySlug, fmt, {
    netNames: aliases,
    dnpIds: new Set(['b'])
  });
  assert.match(kicad, /\(name "CLK"\)/);
  assert.match(kicad, /\(name "CLK_2"\)/);
  assert.match(kicad, /\(property \(name "dnp"\) \(value "yes"\)\)/);

  const ipc = exportIpcD356([instA, instB], netlist, bySlug, null, { netNames: aliases });
  assert.match(ipc, /317CLK {11}/);
  assert.match(ipc, /317CLK_2 {9}/);
});

test('variant-aware BOM/CPL/iBOM carry DNP attributes instead of silently dropping parts', () => {
  const dnp = new Set(['b']);
  const rows = buildBomRows([instA, instB], bySlug, fmt, { dnpIds: dnp });
  assert.equal(rows.length, 2);
  assert.equal(rows.find((r) => r.refs.includes('R2'))?.dnp, true);
  assert.equal(rows.find((r) => r.refs.includes('R1'))?.dnp, false);

  const bom = exportBomCsv([instA, instB], bySlug, fmt, { dnpIds: dnp, variant: 'Rev B' });
  assert.ok(bom.startsWith('Qty,Reference,Part,Value,Slug,Footprint,DNP,Variant'));
  assert.match(bom, /R2.*,yes,Rev B/);
  assert.match(bom, /R1.*,no,Rev B/);
  assert.equal(exportBomCsv([instA, instB], bySlug, fmt).includes('DNP'), false);

  const cpl = exportCplCsv([instA, instB], bySlug, fmt, null, { dnpIds: dnp, variant: 'Rev B' });
  assert.ok(cpl.startsWith('Designator,Val,Package,Mid X,Mid Y,Rotation,Layer,DNP,Variant'));
  assert.match(cpl, /R2,.*,yes,Rev B/);

  const ibom = exportInteractiveHtmlBom([instA, instB], bySlug, fmt, { dnpIds: dnp, variant: 'Rev B' });
  assert.match(ibom, /<b class="tag">DNP<\/b>/);
  assert.match(ibom, /id="c\d+" disabled/);
  assert.match(ibom, /Rev B/);
});

/* ------------------------------- KiCad round-trip ------------------------------- */

test('KiCad netlist export -> re-import -> diff is empty (round-trip equivalence)', () => {
  const text = exportKicadNetlistSExpr(
    'demo',
    [
      { ref: 'R1', value: '220', footprint: 'R_0805' },
      { ref: 'C1', value: '100n' }
    ],
    {
      VCC: [
        { ref: 'R1', pin: '1' },
        { ref: 'C1', pin: '1' }
      ],
      GND: [{ ref: 'R1', pin: '2' }]
    }
  );
  const parsed = parseKicadNetlistSExpr(text);
  assert.equal(parsed.version, 'D');
  assert.deepEqual(parsed.components.map((c) => c.ref), ['R1', 'C1']);
  assert.deepEqual(parsed.nets.VCC, [
    { ref: 'R1', pin: '1' },
    { ref: 'C1', pin: '1' }
  ]);
  assert.deepEqual(diffKicadNetlists(parsed, parsed), { equal: true, differences: [] });

  const renamed = parseKicadNetlistSExpr(text.replace('(name "GND")', '(name "VSS")'));
  const renamedDiff = diffKicadNetlists(parsed, renamed);
  assert.equal(renamedDiff.equal, false);
  assert.ok(renamedDiff.differences.some((d) => d.includes('R1.2')));

  const changedValue = parseKicadNetlistSExpr(text.replace('(value "220")', '(value "330")'));
  const valueDiff = diffKicadNetlists(parsed, changedValue);
  assert.ok(valueDiff.differences.some((d) => d.includes('value differs')));
});

/* --------------------------------- existing ERC path --------------------------------- */

test('runErc still flags duplicate reference designators through the legacy entry point', () => {
  const erc = runErc(
    [
      { ...instA, k: 'R1' },
      { ...instB, k: 'R1' }
    ],
    [],
    null,
    bySlug
  );
  assert.ok(erc.some((f) => /Duplicate reference designator/.test(f.message)));
});
