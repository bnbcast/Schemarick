/* Root + subpath build verification (hardening 0890).
 *
 * Builds the app twice into temp dirs - VITE_BASE=/ and VITE_BASE=/Schemarick/ - then
 * checks that every local asset referenced by index.html exists, is served with the
 * right MIME type, and that a tiny static server can boot the shell from both bases.
 *
 *   node --experimental-strip-types scripts/check-build-bases.ts
 */
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { makeTempDir, REPO_ROOT } from '../tests/domain18-helpers.ts';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json'
};

/** Local (same-origin) asset references from an index.html shell, in document order. */
export function assetRefs(html: string): string[] {
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((u): u is string => u !== undefined);
  return refs.filter((u) => !/^(?:data:|#|https?:|mailto:|javascript:)/i.test(u));
}

/** Problems with the references for a given deploy base ('/' or '/Schemarick/'). */
export function validateBaseRefs(refs: readonly string[], base: string): string[] {
  const problems: string[] = [];
  const normalizedBase = base.endsWith('/') ? base : base + '/';
  const assetRefs = refs.filter((r) => /\/assets\/|\.(?:js|css)$/.test(r));
  if (!assetRefs.length) problems.push('no JS/CSS asset references found');
  for (const ref of assetRefs) {
    if (!ref.startsWith(normalizedBase)) { problems.push(`asset "${ref}" does not start with base "${normalizedBase}"`); continue; }
    const rest = ref.slice(normalizedBase.length);
    if (!rest.startsWith('assets/')) problems.push(`asset "${ref}" is not under ${normalizedBase}assets/`);
  }
  return problems;
}

/** Map a served URL path to a file under outDir for a deploy base, or null when outside it. */
export function resolveServedPath(urlPath: string, base: string, outDir: string): string | null {
  const normalizedBase = base.endsWith('/') ? base : base + '/';
  let rel = urlPath.split(/[?#]/)[0] ?? '';
  if (!rel.startsWith(normalizedBase)) return null;
  rel = rel.slice(normalizedBase.length);
  try { rel = decodeURIComponent(rel); } catch { /* keep raw on malformed escapes */ }
  const target = normalize(join(outDir, rel));
  if (!target.startsWith(normalize(outDir) + sep) && target !== normalize(outDir)) return null;
  return target;
}

function build(base: string, outDir: string): void {
  const res = spawnSync(process.execPath, [join(REPO_ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', outDir, '--emptyOutDir'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
    env: { ...process.env, VITE_BASE: base },
    timeout: 600_000
  });
  if (res.status !== 0) {
    console.error(res.stdout);
    console.error(res.stderr);
    throw new Error(`vite build failed for VITE_BASE=${base}`);
  }
}

async function checkServed(base: string, outDir: string): Promise<string[]> {
  const problems: string[] = [];
  const index = readFileSync(join(outDir, 'index.html'), 'utf8');
  const refs = assetRefs(index);
  problems.push(...validateBaseRefs(refs, base));
  const server = createServer((req, res) => {
    const urlPath = req.url ?? '/';
    let file = resolveServedPath(urlPath, base, outDir);
    if (file && (urlPath.split(/[?#]/)[0] ?? '').endsWith('/')) file = join(file, 'index.html');
    if (!file || !existsSync(file)) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  const origin = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  try {
    const shellUrl = origin + (base.endsWith('/') ? base : base + '/');
    const shell = await fetch(shellUrl);
    if (shell.status !== 200) problems.push(`shell ${shellUrl} -> ${shell.status}`);
    if (!/text\/html/.test(shell.headers.get('content-type') ?? '')) problems.push(`shell MIME ${shell.headers.get('content-type')}`);
    for (const ref of refs.filter((r) => /\/assets\/|\.(?:js|css)$/.test(r))) {
      const url = new URL(ref, shellUrl).toString();
      const res = await fetch(url);
      const body = await res.text();
      if (res.status !== 200) problems.push(`asset ${ref} -> ${res.status}`);
      else if (!body.length) problems.push(`asset ${ref} is empty`);
      const ext = extname(new URL(url).pathname);
      if (ext === '.js' && !/javascript/.test(res.headers.get('content-type') ?? '')) problems.push(`asset ${ref} MIME ${res.headers.get('content-type')}`);
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  return problems;
}

async function main(): Promise<void> {
  const dirs = [makeTempDir('build-root'), makeTempDir('build-sub')];
  let failures = 0;
  try {
    for (const [base, dir] of [['/', dirs[0]], ['/Schemarick/', dirs[1]]] as const) {
      if (!dir) continue;
      console.log(`building with VITE_BASE=${base} ...`);
      build(base, dir);
      const problems = await checkServed(base, dir);
      for (const p of problems) { console.error(`FAIL [${base}] ${p}`); failures++; }
      if (!problems.length) console.log(`PASS  ${base} shell + assets serve cleanly (${assetRefs(readFileSync(join(dir, 'index.html'), 'utf8')).length} references)`);
    }
  } finally {
    for (const dir of dirs) rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
  if (failures) { console.error(`BUILD-BASES FAIL (${failures} issue(s))`); process.exit(1); }
  console.log('BUILD-BASES PASS (root and subpath builds both serve)');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
