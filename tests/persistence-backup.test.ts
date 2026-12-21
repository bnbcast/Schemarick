import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWorkspaceBackup, restoreWorkspaceBackup } from '../src/studio/persistence-backup.ts';
import { inspectZip } from '../src/studio/interop-xml.ts';

const PROJECTS = [
  { id: 'p1', name: '电路板 🔌 rev A', json: '{"instances":[]}', note: '日本語のテキスト' },
  { id: 'p2', name: 'Δelta amp 😀', json: '{}' }
];
const SETTINGS = { theme: 'dark', editorFontSize: 14, language: 'zh-CN' };

test('workspace backup round-trips projects, settings and assets through a real ZIP', () => {
  const built = buildWorkspaceBackup({
    projects: PROJECTS,
    settings: SETTINGS,
    assets: [{ name: 'waveform 波形.csv', content: 't,v\n0,1\n' }, { name: 'photo.png', content: new Uint8Array([137, 80, 78, 71]) }],
    createdAt: '2026-01-01T00:00:00.000Z',
    appVersion: '3.5.2'
  });
  assert.deepEqual(built.errors, []);
  assert.ok(built.zip);
  assert.equal(built.manifest?.counts.projects, 2);
  assert.equal(built.manifest?.counts.assets, 2);
  assert.ok(built.entryNames.includes('manifest.json'));
  assert.ok(built.entryNames.includes('workspace/projects.json'));

  const restored = restoreWorkspaceBackup(built.zip!);
  assert.deepEqual(restored.errors, []);
  assert.deepEqual(restored.projects, PROJECTS);
  assert.deepEqual(restored.settings, SETTINGS);
  assert.equal(new TextDecoder().decode(restored.assets['waveform 波形.csv']), 't,v\n0,1\n');
  assert.deepEqual([...(restored.assets['photo.png'] ?? [])], [137, 80, 78, 71]);
  // 0544: every emoji/CJK name survives byte-for-byte.
  assert.equal((restored.projects[0] as { name: string }).name, '电路板 🔌 rev A');
  assert.equal((restored.projects[1] as { name: string }).name, 'Δelta amp 😀');
});

test('backup is deterministic for identical inputs', () => {
  const a = buildWorkspaceBackup({ projects: PROJECTS, settings: SETTINGS, createdAt: 'x', appVersion: '1' });
  const b = buildWorkspaceBackup({ projects: PROJECTS, settings: SETTINGS, createdAt: 'x', appVersion: '1' });
  assert.deepEqual([...a.zip!], [...b.zip!]);
});

test('a tampered ZIP entry is rejected by CRC32 verification', () => {
  const built = buildWorkspaceBackup({ projects: PROJECTS, createdAt: 'x' });
  const zip = built.zip!;
  const inspection = inspectZip(zip);
  const entry = inspection.entries.find((e) => e.safeName === 'workspace/projects.json');
  assert.ok(entry);
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const nameLen = view.getUint16(entry.localOffset + 26, true);
  const extraLen = view.getUint16(entry.localOffset + 28, true);
  const dataStart = entry.localOffset + 30 + nameLen + extraLen;
  const corrupted = zip.slice();
  corrupted[dataStart + 2] = (corrupted[dataStart + 2] ?? 0) ^ 0xff;
  const restored = restoreWorkspaceBackup(corrupted);
  assert.ok(restored.errors.some((e) => /CRC32|checksum/i.test(e)));
});

test('garbage input fails closed with errors instead of throwing', () => {
  const restored = restoreWorkspaceBackup(new Uint8Array([1, 2, 3, 4]));
  assert.ok(restored.errors.length > 0);
  assert.deepEqual(restored.projects, []);
  const wrongZip = buildWorkspaceBackup({ projects: [] });
  assert.ok(wrongZip.zip);
  const notBackup = restoreWorkspaceBackup(new Uint8Array([80, 75, 5, 6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
  assert.ok(notBackup.errors.some((e) => /manifest/i.test(e)));
});

test('asset names cannot escape the archive folder', () => {
  const built = buildWorkspaceBackup({ projects: [], assets: [{ name: '../../evil.bin', content: 'x' }] });
  assert.deepEqual(built.errors, []);
  for (const name of built.entryNames) assert.ok(!name.split('/').includes('..'), `${name} escapes the archive`);
  const restored = restoreWorkspaceBackup(built.zip!);
  // Original logical name is sanitized on restore so it cannot escape a folder.
  assert.ok(Object.keys(restored.assets).includes('evil.bin'));
  assert.ok(!Object.keys(restored.assets).some((n) => n.includes('..')));
});
