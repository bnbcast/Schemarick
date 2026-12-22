/* PWA hardening checks (0910, 0912, 0914):
   - service worker cache names are strictly versioned and stale caches are pruned on activate
   - API/auth/collaboration traffic is explicitly bypassed and never cached
   - manifest.webmanifest is valid for root AND subpath deploys, and every icon
     exists with the dimensions it declares (PNG IHDR is read directly).
   Run from the repo root: node --experimental-strip-types scripts/check-pwa.ts */
import { readFileSync, existsSync } from 'node:fs';

let failures = 0;
function check(ok: boolean, label: string, detail = ''): void {
  console.log((ok ? 'PASS ' : 'FAIL ') + label + (ok || !detail ? '' : ' — ' + detail));
  if (!ok) failures++;
}

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const sw = readFileSync('src/sw.ts', 'utf8');

const version = sw.match(/const SCHEMARICK_VERSION = '([^']+)'/);
check(!!version, 'sw.ts declares SCHEMARICK_VERSION');
check(!!version && version[1] === pkg.version, 'sw.ts version matches package.json', `${version?.[1]} != ${pkg.version}`);
check(/const STATIC = `schemarick-static-v\$\{SCHEMARICK_VERSION\}`;/.test(sw), 'static cache name is versioned');
check(/const RUNTIME = `schemarick-runtime-v\$\{SCHEMARICK_VERSION\}`;/.test(sw), 'runtime cache name is versioned');
check(/addEventListener\('activate'/.test(sw) && /caches\.delete\(/.test(sw) && /startsWith\('schemarick-'\)/.test(sw),
  'activate deletes stale schemarick-* caches');
check(/const DYNAMIC_PATH = \/\^\\\/\(api\|auth\|collab/.test(sw), 'dynamic API/auth/collab bypass list is declared');
check(/DYNAMIC_PATH\.test\(path\)/.test(sw), 'dynamic bypass is applied in the fetch handler');
check(/request\.headers\.has\('authorization'\)/.test(sw), 'authenticated requests bypass the cache');
check(/if \(request\.method !== 'GET'\) return;/.test(sw), 'non-GET requests bypass the cache');
check(/application\/wasm/.test(sw), 'wasm fallback response uses application/wasm');

// 0911: the new worker must wait for an explicit user reload, never skipWaiting on install.
const mainTsx = readFileSync('src/main.tsx', 'utf8');
check(!/addEventListener\('install'[\s\S]{0,300}?skipWaiting\(\)/.test(sw), 'install does not force skipWaiting');
check(/if \(e\.data && e\.data\.type === 'SKIP_WAITING'\) (?:void )?self\.skipWaiting\(\)/.test(sw), 'sw.ts still honors an explicit SKIP_WAITING message');
check(/addEventListener\('controllerchange'/.test(mainTsx), 'page listens for controllerchange');
check(/addEventListener\('updatefound'/.test(mainTsx), 'page listens for updatefound');
check( /New version available/.test(mainTsx) && /Reload to update/.test(mainTsx), 'page shows a "New version available" reload prompt');
check(/if \(accepted\) location\.reload\(\)/.test(mainTsx), 'page reloads only after the user accepts');

const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
check(typeof manifest.name === 'string' && manifest.name.length > 0, 'manifest has a name');
check(typeof manifest.short_name === 'string' && manifest.short_name.length <= 12, 'manifest has a short_name (<=12 chars)');
check(manifest.start_url === './' || (typeof manifest.start_url === 'string' && manifest.start_url.startsWith('./') && !manifest.start_url.startsWith('/')),
  'start_url is scope-relative (works at / and subpaths)', String(manifest.start_url));
check(manifest.scope === './', 'scope is scope-relative', String(manifest.scope));
check(manifest.id === undefined || (typeof manifest.id === 'string' && !manifest.id.startsWith('/')),
  'id is relative or omitted', String(manifest.id));
check(['standalone', 'fullscreen', 'minimal-ui'].includes(manifest.display), 'display mode is app-like', String(manifest.display));
check(/^#[0-9a-f]{6}$/i.test(manifest.theme_color || ''), 'theme_color is a hex color', String(manifest.theme_color));
check(/^#[0-9a-f]{6}$/i.test(manifest.background_color || ''), 'background_color is a hex color', String(manifest.background_color));

function pngSize(path: string): { w: number; h: number } | null {
  const b = readFileSync(path);
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}
const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
check(icons.length >= 3, 'manifest declares at least 3 icons', String(icons.length));
let has192 = false, has512 = false, hasMaskable = false;
for (const icon of icons) {
  const path = 'public/' + String(icon.src || '').replace(/^\.?\//, '');
  check(existsSync(path), `icon exists: ${icon.src}`);
  if (!existsSync(path)) continue;
  const size = pngSize(path);
  if (size && icon.sizes) {
    check(icon.sizes === `${size.w}x${size.h}`, `icon dimensions match declaration: ${icon.src}`, `declared ${icon.sizes}, actual ${size.w}x${size.h}`);
    if (size.w === 192) has192 = true;
    if (size.w === 512) has512 = true;
  }
  if (String(icon.purpose || '').includes('maskable')) hasMaskable = true;
}
check(has192, 'manifest has a 192px icon');
check(has512, 'manifest has a 512px icon');
check(hasMaskable, 'manifest has a maskable icon');

const shortcuts = Array.isArray(manifest.shortcuts) ? manifest.shortcuts : [];
check(shortcuts.length > 0, 'manifest declares shortcuts');
for (const s of shortcuts) {
  check(typeof s.name === 'string' && s.name.length > 0, `shortcut has a name: ${s.name}`);
  check(typeof s.url === 'string' && !s.url.startsWith('/') && !/^[a-z]+:/i.test(s.url), `shortcut url is relative: ${s.name}`, String(s.url));
  check(typeof s.url === 'string' && s.url.endsWith('/'), `shortcut url ends with / (static shell): ${s.name}`, String(s.url));
}

const html = readFileSync('index.html', 'utf8');
check(/rel="manifest"/.test(html), 'index.html links the manifest');
check(/name="theme-color"/.test(html), 'index.html declares theme-color');

if (failures) {
  console.error(`PWA FAIL (${failures} check(s))`);
  process.exit(1);
}
console.log('PWA PASS');
