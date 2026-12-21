// SPDX-License-Identifier: MIT
/* Domain 2 (0099): coordinate names carry unit suffixes and arithmetic never
 * mixes units. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  UNIT_SUFFIX,
  LENGTH_UNITS,
  hasUnitSuffix,
  mixedUnitOperands,
  unitOfName,
  withUnitSuffix
} from '../src/studio/coordinate-naming.ts';

test('0099 unit suffixes round-trip through names', () => {
  assert.deepEqual(unitOfName('xMm'), 'Mm');
  assert.deepEqual(unitOfName('clearanceMil'), 'Mil');
  assert.deepEqual(unitOfName('gridNm'), 'Nm');
  assert.deepEqual(unitOfName('offsetPx'), 'Px');
  assert.equal(unitOfName('x'), null);
  assert.equal(unitOfName('Mm'), null, 'a bare suffix is not a coordinate');
  for (const unit of LENGTH_UNITS) {
    assert.equal(hasUnitSuffix(withUnitSuffix('coord', unit)), true);
    assert.equal(withUnitSuffix('coord', unit), 'coord' + UNIT_SUFFIX[unit]);
    assert.equal(withUnitSuffix('coordMm', unit), 'coordMm', 'existing suffix is kept');
  }
});

test('0099 mixed-unit arithmetic is detected', () => {
  assert.deepEqual(mixedUnitOperands('const total = xMm + widthPx;'), [{ left: 'xMm', right: 'widthPx', units: ['Mm', 'Px'] }]);
  assert.deepEqual(mixedUnitOperands('yNm - gapMil'), [{ left: 'yNm', right: 'gapMil', units: ['Nm', 'Mil'] }]);
  assert.deepEqual(mixedUnitOperands('const ok = xMm + yMm;'), []);
  assert.deepEqual(mixedUnitOperands('const px = a + b;'), []);
});

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]
  );
}

test('0099 no source line mixes two coordinate units in one sum', () => {
  const offenders: string[] = [];
  for (const file of walk('src').filter((f) => /\.(ts|tsx)$/.test(f))) {
    /* Blank out block comments but keep newlines so line numbers stay exact. */
    const source = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '));
    source.split('\n').forEach((line, i) => {
      for (const mixed of mixedUnitOperands(line)) {
        offenders.push(`${file.replace(/\\/g, '/')}:${i + 1}: ${mixed.left} ${mixed.units[0]} with ${mixed.right} ${mixed.units[1]}`);
      }
    });
  }
  assert.deepEqual(offenders, [], 'convert to one unit before adding:\n' + offenders.join('\n'));
});
