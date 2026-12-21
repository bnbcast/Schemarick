import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseNumericDraft,
  parseUnitValue,
  normalizeUnitInput,
  validateNumericRange,
  validateNumericInput,
  formatEngineering
} from '../src/studio/a11y-numeric.ts';

test('numeric drafts never swallow intermediate typing', () => {
  for (const text of ['-', '+', '.', '-.', '1e', '1e-', '1e+']) {
    assert.equal(parseNumericDraft(text).state, 'incomplete', text);
    assert.equal(parseNumericDraft(text).value, null, text);
  }
  assert.equal(parseNumericDraft('').state, 'empty');
  assert.equal(parseNumericDraft('   ').state, 'empty');
  assert.equal(parseNumericDraft('1.').state, 'valid');
  assert.equal(parseNumericDraft('-1.5e3').value, -1500);
  assert.equal(parseNumericDraft('1.2.3').state, 'invalid');
  assert.equal(parseNumericDraft('abc').state, 'invalid');
});

test('unit suffix parsing covers mil, mm, 4k7, 100nF and 3.3V', () => {
  const mil = parseUnitValue('10mil');
  assert.ok(mil);
  assert.equal(mil.kind, 'length');
  assert.equal(mil.unit, 'mil');
  assert.ok(Math.abs(mil.value - 0.254) < 1e-12);
  assert.equal(mil.display, '0.254 mm');

  const mm = parseUnitValue('0.25mm');
  assert.equal(mm?.value, 0.25);
  assert.equal(mm?.display, '0.25 mm');

  assert.equal(parseUnitValue('4k7')?.value, 4700);
  assert.equal(parseUnitValue('4k7', 'resistance')?.display, '4.7 kΩ');

  const cap = parseUnitValue('100nF');
  assert.ok(cap);
  assert.equal(cap.kind, 'capacitance');
  assert.ok(Math.abs(cap.value - 1e-7) < 1e-18);
  assert.equal(cap.display, '100 nF');

  const volts = parseUnitValue('3.3V');
  assert.equal(volts?.value, 3.3);
  assert.equal(volts?.display, '3.3 V');
});

test('unit parsing handles prefixes, fractions and alternate units', () => {
  assert.equal(parseUnitValue('2m2')?.value, 0.0022);
  assert.equal(parseUnitValue('4M7')?.value, 4.7e6);
  assert.equal(parseUnitValue('50%')?.value, 50);
  assert.equal(parseUnitValue('1kHz')?.value, 1000);
  assert.equal(parseUnitValue('2.5in')?.value, 63.5);
  assert.equal(parseUnitValue('1µF')?.value, 1e-6);
  assert.equal(parseUnitValue('1MΩ')?.value, 1e6);
  assert.equal(parseUnitValue('abc'), null);
  assert.equal(parseUnitValue(''), null);
  /* A voltage is not a length: expected kind rejects the mismatch. */
  assert.equal(parseUnitValue('10V', 'length'), null);
});

test('normalizeUnitInput returns a stable display form', () => {
  assert.equal(normalizeUnitInput('10mil'), '0.254 mm');
  assert.equal(normalizeUnitInput('100nF'), '100 nF');
  assert.equal(normalizeUnitInput('3.3V'), '3.3 V');
  assert.equal(normalizeUnitInput('4k7', 'resistance'), '4.7 kΩ');
  assert.equal(normalizeUnitInput('nope'), null);
});

test('formatEngineering picks readable SI prefixes', () => {
  assert.equal(formatEngineering(4700, 'Ω'), '4.7 kΩ');
  assert.equal(formatEngineering(1e-7, 'F'), '100 nF');
  assert.equal(formatEngineering(0.254, null, 'length'), '0.254 mm');
  assert.equal(formatEngineering(0.0015, 's', 'time'), '1.5 ms');
  assert.equal(formatEngineering(0, 'V'), '0 V');
});

test('range validation explains the valid range', () => {
  assert.equal(validateNumericRange(1, { min: 0.1, max: 10, unit: 'mm' }).ok, true);
  const high = validateNumericRange(12, { min: 0.1, max: 10, unit: 'mm' });
  assert.equal(high.ok, false);
  assert.match(String(high.message), /between 0\.1 and 10 mm/);
  assert.match(String(high.message), /got 12 mm/);
  assert.match(String(validateNumericRange(0, { min: 0.1, unit: 'mm' }).message), /at least 0\.1 mm/);
  assert.match(String(validateNumericRange(11, { max: 10, unit: 'mm' }).message), /at most 10 mm/);
  assert.match(String(validateNumericRange(0.13, { step: 0.05, unit: 'mm' }).message), /multiple of 0\.05 mm/);
  assert.match(String(validateNumericRange(1.5, { integer: true }).message), /whole number/);
  assert.equal(validateNumericRange(null, {}).ok, false);
});

test('validateNumericInput combines draft, unit and range feedback', () => {
  const typing = validateNumericInput('1e-', { min: 0, max: 1 });
  assert.equal(typing.error, null, 'intermediate text must not show an error');
  assert.equal(typing.draft.state, 'incomplete');

  const bad = validateNumericInput('abc');
  assert.match(String(bad.error), /valid number/i);

  const outOfRange = validateNumericInput('12mm', { min: 0.1, max: 10, unit: 'mm' }, 'length');
  assert.equal(outOfRange.value, 12);
  assert.match(String(outOfRange.error), /between 0\.1 and 10 mm/);
  assert.equal(outOfRange.normalized, null);

  const good = validateNumericInput('10mil', { min: 0, max: 1, unit: 'mm' }, 'length');
  assert.equal(good.error, null);
  assert.equal(good.normalized, '0.254 mm');
  assert.ok(good.value != null && Math.abs(good.value - 0.254) < 1e-12);

  const cap = validateNumericInput('100nF', {}, 'capacitance');
  assert.equal(cap.error, null);
  assert.equal(cap.normalized, '100 nF');
});
