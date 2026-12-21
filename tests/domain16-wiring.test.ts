/* Domain 16 wiring: proves the helper modules are actually connected to the UI for
 * 0760 (customizable cheat-sheet), 0773 (restore default panels), 0781 (command
 * palette coverage), 0782 (double-submit guard), 0783 (progress + cancel),
 * 0787 (tooltip clamping) and 0789 (descriptive undo/redo tooltips). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string): string => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

/* 0760 ------------------------------------------------------------------ */

test('0760: the ? cheat-sheet is searchable, customizable and persisted', () => {
  const studio = read('src/Studio.tsx');
  assert.match(studio, /if \(e\.key === '\?'\) \{[^}]*setShortcutsOpen/);
  const hud = read('src/studio/StudioHud.tsx');
  assert.match(hud, /filterShortcutEntries\(ALL_SHORTCUTS, query\)/);
  assert.match(hud, /applyShortcutPreferences\(filterShortcutEntries/);
  assert.match(hud, /parseShortcutPreferences\(/);
  assert.match(hud, /serializeShortcutPreferences\(next\)/);
  assert.match(hud, /SHORTCUT_PREFS_KEY = 'schemarick:shortcut-prefs:v1'/);
  assert.match(hud, /localStorage\.setItem\(SHORTCUT_PREFS_KEY/);
  assert.match(hud, /aria-pressed=\{customizing\}/);
  assert.match(hud, /aria-label=\{`\$\{pinned \? 'Unpin' : 'Pin'\} \$\{entry\.action\}`\}/);
  assert.match(hud, /aria-label=\{`\$\{hidden \? 'Show' : 'Hide'\} \$\{entry\.action\}`\}/);
  assert.match(hud, /role="dialog"/);
});

/* 0781 ------------------------------------------------------------------ */

test('0781: Ctrl+K / Ctrl+Shift+P palettes cover tools, views, settings, parts and commands', () => {
  const studio = read('src/Studio.tsx');
  const actions = /const STUDIO_ACTIONS = \[([\s\S]*?)\n  \];/.exec(studio)?.[1] ?? '';
  assert.ok(actions.length > 0);
  for (const hint of ['transport', 'circuit', 'history', 'layout', 'panel', 'library', 'connect', 'editor', 'setting', 'view', 'tool', 'parts']) {
    assert.match(actions, new RegExp(`hint: '${hint}'`), hint);
  }
  assert.match(actions, /Switch to Schematic view/);
  assert.match(actions, /Switch to PCB view/);
  assert.match(actions, /Toggle grid snap/);
  assert.match(actions, /Add a part from the library/);
  assert.match(studio, /Ctrl\+Shift\+P: action palette/);
  assert.match(studio, /quickOpenFiles\(/);
  const app = read('src/App.tsx');
  assert.match(app, /e\.key === 'k' \|\| e\.key === 'K'/);
  for (const scope of ['all', 'core', 'circuits', 'nav']) assert.match(app, new RegExp(`'${scope}'`), scope);
  assert.match(app, /searchCatalog\(q, palScope === 'core' \? 200 : 32\)/);
});

/* 0773 ------------------------------------------------------------------ */

test('0773: Restore Default Panels resets every panel to a known-good layout', () => {
  const studio = read('src/Studio.tsx');
  const reset = /function resetWorkspacePanels\(\) \{([\s\S]*?)\n  \}/.exec(studio)?.[1] ?? '';
  assert.match(reset, /setPartsOpen\(true\)/);
  assert.match(reset, /setRightOpen\(true\)/);
  assert.match(reset, /setRightTab\('inspect'\)/);
  assert.match(reset, /setTermOpen\(false\)/);
  assert.match(reset, /setRightWidth\(384\)/);
  assert.match(studio, /onResetPanels=\{resetWorkspacePanels\}/);
  const toolbar = read('src/studio/StudioToolbar.tsx');
  assert.match(toolbar, /Restore Default Panels/);
  assert.match(toolbar, /onResetPanels\(\)/);
});

/* 0782 ------------------------------------------------------------------ */

test('0782: slow Studio actions are single-flight and the toolbar reflects it', () => {
  const studio = read('src/Studio.tsx');
  assert.match(studio, /function runBusy\(key, label, task\)/);
  assert.match(studio, /if \(b\.key\) \{ onToast\('Still working: ' \+ b\.label \+ '…'\); return; \}/);
  assert.match(studio, /runBusy\('sketch', 'Running sketch', compileAndRunSketch\)/);
  for (const key of ['export-json', 'export-bom', 'export-platformio', 'export-arduino', 'export-cmake', 'export-html', 'export-diagnostics']) {
    assert.match(studio, new RegExp(`runBusy\\('${key}'`), key);
  }
  assert.match(studio, /busyAction=\{busyAction\}/);
  const toolbar = read('src/studio/StudioToolbar.tsx');
  assert.match(toolbar, /busyAction\?: string \| null/);
  assert.match(toolbar, /disabled=\{!!busyAction\}/);
  assert.match(toolbar, /data-testid="studio-busy"/);
});

/* 0783 ------------------------------------------------------------------ */

test('0783: startup shows a determinate bar after 500 ms with a working Cancel', () => {
  const studio = read('src/Studio.tsx');
  assert.match(studio, /startupSlowTimerRef\.current = setTimeout\(\(\) => \{[^}]*setStartupSlow\(true\)[^}]*\}, 500\)/);
  assert.match(studio, /setStartupProgressUi\(\{ percent: typeof progress\.percent === 'number' \? progress\.percent : null, label: progress\.label \|\| progress\.stepId \|\| progress\.phase \}\)/);
  assert.match(studio, /role="progressbar" aria-label="Workspace startup progress" aria-valuemin=\{0\} aria-valuemax=\{100\} aria-valuenow=\{startupProgressUi\.percent \?\? undefined\}/);
  assert.match(studio, /data-testid="startup-progress"/);
  assert.match(studio, /abortScopeRef\.current\?\.abort\('Startup cancelled by user'\)/);
  assert.match(studio, /finishStartupProgress\(\)/);
  assert.match(read('src/styles/studio.css'), /\.startup-progress\{/);
});

/* 0787 ------------------------------------------------------------------ */

test('0787: hover tooltips flip and clamp inside the editor viewport', () => {
  const studio = read('src/Studio.tsx');
  assert.match(studio, /clampPopupPosition\(\s*\{ left: hoverDoc\.x, top: hoverDoc\.y, width: 0, height: 0 \},/);
  assert.match(studio, /maxWidth: place\.maxWidth/);
  assert.match(studio, /role="tooltip"/);
  /* Context menus are clamped too (the other overlay that can run off-screen). */
  assert.match(studio, /clampContextMenu\(x, y,/);
});

/* 0789 ------------------------------------------------------------------ */

test('0789: undo/redo tooltips name the pending action and its shortcut', () => {
  const studio = read('src/Studio.tsx');
  assert.match(studio, /undoLabel=\{historyRef\.current\.undoLabel\}/);
  assert.match(studio, /redoLabel=\{historyRef\.current\.redoLabel\}/);
  const toolbar = read('src/studio/StudioToolbar.tsx');
  assert.match(toolbar, /title=\{`Undo: \$\{undoLabel \|\| 'last edit'\} \(\$\{undoKeys\}\)`\}/);
  assert.match(toolbar, /title=\{`Redo: \$\{redoLabel \|\| 'last undone edit'\} \(\$\{redoKeys\}\)`\}/);
  assert.match(toolbar, /aria-label=\{`Undo\$\{undoLabel \? ' ' \+ undoLabel : ' last edit'\}, shortcut \$\{undoKeys\}`\}/);
});

/* 0767 ------------------------------------------------------------------ */

test('0767: named empty panels have copy and the projects modal renders it', () => {
  const modals = read('src/studio/StudioModals.tsx');
  assert.match(modals, /import \{ EmptyState \} from '\.\/EmptyState\.tsx'/);
  assert.match(modals, /const empty = emptyStateFor\('projects'\)/);
  assert.match(modals, /const empty = emptyStateFor\('search'\)/);
  assert.match(modals, /<EmptyState title=\{empty\.title\} hint=\{empty\.hint\} \/>/);
  assert.match(modals, /actionLabel="Clear filter" onAction=\{\(\) => setProjQ\(''\)\}/);
  const empty = read('src/studio/EmptyState.tsx');
  assert.match(empty, /role="status"/);
  assert.match(empty, /className="empty-state-title"/);
  assert.match(empty, /className="empty-state-hint"/);
  const sidebar = read('src/studio/PcbLeftSidebar.tsx');
  assert.match(sidebar, /const empty = emptyStateFor\('search'\)/);
  assert.match(sidebar, /<EmptyState title=\{empty\.title\} hint=\{empty\.hint\}/);
  const hardware = read('src/studio/hardware-panel.tsx');
  assert.match(hardware, /const empty = emptyStateFor\('serial'\)/);
  assert.match(hardware, /<EmptyState title=\{empty\.title\} hint=\{empty\.hint\} \/>/);
});

/* 0799 ------------------------------------------------------------------ */

test('0799: a structured usability report is one click from the sidebar', () => {
  const app = read('src/App.tsx');
  assert.match(app, /buildUsabilityFeedbackUrl\('bnbcast\/Schemarick', \{ workflow: 'Studio \(name the workflow\)'/);
  assert.match(app, /Report a confusing workflow ↗/);
  assert.match(app, /target="_blank" rel="noopener noreferrer"/);
});

/* 0798 ------------------------------------------------------------------ */

test('0798: every core workflow step has a keyboard entry point (static audit)', () => {
  const studio = read('src/Studio.tsx');
  const toolbar = read('src/studio/StudioToolbar.tsx');
  const steps: Array<[string, RegExp]> = [
    ['create', /onNewBlank=/],
    ['place', /const stableAddPart = useCallback\(\(c\) => \{[\s\S]{0,120}?addPartLatestRef\.current\(c\)/],
    ['select-on-canvas', /<svg id="studio-svg"[\s\S]*?tabIndex=\{0\}[\s\S]*?onKeyDown=\{onSvgKeyDown\}/],
    ['simulate', /onToggleRun=/],
    ['view-pcb', /Switch to PCB view|switchViewMode\('pcb'\)/],
    ['drc', /onRunErc=/],
    ['export', /onExportBom=|onExportJson=/]
  ];
  for (const [step, pattern] of steps) assert.match(studio + toolbar, pattern, step);
  /* Known gap: the SVG canvas exposes parts/pins to Enter/Space only after focus,
     but pins are not individually focusable yet, so wiring is pointer-first. */
  assert.doesNotMatch(studio, /className="pin"[^>]*tabIndex/, 'document the pin-focus gap honestly');
});

