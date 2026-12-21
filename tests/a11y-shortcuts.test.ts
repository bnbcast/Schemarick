import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeShortcutCombo,
  formatShortcut,
  eventToShortcut,
  isBrowserReservedShortcut,
  isEditableTarget,
  shouldIgnoreShortcut,
  detectShortcutCollisions,
  detectPlatform,
  filterShortcutEntries,
  type ShortcutBinding
} from '../src/studio/a11y-shortcuts.ts';
import { resolveCanvasShortcut } from '../src/studio/pcb-shortcuts.ts';

test('primary modifier normalizes to Mod across macOS and Windows/Linux', () => {
  assert.equal(normalizeShortcutCombo('Cmd+Shift+Z', 'mac'), 'Mod+Shift+Z');
  assert.equal(normalizeShortcutCombo('Ctrl+Shift+Z', 'windows'), 'Mod+Shift+Z');
  assert.equal(normalizeShortcutCombo('shift+ctrl+z', 'linux'), 'Mod+Shift+Z');
  /* Control is a different key from Cmd on macOS. */
  assert.equal(normalizeShortcutCombo('Ctrl+Z', 'mac'), 'Ctrl+Z');
  assert.equal(normalizeShortcutCombo('Meta+Z', 'windows'), 'Meta+Z');
  assert.equal(normalizeShortcutCombo('Ctrl++', 'windows'), 'Mod++');
  assert.equal(normalizeShortcutCombo('', 'windows'), '');
});

test('shortcut display uses platform conventions', () => {
  assert.equal(formatShortcut('Mod+Shift+Z', 'mac'), '⇧⌘Z');
  assert.equal(formatShortcut('Mod+Shift+Z', 'windows'), 'Ctrl+Shift+Z');
  assert.equal(formatShortcut('Mod+Z', 'mac'), '⌘Z');
  assert.equal(formatShortcut('Mod+Z', 'linux'), 'Ctrl+Z');
  assert.equal(formatShortcut('Ctrl++', 'windows'), 'Ctrl++');
  assert.equal(formatShortcut('Mod+ArrowLeft', 'windows'), 'Ctrl+←');
});

test('eventToShortcut mirrors the modifier normalization', () => {
  assert.equal(eventToShortcut({ key: 'z', ctrlKey: true, shiftKey: true }, 'windows'), 'Mod+Shift+Z');
  assert.equal(eventToShortcut({ key: 'z', metaKey: true, shiftKey: true }, 'mac'), 'Mod+Shift+Z');
  assert.equal(eventToShortcut({ key: 'Escape' }, 'mac'), 'Escape');
  assert.equal(detectPlatform('Mozilla/5.0 (Macintosh)'), 'mac');
  assert.equal(detectPlatform('Mozilla/5.0 (X11; Linux x86_64)'), 'linux');
  assert.equal(detectPlatform('Mozilla/5.0 (Windows NT 10.0)'), 'windows');
});

test('browser-critical shortcuts are reserved, app shortcuts are not', () => {
  const win = (key: string, extra: Partial<{ ctrlKey: boolean; shiftKey: boolean; altKey: boolean }> = {}) => ({ key, ctrlKey: true, ...extra });
  for (const key of ['t', 'w', 'r']) assert.equal(isBrowserReservedShortcut(win(key), 'windows'), true, key);
  assert.equal(isBrowserReservedShortcut(win('i', { shiftKey: true }), 'windows'), true);
  assert.equal(isBrowserReservedShortcut({ key: 'F12' }, 'windows'), true);
  assert.equal(isBrowserReservedShortcut({ key: 'F5' }, 'mac'), true);
  assert.equal(isBrowserReservedShortcut(win('p'), 'windows'), false);
  assert.equal(isBrowserReservedShortcut(win('z'), 'windows'), false);
  assert.equal(isBrowserReservedShortcut({ key: 'r', metaKey: true }, 'mac'), true);
  /* Ctrl+R is not reload on macOS. */
  assert.equal(isBrowserReservedShortcut({ key: 'r', ctrlKey: true }, 'mac'), false);
});

test('editable targets keep native typing and editing', () => {
  assert.equal(isEditableTarget({ tagName: 'INPUT' }), true);
  assert.equal(isEditableTarget({ tagName: 'textarea' }), true);
  assert.equal(isEditableTarget({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(isEditableTarget({ tagName: 'DIV' }), false);
  assert.equal(isEditableTarget(null), false);

  const input = { tagName: 'INPUT' };
  assert.equal(shouldIgnoreShortcut({ key: 'z', ctrlKey: true }, input, 'windows'), true);
  assert.equal(shouldIgnoreShortcut({ key: 'a', ctrlKey: true }, input, 'windows'), true);
  assert.equal(shouldIgnoreShortcut({ key: 'ArrowLeft' }, input, 'windows'), true);
  assert.equal(shouldIgnoreShortcut({ key: 'Escape' }, input, 'windows'), false);
  assert.equal(shouldIgnoreShortcut({ key: 'z', ctrlKey: true }, { tagName: 'DIV' }, 'windows'), false);
  assert.equal(shouldIgnoreShortcut({ key: 't', ctrlKey: true }, { tagName: 'DIV' }, 'windows'), true);
});

test('collision detection catches cross-platform duplicates within a scope', () => {
  const bindings: ShortcutBinding[] = [
    { id: 'undo', combo: 'Mod+Z', scope: 'canvas' },
    { id: 'undo-mac', combo: 'Cmd+Z', scope: 'canvas' },
    { id: 'redo', combo: 'Ctrl+Shift+Z', scope: 'canvas' },
    { id: 'editor-undo', combo: 'Ctrl+Z', scope: 'editor' },
    { id: 'editor-undo-2', combo: 'Control+Z', scope: 'editor' },
    { id: 'dup', combo: 'Ctrl+Z', scope: 'canvas' }
  ];
  const collisions = detectShortcutCollisions(bindings, 'mac');
  assert.equal(collisions.length, 2);
  assert.deepEqual(collisions[0]?.ids, ['undo', 'undo-mac']);
  assert.equal(collisions[0]?.display, '⌘Z');
  assert.equal(collisions[0]?.scope, 'canvas');
  assert.deepEqual(collisions[1]?.ids, ['editor-undo', 'editor-undo-2']);
  assert.equal(collisions[1]?.display, '⌃Z');
  assert.equal(collisions[1]?.scope, 'editor');
});

test('canvas shortcut resolver claims no browser-reserved combo', () => {
  const reserved = [
    { key: 't', ctrlKey: true },
    { key: 'w', ctrlKey: true },
    { key: 'r', ctrlKey: true },
    { key: 'i', ctrlKey: true, shiftKey: true },
    { key: 'F12' }
  ];
  for (const event of reserved) {
    assert.equal(resolveCanvasShortcut(event, false), null, JSON.stringify(event));
  }
  /* The same combos with the macOS primary modifier must also stay unclaimed. */
  for (const event of reserved.slice(0, 3)) {
    assert.equal(resolveCanvasShortcut({ ...event, ctrlKey: false, metaKey: true }, false), null, JSON.stringify(event));
  }
});

test('canvas resolver has no duplicate bindings across Ctrl and Cmd', () => {
  const keys = ['a', 'c', 'd', 'f', 'g', 'h', 'k', 'm', 'r', 's', 't', 'v', 'w', 'x', 'y', 'z', '0', '1', '?', 'Escape', 'Delete', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
  const bindings: ShortcutBinding[] = [];
  for (const key of keys) {
    for (const mods of [{}, { ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { ctrlKey: true, shiftKey: true }, { altKey: true }]) {
      const resolved = resolveCanvasShortcut({ key, ...mods }, true);
      if (!resolved) continue;
      const combo = eventToShortcut({ key, ...mods }, 'windows');
      bindings.push({ id: resolved.action, combo, scope: 'canvas' });
    }
  }
  assert.deepEqual(detectShortcutCollisions(bindings, 'windows'), []);
  assert.ok(bindings.length > 20);
});

test('cheat-sheet search filters keys, actions and scopes', () => {
  const entries = [
    { keys: 'Ctrl+Z', action: 'Undo', scope: 'Editor' },
    { keys: '?', action: 'Toggle help' }
  ];
  assert.equal(filterShortcutEntries(entries, '').length, 2);
  assert.deepEqual(filterShortcutEntries(entries, 'undo').map((e) => e.keys), ['Ctrl+Z']);
  assert.deepEqual(filterShortcutEntries(entries, 'editor').map((e) => e.keys), ['Ctrl+Z']);
  assert.deepEqual(filterShortcutEntries(entries, 'ctrl').map((e) => e.keys), ['Ctrl+Z']);
  assert.deepEqual(filterShortcutEntries(entries, 'help').map((e) => e.keys), ['?']);
  assert.deepEqual(filterShortcutEntries(entries, 'zzz'), []);
});
