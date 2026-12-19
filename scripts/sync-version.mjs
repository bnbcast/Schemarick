/* Single source of truth for versions: package.json -> public/sw.js & crates/sim-core/Cargo.toml.
   Usage: node scripts/sync-version.mjs [--check] */
import { readFileSync, writeFileSync } from 'node:fs';
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const checkOnly = process.argv.includes('--check');

const swPath = 'public/sw.js';
const sw = readFileSync(swPath, 'utf8');
const m = sw.match(/const SCHEMARICK_VERSION = '([^']+)'/);
if (!m) { console.error('FAIL SCHEMARICK_VERSION not found in public/sw.js'); process.exit(1); }

const cargoPath = 'crates/sim-core/Cargo.toml';
const cargo = readFileSync(cargoPath, 'utf8');
const cm = cargo.match(/^version = "([^"]+)"/m);
if (!cm) { console.error('FAIL version not found in crates/sim-core/Cargo.toml'); process.exit(1); }

if (checkOnly) {
  if (m[1] !== pkg.version) { console.error(`FAIL version drift: package.json=${pkg.version} sw.js=${m[1]}`); process.exit(1); }
  if (cm[1] !== pkg.version) { console.error(`FAIL version drift: package.json=${pkg.version} Cargo.toml=${cm[1]}`); process.exit(1); }
  console.log(`VERSION OK ${pkg.version}`);
} else {
  let changed = false;
  if (m[1] !== pkg.version) {
    writeFileSync(swPath, sw.replace(/const SCHEMARICK_VERSION = '[^']+'/, `const SCHEMARICK_VERSION = '${pkg.version}'`));
    console.log(`sw.js version synced: ${m[1]} -> ${pkg.version}`);
    changed = true;
  }
  if (cm[1] !== pkg.version) {
    writeFileSync(cargoPath, cargo.replace(/^version = "[^"]+"/m, `version = "${pkg.version}"`));
    console.log(`Cargo.toml version synced: ${cm[1]} -> ${pkg.version}`);
    changed = true;
  }
  if (!changed) console.log(`VERSION OK ${pkg.version}`);
}
