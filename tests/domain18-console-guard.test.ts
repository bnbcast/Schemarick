/* Domain 18: console-noise guard self-test (0895). Verifies the preload fails a
 * noisy run, passes a clean one, and respects the explicit allowlist. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from './domain18-helpers.ts';

const PRELOAD = pathToFileURL(join(REPO_ROOT, 'tests', 'domain18-console-preload.ts')).href;

function runSnippet(code: string, env: Record<string, string> = {}): { status: number | null; output: string } {
  const res = spawnSync(process.execPath, ['--import', PRELOAD, '-e', code], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    env: { ...process.env, SCHEMARICK_CONSOLE_ALLOW: '', ...env },
    timeout: 60_000
  });
  return { status: res.status, output: (res.stdout ?? '') + (res.stderr ?? '') };
}

test('0895: console guard passes clean code and fails console noise unless allowlisted', () => {
  assert.equal(runSnippet("console.log('clean')").status, 0);
  const noisy = runSnippet("console.error('boom')");
  assert.equal(noisy.status, 1);
  assert.match(noisy.output, /CONSOLE-NOISE FAIL: 1 error/);
  assert.match(noisy.output, /error: boom/);
  assert.equal(runSnippet("console.warn('careful')").status, 1, 'warnings fail too');
  assert.equal(runSnippet("console.warn('careful')", { SCHEMARICK_CONSOLE_ALLOW: 'careful' }).status, 0, 'allowlisted noise passes');
  assert.notEqual(runSnippet("Promise.reject(new Error('unhandled'))").status, 0, 'unhandled rejection fails the run');
});
