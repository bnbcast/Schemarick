import test from 'node:test';
import assert from 'node:assert/strict';
import { clearWorkspaceProjectCache, PROFILE_STORAGE_KEYS } from '../src/studio/profile-store.ts';
import {
  DEFAULT_WORKSPACE_SETTINGS,
  WORKSPACE_SETTINGS_KEY,
  assertNoCredentials,
  exportWorkspaceSettings,
  findCredentialFields,
  importWorkspaceSettings,
  loadWorkspaceSettings,
  sanitizeWorkspaceSettings,
  saveSettingsWithCredentialGuard,
  CredentialStorageRefusedError
} from '../src/studio/persistence-settings.ts';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string): string | null { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string): void { this.map.set(k, String(v)); }
  removeItem(k: string): void { this.map.delete(k); }
  clear(): void { this.map.clear(); }
  key(i: number): string | null { return [...this.map.keys()][i] ?? null; }
  get length(): number { return this.map.size; }
}

test('clearing workspace caches preserves profile preferences (0528)', () => {
  const storage = new MemoryStorage();
  storage.setItem('schemarick:profile:v1', JSON.stringify({ name: 'Maker' }));
  storage.setItem('schemarick:pinned:v1', '{"p1":true}');
  storage.setItem('schemarick:captures:v1', '[]');
  storage.setItem('schemarick:photos:v1', '[]');
  storage.setItem('schemarick:projects:v1', '[1]');
  storage.setItem('schemarick:projects:v1:tmp', '[2]');
  storage.setItem('schemarick:trash:v1', '[]');
  storage.setItem('schemarick:workspace-settings:v1', '{"theme":"light"}');
  storage.setItem('schemarick:workspace-cache:v1', 'cache');
  storage.setItem('project:p9', 'x');
  storage.setItem('unrelated:key', 'keep');

  const result = clearWorkspaceProjectCache(storage);
  assert.deepEqual(result.cleared.sort(), ['project:p9', 'schemarick:projects:v1', 'schemarick:projects:v1:tmp', 'schemarick:trash:v1', 'schemarick:workspace-cache:v1']);
  for (const key of PROFILE_STORAGE_KEYS) assert.ok(storage.getItem(key) !== null, `${key} must survive`);
  assert.equal(storage.getItem('schemarick:workspace-settings:v1'), '{"theme":"light"}', 'settings survive cache clearing');
  assert.equal(storage.getItem('unrelated:key'), 'keep');
  assert.deepEqual(clearWorkspaceProjectCache(null).cleared, []);
});

test('credential-like fields are found anywhere in a settings tree (0529)', () => {
  const fields = findCredentialFields({
    theme: 'dark',
    apiKey: 'sk-123',
    nested: { authToken: 'abc', oauthSecret: 'x' },
    list: [{ password: 'hunter2' }, { safe: true }],
    privateKey: 'pem'
  });
  assert.ok(fields.includes('$.apiKey'));
  assert.ok(fields.includes('$.nested.authToken'));
  assert.ok(fields.includes('$.nested.oauthSecret'));
  assert.ok(fields.includes('$.list[0].password'));
  assert.ok(fields.includes('$.privateKey'));
  assert.throws(() => assertNoCredentials({ editorFontSize: 12, access_token: 't' }), CredentialStorageRefusedError);
});

test('settings containing credentials are refused and never written (0529)', () => {
  const storage = new MemoryStorage();
  const refused = saveSettingsWithCredentialGuard(storage, { ...DEFAULT_WORKSPACE_SETTINGS, apiKey: 'secret' });
  assert.equal(refused.ok, false);
  assert.equal(refused.refused, true);
  assert.equal(storage.getItem(WORKSPACE_SETTINGS_KEY), null);
  const accepted = saveSettingsWithCredentialGuard(storage, DEFAULT_WORKSPACE_SETTINGS);
  assert.equal(accepted.ok, true);
  assert.ok(storage.getItem(WORKSPACE_SETTINGS_KEY));
});

test('settings export/import round-trips across devices (0530)', () => {
  const settings = { ...DEFAULT_WORKSPACE_SETTINGS, theme: 'light' as const, editorFontSize: 18, language: 'zh-CN' };
  const json = exportWorkspaceSettings(settings, new Date('2026-05-05T00:00:00.000Z'));
  assert.match(json, /"exportedAt": "2026-05-05T00:00:00.000Z"/);
  const imported = importWorkspaceSettings(json);
  assert.equal(imported.ok, true);
  assert.deepEqual(imported.settings, settings);

  const deviceB = new MemoryStorage();
  saveSettingsWithCredentialGuard(deviceB, imported.settings);
  assert.deepEqual(loadWorkspaceSettings(deviceB), settings);
});

test('import sanitizes hostile values instead of persisting them', () => {
  const imported = importWorkspaceSettings(JSON.stringify({
    theme: 'neon',
    editorFontSize: 9999,
    autosaveMs: -5,
    snapGrid: 7,
    showGrid: 'yes',
    language: '<script>'
  }));
  assert.equal(imported.ok, true);
  assert.deepEqual(imported.settings, {
    schemaVersion: 1,
    theme: 'dark',
    editorFontSize: 32,
    autosaveMs: 500,
    snapGrid: 10,
    showGrid: true,
    language: 'en'
  });
});

test('import rejects credentials, malformed JSON and unknown schemas', () => {
  const withSecret = importWorkspaceSettings(JSON.stringify({ settings: { refreshToken: 'x' } }));
  assert.equal(withSecret.ok, false);
  assert.match(withSecret.errors[0] ?? '', /credential/i);

  assert.equal(importWorkspaceSettings('{not json').ok, false);
  assert.equal(importWorkspaceSettings('[]').ok, false);
  const wrongSchema = importWorkspaceSettings(JSON.stringify({ schema: 'other-tool', settings: {} }));
  assert.equal(wrongSchema.ok, false);
  const future = importWorkspaceSettings(JSON.stringify({ schema: 'schemarick-workspace-settings', schemaVersion: 9, settings: { theme: 'light' } }));
  assert.equal(future.ok, true);
  assert.equal(future.warnings.length, 1);
  assert.equal(future.settings?.theme, 'light');
});

test('sanitize is total: any input yields a valid settings object', () => {
  for (const raw of [null, undefined, 42, 'x', [], { theme: {} }, { editorFontSize: Number.NaN }]) {
    const clean = sanitizeWorkspaceSettings(raw);
    assert.equal(clean.schemaVersion, 1);
    assert.ok(clean.editorFontSize >= 8 && clean.editorFontSize <= 32);
    assert.ok(clean.autosaveMs >= 500 && clean.autosaveMs <= 60000);
  }
  assert.ok(Object.isFrozen(DEFAULT_WORKSPACE_SETTINGS));
});
