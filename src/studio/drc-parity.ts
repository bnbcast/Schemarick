/* Cross-engine DRC conformance harness (hardening 0351).
 *
 * `crates/sim-core/src/drc.rs` and the JS DRC share one machine-readable corpus
 * (`crates/sim-core/include/drc-parity-corpus.txt`) that declares the primitive
 * rule limits and golden violation lists. This module parses that corpus with
 * the same semantics as the Rust parser, runs the cases through the JS BVH-based
 * broad phase and reports exact structural differences, so the two engines can
 * never drift apart silently.
 *
 * Pure TypeScript, zero dependencies.
 */
import { Bvh2, type BvhItem } from './drc-bvh.ts';
import { aabbDistance, type Aabb2, type Point2 } from './drc-util.ts';
import { SchemarickError } from './errors.ts';

export type DrcParityKind = 'clearance' | 'board-edge' | 'min-drill' | 'acid-trap';

export const DRC_PARITY_KINDS: ReadonlyArray<DrcParityKind> = ['clearance', 'board-edge', 'min-drill', 'acid-trap'];

const KIND_ORDER: Readonly<Record<DrcParityKind, number>> = Object.freeze({
  clearance: 0,
  'board-edge': 1,
  'min-drill': 2,
  'acid-trap': 3
});

export interface DrcParityRules {
  clearanceMm: number;
  boardEdgeMm: number;
  minDrillMm: number;
  acidTrapMinAngleDeg: number;
}

export interface DrcParityViolation {
  kind: DrcParityKind;
  itemA: number;
  itemB?: number;
  valueMm: number;
  limitMm: number;
}

export interface DrcParityItem extends Aabb2 {
  id: number;
}

export interface DrcParityBend {
  id: number;
  a: Point2;
  corner: Point2;
  b: Point2;
}

export interface DrcParityCase {
  name: string;
  boardWidthMm: number;
  boardHeightMm: number;
  items: DrcParityItem[];
  drills: Array<{ id: number; diameterMm: number }>;
  bends: DrcParityBend[];
  expected: DrcParityViolation[];
}

export interface DrcParityCorpus {
  version: number;
  rules: DrcParityRules;
  cases: DrcParityCase[];
}

export interface DrcParityDiff {
  equal: boolean;
  mismatches: string[];
}

/** Malformed or unsupported parity corpus input. */
export class DrcParityError extends SchemarickError {
  constructor(message: string, context: Readonly<Record<string, unknown>> = {}) {
    super('DRC_PARITY_INVALID', message, { context, recoverable: true });
    this.name = 'DrcParityError';
  }
}

function tokenNumber(tokens: readonly string[], index: number, line: number, name: string): number {
  const raw = tokens[index];
  const value = raw === undefined ? Number.NaN : Number(raw);
  if (!Number.isFinite(value)) {
    throw new DrcParityError(`line ${line}: ${name} expects a finite number at token ${index + 1}`, { line, name });
  }
  return value;
}

function tokenInteger(tokens: readonly string[], index: number, line: number, name: string): number {
  const value = tokenNumber(tokens, index, line, name);
  if (!Number.isInteger(value) || value < 0) {
    throw new DrcParityError(`line ${line}: ${name} expects a non-negative integer at token ${index + 1}`, { line, name });
  }
  return value;
}

function parsePoint(tokens: readonly string[], xIndex: number, line: number, name: string): Point2 {
  return { x: tokenNumber(tokens, xIndex, line, name), y: tokenNumber(tokens, xIndex + 1, line, name) };
}

function kindFromToken(token: string | undefined, line: number): DrcParityKind {
  if (token !== undefined && (DRC_PARITY_KINDS as readonly string[]).includes(token)) {
    return token as DrcParityKind;
  }
  throw new DrcParityError(`line ${line}: unknown violation kind '${token ?? ''}'`, { line, token });
}

/**
 * Parse the shared corpus. Mirrors `parse_parity_cases` in `drc.rs`: the same
 * text must produce the same rules and the same expected violation lists.
 */
export function parseDrcParityCorpus(spec: string): DrcParityCorpus {
  let version = 0;
  const rules: Partial<DrcParityRules> = {};
  const cases: DrcParityCase[] = [];
  let current: DrcParityCase | null = null;
  const lines = spec.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    const lineNo = index + 1;
    const line = (lines[index] ?? '').trim();
    if (!line || line.startsWith('#')) continue;
    const tokens = line.split(/\s+/);
    const head = tokens[0] ?? '';
    switch (head) {
      case 'version':
        version = tokenInteger(tokens, 1, lineNo, 'version');
        break;
      case 'rule': {
        const name = tokens[1];
        const value = tokenNumber(tokens, 2, lineNo, 'rule');
        if (name === 'clearance') rules.clearanceMm = value;
        else if (name === 'board-edge') rules.boardEdgeMm = value;
        else if (name === 'min-drill') rules.minDrillMm = value;
        else if (name === 'acid-trap-min-angle') rules.acidTrapMinAngleDeg = value;
        else throw new DrcParityError(`line ${lineNo}: unknown rule '${name ?? ''}'`, { line: lineNo, name });
        break;
      }
      case 'case':
        if (current) throw new DrcParityError(`line ${lineNo}: nested case before 'end'`, { line: lineNo });
        current = {
          name: tokens[1] ?? `case-${cases.length + 1}`,
          boardWidthMm: Number.NaN,
          boardHeightMm: Number.NaN,
          items: [],
          drills: [],
          bends: [],
          expected: []
        };
        break;
      case 'board':
        requireCase(current, lineNo, 'board');
        current.boardWidthMm = tokenNumber(tokens, 1, lineNo, 'board');
        current.boardHeightMm = tokenNumber(tokens, 2, lineNo, 'board');
        break;
      case 'item':
        requireCase(current, lineNo, 'item');
        current.items.push({
          id: tokenInteger(tokens, 1, lineNo, 'item'),
          minX: tokenNumber(tokens, 2, lineNo, 'item'),
          minY: tokenNumber(tokens, 3, lineNo, 'item'),
          maxX: tokenNumber(tokens, 4, lineNo, 'item'),
          maxY: tokenNumber(tokens, 5, lineNo, 'item')
        });
        break;
      case 'drill':
        requireCase(current, lineNo, 'drill');
        current.drills.push({ id: tokenInteger(tokens, 1, lineNo, 'drill'), diameterMm: tokenNumber(tokens, 2, lineNo, 'drill') });
        break;
      case 'bend':
        requireCase(current, lineNo, 'bend');
        current.bends.push({
          id: tokenInteger(tokens, 1, lineNo, 'bend'),
          a: parsePoint(tokens, 2, lineNo, 'bend'),
          corner: parsePoint(tokens, 4, lineNo, 'bend'),
          b: parsePoint(tokens, 6, lineNo, 'bend')
        });
        break;
      case 'expect': {
        requireCase(current, lineNo, 'expect');
        const kind = kindFromToken(tokens[1], lineNo);
        const itemA = tokenInteger(tokens, 2, lineNo, 'expect');
        const itemB = tokens[3] === '-' || tokens[3] === undefined ? undefined : tokenInteger(tokens, 3, lineNo, 'expect');
        current.expected.push({
          kind,
          itemA,
          ...(itemB !== undefined ? { itemB } : {}),
          valueMm: tokenNumber(tokens, 4, lineNo, 'expect'),
          limitMm: tokenNumber(tokens, 5, lineNo, 'expect')
        });
        break;
      }
      case 'end':
        requireCase(current, lineNo, 'end');
        if (!Number.isFinite(current.boardWidthMm) || !Number.isFinite(current.boardHeightMm)) {
          throw new DrcParityError(`line ${lineNo}: case '${current.name}' has no board size`, { line: lineNo, case: current.name });
        }
        cases.push(current);
        current = null;
        break;
      default:
        throw new DrcParityError(`line ${lineNo}: unknown directive '${head}'`, { line: lineNo, directive: head });
    }
  }
  if (current) throw new DrcParityError(`case '${current.name}' is missing its 'end' line`, { case: current.name });
  if (version !== 1) throw new DrcParityError(`unsupported parity corpus version ${version}`, { version });
  const clearanceMm = rules.clearanceMm;
  const boardEdgeMm = rules.boardEdgeMm;
  const minDrillMm = rules.minDrillMm;
  const acidTrapMinAngleDeg = rules.acidTrapMinAngleDeg;
  if (clearanceMm === undefined || boardEdgeMm === undefined || minDrillMm === undefined || acidTrapMinAngleDeg === undefined) {
    throw new DrcParityError('parity corpus must declare clearance, board-edge, min-drill and acid-trap-min-angle rules');
  }
  if (cases.length === 0) throw new DrcParityError('parity corpus contains no cases');
  return { version, rules: { clearanceMm, boardEdgeMm, minDrillMm, acidTrapMinAngleDeg }, cases };
}

function requireCase(current: DrcParityCase | null, line: number, directive: string): asserts current is DrcParityCase {
  if (!current) throw new DrcParityError(`line ${line}: '${directive}' outside a case`, { line, directive });
}

/** Angle in degrees between `a-corner` and `b-corner`, matching drc.rs exactly. */
export function bendAngleDeg(bend: DrcParityBend): number {
  const v1x = bend.a.x - bend.corner.x;
  const v1y = bend.a.y - bend.corner.y;
  const v2x = bend.b.x - bend.corner.x;
  const v2y = bend.b.y - bend.corner.y;
  const m1 = Math.hypot(v1x, v1y);
  const m2 = Math.hypot(v2x, v2y);
  if (m1 <= 1e-9 || m2 <= 1e-9) return 180;
  const cosT = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (m1 * m2)));
  return (Math.acos(cosT) * 180) / Math.PI;
}

/**
 * Run one corpus case through the JS DRC broad phase. Semantics deliberately
 * mirror `run_drc` in `drc.rs`: BVH clearance candidates, strict `<` limits,
 * Euclidean AABB gap, per-item board-edge distance and bend angles.
 */
export function runDrcParityCase(testCase: DrcParityCase, rules: DrcParityRules): DrcParityViolation[] {
  const out: DrcParityViolation[] = [];
  const items = testCase.items;
  const tree = Bvh2.build(items.map((item): BvhItem => ({ id: String(item.id), minX: item.minX, minY: item.minY, maxX: item.maxX, maxY: item.maxY })));
  for (const item of items) {
    const box: Aabb2 = { minX: item.minX, minY: item.minY, maxX: item.maxX, maxY: item.maxY };
    for (const hit of tree.query(box, rules.clearanceMm)) {
      const otherId = Number(hit.id);
      if (item.id >= otherId) continue;
      const other = items.find((candidate) => candidate.id === otherId);
      if (!other) continue;
      const gap = aabbDistance(box, other);
      if (gap < rules.clearanceMm) {
        out.push({ kind: 'clearance', itemA: item.id, itemB: otherId, valueMm: gap, limitMm: rules.clearanceMm });
      }
    }
    const edgeMin = Math.min(item.minX, item.minY, testCase.boardWidthMm - item.maxX, testCase.boardHeightMm - item.maxY);
    if (edgeMin < rules.boardEdgeMm) {
      out.push({ kind: 'board-edge', itemA: item.id, valueMm: edgeMin, limitMm: rules.boardEdgeMm });
    }
  }
  for (const drill of testCase.drills) {
    if (drill.diameterMm < rules.minDrillMm) {
      out.push({ kind: 'min-drill', itemA: drill.id, valueMm: drill.diameterMm, limitMm: rules.minDrillMm });
    }
  }
  for (const bend of testCase.bends) {
    const angle = bendAngleDeg(bend);
    if (angle < rules.acidTrapMinAngleDeg) {
      out.push({ kind: 'acid-trap', itemA: bend.id, valueMm: angle, limitMm: rules.acidTrapMinAngleDeg });
    }
  }
  return out;
}

/** Stable order used when comparing lists: kind, itemA, itemB. */
export function canonicalizeDrcParityViolations(violations: ReadonlyArray<DrcParityViolation>): DrcParityViolation[] {
  return [...violations].sort((a, b) => {
    const byKind = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
    if (byKind !== 0) return byKind;
    if (a.itemA !== b.itemA) return a.itemA - b.itemA;
    return (a.itemB ?? Number.MAX_SAFE_INTEGER) - (b.itemB ?? Number.MAX_SAFE_INTEGER);
  });
}

export function formatDrcParityViolation(violation: DrcParityViolation): string {
  const pair = violation.itemB === undefined ? `${violation.itemA}` : `${violation.itemA}<->${violation.itemB}`;
  return `${violation.kind} ${pair} value=${violation.valueMm.toFixed(6)} limit=${violation.limitMm}`;
}

/** Compare two violation lists (canonicalized) with a millimetre tolerance. */
export function compareDrcParity(
  actual: ReadonlyArray<DrcParityViolation>,
  expected: ReadonlyArray<DrcParityViolation>,
  toleranceMm = 1e-5
): DrcParityDiff {
  const mismatches: string[] = [];
  const a = canonicalizeDrcParityViolations(actual);
  const e = canonicalizeDrcParityViolations(expected);
  if (a.length !== e.length) mismatches.push(`violation count ${a.length} != expected ${e.length}`);
  const shared = Math.min(a.length, e.length);
  for (let index = 0; index < shared; index++) {
    const av = a[index];
    const ev = e[index];
    if (!av || !ev) continue;
    if (av.kind !== ev.kind || av.itemA !== ev.itemA || av.itemB !== ev.itemB) {
      mismatches.push(`#${index}: ${formatDrcParityViolation(av)} != expected ${formatDrcParityViolation(ev)}`);
      continue;
    }
    if (Math.abs(av.valueMm - ev.valueMm) > toleranceMm) {
      mismatches.push(`#${index} ${av.kind} ${av.itemA}: value ${av.valueMm} != expected ${ev.valueMm} (tol ${toleranceMm})`);
    }
    if (Math.abs(av.limitMm - ev.limitMm) > 1e-9) {
      mismatches.push(`#${index} ${av.kind} ${av.itemA}: limit ${av.limitMm} != expected ${ev.limitMm}`);
    }
  }
  return { equal: mismatches.length === 0, mismatches };
}

/** Parse and verify every case in one call (used by tests and CLI tooling). */
export function verifyDrcParityCorpus(spec: string): { corpus: DrcParityCorpus; diffs: Array<{ name: string; diff: DrcParityDiff }>; pass: boolean } {
  const corpus = parseDrcParityCorpus(spec);
  const diffs = corpus.cases.map((testCase) => ({
    name: testCase.name,
    diff: compareDrcParity(runDrcParityCase(testCase, corpus.rules), testCase.expected)
  }));
  return { corpus, diffs, pass: diffs.every((entry) => entry.diff.equal) };
}
