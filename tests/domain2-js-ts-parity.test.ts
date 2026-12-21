// SPDX-License-Identifier: MIT
/* Domain 2 (0068): parity between the legacy UMD `.js` modules in src/core and
 * their TypeScript `.ts` siblings. The `.js` files are evaluated in a sandbox
 * (they are not Node-ESM importable) and compared with the real TS modules. */
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import L from '../src/core/logic.ts';
import D from '../src/core/data.ts';
import LEARN from '../src/core/learn.ts';

const here = dirname(fileURLToPath(import.meta.url));

function loadUmd(sources: string[]): Record<string, unknown> {
  const sandbox: Record<string, unknown> = {};
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const name of sources) {
    vm.runInContext(readFileSync(join(here, '..', 'src', 'core', name), 'utf8'), sandbox, { filename: name });
  }
  return sandbox;
}

test('0068 logic.js and logic.ts expose the same API surface', () => {
  const js = loadUmd(['logic.js']).SchemarickLogic as Record<string, unknown>;
  assert.deepEqual(Object.keys(js).sort(), Object.keys(L).sort());
});

test('0068 data.js and data.ts generate the same catalog', () => {
  const js = loadUmd(['logic.js', 'data.js']).SCHEMARICK_DATA as { generateCatalog: () => Array<{ slug: string }> };
  const jsSlugs = [...js.generateCatalog()].map((c) => String(c.slug));
  const tsSlugs = [...D.generateCatalog()].map((c) => String(c.slug));
  assert.equal(jsSlugs.length, tsSlugs.length);
  assert.deepEqual(jsSlugs, tsSlugs);
});

test('0068 learn.js and learn.ts expose the same API and quiz output', () => {
  const js = loadUmd(['logic.js', 'learn.js']).SCHEMARICK_LEARN as { generateQuiz?: (opts: unknown) => unknown } & Record<string, unknown>;
  assert.deepEqual(Object.keys(js).sort(), Object.keys(LEARN).sort());
  for (const opts of [{ seed: 42, n: 5 }, { seed: 7, trackId: 'power', n: 3 }]) {
    assert.equal(JSON.stringify(js.generateQuiz?.(opts)), JSON.stringify(LEARN.generateQuiz(opts)));
  }
});
