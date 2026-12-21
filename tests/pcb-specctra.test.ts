import test from 'node:test';
import assert from 'node:assert/strict';
import {
  exportDsn,
  importDsn,
  exportSes,
  importSes,
  roundTripDsn,
  roundTripSes,
  type SpecctraBoard,
  type SpecctraSession
} from '../src/studio/pcb-specctra.ts';

const BOARD: SpecctraBoard = {
  name: 'DemoBoard',
  unit: 'mm',
  boundary: { x: 0, y: 0, w: 100, h: 80 },
  layers: [
    { name: 'F.Cu', type: 'signal' },
    { name: 'In1.Cu', type: 'power' },
    { name: 'B.Cu', type: 'signal' }
  ],
  components: [
    {
      ref: 'U1',
      x: 10,
      y: 10,
      side: 'front',
      rotation: 90,
      pads: [
        { id: 'A1', x: 10, y: 10, shape: 'circle', layer: 'F.Cu', dx: 0.4, dy: 0.4 },
        { id: 'A2', x: 11, y: 10, shape: 'rect', layer: 'F.Cu', dx: 0.3, dy: 0.6 }
      ]
    },
    {
      ref: 'J1',
      x: 50,
      y: 5,
      side: 'back',
      rotation: 0,
      pads: [{ id: '1', x: 50, y: 5, shape: 'circle', layer: 'B.Cu', dx: 1, dy: 1 }]
    }
  ],
  nets: [
    { name: 'GND', pins: ['U1-A1', 'J1-1'] },
    { name: 'SPI_CLK', pins: ['U1-A2'] }
  ],
  classes: [
    { name: 'default', clearanceMm: 0.2, widthMm: 0.25, nets: ['SPI_CLK'] },
    { name: 'power', clearanceMm: 0.25, widthMm: 0.6, nets: ['GND'] }
  ]
};

const SESSION: SpecctraSession = {
  boardName: 'DemoBoard',
  resolution: { unit: 'mm', value: 1000 },
  routes: [
    {
      net: 'GND',
      wires: [
        { layer: 'F.Cu', widthMm: 0.25, points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5.5 }] },
        { layer: 'B.Cu', widthMm: 0.5, points: [{ x: 10, y: 5.5 }, { x: 20, y: 5.5 }] }
      ],
      vias: [{ padstack: 'Via_0.3', x: 10, y: 5.5, fromLayer: 'F.Cu', toLayer: 'B.Cu' }]
    },
    {
      net: 'SPI_CLK',
      wires: [{ layer: 'F.Cu', widthMm: 0.2, points: [{ x: 1, y: 1 }, { x: 2.345, y: 1 }] }],
      vias: []
    }
  ]
};

/* 0335: Specctra DSN/SES export/import round-trip for external autorouters. */
test('0335 Specctra DSN export/import round-trips the board model', () => {
  const text = exportDsn(BOARD);
  const flat = text.replace(/\s+/g, ' ');
  assert.match(flat, /^\(pcb DemoBoard/);
  assert.match(flat, /\(unit mm\)/);
  assert.match(flat, /\(boundary/);
  assert.match(flat, /\(layer F\.Cu \(type signal\)\)/);
  assert.match(flat, /\(net GND \(pins U1-A1 J1-1\)\)/);
  assert.match(flat, /\(class power GND/);
  const parsed = importDsn(text);
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.value, BOARD);
  const trip = roundTripDsn(BOARD);
  assert.equal(trip.ok, true, trip.errors.join('; '));
  assert.deepEqual(trip.board, BOARD);
});

/* 0335: SES session round-trip with resolution-scaled integer coordinates. */
test('0335 Specctra SES export/import round-trips routed wires and vias', () => {
  const text = exportSes(SESSION);
  const flat = text.replace(/\s+/g, ' ');
  assert.match(flat, /^\(session DemoBoard/);
  assert.match(flat, /\(resolution mm 1000\)/);
  assert.match(flat, /\(path F\.Cu 250 0 0 10000 0 10000 5500\)/, 'coordinates are integer resolution units');
  const parsed = importSes(text);
  assert.deepEqual(parsed.errors, []);
  assert.deepEqual(parsed.value, SESSION);
  const trip = roundTripSes(SESSION);
  assert.equal(trip.ok, true, trip.errors.join('; '));
  assert.deepEqual(trip.session, SESSION);
});

/* 0335: malformed DSN/SES input is reported instead of throwing. */
test('0335 malformed Specctra input reports structured errors', () => {
  assert.ok(importDsn('(not-a-board)').errors.length > 0);
  assert.ok(importDsn('').errors.length > 0);
  assert.ok(importSes('(session X)').errors.some((e) => /routes/.test(e)));
  const badResolution = importSes('(session X (routes (net N (wire (path F.Cu 100 0 0 1000 0)))) )');
  assert.equal(badResolution.value?.resolution.value, 1000, 'defaults to mm/1000 when resolution is absent');
  assert.equal(badResolution.value?.routes[0]?.wires[0]?.points[1]?.x, 1);
});
