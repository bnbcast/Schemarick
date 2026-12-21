// SPDX-License-Identifier: MIT
/* Domain 2 (0064): ESLint-free enforcement of banned dynamic-code / HTML sinks.
 * scripts/security-check.ts is the static scanner; these tests prove it both
 * catches every banned pattern and passes on the shipped src tree. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const scanner = join(repoRoot, 'scripts', 'security-check.ts');

function runScanner(cwd: string): { status: number | null; stdout: string; stderr: string } {
  const res = spawnSync(process.execPath, ['--experimental-strip-types', scanner, '--strict-inner-html'], { cwd, encoding: 'utf8' });
  return { status: res.status, stdout: res.stdout, stderr: res.stderr };
}

test('0064 scanner rejects eval, new Function, document.write, innerHTML and outerHTML', () => {
  const dir = mkdtempSync(join(tmpdir(), 'schemarick-security-'));
  try {
    mkdirSync(join(dir, 'src'));
    writeFileSync(join(dir, 'src', 'sinks.ts'), [
      'export const a = eval("1");',
      'export const b = new Function("return 1");',
      'document.write("x");',
      'export const el: { innerHTML: string; outerHTML: string } = { innerHTML: "", outerHTML: "" };',
      'el.innerHTML = "x";',
      'el.outerHTML = "x";'
    ].join('\n'));
    const bad = runScanner(dir);
    assert.notEqual(bad.status, 0);
    for (const rule of ['no-eval', 'no-new-function', 'no-document-write', 'no-inner-html-write', 'no-outer-html-write']) {
      assert.match(bad.stderr, new RegExp(rule));
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('0064 the shipped src tree is free of banned sinks', () => {
  const clean = runScanner(repoRoot);
  assert.equal(clean.status, 0, clean.stdout + clean.stderr);
  assert.match(clean.stdout, /SECURITY CHECK OK/);
});
