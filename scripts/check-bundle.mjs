/* Bundle budget gate over dist/assets (BH/AN): fail if JS/CSS gzip budgets exceeded. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
const FAIL = { jsGzip: 990000, cssGzip: 22000, totalRaw: 3550000 }; // Bumped 2026-12-19 for v1.6.8 (live voltages, 5-layer Gerber, power budget, 3D PCB, layout undo/persist). See git log / CHANGELOG.md for earlier bumps.
function walk(d) {
  return readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
}
let files;
try { files = walk('dist'); } catch (e) { console.error('FAIL no dist/ â€” run build first'); process.exit(1); }
if (!files.some((f) => f.endsWith('.html'))) { console.error('FAIL no dist/index.html â€” run build first'); process.exit(1); }
let js = 0, css = 0, total = 0, fail = false, shellCount = 0;
for (const f of files) {
  const norm = f.replace(/\\/g, '/');
  // Generated per-route shells (gen-path-shells.mjs) are copies of index.html â€” count once, via index.
  if (/dist\/(c|concepts|studio|explore|learn|quiz|tools|projects)(\/.+)?\/index\.html$/.test(norm) || /dist\/404\.html$/.test(norm)) { shellCount++; continue; }
  if (/dist\/wasm\//.test(norm)) { console.log('WASM ' + f + ' raw=' + statSync(f).size); continue; }
  const b = readFileSync(f); const g = gzipSync(b).length; total += b.length;
  let bad = false;
  if (/\.js$/.test(f)) { js += g; bad = g > FAIL.jsGzip; }
  if (/\.css$/.test(f)) { css += g; bad = g > FAIL.cssGzip; }
  console.log((bad ? 'OVER ' : '    ') + f + ' raw=' + b.length + ' gzip=' + g);
  fail = fail || bad;
}
console.log(`route shells excluded: ${shellCount}`);
console.log(`JS gzip=${js} CSS gzip=${css} total raw=${total}`);
if (js > FAIL.jsGzip || css > FAIL.cssGzip || total > FAIL.totalRaw) fail = true;
console.log(fail ? 'BUNDLE FAIL' : 'BUNDLE PASS');
process.exit(fail ? 1 : 0);
