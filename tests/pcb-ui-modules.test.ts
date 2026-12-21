import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRulerTicks, summarizeDesignManager } from '../src/studio/pcb-ui-state.ts';

test('buildRulerTicks generates ordered major and minor millimeter ticks', () => {
  const ticks = buildRulerTicks(600, 2.54 / 18, 1);
  assert.ok(ticks.length > 5);
  assert.equal(ticks[0]?.mm, 0);
  assert.equal(ticks[0]?.major, true);
  for (let i = 1; i < ticks.length; i++) {
    assert.ok((ticks[i]?.mm ?? NaN) > (ticks[i - 1]?.mm ?? NaN));
    assert.ok((ticks[i]?.px ?? NaN) > (ticks[i - 1]?.px ?? NaN));
  }
});

test('summarizeDesignManager counts components, nets, and DRC/ERC errors', () => {
  const instances: Array<{ id: string; slug: string; x: number; y: number }> = [
    { id: 'i1', slug: 'led', x: 0, y: 0 },
    { id: 'i2', slug: 'resistor', x: 10, y: 0 }
  ];
  const summary = summarizeDesignManager(
    instances,
    { list: [{ name: 'VCC', pins: [] }, { name: 'GND', pins: [] }] },
    [
      { kind: 'error', source: 'drc', message: 'Overlap' },
      { kind: 'warn', source: 'erc', message: 'Floating' }
    ]
  );
  assert.equal(summary.componentCount, 2);
  assert.equal(summary.netCount, 2);
  assert.equal(summary.drcErrorCount, 1);
});
