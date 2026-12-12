/* Single source of truth for versions: package.json -> public/sw.js SCHEMARICK_VERSION.
   Usage: node scripts/sync-version.mjs [--check] */
import { readFileSync, writeFileSync } from 'node:fs';
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const swPath = 'public/sw.js';
const sw = readFileSync(swPath, 'utf8');
const m = sw.match(/const SCHEMARICK_VERSION = '([^']+)'/);
if (!m) { console.error('FAIL SCHEMARICK_VERSION not found in public/sw.js'); process.exit(1); }
if (process.argv.includes('--check')) {
  if (m[1] !== pkg.version) { console.error(`FAIL version drift: package.json=${pkg.version} sw.js=${m[1]}`); process.exit(1); }
  console.log(`VERSION OK ${pkg.version}`);
} else {
  if (m[1] !== pkg.version) {
    writeFileSync(swPath, sw.replace(/const SCHEMARICK_VERSION = '[^']+'/, `const SCHEMARICK_VERSION = '${pkg.version}'`));
    console.log(`sw.js version synced: ${m[1]} -> ${pkg.version}`);
  } else console.log(`VERSION OK ${pkg.version}`);
}
