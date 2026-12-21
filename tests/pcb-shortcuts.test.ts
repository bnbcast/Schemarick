import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveCanvasShortcut,
  toggleSelectionId,
  nudgeComponents,
  rotateComponents,
  flipComponents,
  duplicateComponents,
  computePinchZoom,
  computeWheelZoomFactor,
  buildPcbGridPaths
} from '../src/studio/pcb-shortcuts.ts';

test('resolveCanvasShortcut handles Ctrl+A, Board Studio shortcuts, and modifiers', () => {
  assert.deepEqual(resolveCanvasShortcut({ key: 'a', ctrlKey: true }, false), { action: 'select-all' });
  assert.deepEqual(resolveCanvasShortcut({ key: 'z', ctrlKey: true }, false), { action: 'undo' });
  assert.deepEqual(resolveCanvasShortcut({ key: 'Z', ctrlKey: true, shiftKey: true }, false), { action: 'redo' });
  assert.deepEqual(resolveCanvasShortcut({ key: 'y', ctrlKey: true }, false), { action: 'redo' });
  assert.deepEqual(resolveCanvasShortcut({ key: 'c', ctrlKey: true }, true), { action: 'copy' });
  assert.deepEqual(resolveCanvasShortcut({ key: 'x', ctrlKey: true }, true), { action: 'cut' });
  assert.deepEqual(resolveCanvasShortcut({ key: 'v', ctrlKey: true }, false), { action: 'paste' });
  assert.deepEqual(resolveCanvasShortcut({ key: 'd', ctrlKey: true }, true), { action: 'duplicate' });
  assert.deepEqual(resolveCanvasShortcut({ key: 'f', ctrlKey: true }, false), { action: 'find-similar' });
  assert.deepEqual(resolveCanvasShortcut({ key: 'F', shiftKey: true }, false), { action: 'open-library' });
  assert.deepEqual(resolveCanvasShortcut({ key: 'r' }, true), { action: 'rotate-cw' });
  assert.deepEqual(resolveCanvasShortcut({ key: 'R', shiftKey: true }, true), { action: 'rotate-ccw' });
  assert.deepEqual(resolveCanvasShortcut({ key: ' ', code: 'Space' }, true), { action: 'rotate-cw' });
  assert.deepEqual(resolveCanvasShortcut({ key: 'x' }, true), { action: 'flip' });
  assert.deepEqual(resolveCanvasShortcut({ key: 'Delete' }, true), { action: 'delete' });
  assert.deepEqual(resolveCanvasShortcut({ key: 'Escape' }, true), { action: 'escape' });
  assert.deepEqual(resolveCanvasShortcut({ key: '?' }, false), { action: 'shortcuts-help' });
  assert.deepEqual(resolveCanvasShortcut({ key: 'f' }, false), { action: 'fit-view' });
  assert.deepEqual(resolveCanvasShortcut({ key: 'Home' }, false), { action: 'fit-view' });
  assert.deepEqual(resolveCanvasShortcut({ key: 'ArrowRight' }, true), { action: 'nudge-right', fast: false });
  assert.deepEqual(resolveCanvasShortcut({ key: 'ArrowRight', shiftKey: true }, false), { action: 'pan-right', fast: true });
  assert.deepEqual(resolveCanvasShortcut({ key: 'w' }, false), { action: 'pan-up', fast: false });
});

test('multi-selection toggle and transforms respect locked state', () => {
  assert.deepEqual(toggleSelectionId(['U1'], 'U2', false), ['U2']);
  assert.deepEqual(toggleSelectionId(['U1'], 'U2', true), ['U1', 'U2']);
  assert.deepEqual(toggleSelectionId(['U1', 'U2'], 'U1', true), ['U2']);

  const items = [
    { id: 'R1', prefix: 'R1', xMm: 10, yMm: 20, rotationDeg: 0, layer: 'TopLayer' as const, locked: false },
    { id: 'R2', prefix: 'R2', xMm: 30, yMm: 40, rotationDeg: 90, layer: 'TopLayer' as const, locked: true }
  ];
  const sel = new Set(['R1', 'R2']);

  const nudged = nudgeComponents(items, sel, 2.5, -1.5);
  assert.equal(nudged[0]?.xMm, 12.5);
  assert.equal(nudged[0]?.yMm, 18.5);
  assert.equal(nudged[1]?.xMm, 30);

  const rotated = rotateComponents(items, sel, 90);
  assert.equal(rotated[0]?.rotationDeg, 90);
  assert.equal(rotated[1]?.rotationDeg, 90);

  const flipped = flipComponents(items, sel);
  assert.equal(flipped[0]?.layer, 'BottomLayer');
  assert.equal(flipped[1]?.layer, 'TopLayer');

  const dup = duplicateComponents(items, new Set(['R1']), 5);
  assert.equal(dup.next.length, 3);
  assert.equal(dup.addedIds.length, 1);
  assert.equal(dup.next[2]?.xMm, 15);
  assert.equal(dup.next[2]?.yMm, 25);
});

test('computePinchZoom, computeWheelZoomFactor, and buildPcbGridPaths work smoothly across zoom bounds', () => {
  assert.equal(computePinchZoom(1.0, 100, 150, 0.45, 2.8), 1.5);
  assert.equal(computePinchZoom(1.0, 100, 50, 0.45, 2.8), 0.5);
  assert.equal(computePinchZoom(1.0, 100, 500, 0.45, 2.8), 2.8);
  assert.equal(computePinchZoom(1.0, 100, 10, 0.45, 2.8), 0.45);
  assert.equal(computePinchZoom(1.5, 0, 100, 0.45, 2.8), 1.5);

  assert.ok(computeWheelZoomFactor(-12, true) > 1);
  assert.ok(computeWheelZoomFactor(12, true) < 1);
  assert.ok(computeWheelZoomFactor(-100, false) > 1.1 && computeWheelZoomFactor(-100, false) < 1.25);
  assert.ok(computeWheelZoomFactor(100, false) < 1 && computeWheelZoomFactor(100, false) > 0.8);
  assert.equal(computeWheelZoomFactor(0, true), 1);

  const zoomedOut = buildPcbGridPaths(-300, -200, 600, 400, 1.5, 1, 5, 1.0);
  assert.ok(zoomedOut.minorStep >= 4);
  assert.ok(zoomedOut.minorPath.length > 0);
  assert.ok(zoomedOut.majorPath.length > 0);

  const zoomedIn = buildPcbGridPaths(-40, -30, 80, 60, 14, 1, 5, 1.0);
  assert.equal(zoomedIn.minorStep, 1);
  assert.equal(zoomedIn.subStep, 0.5);
  assert.ok(zoomedIn.subAlpha > 0);
  assert.ok(zoomedIn.subPath.length > 0);

  const deepMicro = buildPcbGridPaths(-6, -4, 12, 8, 80, 1, 5, 1.0);
  assert.ok(deepMicro.minorStep < 1, `expected sub-mm grid at k=80, got ${deepMicro.minorStep}`);
  assert.ok(deepMicro.minorPath.length > 0);
  assert.ok(deepMicro.majorPath.length > 0);

  const ultraFar = buildPcbGridPaths(-4000, -3000, 8000, 6000, 0.1, 1, 5, 1.0);
  assert.ok(ultraFar.minorStep >= 64, `expected coarsened grid at k=0.1, got ${ultraFar.minorStep}`);
  assert.ok(ultraFar.majorPath.length > 0);
});
