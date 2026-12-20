/* Schemarick smoke + golden-value test runner. Run: node tests/smoke.js */
'use strict';
const assert = require('node:assert/strict');
const L = require('../src/core/logic.js');
const D = require('../src/core/data.js');

let failures = 0;
function t(name, fn) {
  try { fn(); console.log('PASS  ' + name); }
  catch (e) { failures++; console.log('FAIL  ' + name + ' :: ' + e.message); }
}
function approx(a, b, eps) { assert.ok(Math.abs(a - b) <= (eps == null ? 1e-6 : eps), a + ' !~= ' + b); }

const ctx = { t, assert, approx, L, D };
const cat = require('./catalog.js')(ctx);
ctx.cat = cat;
require('./logic.js')(ctx);
require('./sketch.js')(ctx);
require('./studio-sim.js')(ctx);
require('./learn.js')(ctx);

console.log('\nCatalog total:', cat.length, '| core:', D.CORE.length, '| failures:', failures);
if (failures) { console.log('SMOKE FAIL'); process.exit(1); }
console.log('SMOKE PASS failures=0');

