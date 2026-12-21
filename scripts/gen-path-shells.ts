/* Generate per-route static shells (200) + 404 catch-all for GitHub Pages (CI spec B+A1).
   Runs after vite build: copies dist/index.html into directory shells so deep path URLs
   (/Schemarick/c/esp32-devkit/, /Schemarick/studio/, ...) serve 200 instead of 404.
   The app shell boots identically everywhere; the router reads location.pathname.
   Asserts: built assets use the expected absolute base; every sitemap <loc> path has a shell. */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import D from '../src/core/data.ts';
import LEARN from '../src/core/learn.ts';

const BASE = (process.env.SCHEMARICK_BASE_URL || process.env.SITEMAP_BASE_URL || 'https://bnbcast.github.io/Schemarick').replace(/\/$/, '');
const basePath = new URL(BASE).pathname.replace(/\/$/, ''); // '/Schemarick' or ''
const html = readFileSync('dist/index.html', 'utf8');

if (basePath && !html.includes(basePath + '/assets/')) {
  console.error('FAIL gen-path-shells: dist/index.html assets are not absolute under ' + basePath + ' (VITE_BASE mismatch?)');
  process.exit(1);
}

function shellFor(routePath: string, title?: string): string {
  let h = html;
  h = h.replace(/(rel="canonical" href=")[^"]+(")/, '$1' + BASE + routePath + '$2');
  h = h.replace(/(property="og:url" content=")[^"]+(")/, '$1' + BASE + routePath + '$2');
  if (title) h = h.replace(/<title>[^<]*<\/title>/, '<title>' + title.replace(/&/g, '&amp;') + '</title>');
  return h;
}

const FIXed = [
  { route: 'studio/', title: 'Circuit Studio | Schemarick' },
  { route: 'explore/', title: 'Explore components | Schemarick' },
  { route: 'learn/', title: 'Learn electronics | Schemarick' },
  { route: 'concepts/', title: 'Concepts | Schemarick' },
  { route: 'quiz/', title: 'Quiz | Schemarick' },
  { route: 'tools/', title: 'Calculators | Schemarick' },
  { route: 'projects/', title: 'Projects | Schemarick' }
];
const routes = FIXed.slice();
D.CORE.forEach((c) => routes.push({ route: 'c/' + c.slug + '/', title: c.name + ' | Schemarick' }));
LEARN.CONCEPTS.forEach((c) => routes.push({ route: 'concepts/' + c.id + '/', title: c.title + ' | Schemarick' }));

let written = 0;
routes.forEach(({ route, title }) => {
  const dir = join('dist', route);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), shellFor('/' + route, title));
  written++;
});

// Catch-all: GH Pages serves dist/404.html (404 status, shell body) for unmatched paths —
// the router boots from location.pathname.
writeFileSync(join('dist', '404.html'), html);

/* Platform SPA fallback configs (hardening 0921). Netlify and Cloudflare Pages both
   read _redirects/_headers from the publish root; GitHub Pages uses 404.html above.
   Existing files win over the rewrite, so hashed assets are served normally. */
const prefix = basePath; // '' for a root deploy, '/Schemarick' for the Pages project site
writeFileSync(join('dist', '_redirects'), `${prefix}/*  ${prefix}/index.html  200\n`);
const headerRules: Array<[string, string[]]> = [
  [`${prefix}/assets/*`, ['Cache-Control: public, max-age=31536000, immutable']],
  [`${prefix}/index.html`, ['Cache-Control: no-cache']],
  [`${prefix}/`, ['Cache-Control: no-cache']],
  [`${prefix}/sw.js`, ['Cache-Control: no-cache']],
  [`${prefix}/manifest.webmanifest`, ['Cache-Control: no-cache']],
  [`${prefix}/wasm/*`, ['Cache-Control: no-cache']]
];
writeFileSync(join('dist', '_headers'),
  headerRules.map(([path, headers]) => `${path}\n${headers.map((h) => '  ' + h).join('\n')}`).join('\n\n') + '\n');

// The 404 shell must actually boot the app (module entry), not just render.
const notFound = readFileSync(join('dist', '404.html'), 'utf8');
if (!/<script type="module"/.test(notFound)) {
  console.error('FAIL gen-path-shells: dist/404.html is not a bootable app shell');
  process.exit(1);
}
if (basePath && !notFound.includes(basePath + '/assets/')) {
  console.error('FAIL gen-path-shells: dist/404.html does not reference assets under ' + basePath);
  process.exit(1);
}

// Assert every sitemap <loc> path resolves to a shell (or root).
const sitemap = readFileSync('public/sitemap-core.xml', 'utf8');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u): u is string => u !== undefined);
let missing = 0;
locs.forEach((loc) => {
  let p;
  try { p = new URL(loc).pathname; } catch (e) { return; }
  if (basePath && p.startsWith(basePath)) p = p.slice(basePath.length);
  if (p === '' || p === '/') return;
  const file = join('dist', p, 'index.html');
  if (!existsSync(file)) { console.error('FAIL gen-path-shells: no shell for sitemap path ' + p); missing++; }
});
if (missing) process.exit(1);
console.log('gen-path-shells: ' + written + ' route shells + 404.html + _redirects/_headers written; ' + locs.length + ' sitemap locs verified');
