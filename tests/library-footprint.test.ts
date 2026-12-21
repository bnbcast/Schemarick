import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IPC7351_GOALS,
  auditIpc7351Density,
  auditPasteMaskPin1,
  auditPolarOrientation,
  auditThruHolePlating,
  bgaGridPadIds,
  bgaPadName,
  comparePadIds,
  footprintFromPins,
  minPadCenterDistance,
  padRect,
  parsePadId,
  placeSilkDesignator,
  platedDrillForLead,
  rectContains,
  rectsOverlap,
  selfCheckFootprint,
  sortPadIds,
  validateCustomFootprint,
  validateParametricPads,
  type FootprintLike,
  type PadRectMm
} from '../src/studio/library-footprint.ts';
import { SMD_FOOTPRINTS, POWER_FOOTPRINTS, IC_FOOTPRINTS } from '../src/studio/pcb-tools.ts';
import { generateConnectorSpec, generateGenericIc, generatePinHeader, generateScrewTerminal } from '../src/studio/part-generators.ts';
import { qfnPadWizard, SWITCH_RELAY_FOOTPRINTS } from '../src/studio/part-editor-extras.ts';

function chipFootprint(name: string, pitchMm: number, padW: number, padH: number, courtyardExcess = 0.25): FootprintLike {
  const span = pitchMm + padW;
  return {
    name,
    pads: [
      { id: '1', x: -pitchMm / 2, y: 0, w: padW, h: padH, layer: 'top', net: 'N1' },
      { id: '2', x: pitchMm / 2, y: 0, w: padW, h: padH, layer: 'top', net: 'N2' }
    ],
    courtyard: { x: -span / 2 - courtyardExcess, y: -padH / 2 - courtyardExcess, w: span + courtyardExcess * 2, h: padH + courtyardExcess * 2 },
    polarity: 'none'
  };
}

const CHIP_BODIES: Record<string, { lengthMm: number; widthMm: number }> = {
  '0201': { lengthMm: 0.6, widthMm: 0.3 },
  '0402': { lengthMm: 1.0, widthMm: 0.5 },
  '0603': { lengthMm: 1.6, widthMm: 0.8 },
  '0805': { lengthMm: 2.0, widthMm: 1.25 },
  '1206': { lengthMm: 3.2, widthMm: 1.6 }
};

test('0805: IPC-7351B density audit covers every built-in chip footprint', () => {
  assert.deepEqual(IPC7351_GOALS.least, { toeMm: 0.15, sideMm: -0.05, heelMm: 0.05, courtyardExcessMm: 0.1 });
  assert.deepEqual(IPC7351_GOALS.nominal, { toeMm: 0.35, sideMm: 0.05, heelMm: 0.15, courtyardExcessMm: 0.25 });
  assert.deepEqual(IPC7351_GOALS.most, { toeMm: 0.55, sideMm: 0.15, heelMm: 0.25, courtyardExcessMm: 0.5 });
  const audits = Object.entries(SMD_FOOTPRINTS).map(([key, fp]) => {
    const body = CHIP_BODIES[key];
    assert.ok(body);
    const audit = auditIpc7351Density(chipFootprint(key, fp.pitchMm, fp.padW, fp.padH), body);
    assert.ok(audit.density, `${key} must classify to a density level`);
    assert.ok(Number.isFinite(audit.achieved.toeMm));
    assert.ok(audit.achieved.courtyardExcessMm !== null);
    return { key, audit };
  });
  assert.equal(audits.length, 5);
  const clean = audits.filter((a) => a.audit.issues.length === 0).map((a) => a.key);
  // Documented state of the built-ins: 0402/0603 conform, 0201/0805/1206 deviate.
  assert.deepEqual(clean, ['0402', '0603']);
  assert.ok(audits.find((a) => a.key === '1206')!.audit.issues.some((i) => /Toe fillet/.test(i)));
  assert.ok(audits.find((a) => a.key === '0201')!.audit.issues.some((i) => /Courtyard/.test(i)));
  // Body mismatch must surface as a pad-overlap error instead of a silent pass.
  const overlapping = auditIpc7351Density(chipFootprint('bad', 0.2, 0.5, 0.5), { lengthMm: 5, widthMm: 5 });
  assert.ok(overlapping.issues.some((i) => /overlap|touch/.test(i)));
  const chipBody = CHIP_BODIES['0603'];
  assert.ok(chipBody);
  assert.ok(auditIpc7351Density({ name: 'one', pads: [{ id: '1', x: 0, y: 0, w: 1, h: 1 }] }, chipBody).issues[0]?.includes('Expected exactly 2'));
});

test('0806: paste, mask and pin-1 markers validate across built-in footprint families', () => {
  for (const [key, fp] of Object.entries(SMD_FOOTPRINTS)) {
    const audit = auditPasteMaskPin1(chipFootprint(key, fp.pitchMm, fp.padW, fp.padH));
    assert.deepEqual(audit.issues, [], `${key}: ${audit.issues.join('; ')}`);
    assert.equal(audit.padCount, 2);
    assert.equal(audit.pastePads, 2);
    assert.equal(audit.maskPads, 2);
  }
  for (const [key, fp] of Object.entries(POWER_FOOTPRINTS)) {
    const pads: PadRectMm[] = Array.from({ length: fp.pins }, (_, i) => ({
      id: String(i + 1), x: i * fp.pitchMm, y: 0, w: Math.min(fp.pitchMm * 0.8, 1.2), h: Math.min(fp.pitchMm * 0.8, 1.2),
      layer: fp.mount === 'THT' ? 'through' : 'top', ...(fp.mount === 'THT' ? { drill: 0.8 } : {}),
      net: `N${i + 1}`, ...(i === 0 ? { pin1: true } : {})
    }));
    const audit = auditPasteMaskPin1({ name: key, pads, polarity: 'none' });
    assert.deepEqual(audit.issues, [], `${key}: ${audit.issues.join('; ')}`);
    assert.equal(audit.pin1Marked, true);
  }
  for (const [key, fp] of Object.entries(IC_FOOTPRINTS)) {
    const padW = Math.min(0.3, fp.pitchMm * 0.5);
    const pads: PadRectMm[] = Array.from({ length: fp.pins }, (_, i) => ({
      id: key === 'BGA-64' ? bgaPadName(Math.floor(i / 8) + 1, (i % 8) + 1) : String(i + 1),
      x: i * fp.pitchMm, y: 0, w: padW, h: padW, layer: 'top', net: `N${i + 1}`, ...(i === 0 ? { pin1: true } : {})
    }));
    const audit = auditPasteMaskPin1({ name: key, pads, polarity: 'none' });
    assert.deepEqual(audit.issues, [], `${key}: ${audit.issues.join('; ')}`);
    assert.equal(audit.padCount, fp.pins);
  }
  const tactileFp = SWITCH_RELAY_FOOTPRINTS['tactile-6x6'];
  assert.ok(tactileFp);
  const tactile = {
    name: 'tactile-6x6',
    pads: [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx = 0, sy = 0], i) => ({
      id: String(i + 1), x: sx * tactileFp.pinPitchX / 2, y: sy * tactileFp.pinPitchY / 2,
      w: 1.6, h: 1.6, drill: tactileFp.drillMm, layer: 'through' as const, net: `N${i + 1}`, ...(i === 0 ? { pin1: true } : {})
    }))
  };
  assert.deepEqual(auditPasteMaskPin1(tactile).issues, []);
  const relay = SWITCH_RELAY_FOOTPRINTS['relay-spdt-srd'];
  const relayPads: PadRectMm[] = Array.from({ length: 5 }, (_, i) => ({
    id: String(i + 1), x: i * relay.contactPitchMm, y: i === 0 ? -relay.coilPitchMm / 2 : relay.coilPitchMm / 2,
    w: 1.6, h: 1.6, drill: relay.drillMm, layer: 'through', net: `N${i + 1}`, ...(i === 0 ? { pin1: true } : {})
  }));
  assert.deepEqual(auditPasteMaskPin1({ name: 'relay-spdt-srd', pads: relayPads }).issues, []);
  const noPin1 = auditPasteMaskPin1({ name: 'ic', pads: [1, 2, 3, 4].map((n) => ({ id: String(n), x: n, y: 0, w: 0.5, h: 0.5, layer: 'top' as const })) });
  assert.ok(noPin1.issues.some((i) => /pin-1/.test(i)));
  const badMask = auditPasteMaskPin1({ name: 'm', pads: [{ id: '1', x: 0, y: 0, w: 1, h: 1, maskExpansion: 0.5, pasteRatio: 1.5 }] });
  assert.ok(badMask.issues.some((i) => /mask expansion/.test(i)));
  assert.ok(badMask.issues.some((i) => /paste ratio/.test(i)));
  const thtPaste = auditPasteMaskPin1({ name: 't', pads: [{ id: '1', x: 0, y: 0, w: 2, h: 2, drill: 1, layer: 'through', pasteRatio: 0.9, pin1: true }] });
  assert.ok(thtPaste.issues.some((i) => /THT pad/.test(i)));
});

test('0807: THT plating allowance helper enforces lead + 0.05…0.10 mm', () => {
  assert.equal(platedDrillForLead(0.5), 0.575);
  assert.equal(platedDrillForLead(0.8), 0.875);
  const good = auditThruHolePlating({ id: '1', drill: 0.8, w: 1.6, h: 1.6 }, 0.72);
  assert.equal(good.ok, true);
  assert.equal(good.allowanceMm, 0.08);
  assert.equal(auditThruHolePlating({ id: '1', drill: 0.7, w: 1.6, h: 1.6 }, 0.72).ok, false);
  const loose = auditThruHolePlating({ id: '1', drill: 1.0, w: 1.6, h: 1.6 }, 0.64);
  assert.equal(loose.ok, false);
  assert.ok(loose.issues.some((i) => /exceeds lead/.test(i)));
  const tightRing = auditThruHolePlating({ id: '1', drill: 1.0, w: 1.1, h: 1.1 }, 0.95);
  assert.ok(tightRing.issues.some((i) => /annular ring/.test(i)));
  // Built-in THT packages: derive the plated drill from the real lead diameter.
  const THT_LEADS: Record<'TO-92' | 'TO-220', number> = { 'TO-92': 0.5, 'TO-220': 0.8 };
  for (const [key, lead] of Object.entries(THT_LEADS) as Array<['TO-92' | 'TO-220', number]>) {
    assert.equal(POWER_FOOTPRINTS[key].mount, 'THT');
    const drill = platedDrillForLead(lead);
    const audit = auditThruHolePlating({ id: key, drill, w: drill + 0.6, h: drill + 0.6 }, lead);
    assert.equal(audit.ok, true, `${key}: ${audit.issues.join('; ')}`);
    assert.ok(audit.allowanceMm >= 0.05 && audit.allowanceMm <= 0.1);
  }
  assert.equal(auditThruHolePlating({ id: 'TO-92', drill: 0.52, w: 1.2, h: 1.2 }, 0.5).ok, false);
});

test('0808: every parametric generator produces valid non-overlapping pad coordinates', () => {
  for (let n = 2; n <= 64; n += 2) {
    const ic = generateGenericIc(n, 'DIP', undefined, 2.54);
    const check = validateParametricPads(ic.pins, ic.pitchMm);
    assert.deepEqual(check.issues, [], `DIP-${n}: ${check.issues.join('; ')}`);
  }
  for (let cols = 1; cols <= 20; cols++) {
    for (const rows of [1, 2] as const) {
      const hdr = generatePinHeader(cols, rows);
      assert.deepEqual(validateParametricPads(hdr.pins, hdr.pitchMm).issues, [], `header ${rows}x${cols}`);
      assert.equal(hdr.pins.length, rows * cols);
    }
  }
  for (const family of ['JST-PH', 'JST-XH', 'Molex-KK', 'Dupont'] as const) {
    for (let n = 1; n <= 10; n++) {
      const conn = generateConnectorSpec(family, n);
      assert.deepEqual(validateParametricPads(conn.pins, conn.pitchMm).issues, [], `${family}-${n}`);
    }
  }
  for (let n = 1; n <= 8; n++) {
    const term = generateScrewTerminal(n);
    assert.deepEqual(validateParametricPads(term.pins, term.pitchMm).issues, [], `terminal-${n}`);
  }
  for (const [body, pinsPerSide, pitch] of [[5, 8, 0.5], [7, 10, 0.5], [4, 6, 0.4], [10, 20, 0.5]] as const) {
    const qfn = qfnPadWizard(body, pinsPerSide, pitch);
    // Corner pads of adjacent sides can legitimately sit closer than the pitch; only check uniqueness/finiteness.
    assert.deepEqual(validateParametricPads(qfn).issues, [], `QFN ${body}/${pinsPerSide}`);
    assert.equal(qfn.length, pinsPerSide * 4);
  }
  assert.equal(validateParametricPads([{ index: 1, xMm: 0, yMm: 0 }, { index: 2, xMm: 0, yMm: 0 }]).ok, false);
  assert.equal(validateParametricPads([{ index: 1, xMm: 0, yMm: 0 }, { index: 2, xMm: 0.2, yMm: 0 }], 0.5).ok, false);
});

test('0821: custom footprint validation rejects overlapping nets, zero drills and missing courtyards', () => {
  const valid: FootprintLike = {
    name: 'OK',
    pads: [
      { id: '1', x: 0, y: 0, w: 1.6, h: 1.6, drill: 0.8, layer: 'through', net: 'A', pin1: true },
      { id: '2', x: 2.54, y: 0, w: 1.6, h: 1.6, drill: 0.8, layer: 'through', net: 'B' }
    ],
    courtyard: { x: -1.3, y: -1.3, w: 5.14, h: 2.6 },
    mounting: 'tht'
  };
  assert.deepEqual(validateCustomFootprint(valid).errors, []);
  const cases: Array<[string, FootprintLike]> = [
    ['overlap', { ...valid, pads: [{ id: '1', x: 0, y: 0, w: 2, h: 2, net: 'A' }, { id: '2', x: 0.5, y: 0, w: 2, h: 2, net: 'B' }] }],
    ['zero drill', { ...valid, pads: [{ id: '1', x: 0, y: 0, w: 2, h: 2, drill: 0, layer: 'through' }] }],
    ['no courtyard', { ...valid, courtyard: null }],
    ['outside courtyard', { ...valid, courtyard: { x: 0, y: 0, w: 1, h: 1 } }],
    ['duplicate id', { ...valid, pads: [valid.pads[0] ?? { id: '1', x: 0, y: 0, w: 1, h: 1 }, { ...(valid.pads[1] ?? { id: '2', x: 1, y: 0, w: 1, h: 1 }), id: '1' }] }],
    ['zero size', { ...valid, pads: [{ id: '1', x: 0, y: 0, w: 0, h: 1 }] }]
  ];
  for (const [label, fp] of cases) {
    const result = validateCustomFootprint(fp);
    assert.equal(result.ok, false, `${label} must be rejected`);
    assert.ok(result.errors.length > 0, label);
  }
  const sameNet = validateCustomFootprint({ ...valid, pads: [{ id: '1', x: 0, y: 0, w: 2, h: 2, net: 'A' }, { id: '2', x: 0.5, y: 0, w: 2, h: 2, net: 'A' }] });
  assert.ok(sameNet.warnings.some((w) => /Same-net/.test(w)));
});

test('0835: every generated footprint passes DRC self-checks', () => {
  for (let n = 2; n <= 64; n += 2) {
    const ic = generateGenericIc(n, 'DIP', undefined, 2.54);
    const fp = footprintFromPins(`DIP-${n}`, ic.pins, { padW: 1.6, padH: 1.6, courtyardMarginMm: 0.25 });
    const check = selfCheckFootprint(fp);
    assert.deepEqual(check.errors, [], `DIP-${n}: ${check.errors.join('; ')}`);
  }
  for (const cols of [1, 2, 4, 8, 16]) {
    const hdr = generatePinHeader(cols);
    const fp = footprintFromPins(`HDR-${cols}`, hdr.pins, { padW: Math.min(1.7, hdr.pitchMm * 0.7), padH: Math.min(1.7, hdr.pitchMm * 0.7) });
    assert.deepEqual(selfCheckFootprint(fp).errors, [], `header ${cols}`);
  }
  for (const family of ['JST-PH', 'JST-XH', 'Molex-KK', 'Dupont'] as const) {
    const conn = generateConnectorSpec(family, 4);
    const fp = footprintFromPins(`${family}-4`, conn.pins, { padW: Math.min(1.2, conn.pitchMm * 0.6), padH: 1.6 });
    assert.deepEqual(selfCheckFootprint(fp).errors, [], family);
  }
  assert.equal(selfCheckFootprint({ name: 'bad', pads: [] }).ok, false);
});

test('0840: BGA alphanumeric pad ids sort naturally', () => {
  assert.deepEqual(parsePadId('AA4'), { row: 'AA', col: 4 });
  assert.equal(parsePadId('1'), null);
  assert.equal(bgaPadName(1, 1), 'A1');
  assert.equal(bgaPadName(2, 12), 'B12');
  assert.equal(bgaPadName(27, 1), 'AA1');
  assert.equal(bgaPadName(28, 1), 'AB1');
  assert.ok(comparePadIds('A2', 'A10') < 0);
  assert.ok(comparePadIds('A10', 'B1') < 0);
  assert.ok(comparePadIds('B12', 'AA1') < 0);
  assert.ok(comparePadIds('AA1', 'AA4') < 0);
  assert.deepEqual(sortPadIds(['A10', 'A2', 'AA1', 'B12', 'A1', 'AA4']), ['A1', 'A2', 'A10', 'B12', 'AA1', 'AA4']);
  // Numeric-string sort would give A1, A10, A2 - assert we are not doing that.
  assert.notDeepEqual(sortPadIds(['A2', 'A10']), ['A10', 'A2']);
  assert.deepEqual(bgaGridPadIds(2, 3), ['A1', 'A2', 'A3', 'B1', 'B2', 'B3']);
});

test('0841: silkscreen designators default outside the component body', () => {
  for (const [w, h] of [[2, 1], [10, 5], [30, 30]] as const) {
    const body = { x: 0, y: 0, w, h };
    const placement = placeSilkDesignator(body, { wMm: 4, hMm: 1.2 });
    assert.equal(placement.clearOfBody, true);
    const rect = placement.rotationDeg === 0
      ? { x: placement.x - 2, y: placement.y - 0.6, w: 4, h: 1.2 }
      : { x: placement.x - 0.6, y: placement.y - 2, w: 1.2, h: 4 };
    assert.equal(rectsOverlap(rect, body), false, `${w}x${h} label overlaps body`);
  }
  const body = { x: 0, y: 0, w: 10, h: 5 };
  const avoid = [{ x: 0, y: -3, w: 10, h: 2.5 }];
  const placement = placeSilkDesignator(body, { wMm: 4, hMm: 1.2 }, { avoid });
  assert.equal(placement.clearOfBody, true);
  const rect = { x: placement.x - 2, y: placement.y - 0.6, w: 4, h: 1.2 };
  const firstAvoid = avoid[0];
  assert.ok(firstAvoid);
  assert.equal(rectsOverlap(rect, firstAvoid), false);
  const surrounded = placeSilkDesignator(body, { wMm: 4, hMm: 1.2 }, {
    avoid: [
      { x: -300, y: -300, w: 600, h: 299.8 },
      { x: -300, y: 5.2, w: 600, h: 300 },
      { x: -300, y: -300, w: 299.8, h: 600 },
      { x: 10.2, y: -300, w: 300, h: 600 }
    ]
  });
  assert.equal(surrounded.clearOfBody, false);
});

test('0831: polar footprints need both pad and silkscreen orientation markers', () => {
  const pads: PadRectMm[] = [
    { id: '1', x: 0, y: 0, w: 1, h: 1, pin1: true },
    { id: '2', x: 2, y: 0, w: 1, h: 1 }
  ];
  assert.deepEqual(auditPolarOrientation({ name: 'p', pads, polarity: 'polarized', silk: { pin1Marker: { x: -1, y: 0 } } }).issues, []);
  assert.equal(auditPolarOrientation({ name: 'p', pads, polarity: 'polarized' }).ok, false);
  assert.equal(auditPolarOrientation({ name: 'p', pads, polarity: 'none' }).ok, true);
  // Every polar family the library ships (electrolytic/tantalum caps, diodes, LEDs, connectors)
  // must carry both a pad-1 flag and a silkscreen marker.
  for (const kind of ['polarized', 'diode', 'led', 'connector'] as const) {
    const good = auditPolarOrientation({ name: kind, pads, polarity: kind, silk: { pin1Marker: { x: -1, y: 0 } } });
    assert.deepEqual(good.issues, [], kind);
    const bad = auditPolarOrientation({ name: kind, pads: pads.map((p) => ({ ...p, pin1: false })), polarity: kind });
    assert.equal(bad.ok, false, kind);
    assert.ok(bad.issues.some((i) => /pin-1 pad flag/.test(i)), kind);
    assert.ok(bad.issues.some((i) => /silkscreen pin-1/.test(i)), kind);
  }
  const noPadOne = auditPolarOrientation({
    name: 'conn',
    polarity: 'connector',
    pads: [{ id: 'A', x: 0, y: 0, w: 1, h: 1, pin1: true }, { id: 'B', x: 2, y: 0, w: 1, h: 1 }, { id: 'C', x: 4, y: 0, w: 1, h: 1 }],
    silk: { pin1Marker: { x: -1, y: 0 } }
  });
  assert.ok(noPadOne.issues.some((i) => /No pad named "1"/.test(i)));
});

test('footprint geometry helpers agree on rects and pad distance', () => {
  assert.deepEqual(padRect({ id: '1', x: 0, y: 0, w: 2, h: 4 }), { x: -1, y: -2, w: 2, h: 4 });
  assert.equal(rectsOverlap({ x: 0, y: 0, w: 1, h: 1 }, { x: 0.5, y: 0.5, w: 1, h: 1 }), true);
  assert.equal(rectsOverlap({ x: 0, y: 0, w: 1, h: 1 }, { x: 1, y: 0, w: 1, h: 1 }), false);
  assert.equal(rectContains({ x: 0, y: 0, w: 2, h: 2 }, { x: 0.5, y: 0.5, w: 1, h: 1 }), true);
  assert.equal(minPadCenterDistance([{ id: '1', x: 0, y: 0, w: 1, h: 1 }, { id: '2', x: 3, y: 4, w: 1, h: 1 }]), 5);
  assert.equal(IC_FOOTPRINTS['BGA-64'].pins, 64);
});
