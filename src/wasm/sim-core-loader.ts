/* Optional browser loader for the Rust/WASM sim-core module (`crates/sim-core`).
   When `public/wasm/schemarick_sim_core.js` + `.wasm` are present, registers the typed-array
   `solve_nodal_wasm` accelerator on `window.SchemarickLogic`; otherwise falls back silently
   to the pure-JS `solveNodal` implementation. */
import type { NodalEdge, SimCoreWasmModule } from '../types/schemarick.d.ts';

let _loadPromise: Promise<SimCoreWasmModule | null> | null = null;
let _mod: SimCoreWasmModule | null = null;

export function getSimCoreWasm(): SimCoreWasmModule | null {
  return _mod;
}

export function initSimCoreWasm(baseUrl?: string): Promise<SimCoreWasmModule | null> {
  if (_loadPromise) return _loadPromise;
  const base = String(baseUrl || (import.meta.env && import.meta.env.BASE_URL) || '/').replace(/\/$/, '');
  const jsUrl = base + '/wasm/schemarick_sim_core.js';

  _loadPromise = (async () => {
    if (typeof window === 'undefined' || typeof WebAssembly === 'undefined') return null;
    try {
      const mod = (await import(/* @vite-ignore */ jsUrl)) as SimCoreWasmModule;
      if (typeof mod.default === 'function') await mod.default();
      const solveWasm = mod.solve_nodal_wasm;
      if (typeof solveWasm !== 'function') return null;

      _mod = mod;
      const L = window.SchemarickLogic;
      if (L && typeof L.setNodalWasmSolver === 'function') {
        L.setNodalWasmSolver((nCount: number, edges: NodalEdge[], fixed: Map<number, number>) => {
          const eLen = edges.length;
          const ea = new Uint32Array(eLen);
          const eb = new Uint32Array(eLen);
          const eo = new Float64Array(eLen);
          for (let i = 0; i < eLen; i++) {
            ea[i] = edges[i].a;
            eb[i] = edges[i].b;
            eo[i] = edges[i].ohms;
          }
          const fLen = fixed.size;
          const fi = new Uint32Array(fLen);
          const fv = new Float64Array(fLen);
          let k = 0;
          fixed.forEach((v, idx) => {
            fi[k] = idx;
            fv[k] = v;
            k++;
          });
          const raw = solveWasm(nCount, ea, eb, eo, fi, fv);
          const volts: Array<number | null> = new Array(raw.length);
          for (let i = 0; i < raw.length; i++) {
            volts[i] = Number.isFinite(raw[i]) ? raw[i] : null;
          }
          return { volts, short: false };
        });
      }
      return mod;
    } catch {
      /* WASM artifact not deployed yet — stay on pure-JS solver with zero error noise. */
      return null;
    }
  })();

  return _loadPromise;
}
