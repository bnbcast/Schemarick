// SPDX-License-Identifier: MIT
import { defineConfig, transformWithEsbuild, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { gzipSync, brotliCompressSync } from 'node:zlib';

/* ---------------------------------------------------------------------------
   Build-time environment validation (hardening 0922).
   Every VITE_* / origin variable the build consumes is checked here so a typo
   fails the build in seconds instead of shipping a broken base path.
   ------------------------------------------------------------------------- */
function validateBuildEnv(env: NodeJS.ProcessEnv): void {
  const problems: string[] = [];
  const base = env.VITE_BASE;
  if (base !== undefined && base !== '') {
    if (!base.startsWith('/') || !base.endsWith('/') || base.includes('//') || /\s/.test(base)) {
      problems.push(`VITE_BASE must be an absolute path with a trailing slash, e.g. "/" or "/Schemarick/" (got "${base}")`);
    }
  }
  const origin = env.SCHEMARICK_BASE_URL || env.SITEMAP_BASE_URL;
  if (origin) {
    let url: URL | undefined;
    try { url = new URL(origin); } catch { problems.push(`SCHEMARICK_BASE_URL is not a valid absolute URL (got "${origin}")`); }
    if (url) {
      if (url.protocol !== 'https:' && url.protocol !== 'http:') problems.push(`SCHEMARICK_BASE_URL must be http(s) (got "${origin}")`);
      if (url.search || url.hash) problems.push(`SCHEMARICK_BASE_URL must not contain a query or fragment (got "${origin}")`);
      if (base) {
        const p = url.pathname.endsWith('/') ? url.pathname : url.pathname + '/';
        if (p !== base) problems.push(`VITE_BASE ("${base}") does not match the path of SCHEMARICK_BASE_URL ("${p}")`);
      }
    }
  }
  if (problems.length) {
    throw new Error('Schemarick build environment validation failed:\n - ' + problems.join('\n - '));
  }
}

/* ---------------------------------------------------------------------------
   Bundle stats / visualizer feed (hardening 0903, 0904).
   Writes node_modules/.cache/schemarick/bundle-{stats.json,report.md}:
   per-chunk gzip/brotli sizes, module attribution and duplicate-module
   detection. CI uploads it as an artifact; scripts/check-bundle.ts reads it.
   ------------------------------------------------------------------------- */
function bundleStatsPlugin(): Plugin {
  return {
    name: 'schemarick:bundle-stats',
    apply: 'build',
    generateBundle(_options, bundle) {
      const cwd = process.cwd().replace(/\\/g, '/');
      const rel = (id: string) => id.replace(/\\/g, '/').replace(cwd + '/', '');
      const chunks: Array<{
        file: string;
        name: string;
        isEntry: boolean;
        isDynamicEntry: boolean;
        imports: string[];
        dynamicImports: string[];
        rawBytes: number;
        gzipBytes: number;
        brotliBytes: number;
        modules: Array<{ id: string; renderedLength: number }>;
      }> = [];
      const assets: Array<{ file: string; bytes: number }> = [];
      const seen = new Map<string, string>();
      const duplicates: Array<{ module: string; chunks: [string, string] }> = [];
      for (const [file, item] of Object.entries(bundle)) {
        if (item.type === 'asset') {
          const src = item.source;
          assets.push({ file, bytes: typeof src === 'string' ? Buffer.byteLength(src) : src.length });
          continue;
        }
        const modules = Object.entries(item.modules || {})
          .map(([id, m]) => ({ id: rel(id), renderedLength: m.renderedLength || 0 }))
          .sort((a, b) => b.renderedLength - a.renderedLength);
        for (const m of modules) {
          const prev = seen.get(m.id);
          if (prev !== undefined) duplicates.push({ module: m.id, chunks: [prev, file] });
          else seen.set(m.id, file);
        }
        const code = item.code || '';
        chunks.push({
          file,
          name: item.name,
          isEntry: !!item.isEntry,
          isDynamicEntry: !!item.isDynamicEntry,
          imports: item.imports || [],
          dynamicImports: item.dynamicImports || [],
          rawBytes: Buffer.byteLength(code),
          gzipBytes: gzipSync(code).length,
          brotliBytes: brotliCompressSync(code).length,
          modules
        });
      }
      chunks.sort((a, b) => a.file.localeCompare(b.file));
      assets.sort((a, b) => a.file.localeCompare(b.file));
      const outDir = 'node_modules/.cache/schemarick';
      mkdirSync(outDir, { recursive: true });
      writeFileSync(`${outDir}/bundle-stats.json`, JSON.stringify({ version: 1, chunks, assets, duplicates }, null, 2));
      const kib = (n: number) => (n / 1024).toFixed(1) + ' KiB';
      const lines = ['# Bundle report', '', '| chunk | gzip | brotli | raw |', '| --- | ---: | ---: | ---: |',
        ...chunks.map((c) => `| ${c.name} (\`${c.file}\`) | ${kib(c.gzipBytes)} | ${kib(c.brotliBytes)} | ${kib(c.rawBytes)} |`)];
      if (duplicates.length) {
        lines.push('', '## Duplicate modules across chunks', '', ...duplicates.map((d) => `- \`${d.module}\` in ${d.chunks.join(', ')}`));
      }
      writeFileSync(`${outDir}/bundle-report.md`, lines.join('\n') + '\n');
      if (duplicates.length) {
        this.error(`bundle stats: ${duplicates.length} module(s) emitted in more than one chunk (see ${outDir}/bundle-report.md)`);
      }
    }
  };
}

/* 0910/0869: compile src/sw.ts into dist/sw.js (and serve /sw.js in dev) and
 * inject the hashed bundle asset list so the worker precaches the whole app
 * shell during install. Without this, a cold offline reload serves index.html
 * from cache but its JS chunks were never fetched through the worker. */
function serviceWorkerPrecachePlugin(): Plugin {
  const swSourcePath = 'src/sw.ts';
  const marker = '/* __SCHEMARICK_PRECACHE__ */ []';
  return {
    name: 'schemarick:sw-precache',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || '').split('?')[0] ?? '';
        if (!pathname.endsWith('/sw.js') || !existsSync(swSourcePath)) return next();
        try {
          const tsSource = readFileSync(swSourcePath, 'utf8');
          const result = await transformWithEsbuild(tsSource, swSourcePath, {
            loader: 'ts',
            target: 'es2020',
            format: 'iife'
          });
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          res.end(result.code);
        } catch (err) {
          next(err);
        }
      });
    },
    async closeBundle() {
      const distDir = 'dist';
      if (!existsSync(swSourcePath) || !existsSync(distDir)) return;
      const assets: string[] = [];
      const walk = (dir: string, prefix: string): void => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
          if (entry.isDirectory()) walk(`${dir}/${entry.name}`, rel);
          else if (!entry.name.endsWith('.map')) assets.push(rel);
        }
      };
      if (existsSync(`${distDir}/assets`)) walk(`${distDir}/assets`, 'assets');
      assets.sort();
      const swTs = readFileSync(swSourcePath, 'utf8');
      if (!swTs.includes(marker)) {
        throw new Error('src/sw.ts precache marker missing; cannot inject build asset manifest');
      }
      const injectedTs = swTs.replace(marker, JSON.stringify(assets));
      const compiled = await transformWithEsbuild(injectedTs, swSourcePath, {
        loader: 'ts',
        target: 'es2020',
        format: 'iife'
      });
      writeFileSync(`${distDir}/sw.js`, compiled.code);
    }
  };
}

export default defineConfig(({ command }) => {
  if (command === 'build') validateBuildEnv(process.env);
  return {
    // Default to '/' for root deploys (AI Studio); override with VITE_BASE=/Schemarick/ for GitHub Pages subpath.
    base: process.env.VITE_BASE || '/',
    plugins: [react(), bundleStatsPlugin(), serviceWorkerPrecachePlugin()],
    // 0923: dev-only debugger statements are dropped from production bundles;
    // `if (import.meta.env.DEV)` blocks are already dead-code-eliminated by Vite.
    // check-dist.ts fails the build if dev markers survive into dist/.
    esbuild: command === 'build' ? { drop: ['debugger'] } : {},
    // DNS-rebinding protection: only local hostnames are trusted (IP access for LAN
    // hardware testing is unaffected - Vite skips Host checks for IP addresses).
    server: { host: '0.0.0.0', port: 3000, allowedHosts: ['localhost', '127.0.0.1', '[::1]'] },
    preview: { allowedHosts: ['localhost', '127.0.0.1', '[::1]'] },
    build: {
      chunkSizeWarningLimit: 250,
      // Hidden maps: symbolication in Sentry/support without a public sourceMappingURL.
      // deploy.yml strips *.map from the Pages artifact and uploads them as a private artifact.
      sourcemap: 'hidden',
      rollupOptions: {
        onwarn(warning, warn) {
          if (warning.code === 'UNRESOLVED_IMPORT') {
            throw new Error(`Rollup unresolved import: ${warning.message}`);
          }
          if (warning.code === 'CIRCULAR_DEPENDENCY' && /chunk/i.test(warning.message)) {
            throw new Error(`Rollup circular chunk dependency: ${warning.message}`);
          }
          warn(warning);
        },
        output: {
          manualChunks(id) {
            const n = id.replace(/\\/g, '/');
            if (n.includes('/node_modules/')) {
              if (/\/(react|react-dom|scheduler)\//.test(n)) return 'react';
              return 'vendor';
            }
            if (/(^|\/)((data|logic)\.(?:js|ts))$/.test(n)) return 'catalog';
            if (/(^|\/)hardware-art\.(?:js|ts)$/.test(n)) return 'hardware-art';
            if (/(^|\/)(viewer3d-tools|viewer3d-extras|batch3-viewer3d-extras|PcbPhotoAnd3DView)\.(?:js|jsx|ts|tsx)$/.test(n)) return 'viewer3d';
            return undefined;
          }
        }
      }
    }
  };
});
