/* Domain 18: root + subpath build helpers (0890). The real double build is
 * scripts/check-build-bases.ts; these assertions cover its pure logic. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { assetRefs, resolveServedPath, validateBaseRefs } from '../scripts/check-build-bases.ts';

const html = (prefix: string) => [
  '<!doctype html><html><head>',
  `<script type="module" src="${prefix}assets/index-abc123.js"></script>`,
  `<link rel="stylesheet" href="${prefix}assets/index-def456.css">`,
  '<link rel="manifest" href="manifest.webmanifest">',
  '<link rel="icon" href="data:image/svg+xml;base64,AAAA">',
  '<link rel="canonical" href="https://example.test/Schemarick/">',
  '</head></html>'
].join('');

test('0890: asset references are extracted per deploy base and validated', () => {
  const rootRefs = assetRefs(html('/'));
  assert.ok(rootRefs.includes('/assets/index-abc123.js'));
  assert.ok(rootRefs.includes('manifest.webmanifest'));
  assert.ok(!rootRefs.some((r) => r.startsWith('data:')));
  assert.ok(!rootRefs.some((r) => r.startsWith('https:')));
  assert.deepEqual(validateBaseRefs(rootRefs, '/'), []);

  const subRefs = assetRefs(html('/Schemarick/'));
  assert.deepEqual(validateBaseRefs(subRefs, '/Schemarick/'), []);
  const wrong = validateBaseRefs(subRefs, '/');
  assert.equal(wrong.length, 2, wrong.join('\n'));
  assert.ok(wrong.every((p) => /assets/.test(p)));
  assert.ok(validateBaseRefs(['manifest.webmanifest'], '/').length === 1, 'a shell with no JS/CSS fails');
});

test('0890: served paths resolve inside the output directory only', () => {
  const out = resolve('site', 'dist');
  const expected = join(out, 'assets', 'a.js');
  assert.equal(resolveServedPath('/assets/a.js', '/', out), expected);
  assert.equal(resolveServedPath('/Schemarick/assets/a.js?v=1', '/Schemarick/', out), expected);
  assert.equal(resolveServedPath('/other/assets/a.js', '/Schemarick/', out), null);
  assert.equal(resolveServedPath('/Schemarick/../secret.txt', '/Schemarick/', out), null, 'path traversal is rejected');
  assert.equal(resolveServedPath('/Schemarick/%2e%2e/secret.txt', '/Schemarick/', out), null);
});
