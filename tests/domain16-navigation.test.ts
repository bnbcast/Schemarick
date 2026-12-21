/* Domain 16 navigation & interaction: 0753 (keyboard reachability), 0766 (no native
 * confirm/alert/prompt), 0788 (pointer-cancel / drag-outside-window), 0790 (context
 * menu clamp + keyboard + dismiss) and 0795 (clipboard feedback and fallback). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string): string => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

/* 0753 ------------------------------------------------------------------ */

test('0753: every menu has a keyboard model and every toggle is a button', () => {
  const files = ['src/Studio.tsx', 'src/studio/PcbLeftSidebar.tsx', 'src/studio/PcbStudioDock.tsx', 'src/studio/StudioToolbar.tsx', 'src/studio/PcbTopMenuBar.tsx'];
  let menuCount = 0;
  for (const file of files) {
    const source = read(file);
    menuCount += (source.match(/role="menu"/g) ?? []).length;
    /* No aria-expanded on a non-interactive element: it must be a button or a role=button/menuitem/tab. */
    const expandedTags = source.match(/<(button|div|span|a)\b[^>]*aria-expanded=[^>]*>/g) ?? [];
    const badExpanded = expandedTags.filter((tag) => !/^<button/.test(tag) && !/role="(menuitem|button|tab)"/.test(tag));
    assert.deepEqual(badExpanded.map((t) => t.replace(/\s+/g, ' ').slice(0, 90)), [], file);
  }
  assert.ok(menuCount >= 4, `expected menus across the Studio, found ${menuCount}`);
  const studio = read('src/Studio.tsx');
  /* The shared menu shell implements roving focus, Escape and Tab dismissal. */
  assert.match(studio, /const next = menuIndexForKey\(items\.indexOf\(document\.activeElement\), items\.length, e\.key\)/);
  assert.match(studio, /if \(e\.key === 'Escape'\)/);
  assert.match(studio, /if \(e\.key === 'Tab'\)/);
  assert.match(studio, /document\.addEventListener\('pointerdown', onDown, true\)/);
  assert.match(studio, /window\.addEventListener\('blur', onBlur\)/);
});

test('0753: canvases, modals, inspector inputs and dock tabs are keyboard reachable', () => {
  const studio = read('src/Studio.tsx');
  const canvasTag = /<svg id="studio-svg"[\s\S]*?onContextMenu=\{\(e\) => e\.preventDefault\(\)\} \/>/.exec(studio)?.[0] ?? '';
  assert.match(canvasTag, /tabIndex=\{0\}/, 'main canvas is focusable');
  assert.match(canvasTag, /role="group"/, 'main canvas has a role');
  assert.match(canvasTag, /onKeyDown=\{onSvgKeyDown\}/, 'main canvas has a key handler');
  assert.match(studio, /useDialogEntry\(/);
  /* Inspector controls are native form elements with labels. */
  const inspector = read('src/studio/PcbInspectorPanel.tsx');
  const controls = inspector.match(/<(input|select|textarea)\b[^>]*>/g) ?? [];
  assert.ok(controls.length > 0);
  const unlabelled = controls.filter((tag) => !/aria-label=|aria-labelledby=|\bid=/.test(tag));
  assert.deepEqual(unlabelled.map((t) => t.slice(0, 80)), []);
  /* Dock tabs use roving tabindex. */
  const dock = read('src/studio/PcbStudioDock.tsx');
  assert.match(dock, /tabIndex=\{active \? 0 : -1\}/);
  assert.match(dock, /tabIndexForKey\(index, LAYER_TABS\.length, e\.key/);
  /* Every toolbar action is a real button. */
  const toolbar = read('src/studio/StudioToolbar.tsx');
  assert.ok((toolbar.match(/<button/g) ?? []).length > 30);
});

/* 0766 ------------------------------------------------------------------ */

test('0766: no native alert/confirm/prompt remains; an accessible ConfirmDialog replaces them', () => {
  const offenders: string[] = [];
  const files = ['src/Studio.tsx', 'src/studio/SchemPcbView.tsx', 'src/App.tsx', 'src/app/ProfileView.tsx', 'src/studio/StudioModals.tsx'];
  for (const file of files) {
    const source = read(file).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
    const matches = source.match(/\b(window\.)?(alert|confirm|prompt)\s*\(/g) ?? [];
    for (const match of matches) offenders.push(`${file}: ${match}`);
  }
  assert.deepEqual(offenders, []);
  const dialog = read('src/studio/ConfirmDialog.tsx');
  assert.match(dialog, /role="alertdialog"/);
  assert.match(dialog, /aria-modal="true"/);
  assert.match(dialog, /aria-labelledby="confirm-title"/);
  assert.match(dialog, /aria-describedby="confirm-message"/);
  assert.match(dialog, /useDialogA11y\(cardRef, onCancel, open\)/);
  assert.match(dialog, /useModalScrollLock\(open\)/);
  for (const host of ['src/Studio.tsx', 'src/studio/SchemPcbView.tsx']) {
    const source = read(host);
    assert.match(source, /<ConfirmDialog/, host);
    assert.match(source, /onConfirm=\{\(\) => settleConfirm\(true\)\}/, host);
    assert.match(source, /onCancel=\{\(\) => settleConfirm\(false\)\}/, host);
  }
});

/* 0788 ------------------------------------------------------------------ */

test('0788: drags release on pointercancel, window blur and page hide', () => {
  const studio = read('src/Studio.tsx');
  assert.match(studio, /window\.addEventListener\('pointercancel', onWinPointerEnd\)/);
  assert.match(studio, /window\.addEventListener\('blur', onBlur\)/);
  assert.match(studio, /const cancelled = !!\(e && e\.type === 'pointercancel'\)/);
  assert.match(studio, /0006: Escape \/ window blur \/ pointercancel abort an in-flight drag/);
  const pcb = read('src/studio/SchemPcbView.tsx');
  assert.match(pcb, /window\.addEventListener\('blur', releaseDrags\)/);
  assert.match(pcb, /window\.addEventListener\('pointercancel', onPointerCancel\)/);
  assert.match(pcb, /document\.addEventListener\('visibilitychange', onVisibility\)/);
  assert.match(pcb, /dragRef\.current = null/);
  for (const file of ['src/studio/PcbGamepadCanvas.tsx', 'src/studio/PcbPhotoAnd3DView.tsx']) {
    assert.match(read(file), /window\.addEventListener\('blur', onBlur\)/, file);
  }
});

/* 0790 ------------------------------------------------------------------ */

test('0790: context menus clamp to the viewport, navigate by keyboard and dismiss outside', () => {
  const studio = read('src/Studio.tsx');
  /* Every right-click menu goes through the shared shell. */
  assert.doesNotMatch(studio, /<div className="studio-ctx-menu" role="menu" style=\{\{ left: ctxMenu\.x/);
  assert.ok((studio.match(/<StudioContextMenu /g) ?? []).length >= 5);
  const sidebar = read('src/studio/PcbLeftSidebar.tsx');
  assert.match(sidebar, /clampContextMenu\(/);
  assert.match(sidebar, /menuIndexForKey\(current, items\.length, e\.key\)/);
  assert.match(sidebar, /role="menu"/);
  assert.match(sidebar, /role="menuitemradio"/);
});

/* 0795 ------------------------------------------------------------------ */

test('0795: every Studio clipboard action goes through the fallback-aware helper', () => {
  const studio = read('src/Studio.tsx');
  const direct = studio.match(/navigator\.clipboard\.writeText/g) ?? [];
  assert.deepEqual(direct, [], 'copy actions must use copyWithFeedback (Clipboard API -> execCommand -> manual)');
  assert.match(studio, /function copyWithFeedback\(text, success\)/);
  assert.match(studio, /copyTextToClipboard\(text\)/);
  assert.match(studio, /Clipboard blocked — press Ctrl\+C to copy/);
  const shared = read('src/shared.ts');
  assert.match(shared, /export async function copyTextToClipboard/);
  assert.match(shared, /doc\.execCommand\('copy'\)/);
  assert.match(shared, /method: 'manual'/);
});
