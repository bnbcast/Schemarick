// SPDX-License-Identifier: MIT
/* Domain 2 (0051): strict TypeScript is enforced project-wide and no
 * suppression comments are allowed.
 *
 * `@ts-ignore`/`@ts-expect-error` are banned outright. `@ts-nocheck` turns off
 * checking for a whole file, so the seven legacy modules that still use it are
 * pinned by exact count: no new file may opt out and the allowlist goes stale
 * as soon as one is cleaned up. Removing them is the documented remainder of
 * 0051 (4,851 diagnostics measured when all seven are type-checked).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

interface TsConfig {
  extends?: string;
  compilerOptions?: Record<string, unknown>;
  include?: string[];
}

function readConfig(name: string): TsConfig {
  /* tsconfig files are JSONC: strip comments before parsing. */
  const text = readFileSync(name, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  return JSON.parse(text) as TsConfig;
}

const SUPPRESSION = /@ts-(ignore|expect-error|nocheck)/g;

/** Suppression directives in one source text, keyed by directive name. */
export function findSuppressions(source: string): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const match of source.matchAll(SUPPRESSION)) {
    const kind = match[1] ?? 'unknown';
    counts[kind] = (counts[kind] ?? 0) + 1;
  }
  return counts;
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]
  );
}

/* Files still carrying @ts-nocheck. Each is a legacy module whose full
 * type-checking is tracked separately; the list must never grow. */
const NOCHECK_ALLOWED: ReadonlyArray<{ file: string; reason: string }> = [
  { file: 'src/Studio.tsx', reason: 'legacy studio shell' },
  { file: 'src/studio-sim.ts', reason: 'legacy simulator runtime' },
  { file: 'src/sketch.ts', reason: 'legacy sketch interpreter' },
  { file: 'src/core/logic.ts', reason: 'UMD-compatible core logic' },
  { file: 'src/hardware-art.ts', reason: 'generated hardware artwork catalog' },
  { file: 'src/core/learn.ts', reason: 'UMD-compatible learn module' },
  { file: 'src/core/data.ts', reason: 'generated component catalog' }
];

test('0051 strict and every strictness flag are on in tsconfig.json', () => {
  const options = readConfig('tsconfig.json').compilerOptions ?? {};
  for (const flag of [
    'strict',
    'noUncheckedIndexedAccess',
    'exactOptionalPropertyTypes',
    'useUnknownInCatchVariables',
    'noImplicitOverride',
    'noFallthroughCasesInSwitch'
  ]) {
    assert.equal(options[flag], true, `${flag} must be enabled`);
  }
});

test('0051 all three project configs inherit the strict root config', () => {
  for (const project of ['tsconfig.app.json', 'tsconfig.node.json', 'tsconfig.test.json']) {
    assert.equal(readConfig(project).extends, './tsconfig.json', `${project} must extend tsconfig.json`);
  }
});

test('0051 scanner finds every suppression directive', () => {
  assert.deepEqual(findSuppressions('// @ts-ignore\n// @ts-expect-error\n// @ts-nocheck\n'), { ignore: 1, 'expect-error': 1, nocheck: 1 });
  assert.deepEqual(findSuppressions('const ok = 1;'), {});
});

test('0051 zero @ts-ignore/@ts-expect-error and a pinned @ts-nocheck allowlist', () => {
  const files = walk('src').filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => f.replace(/\\/g, '/'));
  assert.ok(files.length > 100, 'expected the Studio source tree');
  const nocheck: string[] = [];
  for (const file of files) {
    const counts = findSuppressions(readFileSync(file, 'utf8'));
    assert.equal(counts.ignore ?? 0, 0, `${file}: @ts-ignore is banned - fix the type`);
    assert.equal(counts['expect-error'] ?? 0, 0, `${file}: @ts-expect-error is banned - fix the type`);
    if (counts.nocheck) nocheck.push(file);
  }
  assert.deepEqual(nocheck.sort(), NOCHECK_ALLOWED.map((a) => a.file).sort(),
    'a new file opted out of checking (or an allowlisted one was cleaned up - update the list): ' + nocheck.join(', '));
});
