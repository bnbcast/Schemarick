/* CI step summary (hardening 0946): bundle sizes, test counts, coverage,
   DRC-related test pass rate and WASM size, written to $GITHUB_STEP_SUMMARY.
   Inputs (all optional):
     node_modules/.cache/schemarick/bundle-stats.json  (Vite bundle stats plugin)
     test-output.tap                                   (npm run test:unit | tee)
     coverage-output.tap                               (node --experimental-test-coverage --test ...)
     dist/wasm/**\/*.wasm                               (Rust sim-core, built in deploy)
   Run: node --experimental-strip-types scripts/ci-summary.ts */
import { readFileSync, existsSync, appendFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const out: string[] = ['## CI summary', ''];
const kib = (n: number) => (n / 1024).toFixed(1) + ' KiB';

const statsPath = 'node_modules/.cache/schemarick/bundle-stats.json';
if (existsSync(statsPath)) {
  const stats = JSON.parse(readFileSync(statsPath, 'utf8'));
  const gz = stats.chunks.reduce((n: number, c: { gzipBytes: number }) => n + c.gzipBytes, 0);
  const br = stats.chunks.reduce((n: number, c: { brotliBytes: number }) => n + c.brotliBytes, 0);
  out.push('### Bundle', '', `- ${stats.chunks.length} JS chunks: **${kib(gz)} gzip**, ${kib(br)} brotli`, '');
  out.push('| chunk | gzip | brotli |', '| --- | ---: | ---: |');
  for (const c of [...stats.chunks].sort((a: any, b: any) => b.gzipBytes - a.gzipBytes).slice(0, 6)) {
    out.push(`| ${c.name} | ${kib(c.gzipBytes)} | ${kib(c.brotliBytes)} |`);
  }
  if (stats.duplicates?.length) out.push('', `- **Duplicate modules across chunks: ${stats.duplicates.length}**`);
  out.push('');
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
  out.push('### Tests', '', `- Unit suites: **${pass}/${tests} passed**, ${fail} failed`);
  const drc = tap.split(/\r?\n/).filter((l) => /^(ok|not ok) \d+ - .*drc/i.test(l));
  if (drc.length) {
    const drcPass = drc.filter((l) => l.startsWith('ok ')).length;
    out.push(`- DRC-related tests: **${drcPass}/${drc.length} passed** (no dedicated DRC corpus harness yet)`);
  }
  out.push('');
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
