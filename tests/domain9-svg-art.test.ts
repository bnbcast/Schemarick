/* Domain 9 (0421): standalone SVG export hygiene from svg-art.ts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { SVG_MM_PER_PX, buildSvgExportDocument, sanitizeSvgExportId } from '../src/studio/svg-art.ts';
import { validateSvgExportHygiene } from '../src/studio/export-drawings.ts';

test('0421: SVG export sanitizes ids, rewrites references, escapes entities and sets viewBox + mm size', () => {
  assert.equal(sanitizeSvgExportId('9 bad id!'), '_bad_id_');
  assert.equal(sanitizeSvgExportId('ok.id-2'), 'ok.id-2');
  assert.equal(sanitizeSvgExportId('', 'fallback'), 'fallback');
  assert.ok(Math.abs(SVG_MM_PER_PX * 96 - 25.4) < 1e-12);

  const markup = '<svg viewBox="0 0 10 6">' +
    '<defs><linearGradient id="9grad"><stop offset="0" stop-color="#fff"/></linearGradient></defs>' +
    '<rect id="9grad" fill="url(#9grad)" width="10" height="6"/>' +
    '<use href="#9grad"/>' +
    '<text id="label" x="1" y="2">A & B</text>' +
    '<text id="label" x="1" y="4">duplicate id</text>' +
    '</svg>';
  const doc = buildSvgExportDocument(markup, { widthMm: 10, heightMm: 6, title: 'A & <B>' });
  assert.equal(doc.viewBox, '0 0 10 6');
  assert.equal(doc.widthMm, 10);
  assert.equal(doc.heightMm, 6);
  assert.match(doc.svg, /<svg[^>]+viewBox="0 0 10 6"/);
  assert.match(doc.svg, /width="10mm" height="6mm"/);
  assert.match(doc.svg, /<title>A &amp; &lt;B&gt;<\/title>/);
  assert.match(doc.svg, /id="grad"/);
  assert.match(doc.svg, /id="grad_2"/);
  assert.match(doc.svg, /fill="url\(#grad\)"/);
  assert.match(doc.svg, /href="#grad"/);
  assert.match(doc.svg, /id="label_2"/);
  assert.match(doc.svg, /A &amp; B/);

  const ids = doc.ids;
  assert.equal(new Set(ids).size, ids.length, 'ids are unique');
  const hygiene = validateSvgExportHygiene(doc.svg);
  assert.equal(hygiene.ok, true, hygiene.errors.join(' '));
  assert.deepEqual(hygiene.ids, ids);
});

test('0421: SVG export keeps an explicit viewBox and derives size from the root element', () => {
  const overridden = buildSvgExportDocument('<svg viewBox="0 0 4 4"><rect width="4" height="4"/></svg>', {
    viewBox: '0 0 20 10',
    widthMm: 20,
    heightMm: 10
  });
  assert.equal(overridden.viewBox, '0 0 20 10');
  assert.match(overridden.svg, /width="20mm" height="10mm"/);

  const derived = buildSvgExportDocument('<svg viewBox="0 0 12 6" width="12mm" height="6mm"><circle cx="3" cy="3" r="2"/></svg>');
  assert.equal(derived.viewBox, '0 0 12 6');
  assert.equal(derived.widthMm, 12);
  assert.equal(derived.heightMm, 6);
});

test('0421: SVG export rejects missing/invalid geometry and strips unsafe markup', () => {
  assert.throws(() => buildSvgExportDocument(''), /empty/);
  assert.throws(() => buildSvgExportDocument('<svg><rect/></svg>'), /viewBox/);
  assert.throws(() => buildSvgExportDocument('<svg viewBox="0 0 10 10"><rect/></svg>'), /millimeters/);
  assert.throws(() => buildSvgExportDocument('<svg viewBox="0 0 0 10"><rect/></svg>', { widthMm: 10, heightMm: 10 }), /viewBox/);
  assert.throws(() => buildSvgExportDocument('<svg viewBox="0 0 10 10"><rect/></svg>', { widthMm: -1, heightMm: 10 }), /physical size/);
  assert.throws(() => buildSvgExportDocument('<svg viewBox="0 0 10 10"><rect/></svg>', { widthMm: Number.NaN, heightMm: 10 }), /physical size/);

  const hostile = '<svg viewBox="0 0 5 5"><script>alert(1)</script><rect id="r" width="5" height="5" onclick="alert(2)"/></svg>';
  const doc = buildSvgExportDocument(hostile, { widthMm: 5, heightMm: 5 });
  assert.doesNotMatch(doc.svg, /script|onclick/i);
  assert.equal(validateSvgExportHygiene(doc.svg).ok, true);
});
