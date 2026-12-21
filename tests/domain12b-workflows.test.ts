/* Domain 12b: CI/release workflow supply-chain posture.
 * Covers immutable action pinning (0576), least-privilege permissions (0577),
 * grouped Dependabot updates (0578), per-release SBOM publication (0579), and
 * the license-audit wiring (0597). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT, runNode } from './domain18-helpers.ts';

const WORKFLOW_DIR = join(REPO_ROOT, '.github', 'workflows');
const lf = (text: string): string => text.replace(/\r\n/g, '\n');

function workflows(): Record<string, string> {
  return Object.fromEntries(
    readdirSync(WORKFLOW_DIR)
      .filter((file) => file.endsWith('.yml'))
      .sort()
      .map((file) => [file, lf(readFileSync(join(WORKFLOW_DIR, file), 'utf8'))])
  );
}

/** Extract `job -> [scope:value]` from the job-level `permissions:` blocks. */
export function jobPermissions(text: string): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  let inJobs = false;
  let job = '';
  let inPermissions = false;
  for (const line of lf(text).split('\n')) {
    if (/^jobs:\s*$/.test(line)) { inJobs = true; continue; }
    if (!inJobs) continue;
    if (/^\S/.test(line)) { inJobs = false; job = ''; inPermissions = false; continue; }
    const jobMatch = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line);
    if (jobMatch) {
      job = jobMatch[1] ?? '';
      out[job] = [];
      inPermissions = false;
      continue;
    }
    if (/^ {4}permissions:\s*$/.test(line)) { inPermissions = true; continue; }
    if (!inPermissions) continue;
    const scope = /^ {6}([a-z-]+):\s*(\S+)/.exec(line);
    if (scope) out[job]?.push(`${scope[1]}:${scope[2]}`);
    else if (!/^ {6}/.test(line)) inPermissions = false;
  }
  return out;
}

test('0576: every action is pinned to a 40-character commit SHA with a version comment', () => {
  const offenders: string[] = [];
  for (const [file, text] of Object.entries(workflows())) {
    text.split('\n').forEach((line, index) => {
      const match = /^\s*(?:- )?uses:\s*(\S+)/.exec(line);
      if (!match) return;
      const ref = match[1] ?? '';
      if (!/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/.test(ref)) {
        offenders.push(`${file}:${index + 1} floating ref ${ref}`);
        return;
      }
      if (!/# (?:v\d+(?:\.\d+)*|stable)$/.test(line.trim())) offenders.push(`${file}:${index + 1} missing version comment`);
    });
  }
  assert.deepEqual(offenders, []);
});

test('0577: workflows default to contents: read and every job declares least privilege', () => {
  for (const [file, text] of Object.entries(workflows())) {
    assert.match(text, /^permissions:\n  contents: read$/m, `${file}: top-level default permissions`);
    assert.equal(/write-all/.test(text), false, `${file}: must not use write-all`);
    const jobs = jobPermissions(text);
    assert.ok(Object.keys(jobs).length > 0, `${file}: has jobs`);
    for (const [job, scopes] of Object.entries(jobs)) {
      assert.ok(scopes.includes('contents:read'), `${file}#${job}: must declare contents: read`);
      assert.equal(scopes.some((scope) => scope.startsWith('contents:write')), false, `${file}#${job}: must not write contents`);
    }
  }
  const all = workflows();
  const deploy = jobPermissions(all['deploy.yml'] ?? '');
  assert.deepEqual(deploy['build'], ['contents:read'], 'build job is read-only');
  for (const scope of ['contents:read', 'pages:write', 'id-token:write']) {
    assert.ok(deploy['deploy']?.includes(scope), `deploy job needs ${scope}`);
  }
  for (const scopes of Object.values(jobPermissions(all['ci.yml'] ?? ''))) {
    assert.deepEqual(scopes, ['contents:read'], 'CI jobs only read the repository');
  }
});

test('0578: Dependabot groups security updates for every ecosystem and CI validates PRs', () => {
  const dependabot = lf(readFileSync(join(REPO_ROOT, '.github', 'dependabot.yml'), 'utf8'));
  for (const ecosystem of ['npm', 'cargo', 'github-actions', 'docker']) {
    assert.match(dependabot, new RegExp(`package-ecosystem: ${ecosystem}`));
  }
  assert.ok((dependabot.match(/applies-to: security-updates/g) ?? []).length >= 3, 'security updates are grouped');
  assert.ok((dependabot.match(/groups:/g) ?? []).length >= 4, 'every ecosystem has a group');
  assert.match(workflows()['ci.yml'] ?? '', /^ {2}pull_request:$/m, 'CI runs on Dependabot pull requests');
});

test('0579: the deploy workflow generates and publishes the SBOM for every release', () => {
  const deploy = workflows()['deploy.yml'] ?? '';
  assert.match(deploy, /SOURCE_DATE_EPOCH=\$\(git log -1 --format=%ct\) node --experimental-strip-types scripts\/generate-sbom\.ts --release-dir sbom/);
  assert.match(deploy, /name: Upload SBOM/);
  assert.match(deploy, /path: sbom\//);
  assert.match(deploy, /if-no-files-found: error/);
  assert.match(deploy, /retention-days: 90/);
});

test('0597: license audit is wired into CI and the nightly Rust report', () => {
  const all = workflows();
  assert.match(all['ci.yml'] ?? '', /scripts\/audit-licenses\.ts --include-dev --strict/);
  const nightly = all['nightly.yml'] ?? '';
  assert.match(nightly, /cargo metadata (?:--locked )?--manifest-path crates\/sim-core\/Cargo\.toml --format-version 1 > cargo-metadata\.json/);
  assert.match(nightly, /scripts\/audit-licenses\.ts --include-dev --rust-metadata cargo-metadata\.json/);

  const run = runNode(join(REPO_ROOT, 'scripts', 'audit-licenses.ts'), ['--include-dev', '--strict']);
  assert.equal(run.status, 0, run.combined);
  assert.match(run.stdout, /\[licenses\] PASS/);

  // The committed offline license map must cover every crate in Cargo.lock.
  const lock = readFileSync(join(REPO_ROOT, 'crates', 'sim-core', 'Cargo.lock'), 'utf8');
  const map = JSON.parse(readFileSync(join(REPO_ROOT, 'crates', 'sim-core', 'cargo-licenses.json'), 'utf8')) as { packages: Record<string, string> };
  const locked = [...lock.matchAll(/\[\[package\]\]([\s\S]*?)(?=\n\[\[package\]\]|$)/g)]
    .map((m) => {
      const block = m[1] ?? '';
      return `${/^name\s*=\s*"([^"]+)"/m.exec(block)?.[1] ?? ''}@${/^version\s*=\s*"([^"]+)"/m.exec(block)?.[1] ?? ''}`;
    })
    .filter((id) => !id.startsWith('@'));
  for (const id of locked) {
    assert.ok(map.packages[id], `crates/sim-core/cargo-licenses.json missing license for ${id}; regenerate it from cargo metadata`);
  }
});
