// SPDX-License-Identifier: MIT
/* Domain 2: dead-code, SPDX and mandatory quality gates (0063/0073/0097/0100).
 *
 * Exercises the real audit scripts and the CI workflow definitions so the
 * ratchets cannot silently disappear or stop running on pull requests.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  UNUSED_FILE_ALLOWLIST,
  compareWithBaseline,
  findDeadExports,
  findUnusedFiles
} from '../scripts/check-dead-exports.ts';
import { APPROVED_IDS, auditFiles, spdxId } from '../scripts/check-spdx.ts';
import { REPO_ROOT, runNode } from './domain18-helpers.ts';

const read = (file: string): string => readFileSync(join(REPO_ROOT, file), 'utf8');

/* ---------- 0073: dead exports + unused files ---------- */

test('0073 findDeadExports reports only exports never referenced by another file', () => {
  const files: Record<string, string> = {
    'src/a.ts': 'export const used = 1;\nexport function dead() { return 2; }\nexport { used as aliased };\n',
    'src/b.ts': "import { used } from './a.ts';\nconsole.log(used);\n"
  };
  const dead = findDeadExports(['src/a.ts'], Object.keys(files), (file) => files[file] ?? '');
  assert.deepEqual(dead, [
    { file: 'src/a.ts', name: 'aliased' },
    { file: 'src/a.ts', name: 'dead' }
  ]);
});

test('0073 findUnusedFiles flags orphan modules and respects entries/facades', () => {
  const files: Record<string, string> = {
    'src/main.tsx': "import { used } from './used.ts';\n",
    'src/used.ts': 'export const used = 1;\n',
    'src/orphan.ts': 'export const orphan = 1;\n',
    'src/core/index.ts': 'export const facade = 1;\n',
    'src/types/global.d.ts': 'declare const x: number;\n'
  };
  assert.ok(UNUSED_FILE_ALLOWLIST.includes('src/core/index.ts'));
  const unused = findUnusedFiles(Object.keys(files), Object.keys(files), (file) => files[file] ?? '');
  assert.deepEqual(unused, ['src/orphan.ts']);
});

test('0073 dead-export baseline catches new dead exports and stale counts', () => {
  const baseline = { count: 1, exports: ['src/a.ts:old'] };
  assert.deepEqual(compareWithBaseline([{ file: 'src/a.ts', name: 'old' }], baseline), []);
  assert.ok(
    compareWithBaseline([{ file: 'src/a.ts', name: 'old' }, { file: 'src/b.ts', name: 'fresh' }], baseline).some((p) =>
      /new dead export: src\/b\.ts:fresh/.test(p)
    )
  );
  assert.ok(
    compareWithBaseline([], baseline).some((p) => /lower the baseline/.test(p)),
    'shrinking dead exports must require a baseline refresh'
  );
});

test('0073 dead-code audit passes on the repository (no new dead exports or unused files)', () => {
  const run = runNode(join(REPO_ROOT, 'scripts', 'check-dead-exports.ts'), ['--check']);
  assert.equal(run.status, 0, run.combined);
  assert.match(run.stdout, /DEAD-EXPORTS PASS/);
});

/* ---------- 0097: SPDX / license headers ---------- */

test('0097 spdxId reads approved headers only from the leading five lines', () => {
  assert.equal(spdxId('// SPDX-License-Identifier: MIT\ncode();\n'), 'MIT');
  assert.equal(spdxId('/* header */\n// SPDX-License-Identifier: Apache-2.0\n'), 'Apache-2.0');
  assert.equal(spdxId('a\nb\nc\nd\ne\n// SPDX-License-Identifier: MIT\n'), null);
  assert.equal(spdxId('// SPDX-License-Identifier: GPL-3.0\n'), 'GPL-3.0');
  assert.ok(APPROVED_IDS.includes('MIT'));
  assert.ok(!APPROVED_IDS.includes('GPL-3.0'));
});

test('0097 SPDX audit ratchets missing headers and rejects unapproved ids', () => {
  const baseline = { count: 1, files: ['old.ts'] };
  const files: Record<string, string> = {
    'old.ts': '// legacy file without header\n',
    'new.ts': '// SPDX-License-Identifier: MIT\n',
    'bad.ts': '// SPDX-License-Identifier: GPL-3.0\n',
    'missing.ts': 'export const x = 1;\n'
  };
  const readFake = (file: string): string => files[file] ?? '';
  const problems = auditFiles(Object.keys(files), readFake, baseline);
  assert.ok(problems.some((p) => /missing\.ts: missing SPDX-License-Identifier/.test(p)), JSON.stringify(problems));
  assert.ok(problems.some((p) => /bad\.ts: SPDX id "GPL-3\.0" is not approved/.test(p)), JSON.stringify(problems));
  assert.ok(!problems.some((p) => /old\.ts/.test(p)), 'baselined legacy file is tolerated');
  assert.deepEqual(
    auditFiles(['new.ts'], (file) => files[file] ?? '', { count: 1, files: ['gone.ts'] }).filter((p) => /gone\.ts/.test(p)).length,
    1,
    'stale baseline entries are reported'
  );
});

test('0097 SPDX audit passes on the repository', () => {
  const run = runNode(join(REPO_ROOT, 'scripts', 'check-spdx.ts'), ['--check']);
  assert.equal(run.status, 0, run.combined);
  assert.match(run.stdout, /SPDX PASS/);
});

/* ---------- 0100: clippy + tsc mandatory gates ---------- */

test('0100 CI runs tsc typecheck and Rust clippy -D warnings on every pull request', () => {
  const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
  const typecheck = pkg.scripts.typecheck ?? '';
  for (const project of ['tsconfig.app.json', 'tsconfig.node.json', 'tsconfig.test.json']) {
    assert.ok(typecheck.includes(`tsc --noEmit -p ${project}`), `typecheck must cover ${project}`);
  }

  const ci = read('.github/workflows/ci.yml');
  assert.match(ci, /^ {2}pull_request:$/m, 'ci.yml must run on pull requests');
  assert.match(ci, /^ {6}- name: Typecheck \(TypeScript\)\n {8}run: npm run typecheck$/m, 'CI must run the typecheck gate');
  assert.doesNotMatch(ci, /Typecheck \(TypeScript\)[\s\S]{0,200}continue-on-error:\s*true/, 'typecheck must not be soft-failed');

  const rust = read('.github/workflows/rust-sim-core.yml');
  assert.match(rust, /^ {2}pull_request:$/m, 'rust-sim-core.yml must run on pull requests');
  assert.match(
    rust,
    /cargo clippy (?:--locked )?--manifest-path crates\/sim-core\/Cargo\.toml --lib -- -D warnings/,
    'Rust CI must run clippy with -D warnings'
  );
  assert.doesNotMatch(rust, /cargo clippy[^\n]*\n(?:\s+[^\n]*\n){0,2}\s+continue-on-error:\s*true/, 'clippy must not be soft-failed');
});
