#!/usr/bin/env node
/* Third-party runtime asset audit (hardening 0580, 0581, 0598).
 *
 * Scans shipped HTML/CSS for external subresources (scripts, stylesheets,
 * fonts, images, iframes). A self-hosted/air-gapped build must report zero.
 *
 * Usage: node --experimental-strip-types scripts/audit-external-assets.ts
 *          [--root <dir>] [--origin <url>] [--strict] [--json]
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export interface ExternalAssetFinding {
  file: string;
  url: string;
  kind: 'script' | 'style' | 'font' | 'image' | 'frame' | 'media' | 'other';
  origin: string;
  severity: 'error' | 'warn';
}

export interface ExternalAssetAuditOptions {
  /** Origin of the app itself; same-origin absolute URLs are not external. */
  appOrigin?: string;
}

const SUBRESOURCE_TAG_RE = /<(script|link|img|source|video|audio|iframe|embed|object|use)\b[^>]*?\b(src|href|data|poster)\s*=\s*["']([^"']+)["'][^>]*>/gi;
const CSS_URL_RE = /url\(\s*['"]?([^'")]+)['"]?\s*\)/gi;
const CSS_IMPORT_RE = /@import\s+(?:url\(\s*)?['"]([^'"]+)['"]/gi;
const FONT_FILE_RE = /\.(?:woff2?|ttf|otf|eot)(?:[?#]|$)/i;
const FONT_HOST_RE = /fonts\.(?:googleapis|gstatic)\.com/i;

function classifyUrl(raw: string, appOrigin: string): { external: boolean; origin: string } {
  const url = raw.trim();
  if (!url || url.startsWith('#') || url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('mailto:') || url.startsWith('about:')) {
    return { external: false, origin: '' };
  }
  try {
    const parsed = new URL(url, appOrigin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return { external: false, origin: '' };
    const same = parsed.origin === new URL(appOrigin).origin;
    return { external: !same, origin: parsed.origin };
  } catch {
    return { external: false, origin: '' };
  }
}

function kindForTag(tag: string, attrs: string): { kind: ExternalAssetFinding['kind']; severity: 'error' | 'warn' } {
  const t = tag.toLowerCase();
  if (t === 'script') return { kind: 'script', severity: 'error' };
  if (t === 'link') {
    if (/\brel\s*=\s*["'][^"']*(?:preconnect|dns-prefetch|prefetch|preload)/i.test(attrs)) return { kind: 'other', severity: 'warn' };
    if (/\brel\s*=\s*["'][^"']*stylesheet/i.test(attrs)) return { kind: 'style', severity: 'error' };
    return { kind: 'other', severity: 'warn' };
  }
  if (t === 'img' || t === 'source') return { kind: 'image', severity: 'warn' };
  if (t === 'iframe' || t === 'embed' || t === 'object') return { kind: 'frame', severity: 'warn' };
  if (t === 'video' || t === 'audio') return { kind: 'media', severity: 'warn' };
  return { kind: 'other', severity: 'warn' };
}

/** Extract external subresource references from HTML and stylesheet text. */
export function findExternalSubresources(
  files: Record<string, string>,
  options: ExternalAssetAuditOptions = {}
): ExternalAssetFinding[] {
  const appOrigin = options.appOrigin ?? 'https://schemarick.com';
  const findings: ExternalAssetFinding[] = [];
  for (const [file, content] of Object.entries(files)) {
    const isCss = /\.css$/i.test(file);
    const push = (url: string, kind: ExternalAssetFinding['kind'], severity: 'error' | 'warn' = 'warn') => {
      const cls = classifyUrl(url, appOrigin);
      if (cls.external) findings.push({ file, url: url.slice(0, 2048), kind, origin: cls.origin, severity });
    };
    if (isCss) {
      for (const m of content.matchAll(CSS_URL_RE)) {
        const url = m[1];
        if (url === undefined) continue;
        push(url, /font|woff|ttf|otf/i.test(url) ? 'font' : 'style', 'error');
      }
      for (const m of content.matchAll(CSS_IMPORT_RE)) {
        const url = m[1];
        if (url !== undefined) push(url, 'style', 'error');
      }
      continue;
    }
    for (const m of content.matchAll(SUBRESOURCE_TAG_RE)) {
      const classified = kindForTag(m[1] ?? '', m[0] ?? '');
      const url = m[3];
      if (url !== undefined) push(url, classified.kind, classified.severity);
    }
    for (const m of content.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
      const styleText = m[1] ?? '';
      for (const u of styleText.matchAll(CSS_URL_RE)) {
        const url = u[1];
        if (url !== undefined) push(url, 'style', 'error');
      }
    }
  }
  const seen = new Set<string>();
  return findings.filter((f) => {
    const key = `${f.file}\u0000${f.url}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export interface FontReference {
  file: string;
  url: string;
  external: boolean;
  origin: string;
}

/**
 * Inventory every font reference in HTML/CSS (`@font-face`, `url(...)`, font
 * preconnect/stylesheet links) and flag the ones that leave the app origin.
 * This is the self-hosting audit for item 0581.
 */
export function findFontReferences(files: Record<string, string>, options: ExternalAssetAuditOptions = {}): FontReference[] {
  const appOrigin = options.appOrigin ?? 'https://schemarick.com';
  const out: FontReference[] = [];
  const seen = new Set<string>();
  const push = (file: string, raw: string) => {
    const url = raw.trim();
    if (!url) return;
    if (!FONT_FILE_RE.test(url) && !FONT_HOST_RE.test(url) && !/font/i.test(url)) return;
    const cls = classifyUrl(url, appOrigin);
    const key = `${file}\u0000${url}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ file, url: url.slice(0, 2048), external: cls.external, origin: cls.origin });
  };
  for (const [file, content] of Object.entries(files)) {
    if (!/\.(css|html)$/i.test(file)) continue;
    for (const m of content.matchAll(CSS_URL_RE)) push(file, m[1] ?? '');
    for (const block of content.matchAll(/@font-face[\s\S]*?\}/gi)) {
      for (const m of block[0].matchAll(CSS_URL_RE)) push(file, m[1] ?? '');
    }
    for (const tag of content.matchAll(/<link\b[^>]*>/gi)) {
      if (!/font/i.test(tag[0])) continue;
      for (const m of tag[0].matchAll(/href\s*=\s*["']([^"']+)["']/gi)) push(file, m[1] ?? '');
    }
  }
  return out;
}

export interface ExternalCdnReference {
  file: string;
  line: number;
  host: string;
  url: string;
  kind: 'font' | 'icon';
}

const ASSET_CDN_PATTERNS: ReadonlyArray<{ host: string; kind: 'font' | 'icon'; re: RegExp }> = [
  { host: 'fonts.googleapis.com', kind: 'font', re: /fonts\.googleapis\.com/i },
  { host: 'fonts.gstatic.com', kind: 'font', re: /fonts\.gstatic\.com/i },
  { host: 'use.typekit.net', kind: 'font', re: /use\.typekit\.net/i },
  { host: 'fast.fonts.net', kind: 'font', re: /fast\.fonts\.net/i },
  { host: 'fontsource', kind: 'font', re: /(?:cdn\.jsdelivr\.net|unpkg\.com)\/[^\s'"`]*@fontsource/i },
  { host: 'kit.fontawesome.com', kind: 'icon', re: /kit\.fontawesome\.com/i },
  { host: 'use.fontawesome.com', kind: 'icon', re: /use\.fontawesome\.com/i },
  { host: 'font-awesome', kind: 'icon', re: /cdnjs\.cloudflare\.com\/[^\s'"`]*font-awesome/i },
  { host: 'iconify', kind: 'icon', re: /(?:cdn\.jsdelivr\.net|unpkg\.com)\/[^\s'"`]*@iconify/i }
];

/**
 * Scan source text (TS/JS included) for third-party font/icon CDN references.
 * The HTML/CSS scan above cannot see URLs assembled inside components, which
 * is exactly how an external font or icon load can creep back in (item 0581).
 */
export function findExternalAssetCdnReferences(files: Record<string, string>): ExternalCdnReference[] {
  const out: ExternalCdnReference[] = [];
  for (const [file, content] of Object.entries(files)) {
    String(content ?? '').split(/\r?\n/).forEach((line, index) => {
      for (const pattern of ASSET_CDN_PATTERNS) {
        if (!pattern.re.test(line)) continue;
        const url = /(?:https?:)?\/\/[^\s'"`)]+/.exec(line)?.[0] ?? pattern.host;
        out.push({ file, line: index + 1, host: pattern.host, url: url.slice(0, 2048), kind: pattern.kind });
      }
    });
  }
  return out;
}

function collectSourceFiles(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const srcRoot = join(root, 'src');
  if (!existsSync(srcRoot)) return out;
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) {
        if (entry !== 'node_modules') walk(full);
      } else if (/\.(ts|tsx|js|jsx|mjs)$/i.test(entry)) {
        out[relative(root, full).replace(/\\/g, '/')] = readFileSync(full, 'utf8');
      }
    }
  };
  walk(srcRoot);
  return out;
}

function collectFiles(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) {
        if (entry === 'node_modules' || entry === '.git') continue;
        walk(full);
      } else if (/\.(html|css)$/i.test(entry)) {
        out[relative(root, full).replace(/\\/g, '/')] = readFileSync(full, 'utf8');
      }
    }
  };
  walk(root);
  return out;
}

function main(): void {
  const args = process.argv.slice(2);
  const rootIdx = args.indexOf('--root');
  const originIdx = args.indexOf('--origin');
  const root = rootIdx >= 0 ? args[rootIdx + 1] ?? process.cwd() : process.cwd();
  const origin = originIdx >= 0 ? args[originIdx + 1] ?? 'https://schemarick.com' : 'https://schemarick.com';
  const strict = args.includes('--strict');
  const files = collectFiles(root);
  const sourceFiles = collectSourceFiles(root);
  const findings = findExternalSubresources(files, { appOrigin: origin });
  const fonts = findFontReferences(files, { appOrigin: origin });
  const externalFonts = fonts.filter((f) => f.external);
  const assetCdns = findExternalAssetCdnReferences(sourceFiles);
  if (args.includes('--json')) {
    console.log(JSON.stringify({ root, origin, scanned: Object.keys(files), sourceScanned: Object.keys(sourceFiles), findings, fonts, assetCdns }, null, 2));
  } else {
    console.log(`[external-assets] scanned ${Object.keys(files).length} HTML/CSS file(s) and ${Object.keys(sourceFiles).length} source file(s) under ${root}`);
    for (const f of findings) console.log(`  ${f.severity.toUpperCase()} ${f.kind} ${f.url} (${f.origin}) in ${f.file}`);
    console.log(`[external-assets] font references: ${fonts.length} total, ${externalFonts.length} external`);
    for (const f of fonts) console.log(`  FONT ${f.external ? 'EXTERNAL' : 'local'} ${f.url}${f.origin ? ` (${f.origin})` : ''} in ${f.file}`);
    console.log(`[external-assets] font/icon CDN references in source: ${assetCdns.length}`);
    for (const f of assetCdns) console.log(`  ${f.kind.toUpperCase()}-CDN ${f.host} ${f.url} at ${f.file}:${f.line}`);
    const errors = findings.filter((f) => f.severity === 'error').length;
    console.log(errors === 0 && externalFonts.length === 0 && assetCdns.length === 0
      ? '[external-assets] PASS: zero third-party scripts/styles/fonts/icons'
      : `[external-assets] FAIL: ${errors} third-party subresource(s), ${externalFonts.length} external font(s), ${assetCdns.length} font/icon CDN reference(s)`);
  }
  if (strict && (findings.some((f) => f.severity === 'error') || externalFonts.length > 0 || assetCdns.length > 0)) process.exit(1);
}

const invokedDirectly = process.argv[1] ? /audit-external-assets\.(?:ts|mjs|js)$/.test(process.argv[1].replace(/\\/g, '/')) : false;
if (invokedDirectly) main();
