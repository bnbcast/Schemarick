/* Domain 16 responsive & touch contracts: 0770 (viewport matrix), 0771 (200% zoom
 * reflow), 0777 (truncation with full-text tooltips), 0778 (touch/stylus gestures),
 * 0794 (grid density/style and mm/mil units). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  classifyViewport,
  CSS_LAYOUT_BREAKPOINTS,
  effectiveViewportAtZoom,
  formatLength,
  mmToUnit,
  parseLength,
  reflowsAtZoom,
  studioLayoutForWidth,
  unitToMm,
  VIEWPORT_TEST_MATRIX
} from '../src/studio/ux-resilience.ts';
import { convertMm, formatMeasurement, measureDistance } from '../src/studio/pcb-ui-state.ts';

const read = (path: string): string => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const responsive = read('src/styles/responsive.css');
const studioCss = read('src/styles/studio.css');

/* 0770 ------------------------------------------------------------------ */

test('0770: the required viewport matrix is covered by real CSS breakpoints', () => {
  /* Each matrix entry must resolve to a known layout band. */
  for (const viewport of VIEWPORT_TEST_MATRIX) {
    assert.ok(classifyViewport(viewport.width), viewport.name);
    const layout = studioLayoutForWidth(viewport.width);
    assert.ok(['inline', 'sheet'].includes(layout.panes), viewport.name);
  }
  /* The stylesheet really defines the breakpoints the contract names. */
  for (const width of Object.values(CSS_LAYOUT_BREAKPOINTS)) {
    assert.match(responsive, new RegExp(`@media\\(max-width:${width}px\\)`), String(width));
  }
  assert.match(responsive, /@media\(pointer:coarse\)/);
  assert.match(responsive, /@media\(prefers-reduced-motion:reduce\)/);
  /* Laptop 1280x720, ultrawide 3440x1440, tablet 768x1024 and split-screen 640x800
     all land in bands with explicit rules. */
  assert.equal(studioLayoutForWidth(1280).panes, 'inline');
  assert.equal(studioLayoutForWidth(3440).viewport, 'ultrawide');
  assert.equal(studioLayoutForWidth(768).panes, 'sheet');
  assert.equal(studioLayoutForWidth(640).sidebar, 'overlay');
});

/* 0771 ------------------------------------------------------------------ */

test('0771: 200% zoom halves the viewport and still reflows instead of clipping', () => {
  for (const width of [1280, 1366, 1440, 1536, 1920, 2560]) {
    const at200 = effectiveViewportAtZoom(width, 900, 200);
    assert.equal(at200.width, Math.floor(width / 2));
    assert.equal(reflowsAtZoom(width, 900), true, String(width));
  }
  /* A laptop at 200% is effectively a tablet: panes become overlay sheets. */
  const laptop200 = effectiveViewportAtZoom(1280, 720, 200);
  assert.equal(laptop200.width, 640);
  assert.equal(studioLayoutForWidth(laptop200.width).panes, 'sheet');
  /* The CSS protects against horizontal overflow and oversized dialogs. */
  assert.match(responsive, /html,body\{overflow-x:hidden;overflow-x:clip\}/);
  assert.match(responsive, /\.nf-card\{width:calc\(100vw - 24px\);max-width:440px\}/);
  assert.match(responsive, /\.studio-shell,\.studio-workbench,\.studio-stage,\.studio-parts,\.studio-right,\.right-pane\{min-width:0;max-width:100%\}/);
  assert.match(responsive, /\.right-pane \.row\{flex-wrap:wrap;min-width:0\}/);
  assert.match(responsive, /\.right-pane select,\.right-pane input\[type=number\],\.right-pane input\[type=text\]\{max-width:100%;box-sizing:border-box\}/);
  assert.match(studioCss, /\[dir="rtl"\] \.mono/);
});

/* 0777 ------------------------------------------------------------------ */

test('0777: long names truncate with ellipsis and keep the full text in a tooltip', () => {
  assert.match(studioCss, /\.truncate-with-tooltip\{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap\}/);
  const users: Array<[string, RegExp]> = [
    ['src/studio/PcbLeftSidebar.tsx', /className="truncate-with-tooltip" title=\{`\$\{c\.prefix\} \$\{c\.value\}`\}/],
    ['src/studio/PcbLeftSidebar.tsx', /className="truncate-with-tooltip" title=\{c\.footprint\}/],
    ['src/studio/StudioModals.tsx', /className="proj-name truncate-with-tooltip" title=\{pr\.name\}/]
  ];
  for (const [file, pattern] of users) assert.match(read(file), pattern, file);
});

/* 0778 ------------------------------------------------------------------ */

test('0778: panels pan with a finger while only canvases capture the gesture', () => {
  assert.match(studioCss, /\.sidebar-scroll,\.right-pane,\.studio-parts,\.term-body,\.serial-pane-box\{touch-action:pan-y\}/);
  assert.match(studioCss, /\[data-testid="schematic-cad-canvas"\],\[data-testid="pcb-infinite-canvas"\]\{touch-action:none\}/);
  assert.match(studioCss, /#studio-svg\{[^}]*touch-action:none/);
  assert.match(responsive, /\.studio-topbar\{[^}]*touch-action:pan-x pan-y/);
  /* Scrollable panels must never set touch-action:none (that would eat scrolling). */
  const panelRules = [...studioCss.matchAll(/([^{}]*)\{([^}]*touch-action:none[^}]*)\}/g)]
    .map((m) => m[1] ?? '')
    .filter((selector) => /sidebar-scroll|right-pane|studio-parts|term-body|serial-pane/.test(selector));
  assert.deepEqual(panelRules, []);
  /* Coarse pointers get finger-sized targets. */
  assert.match(responsive, /@media\(pointer:coarse\)\{[\s\S]*?\.btn,\.btn-sm,\.nav-item,\.pal-row,\.exp-cat-btn,\.tb-search\{min-height:42px\}/);
});

/* 0794 ------------------------------------------------------------------ */

test('0794: grid density/style and mm/mil/inch units share one conversion', () => {
  /* The canvas properties dialog converts what it displays and parses it back. */
  const dialogs = read('src/studio/PcbCanvasPropertiesModal.tsx');
  assert.match(dialogs, /changeUnits/);
  assert.match(dialogs, /parseLength\(d\.gridSize, d\.units\)/);
  assert.match(dialogs, /parseLength\(committed\.gridSize, committed\.units\)/);
  assert.match(dialogs, /Grid Size \(\{d\.units\}\)/);
  assert.match(dialogs, /Snap Size \(\{d\.units\}\)/);
  assert.match(dialogs, /<option value="lines">Line<\/option>/);
  assert.match(dialogs, /<option value="dots">Dot<\/option>/);
  /* The same physical length in every unit. */
  assert.equal(unitToMm(100, 'mil'), 2.54);
  assert.equal(Number(mmToUnit(2.54, 'mil').toFixed(3)), 100);
  assert.equal(formatLength(2.54, 'mil'), '100 mil');
  assert.equal(parseLength('100mil'), 2.54);
  assert.equal(parseLength('0.1in'), 2.54);
  assert.equal(parseLength('2.54mm'), 2.54);
  /* The ruler/measure tool uses the matching mm<->mil conversion. */
  assert.equal(convertMm(2.54, 'mil'), 100);
  assert.equal(formatMeasurement(2.54, 'mil'), '100 mil');
  assert.equal(measureDistance({ x: 0, y: 0 }, { x: 2.54, y: 0 }, 'mil').centerToCenter, 100);
});
