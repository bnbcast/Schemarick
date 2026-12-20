/* Schemarick smoke + golden-value test runner. Run: node tests/smoke.js */
import assert from 'node:assert/strict';
import L from '../src/core/logic.ts';
import D from '../src/core/data.ts';
import runCatalogTests from './catalog.ts';
import runLogicTests from './logic.ts';
import runSketchTests from './sketch.ts';
import runStudioSimTests from './studio-sim.ts';
import runLearnTests from './learn.ts';

let failures = 0;
function t(name, fn) {
  try { fn(); console.log('PASS  ' + name); }
  catch (e) { failures++; console.log('FAIL  ' + name + ' :: ' + e.message); }
}
function approx(a, b, eps) { assert.ok(Math.abs(a - b) <= (eps == null ? 1e-6 : eps), a + ' !~= ' + b); }

const ctx = { t, assert, approx, L, D };
const cat = runCatalogTests(ctx);
ctx.cat = cat;
runLogicTests(ctx);
runSketchTests(ctx);
runStudioSimTests(ctx);
runLearnTests(ctx);

console.log('\nCatalog total:', cat.length, '| core:', D.CORE.length, '| failures:', failures);
if (failures) { console.log('SMOKE FAIL'); process.exit(1); }
console.log('SMOKE PASS failures=0');
