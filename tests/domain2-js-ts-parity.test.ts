// SPDX-License-Identifier: MIT
/* Domain 2 (0068): verify the legacy UMD `.js` siblings in src/core are removed
 * and the canonical TypeScript `.ts` core modules expose their full API surfaces. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import L from '../src/core/logic.ts';
import D from '../src/core/data.ts';
import LEARN from '../src/core/learn.ts';

const here = dirname(fileURLToPath(import.meta.url));

test('0068 legacy src/core UMD .js siblings are removed', () => {
  for (const name of ['logic.js', 'data.js', 'learn.js']) {
    assert.equal(existsSync(join(here, '..', 'src', 'core', name)), false, `${name} should be removed`);
  }
});

test('0068 logic.ts exposes the electronics math and nodal solver API', () => {
  assert.ok(Object.keys(L).length > 20);
  assert.equal(typeof L.solveNodal, 'function');
  assert.equal(typeof L.ledResistor, 'function');
});

test('0068 data.ts generates the full component catalog', () => {
  const tsSlugs = [...D.generateCatalog()].map((c) => String(c.slug));
  assert.ok(tsSlugs.length >= 10000);
  assert.equal(new Set(tsSlugs).size, tsSlugs.length);
});

test('0068 learn.ts exposes deterministic quiz generation', () => {
  assert.ok(Object.keys(LEARN).length > 0);
  for (const opts of [{ seed: 42, n: 5 }, { seed: 7, trackId: 'power', n: 3 }]) {
    assert.equal(JSON.stringify(LEARN.generateQuiz(opts)), JSON.stringify(LEARN.generateQuiz(opts)));
  }
});
