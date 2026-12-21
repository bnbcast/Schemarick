/* Compile and link the published C header against the Rust static library (0885).
 *
 *   cargo build --manifest-path crates/sim-core/Cargo.toml
 *   node --experimental-strip-types scripts/check-c-header.ts [--require]
 *
 * Without a C compiler (or a built static library) it prints SKIP and exits 0,
 * so local runs stay green. CI passes --require so the check can never silently
 * disappear from the pipeline.
 */
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO_ROOT } from '../tests/domain18-helpers.ts';

const HEADER_DIR = join(REPO_ROOT, 'crates', 'sim-core', 'include');
const SOURCE = join(REPO_ROOT, 'crates', 'sim-core', 'tests', 'c', 'header_smoke.c');

/** First compiler that answers `--version`, or null. `probe` is injectable for tests. */
export function detectCompiler(
  candidates: readonly string[] = ['cc', 'gcc', 'clang'],
  probe: (cmd: string) => boolean = (cmd) => spawnSync(cmd, ['--version'], { stdio: 'ignore' }).status === 0
): string | null {
  for (const candidate of candidates) if (probe(candidate)) return candidate;
  return null;
}

/** Static-library file names Rust emits per target ABI. */
export function staticLibCandidates(): string[] {
  return [
    join('target', 'debug', 'libschemarick_sim_core.a'),
    join('target', 'release', 'libschemarick_sim_core.a'),
    join('target', 'debug', 'schemarick_sim_core.lib'),
    join('target', 'release', 'schemarick_sim_core.lib')
  ];
}

export function findStaticLib(root: string, exists: (path: string) => boolean = existsSync): { path: string; dir: string } | null {
  for (const rel of staticLibCandidates()) {
    const path = join(root, rel);
    if (exists(path)) return { path, dir: dirname(path) };
  }
  return null;
}

/** Full C compiler invocation: warnings are errors, math is linked. */
export function compileArgs(compiler: string, headerDir: string, source: string, libDir: string, out: string): string[] {
  return [compiler, '-std=c11', '-Wall', '-Wextra', '-Werror', '-I', headerDir, source, '-L', libDir, '-lschemarick_sim_core', '-lm', '-o', out];
}

function main(): void {
  const require = process.argv.slice(2).includes('--require');
  const compiler = detectCompiler();
  const lib = findStaticLib(join(REPO_ROOT, 'crates', 'sim-core'));
  if (!compiler || !lib) {
    const reason = !compiler
      ? 'no C compiler (cc/gcc/clang) on PATH'
      : 'no built static library - run cargo build --manifest-path crates/sim-core/Cargo.toml';
    console.log(`C HEADER SKIP: ${reason}`);
    process.exit(require ? 1 : 0);
  }
  const dir = mkdtempSync(join(tmpdir(), 'schemarick-c-header-'));
  const out = join(dir, process.platform === 'win32' ? 'header_smoke.exe' : 'header_smoke');
  try {
    const args = compileArgs(compiler, HEADER_DIR, SOURCE, lib.dir, out).slice(1);
    const compiled = spawnSync(compiler, args, { encoding: 'utf8' });
    if (compiled.status !== 0) {
      console.error(compiled.stdout + compiled.stderr);
      console.error('C HEADER FAIL: header_smoke.c did not compile/link cleanly');
      process.exit(1);
    }
    const libEnvKey = process.platform === 'darwin' ? 'DYLD_LIBRARY_PATH' : 'LD_LIBRARY_PATH';
    const existingLibPath = process.env[libEnvKey];
    const runEnv = {
      ...process.env,
      [libEnvKey]: existingLibPath ? `${lib.dir}:${existingLibPath}` : lib.dir
    };
    const run = spawnSync(out, [], { encoding: 'utf8', env: runEnv });
    if (run.status !== 0) {
      console.error(run.stdout + run.stderr);
      console.error('C HEADER FAIL: header_smoke executable failed');
      process.exit(1);
    }
    console.log(`C HEADER PASS (${compiler}: -Wall -Wextra -Werror, linked against ${lib.path})`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
