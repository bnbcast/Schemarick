/* Rendering-performance micro-benchmarks with hard budgets.
 * Run: node --experimental-strip-types scripts/perf-render.ts
 * Exits non-zero when any budget is exceeded so CI can gate on regressions. */
import {
  NormalizedSearchIndex,
  ViewportCullIndex,
  batchDrawOps,
  canvasBackingStoreSize,
  clampDevicePixelRatio
} from '../src/studio/perf-utils.ts';
import { zoomToFit } from '../src/studio/camera.ts';
import { buildSphereMesh, computeMeshBounds, computeVertexNormals } from '../src/studio/creative3d.ts';

interface BenchResult {
  name: string;
  ms: number;
  budgetMs: number;
  detail: string;
}

function time(name: string, budgetMs: number, fn: () => string): BenchResult {
  fn(); // warm-up so one-off JIT compilation does not pollute the measurement
  const start = performance.now();
  const detail = fn();
  const ms = performance.now() - start;
  return { name, ms: Math.round(ms * 100) / 100, budgetMs, detail };
}

const parts = Array.from({ length: 12000 }, (_, i) => ({
  id: `p${i}`,
  text: `Part ${i} ${i % 2 ? 'resistor' : 'capacitor'} ${i % 7 === 0 ? 'usb' : ''} 0603`
}));
const searchIndex = new NormalizedSearchIndex(parts, (p) => p.text);

const boxes = Array.from({ length: 6000 }, (_, i) => ({
  id: `b${i}`,
  minX: (i % 100) * 40,
  minY: Math.floor(i / 100) * 40,
  maxX: (i % 100) * 40 + 20,
  maxY: Math.floor(i / 100) * 40 + 20
}));
const cullIndex = new ViewportCullIndex<(typeof boxes)[number]>(128);
cullIndex.insertAll(boxes);

const drawOps = Array.from({ length: 5000 }, (_, i) => ({
  layer: ['wires', 'pads', 'silk', 'holes'][i % 4] ?? 'wires',
  style: ['#22c55e', '#ef4444', '#3b82f6'][i % 3] ?? '#22c55e',
  strokeWidth: (i % 4) + 1,
  path: `M${i} 0L${i} ${i % 40}`
}));

const results: BenchResult[] = [
  time('search 12k parts', 16, () => {
    const hits = searchIndex.search('usb resistor', 80);
    return `${hits.length} hits`;
  }),
  time('viewport cull 6k boxes', 8, () => {
    const visible = cullIndex.queryViewport({ minX: 1000, minY: 800, maxX: 1800, maxY: 1400 });
    return `${visible.length} visible`;
  }),
  time('batch 5k draw ops', 5, () => {
    const batches = batchDrawOps(drawOps);
    return `${batches.length} batches`;
  }),
  time('zoom-to-fit', 1, () => {
    const cam = zoomToFit({ minX: -500, minY: -300, maxX: 500, maxY: 300 }, 980, 620);
    return `k=${cam.k}`;
  }),
  time('HiDPI backing store', 1, () => {
    const size = canvasBackingStoreSize(1920, 1080, 4);
    return `${size.width}×${size.height} @${clampDevicePixelRatio(4)}x`;
  }),
  time('sphere mesh + normals', 60, () => {
    const mesh = buildSphereMesh(1, 96, 64);
    computeVertexNormals(mesh);
    const bounds = computeMeshBounds(mesh);
    return `${mesh.indices.length / 3} tris · r=${bounds.size[0].toFixed(2)}`;
  })
];

let failed = 0;
for (const r of results) {
  const ok = r.ms <= r.budgetMs;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${r.name.padEnd(24)} ${String(r.ms).padStart(8)} ms  (budget ${r.budgetMs} ms)  ${r.detail}`);
}
if (failed > 0) {
  console.error(`\n${failed} benchmark(s) exceeded budget.`);
  process.exit(1);
}
console.log('\nAll rendering benchmarks within budget.');
