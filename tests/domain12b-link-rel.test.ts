import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/* 0560: every link that opens a new tab must declare rel="noopener noreferrer"
 * so the opened page can never reach back through window.opener (reverse
 * tabnabbing) or leak the referrer. Scans JSX and generated HTML strings. */

const ANCHOR = /<a\b[^>]*>/g;

export function findUnsafeBlankLinks(file: string, text: string): string[] {
  const offenders: string[] = [];
  for (const match of text.matchAll(ANCHOR)) {
    const tag = match[0];
    if (!/target\s*=\s*["']_blank["']/.test(tag)) continue;
    const rel = /rel\s*=\s*["']([^"']*)["']/.exec(tag)?.[1] ?? '';
    const tokens = rel.split(/\s+/).filter(Boolean);
    if (!tokens.includes('noopener') || !tokens.includes('noreferrer')) {
      const line = text.slice(0, match.index ?? 0).split('\n').length;
      offenders.push(`${file}:${line} rel="${rel}"`);
    }
  }
  return offenders;
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]
  );
}

test('0560 scanner flags new-tab links missing noopener/noreferrer', () => {
  assert.deepEqual(findUnsafeBlankLinks('ok.tsx', '<a href="x" target="_blank" rel="noopener noreferrer">x</a>'), []);
  assert.deepEqual(findUnsafeBlankLinks('ok.tsx', '<a href="x" rel="noreferrer noopener" target="_blank">x</a>'), []);
  assert.equal(findUnsafeBlankLinks('bad.tsx', '<a href="x" target="_blank">x</a>').length, 1);
  assert.equal(findUnsafeBlankLinks('bad.tsx', '<a href="x" target="_blank" rel="noopener">x</a>').length, 1);
  assert.equal(findUnsafeBlankLinks('bad.tsx', '<a href="x" target="_blank" rel="noreferrer">x</a>').length, 1);
  assert.equal(findUnsafeBlankLinks('ok.tsx', '<a href="x">same tab</a>').length, 0);
});

test('0560 every target=_blank anchor in src declares noopener and noreferrer', () => {
  const offenders = walk('src')
    .filter((file) => /\.(ts|tsx|js|jsx)$/.test(file))
    .flatMap((file) => findUnsafeBlankLinks(file.replace(/\\/g, '/'), readFileSync(file, 'utf8')));
  assert.deepEqual(offenders, [], 'new-tab links must set rel="noopener noreferrer":\n' + offenders.join('\n'));
});
