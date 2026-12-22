// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import test from 'node:test';
import { encodeCatalogBin } from '../src/studio/library-catalog-bin.ts';
import {
  fetchShardIndex,
  filterShardsByCategory,
  isSafeShardPath,
  loadSchbShard,
  parseShardIndex
} from '../src/studio/library-shard-loader.ts';

test('isSafeShardPath rejects traversal, backslashes, and absolute URLs', () => {
  assert.equal(isSafeShardPath('catalog/microcontrollers-000.json.gz'), true);
  assert.equal(isSafeShardPath('schb/sensors-00.bin'), true);
  assert.equal(isSafeShardPath('../secret.json'), false);
  assert.equal(isSafeShardPath('/etc/passwd'), false);
  assert.equal(isSafeShardPath('catalog\\a.bin'), false);
  assert.equal(isSafeShardPath('https://evil.example/x.bin'), false);
});

test('parseShardIndex validates structure and filters categories', () => {
  const idx = parseShardIndex({
    version: 1,
    shardSize: 10000,
    totalParts: 2,
    shards: [
      { category: 'microcontrollers', file: 'catalog/mcu-000.json.gz', count: 2, bytes: 120, sha256: 'abc' },
      { category: 'sensors', file: 'catalog/sensors-000.json.gz', count: 0, bytes: 20, sha256: 'def' }
    ],
    schb: [{ category: 'microcontrollers', file: 'schb/mcu-00.bin', count: 2, bytes: 77 }]
  });
  assert.equal(idx.totalParts, 2);
  assert.equal(filterShardsByCategory(idx.shards, 'MICROCONTROLLERS').length, 1);
  assert.throws(() => parseShardIndex({ version: 2 }), /Unsupported shard index version/);
  assert.throws(
    () =>
      parseShardIndex({
        version: 1,
        shardSize: 100,
        totalParts: 1,
        shards: [{ category: 'x', file: '../bad.json.gz', count: 1, bytes: 1, sha256: '' }],
        schb: []
      }),
    /Unsafe shard file path/
  );
});

test('fetchShardIndex and loadSchbShard decode SCHB v1 binary shards', async () => {
  const bin = encodeCatalogBin([
    { slug: 'esp32-wroom-32e', name: 'ESP32-WROOM-32E', pinCount: 38 },
    { slug: 'stm32f103c8t6', name: 'STM32F103C8T6', pinCount: 48 }
  ]);
  const mockFetch = async (url: string) => {
    if (url.endsWith('/index.json')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          version: 1,
          shardSize: 10000,
          totalParts: 2,
          shards: [],
          schb: [{ category: 'microcontrollers', file: 'schb/mcu-00.bin', count: 2, bytes: bin.byteLength }]
        }),
        arrayBuffer: async () => new ArrayBuffer(0)
      };
    }
    if (url.endsWith('/schb/mcu-00.bin')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({}),
        arrayBuffer: async () => new Uint8Array(bin).buffer
      };
    }
    return { ok: false, status: 404, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0) };
  };

  const index = await fetchShardIndex('https://cdn.example/shards/', mockFetch);
  const parts = await loadSchbShard('https://cdn.example/shards', index.schb[0]!, mockFetch);
  assert.equal(parts.length, 2);
  assert.equal(parts[0]?.slug, 'esp32-wroom-32e');
  assert.equal(parts[1]?.pinCount, 48);
});
