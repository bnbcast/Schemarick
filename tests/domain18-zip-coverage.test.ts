/* Domain 18: exercise the defensive branches of the ZIP archiver/inspector (0854).
 * Every case mutates a real archive produced by buildZip, so the parser sees the
 * exact byte layout a corrupt download would have - no hand-waved mocks. */
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { buildZip, downloadBytes, inspectZip, readZipEntries, streamZip } from '../src/studio/zip.ts';

const encoder = new TextEncoder();

function sampleZip(entries: Array<{ name: string; content: string }> = [{ name: 'a.txt', content: 'hello' }]): Uint8Array {
  return buildZip(entries);
}

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function eocdOffset(bytes: Uint8Array): number {
  const v = view(bytes);
  for (let i = bytes.length - 22; i >= 0; i--) if (v.getUint32(i, true) === 0x06054b50) return i;
  throw new Error('test fixture has no EOCD');
}

function centralOffset(bytes: Uint8Array): number {
  return view(bytes).getUint32(eocdOffset(bytes) + 16, true);
}

function mutate(bytes: Uint8Array, fn: (v: DataView, central: number) => void): Uint8Array {
  const copy = bytes.slice();
  fn(view(copy), centralOffset(copy));
  return copy;
}

test('0854: inspectZip rejects truncated archives and EOCD-less input', () => {
  const short = inspectZip(new Uint8Array(10));
  assert.equal(short.ok, false);
  assert.match(short.errors.join(' '), /End-of-central-directory record not found/);
  assert.equal(short.entries.length, 0);

  const good = sampleZip();
  const truncated = inspectZip(good.subarray(0, good.length - 10));
  assert.equal(truncated.ok, false);
  assert.ok(truncated.errors.length > 0);
});

test('0854: inspectZip flags invalid UTF-8 names, non-ASCII names without the flag and CP437 fallback', () => {
  const valid = sampleZip([{ name: 'Ünïcode Ω.txt', content: 'x' }]);
  assert.equal(inspectZip(valid).ok, true);

  // Keep the UTF-8 flag but write an invalid sequence into the central name.
  const invalidUtf8 = mutate(valid, (v, central) => { v.setUint8(central + 46, 0xff); });
  const badUtf8 = inspectZip(invalidUtf8);
  assert.equal(badUtf8.ok, false);
  assert.match(badUtf8.errors.join(' '), /not valid UTF-8/);

  // Clear the UTF-8 flag in both headers: the non-ASCII bytes fall back to '?'.
  const noFlag = mutate(valid, (v, central) => {
    const local = v.getUint32(central + 42, true);
    v.setUint16(central + 8, v.getUint16(central + 8, true) & ~0x0800, true);
    v.setUint16(local + 6, v.getUint16(local + 6, true) & ~0x0800, true);
  });
  const fallback = inspectZip(noFlag);
  assert.equal(fallback.entries[0]?.name, '??n??code ??.txt');
  assert.equal(fallback.ok, true, 'the CP437 fallback is lossy but not an error by itself');
});

test('0854: inspectZip rejects Zip64 sentinels, overrunning central entries and Zip64 extra fields', () => {
  const good = sampleZip();
  const sentinel = mutate(good, (v, central) => { v.setUint32(central + 24, 0xffffffff, true); });
  assert.match(inspectZip(sentinel).errors.join(' '), /uses Zip64 32-bit sentinels/);

  const overrun = mutate(good, (v, central) => { v.setUint16(central + 28, 0xffff, true); });
  assert.match(inspectZip(overrun).errors.join(' '), /overruns the archive/);

  const extra = mutate(sampleZip([{ name: 'a.txt', content: 'hello' }, { name: 'b.txt', content: 'world' }]), (v, central) => {
    v.setUint16(central + 30, 4, true);
    const nameLen = v.getUint16(central + 28, true);
    v.setUint16(central + 46 + nameLen, 0x0001, true);
    v.setUint16(central + 46 + nameLen + 2, 0, true);
  });
  assert.match(inspectZip(extra).errors.join(' '), /carries a Zip64 extra field/);
});

test('0854: inspectZip rejects bad local headers, size overruns and non-STORE methods', () => {
  const good = sampleZip();
  const badLocal = mutate(good, (v, central) => { v.setUint32(central + 42, 3, true); });
  assert.match(inspectZip(badLocal).errors.join(' '), /invalid local header/);

  const hugeSize = mutate(good, (v, central) => {
    const local = v.getUint32(central + 42, true);
    v.setUint32(central + 20, 100_000, true);
    v.setUint32(central + 24, 100_000, true);
    v.setUint32(local + 18, 100_000, true);
    v.setUint32(local + 22, 100_000, true);
  });
  const overrun = inspectZip(hugeSize);
  assert.equal(overrun.ok, false);
  assert.match(overrun.errors.join(' '), /data overruns the archive/);

  const deflate = mutate(good, (v, central) => {
    const local = v.getUint32(central + 42, true);
    v.setUint16(central + 10, 8, true);
    v.setUint16(local + 8, 8, true);
  });
  assert.match(inspectZip(deflate).errors.join(' '), /only STORE \(0\) can be verified/);
});

test('0854: inspectZip detects CRC mismatches and readZipEntries refuses a corrupt archive', () => {
  const good = sampleZip();
  const central = centralOffset(good);
  const local = view(good).getUint32(central + 42, true);
  const dataOffset = local + 30 + view(good).getUint16(local + 26, true);
  const corrupt = good.slice();
  corrupt[dataOffset] = (corrupt[dataOffset] ?? 0) ^ 0xff;
  const report = inspectZip(corrupt);
  assert.equal(report.ok, false);
  assert.match(report.errors.join(' '), /CRC-32 mismatch/);
  assert.throws(() => readZipEntries(corrupt), /Invalid ZIP archive/);
  assert.deepEqual([...readZipEntries(good).keys()], ['a.txt']);
});

test('0854: buildZip rejects duplicate sanitized names and honours non-deterministic ordering', () => {
  assert.throws(() => buildZip([{ name: '../a.txt', content: '1' }, { name: 'a.txt', content: '2' }]), /Duplicate ZIP entry name/);
  const firstName = (chunks: Uint8Array[]): string => {
    const head = chunks[0];
    assert.ok(head);
    const nameLen = new DataView(head.buffer, head.byteOffset, head.byteLength).getUint16(26, true);
    return new TextDecoder().decode(head.subarray(30, 30 + nameLen));
  };
  const ordered = [...streamZip([{ name: 'b.txt', content: 'b' }, { name: 'a.txt', content: 'a' }], { deterministic: false })];
  const deterministic = [...streamZip([{ name: 'b.txt', content: 'b' }, { name: 'a.txt', content: 'a' }])];
  assert.equal(firstName(ordered), 'b.txt', 'input order preserved when deterministic is false');
  assert.equal(firstName(deterministic), 'a.txt', 'sorted by sanitized name by default');
  assert.equal(inspectZip(buildZip([{ name: 'b.txt', content: 'b' }, { name: 'a.txt', content: 'a' }], { deterministic: false })).ok, true);
});

test('0854: downloadBytes requires a DOM, sanitizes the filename and revokes the object URL', () => {
  const originalDocument = (globalThis as { document?: unknown }).document;
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;
  try {
    delete (globalThis as { document?: unknown }).document;
    assert.throws(() => downloadBytes('x.zip', encoder.encode('x')), /requires a DOM document/);

    const clicked: Array<{ href: string; download: string }> = [];
    (globalThis as { document?: unknown }).document = {
      createElement: () => ({
        href: '',
        download: '',
        click(): void { clicked.push({ href: this.href, download: this.download }); }
      })
    };
    let made = 0;
    let revoked = '';
    URL.createObjectURL = () => { made++; return 'blob:fake-url'; };
    URL.revokeObjectURL = (url: string) => { revoked = url; };
    mock.timers.enable({ apis: ['setTimeout'] });
    try {
      downloadBytes('../evil/../board.zip', encoder.encode('zip'));
      assert.equal(made, 1);
      assert.deepEqual(clicked, [{ href: 'blob:fake-url', download: 'board.zip' }]);
      mock.timers.tick(2000);
      assert.equal(revoked, 'blob:fake-url');
    } finally {
      mock.timers.reset();
    }
  } finally {
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
    if (originalDocument === undefined) delete (globalThis as { document?: unknown }).document;
    else (globalThis as { document?: unknown }).document = originalDocument;
  }
});
