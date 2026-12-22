import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/* 0039: silent catch blocks are banned in the TypeScript codebase. Every
 * exception must be categorized and reported; the few unavoidable guards are
 * listed with a reason and an exact expected count (so stale entries fail). */

const EMPTY_CATCH = /catch\s*(?:\([^)]*\))?\s*\{\s*(?:\/\*[\s\S]*?\*\/\s*)?\}/g;

const ALLOWED: ReadonlyArray<{ file: string; max: number; reason: string }> = [
  { file: 'src/core/logic.ts', max: 1, reason: 'optional runtime feature probe in pure core logic' },
  { file: 'src/sw.ts', max: 1, reason: 'service worker runs standalone outside the Studio bundle; disturbed response.clone() is intentionally best-effort' },
  { file: 'src/studio/error-reporting.ts', max: 2, reason: 'guards for an unavailable console and a throwing sink - reporting must never throw' },
  { file: 'src/studio/errors.ts', max: 1, reason: 'a broken reporter must not mask the original error' },
  { file: 'src/wasm/sim-core-loader.ts', max: 1, reason: 'a broken log sink must not break the WASM loader (layering forbids importing the studio reporter)' }
];

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]
  );
}

function lineOf(text: string, index: number): number {
  return text.slice(0, index).split('\n').length;
}

test('0039 scanner detects empty and comment-only catch bodies', () => {
  const count = (code: string): number => [...code.matchAll(new RegExp(EMPTY_CATCH.source, 'g'))].length;
  assert.equal(count('try { a(); } catch {}'), 1);
  assert.equal(count('try { a(); } catch (e) {}'), 1);
  assert.equal(count('try { a(); } catch (e) { /* ignore */ }'), 1);
  assert.equal(count('try { a(); } catch (e) {\n  /* multi\n     line */\n}'), 1);
  assert.equal(count('try { a(); } catch (e) { report(e); }'), 0);
  assert.equal(count('try { a(); } catch (e) { /* note */ report(e); }'), 0);
});

test('0039 no silent catch blocks outside the documented allowlist', () => {
  const offenders: string[] = [];
  const seen = new Map<string, number>();
  for (const file of walk('src').filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => f.replace(/\\/g, '/'))) {
    const text = readFileSync(file, 'utf8');
    const hits = [...text.matchAll(new RegExp(EMPTY_CATCH.source, 'g'))];
    if (!hits.length) continue;
    seen.set(file, hits.length);
    const allowed = ALLOWED.find((a) => a.file === file);
    if (!allowed) {
      for (const h of hits) offenders.push(`${file}:${lineOf(text, h.index ?? 0)}`);
    } else if (hits.length !== allowed.max) {
      offenders.push(`${file}: found ${hits.length}, allowlist expects exactly ${allowed.max} (${allowed.reason})`);
    }
  }
  for (const a of ALLOWED) {
    if (!seen.has(a.file)) offenders.push(`${a.file}: stale allowlist entry (no empty catch left) - remove it`);
  }
  assert.deepEqual(offenders, [], 'silent catch blocks must report through reportCaughtError:\n' + offenders.join('\n'));
});
