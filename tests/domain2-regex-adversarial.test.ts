// SPDX-License-Identifier: MIT
/* Domain 2 (0095): adversarial regex / parser inputs for net classification and
 * string parsers. Every case must finish quickly (no catastrophic backtracking)
 * and return a well-formed value. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyNetName, DEFAULT_NET_CLASSES } from '../src/studio/industrial-engine.ts';
import { looksLikeCatastrophicRegex, validateSearchQuery } from '../src/studio/ide-extras.ts';
import { parseSpiceNumber } from '../src/studio/sim-devices.ts';
import { normalizePartNumber, parseTempRangeC, parseVoltageV } from '../src/studio/library-search.ts';

const TIME_LIMIT_MS = 500;

function assertFast(label: string, fn: () => void): void {
  const start = performance.now();
  fn();
  const elapsed = performance.now() - start;
  assert.ok(elapsed < TIME_LIMIT_MS, `${label} took ${elapsed.toFixed(1)} ms (limit ${TIME_LIMIT_MS} ms)`);
}

const ADVERSARIAL_NAMES = [
  'A'.repeat(100_000),
  'AC_'.repeat(20_000) + 'X',
  'VCC_' + 'A_'.repeat(50_000),
  'HV_' + '_'.repeat(100_000),
  'CLK_'.repeat(10_000) + '!',
  'USB_D_P_'.repeat(10_000),
  '('.repeat(50_000),
  '\\'.repeat(50_000),
  '\u0000\u0001\u0002 weird net',
  'GND'.repeat(30_000),
  'ADC' + '9'.repeat(50_000),
  'N'.repeat(1) + '3V3'.repeat(30_000)
];

test('0095 classifyNetName handles adversarial names without backtracking or throwing', () => {
  const knownIds = new Set(DEFAULT_NET_CLASSES.map((rule) => rule.id));
  for (const name of ADVERSARIAL_NAMES) {
    assertFast(`classifyNetName(${name.slice(0, 12)}…)`, () => {
      const rule = classifyNetName(name);
      assert.ok(knownIds.has(rule.id), `unexpected class ${rule.id}`);
    });
  }
});

test('0095 classifyNetName keeps its documented classifications', () => {
  assert.equal(classifyNetName('GND').id, 'power');
  assert.equal(classifyNetName('MAINS_L').id, 'high-voltage');
  assert.equal(classifyNetName('CLK').id, 'high-speed');
  assert.equal(classifyNetName('ADC0').id, 'analog');
  assert.equal(classifyNetName('USB_D+').id, 'diff-pair');
  assert.equal(classifyNetName('plain-signal').id, 'default');
});

test('0095 catastrophic-regex guard flags nested quantifiers and overlapping alternation', () => {
  for (const evil of ['(a+)+$', '(a|aa)*$', '(.*.*)*', '(.+)+', 'a'.repeat(600)]) {
    assert.equal(looksLikeCatastrophicRegex(evil), true, `should flag ${evil.slice(0, 20)}`);
  }
  for (const safe of ['', 'resistor', 'pin[0-9]+', '^N(3|5)V$', 'D\\+']) {
    assert.equal(looksLikeCatastrophicRegex(safe), false, `should allow ${safe}`);
  }
});

test('0095 search-query validation caps length and rejects evil regex quickly', () => {
  assert.equal(validateSearchQuery('x'.repeat(501)).ok, false);
  assertFast('validateSearchQuery evil regex', () => {
    assert.equal(validateSearchQuery('(a+)+$', { regex: true }).ok, false);
  });
  // As a literal string the same text is escaped and safe.
  assert.equal(validateSearchQuery('(a+)+$').ok, true);
});

test('0095 numeric and part parsers stay finite on adversarial input', () => {
  const spiceInputs = ['1' + '0'.repeat(10_000), '1' + 'e'.repeat(1000), '.'.repeat(5000), '4u7' + '7'.repeat(1000), '1megmegmeg'];
  for (const raw of spiceInputs) {
    assertFast(`parseSpiceNumber(${raw.slice(0, 12)}…)`, () => {
      const value = parseSpiceNumber(raw);
      assert.ok(value === null || Number.isFinite(value));
    });
  }
  const partInputs = ['R' + '-'.repeat(10_000), '1'.repeat(20_000), '', '  ', '±'.repeat(5000)];
  for (const raw of partInputs) {
    assertFast('part parser', () => {
      assert.equal(typeof normalizePartNumber(raw), 'string');
      const v = parseVoltageV(raw);
      assert.ok(v === null || Number.isFinite(v));
      const range = parseTempRangeC(raw);
      assert.ok(range === null || (Number.isFinite(range[0]) && Number.isFinite(range[1])));
    });
  }
});
