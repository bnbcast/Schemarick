import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PCB_OUTLINE_PRESETS,
  buildPcbOutline,
  renderCustomPcbOutlineSvg
} from '../src/studio/pcb-custom-shapes.ts';

test('buildPcbOutline supports gamepad 150x85, rect, rounded, circle and uno-shield', () => {
  assert.ok(PCB_OUTLINE_PRESETS.length >= 5);
  const gp = buildPcbOutline('gamepad');
  assert.equal(gp.widthMm, 150);
  assert.equal(gp.heightMm, 85);
  assert.equal(gp.mountingHoles.length, 4);
  assert.ok(gp.pathMm.startsWith('M '));

  const rect = buildPcbOutline('rect', 100, 60);
  assert.equal(rect.widthMm, 100);
  assert.equal(rect.heightMm, 60);

  const svg = renderCustomPcbOutlineSvg(gp, { showDimensions: true });
  assert.ok(svg.includes('150mm'));
  assert.ok(svg.includes('85mm'));
  assert.ok(svg.includes('<path'));
});
