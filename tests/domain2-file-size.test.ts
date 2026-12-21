// SPDX-License-Identifier: MIT
/* Domain 2 (0091): module size budget.
 *
 * Large files are a cohesion smell. Splitting all of them is ongoing work, so
 * this ratchet pins the current oversized set: a NEW file crossing 800 lines
 * fails the build, and the list must shrink when a file is split (stale entries
 * fail too). Counted in source lines, excluding the final newline.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const MAX_MODULE_LINES = 800;

/** Files already over the budget: split them and remove the entry. */
const GRANDFATHERED: ReadonlyArray<string> = Object.freeze([
  'src/core/data.ts',
  'src/hardware-art.ts',
  'src/sketch.ts',
  'src/Studio.tsx',
  'src/studio-sim.ts',
  'src/studio/collab-crdt.ts',
  'src/studio/compiler-runtime.ts',
  'src/studio/creative2d.ts',
  'src/studio/diagnostics.ts',
  'src/studio/drc-checks.ts',
  'src/studio/eda-format-tools.ts',
  'src/studio/git-vcs.ts',
  'src/studio/GitVcsModal.tsx',
  'src/studio/hardware-bridge.ts',
  'src/studio/interop-data.ts',
  'src/studio/PcbDialogs.tsx',
  'src/studio/PcbGamepadCanvas.tsx',
  'src/studio/PcbLeftSidebar.tsx',
  'src/studio/PcbLibraryModal.tsx',
  'src/studio/PcbPhotoAnd3DView.tsx',
  'src/studio/pcb-route-engine.ts',
  'src/studio/pcb-si-integrity.ts',
  'src/studio/PcbStudioDock.tsx',
  'src/studio/PcbTopMenuBar.tsx',
  'src/studio/perf-utils.ts',
  'src/studio/schematic.ts',
  'src/studio/schematic-tools.ts',
  'src/studio/SchemPcbView.tsx',
  'src/studio/shim-lab.tsx',
  'src/studio/sim-mna.ts',
  'src/studio/StudioToolbar.tsx'
]);

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]
  );
}

/** Source line count (a trailing newline does not count as a line). */
export function countLines(source: string): number {
  if (source === '') return 0;
  return source.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n').length;
}

test('0091 line counter matches editor counts', () => {
  assert.equal(countLines('a\nb\nc'), 3);
  assert.equal(countLines('a\nb\nc\n'), 3);
  assert.equal(countLines('a\r\nb\r\n'), 2);
  assert.equal(countLines(''), 0);
});

test('0091 no new module exceeds the size budget', () => {
  const oversized: string[] = [];
  for (const file of walk('src').filter((f) => /\.(ts|tsx)$/.test(f))) {
    const rel = file.replace(/\\/g, '/');
    if (countLines(readFileSync(file, 'utf8')) > MAX_MODULE_LINES) oversized.push(rel);
  }
  const fresh = oversized.filter((file) => !GRANDFATHERED.includes(file));
  assert.deepEqual(fresh, [], `split modules above ${MAX_MODULE_LINES} lines into focused files:`);
  const stale = GRANDFATHERED.filter((file) => !oversized.includes(file));
  assert.deepEqual(stale, [], 'grandfathered modules were split or shrank - remove them from the list');
});
