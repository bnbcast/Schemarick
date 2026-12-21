import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  HELPER_MODULE_OWNERS, helperDomainOf, validateHelperOwnership
} from '../src/studio/helper-domains.ts';
import { canonicalJson } from '../src/studio/canonical-json.ts';
import { stableStringify as helperStableStringify } from '../src/studio/helpers.ts';
import { stableStringify as gitStableStringify } from '../src/studio/git-vcs.ts';
import { canonicalJson as crdtCanonicalJson } from '../src/studio/collab-crdt.ts';

const studioDir = join(process.cwd(), 'src', 'studio');
const studioModules = readdirSync(studioDir).filter((name) => name.endsWith('.ts'));

function exportedNames(module: string): string[] {
  const source = readFileSync(join(studioDir, module), 'utf8');
  const names = new Set<string>();
  const declaration = /^export\s+(?:declare\s+)?(?:async\s+)?(?:function|class|const|let|var|interface|type|enum)\s+([A-Za-z0-9_$]+)/gm;
  let match: RegExpExecArray | null;
  while ((match = declaration.exec(source)) !== null) {
    if (match[1]) names.add(match[1]);
  }
  const list = /^export\s*\{([^}]+)\}/gm;
  while ((match = list.exec(source)) !== null) {
    for (const part of (match[1] ?? '').split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (name) names.add(name);
    }
  }
  return [...names].sort();
}

test('0017: every shared helper module has exactly one domain owner', () => {
  const problems = validateHelperOwnership(studioModules);
  assert.deepEqual(problems, []);
  assert.equal(new Set(HELPER_MODULE_OWNERS.map((owner) => owner.module)).size, HELPER_MODULE_OWNERS.length);
  assert.equal(helperDomainOf('helpers.ts'), 'shared-format');
  assert.equal(helperDomainOf('pcb-ui-helpers.ts'), 'pcb-ui-controls');
  assert.equal(helperDomainOf('sketch-utils.ts'), 'sketch-runtime');
  assert.notEqual(helperDomainOf('helpers.ts'), helperDomainOf('pcb-ui-helpers.ts'));
  assert.notEqual(helperDomainOf('helpers.ts'), helperDomainOf('sketch-utils.ts'));
  assert.notEqual(helperDomainOf('pcb-ui-helpers.ts'), helperDomainOf('sketch-utils.ts'));
});

test('0017: the three overlapping helper modules export disjoint symbols', () => {
  const helper = new Set(exportedNames('helpers.ts'));
  const pcb = exportedNames('pcb-ui-helpers.ts');
  const sketch = exportedNames('sketch-utils.ts');
  assert.ok(helper.size > 10);
  for (const name of [...pcb, ...sketch]) {
    assert.equal(helper.has(name), false, `${name} is exported by both helpers.ts and another helper module`);
  }
  assert.equal(pcb.some((name) => sketch.includes(name)), false);
});

test('0017: canonical JSON and clamp have a single implementation each', () => {
  const clampDefinitions: string[] = [];
  const stableJsonBodies: string[] = [];
  for (const module of studioModules) {
    const source = readFileSync(join(studioDir, module), 'utf8');
    if (/function\s+clamp\s*\(/.test(source)) clampDefinitions.push(module);
    // Only the real serializer owns the cycle-detection core; wrappers delegate.
    if (source.includes('Converting circular structure to JSON')) stableJsonBodies.push(module);
  }
  assert.deepEqual(clampDefinitions, ['numeric.ts']);
  assert.deepEqual(stableJsonBodies, ['canonical-json.ts']);

  const helpersSource = readFileSync(join(studioDir, 'helpers.ts'), 'utf8');
  assert.match(helpersSource, /canonicalJson\(value\)/, 'helpers.ts delegates to the canonical serializer');
});

test('0017: helper/git/CRDT serializers agree with the canonical implementation', () => {
  const sample = { b: 2, a: [1, { z: null, y: 'x' }], skipped: undefined, bad: Number.NaN };
  const expected = canonicalJson(sample);
  assert.equal(helperStableStringify(sample), expected);
  assert.equal(gitStableStringify(sample), canonicalJson(sample, { bigint: 'null' }));
  assert.equal(gitStableStringify(sample, 2), canonicalJson(sample, { indent: 2, bigint: 'null' }));
  assert.equal(crdtCanonicalJson(sample), canonicalJson(sample, { bigint: 'null' }));
  assert.equal(crdtCanonicalJson(JSON.parse('{"ok":1,"__proto__":{"polluted":true}}')), '{"ok":1}');
});
