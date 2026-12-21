import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import L from '../src/core/logic.ts';

/* 0173: digital logic gates - unknown (X), high-Z (Z), contention and setup/hold. */
test('0173 four-state gates handle X/Z, wired contention and setup/hold windows', () => {
  assert.equal(L.logicValue(1), 1);
  assert.equal(L.logicValue('1'), 1);
  assert.equal(L.logicValue(true), 1);
  assert.equal(L.logicValue(0), 0);
  assert.equal(L.logicValue('Z'), 'Z');
  assert.equal(L.logicValue(3), 'Z');
  assert.equal(L.logicValue(undefined), 'X');
  assert.equal(L.LOGIC_X, 'X');
  assert.equal(L.LOGIC_Z, 'Z');

  assert.equal(L.logicNot(0), 1);
  assert.equal(L.logicNot(1), 0);
  assert.equal(L.logicNot('X'), 'X');
  assert.equal(L.logicNot('Z'), 'X', 'inverting high-Z is unknown');

  assert.equal(L.logicAnd(0, 'X'), 0, '0 dominates X');
  assert.equal(L.logicAnd(1, 1), 1);
  assert.equal(L.logicAnd(1, 'X'), 'X');
  assert.equal(L.logicAnd('Z', 'Z'), 'X');
  assert.equal(L.logicOr(1, 'X'), 1, '1 dominates X');
  assert.equal(L.logicOr(0, 'X'), 'X');
  assert.equal(L.logicOr(0, 0), 0);
  assert.equal(L.logicXor(0, 1), 1);
  assert.equal(L.logicXor(1, 1), 0);
  assert.equal(L.logicXor('X', 0), 'X');
  assert.equal(L.logicXor('Z', 1), 'X');
  assert.equal(L.logicNand(1, 1), 0);
  assert.equal(L.logicNor(0, 0), 1);
  assert.equal(L.logicXnor(1, 0), 0);

  assert.deepEqual(L.resolveWiredLogic([1, 'Z']), { value: 1, contention: false });
  assert.deepEqual(L.resolveWiredLogic([0, 'Z', 0]), { value: 0, contention: false });
  assert.deepEqual(L.resolveWiredLogic([0, 1]), { value: 'X', contention: true }, '0/1 contention');
  assert.deepEqual(L.resolveWiredLogic([0, 'X']), { value: 'X', contention: false });
  assert.deepEqual(L.resolveWiredLogic([]), { value: 'Z', contention: false }, 'no driver = high-Z');
  assert.deepEqual(L.resolveWiredLogic(['Z', 'Z']), { value: 'Z', contention: false });

  const ok = L.checkSetupHold(7.5, 10, 2, 1);
  assert.equal(ok.ok, true);
  assert.equal(ok.violation, null);
  const setup = L.checkSetupHold(9, 10, 2, 1);
  assert.equal(setup.ok, false);
  assert.equal(setup.violation, 'setup');
  assert.ok(setup.setupSlack < 0);
  const hold = L.checkSetupHold(10.5, 10, 2, 1);
  assert.equal(hold.ok, false);
  assert.equal(hold.violation, 'hold');
  const late = L.checkSetupHold(12, 10, 2, 1);
  assert.equal(late.ok, true);
});

/* 0173 parity: the 4-state block is duplicated verbatim in the UMD sibling logic.js. */
test('0173 logic.ts and logic.js 4-state logic blocks stay in parity', () => {
  const extract = (path: string): string => {
    const text = readFileSync(path, 'utf8');
    const start = text.indexOf('/* ---- 4-state digital logic');
    const end = text.indexOf('/* ---- end 4-state digital logic');
    assert.ok(start >= 0 && end > start, `markers missing in ${path}`);
    return text.slice(start, end).replace(/\r\n/g, '\n');
  };
  const ts = extract('src/core/logic.ts');
  const js = extract('src/core/logic.js');
  assert.equal(ts, js, 'logic.ts and logic.js must keep identical 4-state implementations');
  for (const name of ['logicValue', 'logicNot', 'logicAnd', 'logicOr', 'logicXor', 'logicNand', 'logicNor', 'logicXnor', 'resolveWiredLogic', 'checkSetupHold']) {
    assert.ok(ts.includes(`function ${name}(`), `${name} present in the shared block`);
    assert.ok(js.includes(`function ${name}(`));
  }
});
