import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/* Static audit for 0752: every icon-only button in the two named toolbars must
 * carry both an aria-label and a title (tooltip). Heuristic JSX scan, no browser. */

interface ButtonBlock {
  open: string;
  body: string;
  line: number;
}

function extractButtons(source: string): ButtonBlock[] {
  const out: ButtonBlock[] = [];
  let i = 0;
  while ((i = source.indexOf('<button', i)) !== -1) {
    let j = i + '<button'.length;
    let depth = 0;
    let quote: string | null = null;
    for (; j < source.length; j++) {
      const ch = source[j];
      if (quote) {
        if (ch === quote && source[j - 1] !== '\\') quote = null;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
      if (ch === '{') depth += 1;
      else if (ch === '}') depth = Math.max(0, depth - 1);
      else if (ch === '>' && depth === 0) break;
    }
    const open = source.slice(i, j + 1);
    const close = source.indexOf('</button>', j);
    const body = close === -1 ? '' : source.slice(j + 1, close);
    out.push({ open, body, line: source.slice(0, i).split('\n').length });
    i = close === -1 ? j + 1 : close + '</button>'.length;
  }
  return out;
}

function isIconOnly(block: ButtonBlock): boolean {
  if (!/<(Icon|Ico|svg)\b/.test(block.body)) return false;
  const text = block.body.replace(/<[^>]*>/g, ' ').replace(/&[a-z]+;/gi, ' ');
  return !/[A-Za-z0-9]/.test(text);
}

for (const file of ['StudioToolbar.tsx', 'PcbTopMenuBar.tsx']) {
  test(`icon-only buttons in ${file} have aria-label and tooltip`, () => {
    const source = readFileSync(new URL(`../src/studio/${file}`, import.meta.url), 'utf8');
    const buttons = extractButtons(source);
    const iconOnly = buttons.filter(isIconOnly);
    assert.ok(iconOnly.length >= 5, `expected icon-only buttons, found ${iconOnly.length}`);
    const missing = iconOnly
      .filter((b) => !/\baria-label=/.test(b.open) || !/\btitle=/.test(b.open))
      .map((b) => `line ${b.line}: ${b.open.replace(/\s+/g, ' ').slice(0, 90)}`);
    assert.deepEqual(missing, []);
  });
}
