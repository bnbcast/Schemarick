/* Domain 18: cargo-fuzz targets for every Rust parser (0865).
 * Rust cannot be compiled in this checkout, so the suite verifies the target
 * harness statically; nightly CI builds and smoke-runs each libFuzzer target. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './domain18-helpers.ts';

const FUZZ_DIR = join(REPO_ROOT, 'crates', 'sim-core', 'fuzz');

/** parser target -> the crate module/function it must call */
const TARGETS: Record<string, RegExp> = {
  kicad: /schemarick_sim_core::kicad::parse_sexp_tokens/,
  fritzing: /schemarick_sim_core::fritzing::parse_fzp/,
  gerber: /schemarick_sim_core::gerber::build_gerber_layer/,
  excellon: /schemarick_sim_core::excellon::build_excellon_drl/,
  dxf: /schemarick_sim_core::dxf::build_outline_dxf/,
  lz4: /schemarick_sim_core::lz4::decompress_block/,
  schema: /schemarick_sim_core::schema::decode_varint/
};

test('0865: every Rust parser has a libFuzzer target wired into the fuzz manifest', () => {
  const manifest = readFileSync(join(FUZZ_DIR, 'Cargo.toml'), 'utf8');
  assert.match(manifest, /cargo-fuzz = true/);
  assert.match(manifest, /libfuzzer-sys/);
  assert.match(manifest, /schemarick-sim-core = \{ path = "\.\." \}/);
  for (const [name, call] of Object.entries(TARGETS)) {
    const file = join(FUZZ_DIR, 'fuzz_targets', `${name}.rs`);
    assert.ok(existsSync(file), `missing fuzz target ${name}.rs`);
    const source = readFileSync(file, 'utf8');
    assert.match(source, /#!\[no_main\]/);
    assert.match(source, /fuzz_target!/);
    assert.match(source, call, `${name}.rs must exercise its parser`);
    assert.match(manifest, new RegExp(`name = "${name}"`), `${name} must be declared as a [[bin]]`);
    assert.match(manifest, new RegExp(`path = "fuzz_targets/${name}\\.rs"`));
  }
  assert.equal(Object.keys(TARGETS).length, 7, 'all seven parser targets are accounted for');
});

test('0865: nightly CI builds and smoke-runs the fuzz targets on nightly Rust', () => {
  const nightly = readFileSync(join(REPO_ROOT, '.github', 'workflows', 'nightly.yml'), 'utf8');
  assert.match(nightly, /cargo install cargo-fuzz/);
  assert.match(nightly, /cargo fuzz build "\$target"/);
  assert.match(nightly, /cargo fuzz run "\$target"/);
  assert.match(nightly, /toolchain: nightly/);
  for (const name of Object.keys(TARGETS)) assert.match(nightly, new RegExp(`for target in [^\\n]*${name}`));
});
