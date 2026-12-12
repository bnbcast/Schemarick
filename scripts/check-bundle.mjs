/* Bundle budget gate over dist/assets (BH/AN): fail if JS/CSS gzip budgets exceeded. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
const FAIL = { jsGzip: 205000, cssGzip: 15000, totalRaw: 750000 }; // raised 2026-12: lazy Learn chunk + Studio tutor/editor work
function walk(d) {
  return readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
}
let files;
try { files = walk('dist'); } catch (e) { console.error('FAIL no dist/ — run build first'); process.exit(1); }
if (!files.some((f) => f.endsWith('.html'))) { console.error('FAIL no dist/index.html — run build first'); process.exit(1); }
let js = 0, css = 0, total = 0, fail = false;
for (const f of files) {
  const b = readFileSync(f); const g = gzipSync(b).length; total += b.length;
  let bad = false;
  if (/\.js$/.test(f)) { js += g; bad = g > FAIL.jsGzip; }
  if (/\.css$/.test(f)) { css += g; bad = g > FAIL.cssGzip; }
  console.log((bad ? 'OVER ' : '    ') + f + ' raw=' + b.length + ' gzip=' + g);
  fail = fail || bad;
}
console.log(`JS gzip=${js} CSS gzip=${css} total raw=${total}`);
if (js > FAIL.jsGzip || css > FAIL.cssGzip || total > FAIL.totalRaw) fail = true;
console.log(fail ? 'BUNDLE FAIL' : 'BUNDLE PASS');
process.exit(fail ? 1 : 0);
