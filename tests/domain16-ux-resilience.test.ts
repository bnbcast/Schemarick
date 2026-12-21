/* Domain 16 UX resilience: shortcut-sheet customization (0760), empty states (0767),
 * actionable error recovery (0768), toast queue (0769), viewport/zoom layout contract
 * (0770/0771), busy guard (0782), determinate progress (0783), length units (0794)
 * and structured usability feedback (0799). */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyShortcutPreferences,
  buildUsabilityFeedbackUrl,
  BusyGuard,
  classifyViewport,
  classifyToastTone,
  DEFAULT_SHORTCUT_PREFERENCES,
  effectiveViewportAtZoom,
  EMPTY_STATES,
  emptyStateFor,
  formatLength,
  MAX_VISIBLE_TOASTS,
  parseLength,
  parseShortcutPreferences,
  progressAfter,
  recoveryMessage,
  recoveryToast,
  reflowsAtZoom,
  sanitizeErrorMessage,
  sanitizeToastMessage,
  serializeShortcutPreferences,
  shortcutEntryId,
  SLOW_OPERATION_MS,
  studioLayoutForWidth,
  ToastQueue,
  unitToMm,
  mmToUnit,
  VIEWPORT_TEST_MATRIX,
  type EmptyPanelId
} from '../src/studio/ux-resilience.ts';

/* ---------------------------- 0760 ---------------------------- */

const SHEET = [
  { keys: 'Ctrl+Z', action: 'Undo', scope: 'studio' },
  { keys: 'Ctrl+Shift+Z', action: 'Redo', scope: 'studio' },
  { keys: 'W', action: 'Wire tool', scope: 'canvas' },
  { keys: '?', action: 'Toggle cheat-sheet' }
];

test('0760: shortcut preferences hide and pin rows, and persist round-trip', () => {
  const prefs = { hidden: [shortcutEntryId(SHEET[2]!)], pinned: [shortcutEntryId(SHEET[1]!)] };
  const visible = applyShortcutPreferences(SHEET, prefs);
  assert.deepEqual(visible.map((e) => e.action), ['Redo', 'Undo', 'Toggle cheat-sheet']);
  const roundTrip = parseShortcutPreferences(serializeShortcutPreferences(prefs));
  assert.deepEqual(roundTrip, { hidden: prefs.hidden, pinned: prefs.pinned });
  assert.deepEqual(applyShortcutPreferences(SHEET, roundTrip), visible);
});

test('0760: malformed or hostile preferences fall back safely', () => {
  assert.deepEqual(parseShortcutPreferences(null), DEFAULT_SHORTCUT_PREFERENCES);
  assert.deepEqual(parseShortcutPreferences('{not json'), DEFAULT_SHORTCUT_PREFERENCES);
  assert.deepEqual(parseShortcutPreferences('{"hidden":[1,"a","a"],"pinned":["a","b"]}'), { hidden: ['a'], pinned: ['b'] });
  /* A row cannot be pinned and hidden at once. */
  assert.deepEqual(parseShortcutPreferences('{"hidden":["x"],"pinned":["x"]}'), { hidden: ['x'], pinned: [] });
});

/* ---------------------------- 0767 ---------------------------- */

test('0767: every registered panel has a non-empty empty state with a hint', () => {
  const panels = Object.keys(EMPTY_STATES) as EmptyPanelId[];
  assert.ok(panels.length >= 8);
  for (const panel of panels) {
    const spec = emptyStateFor(panel);
    assert.ok(spec.title.length > 0, panel);
    assert.ok(spec.hint.length > 0, panel);
    assert.doesNotMatch(spec.title + spec.hint, /undefined|null/, panel);
  }
  assert.equal(EMPTY_STATES.drc.title, 'No design-rule errors');
  assert.ok(EMPTY_STATES.serial.action, 'serial panel offers a retry action');
});

/* ---------------------------- 0768 ---------------------------- */

test('0768: recovery messages are actionable and category-specific', () => {
  const storage = recoveryMessage(Object.assign(new Error('QuotaExceededError: disk full'), { code: 'QUOTA' }), 'Save');
  assert.equal(storage.category, 'storage');
  assert.equal(storage.recoverable, true);
  assert.ok(storage.actions.some((a) => /free space|export/i.test(a)));
  assert.match(storage.title, /^Save: /);

  const permission = recoveryMessage(new Error('NotAllowedError: permission denied'));
  assert.equal(permission.category, 'permission');
  assert.equal(permission.recoverable, false);
  assert.ok(permission.actions.some((a) => /grant/i.test(a)));

  const network = recoveryMessage(new Error('Failed to fetch'));
  assert.equal(network.category, 'network');
  assert.ok(network.actions[0]?.includes('connection'));

  const cancelled = recoveryMessage(Object.assign(new Error('aborted'), { name: 'AbortError' }));
  assert.equal(cancelled.category, 'cancelled');
  assert.match(cancelled.actions[0] ?? '', /Nothing was changed/);
});

test('0768: stack traces and absolute paths never reach the user', () => {
  const error = new Error('Export failed\n    at writeGerber (C:\\Users\\me\\src\\gerber.ts:42:7)\n    at run (/home/me/app.ts:9:1)');
  const detail = sanitizeErrorMessage(error);
  assert.doesNotMatch(detail, /\bat\s/, detail);
  assert.doesNotMatch(detail, /[A-Za-z]:\\/, detail);
  assert.equal(detail, 'Export failed');
  const toast = recoveryToast(error, 'Gerber');
  assert.ok(toast.length < 400);
  assert.match(toast, /Gerber: /);
});

/* ---------------------------- 0769 ---------------------------- */

test('0769: toasts stack newest-first and cap at the visible maximum', () => {
  const queue = new ToastQueue(3);
  for (let i = 0; i < 5; i++) queue.push({ message: 'notice ' + i }, i);
  assert.equal(queue.items().length, 3);
  assert.equal(queue.items()[0]?.message, 'notice 4');
});

test('0769: critical errors survive the burst cap and hover, and never expire', () => {
  const queue = new ToastQueue(2);
  queue.push({ message: 'Saved', tone: 'success' }, 0);
  queue.push({ message: 'Export failed: disk full', tone: 'error' }, 10);
  const critical = queue.items().find((t) => t.tone === 'error');
  assert.ok(critical);
  assert.equal(critical?.critical, true);
  queue.push({ message: 'Another note' }, 20);
  assert.ok(queue.items().some((t) => t.id === critical?.id), 'critical toast is not evicted');
  const expired = queue.tick(1_000_000);
  assert.ok(!expired.includes(critical!.id), 'critical toast never expires');
  assert.ok(queue.items().some((t) => t.id === critical?.id));
  assert.equal(queue.dismiss(critical!.id), true);
  assert.ok(!queue.items().some((t) => t.id === critical?.id));
});

test('0769: hover pauses timers and resume continues from the remaining time', () => {
  const queue = new ToastQueue();
  const item = queue.push({ message: 'Copied', durationMs: 1000 }, 0);
  queue.pause(400);
  const paused = queue.items()[0]!;
  assert.equal(paused.paused, true);
  assert.equal(paused.remainingMs, 600);
  assert.deepEqual(queue.tick(5000), [], 'paused toast does not expire');
  queue.resume(5000);
  assert.deepEqual(queue.tick(5599), [], 'still 1 ms left');
  assert.deepEqual(queue.tick(5600), [item.id], 'expires exactly when the remaining time runs out');
});

test('0769: non-critical toasts auto-expire and duplicate ids replace in place', () => {
  const queue = new ToastQueue();
  queue.push({ id: 'same', message: 'first', durationMs: 500 }, 0);
  queue.push({ id: 'same', message: 'second', durationMs: 500 }, 100);
  assert.equal(queue.items().length, 1);
  assert.equal(queue.items()[0]?.message, 'second');
  assert.deepEqual(queue.tick(700), ['same']);
  assert.equal(queue.items().length, 0);
  assert.equal(MAX_VISIBLE_TOASTS, 4);
});

test('0769: legacy strings are classified so errors become persistent alerts', () => {
  assert.equal(classifyToastTone('Save failed: quota exceeded'), 'error');
  assert.equal(classifyToastTone('Could not create share link.'), 'error');
  assert.equal(classifyToastTone('0 ERC errors · all nets verified'), 'info', '"0 errors" is not an error');
  assert.equal(classifyToastTone('Exported schemarick-gerber.zip'), 'success');
  assert.equal(classifyToastTone('Copied pin U1:VCC'), 'success');
  assert.equal(classifyToastTone('2 invalid parts skipped'), 'warning');
  assert.equal(classifyToastTone('Simulation running'), 'info');
  /* An inferred error tone is critical and therefore survives dismissal-free. */
  const queue = new ToastQueue();
  const item = queue.push({ message: 'Export failed', tone: classifyToastTone('Export failed') }, 0);
  assert.equal(item.tone, 'error');
  assert.equal(item.critical, true);
  assert.equal(item.remainingMs, Number.POSITIVE_INFINITY);
});

test('0768/0769: stack traces never reach a toast', () => {
  assert.equal(
    sanitizeToastMessage('Export failed\n    at writeGerber (C:\\src\\gerber.ts:42:7)\n  at run (/home/me/app.ts:9:1)'),
    'Export failed'
  );
  assert.equal(sanitizeToastMessage('  spaced   out  '), 'spaced out');
  assert.equal(sanitizeToastMessage('x'.repeat(1000)).length, 400);
  const queue = new ToastQueue();
  const item = queue.push({ message: 'Save failed\n    at save (https://app.test/studio.js:10:3)' }, 0);
  assert.equal(item.message, 'Save failed');
});

/* ---------------------------- 0770 / 0771 ---------------------------- */

test('0770: the required viewport matrix classifies consistently with the CSS breakpoints', () => {
  const byName = Object.fromEntries(VIEWPORT_TEST_MATRIX.map((v) => [v.name, classifyViewport(v.width)]));
  assert.deepEqual(byName, { laptop: 'laptop', ultrawide: 'ultrawide', tablet: 'tablet', 'split-screen': 'compact' });
  assert.equal(classifyViewport(0), 'phone');
  assert.equal(classifyViewport(560), 'phone');
  assert.equal(classifyViewport(560.5), 'compact');
  assert.equal(classifyViewport(1920), 'desktop');
  assert.equal(classifyViewport(Number.NaN), 'phone');
});

test('0770: Studio panes are sheets on tablets and docks on laptops', () => {
  const tablet = studioLayoutForWidth(768);
  assert.equal(tablet.panes, 'sheet');
  assert.equal(tablet.workbench, 'bottom');
  assert.equal(tablet.sidebar, 'inline');
  const phone = studioLayoutForWidth(390);
  assert.equal(phone.sidebar, 'overlay');
  const laptop = studioLayoutForWidth(1280);
  assert.deepEqual(laptop, { viewport: 'laptop', panes: 'inline', workbench: 'right', sidebar: 'inline' });
  const ultrawide = studioLayoutForWidth(3440);
  assert.equal(ultrawide.viewport, 'ultrawide');
});

test('0771: 200% zoom halves the CSS viewport and still lands in a reflowing band', () => {
  assert.deepEqual(effectiveViewportAtZoom(1280, 720, 200), { width: 640, height: 360, zoom: 2 });
  assert.deepEqual(effectiveViewportAtZoom(1920, 1080, 200), { width: 960, height: 540, zoom: 2 });
  assert.equal(effectiveViewportAtZoom(800, 600, 10).zoom, 0.25, 'zoom clamps to 25%');
  assert.equal(effectiveViewportAtZoom(800, 600, 900).zoom, 5, 'zoom clamps to 500%');
  for (const width of [1280, 1366, 1440, 1920, 2560]) assert.equal(reflowsAtZoom(width, 800), true, String(width));
  const tiny = effectiveViewportAtZoom(640, 800, 200);
  assert.equal(tiny.width, 320);
  assert.equal(studioLayoutForWidth(tiny.width).panes, 'sheet');
});

/* ---------------------------- 0782 ---------------------------- */

test('0782: a slow action cannot be started twice', () => {
  const guard = new BusyGuard();
  assert.equal(guard.busy, false);
  assert.equal(guard.start('export', 'Exporting Gerber'), true);
  assert.equal(guard.busy, true);
  assert.equal(guard.label, 'Exporting Gerber');
  assert.equal(guard.start('save', 'Saving'), false, 'second click is rejected synchronously');
  assert.equal(guard.state().key, 'export');
  assert.equal(guard.finish('save'), false, 'a different action cannot release it');
  assert.equal(guard.finish('export'), true);
  assert.equal(guard.busy, false);
  assert.equal(guard.finish(), false, 'finishing twice is a no-op');
});

/* ---------------------------- 0783 ---------------------------- */

test('0783: progress is hidden under 500 ms and determinate afterwards', () => {
  assert.equal(progressAfter(0, 0, 4).visible, false);
  assert.equal(progressAfter(SLOW_OPERATION_MS - 1, 1, 4).visible, false);
  const half = progressAfter(SLOW_OPERATION_MS, 2, 4, 'Restoring project');
  assert.deepEqual(half, { visible: true, indeterminate: false, percent: 50, label: 'Restoring project', cancellable: true });
  assert.equal(progressAfter(600, 4, 4).cancellable, false, 'nothing to cancel at 100%');
  assert.equal(progressAfter(600, 4, 4).percent, 100);
  const unknownTotal = progressAfter(600, 1, 0, 'Indexing');
  assert.equal(unknownTotal.indeterminate, true);
  assert.equal(unknownTotal.percent, null);
  assert.equal(progressAfter(600, 1, 0, 'Indexing', true).label, 'Cancelling…');
  /* Percent is clamped even if a caller over-reports. */
  assert.equal(progressAfter(600, 9, 4).percent, 100);
});

/* ---------------------------- 0794 ---------------------------- */

test('0794: mm/mil/inch conversions round-trip and parse suffixes', () => {
  assert.equal(unitToMm(100, 'mil'), 2.54);
  assert.equal(unitToMm(1, 'inch'), 25.4);
  assert.equal(unitToMm(2.54, 'mm'), 2.54);
  assert.equal(Number(mmToUnit(2.54, 'mil').toFixed(0)), 100);
  assert.equal(Number(mmToUnit(25.4, 'inch').toFixed(2)), 1);
  assert.equal(formatLength(2.54, 'mil'), '100 mil');
  assert.equal(formatLength(0.254, 'mm'), '0.254 mm');
  assert.equal(parseLength('10mil'), 0.254);
  assert.equal(parseLength('0.25mm'), 0.25);
  assert.equal(parseLength('1in'), 25.4);
  assert.equal(parseLength('2.5', 'mil'), 0.0635);
  assert.equal(parseLength('abc'), null);
  assert.equal(parseLength(''), null);
  for (const unit of ['mm', 'mil', 'inch'] as const) {
    assert.ok(Math.abs((parseLength(String(mmToUnit(1.27, unit)), unit) ?? 0) - 1.27) < 1e-6, unit);
  }
});

/* ---------------------------- 0799 ---------------------------- */

test('0799: usability feedback becomes a structured, prefilled issue', () => {
  const url = buildUsabilityFeedbackUrl('bnbcast/Schemarick', {
    workflow: 'Autoroute a small board',
    whatHappened: 'The router gave up with no visible reason',
    expected: 'A message naming the blocking clearance rule',
    severity: 'major',
    browser: 'Firefox 140 on Windows'
  });
  assert.ok(url.startsWith('https://github.com/bnbcast/Schemarick/issues/new?'));
  const parsed = new URL(url);
  assert.match(parsed.searchParams.get('title') ?? '', /^\[UX\] major: Autoroute/);
  const body = parsed.searchParams.get('body') ?? '';
  assert.match(body, /### Workflow\nAutoroute a small board/);
  assert.match(body, /### Severity\nmajor/);
  assert.match(body, /### What happened\nThe router gave up/);
  assert.match(body, /### What I expected\nA message/);
  assert.match(body, /### Environment\nFirefox 140/);
  assert.equal(parsed.searchParams.get('labels'), 'ux');
});
