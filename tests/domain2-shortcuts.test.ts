// SPDX-License-Identifier: MIT
/* Domain 2 (0085/0087): typed shortcut descriptors with conflict detection,
 * and every literal icon id maps to a real glyph. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  CANVAS_SHORTCUT_ACTIONS,
  CANVAS_SHORTCUT_BINDINGS,
  detectShortcutConflicts,
  resolveCanvasShortcut,
  shortcutChord,
  shortcutEvent
} from '../src/studio/pcb-shortcuts.ts';

test('0087 the shipped shortcut table has no conflicting chords', () => {
  assert.deepEqual(detectShortcutConflicts(CANVAS_SHORTCUT_BINDINGS), []);
});

test('0087 conflict detector reports different actions on one chord, not aliases', () => {
  const conflicts = detectShortcutConflicts([
    { action: 'undo', key: 'z', ctrl: true },
    { action: 'redo', key: 'z', ctrl: true },
    { action: 'flip', key: 'x' },
    { action: 'flip', key: 'y' }
  ]);
  assert.deepEqual(conflicts, [{ chord: 'ctrl+z', actions: ['undo', 'redo'] }]);
  assert.equal(shortcutChord({ action: 'undo', key: 'Z', ctrl: true }), shortcutChord({ action: 'redo', key: 'z', ctrl: true }));
});

test('0087 every action is bound and every descriptor resolves as documented', () => {
  for (const action of CANVAS_SHORTCUT_ACTIONS) {
    assert.ok(CANVAS_SHORTCUT_BINDINGS.some((b) => b.action === action), `${action} has no binding`);
  }
  for (const binding of CANVAS_SHORTCUT_BINDINGS) {
    const resolved = resolveCanvasShortcut(shortcutEvent(binding), binding.requiresSelection ?? false);
    assert.ok(resolved, `binding ${shortcutChord(binding)} should resolve`);
    assert.equal(resolved?.action, binding.action, `binding ${shortcutChord(binding)}`);
    if (binding.fast) assert.equal(resolved?.fast, true, `binding ${shortcutChord(binding)} should be fast`);
  }
});

test('0087 unmodified typing does not hijack text-entry keys', () => {
  // Letters bound without modifiers must not swallow ordinary typing: the
  // Studio checks shouldIgnoreShortcut before calling the resolver.
  assert.equal(resolveCanvasShortcut({ key: 'q' }, false), null);
  assert.equal(resolveCanvasShortcut({ key: 'm' }, false)?.action, 'tool-measure');
});

/* ---------------------------------------------------------------- 0085 icons */

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]
  );
}

/** Ids declared in the PATHS map of src/icons.tsx (parsed as text: JSX cannot be imported by Node). */
export function iconIds(source: string): Set<string> {
  const start = source.indexOf('const PATHS');
  assert.ok(start >= 0, 'PATHS map present');
  const end = source.indexOf('\n};', start);
  assert.ok(end > start, 'PATHS map terminated');
  const block = source.slice(start, end);
  return new Set([...block.matchAll(/^\s{2}([A-Za-z0-9_]+):/gm)].map((m) => m[1] ?? '').filter(Boolean));
}

test('0085 every literal icon id used in the UI exists in the icon map', () => {
  const ids = iconIds(readFileSync('src/icons.tsx', 'utf8'));
  assert.ok(ids.size > 40, 'expected the icon library');
  const missing: string[] = [];
  for (const file of walk('src').filter((f) => /\.(tsx|ts)$/.test(f))) {
    const source = readFileSync(file, 'utf8');
    for (const match of source.matchAll(/<Icon\b[^>]*?\bname="([^"]+)"/g)) {
      const name = match[1] ?? '';
      if (!ids.has(name)) missing.push(`${file.replace(/\\/g, '/')}: unknown icon "${name}"`);
    }
  }
  assert.deepEqual(missing, [], 'Icon silently falls back to chip for unknown ids:\n' + missing.join('\n'));
});

test('0085 every shortcut action is referenced by the canvas key handler', () => {
  const handler = readFileSync('src/studio/SchemPcbView.tsx', 'utf8');
  const unhandled = CANVAS_SHORTCUT_ACTIONS.filter((action) => !handler.includes(`'${action}'`));
  assert.deepEqual(unhandled, [], 'actions resolved by pcb-shortcuts but never handled in SchemPcbView.tsx');
});
