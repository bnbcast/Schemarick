/* Dead-route crawler over a built dist/ (hardening 0892).
 * Verifies that:
 *   - every internal href/src in every emitted HTML file resolves to a real file
 *     or a directory shell (dist/<route>/index.html), and
 *   - every sitemap <loc> path has a matching route shell (or the root shell).
 * External origins, data:, mailto:, javascript:, query strings and fragments are
 * ignored. Run after `npm run build` + scripts/gen-path-shells.ts:
 *   node --experimental-strip-types scripts/check-dead-routes.ts [--root dist]
 *     [--sitemap public/sitemap-core.xml]
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, normalize, relative, resolve, dirname, sep } from 'node:path';

const args = process.argv.slice(2);
function argValue(flag: string, fallback: string): string {
  const eq = args.find((a) => a.startsWith(flag + '='));
  if (eq) return eq.slice(flag.length + 1);
  const i = args.indexOf(flag);
  const value = i >= 0 ? args[i + 1] : undefined;
  if (value) return value;
  return fallback;
}
const ROOT = argValue('--root', 'dist');
const SITEMAP = argValue('--sitemap', existsSync(join(ROOT, 'sitemap-core.xml')) ? join(ROOT, 'sitemap-core.xml') : 'public/sitemap-core.xml');

if (!existsSync(join(ROOT, 'index.html'))) {
  console.error(`FAIL no ${ROOT}/index.html - run the Vite build first`);
  process.exit(1);
}

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]
  );
}

const htmlFiles = walk(ROOT).filter((f) => f.endsWith('.html'));
let failures = 0;
function fail(message: string): void {
  console.log('FAIL ' + message);
  failures++;
}

/** Resolve a URL path (as served) to a file inside dist/, trying the deploy base handling. */
function resolveRoute(pathname: string): string | null {
  let path = pathname.replace(/\\/g, '/');
  try { path = decodeURIComponent(path); } catch { /* keep raw */ }
  const clean = path.replace(/^\/+/, '');
  const variants = [clean];
  const firstSlash = clean.indexOf('/');
  // Deploys under a subpath (e.g. /Schemarick/) link with the base prefix; try without it too.
  if (firstSlash > 0) variants.push(clean.slice(firstSlash + 1));
  for (const variant of variants) {
    const target = resolve(ROOT, variant);
    if (target !== resolve(ROOT) && !target.startsWith(resolve(ROOT) + sep)) continue;
    if (existsSync(target) && statSync(target).isFile()) return target;
    if (existsSync(join(target, 'index.html'))) return join(target, 'index.html');
  }
  return null;
}

const ATTR = /(?:href|src)\s*=\s*"([^"]+)"/g;
for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8');
  for (const match of html.matchAll(ATTR)) {
    const raw = (match[1] ?? '').trim();
    if (!raw || raw.startsWith('#') || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw)) continue; // external / data / mailto / javascript
    const pathname = raw.split(/[?#]/)[0];
    if (!pathname) continue;
    const isAbsolute = pathname.startsWith('/');
    const target = isAbsolute
      ? resolveRoute(pathname)
      : resolveRoute('/' + relative(ROOT, join(dirname(file), pathname)).replace(/\\/g, '/'));
    if (!target) fail(`${relative(process.cwd(), file)} references missing internal target: ${raw}`);
  }
}

if (existsSync(SITEMAP)) {
  const xml = readFileSync(SITEMAP, 'utf8');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).filter((u): u is string => u !== undefined);
  if (!locs.length) fail(`${SITEMAP} has no <loc> entries`);
  for (const loc of locs) {
    let pathname: string;
    try { pathname = new URL(loc).pathname; } catch { fail(`sitemap loc is not an absolute URL: ${loc}`); continue; }
    const clean = pathname.replace(/^\/+|\/+$/g, '');
    if (!clean) continue; // root is index.html itself
    if (!resolveRoute(pathname)) fail(`sitemap entry has no route shell: ${loc}`);
  }
  console.log(`sitemap entries checked: ${locs.length}`);
} else {
  console.log(`NOTE no sitemap at ${SITEMAP} - sitemap coverage skipped`);
}

if (failures) {
  console.error(`DEAD-ROUTE FAIL (${failures} issue(s))`);
  process.exit(1);
}
console.log(`DEAD-ROUTE PASS (${htmlFiles.length} HTML shells crawled)`);
