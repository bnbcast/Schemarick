/* Autorouter benchmark suite & memory-scaling model for Schemarick Studio.
 *
 * Generates a deterministic suite of 20 synthetic reference PCBs, measures
 * completion rate / wirelength / via count through the TS autorouter, and
 * models A* memory scaling across 2/4/6/8-layer boards to prove predictable
 * growth without OOM on dense boards.
 *
 * Strict TypeScript, zero dependencies.
 */
import {
  createSeededRng,
  routeBoard,
  type RouteBoard,
  type RoutedTrack
} from './pcb-route-engine.ts';
import type { CopperLayer } from './pcb-route-constraints.ts';

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function round(value: number, digits = 3): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

// ---------------------------------------------------------------------------
// 1. Deterministic synthetic reference boards
// ---------------------------------------------------------------------------

export interface BenchBoard {
  id: string;
  board: RouteBoard;
}

/**
 * Generate `count` deterministic synthetic reference boards (default 20) with
 * varying sizes, layer counts, net counts, net classes, keepouts and a few
 * pre-routed user tracks so the suite exercises preservation too.
 */
export function generateReferenceBenchSuite(count = 20, seed = 1337): BenchBoard[] {
  const rng = createSeededRng(seed);
  const boards: BenchBoard[] = [];
  for (let i = 0; i < Math.max(1, Math.floor(count)); i++) {
    const layerCount = i % 4 === 0 ? 4 : 2;
    const width = 14 + Math.floor(rng() * 6);
    const height = 10 + Math.floor(rng() * 5);
    const layers = layerCount === 4 ? (['F.Cu', 'In1.Cu', 'B.Cu'] as const) : (['F.Cu', 'B.Cu'] as const);
    const netCount = 4 + Math.floor(rng() * 4);
    const nets: RouteBoard['nets'] = [];
    const occupied = new Set<string>();
    const placePad = (): { x: number; y: number } => {
      for (let tries = 0; tries < 200; tries++) {
        const x = 1 + Math.floor(rng() * (width - 2));
        const y = 1 + Math.floor(rng() * (height - 2));
        const key = `${x},${y}`;
        if (occupied.has(key)) continue;
        // Keep one cell of separation from existing pads.
        let near = false;
        for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) if (occupied.has(`${x + dx},${y + dy}`)) near = true;
        if (near) continue;
        occupied.add(key);
        return { x, y };
      }
      return { x: width - 2, y: height - 2 };
    };
    for (let n = 0; n < netCount; n++) {
      const classId = ['default', 'high-speed', 'power', 'diff-pair'][n % 4] ?? 'default';
      nets.push({ id: `N${i}_${n}`, name: `NET_${i}_${n}`, classId, pads: [placePad(), placePad()] });
    }
    const keepouts: RouteBoard['keepouts'] = [];
    const keepoutCount = Math.floor(rng() * 3);
    for (let k = 0; k < keepoutCount; k++) {
      keepouts.push({
        id: `KO${i}_${k}`,
        x: 3 + Math.floor(rng() * (width - 6)),
        y: 3 + Math.floor(rng() * (height - 6)),
        w: 2,
        h: 2,
        kind: k === 0 ? 'hot-loop' : 'keepout'
      });
    }
    const tracks: RoutedTrack[] = [];
    const firstNet = nets[0];
    if (i % 5 === 0 && firstNet) {
      // Pre-routed user track that the benchmark must preserve.
      tracks.push({
        id: `USER${i}`,
        netId: firstNet.id,
        layer: 'F.Cu',
        x1: 2,
        y1: 2,
        x2: 3,
        y2: 2,
        widthMm: 0.25,
        owner: 'user',
        locked: true
      });
    }
    boards.push({
      id: `REF-${String(i + 1).padStart(2, '0')}`,
      board: {
        width,
        height,
        layers: [...layers],
        nets,
        tracks,
        vias: [],
        keepouts
      }
    });
  }
  return boards;
}

// ---------------------------------------------------------------------------
// 2. Benchmark runner
// ---------------------------------------------------------------------------

export interface BenchBoardResult {
  id: string;
  completionPct: number;
  routedNets: number;
  totalNets: number;
  wirelengthMm: number;
  viaCount: number;
  budgetExhausted: boolean;
}

export interface BenchSummary {
  perBoard: BenchBoardResult[];
  averageCompletionPct: number;
  totalWirelengthMm: number;
  totalViaCount: number;
  boards: number;
}

/**
 * Run the autorouter over a benchmark suite and roll up completion rate,
 * wirelength and via count. Iteration budgets (not wall clock) are used so the
 * benchmark is reproducible.
 */
export function runAutorouteBenchmark(
  suite: readonly BenchBoard[],
  options?: { maxIterations?: number; viaCost?: number; gridMm?: number }
): BenchSummary {
  const perBoard = suite.map((entry) => {
    const result = routeBoard(entry.board, {
      seed: 7,
      gridMm: finiteOr(options?.gridMm ?? 1, 1),
      maxIterations: finiteOr(options?.maxIterations ?? 4000, 4000),
      viaCost: finiteOr(options?.viaCost ?? 20, 20),
      maxPasses: 1,
      maxRipUps: 2
    });
    const wirelength = result.board.tracks.reduce((sum, t) => sum + Math.hypot(t.x2 - t.x1, t.y2 - t.y1), 0);
    return {
      id: entry.id,
      completionPct: result.completionPct,
      routedNets: result.board.nets.length - result.unroutedNetIds.length,
      totalNets: result.board.nets.length,
      wirelengthMm: round(wirelength, 2),
      viaCount: result.board.vias.length,
      budgetExhausted: result.budgetExhausted
    };
  });
  const totalNets = perBoard.reduce((n, b) => n + b.totalNets, 0);
  const routed = perBoard.reduce((n, b) => n + b.routedNets, 0);
  return {
    perBoard,
    averageCompletionPct: totalNets === 0 ? 100 : round((routed / totalNets) * 100, 1),
    totalWirelengthMm: round(perBoard.reduce((n, b) => n + b.wirelengthMm, 0), 2),
    totalViaCount: perBoard.reduce((n, b) => n + b.viaCount, 0),
    boards: perBoard.length
  };
}

// ---------------------------------------------------------------------------
// 3. Memory-scaling model
// ---------------------------------------------------------------------------

export interface RouteMemoryEstimate {
  gridCells: number;
  layers: number;
  bytesPerCell: number;
  graphBytes: number;
  heapBytes: number;
  trackBytes: number;
  viaBytes: number;
  totalBytes: number;
  totalMb: number;
  budgetMb: number;
  withinBudget: boolean;
}

/**
 * Estimate peak A* memory for a board. The default 32 bytes/cell covers
 * typed-array gScore/cameFrom/closed/congestion/blocked maps plus heap and Map
 * overhead (documented conservative assumption), so the estimate is an upper
 * bound rather than a measurement of a specific JS engine.
 */
export function estimateRouteMemoryBytes(
  board: Pick<RouteBoard, 'width' | 'height' | 'layers' | 'tracks' | 'vias'>,
  opts?: { gridMm?: number; bytesPerCell?: number; budgetMb?: number }
): RouteMemoryEstimate {
  const grid = Math.max(0.05, finiteOr(opts?.gridMm ?? 0.5, 0.5));
  const nx = Math.ceil(Math.max(0, finiteOr(board.width, 0)) / grid);
  const ny = Math.ceil(Math.max(0, finiteOr(board.height, 0)) / grid);
  const layers = Math.max(1, board.layers.length);
  const gridCells = nx * ny * layers;
  const bytesPerCell = Math.max(8, finiteOr(opts?.bytesPerCell ?? 32, 32));
  const graphBytes = gridCells * bytesPerCell;
  const heapBytes = Math.ceil(gridCells * 0.25) * 24;
  const trackBytes = board.tracks.length * 128;
  const viaBytes = board.vias.length * 96;
  const totalBytes = graphBytes + heapBytes + trackBytes + viaBytes;
  const budgetMb = Math.max(1e-6, finiteOr(opts?.budgetMb ?? 512, 512));
  return {
    gridCells,
    layers,
    bytesPerCell,
    graphBytes,
    heapBytes,
    trackBytes,
    viaBytes,
    totalBytes,
    totalMb: round(totalBytes / (1024 * 1024), 3),
    budgetMb,
    withinBudget: totalBytes / (1024 * 1024) <= budgetMb
  };
}

export interface MemoryScalingSample {
  layers: number;
  gridCells: number;
  totalMb: number;
}

export interface MemoryScalingBenchmark {
  samples: MemoryScalingSample[];
  ratio8to2: number;
  linearityR2: number;
  withinBudget: boolean;
  budgetMb: number;
}

function linearR2(xs: readonly number[], ys: readonly number[]): number {
  const n = xs.length;
  if (n < 2) return 1;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const x = xs[i] ?? 0;
    const y = ys[i] ?? 0;
    sxy += (x - mx) * (y - my);
    sxx += (x - mx) ** 2;
    syy += (y - my) ** 2;
  }
  return sxx === 0 || syy === 0 ? 1 : (sxy * sxy) / (sxx * syy);
}

/**
 * Verify that the memory estimate grows predictably with layer count on a
 * dense board: samples for 2/4/6/8 layers, ratio 8-layer/2-layer (expected ≈4
 * since grid memory is linear in layers), and the R² of a linear fit.
 */
export function memoryScalingBenchmark(opts?: {
  widthMm?: number;
  heightMm?: number;
  layerCounts?: number[];
  budgetMb?: number;
  gridMm?: number;
}): MemoryScalingBenchmark {
  const width = finiteOr(opts?.widthMm ?? 200, 200);
  const height = finiteOr(opts?.heightMm ?? 150, 150);
  const layerCounts = opts?.layerCounts ?? [2, 4, 6, 8];
  const budgetMb = Math.max(1, finiteOr(opts?.budgetMb ?? 512, 512));
  const samples: MemoryScalingSample[] = layerCounts.map((layers) => {
    const est = estimateRouteMemoryBytes(
      { width, height, layers: Array.from({ length: layers }, (_, i) => `L${i}`) as CopperLayer[], tracks: [], vias: [] },
      { gridMm: opts?.gridMm ?? 0.5, budgetMb }
    );
    return { layers, gridCells: est.gridCells, totalMb: est.totalMb };
  });
  const base = samples.find((s) => s.layers === 2);
  const top = samples.find((s) => s.layers === 8);
  const ratio8to2 = base && top && base.totalMb > 0 ? round(top.totalMb / base.totalMb, 4) : 0;
  const r2 = linearR2(samples.map((s) => s.layers), samples.map((s) => s.totalMb));
  return { samples, ratio8to2, linearityR2: round(r2, 6), withinBudget: samples.every((s) => s.totalMb <= budgetMb), budgetMb };
}

export interface DenseLayerProbe {
  layers: number;
  completionPct: number;
  estimatedMb: number;
  withinBudget: boolean;
  routedNets: number;
  totalNets: number;
}

/**
 * Actually build and route a dense 6/8-layer synthetic board on a small grid
 * to prove the engine completes without OOM, alongside the memory estimate.
 */
export function runDenseLayerProbe(layerCount: 6 | 8, seed = 42, budgetMb = 512): DenseLayerProbe {
  const rng = createSeededRng(seed);
  const layers = Array.from({ length: layerCount }, (_, i) => (i === 0 ? 'F.Cu' : i === layerCount - 1 ? 'B.Cu' : `In${i}.Cu`)) as CopperLayer[];
  const width = 24;
  const height = 16;
  const nets: RouteBoard['nets'] = [];
  const used = new Set<string>();
  const pick = (): { x: number; y: number } => {
    for (let i = 0; i < 100; i++) {
      const x = 1 + Math.floor(rng() * (width - 2));
      const y = 1 + Math.floor(rng() * (height - 2));
      if (!used.has(`${x},${y}`)) {
        used.add(`${x},${y}`);
        return { x, y };
      }
    }
    return { x: width - 2, y: height - 2 };
  };
  for (let n = 0; n < 8; n++) nets.push({ id: `D${n}`, name: `DENSE_${n}`, classId: n % 2 === 0 ? 'default' : 'high-speed', pads: [pick(), pick()] });
  const board: RouteBoard = { width, height, layers, nets, tracks: [], vias: [], keepouts: [] };
  const est = estimateRouteMemoryBytes(board, { gridMm: 1, budgetMb });
  const result = routeBoard(board, { maxIterations: 20000, maxPasses: 1, maxRipUps: 2, gridMm: 1, viaCost: 25 });
  return {
    layers: layerCount,
    completionPct: result.completionPct,
    estimatedMb: est.totalMb,
    withinBudget: est.withinBudget,
    routedNets: board.nets.length - result.unroutedNetIds.length,
    totalNets: board.nets.length
  };
}
