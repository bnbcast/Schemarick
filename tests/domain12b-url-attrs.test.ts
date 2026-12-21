/* Domain 12b: URL attribute allowlisting (0559).
 * Every dynamic <a href> / <img src> must be internal, literal, or wrapped in a
 * URL allowlist validator; raw payload fields are rejected by the audit. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './domain18-helpers.ts';
import { auditUrlAttributes, collectSourceFiles, isSafeUrlExpression } from '../scripts/audit-url-attributes.ts';
import { safeExternalUrl, safeImageSrc } from '../src/studio/part-generators.ts';

test('0559: URL attribute rule accepts literals, internal routes, and validators', () => {
  for (const ok of [
    "'/c/resistor-10k'",
    '"https://example.com"',
    '`/static/path`',
    "BASE_NOSLASH + '/c/' + c.slug",
    "baseNoslash + '/studio'",
    "safeExternalUrl(raw) ?? '#'",
    'safeImageSrc(photo)',
    'hrefFor(link)',
    'studioHref',
    'safeHref'
  ]) {
    assert.equal(isSafeUrlExpression(ok), true, ok);
  }
  for (const bad of ['profile.website', 'photoInfo.src', 'selDef.c.datasheet.url', 'a + b', '']) {
    assert.equal(isSafeUrlExpression(bad), false, bad);
  }
});

test('0559: audit flags raw external URL sinks and honors justified exceptions', () => {
  const findings = auditUrlAttributes({
    'A.tsx': '<a href={profile.website}>x</a>\n<img src={photoInfo.src} />',
    'B.tsx': "<a href={safeExternalUrl(u) ?? '#'}>x</a>\n<a href={BASE_NOSLASH + '/x'}>x</a>",
    'C.tsx': '// url-attr-safe: validated upstream by the store\n<a href={payload.url}>x</a>',
    'D.tsx': '<a href={a ? b : c}>x</a>',
    'E.tsx': '<a href={\n  someUrl\n}>x</a>'
  });
  assert.deepEqual(findings.map((f) => `${f.file}:${f.line}:${f.attribute}`), [
    'A.tsx:1:href',
    'A.tsx:2:src',
    'D.tsx:1:href',
    'E.tsx:1:href'
  ]);
});

test('0559: every dynamic href/src in src is allowlisted', () => {
  const findings = auditUrlAttributes(collectSourceFiles(REPO_ROOT));
  assert.deepEqual(findings, [], findings.map((f) => `${f.file}:${f.line} ${f.attribute}={${f.expression}}`).join('\n'));
});

test('0559: datasheet and photo sinks are validator-wrapped', () => {
  const poster = readFileSync(join(REPO_ROOT, 'src', 'PinoutPoster.tsx'), 'utf8');
  assert.match(poster, /const safePhotoSrc = safeImageSrc\(/);
  assert.equal(/<img src=\{photoInfo\.src\}/.test(poster), false);
  assert.equal(/im\.src = photoInfo\.src/.test(poster), false);

  const card = readFileSync(join(REPO_ROOT, 'src', 'app', 'DatasheetCard.tsx'), 'utf8');
  assert.match(card, /const safePreviewUrl = safeExternalUrl\(/);
  assert.match(card, /const safeHref = safePreviewUrl \|\| safeAllDatasheetUrl\(name\)/);
  assert.equal(/href=\{href\}/.test(card), false);
  assert.equal(/src=\{url\}/.test(card), false);

  const studio = readFileSync(join(REPO_ROOT, 'src', 'Studio.tsx'), 'utf8');
  assert.match(studio, /safeExternalUrl\(selDef\.c\.datasheet\.url/);

  assert.equal(safeExternalUrl('javascript:alert(1)'), null);
  assert.equal(safeImageSrc('data:text/html,<b>x</b>'), null);
  assert.equal(safeImageSrc('data:image/png;base64,iVBORw0KGgo=')?.startsWith('data:image/png'), true);
});
