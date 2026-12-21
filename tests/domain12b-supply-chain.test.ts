/* Domain 12b: supply-chain artifact checks.
 * Covers the self-hosted font audit (0581) and the SBOM release bundle (0579). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { cleanupTempDir, makeTempDir, REPO_ROOT, runNode } from './domain18-helpers.ts';
import { findExternalAssetCdnReferences, findFontReferences } from '../scripts/audit-external-assets.ts';

test('0581: font audit inventories local fonts and flags external font origins', () => {
  const files = {
    'index.html': '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="/assets/app.css">',
    'app.css':
      '@font-face{font-family:Inter;src:url(https://fonts.gstatic.com/s/inter.woff2) format("woff2")}' +
      '@font-face{font-family:Mono;src:url(/fonts/mono.woff2) format("woff2")}' +
      'body{background:url(/img/bg.png)}'
  };
  const refs = findFontReferences(files, { appOrigin: 'https://studio.example.com' });
  assert.deepEqual(refs.filter((r) => r.external).map((r) => r.url).sort(), [
    'https://fonts.googleapis.com',
    'https://fonts.gstatic.com/s/inter.woff2'
  ]);
  assert.equal(refs.some((r) => !r.external && r.url === '/fonts/mono.woff2'), true);
  assert.equal(refs.some((r) => r.url === '/img/bg.png'), false, 'images are not font references');

  const repoAudit = runNode(join(REPO_ROOT, 'scripts', 'audit-external-assets.ts'), ['--root', REPO_ROOT, '--strict']);
  assert.equal(repoAudit.status, 0, repoAudit.combined);
  assert.match(repoAudit.stdout, /font references: \d+ total, 0 external/);
  assert.match(repoAudit.stdout, /font\/icon CDN references in source: 0/);
});

test('0581: source scan catches font/icon CDN references assembled in TS/JS', () => {
  const hits = findExternalAssetCdnReferences({
    'a.ts': 'return `https://fonts.googleapis.com/css2?family=${encoded}`;',
    'b.tsx': '<link href="https://fonts.gstatic.com/s/inter.woff2" />',
    'c.ts': '// https://cdn.jsdelivr.net/npm/@fontsource/inter',
    'd.ts': "const local = '/fonts/inter.woff2';",
    'e.tsx': "script.src = 'https://kit.fontawesome.com/abc.js';"
  });
  assert.deepEqual(hits.map((h) => h.host).sort(), ['fonts.googleapis.com', 'fonts.gstatic.com', 'fontsource', 'kit.fontawesome.com']);
  assert.deepEqual(hits.filter((h) => h.kind === 'icon').map((h) => h.host), ['kit.fontawesome.com']);
  assert.equal(hits[0]?.line, 1);
  assert.equal(hits.some((h) => h.file === 'd.ts'), false);
});

test('0579: SBOM release bundle writes CycloneDX, SPDX, and a verifiable sha256 manifest', () => {
  const dir = makeTempDir('sbom-release');
  try {
    const result = runNode(join(REPO_ROOT, 'scripts', 'generate-sbom.ts'), [
      '--release-dir', dir,
      '--timestamp', '2026-01-01T00:00:00Z'
    ]);
    assert.equal(result.status, 0, result.combined);
    for (const name of ['sbom.cdx.json', 'sbom.spdx.json', 'sbom.sha256']) {
      assert.equal(existsSync(join(dir, name)), true, `${name} exists`);
    }
    const cdx = JSON.parse(readFileSync(join(dir, 'sbom.cdx.json'), 'utf8')) as { bomFormat: string; components: unknown[] };
    assert.equal(cdx.bomFormat, 'CycloneDX');
    assert.ok(cdx.components.length > 0);
    const spdx = JSON.parse(readFileSync(join(dir, 'sbom.spdx.json'), 'utf8')) as { spdxVersion: string };
    assert.equal(spdx.spdxVersion, 'SPDX-2.3');
    const manifest = readFileSync(join(dir, 'sbom.sha256'), 'utf8');
    const cdxHash = createHash('sha256').update(readFileSync(join(dir, 'sbom.cdx.json'))).digest('hex');
    assert.ok(manifest.includes(`${cdxHash}  sbom.cdx.json`));
  } finally {
    cleanupTempDir(dir);
  }
});
