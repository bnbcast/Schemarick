import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRulerTicks, summarizeDesignManager } from '../src/studio/pcb-ui-state.ts';

test('buildRulerTicks generates ordered major and minor millimeter ticks', () => {
  const ticks = buildRulerTicks(600, 2.54 / 18, 1);
  assert.ok(ticks.length > 5);
  assert.equal(ticks[0].mm, 0);
  assert.equal(ticks[0].major, true);
  for (let i = 1; i < ticks.length; i++) {
    assert.ok(ticks[i].mm > ticks[i - 1].mm);
    assert.ok(ticks[i].px > ticks[i - 1].px);
  }
});

test('summarizeDesignManager counts components, nets, and DRC/ERC errors', () => {
  const summary = summarizeDesignManager(
    [{ id: 'i1', slug: 'led', x: 0, y: 0 }, { id: 'i2', slug: 'resistor', x: 10, y: 0 }],
    { list: [{ name: 'VCC', pins: [] }, { name: 'GND', pins: [] }] } as never,
    [
      { kind: 'error', source: 'drc', message: 'Overlap' },
      { kind: 'warn', source: 'erc', message: 'Floating' }
    ]
  );
  assert.equal(summary.componentCount, 2);
  assert.equal(summary.netCount, 2);
  assert.equal(summary.drcErrorCount, 1);
});
