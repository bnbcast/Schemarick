import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONNECTOR_MECHANICAL_SPECS,
  CREEPAGE_BANDS,
  HIGH_VOLTAGE_PART_SPECS,
  RF_MODULE_SPECS,
  antennaKeepoutRect,
  auditConnectorPlacement,
  auditCreepage,
  auditHighVoltageParts,
  auditRfAntennaKeepout,
  creepageMmForVoltage,
  rectEdgeGapMm,
  type RfModuleSpec
} from '../src/studio/library-mechanical.ts';
import { ESP32_WROOM_LAND_PATTERN } from '../src/studio/pcb-tools.ts';

test('0832: connector specs are complete and placement checks edge alignment, overhang and mating clearance', () => {
  for (const [id, spec] of Object.entries(CONNECTOR_MECHANICAL_SPECS)) {
    assert.equal(spec.id, id);
    assert.ok(spec.bodyDepthMm > 0, id);
    assert.ok(spec.matingClearanceMm > 0, id);
    assert.ok(spec.maxOverhangMm >= 0, id);
    assert.ok(spec.edgeToleranceMm > 0, id);
  }
  const usbC = CONNECTOR_MECHANICAL_SPECS['usb-c'];
  const board = { x: 0, y: 0, w: 50, h: 40 };
  const flush = auditConnectorPlacement({ spec: usbC, board, body: { x: 20, y: 32, w: 9, h: 8 }, edge: 'bottom' });
  assert.equal(flush.ok, true, flush.issues.join('; '));
  assert.equal(flush.overhangMm, 0);
  assert.deepEqual(flush.matingZone, { x: 20.03, y: 40, w: 8.94, h: 10 });

  const blocked = auditConnectorPlacement({ spec: usbC, board, body: { x: 20, y: 32, w: 9, h: 8 }, edge: 'bottom', obstacles: [{ x: 20, y: 42, w: 5, h: 5 }] });
  assert.equal(blocked.ok, false);
  assert.ok(blocked.issues.some((i) => /Mating clearance blocked/.test(i)));

  const inset = auditConnectorPlacement({ spec: usbC, board, body: { x: 20, y: 30, w: 9, h: 8 }, edge: 'bottom' });
  assert.ok(inset.issues.some((i) => /inset 2 mm/.test(i)));

  const excessive = auditConnectorPlacement({ spec: usbC, board, body: { x: 20, y: 36, w: 9, h: 8 }, edge: 'bottom' });
  assert.ok(excessive.issues.some((i) => /overhangs the bottom edge by 4 mm/.test(i)));

  const sideways = auditConnectorPlacement({ spec: usbC, board, body: { x: 48, y: 32, w: 9, h: 8 }, edge: 'bottom' });
  assert.ok(sideways.issues.some((i) => /not aligned/.test(i)));

  const oversizedCutout = auditConnectorPlacement({ spec: usbC, board, body: { x: 20, y: 32, w: 3, h: 8 }, edge: 'bottom' });
  assert.ok(oversizedCutout.issues.some((i) => /Cutout width 8.94 mm exceeds connector body span 3 mm/.test(i)));

  const leftEdge = auditConnectorPlacement({ spec: usbC, board, body: { x: -0.2, y: 10, w: 9, h: 10 }, edge: 'left' });
  assert.equal(leftEdge.ok, true, leftEdge.issues.join('; '));
  assert.equal(leftEdge.matingZone.x, -10);
});

test('0833: every PCB/chip antenna module declares a keepout and blocks metal inside it', () => {
  for (const spec of Object.values(RF_MODULE_SPECS)) {
    if (spec.antennaKind === 'pcb-trace' || spec.antennaKind === 'chip') {
      assert.ok(spec.keepoutMm, `${spec.id} must declare a keepout`);
      assert.ok(spec.keepoutMm[0] > 0 && spec.keepoutMm[1] > 0, spec.id);
    }
    const clean = auditRfAntennaKeepout(spec);
    assert.equal(clean.ok, true, `${spec.id}: ${clean.issues.join('; ')}`);
  }
  const esp32 = RF_MODULE_SPECS['esp32-wroom-32'];
  assert.ok(esp32);
  assert.deepEqual(esp32.keepoutMm, ESP32_WROOM_LAND_PATTERN.antennaKeepoutMm);
  assert.deepEqual(antennaKeepoutRect(esp32), { x: -9, y: 12.75, w: 18, h: 6 });
  const blocked = auditRfAntennaKeepout(esp32, [{ x: 0, y: 13, w: 1, h: 1 }]);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.issues.some((i) => /obstacle 0 overlaps antenna keepout/.test(i)));

  const external = RF_MODULE_SPECS['esp32-wroom-32ue'];
  assert.ok(external);
  assert.equal(external.antennaKind, 'external-connector');
  assert.equal(auditRfAntennaKeepout(external).keepout, null);
  assert.equal(auditRfAntennaKeepout(external).ok, true);

  const make = (edge: RfModuleSpec['antennaEdge']): RfModuleSpec => ({
    id: `m-${edge}`, name: edge, bodyWidthMm: 10, bodyHeightMm: 20, antennaKind: 'pcb-trace', antennaEdge: edge, keepoutMm: [10, 4]
  });
  assert.deepEqual(antennaKeepoutRect(make('top')), { x: -5, y: 10, w: 10, h: 4 });
  assert.deepEqual(antennaKeepoutRect(make('bottom')), { x: -5, y: -14, w: 10, h: 4 });
  assert.deepEqual(antennaKeepoutRect(make('left')), { x: -9, y: -5, w: 4, h: 10 });
  assert.deepEqual(antennaKeepoutRect(make('right')), { x: 5, y: -5, w: 4, h: 10 });

  const missing = auditRfAntennaKeepout({ ...make('top'), keepoutMm: null });
  assert.equal(missing.ok, false);
  assert.ok(missing.issues.some((i) => /no mandatory keepout/.test(i)));
});

test('0834: creepage bands are monotonic and the audit requires slots for tight HV spacing', () => {
  assert.deepEqual(CREEPAGE_BANDS.map((b) => b.maxVoltageV), [...CREEPAGE_BANDS.map((b) => b.maxVoltageV)].sort((a, b) => a - b));
  for (let i = 1; i < CREEPAGE_BANDS.length; i++) {
    const prev = CREEPAGE_BANDS[i - 1];
    const cur = CREEPAGE_BANDS[i];
    assert.ok(prev && cur);
    assert.ok(cur.pollution2Mm >= prev.pollution2Mm);
    assert.ok(cur.pollution3Mm >= prev.pollution3Mm);
  }
  assert.equal(creepageMmForVoltage(0), 0.08);
  assert.equal(creepageMmForVoltage(50), 0.6);
  assert.equal(creepageMmForVoltage(250), 1.25);
  assert.equal(creepageMmForVoltage(400), 2.0);
  assert.equal(creepageMmForVoltage(1000), 5.0);
  assert.equal(creepageMmForVoltage(2000), 10.0, 'above 1 kV extrapolates');
  assert.equal(creepageMmForVoltage(250, { pollutionDegree: 3 }), 2.5);
  assert.equal(creepageMmForVoltage(250, { coated: true }), 0.625);

  assert.equal(rectEdgeGapMm({ x: 0, y: 0, w: 1, h: 1 }, { x: 2, y: 0, w: 1, h: 1 }), 1);
  assert.equal(rectEdgeGapMm({ x: 0, y: 0, w: 1, h: 1 }, { x: 2, y: 2, w: 1, h: 1 }), 1.414);
  assert.equal(rectEdgeGapMm({ x: 0, y: 0, w: 2, h: 2 }, { x: 1, y: 1, w: 2, h: 2 }), 0);

  const tight = auditCreepage({ workingVoltageV: 400, padA: { x: 0, y: 0, w: 1, h: 1 }, padB: { x: 2, y: 0, w: 1, h: 1 } });
  assert.equal(tight.ok, false);
  assert.equal(tight.requiredMm, 2.0);
  assert.ok(tight.issues.some((i) => /add a creepage slot/.test(i)));
  const slotted = auditCreepage({ workingVoltageV: 400, padA: { x: 0, y: 0, w: 1, h: 1 }, padB: { x: 2, y: 0, w: 1, h: 1 }, slotDepthMm: 0.5 });
  assert.equal(slotted.ok, true, slotted.issues.join('; '));
  assert.equal(slotted.surfacePathMm, 2);
  const shallowSlot = auditCreepage({ workingVoltageV: 400, padA: { x: 0, y: 0, w: 1, h: 1 }, padB: { x: 2, y: 0, w: 1, h: 1 }, slotDepthMm: 0.2 });
  assert.ok(shallowSlot.issues.some((i) => /deepen the slot/.test(i)));
  const overlap = auditCreepage({ workingVoltageV: 50, padA: { x: 0, y: 0, w: 2, h: 2 }, padB: { x: 1, y: 1, w: 2, h: 2 } });
  assert.ok(overlap.issues.some((i) => /short/.test(i)));
  const tiny = auditCreepage({ workingVoltageV: 5, padA: { x: 0, y: 0, w: 1, h: 1 }, padB: { x: 1.1, y: 0, w: 1, h: 1 } });
  assert.ok(tiny.issues.some((i) => /fabrication minimum/.test(i)));

  assert.ok(HIGH_VOLTAGE_PART_SPECS.length >= 4);
  const audits = auditHighVoltageParts();
  assert.equal(audits.length, HIGH_VOLTAGE_PART_SPECS.length);
  for (const audit of audits) assert.equal(audit.ok, true, `${audit.id}: ${audit.issues.join('; ')}`);
  const failing = auditHighVoltageParts([{ id: 'bad', name: 'Bad', workingVoltageV: 400, padGapMm: 0.5 }]);
  assert.equal(failing[0]?.ok, false);
});
