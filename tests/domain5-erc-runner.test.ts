import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const script = join(repoRoot, 'scripts', 'erc-runner.ts');

function run(project: unknown, extra: string[] = []) {
  const dir = mkdtempSync(join(tmpdir(), 'schemarick-erc-'));
  const file = join(dir, 'project.json');
  writeFileSync(file, JSON.stringify(project));
  const result = spawnSync(process.execPath, ['--experimental-strip-types', script, file, ...extra], {
    cwd: repoRoot,
    encoding: 'utf8'
  });
  rmSync(dir, { recursive: true, force: true });
  return result;
}

const duplicated = {
  title: 'dup-project',
  generatedAt: '2026-01-01T00:00:00.000Z',
  instances: [
    { id: 'a', k: 'R1', slug: 'resistor', x: 0, y: 0, params: { footprint: 'R_0805' } },
    { id: 'b', k: 'R1', slug: 'resistor', x: 10, y: 0, params: { footprint: 'R_0805' } }
  ]
};

test('erc-runner reports duplicate refdes as JSON and exits 1 on errors', () => {
  const result = run(duplicated);
  assert.equal(result.status, 1, result.stderr);
  const report = JSON.parse(result.stdout) as {
    summary: { error: number; warning: number; info: number };
    issues: Array<{ rule: string; severity: string }>;
  };
  assert.ok(report.issues.some((issue) => issue.rule === 'DUPLICATE_REFDES'));
  assert.ok(report.summary.error >= 1);
});

test('erc-runner exits 0 for a clean project snapshot', () => {
  const result = run({
    title: 'clean',
    instances: [{ id: 'a', k: 'R1', slug: 'resistor', x: 0, y: 0, params: { footprint: 'R_0805' } }],
    values: [{ ref: 'R1', value: '10k' }],
    industrial: [{ id: 'a', k: 'R1', meta: { mpn: 'RC0805-10K', voltageRatingV: 50, powerRatingW: 0.125 } }]
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  const report = JSON.parse(result.stdout) as { summary: { error: number } };
  assert.equal(report.summary.error, 0);
});

test('erc-runner honours the ERC rule profile (strict vs relaxed)', () => {
  const ambiguous = {
    instances: [{ id: 'a', k: 'R1', slug: 'resistor', x: 0, y: 0, params: { footprint: 'R_0805' } }],
    values: [{ ref: 'R1', value: '10M' }]
  };
  assert.equal(run(ambiguous).status, 1, 'strict profile escalates VALUE_AMBIGUOUS to error');
  assert.equal(run(ambiguous, ['--profile', 'relaxed-prototyping']).status, 0, 'relaxed profile keeps it a warning');
});

test('erc-runner emits SARIF and text formats', () => {
  const sarif = run(duplicated, ['--format', 'sarif']);
  assert.equal(sarif.status, 1);
  const parsed = JSON.parse(sarif.stdout) as { version: string; runs: Array<{ results: unknown[] }> };
  assert.equal(parsed.version, '2.1.0');
  assert.ok((parsed.runs[0]?.results.length ?? 0) >= 1);

  const text = run(duplicated, ['--format', 'text']);
  assert.equal(text.status, 1);
  assert.match(text.stdout, /DUPLICATE_REFDES/);
});

test('erc-runner rejects missing files and malformed snapshots with exit 2', () => {
  const missing = spawnSync(process.execPath, ['--experimental-strip-types', script, join(repoRoot, 'does-not-exist.json')], {
    cwd: repoRoot,
    encoding: 'utf8'
  });
  assert.equal(missing.status, 2);

  const malformed = run({ title: 'no instances' });
  assert.equal(malformed.status, 2);
  assert.match(malformed.stderr, /instances/);
});
