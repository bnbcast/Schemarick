import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import {
  contrastRatio,
  pcbLayerContrast,
  PCB_LAYER_PALETTE,
  PCB_LAYER_HIERARCHY,
  PCB_CANVAS_BACKGROUND,
  STATUS_STYLES,
  statusStyle,
  plotSeries,
  colorDistance,
  wcagLevel
} from '../src/studio/a11y-palette.ts';
import { rovingTabIndex, tabIndexForKey, clampContextMenu } from '../src/studio/a11y-popup.ts';
import { sharedBodyScrollLock } from '../src/studio/a11y-dialog.ts';
import { formatEdaNumber, formatUiNumber, formatUiRelativeFromNow, parseEdaNumber, uiLocale } from '../src/studio/i18n-format.ts';

const read = (relative: string): string => readFileSync(new URL(relative, import.meta.url), 'utf8');

/* ------------------------------------------------------------------ */
/* 0796: roving tabindex math for the dock tablist                      */
/* ------------------------------------------------------------------ */

test('roving tabindex keeps exactly one tabbable item', () => {
  assert.deepEqual(rovingTabIndex(1, 4), [-1, 0, -1, -1]);
  assert.deepEqual(rovingTabIndex(-1, 4), [0, -1, -1, -1]);
  assert.deepEqual(rovingTabIndex(9, 3), [0, -1, -1]);
  assert.deepEqual(rovingTabIndex(0, 0), []);
});

test('tablist arrow keys wrap, Home/End jump, other keys are ignored', () => {
  assert.equal(tabIndexForKey(0, 4, 'ArrowRight'), 1);
  assert.equal(tabIndexForKey(3, 4, 'ArrowRight'), 0);
  assert.equal(tabIndexForKey(0, 4, 'ArrowLeft'), 3);
  assert.equal(tabIndexForKey(2, 4, 'Home'), 0);
  assert.equal(tabIndexForKey(2, 4, 'End'), 3);
  assert.equal(tabIndexForKey(-1, 4, 'ArrowRight'), 0);
  assert.equal(tabIndexForKey(0, 4, 'ArrowDown'), null);
  assert.equal(tabIndexForKey(0, 4, 'Enter'), null);
  assert.equal(tabIndexForKey(0, 0, 'ArrowRight'), null);
  /* Vertical tablists use Up/Down and ignore Left/Right. */
  assert.equal(tabIndexForKey(0, 3, 'ArrowDown', 'vertical'), 1);
  assert.equal(tabIndexForKey(0, 3, 'ArrowRight', 'vertical'), null);
});

/* ------------------------------------------------------------------ */
/* 0793: dark/light canvas palette hierarchy and contrast               */
/* ------------------------------------------------------------------ */

test('every PCB layer stays visible (>= 3:1) on its canvas', () => {
  for (const mode of ['dark', 'light'] as const) {
    const rows = pcbLayerContrast(mode);
    assert.equal(rows.length, Object.keys(PCB_LAYER_PALETTE[mode]).length);
    const failing = rows.filter((row) => !row.ok).map((row) => `${row.layer} ${row.color} ${row.ratio}`);
    assert.deepEqual(failing, [], mode);
    assert.match(PCB_CANVAS_BACKGROUND[mode], /^#[0-9a-f]{6}$/i);
  }
});

test('copper, mask, silk, courtyard and selection remain distinguishable', () => {
  const roles = ['topCopper', 'solderMask', 'topSilk', 'courtyard', 'selection'] as const;
  for (const mode of ['dark', 'light'] as const) {
    const palette = PCB_LAYER_PALETTE[mode];
    for (let i = 0; i < roles.length; i++) {
      for (let j = i + 1; j < roles.length; j++) {
        const a = roles[i]!;
        const b = roles[j]!;
        assert.ok(colorDistance(palette[a], palette[b]) >= 40, `${mode} ${a} vs ${b}`);
      }
    }
  }
});

test('layer hierarchy documents every layer exactly once', () => {
  const keys = Object.keys(PCB_LAYER_PALETTE.dark).sort();
  assert.deepEqual([...PCB_LAYER_HIERARCHY].sort(), keys);
  assert.equal(new Set(PCB_LAYER_HIERARCHY).size, keys.length);
  assert.equal(PCB_LAYER_HIERARCHY[0], 'selection');
});

test('status styles never rely on color alone and pass AA in both themes', () => {
  const shapes = new Set<string>();
  for (const [tone, style] of Object.entries(STATUS_STYLES)) {
    assert.equal(style.tone, tone);
    assert.ok(style.label.length > 0, tone);
    assert.ok(style.icon.length > 0, tone);
    shapes.add(style.shape);
    assert.ok(contrastRatio(style.color, '#16181D') >= 4.5, `${tone} dark`);
    assert.ok(contrastRatio(style.lightColor, '#FFFFFF') >= 4.5, `${tone} light`);
    assert.equal(statusStyle(style.tone, 'light').resolvedColor, style.lightColor);
    assert.equal(statusStyle(style.tone, 'dark').resolvedColor, style.color);
  }
  assert.equal(shapes.size, Object.keys(STATUS_STYLES).length, 'each tone has a distinct shape');
});

test('plot series stay visible on dark and light chart backgrounds', () => {
  for (const mode of ['dark', 'light'] as const) {
    const background = mode === 'dark' ? '#16181D' : '#FFFFFF';
    for (const color of plotSeries(mode)) {
      assert.ok(contrastRatio(color, background) >= 3, `${mode} ${color}`);
    }
  }
});

/* ------------------------------------------------------------------ */
/* 0755: WCAG AA contrast for the theme tokens                          */
/* ------------------------------------------------------------------ */

function cssTokens(source: string, selector: string): Record<string, string> {
  const start = source.indexOf(selector);
  assert.ok(start >= 0, `missing ${selector}`);
  const open = source.indexOf('{', start);
  const close = source.indexOf('}', open);
  const body = source.slice(open + 1, close);
  const tokens: Record<string, string> = {};
  for (const match of body.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) {
    const name = match[1];
    const value = match[2];
    if (name && value) tokens[name] = value.trim();
  }
  return tokens;
}

test('theme text tokens meet 4.5:1 and UI accents are readable in both themes', () => {
  const css = read('../src/styles/base.css');
  const themes: Record<string, Record<string, string>> = {
    dark: cssTokens(css, ':root{'),
    light: cssTokens(css, '[data-theme="light"]{')
  };
  const pairs: ReadonlyArray<readonly [string, string]> = [
    ['text-1', 'bg-canvas'], ['text-1', 'bg-window'], ['text-1', 'surface-1'], ['text-1', 'surface-2'], ['text-1', 'surface-3'],
    ['text-2', 'bg-canvas'], ['text-2', 'bg-window'], ['text-2', 'surface-1'], ['text-2', 'surface-2'],
    ['text-3', 'bg-window'], ['text-3', 'surface-1'], ['text-3', 'surface-2'],
    ['accent-bright', 'bg-window'], ['accent-bright', 'surface-1'], ['accent-bright', 'surface-2'],
    ['green', 'surface-1'], ['red', 'surface-1'], ['orange', 'surface-1'], ['yellow', 'surface-1'],
    ['teal', 'surface-1'], ['purple', 'surface-1'], ['pink', 'surface-1']
  ];
  for (const [mode, tokens] of Object.entries(themes)) {
    for (const [fg, bg] of pairs) {
      const fgValue = tokens[fg];
      const bgValue = tokens[bg];
      if (!fgValue || !bgValue) continue;
      const ratio = contrastRatio(fgValue, bgValue);
      assert.ok(ratio >= 4.5, `${mode} ${fg} on ${bg} = ${ratio}`);
      assert.ok(['AA', 'AAA'].includes(wcagLevel(ratio)), `${mode} ${fg}/${bg} level`);
    }
    /* Filled primary controls use white text on the accent fill. */
    const fill = tokens['accent-fill'];
    assert.ok(fill, `${mode} accent-fill`);
    assert.ok(contrastRatio('#FFFFFF', fill) >= 4.5, `${mode} white on accent-fill`);
  }
});

/* ------------------------------------------------------------------ */
/* 0776 + 0785: RTL and print stylesheet readiness                      */
/* ------------------------------------------------------------------ */

test('RTL styles mirror chrome but keep EDA canvases and values LTR', () => {
  const css = read('../src/styles/studio.css');
  assert.match(css, /\[dir="rtl"\] \[data-testid="schematic-cad-canvas"\]/);
  assert.match(css, /\[dir="rtl"\] \[data-testid="pcb-infinite-canvas"\]\{direction:ltr\}/);
  assert.match(css, /\[dir="rtl"\] \.mono[^{]*\{direction:ltr/);
  assert.match(css, /\[dir="rtl"\] \.sidebar\{border-right:0;border-left:1px solid var\(--stroke\)\}/);
  assert.match(css, /\[dir="rtl"\] \.nav-item\{text-align:right\}/);
  /* No RTL rule may flip a CAD canvas to rtl. */
  assert.doesNotMatch(css, /\[dir="rtl"\][^{]*canvas[^{]*\{[^}]*direction:rtl/);
});

test('print stylesheets hide app chrome and keep schematics and tables legible', () => {
  const studio = read('../src/styles/studio.css');
  const responsive = read('../src/styles/responsive.css');
  for (const css of [studio, responsive]) assert.match(css, /@media print\{/);
  assert.match(studio, /@page\{margin:12mm\}/);
  assert.match(studio, /\.titlebar,[^{]*\[role="toolbar"\][^{]*\{display:none!important\}/);
  assert.match(studio, /svg,canvas\{max-width:100%!important;height:auto!important\}/);
  assert.match(studio, /background:#fff!important;color:#000!important/);
  assert.match(studio, /table\{border-collapse:collapse;width:100%\}/);
  assert.match(responsive, /\.sidebar,\.titlebar[^{]*\{display:none!important\}/);
});

/* ------------------------------------------------------------------ */
/* 0786: screen-reader summary tables beside every chart               */
/* ------------------------------------------------------------------ */

test('every instrument canvas has a role, label and a summary table', () => {
  const source = read('../src/studio/StudioPanes.tsx');
  const canvases = source.match(/<canvas[^>]*>/g) ?? [];
  assert.equal(canvases.length, 4, 'scope, logic, bode and curves canvases');
  for (const canvas of canvases) {
    assert.match(canvas, /role="img"/);
    assert.match(canvas, /aria-label=/);
  }
  assert.equal((source.match(/<ChartDataTable/g) ?? []).length, 4);
  assert.match(source, /<table>/);
  assert.match(source, /<caption>\{caption\}<\/caption>/);
  assert.match(source, /<th scope="col">Series<\/th><th scope="col">Value<\/th>/);
  assert.match(source, /<th scope="row">\{row\.label\}<\/th><td>\{row\.value\}<\/td>/);
});

/* ------------------------------------------------------------------ */
/* 0796: dock tab order and per-workspace persistence                  */
/* ------------------------------------------------------------------ */

test('PcbStudioDock exposes a real tablist and persists the active pane per workspace', () => {
  const dock = read('../src/studio/PcbStudioDock.tsx');
  assert.match(dock, /role="tablist" aria-label="Layer categories"/);
  assert.match(dock, /role="tab"/);
  assert.match(dock, /aria-selected=\{active\}/);
  assert.match(dock, /aria-controls=\{`pcb-layer-panel-\$\{id\}`\}/);
  assert.match(dock, /tabIndex=\{active \? 0 : -1\}/);
  assert.match(dock, /tabIndexForKey\(index, LAYER_TABS\.length, e\.key/);
  assert.match(dock, /role="tabpanel"/);
  assert.match(dock, /schemarick:pcb-dock:v1:/);
  assert.match(dock, /workspaceKey/);
  assert.match(dock, /useDialogA11y\(layerMgrRef/);

  const view = read('../src/studio/SchemPcbView.tsx');
  assert.match(view, /workspaceKey=\{`\$\{projectTitle\}:\$\{boardFileName\}`\}/);
});

/* 0790 helper: context menus clamp inside the viewport. */
test('context menu clamping keeps items reachable at every edge', () => {
  const viewport = { width: 1024, height: 768 };
  const menu = { width: 180, height: 220 };
  assert.deepEqual(clampContextMenu(1000, 700, menu, viewport), { left: 838, top: 542 });
  assert.deepEqual(clampContextMenu(-20, -20, menu, viewport), { left: 6, top: 6 });
  assert.deepEqual(clampContextMenu(200, 200, menu, viewport), { left: 200, top: 200 });
});

/* 0792 helper: the shared lock is a no-op without a DOM (SSR/unit tests). */
test('shared body scroll lock is safe outside a browser', () => {
  assert.equal(sharedBodyScrollLock(), null);
});

/* ------------------------------------------------------------------ */
/* 0751 + 0792: focus trap, Escape, restore and scroll lock in modals  */
/* ------------------------------------------------------------------ */

test('every modal dialog has focus trapping, Escape handling and a body scroll lock', () => {
  const tsxFiles: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(new URL(dir, import.meta.url))) {
      const path = `${dir}/${entry}`;
      if (statSync(new URL(path, import.meta.url)).isDirectory()) walk(path);
      else if (/\.tsx$/.test(entry)) tsxFiles.push(path);
    }
  };
  walk('../src');
  const modals = tsxFiles.filter((path) => /aria-modal="true"/.test(readFileSync(new URL(path, import.meta.url), 'utf8')));
  assert.ok(modals.length >= 11, `expected all modal dialogs, found ${modals.length}`);
  for (const path of modals) {
    const source = readFileSync(new URL(path, import.meta.url), 'utf8');
    assert.match(source, /useDialogA11y\(/, `${path} must trap focus and restore it`);
    assert.match(source, /useModalScrollLock\(/, `${path} must lock body scroll`);
  }
  /* The shared helper really implements Tab cycling, Escape close and focus restore. */
  const helper = read('../src/studio/dialog-a11y.ts');
  assert.match(helper, /e\.key === 'Escape'/);
  assert.match(helper, /e\.key !== 'Tab'/);
  assert.match(helper, /prev\.focus\(\)/);
});

/* ------------------------------------------------------------------ */
/* 0761: live-region announcements for key state changes               */
/* ------------------------------------------------------------------ */

test('key state changes are announced through aria-live regions', () => {
  /* The stacked toast host is the single live region: assertive for errors, polite otherwise. */
  const toastHost = read('../src/studio/ToastStack.tsx');
  assert.match(toastHost, /role=\{item\.tone === 'error' \? 'alert' : 'status'\}/);
  assert.match(toastHost, /aria-live=\{item\.tone === 'error' \? 'assertive' : 'polite'\}/);
  assert.match(read('../src/Studio.tsx'), /onToast\('Simulation error/);
  assert.match(read('../src/studio/PcbLeftSidebar.tsx'), /onToast\('DRC Check passed/);
  assert.match(read('../src/studio/PcbStudioDock.tsx'), /onToast\(`Active PCB tool/);
  /* Save failures surface in the project panel's live status line. */
  assert.match(read('../src/studio/WorkspaceProjectPanel.tsx'), /role="status"[\s\S]{0,120}aria-live="polite"/);
});

/* ------------------------------------------------------------------ */
/* 0775: locale-aware UI formatting, strict ASCII for EDA files        */
/* ------------------------------------------------------------------ */

test('UI formatting follows the locale while EDA numbers stay ASCII', () => {
  assert.equal(uiLocale({ language: 'de-DE' }), 'de-DE');
  assert.equal(uiLocale({}), 'en-US');
  assert.equal(uiLocale(null), 'en-US');
  assert.equal(formatUiNumber('de-DE', 1234.5), '1.234,5');
  assert.equal(formatUiNumber('en-US', 1234.5), '1,234.5');

  const now = Date.UTC(2026, 0, 1, 12, 0, 0);
  assert.equal(formatUiRelativeFromNow('en', now - 3 * 60_000, now), '3 minutes ago');
  assert.equal(formatUiRelativeFromNow('en', now - 2 * 3600_000, now), '2 hours ago');
  assert.equal(formatUiRelativeFromNow('en', now - 5 * 86400_000, now), '5 days ago');
  assert.equal(formatUiRelativeFromNow('en', Number.NaN, now), '—');

  for (const locale of ['de-DE', 'fr-FR', 'ar-EG']) {
    assert.equal(formatEdaNumber(1234.5), '1234.5', locale);
    assert.equal(parseEdaNumber('1234.5'), 1234.5, locale);
    assert.equal(parseEdaNumber('1.234,5'), null, locale);
  }
});

test('localized UI formatting is never imported by non-UI modules', () => {
  const uiOnly = /(formatUiNumber|formatUiDateTime|formatUiRelativeTime|formatUiRelativeFromNow|parseLocalizedNumber)/;
  const offenders: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(new URL(dir, import.meta.url))) {
      const path = `${dir}/${entry}`;
      const stat = statSync(new URL(path, import.meta.url));
      if (stat.isDirectory()) { walk(path); continue; }
      if (!/\.ts$/.test(entry) || entry.endsWith('.d.ts')) continue;
      const source = readFileSync(new URL(path, import.meta.url), 'utf8');
      const importLine = source.split('\n').find((line) => /from ['"][^'"]*i18n-format\.ts['"]/.test(line));
      if (importLine && uiOnly.test(importLine)) offenders.push(path);
    }
  };
  walk('../src');
  assert.deepEqual(offenders, []);
});

/* ------------------------------------------------------------------ */
/* 0779: first-run onboarding in the workspace start page              */
/* ------------------------------------------------------------------ */

test('first-run onboarding is dismissible, persisted and drives real actions', () => {
  const source = read('../src/studio/WorkspaceStartPage.tsx');
  assert.match(source, /ONBOARDING_KEY = 'schemarick:onboarding:v1'/);
  assert.match(source, /aria-label="Getting started"/);
  assert.match(source, /aria-label="Dismiss getting started guide"/);
  assert.match(source, /onLoadPreset\(first\.id\)/);
  assert.match(source, /completeOnboardingStep\('documents'\)/);
  assert.match(source, /completeOnboardingStep\('sample'\)/);
  assert.match(source, /completeOnboardingStep\('workspace'\)/);
  assert.match(source, /writeOnboarding\(next\)/);
  /* It is inline, not a blocking modal. */
  assert.doesNotMatch(source, /Getting started[\s\S]{0,400}role="dialog"/);
});
