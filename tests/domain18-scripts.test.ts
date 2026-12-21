/* Domain 18: executable tests for the repo's verification scripts.
 * Covers bundle-budget negative testing (0877), version drift (0878),
 * sitemap/path-shell generation (0879), PWA upgrade semantics (0880),
 * cross-platform paths (0874), the deployed-URL smoke script (0891) and the
 * dead-route crawler (0892). Every script is spawned as a real child process. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import D from '../src/core/data.ts';
import { sanitizeZipEntryName } from '../src/studio/zip.ts';
import { sanitizeFiles } from '../src/studio/share.ts';
import {
  cleanupTempDir,
  makeTempDir,
  REPO_ROOT,
  rng,
  runNode,
  runNodeAsync,
  writeTree
} from './domain18-helpers.ts';

const SCRIPTS = (name: string) => join(REPO_ROOT, 'scripts', name);

/* ------------------------------------------------------------------ *
 * 0877: bundle budget gate fails on oversized chunks                 *
 * ------------------------------------------------------------------ */

function bundleFixture(sizes: Record<string, number>): string {
  const dir = makeTempDir('bundle');
  const stats = {
    version: 1,
    chunks: [
      { file: 'assets/index-aaa.js', name: 'index' },
      { file: 'assets/Studio-bbb.js', name: 'Studio' },
      { file: 'assets/viewer3d-ccc.js', name: 'viewer3d' },
      { file: 'assets/catalog-ddd.js', name: 'catalog' }
    ]
  };
  const r = rng(0xb00d1e);
  const tree: Record<string, string | Uint8Array> = {
    'dist/index.html': '<!doctype html><html><body></body></html>',
    'node_modules/.cache/schemarick/bundle-stats.json': JSON.stringify(stats)
  };
  for (const [file, size] of Object.entries(sizes)) {
    const bytes = new Uint8Array(size);
    for (let i = 0; i < size; i++) bytes[i] = Math.floor(r() * 256);
    tree['dist/' + file] = bytes;
  }
  writeTree(dir, tree);
  return dir;
}

const ALL_SIZES = { 'assets/index-aaa.js': 2048, 'assets/Studio-bbb.js': 2048, 'assets/viewer3d-ccc.js': 2048, 'assets/catalog-ddd.js': 2048 };

test('0877: check-bundle passes within budget and fails when a chunk is oversized', () => {
  const okDir = bundleFixture(ALL_SIZES);
  const { 'assets/viewer3d-ccc.js': _omitted, ...withoutViewer } = ALL_SIZES;
  const missingDir = bundleFixture(withoutViewer);
  const overDir = bundleFixture({ ...ALL_SIZES, 'assets/catalog-ddd.js': 900 * 1024 });
  try {
    const ok = runNode(SCRIPTS('check-bundle.ts'), [], { cwd: okDir });
    assert.equal(ok.status, 0, ok.combined);
    assert.match(ok.stdout, /BUNDLE PASS/);

    const missing = runNode(SCRIPTS('check-bundle.ts'), [], { cwd: missingDir });
    assert.equal(missing.status, 1);
    assert.match(missing.combined, /viewer3d\s+MISSING \(required\)/);

    const over = runNode(SCRIPTS('check-bundle.ts'), [], { cwd: overDir });
    assert.equal(over.status, 1, over.combined);
    assert.match(over.stdout, /catalog.*OVER/);
    assert.match(over.combined, /BUNDLE FAIL/);
  } finally {
    cleanupTempDir(okDir);
    cleanupTempDir(missingDir);
    cleanupTempDir(overDir);
  }
});

/* ------------------------------------------------------------------ *
 * 0878: version drift detection                                      *
 * ------------------------------------------------------------------ */

function versionFixture(dir: string, pkg: string, sw: string, cargo: string): void {
  writeTree(dir, {
    'package.json': JSON.stringify({ name: 'fixture', version: pkg }, null, 2) + '\n',
    'public/sw.js': `const SCHEMARICK_VERSION = '${sw}';\n`,
    'crates/sim-core/Cargo.toml': `[package]\nname = "sim-core"\nversion = "${cargo}"\n`
  });
}

test('0878: sync-version detects drift, bumps atomically and honours --check/--dry-run', () => {
  const dir = makeTempDir('version');
  try {
    versionFixture(dir, '1.2.3', '1.2.3', '1.2.3');
    const clean = runNode(SCRIPTS('sync-version.ts'), ['--check'], { cwd: dir });
    assert.equal(clean.status, 0, clean.combined);
    assert.match(clean.stdout, /VERSION OK 1\.2\.3/);

    versionFixture(dir, '1.2.3', '1.2.2', '1.2.3');
    const swDrift = runNode(SCRIPTS('sync-version.ts'), ['--check'], { cwd: dir });
    assert.equal(swDrift.status, 1);
    assert.match(swDrift.combined, /version drift: package\.json=1\.2\.3 sw\.js=1\.2\.2/);

    versionFixture(dir, '1.2.3', '1.2.3', '1.2.1');
    const cargoDrift = runNode(SCRIPTS('sync-version.ts'), ['--check'], { cwd: dir });
    assert.equal(cargoDrift.status, 1);
    assert.match(cargoDrift.combined, /version drift: package\.json=1\.2\.3 Cargo\.toml=1\.2\.1/);

    versionFixture(dir, 'not-semver', 'not-semver', 'not-semver');
    const bad = runNode(SCRIPTS('sync-version.ts'), ['--check'], { cwd: dir });
    assert.equal(bad.status, 1);
    assert.match(bad.combined, /not semver/);

    versionFixture(dir, '1.2.3', '1.2.3', '1.2.3');
    const dry = runNode(SCRIPTS('sync-version.ts'), ['--bump=patch', '--dry-run'], { cwd: dir });
    assert.equal(dry.status, 0, dry.combined);
    assert.match(dry.combined, /DRY-RUN 1\.2\.3 -> 1\.2\.4/);
    assert.equal(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version, '1.2.3', 'dry-run never writes');

    const bump = runNode(SCRIPTS('sync-version.ts'), ['--bump=minor'], { cwd: dir });
    assert.equal(bump.status, 0, bump.combined);
    assert.equal(JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version, '1.3.0');
    assert.match(readFileSync(join(dir, 'public/sw.js'), 'utf8'), /SCHEMARICK_VERSION = '1\.3\.0'/);
    assert.match(readFileSync(join(dir, 'crates/sim-core/Cargo.toml'), 'utf8'), /version = "1\.3\.0"/);

    const conflicting = runNode(SCRIPTS('sync-version.ts'), ['--check', '--bump=patch'], { cwd: dir });
    assert.equal(conflicting.status, 1);
    assert.match(conflicting.combined, /mutually exclusive/);
  } finally {
    cleanupTempDir(dir);
  }
});

/* ------------------------------------------------------------------ *
 * 0879: sitemap + path-shell generation                              *
 * ------------------------------------------------------------------ */

const BASE = 'https://example.test/Schemarick';

test('0879: sitemap generation is well-formed, unique and complete for every route', () => {
  const dir = makeTempDir('sitemap');
  try {
    writeTree(dir, { 'public/.keep': '' });
    const res = runNode(SCRIPTS('generate-sitemap-core.ts'), [], { cwd: dir, env: { SITEMAP_BASE_URL: BASE, SITEMAP_DATE: '2026-12-20' } });
    assert.equal(res.status, 0, res.combined);
    const xml = readFileSync(join(dir, 'public/sitemap-core.xml'), 'utf8');
    assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
    assert.match(xml, /<\/urlset>\s*$/);
    assert.ok(!/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/i.test(xml), 'no unescaped ampersands');
    const urls = [...xml.matchAll(/<url><loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod><priority>([^<]+)<\/priority><\/url>/g)];
    assert.equal(urls.length, 6 + D.CATEGORIES.length + D.CORE.length);
    const locs = urls.map((m) => m[1]);
    assert.equal(new Set(locs).size, locs.length, 'every loc is unique');
    for (const [, loc, lastmod, priority] of urls) {
      assert.ok(loc?.startsWith(BASE + '/'), `loc uses the configured base: ${loc}`);
      assert.equal(lastmod, '2026-12-20');
      assert.match(priority ?? '', /^(1(\.0)?|0\.\d)$/);
    }
    assert.ok(locs.includes(BASE + '/'));
    assert.ok(locs.includes(BASE + '/studio/'));
    // The checked-in sitemap must agree with a fresh generation (same path set; the origin may differ per deploy).
    if (existsSync(join(REPO_ROOT, 'public/sitemap-core.xml'))) {
      const committed = readFileSync(join(REPO_ROOT, 'public/sitemap-core.xml'), 'utf8');
      const pathSet = (xmlText: string) => [...xmlText.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1] ?? '').pathname).sort();
      assert.deepEqual(pathSet(xml), pathSet(committed), 'committed sitemap is in sync with the catalog');
    }
  } finally {
    cleanupTempDir(dir);
  }
});

test('0879: gen-path-shells writes 200-shells for every sitemap route plus a 404 fallback', () => {
  const dir = makeTempDir('shells');
  try {
    writeTree(dir, { 'public/.keep': '' });
    const sitemapRun = runNode(SCRIPTS('generate-sitemap-core.ts'), [], { cwd: dir, env: { SITEMAP_BASE_URL: BASE, SITEMAP_DATE: '2026-12-20' } });
    assert.equal(sitemapRun.status, 0, sitemapRun.combined);
    const template = '<!doctype html><html><head><link rel="canonical" href="' + BASE + '/"><meta property="og:url" content="' + BASE + '/"><title>Schemarick</title><script type="module" src="/Schemarick/assets/index-abc123.js"></script></head><body></body></html>';
    writeTree(dir, { 'dist/index.html': template });

    const res = runNode(SCRIPTS('gen-path-shells.ts'), [], { cwd: dir, env: { SCHEMARICK_BASE_URL: BASE } });
    assert.equal(res.status, 0, res.combined);
    assert.match(res.stdout, /sitemap locs verified/);

    assert.ok(existsSync(join(dir, 'dist/404.html')));
    assert.equal(readFileSync(join(dir, 'dist/404.html'), 'utf8'), template, '404 fallback keeps the root shell');
    const studio = readFileSync(join(dir, 'dist/studio/index.html'), 'utf8');
    assert.match(studio, new RegExp('rel="canonical" href="' + BASE + '/studio/"'));
    assert.match(studio, new RegExp('property="og:url" content="' + BASE + '/studio/"'));
    assert.match(studio, /<title>Circuit Studio \| Schemarick<\/title>/);

    // Independently re-walk the sitemap: every path must have a shell.
    const xml = readFileSync(join(dir, 'public/sitemap-core.xml'), 'utf8');
    const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1] ?? '').pathname.replace(/^\/Schemarick\/?/, '').replace(/\/$/, ''));
    for (const p of paths) {
      if (!p) continue;
      assert.ok(existsSync(join(dir, 'dist', p, 'index.html')), `missing shell for ${p}`);
    }

    // Titles are XML-escaped.
    const amp = D.CORE.find((c) => c.name.includes('&'));
    if (amp) {
      const shell = readFileSync(join(dir, 'dist/c', amp.slug, 'index.html'), 'utf8');
      assert.ok(shell.includes(amp.name.replace(/&/g, '&amp;')), 'ampersands are escaped in titles');
      assert.ok(!shell.includes('<title>' + amp.name + '</title>'), 'raw ampersand never lands in the title');
    }

    // Wrong VITE_BASE: assets are not under the configured subpath.
    writeTree(dir, { 'dist/index.html': template.replace('/Schemarick/assets/', '/assets/') });
    const mismatch = runNode(SCRIPTS('gen-path-shells.ts'), [], { cwd: dir, env: { SCHEMARICK_BASE_URL: BASE } });
    assert.equal(mismatch.status, 1);
    assert.match(mismatch.combined, /VITE_BASE mismatch/);

    // A sitemap path with no generated shell must fail loudly.
    writeTree(dir, {
      'dist/index.html': template,
      'public/sitemap-core.xml': xml.replace('</urlset>', '  <url><loc>' + BASE + '/c/does-not-exist/</loc><lastmod>2026-12-20</lastmod><priority>0.9</priority></url>\n</urlset>')
    });
    const missing = runNode(SCRIPTS('gen-path-shells.ts'), [], { cwd: dir, env: { SCHEMARICK_BASE_URL: BASE } });
    assert.equal(missing.status, 1);
    assert.match(missing.combined, /no shell for sitemap path \/c\/does-not-exist\//);
  } finally {
    cleanupTempDir(dir);
  }
});

/* ------------------------------------------------------------------ *
 * 0880: PWA upgrade path                                             *
 * ------------------------------------------------------------------ */

test('0880: service worker versioning and activate-time pruning handle a release upgrade', () => {
  const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8')) as { version: string };
  const sw = readFileSync(join(REPO_ROOT, 'public/sw.js'), 'utf8');
  const versionMatch = sw.match(/const SCHEMARICK_VERSION = '([^']+)'/);
  assert.ok(versionMatch, 'sw.js declares a version');
  assert.equal(versionMatch![1], pkg.version, 'sw version matches package.json');

  const staticName = (v: string) => `schemarick-static-v${v}`;
  const runtimeName = (v: string) => `schemarick-runtime-v${v}`;
  assert.ok(sw.includes('const STATIC = `schemarick-static-v${SCHEMARICK_VERSION}`;'));
  assert.ok(sw.includes('const RUNTIME = `schemarick-runtime-v${SCHEMARICK_VERSION}`;'));

  // Execute the *actual* prune expression from sw.js against a previous release's caches.
  const filter = sw.match(/ks\.filter\(\(k\) => (.+?)\)\.map\(/);
  assert.ok(filter, 'activate prune filter found');
  const keep = new Function('k', 'STATIC', 'RUNTIME', `return (${filter![1]});`) as (k: string, s: string, r: string) => boolean;
  const prev = '3.5.1';
  const current = versionMatch![1];
  const cachesBefore = [staticName(prev), runtimeName(prev), 'unrelated-app-cache', staticName(current), runtimeName(current)];
  // The filter selects caches to DELETE; everything else is kept.
  const deleted = cachesBefore.filter((k) => keep(k, staticName(current), runtimeName(current)));
  const kept = cachesBefore.filter((k) => !keep(k, staticName(current), runtimeName(current)));
  assert.deepEqual(deleted.sort(), [staticName(prev), runtimeName(prev)].sort(), 'only previous-release app caches are pruned');
  assert.deepEqual(kept.sort(), [staticName(current), runtimeName(current), 'unrelated-app-cache'].sort(), 'current and unrelated caches survive');

  // Stale incompatible JS/WASM can only be served if the shell is stale: navigation is network-first.
  assert.ok(sw.includes("fetch(request, { cache: 'reload' })"), 'navigations bypass the HTTP cache');
  assert.ok(sw.includes("caches.match(SHELL_PAGE)"), 'offline navigation falls back to the cached shell');
  assert.ok(sw.includes("request.destination") && sw.includes("'script'"), 'hashed scripts stay cache-first');
  assert.ok(sw.includes("application/wasm"), 'offline wasm fallback declares application/wasm');
  assert.ok(!sw.includes('importScripts('), 'no cross-version importScripts');

  const manifest = JSON.parse(readFileSync(join(REPO_ROOT, 'public/manifest.webmanifest'), 'utf8')) as { start_url: string; scope: string };
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');

  const check = runNode(SCRIPTS('check-pwa.ts'));
  assert.equal(check.status, 0, check.combined);
  assert.match(check.stdout, /PWA PASS/);
});

/* ------------------------------------------------------------------ *
 * 0874: cross-platform paths                                         *
 * ------------------------------------------------------------------ */

test('0874: path sanitizers normalize Windows, POSIX, spaces and non-ASCII names', () => {
  assert.equal(sanitizeZipEntryName('C:\\Users\\dev\\board.gbr'), 'Users/dev/board.gbr');
  assert.equal(sanitizeZipEntryName('..\\..\\evil.txt'), 'evil.txt');
  assert.equal(sanitizeZipEntryName('/abs/path/../x.txt'), 'abs/path/x.txt');
  assert.equal(sanitizeZipEntryName('folder/sub/file.gbr'), 'folder/sub/file.gbr');
  assert.equal(sanitizeZipEntryName('spaced dir/Ünïcode Ω.gbr'), 'spaced dir/Ünïcode Ω.gbr');
  assert.equal(sanitizeZipEntryName('bad:name*?.txt'), 'bad_name__.txt');
  assert.equal(sanitizeZipEntryName(''), 'file.bin');
  assert.deepEqual(Object.keys(sanitizeFiles({ '../secret.txt': 'x', 'C:\\abs.ino': 'x', 'ok.ino': 'y', 'Ω.txt': 'z' })), ['ok.ino']);

  // A real script running from a directory with spaces and non-ASCII characters.
  const root = makeTempDir('paths');
  const spaced = join(root, 'sub dir', 'ünïcode Ω');
  try {
    writeTree(spaced, {
      'package.json': JSON.stringify({ version: '2.0.0' }),
      'public/sw.js': "const SCHEMARICK_VERSION = '2.0.0';\n",
      'crates/sim-core/Cargo.toml': '[package]\nversion = "2.0.0"\n'
    });
    const res = runNode(SCRIPTS('sync-version.ts'), ['--check'], { cwd: spaced });
    assert.equal(res.status, 0, res.combined);
  } finally {
    cleanupTempDir(root);
  }

  const cross = runNode(SCRIPTS('check-crossplatform.ts'));
  assert.equal(cross.status, 0, cross.combined);
  assert.match(cross.stdout, /CROSSPLATFORM PASS/);
});

/* ------------------------------------------------------------------ *
 * 0891: deployed-URL smoke script against a local server             *
 * ------------------------------------------------------------------ */

interface SiteFile { body: string | Uint8Array; type: string; cache?: string }

function startSite(files: Record<string, SiteFile>): Promise<{ url: string; server: Server }> {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const path = decodeURIComponent(new URL(req.url ?? '/', 'http://local').pathname);
      const file = files[path] ?? files[path.replace(/\/$/, '/index.html')] ?? files[path.endsWith('/') ? path + 'index.html' : path];
      if (!file) {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('not found');
        return;
      }
      res.writeHead(200, { 'content-type': file.type, 'cache-control': file.cache ?? 'no-cache' });
      res.end(file.body);
    });
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      resolve({ url: `http://127.0.0.1:${port}/`, server });
    });
  });
}

const healthySite = (): Record<string, SiteFile> => ({
  '/index.html': {
    type: 'text/html',
    body: '<!doctype html><html><head><link rel="stylesheet" href="/assets/index-abc12345.css"></head><body><script type="module" src="/assets/index-abc12345.js"></script></body></html>'
  },
  '/assets/index-abc12345.js': { type: 'text/javascript', body: 'console.log(1);', cache: 'public, max-age=31536000, immutable' },
  '/assets/index-abc12345.css': { type: 'text/css', body: 'body{}', cache: 'public, max-age=31536000, immutable' },
  '/sw.js': { type: 'text/javascript', body: 'const SCHEMARICK_VERSION = "x";' },
  '/manifest.webmanifest': { type: 'application/manifest+json', body: '{"name":"Schemarick"}' }
});

test('0891: post-deploy-health passes a healthy origin, fails a broken asset and exits 2 on usage', async () => {
  const healthy = await startSite(healthySite());
  try {
    // Async spawn: the parent event loop must stay free to serve HTTP while the child runs.
    const res = await runNodeAsync(SCRIPTS('post-deploy-health.ts'), [healthy.url]);
    assert.equal(res.status, 0, res.combined);
    assert.match(res.stdout, /HEALTH PASS/);
  } finally {
    await new Promise<void>((resolve) => healthy.server.close(() => resolve()));
  }

  const broken = await startSite({
    ...healthySite(),
    '/index.html': { type: 'text/html', body: '<!doctype html><script src="/assets/missing-deadbeef.js"></script>' }
  });
  try {
    const res = await runNodeAsync(SCRIPTS('post-deploy-health.ts'), [broken.url]);
    assert.equal(res.status, 1, res.combined);
    assert.match(res.combined, /HEALTH FAIL/);
  } finally {
    await new Promise<void>((resolve) => broken.server.close(() => resolve()));
  }

  const usage = runNode(SCRIPTS('post-deploy-health.ts'), []);
  assert.equal(usage.status, 2);
  assert.match(usage.combined, /usage:/);
});

/* ------------------------------------------------------------------ *
 * 0892: dead-route crawler                                           *
 * ------------------------------------------------------------------ */

function distFixture(extra: Record<string, string | Uint8Array> = {}): string {
  const dir = makeTempDir('routes');
  const sitemap = '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    '<url><loc>https://example.test/Schemarick/</loc></url>' +
    '<url><loc>https://example.test/Schemarick/about/</loc></url>' +
    '<url><loc>https://example.test/Schemarick/c/demo/</loc></url>' +
    '</urlset>';
  writeTree(dir, {
    'dist/index.html': '<html><head><script src="/Schemarick/assets/app-12345678.js"></script><link href="/Schemarick/about/"></head><body><a href="c/demo/">demo</a></body></html>',
    'dist/about/index.html': '<html><body><a href="../">home</a><a href="/Schemarick/c/demo/">demo</a></body></html>',
    'dist/c/demo/index.html': '<html><body><a href="/Schemarick/">home</a></body></html>',
    'dist/assets/app-12345678.js': 'console.log(1)',
    'dist/404.html': '<html><body><a href="/Schemarick/">home</a></body></html>',
    'dist/sitemap-core.xml': sitemap,
    ...extra
  });
  return dir;
}

test('0892: dead-route crawler accepts a fully linked dist and rejects broken links or sitemap routes', () => {
  const okDir = distFixture();
  const brokenDir = distFixture({ 'dist/about/index.html': '<html><body><a href="/Schemarick/missing/">gone</a></body></html>' });
  const sitemapDir = distFixture({ 'dist/sitemap-core.xml': '<?xml version="1.0"?><urlset><url><loc>https://example.test/Schemarick/nowhere/</loc></url></urlset>' });
  const noDist = makeTempDir('routes-empty');
  try {
    const ok = runNode(SCRIPTS('check-dead-routes.ts'), ['--root', join(okDir, 'dist'), '--sitemap', join(okDir, 'dist/sitemap-core.xml')]);
    assert.equal(ok.status, 0, ok.combined);
    assert.match(ok.stdout, /DEAD-ROUTE PASS/);

    const broken = runNode(SCRIPTS('check-dead-routes.ts'), ['--root', join(brokenDir, 'dist'), '--sitemap', join(brokenDir, 'dist/sitemap-core.xml')]);
    assert.equal(broken.status, 1, broken.combined);
    assert.match(broken.combined, /missing internal target: \/Schemarick\/missing\//);

    const sitemap = runNode(SCRIPTS('check-dead-routes.ts'), ['--root', join(sitemapDir, 'dist'), '--sitemap', join(sitemapDir, 'dist/sitemap-core.xml')]);
    assert.equal(sitemap.status, 1, sitemap.combined);
    assert.match(sitemap.combined, /sitemap entry has no route shell/);

    const empty = runNode(SCRIPTS('check-dead-routes.ts'), ['--root', join(noDist, 'dist')]);
    assert.equal(empty.status, 1);
    assert.match(empty.combined, /run the Vite build first/);
  } finally {
    cleanupTempDir(okDir);
    cleanupTempDir(brokenDir);
    cleanupTempDir(sitemapDir);
    cleanupTempDir(noDist);
  }
});
