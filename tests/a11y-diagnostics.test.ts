import test from 'node:test';
import assert from 'node:assert/strict';
import { explainFinding, findingTone } from '../src/studio/a11y-diagnostics.ts';

test('known diagnostics get a specific explanation and remediation', () => {
  const cases: Array<[string, string]> = [
    ['Floating pin U1.3', 'floating-pin'],
    ['Net VCC has no driver', 'driver-conflict'],
    ['Clearance 0.15 mm < 0.2 mm', 'clearance'],
    ['Junction temperature 130 C exceeds 125 C', 'thermal'],
    ['Impedance mismatch on USB_D+', 'signal-integrity'],
    ['Solder mask expansion too small', 'solder-mask'],
    ['Pin 4 is not connected', 'floating-pin'],
    ['GND rail missing', 'power-net']
  ];
  for (const [message, ruleId] of cases) {
    const explanation = explainFinding({ message });
    assert.equal(explanation.ruleId, ruleId, message);
    assert.ok(explanation.title.length > 3, message);
    assert.ok(explanation.explanation.length > 20, message);
    assert.ok(explanation.remediation.length > 20, message);
    assert.notEqual(explanation.explanation, explanation.remediation, message);
  }
});

test('unknown diagnostics fall back to a safe general explanation', () => {
  const explanation = explainFinding({ message: 'Widget wobble detected' });
  assert.equal(explanation.ruleId, 'general');
  assert.ok(explanation.explanation.includes('Review'));
  assert.ok(explanation.remediation.includes('waiver'));
});

test('tones distinguish severity and never rely on kind alone', () => {
  assert.equal(findingTone({ kind: 'error', message: 'x' }), 'error');
  assert.equal(findingTone({ severity: 'warning', message: 'x' }), 'warning');
  assert.equal(findingTone({ kind: 'pass', message: 'x' }), 'pass');
  assert.equal(findingTone({ kind: 'info', message: 'x' }), 'info');
  assert.equal(findingTone({ message: 'Floating pin' }), 'warning');
  assert.equal(findingTone({ message: 'Mystery' }), 'info');
});
