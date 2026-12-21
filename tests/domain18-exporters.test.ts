/* Domain 18: exporter golden files (0863), lossless round-trips (0864),
 * extreme boundary inputs (0872) and byte determinism (0873). */
import test from 'node:test';
import assert from 'node:assert/strict';
import type { CircuitInstance, CircuitWire, ComponentDef, Netlist } from '../src/types/schemarick.d.ts';
import {
  buildBomRows,
  exportBomCsv,
  exportCplCsv,
  exportDxfOutline,
  exportGerber,
  exportIpcD356,
  exportKicadNetlist,
  exportSpiceNetlist,
  type LogicFmtLike
} from '../src/studio/schematic.ts';
import { buildViaExportMetadata } from '../src/studio/pcb-geometry-via.ts';
import { buildZip } from '../src/studio/zip.ts';
import { parseZipStoredEntries } from '../src/studio/studio-wiring.ts';
import { decodeShareCode, encodeShareCode } from '../src/studio/share.ts';
import { diffKicadNetlists, exportKicadNetlistSExpr, parseKicadNetlistSExpr } from '../src/studio/eda-format-tools.ts';
import { exportDxfDocument, parseDxfDocument } from '../src/studio/interop-dxf.ts';
import { buildProjectArchive, readProjectArchive } from '../src/studio/interop-archive.ts';
import { ercReportPdf, type ErcIssue } from '../src/studio/schematic-tools.ts';
import { expectGolden, parseCsv, sha256Hex } from './domain18-helpers.ts';

const fmt: LogicFmtLike = {
  fmtOhms: (o) => `${o}Ω`,
  fmtFarad: (f) => `${f}F`,
  fmtHenry: (h) => `${h}H`
};

function def(slug: string, name: string, behavior: string, pinCount = 2): ComponentDef {
  return {
    slug,
    name,
    cat: 'Passive Components',
    pins: Array.from({ length: pinCount }, (_, i) => ({ id: String(i + 1), name: `P${i + 1}`, type: 'passive' as const })),
    sim: { behavior }
  };
}

const resistor = def('r-1k', 'Resistor 1k', 'resistor');
const capacitor = def('c-100n', 'Capacitor 100n', 'capacitor');
const led = def('led-red', 'Red LED', 'led');
const opamp = def('opamp-8', 'Op-Amp 8', 'opamp', 8);
const bySlug = new Map<string, ComponentDef>([resistor, capacitor, led, opamp].map((d) => [d.slug, d]));

const instances: CircuitInstance[] = [
  { id: 'r1', k: 'R1', slug: 'r-1k', x: 0, y: 0, params: { ohms: 1000 } },
  { id: 'r2', k: 'R2', slug: 'r-1k', x: 100, y: 0, params: { ohms: 2200 } },
  { id: 'c1', k: 'C1', slug: 'c-100n', x: 0, y: 100, params: { cFarad: 1e-7 } },
  { id: 'd1', k: 'D1', slug: 'led-red', x: 100, y: 100, params: {} },
  { id: 'u1', k: 'U1', slug: 'opamp-8', x: 200, y: 50, params: {}, rot: 90 }
];

const wires: CircuitWire[] = [
  { a: { inst: 'r1', pin: '1' }, b: { inst: 'd1', pin: '1' }, color: '#ff0000' },
  { a: { inst: 'r1', pin: '2' }, b: { inst: 'c1', pin: '1' }, waypoints: [[50, 50]] },
  { a: { inst: 'c1', pin: '2' }, b: { inst: 'd1', pin: '2' } }
];

function makeNetlist(groups: Array<Array<{ inst: string; pin: string }>>): Netlist {
  const list = groups.map((pins) => ({ pins, volts: null as number | null }));
  const index = new Map<string, number>();
  list.forEach((net, i) => net.pins.forEach((p) => index.set(`${p.inst}:${p.pin}`, i)));
  return { list, netOf: (instId, pinId) => index.get(`${instId}:${pinId}`) ?? -1 };
}

const nets = makeNetlist([
  [{ inst: 'r1', pin: '1' }, { inst: 'd1', pin: '1' }],
  [{ inst: 'r1', pin: '2' }, { inst: 'c1', pin: '1' }],
  [{ inst: 'c1', pin: '2' }, { inst: 'd1', pin: '2' }],
  [{ inst: 'u1', pin: '1' }, { inst: 'u1', pin: '2' }]
]);

const posMap = { r1: { x: 20, y: 30 }, r2: { x: 120, y: 30 }, c1: { x: 20, y: 140 }, d1: { x: 120, y: 140 }, u1: { x: 220, y: 80, rot: 90 } };

/* ------------------------------------------------------------------ *
 * 0863: golden-file snapshots for every pure exporter                 *
 * ------------------------------------------------------------------ */

test('0863: golden snapshots for Gerber X1/X2, Excellon, IPC-D-356, BOM, CPL, KiCad, DXF and PDF', () => {
  const g = exportGerber(instances, wires, bySlug, posMap);
  expectGolden('gerber-top-copper.gbr', g.gerber);
  expectGolden('gerber-board-outline.gko', g.outline);
  expectGolden('excellon-drill.drl', g.drill);
  expectGolden('excellon-npth.drl', g.drillNpth);
  expectGolden('ipc-d356.net', exportIpcD356(instances, nets, bySlug, posMap));
  expectGolden('bom.csv', exportBomCsv(instances, bySlug, fmt));
  expectGolden('cpl.csv', exportCplCsv(instances, bySlug, fmt, posMap));
  expectGolden('kicad-netlist.net', exportKicadNetlist(instances, nets, bySlug, fmt));

  const dxfShapes = [
    { kind: 'line' as const, layer: 'OUTLINE', start: { x: 0, y: 0 }, end: { x: 100, y: 0 } },
    { kind: 'circle' as const, layer: 'HOLES', center: { x: 5, y: 5 }, radius: 1.6 },
    { kind: 'polyline' as const, layer: 'OUTLINE', points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 60 }], closed: true }
  ];
  expectGolden('board.dxf', exportDxfDocument(dxfShapes, { units: 'mm' }));

  const issues: ErcIssue[] = [
    { rule: 'erc.dup-refdes', severity: 'error', message: 'Duplicate reference designator: R1.', location: { component: 'R1' } },
    { rule: 'erc.single-pin', severity: 'warning', message: 'Net N3 has a single pin.', location: { net: '3' } }
  ];
  expectGolden('erc-report.pdf', ercReportPdf(issues, { generatedAt: '2026-12-20T00:00:00.000Z', toolVersion: '3.5.2' }));
});

test('0863: Gerber X2 object attributes and Excellon drill metadata are snapshotted', () => {
  const meta = buildViaExportMetadata([
    { id: 'V1', xMm: 12.5, yMm: 8.25, drillMm: 0.3, padDiameterMm: 0.6, spanKind: 'through', fromLayer: 'F.Cu', toLayer: 'B.Cu', tented: true },
    { id: 'V2', xMm: 40, yMm: 20, drillMm: 0.3, padDiameterMm: 0.7, spanKind: 'blind', fromLayer: 'F.Cu', toLayer: 'In1.Cu', backDrillMm: 0.2, backDrillFromLayer: 'B.Cu' }
  ]);
  assert.deepEqual(meta.errors, []);
  expectGolden('via-x2-attributes.gbrattr', meta.gerberAttributeLines.join('\n') + '\n');
  expectGolden('via-excellon.drl', meta.excellonLines.join('\n') + '\n');
});

/* ------------------------------------------------------------------ *
 * 0864: round-trip export -> import -> canonical diff is empty        *
 * ------------------------------------------------------------------ */

test('0864: KiCad netlist export -> parse -> re-export -> parse diff is empty', () => {
  const exported = exportKicadNetlist(instances, nets, bySlug, fmt);
  const first = parseKicadNetlistSExpr(exported);
  assert.ok(first.components.length >= 5);
  const reExported = exportKicadNetlistSExpr('schemarick', first.components, first.nets);
  const second = parseKicadNetlistSExpr(reExported);
  const diff = diffKicadNetlists(first, second);
  assert.equal(diff.equal, true, diff.differences.join('\n'));
  assert.deepEqual(diff.differences, []);
});

test('0864: ZIP archive round-trips every text entry byte-for-byte', () => {
  const entries = [
    { name: 'top.gbr', content: 'G04 top*%\nM02*' },
    { name: 'drill.drl', content: 'M48\nMETRIC,TZ\nM30' },
    { name: 'notes/readme.txt', content: 'Unicode: Ω 电阻 ✓\r\nsecond line' },
    { name: 'utf8.bin', content: new TextEncoder().encode('Ω 电阻') }
  ];
  const zip = buildZip(entries);
  const parsed = parseZipStoredEntries(zip);
  assert.equal(parsed.length, entries.length);
  const byName = new Map(parsed.map((e) => [e.name, e.content]));
  for (const entry of entries) {
    assert.ok(byName.has(entry.name), `missing ${entry.name}`);
    const expected = typeof entry.content === 'string' ? entry.content : new TextDecoder().decode(entry.content);
    assert.equal(byName.get(entry.name), expected);
  }
});

test('0864: share-code encode -> decode round-trips structured payloads', async () => {
  const payload = {
    name: 'Divider Ω',
    parts: [{ slug: 'r-1k', x: 1.5, y: -2, params: { ohms: 1000 } }],
    nested: { list: [1, 2, 3], flag: true, nothing: null },
    'weird key / ..': 'kept because payload keys are data, not file paths'
  };
  const code = await encodeShareCode(payload);
  assert.match(code, /^S[01]\./);
  assert.deepEqual(await decodeShareCode(code), payload);
});

test('0864: DXF export -> parse preserves entity kinds, layers and units', () => {
  const text = exportDxfDocument([
    { kind: 'line', layer: 'OUTLINE', start: { x: 0, y: 0 }, end: { x: 10, y: 5 } },
    { kind: 'circle', layer: 'HOLES', center: { x: 3, y: 4 }, radius: 1.5 },
    { kind: 'polyline', layer: 'OUTLINE', points: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 5 }], closed: true }
  ], { units: 'mm' });
  const doc = parseDxfDocument(text);
  assert.deepEqual(doc.errors, []);
  assert.equal(doc.unitName, 'mm');
  assert.deepEqual(doc.layers.sort(), ['HOLES', 'OUTLINE']);
  assert.deepEqual(doc.entities.map((e) => e.type).sort(), ['CIRCLE', 'LINE', 'LWPOLYLINE']);
  assert.equal(doc.entities.find((e) => e.type === 'LWPOLYLINE')?.closed, true);
});

test('0864: project archive build -> read returns the same project, parts and assets', () => {
  const archive = buildProjectArchive({
    project: { name: 'Demo Ω board', version: '1.2.0', data: { parts: [{ slug: 'r-1k', k: 'R1' }], nets: ['N1'] } },
    customParts: [{ name: 'blink', data: { pins: 2 } }],
    assets: [{ name: 'photo.png', content: new Uint8Array([1, 2, 3, 255]) }]
  });
  assert.deepEqual(archive.errors, []);
  const read = readProjectArchive(archive.zip);
  assert.deepEqual(read.errors, []);
  assert.deepEqual(read.project, { name: 'Demo Ω board', version: '1.2.0', data: { parts: [{ slug: 'r-1k', k: 'R1' }], nets: ['N1'] } });
  assert.deepEqual(read.parts['blink.json'], { pins: 2 });
  assert.deepEqual(read.assets['photo.png'], new Uint8Array([1, 2, 3, 255]));
  assert.equal(read.manifest?.schema, 'schemarick-archive');
  assert.equal(read.manifest?.schemaVersion, 1);
  // Rebuilding from identical input yields identical bytes (deterministic archive).
  const again = buildProjectArchive({
    project: { name: 'Demo Ω board', version: '1.2.0', data: { parts: [{ slug: 'r-1k', k: 'R1' }], nets: ['N1'] } },
    customParts: [{ name: 'blink', data: { pins: 2 } }],
    assets: [{ name: 'photo.png', content: new Uint8Array([1, 2, 3, 255]) }]
  });
  assert.equal(sha256Hex(archive.zip), sha256Hex(again.zip));
});

/* ------------------------------------------------------------------ *
 * 0873: determinism - identical input twice => identical bytes        *
 * ------------------------------------------------------------------ */

test('0873: every exporter is byte-for-byte deterministic across repeated runs', async () => {
  const runs: Array<[string, () => string | Uint8Array | Promise<string>]> = [
    ['gerber-top', () => exportGerber(instances, wires, bySlug, posMap).gerber],
    ['gerber-drill', () => exportGerber(instances, wires, bySlug, posMap).drill],
    ['ipc-d356', () => exportIpcD356(instances, nets, bySlug, posMap)],
    ['bom-csv', () => exportBomCsv(instances, bySlug, fmt)],
    ['cpl-csv', () => exportCplCsv(instances, bySlug, fmt, posMap)],
    ['kicad', () => exportKicadNetlist(instances, nets, bySlug, fmt)],
    ['spice', () => exportSpiceNetlist(instances, nets, bySlug)],
    ['dxf', () => exportDxfOutline(instances, bySlug, posMap)],
    ['zip', () => buildZip([{ name: 'b.gbr', content: 'B' }, { name: 'a.drl', content: 'A' }])],
    ['via-x2', () => buildViaExportMetadata([{ id: 'V1', xMm: 1.25, yMm: 2.5, drillMm: 0.3, padDiameterMm: 0.6, spanKind: 'through', fromLayer: 'F.Cu', toLayer: 'B.Cu' }]).gerberAttributeLines.join('\n')],
    ['share-code', async () => encodeShareCode({ z: 1, a: [2, 3], name: 'Ω' })]
  ];
  for (const [label, run] of runs) {
    const a = await run();
    const b = await run();
    const hexA = sha256Hex(a);
    const hexB = sha256Hex(b);
    assert.equal(hexA, hexB, `${label} is not deterministic`);
  }
  // ZIP entry order is normalized, so input order cannot change the bytes.
  assert.equal(
    sha256Hex(buildZip([{ name: 'b', content: 'B' }, { name: 'a', content: 'A' }])),
    sha256Hex(buildZip([{ name: 'a', content: 'A' }, { name: 'b', content: 'B' }]))
  );
});

/* ------------------------------------------------------------------ *
 * 0872: extreme boundary inputs                                      *
 * ------------------------------------------------------------------ */

test('0872: empty and single-part projects export without throwing', () => {
  const emptyGerber = exportGerber([], [], bySlug, null);
  assert.equal(emptyGerber.drillCount, 0);
  assert.match(emptyGerber.gerber, /M02\*/);
  assert.match(exportIpcD356([], null, bySlug, null), /999/);
  assert.equal(exportBomCsv([], bySlug, fmt).trim().split('\n').length, 1);
  assert.equal(exportCplCsv([], bySlug, fmt, null).trim().split('\n').length, 1);
  assert.match(exportSpiceNetlist([], null, bySlug), /\.end/);
  assert.match(exportDxfOutline([], bySlug, null), /EOF/);

  const firstInstance = instances[0];
  assert.ok(firstInstance);
  const one = [firstInstance];
  const oneGerber = exportGerber(one, [], bySlug, null);
  assert.equal(oneGerber.drillCount, 2);
  assert.ok(exportBomCsv(one, bySlug, fmt).includes('R1'));
});

test('0872: 5,000-part board stays finite and completes inside the budget', () => {
  const many: CircuitInstance[] = Array.from({ length: 5000 }, (_, i) => ({
    id: `m${i}`,
    k: `R${i + 1}`,
    slug: 'r-1k',
    x: (i % 100) * 10,
    y: Math.floor(i / 100) * 10,
    params: { ohms: 1000 + (i % 10) }
  }));
  const started = performance.now();
  const g = exportGerber(many, [], bySlug, null);
  const bom = buildBomRows(many, bySlug, fmt);
  const cpl = exportCplCsv(many, bySlug, fmt, null);
  const elapsed = performance.now() - started;
  assert.equal(g.drillCount, 10_000);
  assert.equal(bom.length, 10); // grouped by value
  assert.equal(cpl.trim().split('\n').length, 5001);
  assert.ok(!/NaN|Infinity|undefined/.test(g.gerber), 'Gerber must stay numeric');
  assert.ok(elapsed < 60_000, `5000-part export took ${elapsed.toFixed(0)} ms`);
});

test('0872: 10,000 mm coordinates are rejected with a clear error instead of overflowing X4.4', () => {
  // posMap coordinates are board pixels; 2.54 mm / 18 px converts them to millimeters.
  const pxPerMm = 18 / 2.54;
  const extreme = { r1: { x: 0, y: 0 }, d1: { x: 10_000 * pxPerMm, y: 10_000 * pxPerMm } };
  const fourthInstance = instances[3];
  assert.ok(fourthInstance);
  assert.throws(() => exportGerber(instances.slice(0, 1).concat(fourthInstance), [], bySlug, extreme), /X4\.4 range/);
  assert.throws(() => exportIpcD356(instances, nets, bySlug, extreme), /6-digit tenths-of-mil field/);
  // Origin coordinates remain valid.
  const zero = { r1: { x: 0, y: 0 } };
  assert.ok(!/NaN|Infinity/.test(exportGerber(instances.slice(0, 1), [], bySlug, zero).gerber));
});

test('0872: Unicode names survive BOM/CPL CSV and re-parse losslessly', () => {
  const unicodeDef: ComponentDef = { ...resistor, slug: 'unicode-part', name: '电阻 Ω "quoted", part' };
  const map = new Map(bySlug).set(unicodeDef.slug, unicodeDef);
  const inst: CircuitInstance = { id: 'x1', k: 'X1', slug: 'unicode-part', x: 0, y: 0, params: {} };
  const csv = exportBomCsv([inst], map, fmt);
  const rows = parseCsv(csv);
  assert.equal(rows[0]?.[2], 'Part');
  assert.equal(rows[1]?.[2], '电阻 Ω "quoted", part');
  const cpl = parseCsv(exportCplCsv([inst], map, fmt, null));
  assert.equal(cpl[1]?.[0], 'X1');
});
