/* Optional browser loader for the Rust/WASM sim-core module (`crates/sim-core`).
   When `public/wasm/schemarick_sim_core.js` + `.wasm` are present, registers the typed-array
   `solve_nodal_wasm` accelerator on `window.SchemarickLogic`; otherwise falls back silently
   to the pure-JS `solveNodal` implementation. */

let _loadPromise = null;
let _mod = null;

export function getSimCoreWasm() {
  return _mod;
}

export function initSimCoreWasm(baseUrl) {
  if (_loadPromise) return _loadPromise;
  const base = String(baseUrl || (import.meta.env && import.meta.env.BASE_URL) || '/').replace(/\/$/, '');
  const jsUrl = base + '/wasm/schemarick_sim_core.js';

  _loadPromise = (async () => {
    if (typeof window === 'undefined' || typeof WebAssembly === 'undefined') return null;
    try {
      const mod = await import(/* @vite-ignore */ jsUrl);
      if (typeof mod.default === 'function') await mod.default();
      if (typeof mod.solve_nodal_wasm !== 'function') return null;

      _mod = mod;
      const L = window.SchemarickLogic;
      if (L && typeof L.setNodalWasmSolver === 'function') {
        L.setNodalWasmSolver((nCount, edges, fixed) => {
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
          fixed.forEach((v, idx) => { fi[k] = idx; fv[k] = v; k++; });
          const raw = mod.solve_nodal_wasm(nCount, ea, eb, eo, fi, fv);
          const volts = new Array(raw.length);
          for (let i = 0; i < raw.length; i++) {
            volts[i] = Number.isFinite(raw[i]) ? raw[i] : null;
          }
          return { volts, short: false };
        });
      }
      return mod;
    } catch (e) {
      /* WASM artifact not deployed yet — stay on pure-JS solver with zero error noise. */
      return null;
    }
  })();

  return _loadPromise;
}
