/* Domain 18: the regression-test registry (0889).
 * A reported bug without a permanent test is a bug that can come back. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateRegistry, testNames, type RegressionRegistry } from '../scripts/check-regressions.ts';
import { REPO_ROOT } from './domain18-helpers.ts';

const good: RegressionRegistry = {
  bugs: [
    { id: 'bug-1', summary: 'crashed on empty board', test: 'tests/a.test.ts', match: 'empty board', issue: '#42' },
    { id: 'legacy', summary: 'old guard', test: 'tests/b.test.ts', match: 'legacy guard', baseline: true }
  ]
};

const sources = new Map([
  ['tests/a.test.ts', "test('handles the empty board', () => {});"],
  ['tests/b.test.ts', "test('legacy guard still runs', () => {});"]
]);

test('0889: a well-formed registry validates and test names are extracted', () => {
  assert.deepEqual(testNames(sources.get('tests/a.test.ts') ?? ''), ['handles the empty board']);
  assert.deepEqual(validateRegistry(good, sources), []);
});

test('0889: malformed entries, missing files and vanished tests are all reported', () => {
  const problems = validateRegistry({
    bugs: [
      { id: 'bad id!', summary: '', test: 'src/a.ts', match: '', issue: 'nope' },
      { id: 'bug-1', summary: 'dupe', test: 'tests/a.test.ts', match: 'empty board', issue: '#42' },
      { id: 'bug-1', summary: 'dupe id', test: 'tests/b.test.ts', match: 'legacy guard', issue: '#42' },
      { id: 'missing', summary: 'file gone', test: 'tests/gone.test.ts', match: 'x', issue: '#43' },
      { id: 'renamed', summary: 'test renamed', test: 'tests/b.test.ts', match: 'no longer exists', issue: '#44' },
      { id: 'no-issue', summary: 'new bug', test: 'tests/a.test.ts', match: 'empty board' }
    ]
  }, sources);
  assert.ok(problems.some((p) => /id must match/.test(p)));
  assert.ok(problems.some((p) => /missing summary/.test(p)));
  assert.ok(problems.some((p) => /test must be/.test(p)));
  assert.ok(problems.some((p) => /missing match/.test(p)));
  assert.ok(problems.some((p) => /issue is required/.test(p)));
  assert.ok(problems.some((p) => /duplicate id/.test(p)));
  assert.ok(problems.some((p) => /does not exist/.test(p)));
  assert.ok(problems.some((p) => /no test\(\) name .* contains "no longer exists"/.test(p)));
  assert.ok(problems.some((p) => /duplicate guard/.test(p)));
});

test('0889: the real registry names live tests and CI runs the gate', () => {
  const registry = JSON.parse(readFileSync(join(REPO_ROOT, 'tests', 'regressions.json'), 'utf8')) as RegressionRegistry;
  const loaded = new Map<string, string>();
  for (const entry of registry.bugs) loaded.set(entry.test, readFileSync(join(REPO_ROOT, entry.test), 'utf8'));
  assert.ok(registry.bugs.length >= 3);
  assert.deepEqual(validateRegistry(registry, loaded), []);
  const ci = readFileSync(join(REPO_ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');
  assert.match(ci, /scripts\/check-regressions\.ts/);
});
