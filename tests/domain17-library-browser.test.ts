import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REPO_ROOT } from './domain18-helpers.ts';
import { PART_LIFECYCLE_BADGES, isDeprecatedLifecycle, lifecycleBadge } from '../src/studio/part-library-tools.ts';
import { placementWarning } from '../src/studio/library-search.ts';

test('0827: LibraryBrowserModal flags deprecated parts in the row, footer and Place action', () => {
  const source = readFileSync(join(REPO_ROOT, 'src', 'studio', 'LibraryBrowserModal.tsx'), 'utf8');
  assert.match(source, /import \{ placementWarning \} from '\.\/library-search\.ts';/);
  assert.match(source, /placementWarning\(\{ slug: part\.slug/);
  assert.match(source, /isDeprecatedLifecycle\(lifecycle\)/);
  assert.match(source, /lifecycleBadge\(lifecycle\)/);
  assert.match(source, /selectedWarning \? 'Place anyway' : 'Place'/);
  assert.match(source, /⚠ \{selectedWarning\}/);
});

test('0827: lifecycle badges are distinct and only NRND/EOL/Obsolete are deprecated', () => {
  const colors = new Set(Object.values(PART_LIFECYCLE_BADGES).map((b) => b.color));
  assert.equal(colors.size, Object.keys(PART_LIFECYCLE_BADGES).length);
  for (const state of ['NRND', 'EOL', 'Obsolete'] as const) {
    assert.equal(isDeprecatedLifecycle(state), true, state);
    assert.ok(placementWarning({ slug: 'x', lifecycle: state })?.includes(state === 'EOL' ? 'End-of-Life' : state));
  }
  for (const state of ['Active', 'Custom'] as const) {
    assert.equal(isDeprecatedLifecycle(state), false, state);
    assert.equal(placementWarning({ slug: 'x', lifecycle: state }), null);
  }
  assert.deepEqual(lifecycleBadge(undefined), PART_LIFECYCLE_BADGES.Custom);
});
