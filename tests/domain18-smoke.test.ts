/* Domain 18: the smoke suite runs every core suite uniformly (0852). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT, runNode } from './domain18-helpers.ts';

const SUITES = ['catalog', 'logic', 'sketch', 'studio-sim', 'learn'] as const;

test('0852: smoke.ts invokes catalog, logic, sketch, studio-sim and learn through one runner', async () => {
  const source = readFileSync(join(REPO_ROOT, 'tests', 'smoke.ts'), 'utf8');
  for (const suite of SUITES) {
    assert.match(source, new RegExp(`import run\\w+Tests from '\\./${suite.replace('-', '\\-')}\\.ts'`), `smoke.ts imports ${suite}.ts`);
    assert.match(source, new RegExp(`run\\w+Tests\\(ctx\\)`), `smoke.ts runs ${suite}.ts`);
  }
  // Each suite module really exports a runnable function.
  for (const suite of SUITES) {
    const mod = await import(`../tests/${suite}.ts`) as { default: unknown };
    assert.equal(typeof mod.default, 'function', `${suite}.ts default-exports a runner`);
  }
  // And the whole smoke suite passes end-to-end.
  const res = runNode(join(REPO_ROOT, 'tests', 'smoke.ts'), [], { timeoutMs: 120_000 });
  assert.equal(res.status, 0, res.combined.slice(-2000));
  assert.match(res.stdout, /SMOKE PASS failures=0/);
});
