/* Domain 18: mutation-testing configuration for the safety engines (0859).
 * Mutation runs happen in the nightly workflow; this suite keeps the config
 * honest so the engines can never silently drop out of the mutation set. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './domain18-helpers.ts';

test('0859: Stryker mutates industrial-engine.ts with a command runner and a break threshold', () => {
  const config = JSON.parse(readFileSync(join(REPO_ROOT, 'stryker.config.json'), 'utf8')) as {
    mutate: string[];
    testRunner: string;
    commandRunner: { command: string };
    thresholds: { break: number };
  };
  assert.deepEqual(config.mutate, ['src/studio/industrial-engine.ts']);
  assert.equal(config.testRunner, 'command');
  assert.match(config.commandRunner.command, /--test/);
  assert.match(config.commandRunner.command, /industrial-engine\.test\.ts/);
  assert.ok(config.thresholds.break > 0, 'a mutation-score floor must break the nightly run');
});

test('0859: cargo-mutants targets drc.rs and erc.rs and nightly runs both mutators', () => {
  const mutants = readFileSync(join(REPO_ROOT, 'crates', 'sim-core', 'mutants.toml'), 'utf8');
  assert.match(mutants, /src\/drc\.rs/);
  assert.match(mutants, /src\/erc\.rs/);
  const nightly = readFileSync(join(REPO_ROOT, '.github', 'workflows', 'nightly.yml'), 'utf8');
  assert.match(nightly, /npx stryker run/);
  assert.match(nightly, /cargo mutants/);
  assert.match(nightly, /stryker\.config\.json|stryker run/);
});
