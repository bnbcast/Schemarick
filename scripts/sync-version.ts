/* Single source of truth for versions: package.json -> public/sw.js & crates/sim-core/Cargo.toml.
   Usage:
     node --experimental-strip-types scripts/sync-version.ts [--check]
     node --experimental-strip-types scripts/sync-version.ts --bump=patch|minor|major [--dry-run]
   package.json is the source of truth. --bump increments it (semver) and then syncs
   sw.js + Cargo.toml; all files are written via temp file + rename so a crash never
   leaves a half-written manifest (hardening 0925). */
import { readFileSync, writeFileSync, renameSync } from 'node:fs';

const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const dryRun = args.includes('--dry-run');
const bumpArg = args.find((a) => a.startsWith('--bump'));
let bump: 'patch' | 'minor' | 'major' | undefined;
if (bumpArg) {
  const kind = bumpArg.includes('=') ? bumpArg.split('=')[1] ?? 'patch' : 'patch';
  if (!['patch', 'minor', 'major'].includes(kind)) { console.error(`FAIL unknown bump "${kind}" (patch|minor|major)`); process.exit(1); }
  bump = kind as 'patch' | 'minor' | 'major';
}
if (checkOnly && bump) { console.error('FAIL --check and --bump are mutually exclusive'); process.exit(1); }

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.-]+)?$/;
function bumpVersion(v: string, kind: 'patch' | 'minor' | 'major'): string {
  const m = SEMVER.exec(v);
  if (!m) { console.error(`FAIL "${v}" is not semver`); process.exit(1); }
  const [major, minor, patch] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (kind === 'major') return `${major + 1}.0.0`;
  if (kind === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

function atomicWrite(path: string, content: string): void {
  const tmp = `${path}.tmp-${process.pid}`;
  writeFileSync(tmp, content);
  renameSync(tmp, path);
}

const pkgRaw = readFileSync('package.json', 'utf8');
const pkg = JSON.parse(pkgRaw);
const current: string = pkg.version;
if (!SEMVER.test(current)) { console.error(`FAIL package.json version "${current}" is not semver`); process.exit(1); }

const swPath = 'public/sw.js';
const sw = readFileSync(swPath, 'utf8');
const m = sw.match(/const SCHEMARICK_VERSION = '([^']+)'/);
if (!m) { console.error('FAIL SCHEMARICK_VERSION not found in public/sw.js'); process.exit(1); }

const cargoPath = 'crates/sim-core/Cargo.toml';
const cargo = readFileSync(cargoPath, 'utf8');
const cm = cargo.match(/^version = "([^"]+)"/m);
if (!cm) { console.error('FAIL version not found in crates/sim-core/Cargo.toml'); process.exit(1); }

if (checkOnly) {
  if (m[1] !== current) { console.error(`FAIL version drift: package.json=${current} sw.js=${m[1]}`); process.exit(1); }
  if (cm[1] !== current) { console.error(`FAIL version drift: package.json=${current} Cargo.toml=${cm[1]}`); process.exit(1); }
  console.log(`VERSION OK ${current}`);
  process.exit(0);
}

const next = bump ? bumpVersion(current, bump) : current;
const nextPkgRaw = pkgRaw.replace(/("version"\s*:\s*")[^"]+(")/, `$1${next}$2`);
const nextSw = sw.replace(/const SCHEMARICK_VERSION = '[^']+'/, `const SCHEMARICK_VERSION = '${next}'`);
const nextCargo = cargo.replace(/^version = "[^"]+"/m, `version = "${next}"`);

const changes: Array<[string, string, string]> = [
  ['package.json', pkgRaw, nextPkgRaw],
  [swPath, sw, nextSw],
  [cargoPath, cargo, nextCargo]
].filter(([, before, after]) => before !== after) as Array<[string, string, string]>;

if (!changes.length) { console.log(`VERSION OK ${current}`); process.exit(0); }
for (const [path, , after] of changes) {
  if (dryRun) console.log(`[dry-run] would update ${path}`);
  else { atomicWrite(path, after); console.log(`updated ${path}`); }
}
console.log(`${dryRun ? 'DRY-RUN' : 'SYNCED'} ${current} -> ${next} (${changes.length} file(s))`);
