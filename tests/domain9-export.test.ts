/* Domain 9 (0401–0450): Gerber, Excellon, BOM, CPL, drawings, 3D and package tests. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import {
  GerberLayerBuilder,
  assembleGerberLayerSet,
  buildPasteStencil,
  checkGerberRounding,
  formatGerberCoordinate,
  parseGerberCoordinate,
  parseGerberPreview,
  validateApertureMacro,
  validateGerberLayer,
  validateRegionContour,
  type GerberApertureShape
} from '../src/studio/export-gerber.ts';
import { applyExportTransform, compareExportTransforms, ExportTransformRegistry } from '../src/studio/export-transform.ts';
import {
  buildExcellonFile,
  buildExcellonSet,
  parseExcellonFile,
  reconcileDrillCounts
} from '../src/studio/export-excellon.ts';
import {
  buildIpc356A,
  compareIpcToCopper,
  formatIpcCoordinate,
  parseIpc356A
} from '../src/studio/export-ipc.ts';
import {
  CPL_PRESETS,
  buildCplRecords,
  componentMidpoint,
  cplToCsv,
  normalizeRotation,
  presetRotation,
  type CplSourcePart
} from '../src/studio/export-cpl.ts';
import {
  BOM_COLUMNS,
  bomToCsv,
  bomToJson,
  bomToXlsx,
  groupBomLines,
  reconcileBomCounts,
  type BomItem
} from '../src/studio/export-bom.ts';
import { readZipEntries } from '../src/studio/zip.ts';
import { buildVariantExports } from '../src/studio/export-variants.ts';
import {
  assemblyDrawingToPdfPage,
  buildAssemblyDrawingPdf,
  buildAssemblyDrawingSvg,
  buildDrillSymbolTable,
  buildFabDrawingSvg,
  buildPrintCalibrationSvg,
  buildSchematicDrawingPdf,
  buildTestPointCsv,
  buildVectorPdf,
  escapeXml,
  sanitizeSvgId,
  validateSvgExportHygiene,
  type AssemblyPart
} from '../src/studio/export-drawings.ts';
import { planPngExport, renderBoardPng } from '../src/studio/export-png.ts';
import {
  board3dBoundingBox,
  buildBoard3DModel,
  estimateComponentHeightMm,
  exportBoardGltf,
  exportBoardObj,
  exportBoardStep,
  exportBoardStl3d
} from '../src/studio/export-3d.ts';
import { buildSpiceNetlist, formatSpiceValue, quoteSpiceNode } from '../src/studio/export-spice.ts';
import { buildWireCutList, wireCutListToCsv } from '../src/studio/export-wire.ts';

const circle = (d: number): GerberApertureShape => ({ kind: 'circle', diameterMm: d });

/* ----------------------------- Gerber ----------------------------- */

test('0401/0402: Gerber X2 header has explicit format, units, polarity and file function', () => {
  const b = new GerberLayerBuilder({ title: 'Top Copper', fileFunction: 'Copper,L1,Top', generatorVersion: '3.5.2' });
  b.flash({ xMm: 1.5, yMm: 2.25 }, circle(0.8), { object: ['C,R1', 'P,1'], aperture: ['AperFunction,SMDPad,CuDef'] });
  const text = b.finish();
  assert.match(text, /%FSLAX46Y46\*%/);
  assert.match(text, /%MOMM\*%/);
  assert.match(text, /%LPD\*%/);
  assert.match(text, /%TF.FileFunction,Copper,L1,Top\*%/);
  assert.match(text, /%TF.FilePolarity,Positive\*%/);
  assert.match(text, /%TF.Part,Single\*%/);
  assert.match(text, /%TO.C,R1\*%/);
  assert.match(text, /%TO.P,1\*%/);
  assert.match(text, /%TA.AperFunction,SMDPad,CuDef\*%/);
  assert.match(text, /M02\*\n$/);
});

test('0403: Gerber validation catches missing apertures, NaN coordinates and missing EOF', () => {
  const b = new GerberLayerBuilder({ title: 'Copper', fileFunction: 'Copper,L1,Top' });
  b.flash({ xMm: 1, yMm: 2 }, circle(0.5));
  const good = b.finish();
  const ok = validateGerberLayer(good);
  assert.equal(ok.ok, true, ok.errors.join(' '));
  assert.equal(ok.hasEof, true);
  assert.deepEqual(ok.apertureCodes, [10]);

  const noAperture = good.replace('%ADD10C,0.5*%\n', '');
  assert.equal(validateGerberLayer(noAperture).ok, false);
  assert.ok(validateGerberLayer(noAperture).errors.some((e) => /D10/.test(e)));

  const nan = good.replace('X1000000Y2000000D03*', 'XNaNY2000000D03*');
  assert.equal(validateGerberLayer(nan).ok, false);

  const noEof = good.replace('M02*\n', '');
  assert.equal(validateGerberLayer(noEof).ok, false);
  assert.ok(validateGerberLayer(noEof).errors.some((e) => /M02/.test(e)));

  const badMacro = good.replace('%ADD10C,0.5*%', '%AMBAD*3,1,2,3*%%ADD10BAD*%');
  assert.equal(validateGerberLayer(badMacro).ok, false);
});

test('0405: one transform drives Gerber, Excellon and IPC coordinates consistently', () => {
  const transform = { originXMm: 10, originYMm: 5, mirrorX: true, rotationDeg: 90 };
  const pad = { xMm: 20, yMm: 15 };
  const expected = applyExportTransform(pad, transform);
  assert.ok(Math.abs(expected.xMm - -10) < 1e-9 && Math.abs(expected.yMm - -10) < 1e-9);

  const g = new GerberLayerBuilder({ title: 'Cu', fileFunction: 'Copper,L1,Top' }, transform);
  g.flash(pad, circle(0.8));
  const preview = parseGerberPreview(g.finish());
  assert.deepEqual(preview.errors, []);
  const flash = preview.primitives.find((p) => p.kind === 'flash');
  assert.ok(flash && flash.from);
  assert.ok(Math.abs(flash.from.xMm - expected.xMm) < 1e-6);
  assert.ok(Math.abs(flash.from.yMm - expected.yMm) < 1e-6);

  const drill = parseExcellonFile(buildExcellonFile({ plated: true, holes: [{ ...pad, diameterMm: 0.8 }], transform }).content);
  assert.deepEqual(drill.errors, []);
  assert.ok(Math.abs((drill.holes[0]?.xMm ?? NaN) - expected.xMm) < 5e-4);
  assert.ok(Math.abs((drill.holes[0]?.yMm ?? NaN) - expected.yMm) < 5e-4);

  const ipc = parseIpc356A(buildIpc356A([{ ref: 'R1', pin: '1', net: 'N1', holeMm: 0.8, ...pad }], { transform }).content);
  assert.deepEqual(ipc.errors, []);
  assert.ok(Math.abs((ipc.records[0]?.xMm ?? NaN) - expected.xMm) < 0.00127);
  assert.ok(Math.abs((ipc.records[0]?.yMm ?? NaN) - expected.yMm) < 0.00127);

  const registry = new ExportTransformRegistry();
  registry.record('board.gtl', transform);
  registry.record('board.drl', transform);
  registry.record('board.ipc', transform);
  assert.equal(registry.validate().ok, true);
  registry.record('board.gbl', { ...transform, mirrorX: false });
  const bad = registry.validate();
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => /Mirroring mismatch/.test(e)));
  assert.ok(compareExportTransforms(transform, transform).length === 0);
});

test('0403/0436: apertures are deduplicated, never redefined and keep 6-digit precision', () => {
  const b = new GerberLayerBuilder({ title: 'Cu', fileFunction: 'Copper,L1,Top' });
  const c1 = b.selectAperture(circle(0.8));
  const c2 = b.selectAperture(circle(0.8000001));
  const r1 = b.selectAperture({ kind: 'rect', widthMm: 1.5, heightMm: 1 });
  const r2 = b.selectAperture({ kind: 'rect', widthMm: 1.5, heightMm: 1 });
  assert.equal(c1, c2);
  assert.equal(r1, r2);
  assert.notEqual(c1, r1);
  const list = b.listApertures();
  assert.equal(list.length, 2);
  assert.equal(new Set(list.map((a) => a.code)).size, 2);
  const text = b.finish();
  for (const a of list) assert.equal((text.match(new RegExp(`%ADD${a.code}`, 'g')) ?? []).length, 1);
  assert.doesNotMatch(text, /0\.8000001/);
});

test('0437: configurable 4.6 metric and 2.5 inch resolution with explicit rounding checks', () => {
  const mm = formatGerberCoordinate(12.345678, 'mm');
  assert.equal(mm, '12345678');
  assert.equal(parseGerberCoordinate(mm, 'mm', { integerDigits: 4, decimalDigits: 6 }), 12.345678);
  const inch = formatGerberCoordinate(25.4, 'in');
  assert.equal(parseGerberCoordinate(inch, 'in', { integerDigits: 2, decimalDigits: 5 }), 25.4);
  const check = checkGerberRounding(1.0000004, 'mm');
  assert.equal(check.ok, true);
  assert.ok(check.errorMm <= check.maxErrorMm);
  assert.throws(() => formatGerberCoordinate(1e6, 'mm'), /exceeds/);
  assert.equal(checkGerberRounding(1e6, 'mm').ok, false);
});

test('0427/0428/0429: arcs with full circles, closed regions and portable aperture macros', () => {
  const b = new GerberLayerBuilder({ title: 'Arcs', fileFunction: 'Copper,L1,Top' });
  b.drawArc({ from: { xMm: 5, yMm: 0 }, to: { xMm: 0, yMm: 5 }, center: { xMm: 0, yMm: 0 } }, circle(0.2));
  b.drawArc({ from: { xMm: 2, yMm: 0 }, to: { xMm: 2, yMm: 0 }, center: { xMm: 0, yMm: 0 }, clockwise: true }, circle(0.2));
  b.region([{ xMm: 0, yMm: 0 }, { xMm: 10, yMm: 0 }, { xMm: 10, yMm: 10 }, { xMm: 0, yMm: 10 }]);
  b.addApertureMacro('THERMAL', 'THERMAL*7,0,0,0.5,0.4,0.1,0,0.2*');
  b.flash({ xMm: 3, yMm: 3 }, { kind: 'macro', name: 'THERMAL' });
  const text = b.finish();
  assert.match(text, /G75\*/);
  assert.match(text, /G03X0Y5000000I-5000000J0D01\*/);
  assert.match(text, /G02X2000000Y0I-2000000J0D01\*/);
  assert.match(text, /G36\*/);
  assert.match(text, /G37\*/);
  assert.equal(validateGerberLayer(text).ok, true, validateGerberLayer(text).errors.join(' '));

  assert.equal(validateRegionContour([{ xMm: 0, yMm: 0 }, { xMm: 1, yMm: 1 }]).ok, false);
  const bowtie = validateRegionContour([
    { xMm: 0, yMm: 0 }, { xMm: 10, yMm: 10 }, { xMm: 10, yMm: 0 }, { xMm: 0, yMm: 10 }
  ]);
  assert.equal(bowtie.ok, false);
  assert.ok(bowtie.errors.some((e) => /intersect/.test(e)));
  assert.equal(validateRegionContour([{ xMm: 0, yMm: 0 }, { xMm: 10, yMm: 0 }, { xMm: 10, yMm: 10 }]).ok, true);

  assert.equal(validateApertureMacro('%AMT*1,0,0,1*%').ok, true);
  const bad = validateApertureMacro('%AMB*3,1,2,3*%');
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => /primitive 3/.test(e)));
});

test('0430/0440: paste stencils with frame markers and empty-layer policy', () => {
  const gtp = buildPasteStencil({
    side: 'top',
    pads: [{ shape: circle(0.5), at: { xMm: 5, yMm: 5 } }],
    boardWidthMm: 20,
    boardHeightMm: 10
  });
  assert.match(gtp, /%TF.FileFunction,SolderPaste,Top\*%/);
  assert.match(gtp, /%ADD10C,0\.5\*%/);
  assert.ok((gtp.match(/D01\*/g) ?? []).length >= 8, 'frame + corner crosses drawn');
  assert.equal(validateGerberLayer(gtp).ok, true);

  const layers = [
    { name: 'top.gtl', fileFunction: 'Copper,L1,Top', content: 'x' },
    { name: 'bottom.gbl', fileFunction: 'Copper,L2,Bot', content: '' }
  ];
  const jlc = assembleGerberLayerSet(layers, 'jlcpcb');
  assert.deepEqual(jlc.omitted, ['bottom.gbl']);
  assert.equal(jlc.files.length, 1);
  const pcbway = assembleGerberLayerSet(layers, 'pcbway');
  assert.equal(pcbway.files.length, 2);
  assert.match(pcbway.files[1]?.content ?? '', /M02\*/);
  assert.equal(pcbway.omitted.length, 0);
});

test('0435: Gerber preview model exposes flashes, draws, arcs, regions and polarity', () => {
  const b = new GerberLayerBuilder({ title: 'Preview', fileFunction: 'Copper,L1,Top' });
  b.flash({ xMm: 1, yMm: 1 }, circle(0.5));
  b.drawLine({ xMm: 0, yMm: 0 }, { xMm: 2, yMm: 0 }, circle(0.2));
  b.drawArc({ from: { xMm: 2, yMm: 0 }, to: { xMm: 0, yMm: 2 }, center: { xMm: 0, yMm: 0 } }, circle(0.2));
  b.region([{ xMm: 0, yMm: 0 }, { xMm: 3, yMm: 0 }, { xMm: 3, yMm: 3 }]);
  b.setPolarity('clear');
  b.flash({ xMm: 5, yMm: 5 }, circle(1));
  const preview = parseGerberPreview(b.finish());
  assert.deepEqual(preview.errors, []);
  assert.equal(preview.unit, 'mm');
  assert.deepEqual(preview.format, { integerDigits: 4, decimalDigits: 6 });
  assert.equal(preview.apertures.size, 3);
  assert.deepEqual(preview.primitives.map((p) => p.kind), ['flash', 'line', 'arc', 'region', 'flash']);
  const last = preview.primitives[preview.primitives.length - 1];
  assert.ok(last);
  assert.equal(last.polarity, 'clear');
  assert.equal(last.from?.xMm, 5);
  const arc = preview.primitives.find((p) => p.kind === 'arc');
  assert.ok(arc);
  assert.deepEqual(arc.center, { xMm: 0, yMm: 0 });
  assert.equal(arc.clockwise, false);
});

test('0426: dark/clear polarity commands round-trip through the preview model', () => {
  const b = new GerberLayerBuilder({ title: 'Polarity', fileFunction: 'Copper,L1,Top' });
  b.flash({ xMm: 0, yMm: 0 }, circle(1));
  b.setPolarity('clear');
  b.flash({ xMm: 0, yMm: 0 }, circle(0.5));
  b.setPolarity('dark');
  b.flash({ xMm: 2, yMm: 0 }, circle(1));
  const text = b.finish();
  assert.ok(text.indexOf('%LPC*%') < text.indexOf('%LPD*%', text.indexOf('%LPC*%')));
  const preview = parseGerberPreview(text);
  assert.deepEqual(preview.primitives.map((p) => p.polarity), ['dark', 'clear', 'dark']);
  const regionBuilder = new GerberLayerBuilder({ title: 'P', fileFunction: 'Copper,L1,Top' });
  regionBuilder.region([{ xMm: 0, yMm: 0 }, { xMm: 1, yMm: 0 }, { xMm: 1, yMm: 1 }]);
  const regionPreview = parseGerberPreview(regionBuilder.finish());
  assert.equal(regionPreview.primitives[0]?.kind, 'region');
  assert.equal(regionPreview.primitives[0]?.polarity, 'dark');

  // Thermal relief (clear ring around a pad) and a clear copper cutout region.
  const thermal = new GerberLayerBuilder({ title: 'Thermal', fileFunction: 'Copper,L1,Top' });
  thermal.flash({ xMm: 4, yMm: 4 }, circle(2));
  thermal.setPolarity('clear');
  thermal.flash({ xMm: 4, yMm: 4 }, circle(1));
  thermal.region([{ xMm: 8, yMm: 8 }, { xMm: 12, yMm: 8 }, { xMm: 12, yMm: 12 }, { xMm: 8, yMm: 12 }]);
  thermal.setPolarity('dark');
  thermal.flash({ xMm: 4, yMm: 4 }, circle(0.4));
  const thermalText = thermal.finish();
  assert.equal(validateGerberLayer(thermalText).ok, true);
  const thermalPreview = parseGerberPreview(thermalText);
  assert.deepEqual(thermalPreview.errors, []);
  assert.deepEqual(thermalPreview.primitives.map((p) => `${p.kind}:${p.polarity}`), ['flash:dark', 'flash:clear', 'region:clear', 'flash:dark']);
});

/* ----------------------------- Excellon ----------------------------- */

test('0406/0407: Excellon header, tool table, PTH/NPTH split, G85 and routed slots', () => {
  const set = buildExcellonSet(
    [
      { xMm: 1, yMm: 2, diameterMm: 0.8 },
      { xMm: 3, yMm: 4, diameterMm: 0.8, plated: false }
    ],
    [{ start: { xMm: 5, yMm: 6 }, end: { xMm: 7, yMm: 8 }, diameterMm: 1 }]
  );
  assert.match(set.pth.content, /^M48/);
  assert.match(set.pth.content, /;TYPE=PLATED/);
  assert.match(set.pth.content, /METRIC,TZ/);
  assert.match(set.pth.content, /T1C0\.8/);
  assert.match(set.pth.content, /T2C1\.0/);
  assert.match(set.pth.content, /X5\.000Y6\.000G85X7\.000Y8\.000/);
  assert.match(set.pth.content, /M30/);
  assert.match(set.npth.content, /;TYPE=NON-PLATED/);
  assert.match(set.npth.content, /X3\.000Y4\.000/);

  const parsed = parseExcellonFile(set.pth.content);
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.holes.length, 1);
  assert.equal(parsed.slots.length, 1);
  assert.equal(parsed.plated, true);
  assert.deepEqual(parsed.tools.get(1), 0.8);

  const routed = buildExcellonFile({
    plated: true,
    holes: [],
    slots: [{ start: { xMm: 0, yMm: 0 }, end: { xMm: 2, yMm: 0 }, diameterMm: 0.6 }],
    slotMode: 'routed'
  });
  assert.match(routed.content, /G00X0\.000Y0\.000/);
  assert.match(routed.content, /M15/);
  assert.match(routed.content, /G01X2\.000Y0\.000/);
  assert.match(routed.content, /M16/);
  const routedParsed = parseExcellonFile(routed.content);
  assert.equal(routedParsed.slots.length, 1);
});

test('0445: drill counts reconcile against pad + via + mounting-hole counts', () => {
  const good = reconcileDrillCounts({ drillPth: 8, drillNpth: 4, padHoles: 5, viaHoles: 3, mountingHoles: 4 });
  assert.equal(good.ok, true);
  assert.equal(good.expectedPth, 8);
  const bad = reconcileDrillCounts({ drillPth: 7, drillNpth: 3, padHoles: 5, viaHoles: 3, mountingHoles: 4 });
  assert.equal(bad.ok, false);
  assert.equal(bad.errors.length, 2);
});

/* ----------------------------- IPC-D-356 ----------------------------- */

test('0408: IPC-D-356A records match Gerber copper pad coordinates', () => {
  const transform = { originXMm: 2, originYMm: 3, rotationDeg: 15 };
  const pads = [
    { ref: 'R1', pin: '1', net: 'VCC', xMm: 10, yMm: 20, holeMm: 0.8 },
    { ref: 'R1', pin: '2', net: 'GND', xMm: 20, yMm: 20, smd: true },
    { ref: 'U1', pin: 'A1', net: 'USB_D+', xMm: 30, yMm: 12.5, holeMm: 0.4 }
  ];
  const g = new GerberLayerBuilder({ title: 'Cu', fileFunction: 'Copper,L1,Top' }, transform);
  for (const p of pads) {
    g.flash({ xMm: p.xMm, yMm: p.yMm }, circle(p.holeMm ?? 0.3), { object: [`C,${p.ref}`, `P,${p.pin}`] });
  }
  const preview = parseGerberPreview(g.finish());
  assert.deepEqual(preview.errors, []);
  const copper = preview.primitives.filter((p) => p.kind === 'flash').map((p) => {
    const attrs = p.attributes.join(' ');
    const ref = attrs.match(/C,([^,*%]+)/)?.[1] ?? '';
    const pin = attrs.match(/P,([^,*%]+)/)?.[1] ?? '';
    return { ref, pin, xMm: p.from!.xMm, yMm: p.from!.yMm };
  });
  const ipc = buildIpc356A(pads, { transform, netAliases: { 'USB_D+': 'USB_DP' } });
  const parsed = parseIpc356A(ipc.content);
  assert.deepEqual(parsed.errors, []);
  const cmp = compareIpcToCopper(parsed.records, copper);
  assert.equal(cmp.ok, true, cmp.errors.join(' '));
  assert.ok(cmp.maxErrorMm <= 0.00127);
  assert.equal(parsed.records.find((r) => r.ref === 'R1' && r.pin === '1')?.record, '317');
  assert.equal(parsed.records.find((r) => r.ref === 'R1' && r.pin === '2')?.record, '327');
  assert.ok(ipc.netNames.includes('USB_DP'));
  assert.equal(formatIpcCoordinate(25.4), '+010000');
});

/* ----------------------------- CPL / BOM ----------------------------- */

const cplParts: CplSourcePart[] = [
  {
    ref: 'r1', value: '1k', footprint: '0603', xMm: 10, yMm: 20, rotationDeg: -90, side: 'top',
    pads: [{ xMm: 9, yMm: 20 }, { xMm: 11, yMm: 20 }]
  },
  { ref: 'U1', value: 'MCU', footprint: 'QFN32', xMm: 30, yMm: 40, rotationDeg: 370, side: 'bottom', dnp: true },
  { ref: 'U2', value: 'WiFi', footprint: 'MODULE', xMm: 50, yMm: 10, rotationDeg: 180, side: 'top' }
];

test('0409/0410: CPL midpoint, normalized rotation, side, DNP and fab presets', () => {
  const records = buildCplRecords(cplParts);
  const r1 = records.find((r) => r.ref === 'R1')!;
  assert.deepEqual(r1.midpointMm, { x: 10, y: 20 });
  assert.equal(r1.rotationDeg, 270);
  assert.equal(r1.side, 'Top');
  const u1 = records.find((r) => r.ref === 'U1')!;
  assert.equal(u1.rotationDeg, 10);
  assert.equal(u1.side, 'Bottom');
  assert.equal(normalizeRotation(-450), 270);
  assert.deepEqual(componentMidpoint({ xMm: 1, yMm: 2 }), { x: 1, y: 2 });

  const jlc = cplToCsv(records, CPL_PRESETS.jlcpcb);
  const jlcRows = jlc.trim().split(/\r?\n/);
  assert.equal(jlcRows[0], 'Designator,Val,Package,Mid X,Mid Y,Rotation,Layer');
  assert.equal(jlcRows.length, 3, 'DNP U1 filtered for JLCPCB');
  assert.ok(jlcRows.some((r) => r.startsWith('R1,1k,0603,10,20,270,Top')));

  const pcbway = cplToCsv(records, CPL_PRESETS.pcbway);
  assert.match(pcbway, /^Designator,Comment,Footprint,Mid X,Mid Y,Rotation,Layer/);
  assert.ok(!pcbway.split(/\r?\n/).some((r) => r.startsWith('U1')), 'PCBWay filters DNP');
  assert.equal(presetRotation({ ...u1, side: 'Bottom', rotationDeg: 10 }, CPL_PRESETS.pcbway), 350);

  const macro = cplToCsv(records, CPL_PRESETS.macrofab);
  assert.match(macro.split(/\r?\n/)[0] ?? '', /^Ref,Part,Footprint,X,Y,Rotation,Side/);
  assert.ok(macro.split(/\r?\n/).some((r) => r.startsWith('U1')), 'MacroFab keeps DNP rows');

  const ipc = cplToCsv(records, CPL_PRESETS.ipc);
  assert.match(ipc.split(/\r?\n/)[0] ?? '', /DNP/);
  assert.equal(presetRotation(u1, CPL_PRESETS.macrofab), 190);
});

const bomItems: BomItem[] = [
  { ref: 'R1', part: 'Resistor', slug: 'r', attrs: { value: '1k', tolerance: '1%', footprint: '0603', mpn: 'A' } },
  { ref: 'R2', part: 'Resistor', slug: 'r', attrs: { value: '1k', tolerance: '1%', footprint: '0603', mpn: 'A' } },
  { ref: 'R3', part: 'Resistor', slug: 'r', attrs: { value: '1k', tolerance: '5%', footprint: '0603', mpn: 'A' } },
  { ref: 'R4', part: 'Resistor', slug: 'r', attrs: { value: '2k', tolerance: '1%', footprint: '0603', mpn: 'A' } },
  { ref: 'R5', part: 'Resistor', slug: 'r', attrs: { value: '1k', tolerance: '1%', footprint: '0805', mpn: 'A' } },
  { ref: 'R6', part: 'Resistor', slug: 'r', attrs: { value: '1k', tolerance: '1%', footprint: '0603', mpn: 'B' } }
];

test('0411/0413: BOM columns, grouping, CSV/JSON/XLSX and no unsafe merges', () => {
  const lines = groupBomLines(bomItems);
  assert.equal(lines.length, 5, 'only R1+R2 may merge');
  const merged = lines.find((l) => l.refs.length > 1)!;
  assert.deepEqual(merged.refs, ['R1', 'R2']);
  assert.equal(merged.qty, 2);
  for (const line of lines) {
    assert.ok(!(line.refs.includes('R3') && line.refs.includes('R1')));
  }
  assert.deepEqual(BOM_COLUMNS, ['Designators', 'Qty', 'Value', 'Footprint', 'MPN', 'Manufacturer', 'LCSC', 'DigiKey', 'Mouser', 'Lifecycle', 'DNP']);

  const csv = bomToCsv(lines);
  const header = csv.split(/\r?\n/)[0];
  assert.equal(header, BOM_COLUMNS.join(','));
  assert.match(csv, /R1 R2,2,1k,0603,A/);

  const json = JSON.parse(bomToJson(lines));
  assert.equal(json.schema, 'schemarick.bom.v1');
  assert.equal(json.totals.parts, 6);
  assert.equal(json.totals.lines, 5);

  const xlsx = bomToXlsx(lines);
  const entries = readZipEntries(xlsx);
  for (const name of ['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml']) assert.ok(entries.has(name), name);
  const sheet = new TextDecoder().decode(entries.get('xl/worksheets/sheet1.xml'));
  assert.match(sheet, /Designators/);
  assert.match(sheet, /R1 R2/);
});

test('0446: BOM counts reconcile against populated schematic instances', () => {
  const good = reconcileBomCounts({ bomPopulated: 6, schematicInstances: 10, dnp: 2, mechanical: 1, virtual: 1 });
  assert.equal(good.ok, true);
  assert.equal(good.expectedPopulated, 6);
  const bad = reconcileBomCounts({ bomPopulated: 5, schematicInstances: 10, dnp: 2, mechanical: 1, virtual: 1 });
  assert.equal(bad.ok, false);
  assert.match(bad.errors[0] ?? '', /BOM populated/);
});

test('[0432] variant exports produce distinct BOM, CPL and assembly documents', () => {
  const bundles = buildVariantExports({
    variants: [
      { id: 'revb-full', label: 'RevB-Full', dnpRefs: [] },
      { id: 'revb-nowifi', label: 'RevB-NoWiFi', dnpRefs: ['u2'] }
    ],
    bomItems: [...bomItems, { ref: 'U2', part: 'WiFi Module', slug: 'wifi', attrs: { value: 'ESP32', footprint: 'MODULE', mpn: 'W' } }],
    cplParts,
    assemblyParts: [
      { ref: 'R1', xMm: 5, yMm: 5, side: 'top', pin1: { xMm: 4, yMm: 5 } },
      { ref: 'U2', xMm: 15, yMm: 5, side: 'top' }
    ],
    boardWidthMm: 40,
    boardHeightMm: 20,
    revision: 'B'
  });
  assert.equal(bundles.length, 2);
  const [full, noWifi] = bundles;
  assert.ok(full);
  assert.ok(noWifi);
  assert.notEqual(full.bomCsv, noWifi.bomCsv);
  assert.notEqual(full.cplCsv, noWifi.cplCsv);
  assert.notEqual(full.assemblyTopSvg, noWifi.assemblyTopSvg);
  assert.deepEqual(noWifi.dnpRefs, ['U2']);
  assert.equal(noWifi.populatedCount, full.populatedCount - 1);
  assert.ok(full.manifest.files.every((f) => f.startsWith('revb-full-')));
  assert.ok(noWifi.manifest.files.every((f) => f.startsWith('revb-nowifi-')));
});

/* ----------------------------- Drawings ----------------------------- */

const assemblyParts: AssemblyPart[] = [
  { ref: 'R1', xMm: 10, yMm: 10, side: 'top', footprintWMm: 4, footprintHMm: 2, pin1: { xMm: 8, yMm: 10 } },
  { ref: 'U2', xMm: 30, yMm: 18, side: 'bottom', footprintWMm: 8, footprintHMm: 6, pin1: { xMm: 26, yMm: 15 } }
];

test('0419: vector PDF assembly and schematic drawings use selectable text and standard fonts', () => {
  const pdf = buildAssemblyDrawingPdf({ parts: assemblyParts, boardWidthMm: 50, boardHeightMm: 30, title: 'Assembly', revision: 'B' }, { createdIso: '2026-01-02T03:04:05Z' });
  assert.ok(pdf.startsWith('%PDF-1.4'));
  assert.ok(pdf.endsWith('%%EOF\n'));
  assert.match(pdf, /\/BaseFont \/Helvetica-Bold/);
  assert.match(pdf, /\(R1\) Tj/);
  assert.match(pdf, /\/Type \/Page/);
  const startxref = Number(pdf.match(/startxref\n(\d+)/)![1]);
  assert.equal(pdf.slice(startxref, startxref + 4), 'xref');
  assert.match(pdf, /\/CreationDate \(D:20260102030405Z\)/);

  const page = assemblyDrawingToPdfPage({ parts: assemblyParts, boardWidthMm: 50, boardHeightMm: 30, side: 'top' });
  assert.ok(page.widthPt > 0 && page.heightPt > 0);
  assert.ok((page.texts ?? []).some((t) => t.text === 'R1'));

  const schematic = buildSchematicDrawingPdf({
    widthMm: 60,
    heightMm: 40,
    blocks: [{ ref: 'R1', value: '1k', xMm: 10, yMm: 10 }],
    nets: [{ name: 'VCC', from: { xMm: 10, yMm: 10 }, to: { xMm: 30, yMm: 20 } }]
  });
  assert.match(schematic, /\(R1 1k\) Tj/);
  assert.match(schematic, /\(VCC\) Tj/);
  assert.throws(() => buildVectorPdf([]), /at least one page/);
});

test('0420: 1:1 print calibration ruler with mirror toggle', () => {
  const svg = buildPrintCalibrationSvg({ widthMm: 120, heightMm: 60, rulerMm: 100 });
  assert.match(svg, /width="120mm"/);
  assert.match(svg, /height="60mm"/);
  assert.match(svg, /viewBox="0 0 120 60"/);
  assert.ok((svg.match(/<line /g) ?? []).length >= 101);
  assert.doesNotMatch(svg, /scale\(-1 1\)/);
  const mirrored = buildPrintCalibrationSvg({ mirror: true });
  assert.match(mirrored, /translate\(100 0\) scale\(-1 1\)/);
  assert.match(mirrored, /mirrored/);
  assert.equal(validateSvgExportHygiene(svg).ok, true, validateSvgExportHygiene(svg).errors.join(' '));
});

test('0421: SVG hygiene helper sanitizes ids, escapes XML and validates viewBox/mm size', () => {
  assert.equal(sanitizeSvgId('9 bad id!'), '_bad_id_');
  assert.equal(sanitizeSvgId(''), 'id');
  assert.equal(escapeXml('<a & "b">'), '&lt;a &amp; &quot;b&quot;&gt;');
  const ok = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" width="10mm" height="10mm"><g id="a"><text>A &amp; B</text></g></svg>';
  assert.equal(validateSvgExportHygiene(ok).ok, true);
  const bad = '<svg viewBox="0 0 10 10"><g id="a"><g id="a"><text>A & B</text></g></g></svg>';
  const report = validateSvgExportHygiene(bad);
  assert.equal(report.ok, false);
  assert.ok(report.errors.some((e) => /Duplicate/.test(e)));
  assert.ok(report.errors.some((e) => /width/.test(e)));
  assert.ok(report.errors.some((e) => /ampersand/.test(e)));
});

test('0431: fabrication drawing has dimensions, drill symbols and hole chart', () => {
  const holes = [
    { xMm: 5, yMm: 5, diameterMm: 0.8, plated: true },
    { xMm: 15, yMm: 5, diameterMm: 0.8, plated: true },
    { xMm: 5, yMm: 15, diameterMm: 3.2, plated: false }
  ];
  const table = buildDrillSymbolTable(holes);
  assert.equal(table.length, 2);
  assert.equal(table.find((r) => r.diameterMm === 0.8)?.count, 2);
  assert.equal(table.find((r) => r.diameterMm === 3.2)?.plated, false);
  const svg = buildFabDrawingSvg({ boardWidthMm: 20, boardHeightMm: 20, holes, title: 'Fab', revision: 'A' });
  assert.match(svg, /20\.00 mm/);
  assert.match(svg, /Thickness 1\.60 mm · 3 holes/);
  assert.match(svg, /PTH/);
  assert.match(svg, /NPTH/);
  assert.match(svg, /Rev A/);
  assert.equal(validateSvgExportHygiene(svg).ok, true, validateSvgExportHygiene(svg).errors.join(' '));
});

test('0438: top/bottom assembly drawings with refdes and pin-1 markers', () => {
  const top = buildAssemblyDrawingSvg({ parts: assemblyParts, boardWidthMm: 50, boardHeightMm: 30, side: 'top' });
  const bottom = buildAssemblyDrawingSvg({ parts: assemblyParts, boardWidthMm: 50, boardHeightMm: 30, side: 'bottom' });
  assert.match(top, /R1/);
  assert.doesNotMatch(top, /U2/);
  assert.match(top, /<circle[^>]+r="0.8"/);
  assert.match(bottom, /U2/);
  assert.doesNotMatch(bottom, /R1/);
  assert.match(bottom, /scale\(-1 1\)/);
  assert.match(bottom, /Bottom view/);
  assert.equal(validateSvgExportHygiene(top).ok, true);
  assert.equal(validateSvgExportHygiene(bottom).ok, true);
});

test('0439: test-point CSV with net names, side, diameter and type', () => {
  const csv = buildTestPointCsv([
    { ref: 'TP1', net: 'VCC, 3V3', xMm: 1.2346, yMm: 2.3456, side: 'Top', diameterMm: 1.5, type: 'testpad' },
    { ref: 'TP2', net: 'GND', xMm: 5, yMm: 6, side: 'Bottom', diameterMm: 0.8, type: 'via' }
  ]);
  const rows = csv.trim().split('\r\n');
  assert.equal(rows[0], 'Ref,Net,X_mm,Y_mm,Side,Diameter_mm,Type');
  assert.equal(rows[1], 'TP1,"VCC, 3V3",1.235,2.346,Top,1.500,testpad');
  assert.equal(rows[2], 'TP2,GND,5.000,6.000,Bottom,0.800,via');
  assert.throws(() => buildTestPointCsv([{ ref: 'TP3', net: 'X', xMm: NaN, yMm: 0, side: 'Top', diameterMm: 1, type: 'pad' }]));
});

/* ----------------------------- PNG ----------------------------- */

function readPngChunks(png: Uint8Array): Map<string, Uint8Array> {
  const out = new Map<string, Uint8Array>();
  let pos = 8;
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  while (pos < png.length) {
    const len = view.getUint32(pos);
    const type = new TextDecoder().decode(png.subarray(pos + 4, pos + 8));
    out.set(type, png.subarray(pos + 8, pos + 8 + len));
    pos += 12 + len;
    if (type === 'IEND') break;
  }
  return out;
}

test('0422: high-DPI PNG has bounded dimensions, real pixels and an exact scale bar', () => {
  assert.deepEqual([...new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], [...new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])]);
  const { png, plan } = renderBoardPng({ widthMm: 20, heightMm: 10, dpi: 300, scaleBarMm: 10 });
  assert.equal(plan.widthPx, Math.round((20 / 25.4) * 300));
  assert.equal(plan.heightPx, Math.round((10 / 25.4) * 300));
  assert.equal(plan.scaleBarPx, Math.round((10 / 25.4) * 300));
  assert.equal(plan.clamped, false);
  const chunks = readPngChunks(png);
  assert.ok(chunks.has('IHDR') && chunks.has('IDAT') && chunks.has('IEND'));
  const ihdr = chunks.get('IHDR')!;
  const iv = new DataView(ihdr.buffer, ihdr.byteOffset, ihdr.byteLength);
  assert.equal(iv.getUint32(0), plan.widthPx);
  assert.equal(iv.getUint32(4), plan.heightPx);
  assert.equal(ihdr[8], 8);
  assert.equal(ihdr[9], 6);
  const raw = inflateSync(chunks.get('IDAT')!);
  assert.equal(raw.length, plan.heightPx * (plan.widthPx * 4 + 1));
  // scale bar pixels are actually inked
  const barY = Math.max(8, plan.heightPx - Math.round(plan.effectiveDpi / 8));
  const barX = Math.max(8, Math.round(plan.effectiveDpi / 8));
  const idx = barY * (plan.widthPx * 4 + 1) + 1 + barX * 4;
  assert.deepEqual([...raw.subarray(idx, idx + 3)], [15, 23, 42]);

  const clamped = planPngExport({ widthMm: 200, heightMm: 100, dpi: 2400, maxPixels: 1_000_000, maxBytes: 8_000_000 });
  assert.equal(clamped.clamped, true);
  assert.ok(clamped.pixels <= 1_000_000);
  assert.ok(clamped.effectiveDpi < 2400);
  const impossible = planPngExport({ widthMm: 100_000, heightMm: 100_000, dpi: 1, maxPixels: 100 });
  assert.equal(impossible.ok, false);
});

/* ----------------------------- 3D ----------------------------- */

function bboxOfTriples(triples: Array<[number, number, number]>) {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const t of triples) t.forEach((v, i) => { min[i] = Math.min(min[i] ?? Infinity, v); max[i] = Math.max(max[i] ?? -Infinity, v); });
  return { min, max };
}

test('0423: STEP/OBJ/STL/glTF aligned to the PCB origin with real component heights', () => {
  assert.equal(estimateComponentHeightMm('esp32-devkit'), 12);
  assert.equal(estimateComponentHeightMm('0603-resistor'), 0.9);
  const model = buildBoard3DModel({
    widthMm: 50,
    heightMm: 30,
    thicknessMm: 1.6,
    components: [
      { ref: 'R1', xMm: 10, yMm: 10, widthMm: 2, depthMm: 1, heightMm: 0.9 },
      { ref: 'U1', xMm: 25, yMm: 15, widthMm: 5, depthMm: 5, heightMm: 4, side: 'bottom' }
    ]
  });
  const box = board3dBoundingBox(model);
  assert.equal(box.min.z, -4);
  assert.equal(box.max.z, 2.5);
  assert.equal(box.size.x, 50);
  assert.equal(box.size.y, 30);

  const objVertices = exportBoardObj(model).split('\n').filter((l) => l.startsWith('v ')).map((l) => l.slice(2).split(' ').map(Number) as [number, number, number]);
  const objBox = bboxOfTriples(objVertices);
  assert.deepEqual(objBox.min, [box.min.x, box.min.y, box.min.z]);
  assert.deepEqual(objBox.max, [box.max.x, box.max.y, box.max.z]);

  const stl = exportBoardStl3d(model);
  assert.match(stl, /^solid schemarick_board_3d/);
  assert.match(stl, /endsolid schemarick_board_3d\n$/);
  const stlVertices = stl.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('vertex ')).map((l) => l.slice(7).split(' ').map(Number) as [number, number, number]);
  assert.deepEqual(bboxOfTriples(stlVertices), objBox);

  const gltf = JSON.parse(exportBoardGltf(model));
  assert.equal(gltf.asset.version, '2.0');
  assert.deepEqual(gltf.accessors[0].min, [box.min.x, box.min.y, box.min.z]);
  assert.deepEqual(gltf.accessors[0].max, [box.max.x, box.max.y, box.max.z]);
  assert.match(gltf.buffers[0].uri, /^data:application\/octet-stream;base64,/);

  const step = exportBoardStep(model);
  assert.ok(step.startsWith('ISO-10303-21;'));
  assert.ok(step.trimEnd().endsWith('END-ISO-10303-21;'));
  assert.match(step, /SI_UNIT\(\.MILLI\.,\.METRE\.\)/);
  assert.equal((step.match(/FACETED_BREP\(/g) ?? []).length, 3);
  assert.match(step, /#\d+ = CARTESIAN_POINT\('',\(0\.?,0\.?,0\.?\)\)/);
  assert.match(step, /CARTESIAN_POINT\('',\(22\.5,12\.5,-4\)\)/, 'bottom component height is in the STEP solid');
  assert.match(step, /FILE_SCHEMA\(\('AUTOMOTIVE_DESIGN/);
});

/* ----------------------------- SPICE / wire ----------------------------- */

test('0424: SPICE node quoting, model cards and engineering units are preserved', () => {
  assert.equal(quoteSpiceNode('VCC'), 'VCC');
  assert.equal(quoteSpiceNode('out node'), 'out_node');
  assert.equal(quoteSpiceNode('a"b'), 'a_b');
  assert.equal(quoteSpiceNode(''), '0');
  assert.equal(formatSpiceValue('10k'), '10k');
  assert.equal(formatSpiceValue('100nF'), '100nF');
  assert.equal(formatSpiceValue(4.7), '4.7');
  assert.throws(() => formatSpiceValue('1k 2'));
  assert.throws(() => formatSpiceValue('not-a-value'));

  const netlist = buildSpiceNetlist({
    title: 'Test netlist',
    elements: [
      { name: 'R1', nodes: ['VCC', 'out node'], value: '10k' },
      { name: 'C1', nodes: ['out node', '0'], value: '100nF', model: 'CAP' },
      { name: 'XU1', nodes: ['in', 'out'], value: 'OPA', params: { gain: 2 } }
    ],
    models: [{ name: 'CAP', body: 'C(1u)' }],
    directives: ['tran 1n 10m']
  });
  assert.match(netlist, /R1 VCC out_node 10k/);
  assert.match(netlist, /C1 out_node 0 100nF CAP/);
  assert.match(netlist, /XU1 in out OPA gain=2/);
  assert.match(netlist, /\.model CAP C\(1u\)/);
  assert.match(netlist, /\.tran 1n 10m/);
  assert.match(netlist, /\.end\n$/);
  assert.throws(() => buildSpiceNetlist({ elements: [{ name: 'R1', nodes: ['a', 'b'], value: '1k', model: 'MISSING' }] }), /undefined model/);
  assert.throws(() => buildSpiceNetlist({ models: [{ name: 'M', body: 'D(' }] }), /unbalanced/);
});

test('0425: wire cut-list includes allowance and stripping lengths', () => {
  const rows = buildWireCutList([
    { id: 'W1', from: 'U1:1', to: 'LED1:A', pathLengthMm: 100, allowancePct: 10, stripLengthMm: 5 },
    { id: 'W2', from: 'U1:2', to: 'GND', pathLengthMm: 50, allowanceMm: 3, stripLengthMm: 4, gaugeAwg: 24 }
  ], { roundUpMm: 0.5 });
  assert.equal(rows[0]?.allowanceMm, 10);
  assert.equal(rows[0]?.cutLengthMm, 120);
  assert.equal(rows[0]?.stripAMm, 5);
  assert.equal(rows[0]?.stripBMm, 5);
  assert.equal(rows[0]?.strippedLengthMm, 10);
  assert.equal(rows[1]?.allowanceMm, 8, 'default 10% of 50 + fixed 3');
  assert.equal(rows[1]?.cutLengthMm, 66);
  assert.equal(rows[1]?.gaugeAwg, 24);
  const csv = wireCutListToCsv(rows);
  assert.match(csv.split('\r\n')[0] ?? '', /CutLength_mm/);
  assert.match(csv, /W1,U1:1,LED1:A,red,22,100,10,120,5,5/);
  assert.throws(() => buildWireCutList([
    { id: 'D', from: 'a', to: 'b', pathLengthMm: 1 },
    { id: 'D', from: 'a', to: 'c', pathLengthMm: 1 }
  ]), /Duplicate wire id/);
});
