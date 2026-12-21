/* Post-build dist hygiene (hardening 0933, 0942, 0949):
   - no localhost / loopback dev URLs shipped in the bundle
   - no absolute developer paths (C:\Users\..., /home/..., /Users/...) in JS/CSS/HTML/WASM
   - every asset referenced by index.html exists, and no emitted asset is orphaned
   - build output (dist/, public/wasm/) is never committed to git
   Run after a Vite build: node --experimental-strip-types scripts/check-dist.ts */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, basename } from 'node:path';

let failures = 0;
function fail(label: string): void {
  console.log('FAIL ' + label);
  failures++;
}

function walk(d: string): string[] {
  return readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
}

if (!existsSync('dist/index.html')) {
  console.error('FAIL no dist/index.html — run the Vite build first');
  process.exit(1);
}

const files = walk('dist');
const textFiles = files.filter((f) => /\.(js|css|html|json|xml|txt|svg|webmanifest)$/.test(f) && !f.endsWith('.map'));
const binaryFiles = files.filter((f) => f.endsWith('.wasm'));

const DEV_URL = /(?:https?:\/\/)(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d{2,5})?|(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]):\d{2,5}/g;
// ws://localhost:8765 is the intentional local hardware-bridge default (user's own machine), not a dev leftover.
const ALLOWED_DEV_URL = /^(?:(?:ws|wss|http):\/\/)?(?:localhost|127\.0\.0\.1):8765$/;
const LOCAL_PATH = /(?:[A-Za-z]:[\\/]Users[\\/][^\\/\s"']+|\/Users\/[^/\s"']+|\/home\/[^/\s"']+)/g;

for (const f of textFiles) {
  const text = readFileSync(f, 'utf8');
  for (const m of text.matchAll(DEV_URL)) {
    if (!ALLOWED_DEV_URL.test(m[0])) fail(`dev URL "${m[0]}" in ${f}`);
  }
  for (const m of text.matchAll(LOCAL_PATH)) fail(`absolute developer path "${m[0]}" in ${f}`);
}

// --- 0923: no dev-only harness/debug artifacts may survive tree-shaking.
const DEV_MARKERS: Array<[string, RegExp]> = [
  ['unreplaced import.meta.env', /import\.meta\.env/g],
  ['console.assert', /console\.assert\(/g],
  ['Vite dev client', /@vite\/client/g],
  ['React refresh runtime', /@react-refresh/g],
  ['Vite HMR ping', /__vite_ping/g],
  ['mock harness marker', /__(?:MOCK|TEST)_HARNESS__/g]
];
for (const f of textFiles.filter((t) => t.endsWith('.js'))) {
  const text = readFileSync(f, 'utf8');
  for (const [label, re] of DEV_MARKERS) {
    const hits = [...text.matchAll(re)].length;
    if (hits) fail(`${label} (${hits}x) survived in ${f}`);
  }
}
for (const f of binaryFiles) {
  const raw = readFileSync(f).toString('latin1');
  for (const m of raw.matchAll(LOCAL_PATH)) fail(`absolute developer path "${m[0]}" in ${f}`);
}

// --- asset integrity: index.html references must exist, emitted assets must be referenced.
const html = readFileSync('dist/index.html', 'utf8');
const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1] ?? '')
  .filter((u) => !/^(data:|#|https?:|mailto:)/.test(u));
for (const ref of refs) {
  const clean = (ref.split('?')[0] ?? '').replace(/^\/+/, '');
  const candidates = [clean];
  const firstSlash = clean.indexOf('/');
  if (firstSlash > 0) candidates.push(clean.slice(firstSlash + 1)); // drop deploy base, e.g. Schemarick/
  if (!candidates.some((c) => existsSync(join('dist', c)))) fail(`index.html references missing asset: ${ref}`);
}

const allText = textFiles.map((f) => readFileSync(f, 'utf8')).join('\n');
for (const f of files) {
  const norm = f.replace(/\\/g, '/');
  if (!/^dist\/assets\/[^/]+\.(js|css)$/.test(norm)) continue;
  const name = basename(f);
  if (!allText.includes(name)) fail(`orphaned build asset (not referenced anywhere): ${norm}`);
}

// --- generated artifacts must not be committed.
function gitLsFiles(path: string): string[] {
  try { return execFileSync('git', ['ls-files', path], { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean); }
  catch (e) { console.log('NOTE git not available — skipping tracked-artifact check'); return []; }
}
for (const tracked of gitLsFiles('dist')) fail(`build output is tracked in git: ${tracked}`);
for (const tracked of gitLsFiles('public/wasm')) fail(`generated WASM is tracked in git (build it in CI): ${tracked}`);

if (failures) {
  console.error(`DIST FAIL (${failures} issue(s))`);
  process.exit(1);
}
console.log(`DIST PASS (${files.length} files scanned)`);
