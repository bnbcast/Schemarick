// SPDX-License-Identifier: MIT
/* Domain 2 (0074): duplicate-logic detector and its baseline ratchet. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { findDuplicates, normalizedStatements, WINDOW } from '../scripts/check-duplicates.ts';

const block = Array.from({ length: WINDOW }, (_, i) => `  const value${i} = compute(${i});`).join('\n');

test('0074 normalization drops comments, imports and blank lines', () => {
  const statements = normalizedStatements([
    "import { a } from './a.ts';",
    '/* block',
    '   comment */',
    'const x = 1; // trailing',
    '',
    '   const   y   =   2;   '
  ].join('\n'));
  assert.deepEqual(statements, ['const x = 1;', 'const y = 2;']);
});

test('0074 identical statement windows across files are one clone group', () => {
  const groups = findDuplicates({ 'a.ts': block, 'b.ts': block });
  assert.equal(groups.length, 1);
  assert.equal(groups[0]?.occurrences.length, 2);
  assert.deepEqual(groups, findDuplicates({ 'b.ts': block, 'a.ts': block }), 'file order must not matter');
});

test('0074 short or distinct snippets are not reported', () => {
  const short = block.split('\n').slice(0, WINDOW - 1).join('\n');
  assert.deepEqual(findDuplicates({ 'a.ts': short, 'b.ts': short }), []);
  assert.deepEqual(findDuplicates({ 'a.ts': block, 'b.ts': block.replace('compute(0)', 'compute(99)') }), []);
});

test('0074 the repository passes the duplicate baseline ratchet', () => {
  const result = spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/check-duplicates.ts', '--check'], {
    cwd: process.cwd(),
    encoding: 'utf8',
    timeout: 120_000
  });
  assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
  assert.match(result.stdout, /DUPLICATES PASS/);
});
