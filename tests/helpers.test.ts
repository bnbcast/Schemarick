import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampPanelWidth,
  codeHTML,
  copyTextToClipboard,
  csvCell,
  hashStr,
  labelFontSize,
  mixNum,
  paramsKey,
  parseEngValue,
  quantizeStateKey,
  resizePanelWidthByKey,
  stableStringify,
  studioLayers,
  sweepAxis,
  sweepRow
} from '../src/studio/helpers.ts';
import { resolveInitialTheme } from '../src/studio/ide-polish.ts';
import { normalizeAngleDeg, screenToMathAngleDeg, mathToScreenAngleDeg, windingFromSignedArea, arcSweepDeg } from '../src/studio/coordinate-conventions.ts';

test('stableStringify sorts object keys recursively but preserves array order', () => {
  const a = { z: 1, a: { d: 4, c: 3 }, list: [3, 1, 2] };
  const b = { list: [3, 1, 2], a: { c: 3, d: 4 }, z: 1 };
  assert.equal(stableStringify(a), '{"a":{"c":3,"d":4},"list":[3,1,2],"z":1}');
  assert.equal(stableStringify(a), stableStringify(b));
});

test('stableStringify matches JSON semantics for undefined, NaN and Infinity', () => {
  assert.equal(stableStringify({ a: undefined, b: NaN, c: Infinity, d: -Infinity }), '{"b":null,"c":null,"d":null}');
  assert.equal(stableStringify([undefined, NaN]), '[null,null]');
});

test('stableStringify rejects circular structures and BigInt instead of hanging', () => {
  const cyclic: Record<string, unknown> = { a: 1 };
  cyclic.self = cyclic;
  assert.throws(() => stableStringify(cyclic), /circular/i);
  assert.throws(() => stableStringify({ n: 10n }), /BigInt/);
});

test('parseEngValue keeps the SI case distinction: M is mega, m is milli', () => {
  assert.equal(parseEngValue('1M'), 1e6);
  assert.equal(parseEngValue('4M7'), 4.7e6);
  assert.equal(parseEngValue('1m'), 1e-3);
  assert.equal(parseEngValue('2m2'), 2.2e-3);
  // Legacy ohms field keeps its historical "m means mega" behavior.
  assert.equal(parseEngValue('4m7', { id: 'ohms' }), 4.7e6);
  assert.ok(Math.abs((parseEngValue('100uF') as number) - 100e-6) < 1e-15);
  assert.equal(parseEngValue('2k2'), 2200);
  assert.equal(parseEngValue(null), null);
  assert.equal(parseEngValue('   '), null);
  assert.equal(parseEngValue('12.5 Hz!'), 12.5);
  assert.equal(parseEngValue('not-a-number'), null);
  assert.equal(parseEngValue('...'), null);
  assert.ok(Math.abs((parseEngValue('10n') as number) - 10e-9) < 1e-18);
  assert.ok(Math.abs((parseEngValue('100p') as number) - 100e-12) < 1e-21);
  assert.equal(parseEngValue('2G'), 2e9);
});

test('codeHTML highlights comments, preprocessor, strings, numbers, keywords, constants and functions', () => {
  const html = codeHTML('#include <a.h>\n// note\nconst char* s = "hi"; int x = 42; digitalWrite(LED_BUILTIN, HIGH);');
  for (const cls of ['pp', 'cm', 'kw', 'str', 'num', 'fn', 'const']) {
    assert.ok(html.includes(`<span class="${cls}">`), `expected token class ${cls}`);
  }
});

test('coordinate conventions: frame conversion, winding and arc sweep', () => {
  assert.equal(normalizeAngleDeg(-90), 270);
  assert.equal(normalizeAngleDeg(450), 90);
  assert.equal(normalizeAngleDeg(180, 180), 0);
  assert.equal(normalizeAngleDeg(Number.NaN), 0);
  // Y-down screen angle 30° is Y-up math angle -30° (330°) and back.
  assert.equal(screenToMathAngleDeg(30), 330);
  assert.equal(mathToScreenAngleDeg(330), 30);
  // Shoelace sign means opposite windings in the two frames.
  assert.equal(windingFromSignedArea(4, 'up'), 'ccw');
  assert.equal(windingFromSignedArea(4, 'down'), 'cw');
  assert.equal(windingFromSignedArea(0), 'degenerate');
  // Arc sweeps: CCW 350→10 = 20°, CW 350→10 = -340°.
  assert.equal(arcSweepDeg(350, 10, 'ccw'), 20);
  assert.equal(arcSweepDeg(350, 10, 'cw'), -340);
  assert.equal(arcSweepDeg(10, 10, 'ccw'), 360);
});

test('resolveInitialTheme honors a saved choice over the OS scheme and defaults to it', () => {
  assert.equal(resolveInitialTheme('light', true), 'light');
  assert.equal(resolveInitialTheme('dark', false), 'dark');
  assert.equal(resolveInitialTheme(null, true), 'dark');
  assert.equal(resolveInitialTheme(null, false), 'light');
  assert.equal(resolveInitialTheme('bogus', false), 'light');
});

test('parseEngValue handles SI prefixes, empty/invalid inputs and fallback float parsing', () => {
  assert.equal(parseEngValue(null), null);
  assert.equal(parseEngValue('   '), null);
  assert.equal(parseEngValue('abc'), null);
  assert.equal(parseEngValue('.'), null);
  assert.equal(parseEngValue('12.5e+2'), 1250);
  assert.equal(parseEngValue('4700Ω'), 4700);
  assert.ok(Math.abs((parseEngValue('10nF') as number) - 10e-9) < 1e-18);
  assert.ok(Math.abs((parseEngValue('22pF') as number) - 22e-12) < 1e-21);
  assert.equal(parseEngValue('2G'), 2e9);
  assert.ok(Math.abs((parseEngValue('100µF') as number) - 100e-6) < 1e-15);
});

test('csvCell, codeHTML, labelFontSize, mixNum, hashStr and studioLayers cover formatting and caching branches', () => {
  assert.equal(csvCell('plain'), 'plain');
  assert.equal(csvCell('a,b'), '"a,b"');

  const html = codeHTML('// cmt\n/* blk */\n#define X 1\nint main() { const char *s = "hi"; int n = 0x10; digitalWrite(LED_BUILTIN, HIGH); return n; }');
  assert.match(html, /class="cm"/);
  assert.match(html, /class="pp"/);
  assert.match(html, /class="kw"/);
  assert.match(html, /class="str"/);
  assert.match(html, /class="num"/);
  assert.match(html, /class="fn"/);
  assert.match(html, /class="const"/);

  assert.equal(labelFontSize(null), 12);
  assert.equal(labelFontSize(0), 12);
  assert.equal(labelFontSize(10), 6.5);
  assert.equal(labelFontSize(0.1), 30);

  assert.equal(typeof mixNum(5, 7), 'number');
  assert.equal(hashStr(null, 17), 17);
  assert.notEqual(hashStr('abc', 17), 17);

  let queries = 0;
  const fakeSvg = {
    querySelector(sel: string) {
      queries++;
      return { id: sel } as unknown as Element;
    }
  } as unknown as SVGSVGElement;
  const first = studioLayers(fakeSvg);
  const second = studioLayers(fakeSvg);
  assert.equal(first, second);
  assert.equal(queries, 5);
});

test('quantizeStateKey and paramsKey serialize primitives, arrays, objects and skipped keys', () => {
  assert.equal(quantizeStateKey(null), '');
  const q = quantizeStateKey({
    simMs: 123,
    a0v: 2.5,
    angle: 45.4,
    v: 0.123,
    big: 12.6,
    on: true,
    label: 'ok',
    empty: null,
    arr: [1, { nested: true }],
    obj: { a: 1, b: 2 }
  });
  assert.ok(!q.includes('simMs'));
  assert.ok(!q.includes('a0v'));
  assert.ok(q.includes('angle=45'));
  assert.ok(q.includes('big=13'));
  assert.ok(q.includes('arr=[2:1~?]'));
  assert.ok(q.includes('obj={n:2}'));

  assert.equal(paramsKey(undefined), '');
  const pk = paramsKey({
    sketchSource: 'void setup(){}',
    files: { 'a.h': 'x', 'b.h': 'y' },
    ohms: 1000,
    meta: { k: 1 }
  });
  assert.ok(pk.includes('sketchSource#14,'));
  assert.ok(pk.includes('files#2,'));
  assert.ok(pk.includes('ohms=1000,'));
  assert.ok(pk.includes('meta={"k":1},'));
  const pkNonStd = paramsKey({ sketchSource: 42, files: 'none' });
  assert.ok(pkNonStd.includes('sketchSource#0,'));
  assert.ok(pkNonStd.includes('files#0,'));
});

test('sweepAxis and sweepRow spread overlapping positions cleanly', () => {
  assert.deepEqual(sweepAxis([5], 10), [5]);
  const collapsed = sweepAxis([10, 10, 10], 10);
  assert.ok((collapsed[1] as number) - (collapsed[0] as number) >= 10);
  assert.ok((collapsed[2] as number) - (collapsed[1] as number) >= 10);
  const tight = sweepAxis([0, 2, 10], 8);
  assert.ok((tight[1] as number) - (tight[0] as number) >= 8);
  assert.ok((tight[2] as number) - (tight[1] as number) >= 8);

  assert.deepEqual(sweepRow([5], [2], 4), [5]);
  const row = sweepRow([0, 2, 4], [5, 5, 5], 2);
  assert.ok((row[1] as number) - (row[0] as number) >= 12);
  assert.ok((row[2] as number) - (row[1] as number) >= 12);
});

test('copyTextToClipboard, clampPanelWidth and resizePanelWidthByKey handle all fallback and key branches', async () => {
  assert.equal(await copyTextToClipboard('hi', { writeText: async () => {} }), 'clipboard');

  let removed = false;
  const makeTa = () => ({
    value: '',
    style: { position: '', left: '', top: '', opacity: '' },
    setAttribute() {},
    select() {},
    remove() { removed = true; }
  });
  assert.equal(
    await copyTextToClipboard('hi', {
      writeText: async () => { throw new Error('denied'); },
      execCommand: () => true,
      createTextarea: makeTa,
      appendToBody: () => {}
    }),
    'fallback'
  );
  assert.equal(removed, true);

  assert.equal(
    await copyTextToClipboard('hi', {
      writeText: async () => { throw new Error('denied'); },
      execCommand: () => false,
      createTextarea: makeTa,
      appendToBody: () => {}
    }),
    'failed'
  );

  let cleanedOnThrow = false;
  assert.equal(
    await copyTextToClipboard('hi', {
      execCommand: () => { throw new Error('boom'); },
      createTextarea: () => ({ ...makeTa(), remove() { cleanedOnThrow = true; } }),
      appendToBody: () => {}
    }),
    'failed'
  );
  assert.equal(cleanedOnThrow, true);
  assert.equal(await copyTextToClipboard('hi', {}), 'failed');

  assert.equal(clampPanelWidth(Number.NaN, 100, 300, 180), 180);
  assert.equal(clampPanelWidth(Number.NaN, Number.NaN, Number.NaN), 0);
  assert.equal(resizePanelWidthByKey(200, 'ArrowRight', { side: 'left', min: 100, max: 300 }), 210);
  assert.equal(resizePanelWidthByKey(200, 'ArrowLeft', { side: 'left', min: 100, max: 300 }), 190);
  assert.equal(resizePanelWidthByKey(200, 'ArrowRight', { side: 'right', min: 100, max: 300 }), 190);
  assert.equal(resizePanelWidthByKey(200, 'ArrowLeft', { side: 'right', min: 100, max: 300 }), 210);
  assert.equal(resizePanelWidthByKey(200, 'PageDown', { side: 'left', min: 100, max: 300 }), 250);
  assert.equal(resizePanelWidthByKey(200, 'PageUp', { side: 'left', min: 100, max: 300 }), 150);
  assert.equal(resizePanelWidthByKey(200, 'Home', { side: 'left', min: 100, max: 300 }), 100);
  assert.equal(resizePanelWidthByKey(200, 'End', { side: 'left', min: 100, max: 300 }), 300);
  assert.equal(resizePanelWidthByKey(200, 'Enter', { side: 'left', min: 100, max: 300 }), null);
});
