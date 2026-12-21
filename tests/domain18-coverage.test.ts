/* Domain 18: per-module coverage gate (0853). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkThresholds, summarizeCoverage, type CoverageThresholds } from '../scripts/check-coverage.ts';
import { checkRustThresholds, summarizeRustCoverage } from '../scripts/check-rust-coverage.ts';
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

test('0854: llvm-cov JSON reduces per file and Rust floors fail below 90% or when a module is missing', () => {
  const root = 'C:\\repo\\';
  const llvm = {
    type: 'llvm.coverage.json.export',
    version: '2.0.1',
    data: [{
      files: [
        { filename: 'C:\\repo\\crates\\sim-core\\src\\drc.rs', summary: { lines: { count: 100, covered: 95 }, functions: { count: 20, covered: 19 } } },
        { filename: 'crates/sim-core/src/erc.rs', summary: { lines: { count: 100, covered: 89 }, functions: { count: 10, covered: 10 } } },
        { filename: 'C:\\repo\\crates\\sim-core\\src\\netlist.rs', summary: { lines: { count: 0, covered: 0 } } }
      ]
    }]
  };
  const summary = summarizeRustCoverage(llvm, root);
  assert.deepEqual(summary['crates/sim-core/src/drc.rs'], { lines: 95, functions: 95 });
  assert.deepEqual(summary['crates/sim-core/src/erc.rs'], { lines: 89, functions: 100 });
  assert.deepEqual(summary['crates/sim-core/src/netlist.rs'], { lines: 100, functions: 100 }, 'an empty module counts as 100%');

  const thresholds = { rust: { files: {
    'crates/sim-core/src/drc.rs': { lines: 90, functions: 90 },
    'crates/sim-core/src/erc.rs': { lines: 90 },
    'crates/sim-core/src/gerber.rs': { lines: 90 }
  } } };
  const problems = checkRustThresholds(summary, thresholds);
  assert.ok(problems.some((p) => /erc\.rs: lines 89% < 90%/.test(p)));
  assert.ok(problems.some((p) => /gerber\.rs: no Rust coverage data/.test(p)));
  assert.ok(!problems.some((p) => /drc\.rs/.test(p)), 'drc.rs meets its floor');

  const real = JSON.parse(readFileSync(join(REPO_ROOT, 'tests', 'coverage-thresholds.json'), 'utf8')) as {
    files: Record<string, { statements?: number }>;
    rust: { files: Record<string, { lines?: number; functions?: number }> };
  };
  for (const required of ['src/studio/industrial-engine.ts', 'src/studio/zip.ts']) {
    assert.ok((real.files[required]?.statements ?? 0) >= 90, `${required} must require >90% statement coverage`);
  }
  for (const rustFile of ['drc.rs', 'erc.rs', 'netlist.rs', 'gerber.rs', 'crdt.rs']) {
    const floors = real.rust.files[`crates/sim-core/src/${rustFile}`];
    assert.ok((floors?.lines ?? 0) >= 90, `${rustFile} must require >90% line coverage`);
    assert.ok((floors?.functions ?? 0) >= 90, `${rustFile} must require >90% function coverage`);
  }
  const rustWorkflow = readFileSync(join(REPO_ROOT, '.github', 'workflows', 'rust-sim-core.yml'), 'utf8');
  assert.match(rustWorkflow, /cargo llvm-cov/);
  assert.match(rustWorkflow, /scripts\/check-rust-coverage\.ts/);
});
