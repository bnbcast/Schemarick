// SPDX-License-Identifier: MIT
/* Domain 2 (0056/0076): no untyped `any` in the Studio TypeScript sources or
 * around the WASM loader. The scanner strips comments, then flags type-level
 * `any` (annotations, casts, generics, arrays). A small allowlist documents the
 * remaining non-type occurrences with an exact expected count. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ANY_PATTERNS: ReadonlyArray<RegExp> = Object.freeze([
  /:\s*any\b/g,
  /\bas\s+any\b/g,
  /<\s*any\s*>/g,
  /\bany\[\]/g
]);

const ALLOWED: ReadonlyArray<{ file: string; max: number; reason: string }> = [
  {
    file: 'src/studio/undo-audit.ts',
    max: 1,
    reason: "anchor string that locates `const wireObj: any = {` in src/Studio.tsx; it is data, not a type"
  }
];

function stripComments(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/** Number of type-level `any` occurrences in one source text (overlapping patterns counted once). */
export function countAny(code: string): number {
  const text = stripComments(code);
  const positions = new Set<number>();
  for (const pattern of ANY_PATTERNS) {
    for (const match of text.matchAll(pattern)) {
      const offset = match.index ?? 0;
      positions.add(match[0].startsWith('any') ? offset : offset + match[0].indexOf('any'));
    }
  }
  return positions.size;
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]
  );
}

function offendersIn(files: string[]): { offenders: string[]; seen: Map<string, number> } {
  const offenders: string[] = [];
  const seen = new Map<string, number>();
  for (const file of files) {
    const count = countAny(readFileSync(file, 'utf8'));
    if (count === 0) continue;
    const norm = file.replace(/\\/g, '/');
    seen.set(norm, count);
    const allowed = ALLOWED.find((a) => a.file === norm);
    if (!allowed) offenders.push(`${norm}: ${count} any occurrence(s)`);
    else if (count !== allowed.max) offenders.push(`${norm}: found ${count}, allowlist expects exactly ${allowed.max} (${allowed.reason})`);
  }
  for (const a of ALLOWED) {
    if (!seen.has(a.file)) offenders.push(`${a.file}: stale allowlist entry - remove it`);
  }
  return { offenders, seen };
}

test('0056 scanner detects type-level any but not comments or member names', () => {
  assert.equal(countAny('const x: any = 1;'), 1);
  assert.equal(countAny('const y = value as any;'), 1);
  assert.equal(countAny('const z: Array<any> = [];'), 1);
  assert.equal(countAny('const w: any[] = [];'), 1);
  assert.equal(countAny('// const x: any = 1;'), 0);
  assert.equal(countAny('/* as any */ const ok = 1;'), 0);
  assert.equal(countAny('flags.any = true; if (flags.any) {}'), 0);
  assert.equal(countAny('const many = 1; const kept = many;'), 0);
});

test('0056/0076 no untyped any remains in src/studio or around the WASM loader', () => {
  const studio = walk('src/studio').filter((f) => /\.(ts|tsx)$/.test(f));
  assert.ok(studio.length > 100, 'expected the Studio module tree');
  const { offenders } = offendersIn([...studio, 'src/wasm/sim-core-loader.ts']);
  assert.deepEqual(offenders, [], 'replace any with strict interfaces:\n' + offenders.join('\n'));
});
