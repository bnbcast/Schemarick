/* Domain 12: verification-script regressions.
 * Covers security-header policy (0553-0555/0593/0599), asset audit,
 * source-map leakage (0592), license audit (0597), and SBOM generation (0579). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanupTempDir, makeTempDir, REPO_ROOT, runNode } from './domain18-helpers.ts';
import { evaluateSecurityHeaders } from '../scripts/check-security-headers.ts';
import { findExternalSubresources } from '../scripts/audit-external-assets.ts';
import { scanForSourceMapLeaks } from '../scripts/check-sourcemap-leak.ts';
import { auditLicenseEntries, classifyLicenseExpression, collectCargoLicenses, collectNpmLicenses } from '../scripts/audit-licenses.ts';
import { buildCycloneDxBom, buildSpdxDocument, componentsFromCargoLock, componentsFromPackageLock } from '../scripts/generate-sbom.ts';

/* ------------------------------------------------------------------ *
 * 0553-0555 / 0593 / 0599: response header policy
 * ------------------------------------------------------------------ */

const GOOD_HEADERS: Record<string, string> = {
  'content-security-policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(self), microphone=(self), geolocation=(self), serial=(self), bluetooth=(self), usb=(self)',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-embedder-policy': 'credentialless'
};

test('0599: header policy accepts a hardened response and flags a weak one', () => {
  const good = evaluateSecurityHeaders(GOOD_HEADERS, { requireHsts: true });
  assert.equal(good.ok, true);
  assert.ok(good.warnings.some((w) => w.id === 'csp-style-unsafe-inline'), 'tracked style-src limitation is reported');

  const viaHeadersObject = evaluateSecurityHeaders(new Headers(GOOD_HEADERS), { requireHsts: true });
  assert.equal(viaHeadersObject.ok, true);

  const bad = evaluateSecurityHeaders(
    { 'content-security-policy': "default-src *; script-src 'unsafe-eval' 'unsafe-inline'", 'x-content-type-options': 'sniff' },
    { requireHsts: true }
  );
  assert.equal(bad.ok, false);
  for (const id of ['csp-unsafe-eval', 'csp-unsafe-inline-script', 'csp-object-src', 'csp-base-uri', 'csp-frame-ancestors', 'nosniff-missing', 'referrer-policy', 'permissions-policy-missing', 'hsts-missing']) {
    assert.ok(bad.findings.some((f) => f.id === id), `expected finding ${id}`);
  }

  const wildcard = evaluateSecurityHeaders({ ...GOOD_HEADERS, 'permissions-policy': 'camera=*, microphone=(self)' });
  assert.ok(wildcard.errors.some((e) => e.id === 'permissions-wildcard'));
  const shortHsts = evaluateSecurityHeaders({ ...GOOD_HEADERS, 'strict-transport-security': 'max-age=60' }, { requireHsts: true });
  assert.ok(shortHsts.errors.some((e) => e.id === 'hsts-max-age'));
});

test('0580/0581: external-asset audit separates loaded subresources from connection hints', () => {
  const files = {
    'index.html':
      '<script src="https://cdn.evil.example/app.js"></script>' +
      '<link rel="stylesheet" href="https://fonts.evil.example/css">' +
      '<link rel="preconnect" href="https://upload.wikimedia.org">' +
      '<img src="/local/photo.png"><script src="/assets/app.js"></script>',
    'styles.css': 'body{background:url(https://cdn.evil.example/bg.png)} @import "https://fonts.evil.example/x.css";'
  };
  const findings = findExternalSubresources(files, { appOrigin: 'https://schemarick.com' });
  assert.equal(findings.filter((f) => f.severity === 'error').length, 4);
  assert.ok(findings.some((f) => f.kind === 'other' && f.origin === 'https://upload.wikimedia.org'));
  assert.equal(findings.some((f) => f.url === '/local/photo.png' || f.url === '/assets/app.js'), false);
});

/* ------------------------------------------------------------------ *
 * 0592: source-map leakage
 * ------------------------------------------------------------------ */

test('0592: source-map scan flags shipped map references, embedded secrets, and local paths', () => {
  const clean = scanForSourceMapLeaks({ 'assets/index.js': 'console.log(1)', 'assets/index.css': 'body{}' });
  assert.equal(clean.ok, true);

  const secret = 'ghp_' + 'a'.repeat(36);
  const leaked = scanForSourceMapLeaks({
    'assets/index.js': 'console.log(1)\n//# sourceMappingURL=index.js.map',
    'assets/index.js.map': JSON.stringify({ version: 3, sources: ['../../src/x.ts'], sourcesContent: [`const token = "${secret}"`] })
  });
  assert.equal(leaked.ok, false);
  assert.ok(leaked.findings.some((f) => f.kind === 'sourceMappingURL'));
  assert.ok(leaked.findings.some((f) => f.kind === 'secret'));
  assert.ok(leaked.findings.some((f) => f.kind === 'map-file' && f.severity === 'warn'));

  const strict = scanForSourceMapLeaks({ 'assets/index.js.map': '{}' }, { strictMaps: true });
  assert.equal(strict.ok, false);

  const localPath = scanForSourceMapLeaks({ 'assets/a.map': JSON.stringify({ sources: ['C:\\Users\\alice\\proj\\x.ts'] }) });
  assert.ok(localPath.findings.some((f) => f.kind === 'local-path' && f.severity === 'error'));
});

/* ------------------------------------------------------------------ *
 * 0597: license audit
 * ------------------------------------------------------------------ */

test('0597: license classifier accepts permissive SPDX expressions and rejects copyleft', () => {
  assert.equal(classifyLicenseExpression('MIT').verdict, 'allowed');
  assert.equal(classifyLicenseExpression('Apache-2.0 OR MIT').verdict, 'allowed');
  assert.equal(classifyLicenseExpression('MIT AND BSD-3-Clause').verdict, 'allowed');
  assert.equal(classifyLicenseExpression('GPL-3.0-only').verdict, 'denied');
  assert.equal(classifyLicenseExpression('AGPL-3.0').verdict, 'denied');
  assert.equal(classifyLicenseExpression('MPL-2.0').verdict, 'review');
  assert.equal(classifyLicenseExpression('').verdict, 'unknown');
});

test('0597: npm and cargo license collection surfaces denied and unknown packages', () => {
  const npm = collectNpmLicenses({
    packages: {
      '': { name: 'root' },
      'node_modules/a': { version: '1.0.0', license: 'MIT' },
      'node_modules/a/node_modules/b': { version: '2.0.0', license: 'GPL-3.0' },
      'node_modules/c': { version: '3.0.0' }
    }
  });
  assert.deepEqual(npm.map((e) => e.name).sort(), ['a', 'b', 'c']);
  const audit = auditLicenseEntries(npm);
  assert.equal(audit.ok, false);
  assert.deepEqual(audit.denied.map((e) => e.name), ['b']);
  assert.deepEqual(audit.unknown.map((e) => e.name), ['c']);

  const cargo = collectCargoLicenses(
    '[[package]]\nname = "schemarick-sim-core"\nversion = "3.5.2"\n\n[[package]]\nname = "wasm-bindgen"\nversion = "0.2.100"\n',
    { workspaceLicenses: { 'schemarick-sim-core': 'MIT' } }
  );
  assert.equal(cargo.length, 2);
  assert.equal(cargo.find((e) => e.name === 'schemarick-sim-core')?.license, 'MIT');
  assert.equal(cargo.find((e) => e.name === 'wasm-bindgen')?.license, '');
});

/* ------------------------------------------------------------------ *
 * 0579: SBOM generation
 * ------------------------------------------------------------------ */

test('0579: SBOM builders emit deterministic CycloneDX and SPDX documents', () => {
  const npm = componentsFromPackageLock(
    { packages: { 'node_modules/react': { version: '18.3.1', license: 'MIT' }, 'node_modules/vite': { version: '5.0.0', dev: true } } },
    { includeDev: false }
  );
  assert.deepEqual(npm.map((c) => c.name), ['react']);
  const cargo = componentsFromCargoLock('[[package]]\nname = "schemarick-sim-core"\nversion = "3.5.2"\n', { 'schemarick-sim-core': 'MIT' });
  const meta = { name: 'schemarick', version: '3.5.2', timestamp: '2026-01-01T00:00:00.000Z', supplier: 'Schemarick' };

  const bom = buildCycloneDxBom([...npm, ...cargo], meta) as { bomFormat: string; specVersion: string; components: Array<{ purl: string }> };
  assert.equal(bom.bomFormat, 'CycloneDX');
  assert.equal(bom.specVersion, '1.5');
  assert.deepEqual(bom.components.map((c) => c.purl), ['pkg:npm/react@18.3.1', 'pkg:cargo/schemarick-sim-core@3.5.2']);
  assert.equal(JSON.stringify(bom).includes('vite'), false);

  const spdx = buildSpdxDocument([...npm, ...cargo], meta) as { spdxVersion: string; packages: unknown[]; relationships: unknown[] };
  assert.equal(spdx.spdxVersion, 'SPDX-2.3');
  assert.equal(spdx.packages.length, 3);
  assert.equal(spdx.relationships.length, 2);
});

test('0579: SBOM CLI writes a CycloneDX file from the real lockfiles', () => {
  const dir = makeTempDir('sbom');
  const out = join(dir, 'sbom.cdx.json');
  const result = runNode(join(REPO_ROOT, 'scripts', 'generate-sbom.ts'), ['--out', out, '--timestamp', '2026-01-01T00:00:00Z', '--include-dev']);
  assert.equal(result.status, 0, result.combined);
  const doc = JSON.parse(readFileSync(out, 'utf8')) as { bomFormat: string; metadata: { timestamp: string }; components: unknown[] };
  assert.equal(doc.bomFormat, 'CycloneDX');
  assert.equal(doc.metadata.timestamp, '2026-01-01T00:00:00.000Z');
  assert.ok(doc.components.length > 0);
  cleanupTempDir(dir);
});
