// SPDX-License-Identifier: MIT
/* Domain 2: the shipped ESLint configuration (0062/0065/0077).
 *
 * These tests run the real eslint.config.mjs through ESLint's Linter API, so a
 * regression in the config (rule downgraded to warn, TS block removed, ...)
 * fails here and not just in CI.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Linter } from 'eslint';
import eslintConfig from '../eslint.config.mjs';
import { assertNever, InvariantError } from '../src/studio/invariants.ts';

const linter = new Linter({ configType: 'flat' });
/* eslint.config.mjs is plain JS, so its inferred type is narrower than ESLint's
 * own Config type under exactOptionalPropertyTypes; the shapes match at runtime. */
const flatConfig = eslintConfig as unknown as Parameters<typeof linter.verify>[1];

function lint(code: string, filename: string): Array<{ ruleId: string | null; message: string }> {
  return linter.verify(code, flatConfig, filename).map((m) => ({ ruleId: m.ruleId, message: m.message }));
}

function rulesOf(ruleId: string, messages: Array<{ ruleId: string | null }>): number {
  return messages.filter((m) => m.ruleId === ruleId).length;
}

test('0062 exhaustive-deps is an error for every .tsx file', () => {
  const tsxBlock = eslintConfig.find(
    (block: { files?: string[]; rules?: Record<string, unknown> }) =>
      Array.isArray(block.files) && block.files.includes('src/**/*.tsx')
  ) as { rules?: Record<string, unknown> } | undefined;
  assert.ok(tsxBlock, 'eslint.config.mjs must configure src/**/*.tsx');
  assert.equal(tsxBlock.rules?.['react-hooks/exhaustive-deps'], 'error');

  const messages = lint(
    "import { useEffect } from 'react';\n" +
      'export function Probe({ value }: { value: number }) {\n' +
      '  useEffect(() => { console.log(value); }, []);\n' +
      '  return null;\n' +
      '}\n',
    'src/studio/probe.tsx'
  );
  assert.equal(rulesOf('react-hooks/exhaustive-deps', messages), 1, JSON.stringify(messages));
});

test('0065 raw console.log is banned in production modules but warn/error stay allowed', () => {
  assert.equal(rulesOf('no-console', lint("console.log('debug');\n", 'src/studio/probe.ts')), 1);
  assert.equal(rulesOf('no-console', lint("console.info('debug');\n", 'src/studio/probe.ts')), 1);
  assert.equal(rulesOf('no-console', lint("console.warn('careful');\nconsole.error('boom');\n", 'src/studio/probe.ts')), 0);
});

test('0077 kernel rule flags argument mutation and accepts non-mutating calls', () => {
  const mutated = [
    'export function f(p: { x: number }): void { p.x = 1; }',
    'export function g(items: number[]): void { items.sort(); }',
    'export function h(target: Record<string, number>): void { Object.assign(target, { a: 1 }); }',
    'export function k(a: number[]): void { a.forEach((n) => { n.toFixed(); }); a.pop(); }'
  ];
  for (const code of mutated) {
    const messages = lint(code + '\n', 'src/studio/sim-probe.ts');
    assert.equal(rulesOf('schemarick/no-param-mutation', messages), 1, code + ' -> ' + JSON.stringify(messages));
  }
  const clean = [
    'export function f(e: { preventDefault(): void }): void { e.preventDefault(); }',
    'export function g(items: readonly number[]): number[] { return [...items].sort(); }',
    'export function h(p: { x: number }): { x: number } { return { ...p, x: 2 }; }'
  ];
  for (const code of clean) {
    assert.equal(rulesOf('schemarick/no-param-mutation', lint(code + '\n', 'src/studio/sim-probe.ts')), 0, code);
  }
});

test('0059 exhaustive switches over discriminated unions are enforced', () => {
  const nonExhaustive = 'export function f(kind: "a" | "b"): number { switch (kind) { case "a": return 1; case "b": return 2; } return 0; }\n';
  assert.equal(rulesOf('schemarick/switch-exhaustiveness', lint(nonExhaustive, 'src/studio/sim-probe.ts')), 1);
  const fallback = 'export function f(kind: "a"): number { switch (kind) { case "a": return 1; default: return 0; } }\n';
  assert.equal(rulesOf('schemarick/switch-exhaustiveness', lint(fallback, 'src/studio/sim-probe.ts')), 1);
  const exhaustive = 'import { assertNever } from "./invariants.ts";\nexport function f(kind: "a"): number { switch (kind) { case "a": return 1; default: return assertNever(kind); } }\n';
  assert.equal(rulesOf('schemarick/switch-exhaustiveness', lint(exhaustive, 'src/studio/sim-probe.ts')), 0);
  /* Switches on non-union values (lengths, counts) are not discriminated unions. */
  const numeric = 'export function f(items: string[]): number { for (const item of items) { switch (item.length) { case 1: return 1; } } return 0; }\n';
  assert.equal(rulesOf('schemarick/switch-exhaustiveness', lint(numeric, 'src/studio/sim-probe.ts')), 0);
});

test('0059 assertNever throws a typed invariant error', () => {
  assert.throws(() => assertNever('bogus' as never, 'Unknown variant'), (error: unknown) =>
    error instanceof InvariantError && /Unknown variant: "bogus"/.test(error.message));
});

/* ---------- 0063: promise-safety rules ---------- */

test('0063 promise-safety rules are enabled as errors for every TS/TSX source block', () => {
  const blocks = eslintConfig.filter(
    (block: { files?: string[]; rules?: Record<string, unknown> }) =>
      Array.isArray(block.files) &&
      (block.files.includes('src/**/*.ts') || block.files.includes('src/**/*.tsx')) &&
      block.rules?.['schemarick/no-floating-promises'] === 'error'
  ) as Array<{ rules?: Record<string, unknown> }>;
  assert.equal(blocks.length, 2, 'both src/**/*.ts and src/**/*.tsx must enable the promise rules');
  for (const block of blocks) assert.equal(block.rules?.['schemarick/no-misused-promises'], 'error');
});

test('0063 no-floating-promises flags unhandled async calls and accepts void/await/return', () => {
  const flagged = [
    'export async function load(): Promise<number> { return 1; }\nexport function f(): void { load(); }\n',
    "export function f(): void { fetch('/api/state'); }\n",
    "export async function f(p: Promise<number>): Promise<void> { p.then((v) => console.log(v)); }\n"
  ];
  for (const code of flagged) {
    const messages = lint(code, 'src/studio/promise-probe.ts');
    assert.equal(rulesOf('schemarick/no-floating-promises', messages), 1, code + ' -> ' + JSON.stringify(messages));
  }
  const allowed = [
    'export async function load(): Promise<number> { return 1; }\nexport function f(): void { void load(); }\n',
    'export async function load(): Promise<number> { return 1; }\nexport async function f(): Promise<number> { return await load(); }\n',
    'export async function load(): Promise<number> { return 1; }\nexport function f(): Promise<number> { return load(); }\n',
    'export async function f(p: Promise<number>): Promise<void> { void p.then((v) => console.log(v)); }\n'
  ];
  for (const code of allowed) {
    assert.equal(rulesOf('schemarick/no-floating-promises', lint(code, 'src/studio/promise-probe.ts')), 0, code);
  }
});

test('0063 no-misused-promises flags promises in conditions and async callbacks', () => {
  const flagged = [
    'export async function load(): Promise<number> { return 1; }\nexport function f(): number { if (load()) return 1; return 0; }\n',
    "export function f(): void { fetch('/api') && console.log('ok'); }\n",
    'export async function load(): Promise<void> {}\nexport function f(items: number[]): void { items.forEach(async () => { await load(); }); }\n',
    'export async function load(): Promise<void> {}\nexport function f(): void { setTimeout(async () => { await load(); }, 10); }\n',
    'export async function load(): Promise<void> {}\nexport function f(): void { new Promise(async (resolve) => { await load(); resolve(1); }); }\n'
  ];
  for (const code of flagged) {
    const messages = lint(code, 'src/studio/promise-probe.ts');
    assert.equal(rulesOf('schemarick/no-misused-promises', messages), 1, code + ' -> ' + JSON.stringify(messages));
  }
  const allowed = [
    'export async function load(): Promise<number> { return 1; }\nexport async function f(): Promise<number> { if (await load()) return 1; return 0; }\n',
    'export function f(items: number[]): void { items.forEach((item) => console.log(item)); }\n'
  ];
  for (const code of allowed) {
    assert.equal(rulesOf('schemarick/no-misused-promises', lint(code, 'src/studio/promise-probe.ts')), 0, code);
  }
});
