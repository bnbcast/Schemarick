// SPDX-License-Identifier: MIT
/* Domain 2 (0069/0070): finite-number boundaries and tolerance-based
 * coordinate comparison.
 *
 * 0069 is enforced at the geometry boundary: every exported numeric helper in
 * pcb-geometry-nm.ts must return finite values (or throw) for NaN/Infinity
 * input, and branded unit constructors reject non-finite values.
 * 0070 is enforced by a scanner that rejects ===/!== between coordinate-like
 * expressions in geometry modules; tolerance helpers live in numeric.ts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import * as G from '../src/studio/pcb-geometry-nm.ts';
import { nearlyEqual, nearlyZero, requireFinite, EPSILON } from '../src/studio/numeric.ts';
import { mm, mil } from '../src/studio/branded-units.ts';

const NON_FINITE = [NaN, Infinity, -Infinity] as const;

/** Every number reachable in a value (including bigint-free objects/arrays) must be finite. */
function assertFiniteDeep(value: unknown, label: string): void {
  if (typeof value === 'number') {
    assert.ok(Number.isFinite(value), `${label} returned non-finite ${String(value)}`);
    return;
  }
  if (typeof value === 'bigint' || typeof value === 'boolean' || typeof value === 'string' || value === null || value === undefined) return;
  if (Array.isArray(value)) {
    value.forEach((entry, i) => assertFiniteDeep(entry, `${label}[${i}]`));
    return;
  }
  if (typeof value === 'object') {
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) assertFiniteDeep(entry, `${label}.${key}`);
  }
}

test('0069 geometry boundary never propagates NaN/Infinity', () => {
  for (const bad of NON_FINITE) {
    assertFiniteDeep(G.mmToNm(bad), `mmToNm(${bad})`);
    assertFiniteDeep(G.milToNm(bad), `milToNm(${bad})`);
    assertFiniteDeep(G.nmToMm(bad), `nmToMm(${bad})`);
    assertFiniteDeep(G.nmToMil(bad), `nmToMil(${bad})`);
    assertFiniteDeep(G.normalizeNm(bad), `normalizeNm(${bad})`);
    assertFiniteDeep(G.pointMmToNm({ x: bad, y: -bad }), 'pointMmToNm');
    assertFiniteDeep(G.pointNmToMm({ x: bad, y: -bad }), 'pointNmToMm');
    assertFiniteDeep(G.addNm({ x: bad, y: 1 }, { x: 1, y: bad }), 'addNm');
    assertFiniteDeep(G.subNm({ x: bad, y: 1 }, { x: 1, y: bad }), 'subNm');
    assertFiniteDeep(G.scaleNm({ x: bad, y: 2 }, bad), 'scaleNm');
    assertFiniteDeep(G.distanceNm({ x: bad, y: 0 }, { x: 0, y: bad }), 'distanceNm');
    assertFiniteDeep(G.snapNm(bad, bad), 'snapNm');
    assertFiniteDeep(G.quantizeAngleDeg(bad, bad), 'quantizeAngleDeg');
    assertFiniteDeep(G.rotatePointNm({ x: bad, y: bad }, { x: bad, y: 0 }, bad), 'rotatePointNm');
    assertFiniteDeep(G.polygonAreaNm2Exact([{ x: bad, y: 0 }, { x: 1, y: bad }, { x: 2, y: 2 }]), 'polygonAreaNm2Exact');
    assertFiniteDeep(G.polygonAreaMm2FromNm([{ x: bad, y: 0 }, { x: 1, y: 2 }, { x: 2, y: 2 }]), 'polygonAreaMm2FromNm');
    assertFiniteDeep(G.bboxNm([{ x: bad, y: 0 }, { x: 1, y: bad }]), 'bboxNm');
    const report = G.validateNmPolygon([{ x: bad, y: bad }, { x: 1, y: 2 }, { x: 3, y: 4 }]);
    assert.equal(report.ok, false, 'non-integer coordinates are reported');
  }
});

test('0069 requireFinite rejects non-finite boundaries and branded units stay finite', () => {
  assert.equal(requireFinite(2.5, 'mm'), 2.5);
  for (const bad of NON_FINITE) {
    assert.throws(() => requireFinite(bad, 'mm'), RangeError);
    assert.throws(() => mm(bad), RangeError);
    assert.throws(() => mil(bad), RangeError);
  }
});

test('0070 tolerance helpers compare coordinates without exact equality', () => {
  assert.equal(nearlyEqual(0.1 + 0.2, 0.3), true, 'float dust is tolerated');
  assert.equal(nearlyEqual(1, 1 + EPSILON / 2), true);
  assert.equal(nearlyEqual(1, 1.001), false);
  assert.equal(nearlyEqual(1e9, 1e9 + 0.5), true, 'relative tolerance at large magnitudes');
  assert.equal(nearlyEqual(NaN, NaN), false);
  assert.equal(nearlyEqual(Infinity, Infinity), true);
  assert.equal(nearlyZero(0), true);
  assert.equal(nearlyZero(EPSILON / 2), true);
  assert.equal(nearlyZero(0.1), false);
  assert.equal(nearlyZero(NaN), false);
});

/* A coordinate-like operand directly beside the operator: a.x / p.y / widthMm /
 * x / dx / w. Line-wide keyword matching is too noisy (enum and id equality). */
const COORD_OPERAND = String.raw`(?:[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*\.(?:[xyz]|d[xyz]|w|h)\b|[A-Za-z_$][\w$]*(?:Mm|Mil|Nm|Px|Deg|Rad)|\b(?:x|y|z|dx|dy|dz)\b)`;
const COORD_EQUALITY = new RegExp(String.raw`${COORD_OPERAND}\s*(?:===|!==)|(?:===|!==)\s*${COORD_OPERAND}`);

/** Non-numeric comparisons that mention coordinate-ish identifiers. */
const ALLOWED: ReadonlyArray<{ file: string; max: number; reason: string }> = [
  {
    file: 'src/studio/pcb-autoroute.ts',
    max: 2,
    reason: 'A* grid-cell indices are integers; a tolerance would merge distinct cells'
  },
  {
    file: 'src/studio/pcb-route-engine.ts',
    max: 3,
    reason: 'integer grid-cell coordinates and the A* heuristic score; exact comparisons are intentional'
  },
  {
    file: 'src/studio/pcb-si-impedance.ts',
    max: 1,
    reason: 'y is a grid row index, not a coordinate'
  },
  {
    file: 'src/studio/pcb-geometry-dxf.ts',
    max: 1,
    reason: 'w is the homogeneous divisor for NURBS control points, not a coordinate; only an exact 0 is degenerate'
  },
  {
    file: 'src/studio/pcb-geometry-outline.ts',
    max: 2,
    reason: 'sweepAngleDeg === 0 is the documented degenerate-arc sentinel; a tolerance would reject valid small arcs'
  },
  {
    file: 'src/studio/pcb-route-engine.ts',
    max: 1,
    reason: 'h is the A* heuristic score, not a coordinate; exact tie-breaking is intentional'
  }
];

/** Lines comparing coordinate-like values with ===/!== (0070 violations). */
export function coordinateEqualityOffenders(file: string, source: string): string[] {
  return source
    .split('\n')
    .map((line, i) => ({ line: line.replace(/typeof\s+[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/g, ''), n: i + 1 }))
    /* Presence checks against undefined/null are not coordinate comparisons. */
    .filter(({ line }) => COORD_EQUALITY.test(line) && !/(===|!==)\s*(undefined|null)\b/.test(line))
    .map(({ line, n }) => `${file}:${n}: ${line.trim()}`);
}

test('0070 scanner detects coordinate equality but not counts or enums', () => {
  assert.equal(coordinateEqualityOffenders('t.ts', 'if (a.x === b.x) {}').length, 1);
  assert.equal(coordinateEqualityOffenders('t.ts', 'if (widthMm !== 0) {}').length, 1);
  assert.equal(coordinateEqualityOffenders('t.ts', 'if (x === 0) {}').length, 1);
  assert.equal(coordinateEqualityOffenders('t.ts', 'if (dx !== dy) {}').length, 1);
  assert.equal(coordinateEqualityOffenders('t.ts', 'if (items.length === 0) {}').length, 0);
  assert.equal(coordinateEqualityOffenders('t.ts', "if (mode === 'pcb') {}").length, 0);
  assert.equal(coordinateEqualityOffenders('t.ts', 'if (shape.kind === \'circle\') {}').length, 0);
  assert.equal(coordinateEqualityOffenders('t.ts', 'if (p.id === t.padId) {}').length, 0);
  assert.equal(coordinateEqualityOffenders('t.ts', 'return normalizeAngleDeg(from === to ? angleDeg : -angleDeg);').length, 0);
  assert.equal(coordinateEqualityOffenders('t.ts', 'if (nearlyEqual(a.x, b.x)) {}').length, 0);
});

test('0070 no coordinate equality remains in geometry, DRC and interop modules', () => {
  const files = readdirSync('src/studio')
    .filter((f) => /^(pcb|drc|interop|schematic|coordinate)/.test(f) && f.endsWith('.ts'))
    .map((f) => join('src/studio', f));
  assert.ok(files.length > 20, 'expected the geometry/DRC module families');
  const offenders: string[] = [];
  const seen = new Map<string, number>();
  for (const file of files) {
    const norm = file.replace(/\\/g, '/');
    const hits = coordinateEqualityOffenders(norm, readFileSync(file, 'utf8'));
    if (!hits.length) continue;
    seen.set(norm, hits.length);
    const allowed = ALLOWED.find((a) => a.file === norm);
    if (!allowed) offenders.push(...hits);
    else if (hits.length !== allowed.max) offenders.push(`${norm}: found ${hits.length}, allowlist expects exactly ${allowed.max} (${allowed.reason})`);
  }
  for (const a of ALLOWED) if (!seen.has(a.file)) offenders.push(`${a.file}: stale allowlist entry - remove it`);
  assert.deepEqual(offenders, [], 'compare coordinates with nearlyEqual/nearlyZero:\n' + offenders.join('\n'));
});
