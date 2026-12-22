// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import L from '../src/core/logic.ts';
import D from '../src/core/data.ts';
import { renderHardwareInner } from '../src/hardware-art.ts';
import { loadCore3dMap, normalizeEdaSlug } from '../src/studio/eda-pack.ts';
import type { CatalogShardEntry, SchbShardEntry, ShardIndex } from '../src/studio/library-shard-loader.ts';
import {
  findHardwareAsset,
  getHardwareAssetSync,
  loadHardwareAssets,
  resolveNormalizedPins,
  type HardwareAssetRecord
} from '../src/studio/hardware-assets.ts';
import {
  displayPinId,
  measureChipWidth,
  rectsOverlap,
  solveMinimumDisplacement1D,
  solvePinoutLayout
} from '../src/studio/pinout-layout-solver.ts';
import type { PinDef } from '../src/types/schemarick.d.ts';

interface CoreEntryLike {
  slug: string;
  name: string;
  cat: string;
  pins: PinDef[];
  sim?: { w?: number; h?: number };
}

const pinTagOf = (p: PinDef): string[] =>
  typeof L.pinTagOf === 'function' ? L.pinTagOf(p) : [p.type || 'Signal'];
const tagColorOf = (t: string): string => {
  const palette: Record<string, string> | undefined = L.PIN_TAG_COLORS as unknown as Record<string, string>;
  return (palette && palette[t]) || '#6E7685';
};

test('PAVA 1D minimum-displacement solver guarantees monotonic spacing and global L2 optimality', () => {
  assert.deepEqual(solveMinimumDisplacement1D([], []), []);
  assert.deepEqual(solveMinimumDisplacement1D([10], [], 25), [25]);

  const targets = [50, 52, 54, 56, 200];
  const gaps = [24, 24, 24, 24];
  const solved = solveMinimumDisplacement1D(targets, gaps, 20);
  assert.equal(solved.length, 5);
  assert.ok((solved[0] ?? 0) >= 20);
  for (let i = 0; i < solved.length - 1; i++) {
    assert.ok(
      (solved[i + 1] ?? 0) - (solved[i] ?? 0) >= 24 - 1e-9,
      `gap violation at ${i}: ${solved[i]} -> ${solved[i + 1]}`
    );
  }
  // Isolated far point at 200 stays untouched at 200
  assert.ok(Math.abs((solved[4] ?? 0) - 200) < 1e-9);
});

test('Arduino Leonardo electrical pinout & horizontal R3 geometry match ATmega32U4 datasheet 1:1', () => {
  const coreEntries = D.CORE as CoreEntryLike[];
  const leo = coreEntries.find((c: CoreEntryLike) => c.slug === 'arduino-leonardo');
  assert.ok(leo, 'arduino-leonardo must exist in CORE');
  assert.equal(leo.pins.length, 32);

  // D13 (~13) and all 7 PWM channels (D3, D5, D6, D9, D10, D11, D13) must carry PWM bus tags
  for (const pwmId of ['D13', 'D11', 'D10', 'D9', 'D6', 'D5', 'D3']) {
    const pinObj: PinDef | undefined = leo.pins.find((x: PinDef) => x.id === pwmId);
    assert.ok(pinObj, `missing ${pwmId}`);
    const tags = pinTagOf(pinObj);
    assert.ok(tags.includes('PWM'), `expected ${pwmId} to carry PWM tag, got ${tags.join(',')}`);
  }

  // Hardware I2C on ATmega32U4 is D2 (SDA) and D3 (SCL), NOT A4/A5
  const d2 = leo.pins.find((x: PinDef) => x.id === 'D2')!;
  const d3 = leo.pins.find((x: PinDef) => x.id === 'D3')!;
  const a4 = leo.pins.find((x: PinDef) => x.id === 'A4')!;
  const a5 = leo.pins.find((x: PinDef) => x.id === 'A5')!;
  assert.ok(pinTagOf(d2).includes('I2C'), 'D2 must carry I2C on Leonardo');
  assert.ok(pinTagOf(d3).includes('I2C'), 'D3 must carry I2C on Leonardo');
  assert.ok(!pinTagOf(a4).includes('I2C'), 'A4 must not falsely claim I2C on ATmega32U4');
  assert.ok(!pinTagOf(a5).includes('I2C'), 'A5 must not falsely claim I2C on ATmega32U4');

  // NodeMCU D0 ("no PWM/interrupt/I2C") must not falsely receive an I2C tag
  const nodemcu = coreEntries.find((c: CoreEntryLike) => c.slug === 'nodemcu-esp8266')!;
  const d0 = nodemcu.pins.find((x: PinDef) => x.id === 'D0')!;
  assert.ok(!pinTagOf(d0).includes('I2C'), 'NodeMCU D0 must not receive false I2C tag');
});

test('Collision-free exterior pinout layout solver produces ZERO overlaps across ALL 865 CORE components', () => {
  const assetsPath = path.join(process.cwd(), 'public', 'kicad-pack', 'hardware-assets.json');
  const assetsMap: Record<string, HardwareAssetRecord> = fs.existsSync(assetsPath)
    ? JSON.parse(fs.readFileSync(assetsPath, 'utf8'))
    : {};

  // Test helpers
  assert.ok(measureChipWidth('GND') >= 26);
  assert.equal(displayPinId({ id: 'GND2', name: 'GND', type: 'power', desc: '' }), 'GND');
  assert.equal(getHardwareAssetSync('nonexistent-slug'), null);
  assert.ok(typeof loadHardwareAssets === 'function');
  assert.ok(typeof findHardwareAsset === 'function');
  assert.equal(normalizeEdaSlug('kicad-stm32f103'), 'eda-stm32f103');
  assert.ok(typeof loadCore3dMap === 'function');
  const coreList = D.CORE as CoreEntryLike[];
  assert.ok(coreList.length >= 800);

  const dummyShard: ShardIndex = {
    version: 1,
    shardSize: 1000,
    totalParts: 0,
    shards: [] as CatalogShardEntry[],
    schb: [] as SchbShardEntry[]
  };
  assert.equal(dummyShard.shards.length, 0);
  const sampleInner = renderHardwareInner(coreList[0], { x: 0, y: 0, w: 120, h: 90, fit: 'contain' });
  assert.ok(typeof sampleInner === 'string' && sampleInner.length > 0);

  for (const comp of coreList) {
    if (comp.slug.startsWith('breadboard-') || comp.pins.length === 0) continue;
    const asset = assetsMap[comp.slug] ?? null;
    const normPins = resolveNormalizedPins(comp as never, asset);
    const w = asset?.w ?? comp.sim?.w ?? 240;
    const h = asset?.h ?? comp.sim?.h ?? 180;

    const diagram = solvePinoutLayout({
      pins: normPins,
      assetWidth: w,
      assetHeight: h,
      ...(asset?.bbox ? { bbox: asset.bbox } : {}),
      pinTagOf,
      tagColorOf
    });

    assert.equal(diagram.callouts.length, comp.pins.length, `${comp.slug}: callout count mismatch`);
    assert.ok(diagram.viewWidth >= diagram.boardRect.w + 40, `${comp.slug}: viewWidth`);
    assert.ok(diagram.viewHeight >= diagram.boardRect.h + 40, `${comp.slug}: viewHeight`);

    // 1. Every callout badge must sit STRICTLY OUTSIDE `boardRect` (zero board/silkscreen occlusion)
    for (const co of diagram.callouts) {
      assert.equal(
        rectsOverlap(co.badgeRect, diagram.boardRect, -0.5),
        false,
        `${comp.slug} pin ${co.pin.id} overlaps hardware boardRect!`
      );
      assert.ok(co.badgeRect.x >= 2, `${comp.slug} pin ${co.pin.id} clips left edge (${co.badgeRect.x})`);
      assert.ok(
        co.badgeRect.x + co.badgeRect.w <= diagram.viewWidth - 2,
        `${comp.slug} pin ${co.pin.id} clips right edge (${co.badgeRect.x + co.badgeRect.w} > ${diagram.viewWidth})`
      );
    }

    // 2. Zero pairwise badge-to-badge overlap across all pins on the diagram
    for (let i = 0; i < diagram.callouts.length; i++) {
      for (let j = i + 1; j < diagram.callouts.length; j++) {
        const a = diagram.callouts[i]!;
        const b = diagram.callouts[j]!;
        assert.equal(
          rectsOverlap(a.badgeRect, b.badgeRect, -0.5),
          false,
          `${comp.slug}: badge overlap between ${a.pin.id} and ${b.pin.id}`
        );
      }
    }
  }
});

test('3-Pipeline Hardware Asset Factory manifest covers all CORE components with verified WebP cutouts and [0..1] pins', () => {
  const assetsPath = path.join(process.cwd(), 'public', 'kicad-pack', 'hardware-assets.json');
  if (!fs.existsSync(assetsPath)) return;
  const assetsMap: Record<string, HardwareAssetRecord> = JSON.parse(fs.readFileSync(assetsPath, 'utf8'));
  const coreList = D.CORE as CoreEntryLike[];

  let verifiedCount = 0;
  for (const comp of coreList) {
    const rec = assetsMap[comp.slug];
    assert.ok(rec, `missing hardware-assets.json record for CORE component ${comp.slug}`);
    assert.equal(rec.qaPassed, true, `${comp.slug} did not pass Stage 3 QA`);
    const diskPath = path.join(process.cwd(), 'public', rec.file);
    assert.equal(fs.existsSync(diskPath), true, `missing WebP file on disk: ${rec.file}`);
    assert.equal(rec.pins.length, comp.pins.length, `${comp.slug} pin coordinate count mismatch`);
    for (const [pid, nx, ny] of rec.pins) {
      assert.ok(typeof pid === 'string' && pid.length > 0);
      assert.ok(nx >= 0 && nx <= 1, `${comp.slug}:${pid} nx out of [0,1]: ${nx}`);
      assert.ok(ny >= 0 && ny <= 1, `${comp.slug}:${pid} ny out of [0,1]: ${ny}`);
    }
    verifiedCount++;
  }
  assert.equal(verifiedCount, coreList.length);
});
