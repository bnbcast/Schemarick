/* Domain 18: fuzzing for JS parsers (0866). Seeded random inputs must never
 * throw unhandled - parsers either return a value or reject with a plain Error. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEngValue } from '../src/studio/helpers.ts';
import { parseSiValue } from '../src/studio/schematic-tools.ts';
import { parseCsvTable } from '../src/studio/interop-data.ts';
import { parseKicadNetlistSExpr } from '../src/studio/eda-format-tools.ts';
import { parseDxfDocument } from '../src/studio/interop-dxf.ts';
import {
  decodeShareCode,
  decodeShareUrl,
  extractShareCodeFromUrl,
  validateSharePayload
} from '../src/studio/share.ts';
import { sanitizeSvg } from '../src/studio/interop-xml.ts';
import { sanitizeSvgArtwork } from '../src/studio/svg-art.ts';
import { randomBytes, randomString, rng } from './domain18-helpers.ts';

const ATTACK_TAGS = /<\s*(script|iframe|object|embed|foreignObject|animate|set|style)\b/i;
const EVENT_ATTR = /\son[a-z]+\s*=/i;
const JS_URL = /javascript\s*:/i;

test('0866 fuzz: SPICE/SI values, CSV, KiCad, DXF and share-hash parsers survive random input', async () => {
  const r = rng(0xf066);
  for (let i = 0; i < 250; i++) {
    const input = randomString(r, 120);
    assert.doesNotThrow(() => parseEngValue(input), `parseEngValue(${JSON.stringify(input)})`);
    assert.doesNotThrow(() => parseSiValue(input), `parseSiValue(${JSON.stringify(input)})`);
    assert.doesNotThrow(() => parseCsvTable(input), `parseCsvTable(${JSON.stringify(input)})`);
    assert.doesNotThrow(() => parseKicadNetlistSExpr(input), `parseKicadNetlistSExpr(${JSON.stringify(input)})`);
    assert.doesNotThrow(() => parseDxfDocument(input), `parseDxfDocument(${JSON.stringify(input)})`);
    assert.doesNotThrow(() => extractShareCodeFromUrl(input), `extractShareCodeFromUrl(${JSON.stringify(input)})`);
    assert.doesNotThrow(() => validateSharePayload(input), `validateSharePayload(${JSON.stringify(input)})`);
    await assert.doesNotReject(decodeShareUrl(input), `decodeShareUrl(${JSON.stringify(input)})`);
    // decodeShareCode may reject, but only with a normal Error (never a crash / non-Error throw).
    const outcome = await decodeShareCode(input).then(() => 'resolved', (err) => err);
    assert.ok(outcome === 'resolved' || outcome instanceof Error, `decodeShareCode threw a non-Error: ${String(outcome)}`);
  }
});

test('0866 fuzz: CSV parser stays bounded on huge rows/columns and binary noise', () => {
  const r = rng(0xca5);
  for (let i = 0; i < 50; i++) {
    const rows = 1 + Math.floor(r() * 30);
    const text = Array.from({ length: rows }, () =>
      Array.from({ length: 1 + Math.floor(r() * 20) }, () => randomString(r, 30, 'ab,"\n\r ;')).join(','),
    ).join('\n');
    const table = parseCsvTable(text, { maxRows: 10, maxColumns: 5 });
    assert.ok(table.rows.length <= 10, 'maxRows is enforced');
    for (const row of table.rows) assert.ok(row.length <= 5, 'maxColumns is enforced');
    assert.doesNotThrow(() => parseCsvTable(new TextDecoder().decode(randomBytes(r, 512))));
  }
});

test('0866 fuzz: SVG sanitizers strip script/event/javascript payloads for random bodies', () => {
  const r = rng(0x5f6);
  const bodies = ['<script>alert(1)</script>', '<rect onload="alert(1)"/>', '<a href="javascript:alert(1)">x</a>', '<foreignObject><body/></foreignObject>', '<style>*{}</style>'];
  for (let i = 0; i < 150; i++) {
    const inner = r() < 0.5
      ? bodies[Math.floor(r() * bodies.length)]
      : '<text>' + randomString(r, 40) + '</text>';
    const input = '<svg xmlns="http://www.w3.org/2000/svg">' + inner + '</svg>';
    const out = sanitizeSvg(input);
    assert.doesNotThrow(() => sanitizeSvg(input));
    assert.ok(!ATTACK_TAGS.test(out.svg), `sanitizeSvg leaked a dangerous tag for ${input}`);
    assert.ok(!EVENT_ATTR.test(out.svg), `sanitizeSvg leaked an event handler for ${input}`);
    assert.ok(!JS_URL.test(out.svg), `sanitizeSvg leaked javascript: for ${input}`);
    const art = sanitizeSvgArtwork(input);
    assert.ok(!ATTACK_TAGS.test(art), `sanitizeSvgArtwork leaked a dangerous tag for ${input}`);
    assert.ok(!EVENT_ATTR.test(art), `sanitizeSvgArtwork leaked an event handler for ${input}`);
    assert.ok(!JS_URL.test(art), `sanitizeSvgArtwork leaked javascript: for ${input}`);
  }
});

test('0866 fuzz: random JSON-like share payloads validate without throwing', () => {
  const r = rng(0x5a1e);
  const randomValue = (depth: number): unknown => {
    const pick = depth > 4 ? 0 : Math.floor(r() * 6);
    if (pick === 0) return Math.floor(r() * 1e6);
    if (pick === 1) return randomString(r, 20);
    if (pick === 2) return r() < 0.5;
    if (pick === 3) return null;
    if (pick === 4) return Array.from({ length: Math.floor(r() * 5) }, () => randomValue(depth + 1));
    const obj: Record<string, unknown> = {};
    const keys = ['a', 'b', '__proto__', 'constructor', 'prototype', 'x'.repeat(200)];
    for (let i = 0; i < 1 + Math.floor(r() * 4); i++) obj[keys[Math.floor(r() * keys.length)] ?? ''] = randomValue(depth + 1);
    return obj;
  };
  for (let i = 0; i < 100; i++) {
    const result = validateSharePayload(randomValue(0));
    assert.equal(typeof result.ok, 'boolean');
    assert.ok(Array.isArray(result.errors));
    if (!result.ok) assert.ok(result.errors.length > 0, 'invalid payloads explain why');
  }
  const deep = { next: null as unknown };
  let cursor: { next: unknown } = deep;
  for (let i = 0; i < 100; i++) { const n: { next: unknown } = { next: null }; cursor.next = n; cursor = n; }
  assert.equal(validateSharePayload(deep).ok, false, 'depth limit rejects 100-deep payloads');
  const protoPayload = JSON.parse('{"__proto__":{"polluted":true}}') as unknown;
  assert.equal(validateSharePayload(protoPayload).ok, false, 'prototype keys are rejected');
});
