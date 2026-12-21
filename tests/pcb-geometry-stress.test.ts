import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

import {
  mmToNm, isIntegerNm, polygonAreaNm2Exact, rotatePointNm, bboxNm
} from '../src/studio/pcb-geometry-nm.ts';
import {
  isPolygonSimple, pointInPolygon, type Polygon
} from '../src/studio/pcb-geometry-polygon.ts';
import { checkOutlineClosure, closeOutlinePath, validateBoardEdgeClearances } from '../src/studio/pcb-geometry-outline.ts';
import { createRectBoardOutline, validateBoardOutline } from '../src/studio/pcb-export-helpers.ts';
import { computeRatsnestMst, cleanupTracks } from '../src/studio/pcb-geometry-connect.ts';
import { hitTestPads } from '../src/studio/pcb-ui-state.ts';
import { findKeepoutViolations } from '../src/studio/pcb-geometry-keepout.ts';
import { diffPcbLayers, type PcbDiffPrimitive, type PcbDiffLayer } from '../src/studio/pcb-svg-library.ts';

const centeredSquare = (w: number, h: number, size: number): Polygon => {
  const cx = w / 2;
  const cy = h / 2;
  const s = size / 2;
  return [{ x: cx - s, y: cy - s }, { x: cx + s, y: cy - s }, { x: cx + s, y: cy + s }, { x: cx - s, y: cy + s }];
};

test('0297: geometry engine handles 5 mm wearable through 500 mm backplane aspect ratios', () => {
  const sizes: Array<[number, number]> = [[5, 5], [5, 500], [500, 5], [500, 500]];
  for (const [w, h] of sizes) {
    const board = createRectBoardOutline(w, h);
    assert.deepEqual(validateBoardOutline(board), { valid: true, errors: [] });
    const ring = closeOutlinePath(board.vertices);
    assert.equal(checkOutlineClosure(ring).closed, true);

    const nmRing = board.vertices.map((p) => ({ x: mmToNm(p.x), y: mmToNm(p.y) }));
    const box = bboxNm(nmRing);
    assert.ok(box);
    assert.equal(box.maxX - box.minX, mmToNm(w));
    assert.equal(box.maxY - box.minY, mmToNm(h));
    if (w === 500 && h === 500) assert.equal(polygonAreaNm2Exact(nmRing), 250_000_000_000_000_000n);

    const track = centeredSquare(w, h, Math.min(2, w / 2, h / 2));
    const edge = validateBoardEdgeClearances([{ id: 't', kind: 'track', points: track }], { widthMm: w, heightMm: h });
    assert.equal(edge[0]?.ok, true);
    assert.ok((edge[0]?.clearanceMm ?? NaN) > 0);

    const hit = hitTestPads({ x: w / 2, y: h / 2 }, [{ id: 'p', center: { x: w / 2, y: h / 2 }, radiusMm: 0.1 }], { screenTolerancePx: 8, zoomPxPerMm: 20 });
    assert.equal(hit?.id, 'p');

    const rotated = rotatePointNm({ x: mmToNm(w), y: mmToNm(h) }, { x: 0, y: 0 }, 45);
    assert.equal(isIntegerNm(rotated.x) && isIntegerNm(rotated.y), true);
    assert.equal(Number.isFinite(rotated.x) && Number.isFinite(rotated.y), true);

    // 500 mm board still yields a simple rectangle after nm conversion.
    assert.equal(isPolygonSimple(nmRing.map((p) => ({ x: p.x / 1e6, y: p.y / 1e6 }))).simple, true);
    assert.equal(pointInPolygon({ x: w / 2, y: h / 2 }, board.vertices), true);
  }
});

test('0298: 1000+ components, 10000+ segments and 8 layers stay responsive and uncorrupted', () => {
  const t0 = performance.now();

  // 1,200 pads (components) across 60 nets.
  const pads = Array.from({ length: 1200 }, (_, i) => ({
    id: `P${i}`,
    center: { x: (i % 40) * 2, y: Math.floor(i / 40) * 2 },
    radiusMm: 0.25,
    net: `N${i % 60}`
  }));

  // 12,000 trace segments across 8 copper layers.
  const traces = Array.from({ length: 12000 }, (_, i) => ({
    id: `T${i}`,
    a: { x: (i % 100) * 0.5, y: Math.floor(i / 100) * 0.1 },
    b: { x: (i % 100) * 0.5 + 0.3, y: Math.floor(i / 100) * 0.1 },
    widthMm: 0.2,
    layer: `L${i % 8}`,
    net: `N${i % 60}`
  }));

  const cleaned = cleanupTracks(traces);
  assert.equal(cleaned.tracks.length, 12000);
  assert.equal(cleaned.removed.length, 0);

  const mst = computeRatsnestMst(pads.map((p) => ({ id: p.id, net: p.net, x: p.center.x, y: p.center.y })));
  assert.equal(mst.airwires.length, 1200 - 60);
  assert.equal(Number.isFinite(mst.totalLengthMm), true);
  assert.equal(Object.values(mst.perNetLengthMm).every((v) => Number.isFinite(v)), true);

  const hit = hitTestPads({ x: 0, y: 0 }, pads, { screenTolerancePx: 8, zoomPxPerMm: 20 });
  assert.equal(hit?.id, 'P0');
  assert.equal(hitTestPads({ x: 1e6, y: 1e6 }, pads, { screenTolerancePx: 8, zoomPxPerMm: 20 }), null);

  // 8-layer keepout matrix: 8 zones × 400 objects.
  const zones = Array.from({ length: 8 }, (_, l) => ({ id: `K${l}`, layer: `L${l}`, types: ['copper' as const], points: centeredSquare(200, 20, 10) }));
  const objects = Array.from({ length: 400 }, (_, i) => ({
    id: `O${i}`,
    type: 'copper' as const,
    layer: `L${i % 8}`,
    points: centeredSquare(200, 20, 2).map((p) => ({ x: p.x + (i % 20) * 0.4, y: p.y + Math.floor(i / 20) * 0.4 }))
  }));
  const violations = findKeepoutViolations(objects, zones);
  assert.ok(violations.length > 0);
  assert.equal(violations.every((v) => Number.isFinite(v.objectId.length) && v.objectId.startsWith('O')), true);

  // Layer diff over 12,000 primitives with 12 changed objects.
  const layerOf = (i: number): PcbDiffLayer => (['copper', 'drill', 'silk'] as PcbDiffLayer[])[i % 3] ?? 'copper';
  const before: PcbDiffPrimitive[] = Array.from({ length: 12000 }, (_, i) => ({
    id: `D${i}`,
    layer: layerOf(i),
    shape: { kind: 'line' as const, a: { x: i, y: 0 }, b: { x: i + 1, y: 0 }, widthMm: 0.1 }
  }));
  const after: PcbDiffPrimitive[] = before.map((p, i) =>
    i % 1000 === 0 ? { ...p, shape: { kind: 'line' as const, a: { x: i, y: 0 }, b: { x: i + 2, y: 0 }, widthMm: 0.1 } } : p
  );
  const diff = diffPcbLayers(before, after);
  assert.equal(diff.entries.length, 12);
  assert.equal(diff.entries.every((e) => e.status === 'changed'), true);

  const elapsed = performance.now() - t0;
  assert.ok(elapsed < 5000, `high-density sweep took ${elapsed.toFixed(0)} ms`);

  // Zero corruption: every coordinate stays finite and exact.
  for (const t of traces) {
    assert.equal(Number.isFinite(t.a.x) && Number.isFinite(t.b.y), true);
    assert.equal(isIntegerNm(mmToNm(t.a.x)), true);
  }
});
