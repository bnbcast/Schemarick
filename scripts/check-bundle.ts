/* Bundle budget gate over dist/ (hardening 0901/0902).
   Separate gzip + brotli ceilings per code bundle category:
     shell      – initial app shell (entry JS + entry CSS + index.html)
     studio     – Studio core chunk
     viewer3d   – 3D viewer / PCB photo pane (heavy optional)
     catalog    – component catalog data
     wasm       – Rust sim-core .wasm binary
     vendor     – React/vendor runtime
     hardware-art, optional – other lazy JS/CSS panes
   Non-code static files (images, icons, sitemap, service worker, headers)
   are reported separately and are not charged against the JS pane budgets.
   Chunk names come from node_modules/.cache/schemarick/bundle-stats.json
   (emitted by the schemarick:bundle-stats Vite plugin). Source maps are
   excluded: they are hidden, stripped from the deployed artifact and uploaded
   separately by deploy.yml. */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import { join } from 'node:path';

type Budget = { gzip: number; brotli: number };
const KiB = 1024;
const BUDGETS: Record<string, Budget> = {
  shell: { gzip: 110 * KiB, brotli: 95 * KiB },
  studio: { gzip: 270 * KiB, brotli: 220 * KiB },
  viewer3d: { gzip: 40 * KiB, brotli: 36 * KiB },
  catalog: { gzip: 720 * KiB, brotli: 540 * KiB },
  wasm: { gzip: 512 * KiB, brotli: 500 * KiB },
  vendor: { gzip: 60 * KiB, brotli: 55 * KiB },
  'hardware-art': { gzip: 100 * KiB, brotli: 88 * KiB },
  optional: { gzip: 175 * KiB, brotli: 155 * KiB }
};
const REQUIRED = ['shell', 'studio', 'viewer3d', 'catalog'];
const STATS = 'node_modules/.cache/schemarick/bundle-stats.json';

function walk(d: string): string[] {
  return readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
}

const nameByFile = new Map<string, string>();
if (existsSync(STATS)) {
  const stats = JSON.parse(readFileSync(STATS, 'utf8'));
  for (const c of stats.chunks) nameByFile.set('dist/' + c.file.replace(/\\/g, '/'), c.name);
} else {
  console.warn('NOTE no ' + STATS + ' — run the Vite build first; falling back to filename categories');
}

function categoryOf(norm: string): string {
  if (/\.map$/.test(norm)) return 'sourcemap';
  if (/\.wasm$/.test(norm) || /\/wasm\/[^/]+\.m?js$/.test(norm)) return 'wasm';
  if (/\.html$/.test(norm)) return 'shell'; // index.html (route shells are excluded by the caller)
  const name = nameByFile.get(norm);
  if (name) {
    if (name === 'index') return 'shell';
    if (name === 'Studio') return 'studio';
    if (name === 'viewer3d') return 'viewer3d';
    if (name === 'catalog') return 'catalog';
    if (name === 'react' || name === 'vendor') return 'vendor';
    if (name === 'hardware-art') return 'hardware-art';
    return 'optional';
  }
  if (/\/index-[^/]+\.css$/.test(norm)) return 'shell';
  if (/\/sw\.js$/.test(norm)) return 'static';
  if (/\.(css|m?js)$/.test(norm)) return 'optional';
  return 'static';
}

let files: string[];
try { files = walk('dist'); } catch (e) { console.error('FAIL no dist/ — run build first'); process.exit(1); }
if (!files.some((f) => f.endsWith('.html'))) { console.error('FAIL no dist/index.html — run build first'); process.exit(1); }

const totals: Record<string, { gzip: number; brotli: number; raw: number; files: number }> = {};
let shellCount = 0;
let staticCount = 0;
for (const f of files) {
  const norm = f.replace(/\\/g, '/');
  // Generated per-route shells (gen-path-shells.ts) are copies of index.html.
  if (/dist\/(c|concepts|studio|explore|learn|quiz|tools|projects)(\/.+)?\/index\.html$/.test(norm) || /dist\/404\.html$/.test(norm)) { shellCount++; continue; }
  const cat = categoryOf(norm);
  if (cat === 'sourcemap') continue;
  if (cat === 'static') { staticCount++; continue; }
  const b = readFileSync(f);
  const t = totals[cat] || (totals[cat] = { gzip: 0, brotli: 0, raw: 0, files: 0 });
  t.gzip += gzipSync(b).length;
  t.brotli += brotliCompressSync(b).length;
  t.raw += b.length;
  t.files++;
}

let fail = false;
const kib = (n: number) => (n / KiB).toFixed(1);
console.log('category        files      gzip  (budget)      brotli  (budget)   status');
for (const cat of Object.keys(BUDGETS)) {
  const t = totals[cat];
  const b = BUDGETS[cat];
  if (!b) continue;
  if (!t) {
    if (REQUIRED.includes(cat)) { console.log(`${cat.padEnd(15)} MISSING (required)`); fail = true; }
    else if (cat === 'wasm') console.log(`${cat.padEnd(15)}      0  absent (local build without Rust core; enforced in deploy)`);
    else console.log(`${cat.padEnd(15)}      0  absent`);
    continue;
  }
  const over = t.gzip > b.gzip || t.brotli > b.brotli;
  fail = fail || over;
  console.log(`${cat.padEnd(15)} ${String(t.files).padStart(5)} ${kib(t.gzip).padStart(9)} (${kib(b.gzip).padStart(7)}) ${kib(t.brotli).padStart(11)} (${kib(b.brotli).padStart(7)})   ${over ? 'OVER' : 'ok'}`);
}
for (const [cat, t] of Object.entries(totals)) {
  if (!BUDGETS[cat]) console.log(`uncategorized ${cat}: files=${t.files} gzip=${t.gzip}`);
}
console.log(`route shells excluded: ${shellCount}; static assets excluded: ${staticCount}`);
if (fail) {
  console.error('BUNDLE FAIL');
  process.exit(1);
}
console.log('BUNDLE PASS');
