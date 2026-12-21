import test from 'node:test';
import assert from 'node:assert/strict';
import D from '../src/core/data.ts';
import {
  bindingForPart,
  runSpiceSmokeTest,
  smokeTestCatalogBindings,
  validateModelText
} from '../src/studio/library-spice-bindings.ts';

const catalog = D.generateCatalog();

test('0826: catalog parts bind to SPICE primitives from their simulation behavior', () => {
  const resistor = bindingForPart({ slug: 'r1', name: 'R1', sim: { behavior: 'resistor' }, params: { ohms: 1000 } });
  assert.equal(resistor.primitive, 'R');
  assert.equal(resistor.value, 1000);
  assert.equal(resistor.unit, 'Ω');
  assert.equal(resistor.supported, true);
  const cap = bindingForPart({ slug: 'c1', name: 'C1', sim: { behavior: 'capacitor' }, params: { farad: 1e-7 } });
  assert.equal(cap.primitive, 'C');
  const led = bindingForPart({ slug: 'd1', name: 'D1', sim: { behavior: 'led' }, params: { vf: 2.0 } });
  assert.equal(led.primitive, 'D');
  const missing = bindingForPart({ slug: 'd2', name: 'D2', sim: { behavior: 'diode' } });
  assert.equal(missing.supported, false);
  assert.match(missing.reason ?? '', /missing numeric/);
  const zero = bindingForPart({ slug: 'r0', name: 'R0', sim: { behavior: 'resistor' }, params: { ohms: 0 } });
  assert.equal(zero.supported, false);
  const unknown = bindingForPart({ slug: 'u1', name: 'U1', sim: { behavior: 'controller' } });
  assert.equal(unknown.primitive, 'none');
  assert.equal(unknown.supported, false);
});

test('0826: DC and transient smoke tests converge for every supported catalog binding', () => {
  const suite = smokeTestCatalogBindings(catalog, 1);
  assert.equal(suite.allConverged, true, JSON.stringify(suite.results.filter((r) => !r.dcConverged || !r.transientConverged)));
  assert.deepEqual(suite.results.map((r) => r.primitive).sort(), ['C', 'D', 'D', 'L', 'R', 'V']);
  for (const result of suite.results) {
    assert.equal(result.dcConverged, true, `${result.slug} DC`);
    assert.equal(result.transientConverged, true, `${result.slug} transient`);
    assert.ok(Number.isFinite(result.residual));
  }
  const unsupportedBehaviors = suite.unsupported.map((u) => u.behavior);
  assert.ok(unsupportedBehaviors.includes('controller'));
  assert.ok(unsupportedBehaviors.includes('none'));
  const one = runSpiceSmokeTest({ slug: 'r', name: 'R', sim: { behavior: 'resistor' }, params: { ohms: 220 } });
  assert.equal(one.dcConverged, true);
  assert.equal(one.residual, 0);
  const bad = runSpiceSmokeTest({ slug: 'x', name: 'X', sim: { behavior: 'resistor' } });
  assert.equal(bad.dcConverged, false);
});

test('0826: SPICE model text is parsed and bounds-checked before binding', () => {
  const good = validateModelText('.model D1N4148 D(Is=2.52n Rs=0.568 N=1.752 Cjo=4p M=0.4 tt=20n)');
  assert.equal(good.ok, true);
  assert.equal(good.parsed?.name, 'D1N4148');
  assert.equal(good.parsed?.type, 'D');
  const bad = validateModelText('.model D1 D(Is=1 N=0.01)');
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => /n/.test(e)));
  const notModel = validateModelText('R1 1 2 1k');
  assert.equal(notModel.ok, false);
  assert.equal(notModel.parsed, null);
  const unknownParam = validateModelText('.model M1 D (foo=1)');
  assert.ok(unknownParam.warnings.some((w) => /unknown model parameter/.test(w)));
});
