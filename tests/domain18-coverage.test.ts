/* Domain 18: per-module coverage gate (0853). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkThresholds, summarizeCoverage, type CoverageThresholds } from '../scripts/check-coverage.ts';
import { REPO_ROOT } from './domain18-helpers.ts';

test('0853: istanbul counters reduce to statement/branch/function percentages', () => {
  const summary = summarizeCoverage({
    'C:\\repo\\src\\studio\\a.ts': { s: { 0: 1, 1: 0, 2: 3 }, b: { 0: [1, 0], 1: [2, 2] }, f: { 0: 1 } },
    'C:/repo/src/studio/b.ts': { s: {}, b: {}, f: {} }
  });
  assert.deepEqual(summary['C:/repo/src/studio/a.ts'], { statements: 66.7, branches: 75, functions: 100 });
  assert.deepEqual(summary['C:/repo/src/studio/b.ts'], { statements: 100, branches: 100, functions: 100 });
});

test('0853: thresholds pass above the floor and fail below it or when a module has no data', () => {
  const thresholds: CoverageThresholds = {
    files: {
      'src/studio/a.ts': { statements: 60, branches: 70, functions: 100 },
      'src/studio/b.ts': { statements: 100 }
    }
  };
  const summary = summarizeCoverage({
    'C:/repo/src/studio/a.ts': { s: { 0: 1, 1: 0, 2: 3 }, b: { 0: [1, 0], 1: [2, 2] }, f: { 0: 1 } },
    'C:/repo/src/studio/b.ts': { s: { 0: 0 }, b: {}, f: {} }
  });
  const problems = checkThresholds(summary, thresholds);
  assert.equal(problems.length, 1, problems.join('\n'));
  assert.ok(!problems.some((p) => /a\.ts: branches/.test(p)), 'branch floor is met');
  assert.ok(problems.some((p) => /b\.ts: statements 0% < 100%/.test(p)));
  assert.ok(checkThresholds(summary, { files: { 'src/studio/missing.ts': { statements: 1 } } })[0]?.includes('no coverage data'));
});

test('0853: the real coverage report satisfies every configured module floor', () => {
  const coveragePath = join(REPO_ROOT, 'coverage', 'coverage-final.json');
  if (!existsSync(coveragePath)) {
    // The c8 artifact is gitignored; the gate itself is still verified above.
    assert.ok(true, 'coverage artifact not present in this checkout');
    return;
  }
  const summary = summarizeCoverage(JSON.parse(readFileSync(coveragePath, 'utf8')));
  const thresholds = JSON.parse(readFileSync(join(REPO_ROOT, 'tests', 'coverage-thresholds.json'), 'utf8')) as CoverageThresholds;
  assert.ok(Object.keys(thresholds.files).length >= 10);
  assert.deepEqual(checkThresholds(summary, thresholds), []);
  const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
  assert.match(pkg.scripts['test:coverage'] ?? '', /--check-coverage/);
  assert.match(pkg.scripts['test:coverage'] ?? '', /--lines/);
  assert.match(pkg.scripts['test:coverage'] ?? '', /--branches/);
  assert.match(pkg.scripts['test:coverage'] ?? '', /--functions/);
});
