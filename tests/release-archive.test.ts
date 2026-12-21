import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RELEASE_MANIFEST_SCHEMA,
  buildReleaseManifest,
  classifyArtifact,
  parseReleaseManifest,
  releaseManifestJson,
  validateReleaseManifest,
  verifyReleaseArchive,
  type BuildReleaseManifestInput,
  type ReleaseManifest
} from '../src/studio/release-archive.ts';

const artifacts = [
  { name: 'dist-3.5.2.zip', content: 'dist bytes' },
  { name: 'schemarick-sim-core-3.5.2.wasm', content: new Uint8Array([0, 97, 115, 109]) },
  { name: 'schema-v3.json', content: '{"schema":3}' },
  { name: 'test-report.txt', content: 'all green' },
  { name: 'sbom.cdx.json', content: '{"bomFormat":"CycloneDX"}' }
];

const signOff: ReleaseManifest['signOff'] = {
  engineering: { name: 'Ada', role: 'Engineering lead', date: '2026-12-21', decision: 'approved' },
  qa: { name: 'Grace', role: 'QA lead', date: '2026-12-21', decision: 'approved' },
  security: { name: 'Linus', role: 'Security lead', date: '2026-12-21', decision: 'approved' },
  fabrication: { name: 'Sam', role: 'Fabrication lead', date: '2026-12-21', decision: 'approved' }
};

function input(overrides: Partial<BuildReleaseManifestInput> = {}): BuildReleaseManifestInput {
  return {
    version: '3.5.2',
    gitTag: 'v3.5.2',
    gitCommit: 'abc1234',
    builtAt: '2026-12-21T00:00:00Z',
    nodeVersion: '22.20.0',
    artifacts,
    checks: {
      typecheck: 'pass',
      unitTests: 'pass',
      smokeTests: 'pass',
      rustTests: 'pass',
      securityScan: 'pass',
      coveragePercent: 61.5,
      drcCorpusPassRate: 100
    },
    sbom: { format: 'CycloneDX', sha256: 'a'.repeat(64), signed: true },
    signOff,
    ...overrides
  };
}

test('a complete release manifest builds, serializes deterministically, and parses back', () => {
  const manifest = buildReleaseManifest(input());
  assert.equal(manifest.schema, RELEASE_MANIFEST_SCHEMA);
  assert.deepEqual(manifest.artifacts.map((artifact) => artifact.name), artifacts.map((artifact) => artifact.name).sort());
  assert.equal(manifest.artifacts.find((artifact) => artifact.kind === 'wasm')?.bytes, 4);
  assert.equal(manifest.artifacts.find((artifact) => artifact.kind === 'dist')?.sha256.length, 64);

  const json = releaseManifestJson(manifest);
  assert.equal(json, releaseManifestJson(buildReleaseManifest(input())), 'same inputs yield the same manifest');
  const parsed = parseReleaseManifest(json);
  assert.equal(parsed.ok, true, parsed.errors.join(' '));
  assert.deepEqual(parsed.manifest, manifest);
});

test('artifact kinds are classified from the archive naming convention', () => {
  assert.equal(classifyArtifact('dist-3.5.2.zip'), 'dist');
  assert.equal(classifyArtifact('archive/sim-core.wasm'), 'wasm');
  assert.equal(classifyArtifact('schema-v3.json'), 'schema');
  assert.equal(classifyArtifact('test-report.txt'), 'test-report');
  assert.equal(classifyArtifact('sbom.cdx.json'), 'sbom');
  assert.equal(classifyArtifact('fab-sample.zip'), 'fab-sample');
  assert.equal(classifyArtifact('source-tag.txt'), 'source-tag');
  assert.equal(classifyArtifact('readme.md'), undefined);
});

test('required artifact kinds, duplicate names, and unsafe paths are refused', () => {
  assert.throws(() => buildReleaseManifest(input({ artifacts: artifacts.slice(0, 3) })), /missing required artifact kind\(s\): test-report/);
  assert.throws(() => buildReleaseManifest(input({ artifacts: [...artifacts, { name: 'dist-3.5.2.zip', content: 'x' }] })), /Duplicate artifact/);
  assert.throws(() => buildReleaseManifest(input({ artifacts: [{ name: '../escape.zip', content: 'x' }, ...artifacts] })), /Unsafe artifact name/);
  assert.throws(() => buildReleaseManifest(input({ version: '3.5' })), /version must be x.y.z/);
  assert.throws(() => buildReleaseManifest(input({ gitCommit: 'nope' })), /gitCommit/);
  assert.throws(() => buildReleaseManifest(input({ builtAt: '2026-12-21 00:00' })), /builtAt/);
  assert.throws(() => buildReleaseManifest(input({ signOff: { ...signOff, qa: { ...signOff.qa, date: '12/21/2026' } } })), /signOff.qa/);
  assert.throws(() => buildReleaseManifest(input({ checks: { ...input().checks, rustTests: 'skip' as never } })), /checks.rustTests/);
});

test('the validator rejects malformed manifests with specific errors', () => {
  const manifest = JSON.parse(releaseManifestJson(buildReleaseManifest(input())));
  const cases: Array<[string, unknown, RegExp]> = [
    ['not an object', [], /JSON object/],
    ['wrong schema', { ...manifest, schema: 'other' }, /schema must be/],
    ['bad version', { ...manifest, version: 'v3' }, /version/],
    ['bad commit', { ...manifest, gitCommit: 'zzzz' }, /gitCommit/],
    ['bad builtAt', { ...manifest, builtAt: 'yesterday' }, /builtAt/],
    ['empty artifacts', { ...manifest, artifacts: [] }, /artifacts/],
    ['bad digest', { ...manifest, artifacts: [{ name: 'a.zip', sha256: 'xyz', bytes: 1 }] }, /sha256/],
    ['negative size', { ...manifest, artifacts: [{ name: 'a.zip', sha256: 'a'.repeat(64), bytes: -1 }] }, /bytes/],
    ['duplicate artifact', { ...manifest, artifacts: [manifest.artifacts[0], manifest.artifacts[0]] }, /duplicate/],
    ['path traversal', { ...manifest, artifacts: [{ name: 'a/../b.zip', sha256: 'a'.repeat(64), bytes: 1 }] }, /unsafe/],
    ['missing gate', { ...manifest, checks: { ...manifest.checks, securityScan: undefined } }, /checks.securityScan/],
    ['missing sign-off', { ...manifest, signOff: { ...manifest.signOff, fabrication: undefined } }, /signOff.fabrication/],
    ['bad sbom format', { ...manifest, sbom: { format: 'PDF', sha256: 'a'.repeat(64), signed: true } }, /sbom.format/]
  ];
  for (const [label, raw, pattern] of cases) {
    const result = validateReleaseManifest(raw);
    assert.equal(result.ok, false, label);
    assert.ok(result.errors.some((error) => pattern.test(error)), `${label}: ${result.errors.join(' ')}`);
  }
});

test('archive verification recomputes every hash and reports missing, tampered, and extra files', () => {
  const manifest = buildReleaseManifest(input());
  const files = artifacts.map((artifact) => ({ name: artifact.name, content: artifact.content }));
  const ok = verifyReleaseArchive(manifest, [...files, { name: 'manifest.json', content: releaseManifestJson(manifest) }]);
  assert.equal(ok.ok, true, ok.errors.join(' '));
  assert.equal(ok.checked.length, artifacts.length);
  assert.deepEqual(ok.warnings, []);

  const tampered = verifyReleaseArchive(manifest, files.map((file, index) => (index === 0 ? { ...file, content: 'changed' } : file)));
  assert.equal(tampered.ok, false);
  assert.ok(tampered.errors.some((error) => /hash mismatch/.test(error)));

  const missing = verifyReleaseArchive(manifest, files.slice(1));
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some((error) => /missing artifact/.test(error)));

  const extra = verifyReleaseArchive(manifest, [...files, { name: 'notes.txt', content: 'x' }]);
  assert.equal(extra.ok, true);
  assert.deepEqual(extra.warnings, ['unlisted file "notes.txt".']);
});

test('archive verification blocks rejected sign-offs and failing Rust gates', () => {
  const rejected = buildReleaseManifest(input({ signOff: { ...signOff, security: { ...signOff.security, decision: 'rejected' } } }));
  const files = artifacts.map((artifact) => ({ name: artifact.name, content: artifact.content }));
  const result = verifyReleaseArchive(rejected, files);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => /security sign-off is rejected/.test(error)));

  const rustFail = buildReleaseManifest(input({ checks: { ...input().checks, rustTests: 'fail' } }));
  const rustResult = verifyReleaseArchive(rustFail, files);
  assert.equal(rustResult.ok, false);
  assert.ok(rustResult.errors.some((error) => /Rust test gate/.test(error)));
});
