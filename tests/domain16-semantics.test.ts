/* Domain 16 semantics: 0762 (no clickable div/span without keyboard semantics),
 * 0756 (state never by color alone), 0780 (explain links on ERC/DRC/thermal/SI). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { explainFinding, findingTone } from '../src/studio/a11y-diagnostics.ts';
import { STATUS_STYLES } from '../src/studio/a11y-palette.ts';
import { renderBananaPlugCableSvg } from '../src/studio/batch1-eda-extras.ts';

const root = new URL('../src', import.meta.url);

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(new URL(dir + '/', root))) {
    if (entry.startsWith('.')) continue; // generated/vendored scratch dirs are not app sources
    const rel = dir + '/' + entry;
    if (statSync(new URL(rel, root)).isDirectory()) walk(rel, out);
    else if (/\.tsx$/.test(entry)) out.push(rel);
  }
  return out;
}

interface Tag {
  text: string;
  line: number;
}

/** Extract opening JSX tags for a tag name, balancing braces and quotes. */
function openingTags(source: string, name: string): Tag[] {
  const out: Tag[] = [];
  let i = 0;
  while ((i = source.indexOf('<' + name, i)) !== -1) {
    let j = i + name.length + 1;
    if (!/[\s/>]/.test(source[j] ?? '')) { i = j; continue; }
    let depth = 0;
    let quote: string | null = null;
    for (; j < source.length; j++) {
      const ch = source[j];
      if (quote) { if (ch === quote && source[j - 1] !== '\\') quote = null; continue; }
      if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
      if (ch === '{') depth += 1;
      else if (ch === '}') depth = Math.max(0, depth - 1);
      else if (ch === '>' && depth === 0) break;
    }
    out.push({ text: source.slice(i, j + 1), line: source.slice(0, i).split('\n').length });
    i = j + 1;
  }
  return out;
}

/* 0762 ------------------------------------------------------------------ */

test('0762: clickable div/span elements carry keyboard semantics or are justified', () => {
  const offenders: string[] = [];
  for (const file of walk('.')) {
    const source = readFileSync(new URL(file.slice(2), root), 'utf8');
    for (const name of ['div', 'span']) {
      for (const tag of openingTags(source, name)) {
        if (!/\bonClick=/.test(tag.text)) continue;
        const hasKeyboard = /\b(role=|tabIndex=|onKeyDown=)/.test(tag.text);
        const hiddenPointerOnly = /\baria-hidden="true"/.test(tag.text);
        /* Backdrop dismiss: the click only closes an overlay that also has a real close button. */
        const backdrop = /lib-view-overlay|palette-back|pinout-lightbox/.test(tag.text)
          || (/onClick=\{onClose\}/.test(tag.text) && /position: 'fixed'/.test(tag.text) && /inset: 0/.test(tag.text));
        /* Container click only stops propagation from its children. */
        const stopOnly = /onClick=\{[^}]*stopPropagation/.test(tag.text) && !/onClick=\{[^}]*set[A-Z]/.test(tag.text);
        if (!hasKeyboard && !hiddenPointerOnly && !backdrop && !stopOnly) offenders.push(`${file}:${tag.line}: ${tag.text.replace(/\s+/g, ' ').slice(0, 120)}`);
      }
    }
  }
  assert.deepEqual(offenders, []);
});

test('0762: the breakpoint gutter is hidden from AT and has an F9 keyboard path', () => {
  const studio = readFileSync(new URL('../src/Studio.tsx', import.meta.url), 'utf8');
  assert.match(studio, /<div className="sk-nums" aria-hidden="true">/);
  assert.match(studio, /e\.key === 'F9'[\s\S]{0,120}toggleBreakpoint/);
});

test('0762: no positive tabIndex traps focus order', () => {
  const offenders: string[] = [];
  for (const file of walk('.')) {
    const source = readFileSync(new URL(file.slice(2), root), 'utf8');
    const matches = source.match(/tabIndex=\{?[1-9]/g) ?? [];
    for (const m of matches) offenders.push(`${file}: ${m}`);
  }
  assert.deepEqual(offenders, []);
});

/* 0756 ------------------------------------------------------------------ */

test('0756: status tones always carry a label, icon and distinct shape', () => {
  const shapes = new Set<string>();
  for (const [tone, style] of Object.entries(STATUS_STYLES)) {
    assert.equal(style.tone, tone);
    assert.ok(style.label.length > 0, tone);
    assert.ok(style.icon.length > 0, tone);
    shapes.add(style.shape);
  }
  assert.equal(shapes.size, Object.keys(STATUS_STYLES).length);
});

test('0756: banana plug polarity is drawn with a glyph and a title, not just color', () => {
  const pos = renderBananaPlugCableSvg(0, 0, 100, 40, 'pos');
  const neg = renderBananaPlugCableSvg(0, 0, 100, 40, 'neg');
  const earth = renderBananaPlugCableSvg(0, 0, 100, 40, 'earth');
  for (const [svg, label, glyph] of [[pos, 'positive', '+'], [neg, 'negative', '−'], [earth, 'earth', '⏚']] as const) {
    assert.match(svg, new RegExp(`data-polarity="${label === 'positive' ? 'pos' : label === 'negative' ? 'neg' : 'earth'}"`));
    assert.match(svg, new RegExp(`<title>${label} banana plug cable</title>`));
    assert.ok(svg.includes(`>${glyph}</text>`), label);
  }
  assert.notEqual(pos, neg);
});

test('0756: diagnostic panels render text labels beside their colors', () => {
  const inspector = readFileSync(new URL('../src/studio/SchematicInspectorPanel.tsx', import.meta.url), 'utf8');
  assert.match(inspector, /Errors \{severity\.error\}/);
  assert.match(inspector, /Warnings \{severity\.warning\}/);
  assert.match(inspector, /Info \{severity\.info\}/);
  assert.match(inspector, /<Icon name=\{tone\.icon\}/);
  assert.match(inspector, /\{f\.message\}/);
  const designManager = readFileSync(new URL('../src/studio/DesignManagerPanel.tsx', import.meta.url), 'utf8');
  assert.match(designManager, /\[\{f\.source\.toUpperCase\(\)\}\] \{f\.message\}/);
  assert.match(designManager, /✓ Zero violations/);
  const thermal = readFileSync(new URL('../src/studio/IndustrialConsole.tsx', import.meta.url), 'utf8');
  assert.match(thermal, /\{t\.status\}/, 'thermal status is printed as text');
});

/* 0780 ------------------------------------------------------------------ */

const DIAGNOSTIC_SAMPLES = [
  { source: 'erc', message: 'Pin U1.GPIO4 is floating', expected: 'floating-pin' },
  { source: 'erc', message: 'Net N3 has no driver', expected: 'driver-conflict' },
  { source: 'erc', message: 'Net short between VCC and GND', expected: 'short' },
  { source: 'drc', message: 'Clearance 0.12mm < minimum 0.2mm', expected: 'clearance' },
  { source: 'drc', message: 'Solder mask expansion too small', expected: 'solder-mask' },
  { source: 'thermal', message: 'Junction temperature above thermal limit', expected: 'thermal' },
  { source: 'si', message: 'Impedance mismatch causes reflections', expected: 'signal-integrity' },
  { source: 'pcb', message: 'Power rail VCC is undriven', expected: 'driver-conflict' }
];

test('0780: ERC, DRC, thermal and SI findings each map to a specific explanation', () => {
  const ids = new Set<string>();
  for (const sample of DIAGNOSTIC_SAMPLES) {
    const info = explainFinding(sample);
    assert.equal(info.ruleId, sample.expected, sample.message);
    assert.ok(info.title.length > 0);
    assert.ok(info.explanation.length > 30, sample.message);
    assert.ok(info.remediation.length > 20, sample.message);
    assert.notEqual(info.explanation, 'undefined');
    assert.notEqual(info.remediation, 'undefined');
    ids.add(`${sample.expected}:${info.title}`);
  }
  assert.ok(ids.size >= 5);
  const fallback = explainFinding({ message: 'something entirely unexpected' });
  assert.equal(fallback.ruleId, 'general');
  assert.ok(fallback.remediation.length > 0);
  assert.equal(findingTone({ kind: 'error', message: 'x' }), 'error');
  assert.equal(findingTone({ kind: 'pass', message: 'x' }), 'pass');
});

test('0780: ERC and DRC panels expose the explanation and the fix inline', () => {
  const inspector = readFileSync(new URL('../src/studio/SchematicInspectorPanel.tsx', import.meta.url), 'utf8');
  assert.match(inspector, /<details/);
  assert.match(inspector, /<summary[^>]*>\{STUDIO_MESSAGES\['inspector\.explain'\]\} this rule<\/summary>/);
  assert.match(inspector, /\{info\.explanation\}/);
  assert.match(inspector, /\{info\.remediation\}/);
  const designManager = readFileSync(new URL('../src/studio/DesignManagerPanel.tsx', import.meta.url), 'utf8');
  assert.match(designManager, /const info = explainFinding\(f\)/);
  assert.match(designManager, /\{info\.explanation\}<br \/><b>Fix:<\/b> \{info\.remediation\}/);
  const industrial = readFileSync(new URL('../src/studio/IndustrialConsole.tsx', import.meta.url), 'utf8');
  assert.match(industrial, /function ExplainNote\(\{ info, onClose \}/);
  assert.match(industrial, /const info = explainFinding\(\{ kind: part\.status/);
  assert.match(industrial, /Explain \{label\}/);
  assert.match(industrial, /<strong>Fix:<\/strong> \{info\.remediation\}/);
});
