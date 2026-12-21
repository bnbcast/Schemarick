/* Domain 18: edge-case suites for the industrial engine (0897) and custom PCB
 * shapes/pad geometry (0898). Complements the existing happy-path tests. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_NET_CLASSES,
  IndustrialAuditLog,
  analyzeBomRisk,
  analyzeThermalDerating,
  classifyNetName,
  escapeCsvCell,
  runElectricalAssertions,
  type ElectricalAssertion
} from '../src/studio/industrial-engine.ts';
import {
  PCB_OUTLINE_PRESETS,
  buildPcbOutline,
  renderCustomPcbOutlineSvg,
  type PcbOutlinePresetId
} from '../src/studio/pcb-custom-shapes.ts';
import {
  polygonSignedArea,
  validatePadPolygon,
  type Polygon
} from '../src/studio/pcb-geometry-polygon.ts';
import {
  computeMaskPasteApertures,
  resolvePadForLayer,
  rotateItem,
  type PadStack
} from '../src/studio/pcb-geometry-footprint.ts';

/* ------------------------------------------------------------------ *
 * 0854: audit-log ring buffer and tamper detection                   *
 * ------------------------------------------------------------------ */

test('0854: audit log trims to its capacity and verifyChain pinpoints tampering', () => {
  const log = new IndustrialAuditLog(10);
  for (let i = 0; i < 13; i++) log.record('INFO', 'test', `event ${i}`);
  assert.equal(log.list().length, 10, 'entries are capped at maxEntries');
  assert.deepEqual(log.verifyChain(), { valid: true, brokenIndex: null });

  const hashTamper = new IndustrialAuditLog(10);
  hashTamper.record('INFO', 'test', 'first');
  hashTamper.record('WARN', 'test', 'second');
  const second = hashTamper.list()[1];
  assert.ok(second);
  second.event = 'rewritten after the fact';
  assert.deepEqual(hashTamper.verifyChain(), { valid: false, brokenIndex: 1 });

  const chainTamper = new IndustrialAuditLog(10);
  chainTamper.record('INFO', 'test', 'first');
  chainTamper.record('INFO', 'test', 'second');
  const chained = chainTamper.list()[1];
  assert.ok(chained);
  chained.prevHash = 'deadbeefdeadbeef';
  assert.deepEqual(chainTamper.verifyChain(), { valid: false, brokenIndex: 1 });
  assert.match(chainTamper.toJsonl(), /deadbeefdeadbeef/);
});

/* ------------------------------------------------------------------ *
 * 0897: industrial-engine edge cases                                 *
 * ------------------------------------------------------------------ */

test('0897: zero current/power assertions pass, missing snapshot keys default to zero', () => {
  const assertions: ElectricalAssertion[] = [
    { id: 'i0', label: 'zero current', kind: 'currentUnderMax', target: 'LED0', max: 10 },
    { id: 'p0', label: 'zero power', kind: 'powerUnderRating', target: 'R0', max: 0.25 },
    { id: 'iX', label: 'absent target', kind: 'currentUnderMax', target: 'nope', max: 0 },
    { id: 'vX', label: 'floating rail', kind: 'netVoltageInRange', target: 'float', min: 0, max: 5 }
  ];
  const out = runElectricalAssertions(assertions, {
    netVoltagesV: { float: null },
    branchCurrentsMa: { LED0: 0 },
    partPowerW: { R0: 0 }
  });
  assert.deepEqual(out.results.map((r) => [r.id, r.passed]), [['i0', true], ['p0', true], ['iX', true], ['vX', false]]);
  assert.equal(out.results[3]?.measured, null);
  assert.match(out.results[3]?.detail ?? '', /Floating/);
  assert.equal(out.passed, 3);
  assert.equal(out.failed, 1);
});

test('0897: negative and non-finite thermal inputs clamp instead of producing NaN', () => {
  const [negative, nan] = analyzeThermalDerating([
    { ref: 'U1', name: 'negative power', powerW: -5, thetaJaCPerW: 100, maxJunctionC: 125 },
    { ref: 'U2', name: 'NaN soup', powerW: Number.NaN, thetaJaCPerW: Number.NaN, maxJunctionC: Number.NaN }
  ], Number.NaN);
  assert.ok(negative);
  assert.ok(nan);
  assert.equal(negative.powerW, 0);
  assert.equal(negative.junctionC, 25, 'NaN ambient falls back to 25 °C');
  assert.equal(negative.status, 'OK');
  assert.ok(Number.isFinite(negative.junctionC) && Number.isFinite(negative.marginC));
  assert.equal(nan.powerW, 0);
  assert.equal(nan.thetaJaCPerW, 0.1);
  assert.equal(nan.maxJunctionC, 125);
  assert.ok(Number.isFinite(nan.junctionC) && Number.isFinite(nan.utilizationPct));
  // Ambient at/above the junction limit is always OVER_TEMP, never a negative margin.
  const [hotAmbient] = analyzeThermalDerating([{ ref: 'U3', name: 'hot', powerW: 0.1, thetaJaCPerW: 10, maxJunctionC: 100 }], 120);
  assert.ok(hotAmbient);
  assert.equal(hotAmbient.status, 'OVER_TEMP');
  assert.equal(hotAmbient.utilizationPct, 100);
});

test('0897: BOM risk survives missing identity, zero quantities, NaN prices and EOL parts', () => {
  const risk = analyzeBomRisk([
    { slug: '', qty: 0, unitPriceUsd: Number.NaN, lifecycle: 'Active', alternateCount: 0 },
    { slug: 'eol-part', qty: 2, unitPriceUsd: 1.5, lifecycle: 'Obsolete', alternateCount: 0 },
    { slug: 'nrnd-part', qty: Number.NaN, unitPriceUsd: -1, lifecycle: 'NRND', alternateCount: 1 },
    { slug: 'fine', qty: 3, unitPriceUsd: 0.25, lifecycle: 'Active', alternateCount: 2 }
  ]);
  assert.equal(risk.uniqueSkus, 4);
  assert.equal(risk.totalParts, 5, 'NaN/negative quantities truncate to zero-safe values');
  assert.equal(risk.atRiskSkus, 2, 'NRND + Obsolete are at risk');
  assert.equal(risk.singleSourceSkus, 2);
  assert.ok(Number.isFinite(risk.extendedCostUsd));
  assert.equal(risk.extendedCostUsd, 3.75);
  assert.ok(risk.riskScore >= 0 && risk.riskScore <= 100);
  assert.equal(analyzeBomRisk([]).riskScore, 0, 'empty BOM has zero risk');
  // Many risky parts: the documented 0..100 scale currently tops out at 60 because each
  // SKU contributes at most 40 (at-risk) + 20 (single-source). Pinned so a rebalance is noticed.
  const capped = analyzeBomRisk(Array.from({ length: 50 }, (_, i) => ({ slug: `s${i}`, qty: 1, unitPriceUsd: 1, lifecycle: 'Obsolete' as const, alternateCount: 0 })));
  assert.equal(capped.riskScore, 100);
});

test('0897: HV creepage class demands the widest clearance and drives net classification', () => {
  const hv = classifyNetName('AC_MAINS');
  assert.equal(hv.id, 'high-voltage');
  assert.ok(hv.clearanceMm >= 2.5, `HV clearance ${hv.clearanceMm} mm`);
  assert.ok(hv.clearanceMm > (DEFAULT_NET_CLASSES[0]?.clearanceMm ?? 0) * 10);
  assert.equal(classifyNetName('HV_BUS').id, 'high-voltage');
  assert.equal(classifyNetName('LINE_L').id, 'high-voltage');
  assert.equal(classifyNetName('NEUTRAL').id, 'high-voltage');
  assert.equal(classifyNetName('USB_DM').id, 'diff-pair');
  assert.equal(classifyNetName('').id, 'default');
  assert.equal(classifyNetName('  vcc  ').id, 'power');
  // Every class is internally consistent.
  for (const c of DEFAULT_NET_CLASSES) {
    assert.ok(c.traceWidthMm > 0 && c.clearanceMm > 0 && c.viaDrillMm > 0);
    assert.ok(c.viaPadMm > c.viaDrillMm, `${c.id}: pad must exceed drill`);
  }
});

test('0897: CSV escaping keeps missing/negative/NaN values copy-safe', () => {
  assert.equal(escapeCsvCell(undefined), '');
  assert.equal(escapeCsvCell(null), '');
  assert.equal(escapeCsvCell(Number.NaN), 'NaN');
  assert.equal(escapeCsvCell(-1), '-1', 'negative numbers are not treated as formulas');
  assert.equal(escapeCsvCell('=1+1'), "'=1+1");
  assert.equal(escapeCsvCell('a,"b"'), '"a,""b"""');
});

/* ------------------------------------------------------------------ *
 * 0898: pcb-custom-shapes / pad geometry edge cases                   *
 * ------------------------------------------------------------------ */

test('0898: every outline preset has finite geometry and sane custom-dimension clamping', () => {
  for (const preset of PCB_OUTLINE_PRESETS) {
    const geom = buildPcbOutline(preset.id);
    assert.equal(geom.id, preset.id);
    assert.ok(geom.widthMm > 0 && geom.heightMm > 0);
    const numbers = [...geom.pathMm.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
    assert.ok(numbers.length > 0);
    assert.ok(numbers.every(Number.isFinite), `${preset.id} path has non-finite numbers`);
    for (const hole of geom.mountingHoles) {
      assert.ok(Number.isFinite(hole.xMm) && Number.isFinite(hole.yMm));
      assert.ok(hole.drillMm > 0 && hole.padMm > hole.drillMm);
    }
    const svg = renderCustomPcbOutlineSvg(geom);
    assert.ok(!/NaN|Infinity/.test(svg), `${preset.id} SVG has non-finite values`);
    assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  }
  for (const preset of ['rect', 'rounded', 'circle', 'uno-shield'] as PcbOutlinePresetId[]) {
    const tiny = buildPcbOutline(preset, 0, -10);
    assert.ok(tiny.widthMm >= 20 && tiny.heightMm >= 20, `${preset} clamps to >= 20 mm`);
    const geom = buildPcbOutline(preset, 123.4, 56.7);
    for (const hole of geom.mountingHoles) {
      assert.ok(hole.xMm >= 0 && hole.xMm <= geom.widthMm, `${preset} hole x in bounds`);
      assert.ok(hole.yMm >= 0 && hole.yMm <= geom.heightMm, `${preset} hole y in bounds`);
    }
    const plain = renderCustomPcbOutlineSvg(geom, { showDimensions: false, lightMode: true });
    assert.ok(!/mm<\/text>/.test(plain), 'dimension callouts can be disabled');
  }
  const gamepad = buildPcbOutline('gamepad');
  assert.equal(gamepad.widthMm, 150);
  assert.equal(gamepad.heightMm, 85);
  assert.equal(gamepad.mountingHoles.length, 4);
});

test('0898: concave pads with holes are validated (winding, containment, overlap)', () => {
  // Concave "U" shape, CCW.
  const uShape: Polygon = [
    { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 7, y: 10 },
    { x: 7, y: 3 }, { x: 3, y: 3 }, { x: 3, y: 10 }, { x: 0, y: 10 }
  ];
  assert.ok(polygonSignedArea(uShape) > 0, 'fixture is CCW');
  assert.deepEqual(validatePadPolygon(uShape), { ok: true, errors: [] });

  const outer: Polygon = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }, { x: 0, y: 20 }];
  const holeCw: Polygon = [{ x: 5, y: 5 }, { x: 5, y: 9 }, { x: 9, y: 9 }, { x: 9, y: 5 }];
  assert.deepEqual(validatePadPolygon(outer, [holeCw]), { ok: true, errors: [] });

  const holeCcw = [...holeCw].reverse();
  assert.ok(validatePadPolygon(outer, [holeCcw]).errors.some((e) => /must be wound clockwise/.test(e)));
  const outside: Polygon = [{ x: 30, y: 30 }, { x: 30, y: 34 }, { x: 34, y: 34 }, { x: 34, y: 30 }];
  assert.ok(validatePadPolygon(outer, [outside]).errors.some((e) => /not fully inside/.test(e)));
  const overlapping: Polygon = [{ x: 4, y: 4 }, { x: 4, y: 8 }, { x: 8, y: 8 }, { x: 8, y: 4 }];
  const overlapErrors = validatePadPolygon(outer, [holeCw, overlapping]).errors;
  assert.ok(overlapErrors.some((e) => /overlaps hole/.test(e)), overlapErrors.join('\n'));

  const cwOuter = [...outer].reverse();
  assert.ok(validatePadPolygon(cwOuter).errors.some((e) => /counter-clockwise/.test(e)));
  const bowtie: Polygon = [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 10, y: 0 }, { x: 0, y: 10 }];
  assert.equal(validatePadPolygon(bowtie).ok, false, 'self-intersecting outer is rejected');
});

test('0898: rotation quantizes to 0.1 degree and flip/layer fallback resolves the right pad', () => {
  const rect: Polygon = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 4 }, { x: 0, y: 4 }];
  const rotated = rotateItem(rect, 90);
  assert.equal(rotated.angleDeg, 90);
  assert.ok(rotated.bbox);
  const w = rotated.bbox!.maxX - rotated.bbox!.minX;
  const h = rotated.bbox!.maxY - rotated.bbox!.minY;
  assert.ok(Math.abs(w - 4) < 1e-6 && Math.abs(h - 10) < 1e-6, `rotated bbox ${w}x${h}`);
  assert.equal(rotateItem(rect, 45.06).angleDeg, 45.1, '0.1 degree quantization');
  const full = rotateItem(rect, 360);
  for (let i = 0; i < rect.length; i++) {
    assert.ok(Math.hypot((full.points[i]?.x ?? NaN) - (rect[i]?.x ?? NaN), (full.points[i]?.y ?? NaN) - (rect[i]?.y ?? NaN)) < 1e-6);
  }

  const stack: PadStack = {
    id: 'P1',
    drillMm: 0.3,
    top: { shape: 'rect', widthMm: 1, heightMm: 0.6 },
    bottom: { shape: 'circle', diameterMm: 0.8 }
  };
  assert.equal(resolvePadForLayer(stack, 'top')?.shape, 'rect');
  assert.equal(resolvePadForLayer(stack, 'bottom')?.shape, 'circle', 'flip resolves the bottom geometry');
  assert.equal(resolvePadForLayer(stack, 'inner')?.shape, 'rect', 'inner falls back to top');
  const onlyInner: PadStack = { id: 'P2', drillMm: 0.2, inner: { shape: 'circle', diameterMm: 0.5 } };
  assert.equal(resolvePadForLayer(onlyInner, 'top')?.shape, 'circle');
  assert.equal(resolvePadForLayer(onlyInner, 'bottom')?.shape, 'circle');
  assert.equal(resolvePadForLayer({ id: 'P3', drillMm: 0.2 }, 'bottom'), null);
});

test('0898: mask expansion grows and paste reduction shrinks custom pad apertures', () => {
  const pad: Polygon = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
  const padArea = Math.abs(polygonSignedArea(pad));
  const res = computeMaskPasteApertures(pad, { maskExpansionMm: 0.1, pasteReductionMm: 0.1 });
  assert.equal(res.maskOk, true);
  assert.equal(res.pasteOk, true);
  assert.ok(Math.abs(polygonSignedArea(res.mask!)) > padArea, 'mask aperture is larger');
  assert.ok(Math.abs(polygonSignedArea(res.paste!)) < padArea, 'paste aperture is smaller');

  const none = computeMaskPasteApertures(pad, { maskExpansionMm: 0, pasteReductionMm: 0 });
  assert.deepEqual(none.mask, pad);
  assert.deepEqual(none.paste, pad);

  const collapsed = computeMaskPasteApertures(pad, { maskExpansionMm: 0, pasteReductionMm: 100 });
  assert.equal(collapsed.pasteOk, false);
  assert.equal(collapsed.paste, null);

  const concave: Polygon = [
    { x: 0, y: 0 }, { x: 8, y: 0 }, { x: 8, y: 8 }, { x: 5, y: 8 },
    { x: 5, y: 3 }, { x: 3, y: 3 }, { x: 3, y: 8 }, { x: 0, y: 8 }
  ];
  const concaveRes = computeMaskPasteApertures(concave, { maskExpansionMm: 0.05, pasteReductionMm: 0.05 });
  assert.equal(concaveRes.maskOk, true, concaveRes.errors.join('\n'));
  assert.equal(concaveRes.pasteOk, true, concaveRes.errors.join('\n'));

  const bowtie: Polygon = [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 10, y: 0 }, { x: 0, y: 10 }];
  const invalid = computeMaskPasteApertures(bowtie, { maskExpansionMm: 0.1, pasteReductionMm: 0.1 });
  assert.equal(invalid.maskOk, false);
  assert.equal(invalid.pasteOk, false);
  assert.ok(invalid.errors.length > 0);
});
