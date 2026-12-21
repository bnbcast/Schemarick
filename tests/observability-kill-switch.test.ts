import test from 'node:test';
import assert from 'node:assert/strict';
import {
  KILL_SWITCH_STORAGE_KEY,
  KillSwitchRegistry,
  defaultKillSwitchRegistry,
  isFeatureEnabled,
  isFeatureKilled,
  loadKillSwitchConfig,
  normalizeFeatureId,
  parseKillSwitchConfig,
  parseKillSwitchQuery,
  saveKillSwitchConfig,
  setFeatureKilled,
  type FeatureDefinition,
  type KillSwitchStorage
} from '../src/studio/observability-kill-switch.ts';

function memoryStorage(seed: Record<string, string> = {}): KillSwitchStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(seed));
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    }
  };
}

const features: FeatureDefinition[] = [
  { id: 'alpha.feature', description: 'Alpha', defaultEnabled: true, owner: 'team-a', expiresOn: '2026-01-01' },
  { id: 'beta.feature', description: 'Beta', defaultEnabled: false, owner: 'team-b', expiresOn: '2030-01-01' }
];

test('feature ids are trimmed, capped, and validated', () => {
  assert.equal(normalizeFeatureId('  telemetry.error-tracking '), 'telemetry.error-tracking');
  assert.equal(normalizeFeatureId('Feature.Alpha'), 'feature.alpha');
  assert.equal(normalizeFeatureId('bad id with spaces'), null);
  assert.equal(normalizeFeatureId(''), null);
  assert.equal(normalizeFeatureId('-leading-dash'), null);
  assert.equal(normalizeFeatureId('a'.repeat(100))?.length, 64);
});

test('URL overrides parse disable/enable, comma lists, repeats, and the kill alias', () => {
  const parsed = parseKillSwitchQuery('?disable=alpha.feature,beta.feature&disable=gamma&enable=delta&kill=epsilon');
  assert.deepEqual(parsed.disable, ['alpha.feature', 'beta.feature', 'epsilon', 'gamma']);
  assert.deepEqual(parsed.enable, ['delta']);
  assert.deepEqual(parseKillSwitchQuery(''), { disable: [], enable: [] });
  assert.deepEqual(parseKillSwitchQuery('?disable=%E0%A4%A'), { disable: [], enable: [] });
});

test('config parsing accepts arrays and comma strings but ignores junk', () => {
  assert.deepEqual(parseKillSwitchConfig({ disable: ['a', 'b,c'], enable: 'd' }), {
    disable: ['a', 'b', 'c'],
    enable: ['d']
  });
  assert.deepEqual(parseKillSwitchConfig(null), { disable: [], enable: [] });
  assert.deepEqual(parseKillSwitchConfig({ disable: [42, {}] }), { disable: [], enable: [] });
});

test('persisted overrides round-trip, and an empty config removes the key', () => {
  const storage = memoryStorage();
  assert.equal(loadKillSwitchConfig(storage).disable.length, 0);
  assert.equal(saveKillSwitchConfig(storage, { disable: ['a'], enable: ['b'] }), true);
  assert.match(storage.data.get(KILL_SWITCH_STORAGE_KEY) ?? '', /"schemaVersion":1/);
  assert.deepEqual(loadKillSwitchConfig(storage), { disable: ['a'], enable: ['b'] });

  const afterKill = setFeatureKilled(storage, 'a', true);
  assert.deepEqual(afterKill.disable, ['a']);
  setFeatureKilled(storage, 'a', false);
  setFeatureKilled(storage, 'b', false);
  assert.equal(storage.data.has(KILL_SWITCH_STORAGE_KEY), false);
});

test('corrupt persisted JSON falls back to no overrides', () => {
  const storage = memoryStorage({ [KILL_SWITCH_STORAGE_KEY]: '{not json' });
  assert.deepEqual(loadKillSwitchConfig(storage), { disable: [], enable: [] });
});

test('registry resolves default, then URL, stored, and remote layers', () => {
  const registry = new KillSwitchRegistry(features);
  assert.deepEqual(registry.resolve('alpha.feature'), {
    id: 'alpha.feature', known: true, enabled: true, defaultEnabled: true, source: 'default', reason: 'Compiled default (enabled).'
  });
  assert.equal(registry.resolve('alpha.feature', { search: '?disable=alpha.feature' }).source, 'url-disable');
  assert.equal(registry.resolve('alpha.feature', { stored: JSON.stringify({ disable: ['alpha.feature'] }) }).source, 'stored-disable');
  assert.equal(registry.resolve('beta.feature', { remote: { enable: ['beta.feature'] } }).enabled, true);
  assert.equal(registry.resolve('beta.feature', { remote: { enable: ['beta.feature'] } }).source, 'remote-enable');
});

test('disable always beats enable, even from a lower-priority layer', () => {
  const registry = new KillSwitchRegistry(features);
  const resolution = registry.resolve('alpha.feature', {
    search: '?enable=alpha.feature',
    stored: JSON.stringify({ disable: ['alpha.feature'] })
  });
  assert.equal(resolution.enabled, false);
  assert.equal(resolution.source, 'stored-disable');
});

test('unknown ids fail closed and invalid storage does not break resolution', () => {
  const registry = new KillSwitchRegistry(features);
  const unknown = registry.resolve('not.registered');
  assert.equal(unknown.known, false);
  assert.equal(unknown.enabled, false);
  assert.match(unknown.reason, /Unregistered/);
  assert.equal(registry.resolve('alpha.feature', { stored: 'garbage' }).enabled, true);
});

test('duplicate and invalid registrations throw', () => {
  const registry = new KillSwitchRegistry();
  registry.register(features[0]!);
  assert.throws(() => registry.register(features[0]!), /Duplicate/);
  assert.throws(() => registry.register({ ...features[0]!, id: 'bad id' }), /Invalid/);
});

test('expired flags are reported for cleanup', () => {
  const registry = new KillSwitchRegistry(features);
  assert.deepEqual(registry.expired(new Date('2027-01-01T00:00:00Z')).map((f) => f.id), ['alpha.feature']);
  assert.deepEqual(registry.expired(new Date('2025-01-01T00:00:00Z')), []);
});

test('default registry governs telemetry and respects explicit source overrides', () => {
  const sources = { search: '', stored: null, remote: null };
  assert.equal(isFeatureKilled('telemetry.error-tracking', sources), false);
  assert.equal(isFeatureEnabled('telemetry.error-tracking', sources), true);
  assert.equal(isFeatureKilled('telemetry.error-tracking', { search: '?disable=telemetry.error-tracking' }), true);
  assert.equal(isFeatureKilled('not.registered', sources), false);
  assert.equal(defaultKillSwitchRegistry.get('telemetry.error-tracking')?.experimental, true);
});
