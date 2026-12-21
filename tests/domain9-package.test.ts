/* Domain 9 (0401–0450): ZIP integrity, manufacturing package, release metadata,
 * streaming/cancellation/history, golden snapshots and the headless end-to-end run. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  buildZip,
  crc32,
  inspectZip,
  readZipEntries,
  sanitizeZipEntryName,
  streamZip,
  type ZipEntry
} from '../src/studio/zip.ts';
import {
  artifactSha256,
  buildExportManifest,
  buildFabricationNotes,
  buildManufacturingPackage,
  buildReleaseMetadata,
  buildSha256Sums,
  collectExportWarnings,
  deterministicReleasePayload,
  manifestToJson,
  parseSha256Sums,
  releaseMetadataJson,
  verifyExportPackage,
  verifySha256Sums
} from '../src/studio/export-package.ts';
import {
  ExportHistoryStore,
  ExportJob,
  createExportHistoryRecord,
  runStreamingZipJob
} from '../src/studio/export-job.ts';
import { GerberLayerBuilder, parseGerberPreview } from '../src/studio/export-gerber.ts';
import { buildExcellonSet } from '../src/studio/export-excellon.ts';
import { buildIpc356A } from '../src/studio/export-ipc.ts';
import { bomToCsv, groupBomLines } from '../src/studio/export-bom.ts';
import { CPL_PRESETS, buildCplRecords, cplToCsv } from '../src/studio/export-cpl.ts';
import { buildAssemblyDrawingPdf } from '../src/studio/export-drawings.ts';
import { parseTraceabilityManifest, verifyTraceabilityManifest } from '../src/studio/observability-traceability.ts';

function concat(chunks: readonly Uint8Array[]): Uint8Array {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) { out.set(c, pos); pos += c.length; }
  return out;
}

const utf8 = (s: string): Uint8Array => new TextEncoder().encode(s);

/* ----------------------------- ZIP integrity ----------------------------- */

test('0415/0416: ZIP CRC-32, UTF-8 flags, Zip64 guards and real unzip compatibility', async () => {
  const entries: ZipEntry[] = [
    { name: 'a.txt', content: 'hello' },
    { name: 'ünï/零件.gbr', content: 'gerber data' }
  ];
  const zip = buildZip(entries);
  const inspection = inspectZip(zip);
  assert.equal(inspection.ok, true, inspection.errors.join(' '));
  assert.equal(inspection.entries.length, 2);
  assert.equal(inspection.zip64, false);
  assert.ok(inspection.entries.every((e) => e.utf8Flag));
  assert.ok(inspection.entries.every((e) => e.actualCrc32 === e.declaredCrc32));
  const read = readZipEntries(zip);
  assert.equal(new TextDecoder().decode(read.get('a.txt')), 'hello');
  assert.equal(new TextDecoder().decode(read.get('ünï/零件.gbr')), 'gerber data');
  assert.equal(crc32(utf8('123456789')), 0xcbf43926);

  // Corrupt one payload byte: CRC validation must fail.
  const corrupt = zip.slice();
  const first = inspection.entries.find((e) => e.name === 'a.txt')!;
  corrupt[first.dataOffset] = (corrupt[first.dataOffset] ?? 0) ^ 0xff;
  const corruptReport = inspectZip(corrupt);
  assert.equal(corruptReport.ok, false);
  assert.ok(corruptReport.errors.some((e) => /CRC/.test(e)));

  // Zip64 sentinel in the EOCD is rejected.
  const zip64 = zip.slice();
  const eocd = zip64.length - 22;
  zip64[eocd + 10] = 0xff;
  zip64[eocd + 11] = 0xff;
  const zip64Report = inspectZip(zip64);
  assert.equal(zip64Report.zip64, true);
  assert.equal(zip64Report.ok, false);
  assert.ok(zip64Report.errors.some((e) => /Zip64/.test(e)));

  // Invalid compression size in a local header is rejected.
  const badSize = zip.slice();
  const localOffset = 0;
  const badView = new DataView(badSize.buffer);
  badView.setUint32(localOffset + 18, 0xffffff, true);
  assert.equal(inspectZip(badSize).ok, false);

  // Duplicate entry names and >65535 entries are refused before writing.
  assert.throws(() => buildZip([{ name: 'x', content: '1' }, { name: 'x', content: '2' }]), /Duplicate ZIP entry/);
  const many = Array.from({ length: 65536 }, (_, i) => ({ name: `f${i}`, content: '' }));
  assert.throws(() => buildZip(many), /at most 65535/);

  // Real consumers: Windows/.NET (Expand-Archive) and libarchive (tar -xf).
  const dir = mkdtempSync(join(tmpdir(), 'schemarick-d9zip-'));
  try {
    const zipPath = join(dir, 'test.zip');
    writeFileSync(zipPath, zip);
    const tarOut = join(dir, 'tar');
    mkdirSync(tarOut);
    if (process.platform === 'win32') {
      const tar = spawnSync('tar', ['-xf', zipPath, '-C', tarOut], { encoding: 'utf8' });
      assert.equal(tar.status, 0, `tar failed: ${tar.stderr}`);
    } else {
      // GNU tar on Linux does not read ZIP archives; verify via Python's stdlib zipfile alongside unzip.
      const py = spawnSync('python3', ['-m', 'zipfile', '-e', zipPath, tarOut], { encoding: 'utf8' });
      assert.equal(py.status, 0, `python3 zipfile failed: ${py.stderr}`);
    }
    assert.equal(readFileSync(join(tarOut, 'a.txt'), 'utf8'), 'hello');

    const psOut = join(dir, 'powershell');
    mkdirSync(psOut);
    if (process.platform === 'win32') {
      const ps = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -LiteralPath '${zipPath}' -DestinationPath '${psOut}' -Force`], { encoding: 'utf8' });
      assert.equal(ps.status, 0, `Expand-Archive failed: ${ps.stderr}`);
    } else {
      const unzip = spawnSync('unzip', ['-o', zipPath, '-d', psOut], { encoding: 'utf8' });
      assert.equal(unzip.status, 0, `unzip failed: ${unzip.stderr}`);
    }
    assert.equal(readFileSync(join(psOut, 'a.txt'), 'utf8'), 'hello');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  // Path traversal names are sanitized.
  assert.equal(sanitizeZipEntryName('../../etc/passwd'), 'etc/passwd');
  assert.equal(sanitizeZipEntryName('C:\\Windows\\evil.dll'), 'Windows/evil.dll');
});

/* ----------------------------- Manifest / notes / metadata ----------------------------- */

const stackup = { copperLayers: 4, thicknessMm: 1.6, copperOz: 1, material: 'FR-4', surfaceFinish: 'ENIG' };
const drc = { status: 'pass' as const, errors: 0, warnings: 0, revision: 'B', boardRevision: 'B' };
const artifacts = [
  { name: 'board-F_Cu.gbr', content: 'G04 copper\nM02*\n' },
  { name: 'board.drl', content: 'M48\nMETRIC,TZ\n%\nM30\n' }
];

test('0417/0418: manifest.json hashes files and fabrication notes cover the process', () => {
  const manifest = buildExportManifest({ revision: 'B', stackup, drc, files: artifacts, toolVersion: '3.5.2' });
  assert.equal(manifest.schema, 'schemarick.manufacturing-manifest.v1');
  assert.equal(manifest.files.length, 2);
  const copper = manifest.files.find((f) => f.name === 'board-F_Cu.gbr')!;
  assert.equal(copper.sha256, artifactSha256(artifacts[0]?.content ?? ''));
  assert.equal(copper.size, 16);
  assert.deepEqual(manifest.files.map((f) => f.name), ['board-F_Cu.gbr', 'board.drl']);
  const json = manifestToJson(manifest);
  assert.ok(json.endsWith('\n'));
  assert.equal(json, manifestToJson(buildExportManifest({ revision: 'B', stackup, drc, files: [...artifacts].reverse(), toolVersion: '3.5.2' })), 'manifest is order-independent');

  const notes = buildFabricationNotes({
    boardName: 'Demo', revision: 'B', layers: 4, thicknessMm: 1.6, copperOz: 1, surfaceFinish: 'ENIG',
    maskColor: 'green', silkColor: 'white', impedance: 'USB 90Ω ±10%', ipcClass: 2, minTraceMm: 0.15, minDrillMm: 0.3
  });
  for (const expected of ['1.60 mm', '1 oz', 'ENIG', 'green', 'white', 'USB 90Ω', 'IPC class: 2', '0.15 mm', '0.3 mm']) {
    assert.ok(notes.includes(expected), `notes missing ${expected}`);
  }
  assert.throws(() => buildFabricationNotes({ boardName: 'X', revision: 'A', layers: 2, thicknessMm: 0, copperOz: 1, surfaceFinish: 'HASL', maskColor: 'g', silkColor: 'w', ipcClass: 2 }), /thickness/);
});

test('0433: release metadata keeps the timestamp outside the deterministic payload', () => {
  const a = buildReleaseMetadata({ gitCommit: 'ABC1234', schemaVersion: '3.5', exportTimestamp: '2026-01-01T00:00:00Z', toolVersion: '3.5.2', revision: 'B' });
  const b = buildReleaseMetadata({ gitCommit: 'abc1234', schemaVersion: '3.5', exportTimestamp: '2026-06-01T12:00:00Z', toolVersion: '3.5.2', revision: 'B' });
  assert.equal(a.gitCommit, 'abc1234');
  assert.equal(deterministicReleasePayload(a), deterministicReleasePayload(b));
  assert.notEqual(releaseMetadataJson(a), releaseMetadataJson(b));
  assert.match(releaseMetadataJson(a), /"exportTimestamp":"2026-01-01T00:00:00Z"/);
  assert.throws(() => buildReleaseMetadata({ gitCommit: 'zzz', schemaVersion: '3.5', exportTimestamp: '2026-01-01T00:00:00Z', toolVersion: '3.5.2', revision: 'B' }), /commit/);
  assert.throws(() => buildReleaseMetadata({ gitCommit: 'abc1234', schemaVersion: '3.5', exportTimestamp: 'yesterday', toolVersion: '3.5.2', revision: 'B' }), /timestamp/);
});

test('0434: post-export self-verification checks emptiness, extensions, drills and nets', () => {
  const good = verifyExportPackage({
    files: artifacts,
    drill: { drillPth: 8, drillNpth: 4, padHoles: 5, viaHoles: 3, mountingHoles: 4 },
    netlist: { exportedNetCount: 12, expectedNetCount: 12 }
  });
  assert.equal(good.ok, true, good.errors.join(' '));
  assert.equal(good.files.length, 2);
  assert.match(good.files[0]?.sha256 ?? '', /^[0-9a-f]{64}$/);

  const bad = verifyExportPackage({
    files: [{ name: 'empty.gbr', content: '' }, { name: 'weird.xyz', content: 'data' }],
    drill: { drillPth: 7, drillNpth: 3, padHoles: 5, viaHoles: 3, mountingHoles: 4 },
    netlist: { exportedNetCount: 11, expectedNetCount: 12 }
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => /empty\.gbr/.test(e)));
  assert.ok(bad.errors.some((e) => /unsupported extension/.test(e)));
  assert.ok(bad.errors.some((e) => /PTH drill count/.test(e)));
  assert.ok(bad.errors.some((e) => /Netlist count/.test(e)));
});

test('0447: export warns on unrun, stale or blocking DRC results', () => {
  const notRun = collectExportWarnings({ status: 'not-run', errors: 0, warnings: 0 });
  assert.equal(notRun[0]?.code, 'drc.not-run');
  assert.equal(notRun[0]?.severity, 'warning');
  const failed = collectExportWarnings({ status: 'fail', errors: 3, warnings: 1, revision: 'A', boardRevision: 'B' });
  assert.ok(failed.some((w) => w.code === 'drc.blockers' && w.severity === 'error'));
  assert.ok(failed.some((w) => w.code === 'drc.stale'));
  const warn = collectExportWarnings({ status: 'warn', errors: 0, warnings: 2, revision: 'B', boardRevision: 'B' });
  assert.deepEqual(warn.map((w) => w.code), ['drc.warnings']);
  assert.deepEqual(collectExportWarnings({ status: 'pass', errors: 0, warnings: 0, revision: 'B', boardRevision: 'B' }), []);
});

test('0448: SHA256SUMS.txt matches sha256sum and verifies artifacts', () => {
  // sha256("abc") FIPS-180 test vector.
  assert.equal(buildSha256Sums([{ name: 'abc.txt', content: 'abc' }]), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  abc.txt\n');
  const sums = buildSha256Sums(artifacts);
  assert.deepEqual(parseSha256Sums(sums).map((e) => e.name), ['board-F_Cu.gbr', 'board.drl']);
  assert.equal(verifySha256Sums(sums, artifacts).ok, true);
  const firstArtifact = artifacts[0];
  assert.ok(firstArtifact);
  const bad = verifySha256Sums(sums, [firstArtifact, { name: 'board.drl', content: 'tampered' }]);
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => /Checksum mismatch/.test(e)));
  assert.throws(() => parseSha256Sums('not a checksum line'), /Malformed/);
});

/* ----------------------------- Streaming / cancellation / history ----------------------------- */

const streamEntries: ZipEntry[] = Array.from({ length: 5 }, (_, i) => ({ name: `f${i}.txt`, content: `content ${i}` }));

test('0441: streaming ZIP chunks concatenate to the exact buildZip bytes', () => {
  const chunks = [...streamZip(streamEntries)];
  assert.ok(chunks.length >= streamEntries.length);
  const joined = concat(chunks);
  assert.deepEqual(joined, buildZip(streamEntries));
  assert.equal(inspectZip(joined).ok, true);
});

test('0442: an in-flight export job is cancelled cleanly and discards partial output', async () => {
  const job = new ExportJob('job-cancel');
  const progress: number[] = [];
  const result = await runStreamingZipJob(job, streamEntries, (p) => {
    progress.push(p.chunks);
    if (progress.length === 3) job.cancel('dialog closed');
  });
  assert.equal(result.status, 'cancelled');
  assert.equal(result.chunks.length, 0);
  assert.ok(result.discardedBytes > 0);

  const okJob = new ExportJob('job-ok');
  const okResult = await runStreamingZipJob(okJob, streamEntries);
  assert.equal(okResult.status, 'completed');
  assert.deepEqual(concat(okResult.chunks), buildZip(streamEntries));
  assert.equal(okJob.cancelled, false);
});

test('0449: export history persists release records and artifacts', () => {
  const zip = buildZip(streamEntries);
  const record = createExportHistoryRecord({
    id: 'release-1',
    createdAt: '2026-01-01T00:00:00Z',
    revision: 'B',
    status: 'completed',
    toolVersion: '3.5.2',
    artifacts: [
      { name: 'board.drl', sha256: artifactSha256('drill'), size: 5, downloadRef: 'idb://artifacts/board.drl' },
      { name: 'board-F_Cu.gbr', sha256: artifactSha256('cu'), size: 2 }
    ],
    zip,
    manifestJson: '{"revision":"B"}'
  });
  assert.equal(record.zipSize, zip.length);
  assert.equal(record.zipSha256, artifactSha256(zip));
  assert.equal(record.manifestSha256, artifactSha256('{"revision":"B"}'));
  assert.deepEqual(record.artifacts.map((a) => a.name), ['board-F_Cu.gbr', 'board.drl']);

  const store = new ExportHistoryStore({ maxRecords: 2 });
  store.add(record);
  store.add({ ...record, id: 'release-2' });
  store.add({ ...record, id: 'release-3' });
  assert.equal(store.size, 2);
  assert.equal(store.find('release-1'), undefined, 'oldest record evicted');
  assert.equal(store.find('release-3')?.status, 'completed');
  assert.throws(() => store.add({ ...record, id: 'release-3' }), /already contains/);

  const restored = ExportHistoryStore.fromJson(store.toJson());
  assert.deepEqual(restored.list(), store.list());
  assert.equal(restored.remove('release-3'), true);
  assert.equal(restored.size, 1);
  assert.throws(() => ExportHistoryStore.fromJson('{"schema":"other","records":[]}'), /schema/);
});

/* ----------------------------- Golden snapshots (0444) ----------------------------- */

test('0444: golden snapshots for Gerber, Excellon, IPC-D-356, BOM, CPL and PDF', () => {
  const g = new GerberLayerBuilder({ title: 'Golden Copper', fileFunction: 'Copper,L1,Top' });
  g.flash({ xMm: 1, yMm: 2 }, { kind: 'circle', diameterMm: 0.8 });
  assert.equal(g.finish(), [
    '%TF.GenerationSoftware,Schemarick,Studio*%',
    '%TF.FileFunction,Copper,L1,Top*%',
    '%TF.FilePolarity,Positive*%',
    '%TF.Part,Single*%',
    '%FSLAX46Y46*%',
    '%MOMM*%',
    '%LPD*%',
    'G04 Golden Copper*',
    'G01*',
    '%ADD10C,0.8*%',
    'D10*',
    'X1000000Y2000000D03*',
    'M02*',
    ''
  ].join('\n'));

  const drill = buildExcellonSet([{ xMm: 1, yMm: 2, diameterMm: 0.8 }]).pth.content;
  assert.equal(drill, ['M48', ';TYPE=PLATED', ';FILE_FORMAT=3:3', 'METRIC,TZ', 'T1C0.8', '%', 'G90', 'G05', 'T1', 'X1.000Y2.000', 'M30', ''].join('\n'));

  const ipc = buildIpc356A([{ ref: 'R1', pin: '1', net: 'N1', xMm: 0, yMm: 0, holeMm: 0.8 }]).content;
  assert.match(ipc, /317N1 {12}R1 {4}1 {3}D31PA00X\+000000Y\+000000X\+000000Y\+000000R000/);
  assert.ok(ipc.endsWith('999\n'));

  const bomLines = groupBomLines([
    { ref: 'R2', part: 'Resistor', slug: 'r', attrs: { value: '1k', footprint: '0603', mpn: 'A' } },
    { ref: 'R1', part: 'Resistor', slug: 'r', attrs: { value: '1k', footprint: '0603', mpn: 'A' } }
  ]);
  assert.equal(bomToCsv(bomLines), 'Designators,Qty,Value,Footprint,MPN,Manufacturer,LCSC,DigiKey,Mouser,Lifecycle,DNP\r\nR1 R2,2,1k,0603,A,,,,,,no\r\n');

  const cpl = cplToCsv(buildCplRecords([{ ref: 'R1', value: '1k', footprint: '0603', xMm: 1.5, yMm: 2.5, side: 'top' }]), CPL_PRESETS.ipc);
  assert.equal(cpl, 'RefDes,Value,Footprint,MidpointX,MidpointY,Rotation,Side,DNP\r\nR1,1k,0603,1.5,2.5,0,Top,no\r\n');

  const pdf = buildAssemblyDrawingPdf(
    { parts: [{ ref: 'R1', xMm: 10, yMm: 10, side: 'top', pin1: { xMm: 8, yMm: 10 } }], boardWidthMm: 20, boardHeightMm: 10, sides: ['top'], title: 'Golden' },
    { createdIso: '2026-01-01T00:00:00Z' }
  );
  assert.equal(sha256(pdf), GOLDEN_PDF_SHA256);
  assert.equal(sha256(pdf), sha256(buildAssemblyDrawingPdf(
    { parts: [{ ref: 'R1', xMm: 10, yMm: 10, side: 'top', pin1: { xMm: 8, yMm: 10 } }], boardWidthMm: 20, boardHeightMm: 10, sides: ['top'], title: 'Golden' },
    { createdIso: '2026-01-01T00:00:00Z' }
  )), 'PDF export is byte-deterministic');
});

const GOLDEN_PDF_SHA256 = '90d1445360b034869c1ce140a612ff73e2fe2d8aa847bd77719e3aa01df27e4b';

function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

/* ----------------------------- End-to-end (0450) ----------------------------- */

test('0450: headless end-to-end manufacturing pipeline for a multi-layer reference board', () => {
  const transform = { originXMm: 5, originYMm: 2, rotationDeg: 0 };
  const pads = [
    { ref: 'R1', pin: '1', net: 'VCC', xMm: 10, yMm: 10, holeMm: 0.8, shape: { kind: 'circle' as const, diameterMm: 1.4 } },
    { ref: 'R1', pin: '2', net: 'GND', xMm: 15, yMm: 10, holeMm: 0.8, shape: { kind: 'circle' as const, diameterMm: 1.4 } },
    { ref: 'U1', pin: '1', net: 'VCC', xMm: 25, yMm: 20, holeMm: 0.6, shape: { kind: 'rect' as const, widthMm: 1.2, heightMm: 0.8 } },
    { ref: 'U1', pin: '2', net: 'SDA', xMm: 30, yMm: 20, smd: true, shape: { kind: 'rect' as const, widthMm: 1.2, heightMm: 0.8 } }
  ];
  const mount = [{ xMm: 3, yMm: 3, diameterMm: 3.2 }, { xMm: 47, yMm: 27, diameterMm: 3.2 }];
  const via = [{ xMm: 20, yMm: 15, diameterMm: 0.3 }];

  const top = new GerberLayerBuilder({ title: 'F.Cu', fileFunction: 'Copper,L1,Top' }, transform);
  const bottom = new GerberLayerBuilder({ title: 'B.Cu', fileFunction: 'Copper,L2,Bot' }, transform);
  const outline = new GerberLayerBuilder({ title: 'Edge', fileFunction: 'Profile,NP' }, transform);
  for (const p of pads) {
    top.flash({ xMm: p.xMm, yMm: p.yMm }, p.shape, { object: [`C,${p.ref}`, `P,${p.pin}`] });
    bottom.flash({ xMm: p.xMm, yMm: p.yMm }, p.shape);
  }
  for (const v of via) { top.flash({ xMm: v.xMm, yMm: v.yMm }, { kind: 'circle', diameterMm: 0.6 }); }
  outline.region([{ xMm: 0, yMm: 0 }, { xMm: 50, yMm: 0 }, { xMm: 50, yMm: 30 }, { xMm: 0, yMm: 30 }]);
  const topText = top.finish();
  const bottomText = bottom.finish();
  const outlineText = outline.finish();
  assert.equal(parseGerberPreview(topText).errors.length, 0);

  const drill = buildExcellonSet(
    [
      ...pads.filter((p) => p.holeMm).map((p) => ({ xMm: p.xMm, yMm: p.yMm, diameterMm: p.holeMm as number })),
      ...via.map((v) => ({ xMm: v.xMm, yMm: v.yMm, diameterMm: v.diameterMm })),
      ...mount.map((m) => ({ xMm: m.xMm, yMm: m.yMm, diameterMm: m.diameterMm, plated: false }))
    ],
    [],
    { transform }
  );
  assert.equal(drill.pth.holeCount, pads.filter((p) => p.holeMm).length + via.length);
  assert.equal(drill.npth.holeCount, mount.length);

  const ipc = buildIpc356A(pads.map((p) => ({ ref: p.ref, pin: p.pin, net: p.net, xMm: p.xMm, yMm: p.yMm, ...(p.holeMm !== undefined ? { holeMm: p.holeMm } : {}), ...(p.smd !== undefined ? { smd: p.smd } : {}) })), { transform });
  assert.ok(ipc.padCount === pads.length && ipc.netCount === 3);

  const bom = groupBomLines([
    { ref: 'R1', part: 'Resistor', slug: 'r', attrs: { value: '10k', footprint: '0603', mpn: 'RC0603' } },
    { ref: 'U1', part: 'Sensor', slug: 'sensor', attrs: { value: 'BME280', footprint: 'LGA8', mpn: 'BME280' } }
  ]);
  const cpl = buildCplRecords([
    { ref: 'R1', value: '10k', footprint: '0603', xMm: 12.5, yMm: 10, side: 'top', pads: [{ xMm: 10, yMm: 10 }, { xMm: 15, yMm: 10 }] },
    { ref: 'U1', value: 'BME280', footprint: 'LGA8', xMm: 27.5, yMm: 20, side: 'top' }
  ]);

  const files = [
    { name: 'board-F_Cu.gtl', content: topText },
    { name: 'board-B_Cu.gbl', content: bottomText },
    { name: 'board-Edge_Cuts.gko', content: outlineText },
    { name: 'board-PTH.drl', content: drill.pth.content },
    { name: 'board-NPTH.drl', content: drill.npth.content },
    { name: 'board.ipc', content: ipc.content },
    { name: 'board-bom.csv', content: bomToCsv(bom) },
    { name: 'board-cpl.csv', content: cplToCsv(cpl, CPL_PRESETS.jlcpcb) }
  ];

  const verify = verifyExportPackage({
    files,
    drill: {
      drillPth: drill.pth.holeCount,
      drillNpth: drill.npth.holeCount,
      padHoles: pads.filter((p) => p.holeMm).length,
      viaHoles: via.length,
      mountingHoles: mount.length
    },
    netlist: { exportedNetCount: ipc.netCount, expectedNetCount: 3 }
  });
  assert.equal(verify.ok, true, verify.errors.join(' '));

  const buildPackage = () => buildManufacturingPackage({
    files,
    manifest: {
      revision: 'B',
      stackup,
      drc,
      files,
      toolVersion: '3.5.2'
    },
    verification: {
      drill: {
        drillPth: drill.pth.holeCount,
        drillNpth: drill.npth.holeCount,
        padHoles: pads.filter((p) => p.holeMm).length,
        viaHoles: via.length,
        mountingHoles: mount.length
      },
      netlist: { exportedNetCount: ipc.netCount, expectedNetCount: 3 }
    }
  }, 'reference-board');
  const pkg1 = buildPackage();
  const pkg2 = buildPackage();
  assert.equal(pkg1.verification?.ok, true, pkg1.verification?.errors.join(' '));
  assert.equal(artifactSha256(pkg1.zip), artifactSha256(pkg2.zip), 'identical builds yield identical ZIP hashes');
  assert.match(pkg1.zipName, /^reference-board\.zip$/);
  assert.equal(verifySha256Sums(pkg1.sums, files).ok, true);

  const zipEntries = readZipEntries(pkg1.zip);
  assert.ok(zipEntries.has('manifest.json'));
  assert.ok(zipEntries.has('FABRICATION-NOTES.md'));
  const manifest = JSON.parse(new TextDecoder().decode(zipEntries.get('manifest.json')));
  assert.equal(manifest.revision, 'B');
  assert.equal(manifest.files.length, files.length);
  assert.equal(manifest.stackup.copperLayers, 4);
  assert.equal(inspectZip(pkg1.zip).ok, true);
});

test('0997: release packages carry a verifiable schematic -> PCB -> firmware -> BOM traceability manifest', () => {
  const files = [
    { name: 'board-F_Cu.gtl', content: 'G04 top copper*' },
    { name: 'board-PTH.drl', content: 'M48\nMETRIC,TZ\nM30\n' }
  ];
  const schematic = { instances: [{ id: 'R1', slug: 'r', value: '10k' }], wires: [] };
  const pcb = { parts: [{ ref: 'R1', xMm: 10, yMm: 5 }], stackup: { copperLayers: 2 } };
  const bom = [{ refdes: 'R1', slug: 'resistor', quantity: 1, footprint: '0603' }];
  const firmware = new TextEncoder().encode('firmware-binary');
  const traceability = {
    version: '3.5.2',
    gitCommit: 'abc1234',
    schematic,
    pcb,
    firmware,
    bom,
    drill: files[1]?.content ?? '',
    createdAt: '2026-12-21T00:00:00Z',
    verifiedBy: 'Domain 20 hardening'
  };
  const input = {
    files,
    manifest: {
      revision: 'C',
      stackup: { copperLayers: 2, thicknessMm: 1.6, copperOz: 1 },
      drc: { status: 'pass' as const, errors: 0, warnings: 0 },
      files,
      toolVersion: '3.5.2'
    },
    traceability
  };
  const pkg = buildManufacturingPackage(input, 'traced-board');
  const again = buildManufacturingPackage(input, 'traced-board');
  assert.equal(artifactSha256(pkg.zip), artifactSha256(again.zip), 'traceability stays deterministic');
  assert.ok(pkg.traceabilityJson);
  assert.equal(pkg.traceabilityJson, again.traceabilityJson);

  const entries = readZipEntries(pkg.zip);
  const rawTrace = entries.get('traceability.json');
  assert.ok(rawTrace, 'traceability.json is in the ZIP');
  const parsed = parseTraceabilityManifest(new TextDecoder().decode(rawTrace));
  assert.equal(parsed.ok, true, parsed.ok ? '' : parsed.error);
  if (!parsed.ok) return;
  assert.equal(parsed.manifest.firmwareHash.length, 64);
  assert.equal(parsed.manifest.bomHash.length, 64);

  const verified = verifyTraceabilityManifest(parsed.manifest, { schematic, pcb, firmware, bom, drill: files[1]?.content ?? '' });
  assert.equal(verified.ok, true, verified.errors.join(' '));
  const tampered = verifyTraceabilityManifest(parsed.manifest, { schematic: { ...schematic, wires: [{ id: 'w1' }] }, pcb, firmware, bom });
  assert.equal(tampered.ok, false);
  assert.ok(tampered.errors.some((error) => /schematic mismatch/.test(error)));

  const manifest = JSON.parse(new TextDecoder().decode(entries.get('manifest.json')));
  assert.deepEqual(manifest.files.map((file: { name: string }) => file.name).sort(), ['board-F_Cu.gtl', 'board-PTH.drl', 'traceability.json']);

  const plain = buildManufacturingPackage({ files, manifest: input.manifest }, 'plain-board');
  assert.equal(plain.traceabilityJson, undefined);
  assert.equal(readZipEntries(plain.zip).has('traceability.json'), false);
});
