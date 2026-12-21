import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO_ROOT } from './domain18-helpers.ts';
import { auditDatasheetMetadata, strictDatasheetFailures } from '../src/studio/library-datasheet-audit.ts';

test('0836: strict gate blocks unverified PDF claims and datasheet metadata errors', () => {
  const audit = auditDatasheetMetadata([
    { slug: 'a', datasheet: { url: 'https://x.example/a.pdf', status: 'pdf' } },
    { slug: 'b', datasheet: { url: 'http://x.example/b.pdf' } },
    { slug: 'c', datasheet: { url: 'https://x.example/c.pdf', status: 'pdf', verified: '2026-01-01' } }
  ], '2026-06-01T00:00:00Z');
  assert.deepEqual(strictDatasheetFailures(audit).map((i) => i.code).sort(), ['datasheet-non-https', 'datasheet-pdf-unverified']);
  const clean = auditDatasheetMetadata([
    { slug: 'ok', datasheet: { url: 'https://x.example/ok.pdf', status: 'pdf', verified: '2026-01-01' } }
  ], '2026-06-01T00:00:00Z');
  assert.deepEqual(strictDatasheetFailures(clean), []);
});

test('0836: a PR workflow runs the strict static datasheet gate', () => {
  const workflow = readFileSync(join(REPO_ROOT, '.github', 'workflows', 'verify-datasheets-pr.yml'), 'utf8').replace(/\r\n/g, '\n');
  assert.match(workflow, /^on:\n {2}pull_request:/m);
  assert.match(workflow, /'src\/core\/data\.ts'/);
  assert.match(workflow, /'src\/studio\/library-\*\.ts'/);
  assert.match(workflow, /node --experimental-strip-types scripts\/verify-datasheets\.ts --strict --dry-run/);
  const script = readFileSync(join(REPO_ROOT, 'scripts', 'verify-datasheets.ts'), 'utf8');
  assert.match(script, /strictDatasheetFailures\(metadataAudit\)/);
});

test('0803: verify-datasheets dry run is strict-clean and detects snapshot drift end to end', () => {
  const dir = mkdtempSync(join(tmpdir(), 'schemarick-ds-'));
  const snapshot = join(dir, 'snapshot.json');
  const script = join(REPO_ROOT, 'scripts', 'verify-datasheets.ts');
  const run = (extra: string[]) => spawnSync(process.execPath, ['--experimental-strip-types', script, '--dry-run', '--snapshot', snapshot, ...extra], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    timeout: 120000
  });
  try {
    const seed = run(['--update-snapshot']);
    assert.equal(seed.status, 0, seed.stderr);
    assert.match(seed.stdout, /wrote catalog snapshot/);
    const driftCheck = run(['--strict']);
    assert.equal(driftCheck.status, 0, driftCheck.stdout + driftCheck.stderr);
    assert.match(driftCheck.stdout, /spec-drift ok=true/);
    assert.match(driftCheck.stdout, /securityFail=0/);
    assert.match(driftCheck.stdout, /broken=0/);
    assert.match(driftCheck.stdout, /missing=0/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
