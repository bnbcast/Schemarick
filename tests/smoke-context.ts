/* Shared context passed to the legacy smoke-test collections (tests/smoke.ts).
   Explicit types keep the Node-executed smoke harness free of implicit-any. */
import type assert from 'node:assert/strict';
import type L from '../src/core/logic.ts';
import type D from '../src/core/data.ts';

export interface SmokeContext {
  t: (name: string, fn: () => void) => void;
  assert: typeof assert;
  approx: (actual: number, expected: number, eps?: number) => void;
  L: typeof L;
  D: typeof D;
  cat: ReturnType<typeof D.generateCatalog>;
}
