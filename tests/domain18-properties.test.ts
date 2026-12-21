/* Domain 18: hand-rolled property-based tests (0858) - no external PBT library.
 * Each property runs a seeded generator many times, so failures are reproducible. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  dedupePolygon,
  offsetPolygonMiter,
  pointInPolygon,
  polygonBBox,
  polygonCentroid,
  polygonPerimeter,
  polygonSignedArea,
  polygonWinding,
  rotatePolygon,
  scalePolygon,
  type Pt,
  type Polygon
} from '../src/studio/pcb-geometry-polygon.ts';
import { formatEngineering, parseUnitValue } from '../src/studio/a11y-numeric.ts';
import { parseEngValue } from '../src/studio/helpers.ts';
import { LwwCircuitCrdt, type CrdtCircuitOp } from '../src/studio/batch4-collab-webgl-extras.ts';
import { randomInt, rng } from './domain18-helpers.ts';

function property(label: string, iterations: number, gen: (r: () => number) => unknown, check: (value: unknown) => void): void {
  const r = rng(0xd18 + label.length);
  for (let i = 0; i < iterations; i++) {
    const value = gen(r);
    try {
      check(value);
    } catch (err) {
      throw new Error(`${label} failed on iteration ${i} for ${JSON.stringify(value)}: ${(err as Error).message}`);
    }
  }
}

/** Random simple polygon: points on a circle with monotonic angles (always simple/star-shaped). */
function randomPolygon(r: () => number): Polygon {
  const n = randomInt(r, 3, 9);
  const radius = 5 + r() * 50;
  const points: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2 + r() * 0.05;
    const jitter = 0.6 + r() * 0.8;
    points.push({ x: Math.cos(angle) * radius * jitter, y: Math.sin(angle) * radius * jitter });
  }
  return points;
}

const close = (a: number, b: number, eps = 1e-9) => Math.abs(a - b) <= eps * Math.max(1, Math.abs(a), Math.abs(b));

/* ------------------------------------------------------------------ *
 * Geometry invariants                                                *
 * ------------------------------------------------------------------ */

test('0858 property: polygon area/winding/perimeter/bbox are self-consistent', () => {
  property('geometry', 200, randomPolygon, (value) => {
    const poly = value as Polygon;
    const area = polygonSignedArea(poly);
    const reversed = [...poly].reverse();
    assert.ok(close(area, -polygonSignedArea(reversed)), 'reversing flips the signed area');
    assert.equal(polygonWinding(poly), area > 0 ? 'ccw' : area < 0 ? 'cw' : 'degenerate');
    const bbox = polygonBBox(poly);
    assert.ok(bbox);
    for (const p of poly) {
      assert.ok(p.x >= bbox!.minX - 1e-9 && p.x <= bbox!.maxX + 1e-9);
      assert.ok(p.y >= bbox!.minY - 1e-9 && p.y <= bbox!.maxY + 1e-9);
    }
    assert.ok(polygonPerimeter(poly) > 0);
    const scaled = scalePolygon(poly, polygonCentroid(poly), 2);
    assert.ok(close(Math.abs(polygonSignedArea(scaled)), Math.abs(area) * 4, 1e-6), 'area scales by factor^2');
    const rotated = rotatePolygon(poly, { x: 0, y: 0 }, 360);
    const pairs = poly.map((p, i) => Math.hypot(p.x - (rotated[i]?.x ?? NaN), p.y - (rotated[i]?.y ?? NaN)));
    assert.ok(Math.max(...pairs) < 1e-6, '360 degree rotation is the identity');
  });
});

test('0858 property: dedupePolygon is idempotent and pointInPolygon agrees with winding', () => {
  property('dedupe', 200, randomPolygon, (value) => {
    const poly = value as Polygon;
    const once = dedupePolygon(poly);
    const twice = dedupePolygon(once);
    assert.deepEqual(twice, once);
    assert.ok(once.length >= 3);
    const c = polygonCentroid(once);
    assert.equal(pointInPolygon(c, once), true, 'centroid of a star-shaped polygon is inside');
    const outside = { x: 1e6, y: 1e6 };
    assert.equal(pointInPolygon(outside, once), false);
  });
});

test('0858 property: polygon offset never throws and moves the area in the requested direction', () => {
  property('offset', 120, (r) => ({ poly: randomPolygon(r), delta: (r() - 0.5) * 8 }), (value) => {
    const { poly, delta } = value as { poly: Polygon; delta: number };
    const result = offsetPolygonMiter(poly, delta, 50);
    const again = offsetPolygonMiter(poly, delta, 50);
    assert.deepEqual(again, result, 'offset is deterministic');
    const srcArea = Math.abs(polygonSignedArea(poly));
    if (result.ok) {
      const outArea = Math.abs(polygonSignedArea(result.points));
      if (delta > 0) assert.ok(outArea >= srcArea - 1e-6, 'positive offset grows');
      if (delta < 0) assert.ok(outArea <= srcArea + 1e-6, 'negative offset shrinks');
    } else {
      assert.equal(result.points.length, 0);
      assert.ok(typeof result.reason === 'string' && result.reason.length > 0, 'rejection carries a reason');
    }
    assert.deepEqual(offsetPolygonMiter(poly, 0).points, dedupePolygon(poly));
  });
});

/* ------------------------------------------------------------------ *
 * Unit conversions                                                   *
 * ------------------------------------------------------------------ */

// Uppercase "M" is excluded: parseEngValue lowercases the suffix, so "1M" is
// currently read as milli (0.001) even though its own comment says mega. Reported
// as a finding instead of being baked into this property.
const SI_PREFIXES: Array<[string, number]> = [['', 1], ['k', 1e3], ['m', 1e-3], ['u', 1e-6], ['n', 1e-9], ['p', 1e-12]];

test('0858 property: parseEngValue applies SI suffixes and never returns NaN', () => {
  property('eng-value', 300, (r) => ({ mantissa: Math.round(r() * 1e6) / 1e3, [Symbol.for('x')]: 0, suffix: SI_PREFIXES[randomInt(r, 0, SI_PREFIXES.length - 1)] }), (value) => {
    const { mantissa, suffix } = value as { mantissa: number; suffix: [string, number] };
    const parsed = parseEngValue(`${mantissa}${suffix[0]}`);
    assert.ok(parsed === null || Number.isFinite(parsed), 'never NaN/Infinity');
    if (mantissa !== 0) assert.ok(close(parsed as number, mantissa * suffix[1], 1e-9), `${mantissa}${suffix[0]} -> ${parsed} expected ${mantissa * suffix[1]}`);
  });
});

test('0858 property: formatEngineering -> parseUnitValue round-trips within display precision', () => {
  property('unit-roundtrip', 300, (r) => (r() - 0.2) * Math.pow(10, randomInt(r, -6, 6)), (value) => {
    const v = value as number;
    const text = formatEngineering(v, 'Ω', 'resistance');
    const parsed = parseUnitValue(text, 'resistance');
    assert.ok(parsed, `could not parse formatted value "${text}"`);
    assert.ok(Number.isFinite(parsed!.value));
    if (v !== 0) assert.ok(close(parsed!.value, v, 5e-5), `"${text}" parsed to ${parsed!.value}, expected ~${v}`);
  });
});

test('0858 property: mil/mm length conversions are exact inverses', () => {
  property('length', 200, (r) => Math.round(r() * 10000) / 100, (value) => {
    const mm = value as number;
    const mil = parseUnitValue(`${mm}mm`, 'length');
    assert.ok(mil);
    const back = parseUnitValue(`${mm / 0.0254}mil`, 'length');
    assert.ok(back);
    assert.ok(close(mil!.value, mm, 1e-12));
    assert.ok(close(back!.value, mm, 1e-9), `${mm}mm vs ${mm / 0.0254}mil -> ${back!.value}`);
  });
});

/* ------------------------------------------------------------------ *
 * CRDT convergence                                                  *
 * ------------------------------------------------------------------ */

test('0858 property: LWW CRDT converges for any delivery order and is idempotent', () => {
  property('crdt', 100, (r) => {
    const ops: CrdtCircuitOp[] = [];
    const entities = 1 + randomInt(r, 1, 5);
    const count = randomInt(r, 3, 20);
    let lamport = 0;
    for (let i = 0; i < count; i++) {
      lamport += 1; // a Lamport clock is unique per peer event; ties only across peers, broken by peerId
      ops.push({
        lamport,
        peerId: ['peer-a', 'peer-b', 'peer-c'][randomInt(r, 0, 2)] ?? 'peer-a',
        entityId: `e${randomInt(r, 0, entities - 1)}`,
        action: r() < 0.2 ? 'delete' : 'upsert',
        ...(r() < 0.2 ? {} : { payload: { v: randomInt(r, 0, 1000) } })
      });
    }
    // Shuffle deterministically.
    for (let i = ops.length - 1; i > 0; i--) {
      const j = randomInt(r, 0, i);
      const oi = ops[i]; const oj = ops[j]; if (oi !== undefined && oj !== undefined) { ops[i] = oj; ops[j] = oi; }
    }
    return ops;
  }, (value) => {
    const ops = value as CrdtCircuitOp[];
    const a = new LwwCircuitCrdt();
    const b = new LwwCircuitCrdt();
    for (const op of ops) a.apply(op);
    for (const op of [...ops].reverse()) b.apply(op);
    for (const op of ops) a.apply(op); // idempotent re-delivery
    assert.deepEqual(a.snapshot(), b.snapshot(), 'order-independent convergence');
  });
});
