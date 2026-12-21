// SPDX-License-Identifier: MIT
/* Domain 2 (0057/0058): branded units and branded entity ids.
 *
 * Compile-time assertions run under `npm run typecheck` (tsconfig.test.json);
 * runtime assertions run here. `expect<NotAssignable<A, B>>()` fails to compile
 * if A ever becomes assignable to B.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mm, mil, nm, rad, deg, ohm, volt, amp, hz, seconds,
  mmToMil, milToMm, mmToNm, nmToMm, milToNm, degToRad, radToDeg, hzToSeconds,
  voltsFrom, ampsFrom,
  type Mm, type Mil, type Nm, type Rad, type Deg, type Ohm, type Volt, type Amp, type Hz, type Second
} from '../src/studio/branded-units.ts';
import {
  EntityIdFactory, makeEntityId, parseEntityId, isEntityId,
  type ComponentId, type NetId, type PinId, type SheetId, type TraceId, type ViaId
} from '../src/studio/entity-ids.ts';

type NotAssignable<A, B> = A extends B ? false : true;
type Assignable<A, B> = A extends B ? true : false;
function expect<T extends true>(): T { return true as T; }

test('0057 units are distinct at compile time', () => {
  expect<NotAssignable<Mm, Mil>>();
  expect<NotAssignable<Mm, Nm>>();
  expect<NotAssignable<Rad, Deg>>();
  expect<NotAssignable<Ohm, Volt>>();
  expect<NotAssignable<Volt, Amp>>();
  expect<NotAssignable<Hz, Second>>();
  // A branded unit still behaves like a number where a number is expected.
  expect<Assignable<Mm, number>>();
});

test('0057 conversions are exact and round-trip', () => {
  assert.equal(mmToNm(mm(1)), 1_000_000);
  assert.equal(mmToNm(mm(1.6)), 1_600_000);
  assert.equal(milToNm(mil(1)), 25_400);
  assert.equal(mmToMil(mm(25.4)), 1000);
  assert.ok(Math.abs(milToMm(mil(1000)) - mm(25.4)) < 1e-12);
  assert.equal(nmToMm(nm(2_500_000)), 2.5);
  assert.ok(Math.abs(radToDeg(degToRad(deg(180))) - 180) < 1e-12);
  assert.equal(hzToSeconds(hz(2)), 0.5);
});

test('0057 constructors reject non-finite input (0069 boundary)', () => {
  for (const bad of [NaN, Infinity, -Infinity]) {
    assert.throws(() => mm(bad), RangeError);
    assert.throws(() => ohm(bad), RangeError);
    assert.throws(() => hz(bad), RangeError);
  }
  assert.throws(() => hzToSeconds(hz(0)), RangeError);
  assert.throws(() => ampsFrom(volt(5), ohm(0)), RangeError);
});

test('0057 electrical helpers keep units straight', () => {
  assert.equal(voltsFrom(amp(2), ohm(10)), 20);
  assert.equal(ampsFrom(volt(9), ohm(3)), 3);
});

test('0058 named id aliases brand per entity kind', () => {
  expect<NotAssignable<ComponentId, NetId>>();
  expect<NotAssignable<PinId, SheetId>>();
  expect<NotAssignable<TraceId, ViaId>>();
  expect<Assignable<ComponentId, string>>();
});

test('0058 minted ids round-trip through the parser', () => {
  let clock = 1_700_000_000_000;
  const factory = new EntityIdFactory({ now: () => clock++, random: () => 0.42 });
  const component: ComponentId = factory.create('component');
  const net: NetId = factory.create('net');
  const pin: PinId = factory.create('pin');
  const sheet: SheetId = factory.create('sheet');
  const trace: TraceId = factory.create('trace');
  const via: ViaId = factory.create('via');
  const ids = [component, net, pin, sheet, trace, via];
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  for (const id of ids) {
    assert.ok(isEntityId(id));
    const parsed = parseEntityId(id);
    assert.ok(parsed);
  }
  assert.deepEqual(parseEntityId(net)?.kind, 'net');
  assert.deepEqual(parseEntityId(pin)?.kind, 'pin');
  assert.equal(parseEntityId('net_not-a-ulid'), null);
  assert.throws(() => factory.register(component), /Duplicate/);
  assert.ok(makeEntityId('via', parsedUlid(via)).startsWith('via_'));
});

function parsedUlid(id: string): string {
  const parsed = parseEntityId(id);
  assert.ok(parsed);
  return parsed.ulid;
}
