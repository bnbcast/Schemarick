/* Optional browser loader for the Rust/WASM sim-core module (`crates/sim-core`).
   When `public/wasm/schemarick_sim_core.js` + `.wasm` are present, registers the typed-array
   `solve_nodal_wasm` accelerator on `window.SchemarickLogic`; otherwise falls back cleanly
   to the pure-JS `solveNodal` implementation. Hardened with input bounds validation, load timeout,
   and runtime trap fallback logging. */
import type { NodalEdge, SimCoreWasmModule } from '../types/schemarick.d.ts';

/* Layering (hardening 0047): src/wasm must not import src/studio. The Studio's
   diagnostics logger installs itself through this injectable sink instead. */
export type SimCoreLogLevel = 'INFO' | 'WARN';
export type SimCoreLogSink = (level: SimCoreLogLevel, module: string, message: string) => void;

let _logSink: SimCoreLogSink | null = null;

export function setSimCoreLogSink(sink: SimCoreLogSink | null): void {
  _logSink = sink;
}

function logEvent(level: SimCoreLogLevel, module: string, message: string): void {
  try {
    _logSink?.(level, module, message);
  } catch {
    /* a broken log sink must never break the WASM loader */
  }
}

let _loadPromise: Promise<SimCoreWasmModule | null> | null = null;
let _mod: SimCoreWasmModule | null = null;
let _wasmFaultCount = 0;

const WASM_INIT_TIMEOUT_MS = 10_000;
const MAX_WASM_FAULTS = 3;

export function getSimCoreWasm(): SimCoreWasmModule | null {
  return _mod;
}

export function getWasmStatus(): { loaded: boolean; faultCount: number; disabledDueToFaults: boolean } {
  return {
    loaded: _mod !== null,
    faultCount: _wasmFaultCount,
    disabledDueToFaults: _wasmFaultCount >= MAX_WASM_FAULTS
  };
}

export function initSimCoreWasm(baseUrl?: string): Promise<SimCoreWasmModule | null> {
  if (_loadPromise) return _loadPromise;
  const base = String(baseUrl || (import.meta.env && import.meta.env.BASE_URL) || '/').replace(/\/$/, '');
  const jsUrl = base + '/wasm/schemarick_sim_core.js';

  _loadPromise = (async () => {
    if (typeof window === 'undefined' || typeof WebAssembly === 'undefined') return null;
    try {
      const timeout = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('WASM init timed out')), WASM_INIT_TIMEOUT_MS)
      );
      const load = (async () => {
        const mod = (await import(/* @vite-ignore */ jsUrl)) as SimCoreWasmModule;
        if (typeof mod.default === 'function') await mod.default();
        return mod;
      })();
      const mod = await Promise.race([load, timeout]);
      const solveWasm = mod.solve_nodal_wasm;
      if (typeof solveWasm !== 'function') return null;

      _mod = mod;
      const L = window.SchemarickLogic;
      if (L && typeof L.setNodalWasmSolver === 'function') {
        L.setNodalWasmSolver((nCount: number, edges: NodalEdge[], fixed: Map<number, number>) => {
          if (_wasmFaultCount >= MAX_WASM_FAULTS) return null;
          if (!Number.isInteger(nCount) || nCount <= 0) return null;
          try {
            const eLen = edges.length;
            const ea = new Uint32Array(eLen);
            const eb = new Uint32Array(eLen);
            const eo = new Float64Array(eLen);
            for (let i = 0; i < eLen; i++) {
              const e = edges[i];
              if (!e) return null;
              if (!Number.isInteger(e.a) || !Number.isInteger(e.b) || e.a < 0 || e.b < 0 || e.a >= nCount || e.b >= nCount) {
                return null;
              }
              if (!Number.isFinite(e.ohms)) return null;
              ea[i] = e.a;
              eb[i] = e.b;
              eo[i] = e.ohms;
            }
            const fLen = fixed.size;
            const fi = new Uint32Array(fLen);
            const fv = new Float64Array(fLen);
            let k = 0;
            for (const [idx, v] of fixed.entries()) {
              if (!Number.isInteger(idx) || idx < 0 || idx >= nCount || !Number.isFinite(v)) return null;
              fi[k] = idx;
              fv[k] = v;
              k++;
            }
            const raw = solveWasm(nCount, ea, eb, eo, fi, fv);
            const volts: Array<number | null> = new Array(raw.length);
            for (let i = 0; i < raw.length; i++) {
              const v = raw[i];
              volts[i] = v !== undefined && Number.isFinite(v) ? v : null;
            }
            return { volts, short: false };
          } catch (err) {
            _wasmFaultCount++;
            logEvent('WARN', 'wasm.sim-core', `WASM solver trap (#${_wasmFaultCount}): ${err instanceof Error ? err.message : String(err)}`);
            return null;
          }
        });
      }
      logEvent('INFO', 'wasm.sim-core', 'Rust/WASM sim-core loaded and active.');
      return mod;
    } catch (err) {
      logEvent('INFO', 'wasm.sim-core', `Falling back to pure-JS solver: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    }
  })();

  return _loadPromise;
}
