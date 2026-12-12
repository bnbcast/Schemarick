/* Generate per-route static shells (200) + 404 catch-all for GitHub Pages (CI spec B+A1).
   Runs after vite build: copies dist/index.html into directory shells so deep path URLs
   (/Schemarick/c/esp32-devkit/, /Schemarick/studio/, ...) serve 200 instead of 404.
   The app shell boots identically everywhere; the router reads location.pathname.
   Asserts: built assets use the expected absolute base; every sitemap <loc> path has a shell. */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
const require = createRequire(import.meta.url);
const D = require('../data.js');
const LEARN = require('../learn.js');

const BASE = (process.env.SCHEMARICK_BASE_URL || process.env.SITEMAP_BASE_URL || 'https://bnbcast.github.io/Schemarick').replace(/\/$/, '');
const basePath = new URL(BASE).pathname.replace(/\/$/, ''); // '/Schemarick' or ''
const html = readFileSync('dist/index.html', 'utf8');

if (basePath && !html.includes(basePath + '/assets/')) {
  console.error('FAIL gen-path-shells: dist/index.html assets are not absolute under ' + basePath + ' (VITE_BASE mismatch?)');
  process.exit(1);
}

function shellFor(routePath, title) {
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
  { route: 'projects/', title: 'Projects | Schemarick' },
  { route: 'about/', title: 'About | Schemarick' }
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

// Assert every sitemap <loc> path resolves to a shell (or root).
const sitemap = readFileSync('public/sitemap-core.xml', 'utf8');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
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
console.log('gen-path-shells: ' + written + ' route shells + 404.html written; ' + locs.length + ' sitemap locs verified');
