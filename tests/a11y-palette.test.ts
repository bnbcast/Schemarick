import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeHex,
  hexToRgb,
  rgbToHex,
  mixHex,
  relativeLuminance,
  contrastRatio,
  wcagLevel,
  pickAccessibleText,
  OKABE_ITO,
  simulateCvd,
  colorDistance,
  minPaletteDistance,
  PCB_LAYER_PALETTE,
  plotSeries,
  STATUS_STYLES,
  statusStyle
} from '../src/studio/a11y-palette.ts';

test('hex parsing normalizes short forms and rejects junk', () => {
  assert.equal(normalizeHex('#ABC'), '#aabbcc');
  assert.equal(normalizeHex(' #112233 '), '#112233');
  assert.equal(normalizeHex('#12345'), null);
  assert.equal(normalizeHex('red'), null);
  assert.deepEqual(hexToRgb('#ff8000'), { r: 255, g: 128, b: 0 });
  assert.equal(rgbToHex(hexToRgb('#ff8000')!), '#ff8000');
  assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
});

test('WCAG luminance and contrast ratios match the 2.1 formulas', () => {
  assert.equal(relativeLuminance('#000000'), 0);
  assert.equal(relativeLuminance('#ffffff'), 1);
  assert.equal(contrastRatio('#000000', '#ffffff'), 21);
  assert.equal(contrastRatio('#ffffff', '#ffffff'), 1);
  /* Order must not matter. */
  assert.equal(contrastRatio('#0E1013', OKABE_ITO.orange), contrastRatio(OKABE_ITO.orange, '#0E1013'));
  assert.equal(wcagLevel(21), 'AAA');
  assert.equal(wcagLevel(4.6), 'AA');
  assert.equal(wcagLevel(3.2), 'Fail');
  assert.equal(wcagLevel(3.2, true), 'AA Large');
  assert.equal(wcagLevel(2.9, true), 'Fail');
});

test('accessible text color picks the readable candidate', () => {
  assert.equal(pickAccessibleText('#ffffff'), '#0b0d10');
  assert.equal(pickAccessibleText('#000000'), '#f7f8fa');
});

test('Okabe-Ito palette stays distinguishable under all simulated CVD types', () => {
  const colors = [OKABE_ITO.orange, OKABE_ITO.skyBlue, OKABE_ITO.bluishGreen, OKABE_ITO.yellow, OKABE_ITO.blue, OKABE_ITO.vermillion, OKABE_ITO.reddishPurple];
  assert.ok(minPaletteDistance(colors) >= 100);
  for (const type of ['protanopia', 'deuteranopia', 'tritanopia'] as const) {
    assert.ok(minPaletteDistance(colors, type) >= 50, `${type}: ${minPaletteDistance(colors, type)}`);
    for (const color of colors) assert.match(simulateCvd(color, type), /^#[0-9a-f]{6}$/);
  }
});

test('plot series are colorblind-safe and readable on their backgrounds', () => {
  const dark = plotSeries('dark');
  const light = plotSeries('light');
  assert.equal(dark.length, light.length);
  for (const type of ['protanopia', 'deuteranopia', 'tritanopia'] as const) {
    assert.ok(minPaletteDistance(dark, type) >= 50, `dark ${type}`);
    assert.ok(minPaletteDistance(light, type) >= 25, `light ${type}`);
  }
  for (const color of light) assert.ok(contrastRatio(color, '#ffffff') >= 3, color);
  for (const color of dark) assert.ok(contrastRatio(color, '#0E1013') >= 3, color);
});

test('PCB layer palette clears 3:1 against both canvases', () => {
  for (const [mode, background] of [['dark', '#0E1013'], ['light', '#ffffff']] as const) {
    const palette = PCB_LAYER_PALETTE[mode];
    for (const [name, color] of Object.entries(palette)) {
      assert.ok(contrastRatio(color, background) >= 3, `${mode}.${name} ${color}`);
    }
  }
});

test('status is never conveyed by color alone', () => {
  for (const [tone, style] of Object.entries(STATUS_STYLES)) {
    assert.ok(style.label.length > 2, tone);
    assert.ok(style.icon.length > 0, tone);
    assert.ok(style.shape.length > 0, tone);
    assert.notEqual(style.color, style.lightColor, tone);
  }
  const resolved = statusStyle('error', 'light');
  assert.equal(resolved.label, 'Error');
  assert.equal(resolved.resolvedColor, STATUS_STYLES.error.lightColor);
  assert.ok(contrastRatio(resolved.resolvedColor, '#ffffff') >= 4.5);
  assert.ok(contrastRatio(STATUS_STYLES.error.color, '#0E1013') >= 4.5);
});

test('colorDistance is symmetric and zero for identical colors', () => {
  assert.equal(colorDistance('#123456', '#123456'), 0);
  assert.equal(colorDistance('#000000', '#ffffff'), colorDistance('#ffffff', '#000000'));
  assert.ok(colorDistance('#000000', '#ffffff') > colorDistance('#000000', '#333333'));
});
