/* Domain 13 fuzz tests (0643): malformed C++/INO must never crash the compiler/lint pipeline. */
import test from 'node:test';
import assert from 'node:assert/strict';

import { analyzeSketchSource, parseCompilerDiagnostics, offsetToLineColumn } from '../src/studio/compiler-runtime.ts';
import { locateCppDiagnostic } from '../src/studio/compiler-cpp-extras.ts';
import { lintSketchSource, IncrementalLintCache, applyLintFixGuarded } from '../src/studio/lint-helper.ts';
import { formatBraceCode } from '../src/studio/ide-helpers.ts';
import {
  decodeCanFrames, decodeI2cFrame, decodeSpiFrame, decodeUartBytes, estimateUartBaud,
  decodeOneWireBytes, decodeI2sSamples, decodeSwdTransactions
} from '../src/studio/protocol-decoders.ts';
import type { LintIssue } from '../src/types/schemarick.d.ts';

/** Deterministic xorshift PRNG - every fuzz run is reproducible. */
function makeRng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

const CPP_TOKENS = [
  'void setup() {', 'void loop() {', '}', '{', '(', ')', '[', ']', ';', ',', '#include <Wire.h>', '#define X {',
  '#if defined(X)', '#endif', 'int x = ', 'const char *s = "', '"', "'", "'a'", '/*', '*/', '// comment {',
  'template<typename T>', 'class Foo : public Bar {', 'std::vector<int> v;', 'x => y', '\\', '\r\n', '\n', '\r', '\t',
  'é', '日本', '\u0000', '\u001b[31m', 'return', 'if (x) {', 'else {', 'for(;;){}', '0x', '1.2.3', '@@@', '```'
];

function randomCppSource(rng: () => number, maxTokens = 60): string {
  const count = 1 + Math.floor(rng() * maxTokens);
  let out = '';
  for (let i = 0; i < count; i++) out += CPP_TOKENS[Math.floor(rng() * CPP_TOKENS.length)];
  return out;
}

function randomBoolArray(rng: () => number, maxLen = 400): boolean[] {
  const len = Math.floor(rng() * maxLen);
  return Array.from({ length: len }, () => rng() > 0.5);
}

test('0643 fuzz: analyzeSketchSource and formatBraceCode survive malformed C++/INO', () => {
  const rng = makeRng(0xd13);
  for (let i = 0; i < 250; i++) {
    const source = randomCppSource(rng);
    let analysis: ReturnType<typeof analyzeSketchSource> | undefined;
    assert.doesNotThrow(() => { analysis = analyzeSketchSource(source); });
    assert.ok(analysis);
    assert.ok(analysis.lineCount >= 1);
    assert.ok(analysis.diagnostics.length <= source.length + 1);
    for (const d of analysis.diagnostics) {
      assert.ok(d.line >= 1 && d.column >= 1);
      assert.ok(['ERROR', 'WARNING', 'INFO'].includes(d.severity));
    }
    let formatted = '';
    assert.doesNotThrow(() => { formatted = formatBraceCode(source); });
    assert.equal(formatted.split('\n').length, source.split(/\r?\n/).length, 'formatting never adds or drops lines');
    assert.doesNotThrow(() => offsetToLineColumn(source, Math.floor(rng() * source.length)));
  }
});

test('0643 fuzz: lintSketchSource and applyLintFixGuarded stay bounded and safe', () => {
  const rng = makeRng(0xbeef);
  const fixTypes: Array<LintIssue['fix']> = [
    undefined,
    { type: 'pinMode', pin: '13' },
    { type: 'pinMode', pin: '13); evil(' },
    { type: 'serialBegin' },
    { type: 'addDelay' },
    { type: 'removeLines', startLine: Number.NaN, endLine: 4 },
    { type: 'removeLines', startLine: -3, endLine: 99 },
    { type: 'removeLines', startLine: 1, endLine: 1 }
  ];
  for (let i = 0; i < 250; i++) {
    const source = randomCppSource(rng);
    let issues: LintIssue[] = [];
    assert.doesNotThrow(() => { issues = lintSketchSource(source); });
    assert.ok(issues.length <= 200);
    for (const issue of issues) {
      assert.ok(issue.line >= 1 && issue.col >= 1);
      assert.ok(issue.kind === 'error' || issue.kind === 'warn');
    }
    const fixType = fixTypes[Math.floor(rng() * fixTypes.length)];
    const fakeIssue: LintIssue = {
      line: Math.floor(rng() * 20) - 5,
      col: Math.floor(rng() * 20) - 5,
      kind: rng() > 0.5 ? 'error' : 'warn',
      message: 'fuzz',
      ...(fixType !== undefined ? { fix: fixType } : {})
    };
    const holder: { fixed: ReturnType<typeof applyLintFixGuarded> } = { fixed: null };
    assert.doesNotThrow(() => { holder.fixed = applyLintFixGuarded(source, fakeIssue); });
    if (holder.fixed) assert.equal(typeof holder.fixed.code, 'string');
  }
});

test('0643 fuzz: incremental linting over random multi-file projects', () => {
  const rng = makeRng(0x51ce);
  const cache = new IncrementalLintCache();
  for (let round = 0; round < 20; round++) {
    const files: Record<string, string> = {};
    const count = 1 + Math.floor(rng() * 5);
    for (let f = 0; f < count; f++) files[`f${f}.ino`] = randomCppSource(rng, 20);
    let result;
    assert.doesNotThrow(() => { result = cache.lintProject(files); });
    assert.equal(result!.stats.files, count);
    assert.equal(result!.stats.parsed + result!.stats.cached, count);
  }
});

test('0643 fuzz: compiler diagnostic parsing and excerpt mapping tolerate garbage', () => {
  const rng = makeRng(0xdead);
  const garbageLines = ['', 'error:', 'warning: x', ':::', 'a:1:2: error: nested', 'C:\\x y\\z.ino:9:1: warning: win', '\u001b[31mred', 'note: ok', '0:0:0: info: zero'];
  for (let i = 0; i < 120; i++) {
    const text = Array.from({ length: 1 + Math.floor(rng() * 12) }, () => garbageLines[Math.floor(rng() * garbageLines.length)] + (rng() > 0.5 ? ' boom' : '')).join('\n');
    let diags;
    assert.doesNotThrow(() => { diags = parseCompilerDiagnostics(text); });
    for (const d of diags!) {
      assert.ok(d.line >= 1 && d.column >= 1 && d.endColumn >= d.column);
      if (d.jump) assert.equal(d.jump.line, d.line);
    }
    const source = randomCppSource(rng, 30);
    const raw = garbageLines[Math.floor(rng() * garbageLines.length)] ?? '';
    let excerpt = null as ReturnType<typeof locateCppDiagnostic>;
    assert.doesNotThrow(() => { excerpt = locateCppDiagnostic(raw, source); });
    if (excerpt) {
      const lineText = source.split(/\r?\n/)[Math.min(source.split(/\r?\n/).length - 1, excerpt.line - 1)] ?? '';
      assert.ok(excerpt.column >= 1 && excerpt.column <= lineText.length + 1);
      assert.equal(excerpt.caret.trimStart().startsWith('^'), true);
    }
  }
});

test('0643 fuzz: protocol decoders never throw and stay bounded on random captures', () => {
  const rng = makeRng(0xca11);
  for (let i = 0; i < 120; i++) {
    const a = randomBoolArray(rng);
    const b = randomBoolArray(rng);
    const c = randomBoolArray(rng);
    const d = randomBoolArray(rng);
    assert.doesNotThrow(() => decodeI2cFrame(a, b));
    assert.doesNotThrow(() => decodeSpiFrame(a, b, c, d));
    assert.doesNotThrow(() => decodeUartBytes(a, 1 + Math.floor(rng() * 1_000_000), 1 + Math.floor(rng() * 1_000_000), { dataBits: 8, parity: rng() > 0.5 ? 'even' : 'none', stopBits: rng() > 0.5 ? 2 : 1 }));
    assert.doesNotThrow(() => estimateUartBaud(a, 1 + Math.floor(rng() * 100_000)));
    assert.doesNotThrow(() => decodeOneWireBytes(a.map((v) => (v ? 800 : Math.floor(rng() * 100)))));
    assert.doesNotThrow(() => decodeI2sSamples(a, b, c, { bitsPerSample: rng() > 0.5 ? 16 : 24 }));
    assert.doesNotThrow(() => decodeSwdTransactions(a, b));
    let frames;
    assert.doesNotThrow(() => { frames = decodeCanFrames(a); });
    assert.ok(frames!.length <= a.length);
    for (const frame of frames!) {
      assert.ok(frame.id >= 0 && frame.id <= 0x1fffffff);
      assert.ok(frame.data.length <= 8);
      assert.ok(frame.data.every((byte: number) => byte >= 0 && byte <= 255));
      assert.ok(frame.startBit >= 0 && frame.endBit >= frame.startBit);
    }
  }
});
