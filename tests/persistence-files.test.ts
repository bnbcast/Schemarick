import test from 'node:test';
import assert from 'node:assert/strict';
import { saveBytesWithFallback, type FileHandleLike, type ShowSaveFilePickerLike } from '../src/studio/persistence-files.ts';

const BYTES = new TextEncoder().encode('{"backup":true}');

function fakeHandle(written: Uint8Array[]): FileHandleLike {
  return {
    name: 'picked.json',
    async createWritable() {
      return {
        async write(data: string | Uint8Array | Blob) { written.push(data as Uint8Array); },
        async close() { /* no-op */ }
      };
    }
  };
}

test('File System Access picker writes directly to disk when available (0523)', async () => {
  const written: Uint8Array[] = [];
  const picker: ShowSaveFilePickerLike = async (options) => {
    assert.equal(options?.suggestedName, 'workspace-backup.zip');
    return fakeHandle(written);
  };
  let downloaded = 0;
  const result = await saveBytesWithFallback({
    fileName: 'workspace-backup.zip',
    bytes: BYTES,
    showSaveFilePicker: picker,
    download: () => { downloaded++; }
  });
  assert.equal(result.method, 'fs-access');
  assert.equal(result.fileName, 'picked.json');
  assert.equal(written.length, 1);
  assert.deepEqual([...(written[0] ?? new Uint8Array())], [...BYTES]);
  assert.equal(downloaded, 0);
});

test('picker failures fall back to a download seamlessly (0523)', async () => {
  const downloads: Array<{ name: string; bytes: number; mime: string }> = [];
  const result = await saveBytesWithFallback({
    fileName: 'backup.json',
    bytes: BYTES,
    showSaveFilePicker: async () => { throw new DOMException('not allowed', 'NotAllowedError'); },
    download: (name, bytes, mime) => { downloads.push({ name, bytes: bytes.byteLength, mime }); }
  });
  assert.equal(result.method, 'download');
  assert.deepEqual(downloads, [{ name: 'backup.json', bytes: BYTES.byteLength, mime: 'application/json' }]);
});

test('a user-cancelled picker is respected instead of force-downloading (0523)', async () => {
  let downloaded = 0;
  const result = await saveBytesWithFallback({
    fileName: 'backup.zip',
    bytes: BYTES,
    showSaveFilePicker: async () => { throw new DOMException('cancelled', 'AbortError'); },
    download: () => { downloaded++; }
  });
  assert.equal(result.method, 'none');
  assert.equal(result.cancelled, true);
  assert.equal(downloaded, 0);
});

test('without the API the download path is used, and without either it reports none (0523)', async () => {
  let downloaded = 0;
  const viaDownload = await saveBytesWithFallback({
    fileName: 'backup.zip',
    bytes: BYTES,
    showSaveFilePicker: null,
    download: () => { downloaded++; }
  });
  assert.equal(viaDownload.method, 'download');
  assert.equal(downloaded, 1);

  const nothing = await saveBytesWithFallback({ fileName: 'backup.zip', bytes: BYTES });
  assert.equal(nothing.method, 'none');
  assert.match(nothing.error ?? '', /No file save/);
});

test('a throwing downloader surfaces an error instead of crashing', async () => {
  const result = await saveBytesWithFallback({
    fileName: 'backup.zip',
    bytes: BYTES,
    download: () => { throw new Error('blob unavailable'); }
  });
  assert.equal(result.method, 'none');
  assert.equal(result.error, 'blob unavailable');
});
