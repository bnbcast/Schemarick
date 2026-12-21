// SPDX-License-Identifier: MIT
/* Domain 2 (0098): shared caches and stores are readonly - at the type level
 * (Readonly<...>) and at runtime (Object.freeze) so a stray mutation throws
 * instead of corrupting every consumer. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SNAP_COLORS, DEFAULT_BOARD_ORIGIN } from '../src/studio/pcb-ui-state.ts';
import { STACKUP_LAYERS } from '../src/studio/pcb-autoroute.ts';
import { FAB_SILK_PROFILES } from '../src/studio/pcb-geometry-silk.ts';
import { NET_CLASS_PRESETS } from '../src/studio/pcb-tools.ts';
import { WIRE_THICKNESS_BY_CLASS } from '../src/studio/wire-tools.ts';

test('0098 shared constants are frozen at runtime', () => {
  for (const [label, value] of Object.entries({
    SNAP_COLORS,
    DEFAULT_BOARD_ORIGIN,
    STACKUP_LAYERS,
    FAB_SILK_PROFILES,
    NET_CLASS_PRESETS,
    WIRE_THICKNESS_BY_CLASS
  })) {
    assert.equal(Object.isFrozen(value), true, `${label} must be frozen`);
  }
  assert.throws(() => {
    (SNAP_COLORS as Record<string, string>).grid = '#000000';
  });
  assert.throws(() => {
    (STACKUP_LAYERS as unknown as Record<number, unknown>)[2] = [];
  });
});

test('0098 shared constant declarations use Readonly<...> types', () => {
  const files = ['pcb-ui-state.ts', 'pcb-autoroute.ts', 'pcb-geometry-silk.ts', 'pcb-tools.ts', 'wire-tools.ts'];
  for (const file of files) {
    const source = readFileSync(`src/studio/${file}`, 'utf8');
    for (const name of ['SNAP_COLORS', 'DEFAULT_BOARD_ORIGIN', 'STACKUP_LAYERS', 'FAB_SILK_PROFILES', 'NET_CLASS_PRESETS', 'WIRE_THICKNESS_BY_CLASS']) {
      const decl = new RegExp(`export const ${name}: ([^=]+)=`).exec(source);
      if (!decl) continue;
      assert.match(decl[1] ?? '', /^Readonly</, `${name} in ${file} must be typed Readonly<...>`);
      assert.match(source.slice(decl.index), new RegExp(`export const ${name}:[^=]+= Object\\.freeze\\(`), `${name} must be frozen`);
    }
  }
});
