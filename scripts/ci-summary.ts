/* CI step summary (hardening 0946): bundle sizes + delta vs the committed
   baseline, test counts, coverage, DRC parity-corpus pass rate and WASM size,
   written to $GITHUB_STEP_SUMMARY.
   Inputs (all optional):
     node_modules/.cache/schemarick/bundle-stats.json  (Vite bundle stats plugin)
     scripts/bundle-baseline.json                      (--write-baseline refreshes it)
     test-output.tap                                   (npm run test:unit | tee)
     coverage-output.tap                               (node --experimental-test-coverage --test ...)
     dist/wasm/**\/*.wasm                               (Rust sim-core, built in deploy)
   Run: node --experimental-strip-types scripts/ci-summary.ts [--write-baseline] */
import { readFileSync, existsSync, appendFileSync, readdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { verifyDrcParityCorpus } from '../src/studio/drc-parity.ts';

const out: string[] = ['## CI summary', ''];
const kib = (n: number) => (n / 1024).toFixed(1) + ' KiB';
const args = process.argv.slice(2);

interface CategorySize { gzip: number; brotli: number }
type Baseline = { version: number; categories: Record<string, CategorySize>; wasm?: CategorySize };

/** Stable bundle category for a chunk name from the Vite stats plugin. */
function categoryOf(name: string): string {
  if (name === 'index') return 'shell';
  if (name === 'Studio') return 'studio';
  if (name === 'viewer3d') return 'viewer3d';
  if (name === 'catalog') return 'catalog';
  if (name === 'react' || name === 'vendor') return 'vendor';
  if (name === 'hardware-art') return 'hardware-art';
  return 'optional';
}

const statsPath = 'node_modules/.cache/schemarick/bundle-stats.json';
const baselinePath = 'scripts/bundle-baseline.json';
let categories: Record<string, CategorySize> = {};
if (existsSync(statsPath)) {
  const stats = JSON.parse(readFileSync(statsPath, 'utf8'));
  const gz = stats.chunks.reduce((n: number, c: { gzipBytes: number }) => n + c.gzipBytes, 0);
  const br = stats.chunks.reduce((n: number, c: { brotliBytes: number }) => n + c.brotliBytes, 0);
  out.push('### Bundle', '', `- ${stats.chunks.length} JS chunks: **${kib(gz)} gzip**, ${kib(br)} brotli`, '');
  for (const c of stats.chunks as Array<{ name: string; gzipBytes: number; brotliBytes: number }>) {
    const cat = categoryOf(c.name);
    const t = categories[cat] ?? (categories[cat] = { gzip: 0, brotli: 0 });
    t.gzip += c.gzipBytes;
    t.brotli += c.brotliBytes;
  }
  out.push('| chunk | gzip | brotli |', '| --- | ---: | ---: |');
  for (const c of [...stats.chunks].sort((a: any, b: any) => b.gzipBytes - a.gzipBytes).slice(0, 6)) {
    out.push(`| ${c.name} | ${kib(c.gzipBytes)} | ${kib(c.brotliBytes)} |`);
  }
  if (stats.duplicates?.length) out.push('', `- **Duplicate modules across chunks: ${stats.duplicates.length}**`);
  out.push('');
}

const baseline: Baseline | null = existsSync(baselinePath)
  ? JSON.parse(readFileSync(baselinePath, 'utf8'))
  : null;
if (Object.keys(categories).length) {
  if (args.includes('--write-baseline')) {
    writeFileSync(baselinePath, JSON.stringify({ version: 1, categories }, null, 2) + '\n');
    out.push(`- Bundle baseline written to \`${baselinePath}\``, '');
  } else if (baseline) {
    out.push('### Bundle delta vs baseline', '', '| category | gzip now | gzip base | delta |', '| --- | ---: | ---: | ---: |');
    for (const cat of Object.keys(categories).sort()) {
      const now = categories[cat]?.gzip ?? 0;
      const base = baseline.categories[cat]?.gzip ?? 0;
      const delta = now - base;
      out.push(`| ${cat} | ${kib(now)} | ${kib(base)} | ${delta > 0 ? '+' : ''}${kib(delta)} |`);
    }
    out.push('');
  } else {
    out.push(`- No bundle baseline yet: run \`node --experimental-strip-types scripts/ci-summary.ts --write-baseline\``, '');
  }
}

function tapText(path: string): string {
  return existsSync(path) ? readFileSync(path, 'utf8') : '';
}
const tap = tapText('test-output.tap');
const count = (text: string, key: string) => {
  const m = text.match(new RegExp(`^# ${key} (\\d+)$`, 'm'));
  return m ? Number(m[1]) : null;
};
const tests = count(tap, 'tests');
const pass = count(tap, 'pass');
const fail = count(tap, 'fail');
if (tests !== null) {
  out.push('### Tests', '', `- Unit suites: **${pass}/${tests} passed**, ${fail} failed`, '');
}

// DRC parity corpus: the shared cross-engine goldens, executed here directly
// (not scraped from test names) so the summary always has a real pass rate.
const corpusPath = 'crates/sim-core/include/drc-parity-corpus.txt';
if (existsSync(corpusPath)) {
  const verified = verifyDrcParityCorpus(readFileSync(corpusPath, 'utf8'));
  const passed = verified.diffs.filter((entry) => entry.diff.equal).length;
  out.push('### DRC parity corpus', '', `- **${passed}/${verified.diffs.length} cases passed**${verified.pass ? '' : ' (MISMATCHES)'}`, '');
}

const coverage = tapText('coverage-output.tap');
const covLine = coverage.match(/^# all files\s+\|\s+([\d.]+)\s+\|\s+([\d.]+)\s+\|\s+([\d.]+)/m);
out.push('### Coverage', '', covLine
  ? `- Line **${covLine[1]}%**, branch ${covLine[2]}%, functions ${covLine[3]}% (node --experimental-test-coverage)`
  : '- Not collected in this job', '');

let wasmSize = 0;
function walk(d: string): string[] {
  return readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
}
if (existsSync('dist/wasm')) {
  for (const f of walk('dist/wasm')) if (f.endsWith('.wasm')) wasmSize += gzipSync(readFileSync(f)).length;
}
out.push('### WASM', '', wasmSize ? `- sim-core: ${kib(wasmSize)} gzip` : '- Not built in this job (built in deploy.yml / rust-sim-core.yml)', '');

const summary = out.join('\n') + '\n';
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  console.log('ci-summary: written to $GITHUB_STEP_SUMMARY');
} else {
  console.log(summary);
}
