/* Run a test set under the console-noise guard (hardening 0895).
 *
 *   node --experimental-strip-types scripts/test-console-guard.ts            # all unit suites
 *   node --experimental-strip-types scripts/test-console-guard.ts <file>...  # explicit files
 *
 * Fails when any suite emits console.error/console.warn or leaves an unhandled
 * rejection. Expected noise must be allowlisted explicitly via
 * SCHEMARICK_CONSOLE_ALLOW (comma-separated substrings).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { REPO_ROOT } from '../tests/domain18-helpers.ts';

const args = process.argv.slice(2);
const explicit = args.filter((a) => !a.startsWith('--'));
const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
const unitScript = pkg.scripts['test:unit'];
if (!unitScript) { console.error('FAIL package.json has no test:unit script'); process.exit(1); }
const unitList = (unitScript.split('--test ')[1] ?? '').trim().split(/\s+/).filter(Boolean);
const files = explicit.length ? explicit : unitList;
const preload = pathToFileURL(join(REPO_ROOT, 'tests', 'domain18-console-preload.ts')).href;

/* Expected noise from negative-path tests: each entry is a specific logger message that a
 * test deliberately provokes. Anything not listed here fails the run. */
const EXPECTED_NOISE = [
  '[schemarick:studio-helpers] permission/UNKNOWN: denied',
  '[schemarick:studio-helpers] unknown/UNKNOWN: nope',
  '[schemarick:studio-startup-sequence] unknown/UNKNOWN: listener',
  '[schemarick:studio-dialog-stack] unknown/UNKNOWN: bad listener',
  '[schemarick:studio-hardware-bridge] unknown/UNKNOWN: boom',
  '[schemarick:studio-ide-extras] storage/UNKNOWN: quota',
  '[schemarick:studio-perf-renderer] unknown/UNKNOWN: blocked',
  '[schemarick:studio-library-datasheet-audit] validation/ERR_INVALID_URL: Invalid URL',
  '[schemarick:studio-audio-synth] unknown/UNKNOWN: NotAllowedError',
  // domain18-idb stubs a throwing navigator.storage.estimate to cover the degraded branch.
  '[schemarick:studio-idb-store] permission/UNKNOWN: denied'
];
const allowlist = [process.env.SCHEMARICK_CONSOLE_ALLOW, ...EXPECTED_NOISE].filter(Boolean).join(',');

console.log(`console-guard: running ${files.length} test file(s) with console noise treated as failure`);
console.log(`console-guard: ${EXPECTED_NOISE.length} documented expected-noise pattern(s) allowlisted`);
const res = spawnSync(process.execPath, ['--import', preload, '--experimental-strip-types', '--test', ...files], {
  cwd: REPO_ROOT,
  stdio: 'inherit',
  env: { ...process.env, SCHEMARICK_CONSOLE_ALLOW: allowlist }
});
if (res.status === 0) console.log('CONSOLE-GUARD PASS (no unexpected console output or unhandled rejections)');
else console.error('CONSOLE-GUARD FAIL');
process.exit(res.status ?? 1);
