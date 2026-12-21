import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateReferenceBenchSuite,
  runAutorouteBenchmark,
  estimateRouteMemoryBytes,
  memoryScalingBenchmark,
  runDenseLayerProbe
} from '../src/studio/pcb-route-benchmark.ts';

/* 0338: benchmark suite over 20 reference PCBs measures completion, wirelength and vias. */
test('0338 20-board reference benchmark reports completion rate, wirelength and via count', () => {
  const suite = generateReferenceBenchSuite(20, 1337);
  assert.equal(suite.length, 20);
  assert.equal(new Set(suite.map((b) => b.id)).size, 20);
  assert.deepEqual(suite, generateReferenceBenchSuite(20, 1337), 'suite generation is deterministic');
  assert.ok(suite.every((b) => b.board.nets.length >= 4 && b.board.layers.length >= 2));
  assert.ok(suite.some((b) => b.board.keepouts && b.board.keepouts.length > 0));
  assert.ok(suite.some((b) => b.board.tracks.some((t) => t.owner === 'user')));
  const summary = runAutorouteBenchmark(suite, { maxIterations: 4000 });
  assert.equal(summary.boards, 20);
  assert.equal(summary.perBoard.length, 20);
  assert.ok(summary.averageCompletionPct > 0 && summary.averageCompletionPct <= 100);
  assert.ok(summary.totalWirelengthMm > 0);
  assert.ok(summary.totalViaCount >= 0);
  for (const b of summary.perBoard) {
    assert.ok(b.completionPct >= 0 && b.completionPct <= 100);
    assert.ok(b.routedNets <= b.totalNets);
    assert.ok(Number.isFinite(b.wirelengthMm));
  }
  const rerun = runAutorouteBenchmark(suite, { maxIterations: 4000 });
  assert.deepEqual(rerun, summary, 'benchmark is reproducible with iteration budgets');
});

/* 0350: memory usage scales predictably on dense 6–8 layer boards without OOM. */
test('0350 memory scaling is linear in layers and dense 6/8-layer boards stay in budget', () => {
  const small = estimateRouteMemoryBytes({ width: 100, height: 80, layers: ['F.Cu', 'B.Cu'], tracks: [], vias: [] });
  const dense = estimateRouteMemoryBytes({ width: 400, height: 300, layers: ['F.Cu', 'In1.Cu', 'In2.Cu', 'In3.Cu', 'In4.Cu', 'In5.Cu', 'B.Cu'], tracks: [], vias: [] });
  assert.ok(dense.gridCells > small.gridCells);
  assert.ok(dense.totalMb < 512, `dense estimate ${dense.totalMb} MB`);
  assert.equal(dense.withinBudget, true);
  assert.ok(estimateRouteMemoryBytes({ width: 10, height: 10, layers: ['F.Cu'], tracks: [], vias: [] }, { budgetMb: 0.0001 }).withinBudget === false);

  const bench = memoryScalingBenchmark({ widthMm: 200, heightMm: 150, budgetMb: 512 });
  assert.deepEqual(bench.samples.map((s) => s.layers), [2, 4, 6, 8]);
  assert.ok(Math.abs(bench.ratio8to2 - 4) < 0.1, `8/2-layer ratio ${bench.ratio8to2} should be ~4`);
  assert.ok(bench.linearityR2 > 0.999, `linear fit R² ${bench.linearityR2}`);
  assert.equal(bench.withinBudget, true);
  for (let i = 1; i < bench.samples.length; i++) assert.ok((bench.samples[i]?.totalMb ?? NaN) > (bench.samples[i - 1]?.totalMb ?? NaN));

  // Actually allocate the blocking grid the dense board would use: no OOM.
  const gridCells = Math.ceil(200 / 0.5) * Math.ceil(150 / 0.5) * 8;
  const blocking = new Uint8Array(gridCells);
  assert.equal(blocking.length, gridCells);
  assert.equal(blocking[0], 0);

  const probe6 = runDenseLayerProbe(6, 42);
  const probe8 = runDenseLayerProbe(8, 42);
  for (const probe of [probe6, probe8]) {
    assert.equal(probe.totalNets, 8);
    assert.ok(probe.routedNets > 0, `layers=${probe.layers} routed ${probe.routedNets}`);
    assert.equal(probe.withinBudget, true);
  }
  assert.equal(probe8.layers, 8);
  assert.ok(probe8.estimatedMb < 512);
});
