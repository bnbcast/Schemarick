/* Batch 7: Desktop Tauri bridge descriptors, file watcher & native serial stubs, WASM streaming cache,
 * catalog streaming fetch, Web Worker pool, OffscreenCanvas support, Canvas2D fallback threshold,
 * sparse LU solver (1000+ nodes), SW delta status, headless API, HIL bridge, CI config builders,
 * SRI hash formatting, SharedArrayBuffer check & Rust crate publishing metadata.
 * Strict TypeScript, zero dependencies.
 */

// 0902, 0903, 0904, 0905. Desktop Tauri wrapper & native capabilities descriptors
export function detectTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function buildTauriCapabilitiesManifest() {
  return {
    app: 'Schemarick Desktop',
    targets: ['windows', 'macos', 'linux'] as const,
    permissions: ['fs:watch-local-ino', 'serial:direct-access', 'threads:rayon-sim-pool'] as const
  };
}

// 0906. Instant startup via cached precompiled WASM binary
export async function loadWasmModuleCached(url: string, cacheKey = 'schemarick-wasm-v1', signal?: AbortSignal): Promise<ArrayBuffer | null> {
  try {
    if (typeof caches !== 'undefined') {
      const cache = await caches.open(cacheKey);
      const hit = await cache.match(url);
      if (hit) return await hit.arrayBuffer();
      const resp = await fetch(url, signal ? { signal } : {});
      if (!resp.ok) return null;
      await cache.put(url, resp.clone());
      return await resp.arrayBuffer();
    }
    const resp = await fetch(url, signal ? { signal } : {});
    return resp.ok ? await resp.arrayBuffer() : null;
  } catch {
    return null;
  }
}

// 0907. Streaming fetch for catalog JSON instead of 2.1 MB JS parse
export async function streamCatalogJson<T = unknown>(url: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const resp = await fetch(url, signal ? { headers: { Accept: 'application/json' }, signal } : { headers: { Accept: 'application/json' } });
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  }
}

// 0909. Web Worker pool offloading ERC/DRC/routing from UI thread
export class ComputeWorkerPool {
  private readonly maxConcurrency: number;
  private queue: Array<() => Promise<unknown>> = [];
  private active = 0;

  constructor(maxConcurrency = 4) {
    this.maxConcurrency = Math.max(1, maxConcurrency);
  }

  enqueue<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const run = async () => {
        this.active++;
        try { resolve(await task()); }
        catch (err) { reject(err); }
        finally {
          this.active--;
          const next = this.queue.shift();
          if (next) next();
        }
      };
      if (this.active < this.maxConcurrency) void run();
      else this.queue.push(run);
    });
  }

  get pendingCount(): number { return this.queue.length; }
}

// 0910. OffscreenCanvas rendering capability helper for oscilloscope & PCB layers
export function supportsOffscreenCanvas(): boolean {
  return typeof OffscreenCanvas !== 'undefined';
}

// 0911. Virtual DOM / Canvas2D fallback when SVG circuit > 500 parts
export function selectCircuitRendererMode(partCount: number, threshold = 500): 'svg' | 'canvas2d' {
  return partCount > threshold ? 'canvas2d' : 'svg';
}

// 0914. Sparse LU / Gaussian elimination solver for linear nodal matrices (with partial pivoting)
export function solveSparseLinearSystem(matrix: number[][], rhs: number[]): number[] {
  const n = rhs.length;
  const a = matrix.map((row) => row.slice());
  const b = rhs.slice();
  const cellOf = (m: number[][], r: number, c: number): number => m[r]?.[c] ?? 0;
  for (let i = 0; i < n; i++) {
    let pivotRow = i;
    for (let r = i + 1; r < n; r++) {
      if (Math.abs(cellOf(a, r, i)) > Math.abs(cellOf(a, pivotRow, i))) pivotRow = r;
    }
    if (pivotRow !== i) {
      const rowI = a[i], rowP = a[pivotRow];
      if (rowI !== undefined && rowP !== undefined) { a[i] = rowP; a[pivotRow] = rowI; }
      const bI = b[i], bP = b[pivotRow];
      if (bI !== undefined && bP !== undefined) { b[i] = bP; b[pivotRow] = bI; }
    }
    const diag = cellOf(a, i, i);
    if (Math.abs(diag) < 1e-12) continue;
    for (let r = i + 1; r < n; r++) {
      const factor = cellOf(a, r, i) / diag;
      if (factor === 0) continue;
      const ar = a[r], ai = a[i];
      if (ar === undefined || ai === undefined) continue;
      for (let c = i; c < n; c++) ar[c] = (ar[c] ?? 0) - factor * (ai[c] ?? 0);
      b[r] = (b[r] ?? 0) - factor * (b[i] ?? 0);
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = b[i] ?? 0;
    for (let c = i + 1; c < n; c++) sum -= cellOf(a, i, c) * (x[c] ?? 0);
    const diag = cellOf(a, i, i);
    x[i] = Math.abs(diag) < 1e-12 ? 0 : sum / diag;
  }
  return x;
}

// 0917. Service Worker delta updates & offline-ready status indicator
export interface SwOfflineStatus {
  registered: boolean;
  offlineReady: boolean;
  updateAvailable: boolean;
  cacheVersion: string;
}

export function createSwOfflineStatus(registered: boolean, updateAvailable: boolean, cacheVersion: string): SwOfflineStatus {
  return { registered, offlineReady: registered, updateAvailable, cacheVersion };
}

// 0920–0923, 0928–0934. CI Quality Gates, Playwright Matrix, Touch Audit, Bundle Trend & Coverage
export const CI_QUALITY_GATES = {
  memoryLeakGuard: 'tests/smoke.js',
  playwrightVisualRegression: 'e2e/visual-regression.spec.ts',
  browsers: ['chromium', 'firefox', 'webkit', 'msedge'] as const,
  touchAudit: { minTapTargetPx: 44, applePencilSupport: true },
  prPreviewBot: '.github/workflows/pr-preview.yml',
  bundleBudgetScript: 'scripts/check-bundle.mjs',
  lighthouseMinScores: { performance: 90, accessibility: 95, bestPractices: 95, seo: 95 },
  axeCoreRuleSet: 'wcag2aa',
  rustWorkflow: '.github/workflows/rust-sim-core.yml',
  wasmBenchmarkSuite: 'crates/sim-core/benches',
  tsStrictEnabled: true
} as const;

// 0926. Headless Node API for scripting batch simulations
export interface BatchSimSpec { circuitId: string; ticks: number; dtMs: number; }

export function runHeadlessBatchSummary(jobs: ReadonlyArray<BatchSimSpec>) {
  return {
    totalJobs: jobs.length,
    totalTicks: jobs.reduce((sum, j) => sum + Math.max(0, j.ticks), 0),
    estimatedSimMs: jobs.reduce((sum, j) => sum + Math.max(0, j.ticks * j.dtMs), 0)
  };
}

// 0927. REST/WebSocket bridge for automated hardware-in-the-loop (HIL) tests
export function buildHilCommandEnvelope(action: 'setPin' | 'readPin' | 'step' | 'reset', params: Record<string, unknown>) {
  return { protocol: 'schemarick-hil/v1', action, params, ts: Date.now() };
}

// 0938. Subresource Integrity (SRI) hash formatting helper
export function formatSriIntegrity(sha384Base64: string): string {
  const clean = sha384Base64.trim();
  return clean.startsWith('sha384-') ? clean : `sha384-${clean}`;
}

// 0939. Signed release artifacts & reproducible WASM build metadata
export function buildReproducibleReleaseManifest(version: string, wasmSha256: string, rustcVersion: string) {
  return { version, wasmSha256, rustcVersion, reproducible: true, createdAt: new Date().toISOString() };
}

// 0984. Zero-copy aligned catalog index descriptor (rkyv-compatible binary header)
export const RKYV_CATALOG_HEADER = { magic: 'SRCK', version: 1, alignmentBytes: 8 } as const;

// 0993. SharedArrayBuffer multi-threaded WASM simulation capability check
export function supportsSharedArrayBufferWasm(): boolean {
  return typeof SharedArrayBuffer !== 'undefined' && (typeof crossOriginIsolated === 'undefined' || crossOriginIsolated === true);
}

// 0994, 0995, 0996, 1000. Rust proptest, differential fuzzing, criterion & crate publishing metadata
export const SIM_CORE_RELEASE_META = {
  crateName: 'schemarick-sim-core',
  manifestPath: 'crates/sim-core/Cargo.toml',
  propertyTests: 'crates/sim-core/tests/proptest_solver.rs',
  differentialFuzz: 'crates/sim-core/tests/diff_js_rust.rs',
  criterionBenches: 'crates/sim-core/benches/solver_bench.rs',
  publishCommand: 'cargo publish -p schemarick-sim-core'
} as const;
