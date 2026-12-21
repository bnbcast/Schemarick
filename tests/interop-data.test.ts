import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ImportStagingArea,
  VendorExtBag,
  buildMergePreview,
  checkImportSize,
  createProgressReporter,
  decodeTextBytes,
  detectEncoding,
  detectLineEndings,
  encodeTextBytes,
  escapeCsvField,
  exportBomCsv,
  findUnencodableChars,
  formatByteSize,
  groupDroppedFiles,
  importBomTable,
  normalizeLineEndings,
  parseCsvTable,
  quarantineFootprints,
  resolveDuplicateNames,
  resolveSpiceIncludes,
  serializeVendorExt,
  sniffFileType,
  stripLocalPaths,
  validateFootprint
} from '../src/studio/interop-data.ts';
import {
  FORMAT_COMPATIBILITY_MATRIX,
  assessExportFidelity,
  buildProjectArchive,
  compatibilityFor,
  quarantine3dModelAssets,
  readProjectArchive,
  recordInteropTiming,
  renderCompatibilityMatrixMarkdown,
  timeInterop,
  validate3dModel,
  validateIndustrialExport
} from '../src/studio/interop-archive.ts';
import {
  createInteropWorkerClient,
  createInteropWorkerHandler,
  decodeWorkerMessage,
  encodeWorkerMessage,
  shouldUseImportWorker,
  spawnInteropParseWorker,
  type InteropWorkerHandle,
  type InteropWorkerRequest,
  type WorkerLike
} from '../src/studio/interop-worker.ts';
import { buildInteropParseHandlers } from '../src/studio/interop-parse.worker.ts';
import {
  MAX_SHARE_URL_CHARS,
  OVERSIZED_SHARE_URL_WARN_CHARS,
  decodeShareUrl,
  encodeShareUrl,
  extractShareCodeFromUrl,
  validateSharePayload
} from '../src/studio/share.ts';
import { clearLogs, getRecentLogs } from '../src/studio/diagnostics.ts';
import { inspectZip } from '../src/studio/interop-xml.ts';
import {
  SUPPORTED_CONVERSIONS,
  convertInterop,
  convertKicadToDxf,
  convertKicadToGerber,
  convertKicadToJson,
  runConvertCli,
  type ConvertCliIo
} from '../src/studio/interop-convert.ts';
import { parseDxfDocument } from '../src/studio/interop-dxf.ts';

const enc = new TextEncoder();

/* ------------------------------------------------------------------ *
 * Encodings, line endings, paths                                     *
 * ------------------------------------------------------------------ */

test('Encoding detection recognizes UTF-8/BOM, UTF-16 and legacy single-byte text', () => {
  assert.equal(detectEncoding(new Uint8Array([0xef, 0xbb, 0xbf, 0x41])).encoding, 'utf-8-bom');
  assert.equal(detectEncoding(new Uint8Array([0xff, 0xfe, 0x41, 0x00])).encoding, 'utf-16le');
  assert.equal(detectEncoding(new Uint8Array([0xfe, 0xff, 0x00, 0x41])).encoding, 'utf-16be');
  assert.equal(detectEncoding(enc.encode('µ')).encoding, 'utf-8');
  assert.equal(detectEncoding(new Uint8Array([0x80])).encoding, 'windows-1252');
  const ambiguous = detectEncoding(new Uint8Array([0xe9]));
  assert.equal(ambiguous.encoding, 'windows-1252');
  assert.ok(ambiguous.warnings.length > 0);
  assert.equal(detectEncoding(new Uint8Array([])).encoding, 'utf-8');
});

test('Legacy encodings decode and re-encode without losing characters', () => {
  const cp1252 = decodeTextBytes(new Uint8Array([0x80, 0xe9, 0xb0]));
  assert.equal(cp1252.text, '€é°');
  assert.equal(cp1252.encoding, 'windows-1252');
  const latin1 = decodeTextBytes(new Uint8Array([0x80]), 'latin-1');
  assert.equal(latin1.text, '\u0080');
  const text = '€µ°é';
  const bytes = encodeTextBytes(text, 'windows-1252');
  assert.equal(decodeTextBytes(bytes, 'windows-1252').text, text);
  const latinText = 'µ°é';
  assert.equal(decodeTextBytes(encodeTextBytes(latinText, 'latin-1'), 'latin-1').text, latinText);
  assert.deepEqual(findUnencodableChars('Ω', 'windows-1252'), ['Ω']);
  assert.deepEqual(findUnencodableChars('Ω', 'utf-8'), []);
  const utf16 = encodeTextBytes('Aµ', 'utf-16le');
  assert.equal(decodeTextBytes(utf16, 'utf-16le').text, 'Aµ');
  const bomText = 'hello';
  const bomBytes = encodeTextBytes(bomText, 'utf-8-bom');
  assert.equal(decodeTextBytes(bomBytes).text, bomText);
  assert.equal(decodeTextBytes(bomBytes).encoding, 'utf-8-bom');
});

test('Line endings are detected and normalized consistently', () => {
  const mixed = 'a\r\nb\nc\rd';
  const stats = detectLineEndings(mixed);
  assert.equal(stats.style, 'mixed');
  assert.equal(stats.crlf, 1);
  assert.equal(stats.lf, 1);
  assert.equal(stats.cr, 1);
  assert.equal(normalizeLineEndings(mixed), 'a\nb\nc\nd');
  assert.equal(normalizeLineEndings(mixed, '\r\n'), 'a\r\nb\r\nc\r\nd');
  assert.equal(detectLineEndings('no newline').style, 'none');
  assert.equal(detectLineEndings('a\nb\n').style, 'lf');
});

test('Local filesystem paths are stripped from imported text while URLs survive', () => {
  const input = 'win C:\\Users\\bob\\proj\\board.kicad_pcb posix /Users/bob/secret.txt quoted "C:\\Program Files\\KiCad\\x.txt" url https://example.com/a/b';
  const result = stripLocalPaths(input);
  assert.ok(!result.text.includes('bob'));
  assert.ok(result.text.includes('<local-path>'));
  assert.ok(result.text.includes('https://example.com/a/b'));
  assert.ok(result.stripped.length >= 3);
});

/* ------------------------------------------------------------------ *
 * Size limits, progress, CSV, BOM                                    *
 * ------------------------------------------------------------------ */

test('Import size limits produce clear guidance and streaming progress is clamped', () => {
  const ok = checkImportSize('kicad-pcb', 1024);
  assert.equal(ok.ok, true);
  assert.equal(ok.level, 'ok');
  const warn = checkImportSize('kicad-pcb', Math.floor(128 * 1024 * 1024 * 0.8));
  assert.equal(warn.level, 'warn');
  assert.ok(warn.guidance.includes('close to'));
  const tooBig = checkImportSize('kicad-pcb', 200 * 1024 * 1024);
  assert.equal(tooBig.ok, false);
  assert.equal(tooBig.level, 'error');
  assert.ok(tooBig.guidance.includes('exceeds'));
  assert.ok(tooBig.guidance.length > 40);
  assert.equal(formatByteSize(1536), '1.5 KiB');
  assert.equal(formatByteSize(2 * 1024 * 1024), '2.0 MiB');

  const reporter = createProgressReporter(100);
  assert.equal(reporter.report('parse', 50).percent, 50);
  assert.equal(reporter.report('parse', 200).percent, 100);
  assert.equal(reporter.report('done', -5).processed, 0);
  assert.equal(reporter.history.length, 3);
  assert.equal(reporter.last?.phase, 'done');
});

test('CSV parser handles quoting, embedded newlines and TSV delimiters', () => {
  const csv = 'Ref,Value,Note\nR1,"10k, 1%","line1\nline2"\nR2,4k7,"say ""hi"""\n';
  const table = parseCsvTable(csv);
  assert.deepEqual(table.headers, ['Ref', 'Value', 'Note']);
  assert.equal(table.rows.length, 2);
  assert.equal(table.rows[0]?.[1], '10k, 1%');
  assert.equal(table.rows[0]?.[2], 'line1\nline2');
  assert.equal(table.rows[1]?.[2], 'say "hi"');
  assert.equal(table.delimiter, ',');
  const tsv = parseCsvTable('a\tb\n1\t2\n');
  assert.equal(tsv.delimiter, '\t');
  assert.deepEqual(tsv.rows, [['1', '2']]);
  assert.ok(parseCsvTable('').errors.length > 0);
  assert.ok(parseCsvTable('a,"unterminated').errors.some((e) => /quoted field/.test(e)));
});

test('CSV export escaping round-trips commas, quotes and newlines', () => {
  assert.equal(escapeCsvField('plain'), 'plain');
  assert.equal(escapeCsvField('a,b'), '"a,b"');
  assert.equal(escapeCsvField('a"b'), '"a""b"');
  assert.equal(escapeCsvField('a\nb'), '"a\nb"');
  const exported = exportBomCsv([{ refs: ['R1', 'R2'], value: '10k, 1%', footprint: 'a"b', qty: 2 }]);
  const parsed = parseCsvTable(exported);
  assert.deepEqual(parsed.headers, ['Refs', 'Value', 'Footprint', 'Qty', 'MPN', 'Manufacturer']);
  assert.equal(parsed.rows[0]?.[0], 'R1 R2');
  assert.equal(parsed.rows[0]?.[1], '10k, 1%');
  assert.equal(parsed.rows[0]?.[2], 'a"b');
});

test('BOM import fuzzily maps columns, expands reference ranges and validates rows', () => {
  const bom = 'Designator,Comment,Package,Quantity,Manufacturer Part Number,Mfr\nR1-R3,10k,0603,3,RC0603,Stackpole\nC1,100nF,0603,1,CC0603,TDK\nR2,10k,0603,1,RC0603,Stackpole\n';
  const preview = importBomTable(bom);
  assert.equal(preview.mapping.refs, 'Designator');
  assert.equal(preview.mapping.value, 'Comment');
  assert.equal(preview.mapping.footprint, 'Package');
  assert.equal(preview.mapping.qty, 'Quantity');
  assert.equal(preview.mapping.mpn, 'Manufacturer Part Number');
  assert.equal(preview.mapping.manufacturer, 'Mfr');
  assert.deepEqual(preview.rows[0]?.refs, ['R1', 'R2', 'R3']);
  assert.equal(preview.rows[0]?.errors.length, 0);
  assert.equal(preview.rows[2]?.errors.length, 1);
  assert.deepEqual(preview.stats.duplicateRefs, ['R2']);
  assert.equal(preview.stats.invalid, 1);
  assert.equal(preview.ok, false);
  const noRefs = importBomTable('Value,Qty\n10k,1\n');
  assert.ok(noRefs.errors.some((e) => /reference/.test(e)));
  assert.equal(noRefs.ok, false);
  const good = importBomTable('Ref,Value,Qty\nR1,10k,1\n');
  assert.equal(good.ok, true);
  // BOM-prefixed UTF-8 input is decoded before import.
  const bomBytes = enc.encode('\uFEFFRef,Value\nR1,10k\n');
  const decoded = decodeTextBytes(bomBytes);
  assert.equal(importBomTable(decoded.text).rows[0]?.refs[0], 'R1');
});

/* ------------------------------------------------------------------ *
 * SPICE include resolution                                          *
 * ------------------------------------------------------------------ */

function normalizeSegments(path: string): string {
  const parts: string[] = [];
  for (const seg of path.replace(/\\/g, '/').toLowerCase().split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.' && seg !== '') parts.push(seg);
  }
  return parts.join('/');
}

function makeSpiceReader(files: Record<string, string>): (path: string, from: string) => string | null {
  const normalized = new Map(Object.entries(files).map(([k, v]) => [normalizeSegments(k), v]));
  return (path, from) => {
    const fromDir = normalizeSegments(from).includes('/') ? normalizeSegments(from).slice(0, normalizeSegments(from).lastIndexOf('/') + 1) : '';
    return normalized.get(normalizeSegments(fromDir + path)) ?? normalized.get(normalizeSegments(path)) ?? null;
  };
}

test('SPICE includes are inlined with cycle, depth, line and size limits', () => {
  const files = {
    'sub/a.lib': '.subckt A 1 2\nR1 1 2 1k\n.ends A\n',
    'sub/b.cir': '.include a.lib\n',
    'cycle-a.cir': '.include cycle-b.cir\n',
    'cycle-b.cir': '.include cycle-a.cir\n',
    'deep0.cir': '.include deep1.cir\n',
    'deep1.cir': '.include deep2.cir\n',
    'deep2.cir': '.include deep3.cir\n',
    'deep3.cir': '.include deep4.cir\n',
    'deep4.cir': 'R1 1 2 1k\n',
    'huge.cir': Array.from({ length: 200 }, (_, i) => `R${i} 1 2 1k`).join('\n'),
    'self.cir': '.include self.cir\n',
    'sections.lib': '.lib FAST\nR1 1 2 1k\n.endl\n.lib SLOW\nR2 1 2 2k\n.endl\n'
  };
  const reader = makeSpiceReader(files);

  const main = resolveSpiceIncludes('.title demo\n.include "sub/b.cir"\nR9 1 2 10k\n.end\n', reader, {}, 'main.cir');
  assert.deepEqual(main.errors, []);
  assert.ok(main.lines.some((l) => l.includes('.subckt A')));
  assert.ok(main.lines.some((l) => l.includes('R9 1 2 10k')));
  assert.ok(main.files.some((f) => f.path === 'sub/b.cir'));

  const cycle = resolveSpiceIncludes('.include cycle-a.cir\n', reader, {}, 'main.cir');
  assert.ok(cycle.errors.some((e) => /Recursive SPICE include/.test(e)));
  assert.equal(cycle.truncated, true);

  const depth = resolveSpiceIncludes('.include deep0.cir\n', reader, { maxDepth: 3 }, 'main.cir');
  assert.ok(depth.errors.some((e) => /depth/.test(e)));

  const lines = resolveSpiceIncludes('.include huge.cir\n', reader, { maxLines: 10 }, 'main.cir');
  assert.equal(lines.truncated, true);
  assert.ok(lines.errors.some((e) => /line limit/.test(e)));
  assert.ok(lines.lines.length <= 14);

  const missing = resolveSpiceIncludes('.include nope.cir\n', reader, {}, 'main.cir');
  assert.ok(missing.errors.some((e) => /could not be read/.test(e)));

  const section = resolveSpiceIncludes('.lib sections.lib FAST\n', reader, {}, 'main.cir');
  assert.ok(section.lines.some((l) => l.includes('R1 1 2 1k')));
  assert.ok(!section.lines.some((l) => l.includes('R2 1 2 2k')));

  const self = resolveSpiceIncludes('.include self.cir\n', reader, {}, 'main.cir');
  assert.ok(self.errors.some((e) => /Recursive/.test(e)));

  const crlf = resolveSpiceIncludes('.include "sub/a.lib"\r\n', makeSpiceReader({ 'sub/a.lib': 'R1 1 2 1k\r\n' }), {}, 'main.cir');
  assert.ok(crlf.lines.every((l) => !l.includes('\r')));
});

/* ------------------------------------------------------------------ *
 * Magic bytes, staging, merge, duplicates, footprints, vendorExt     *
 * ------------------------------------------------------------------ */

test('MIME/magic sniffing validates real content against the extension', () => {
  const kicad = sniffFileType(enc.encode('(kicad_pcb (version 20240108))'), 'board.kicad_pcb');
  assert.equal(kicad.kind, 'kicad-pcb');
  assert.equal(kicad.extensionMatches, true);
  assert.equal(kicad.mime, 'application/x-kicad-pcb');
  assert.equal(sniffFileType(enc.encode('%FSLAX46Y46*%\n%MOMM*%'), 'top.gtl').kind, 'gerber');
  assert.equal(sniffFileType(enc.encode('M48\nMETRIC\nT1C0.8\n%\nM30'), 'board.drl').kind, 'excellon');
  assert.equal(sniffFileType(enc.encode('0\nSECTION\n2\nENTITIES'), 'x.dxf').kind, 'dxf');
  assert.equal(sniffFileType(enc.encode('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'x.svg').kind, 'svg');
  assert.equal(sniffFileType(enc.encode('{"a":1}'), 'x.json').kind, 'json');
  assert.equal(sniffFileType(enc.encode('ISO-10303-21;'), 'm.step').kind, 'step');
  assert.equal(sniffFileType(new Uint8Array([0x67, 0x6c, 0x54, 0x46, 2, 0, 0, 0]), 'm.glb').kind, 'glb');
  assert.equal(sniffFileType(new Uint8Array(0), 'empty.bin').kind, 'empty');
  const mismatch = sniffFileType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]), 'fake.kicad_pcb');
  assert.equal(mismatch.kind, 'binary');
  assert.equal(mismatch.extensionMatches, false);
  assert.ok(mismatch.warnings.length > 0);
});

test('Staged imports only reach the project after validation and commit', () => {
  const staging = new ImportStagingArea();
  const target = { data: 'original', merge(value: unknown) { this.data = String(value); } };
  const failed = staging.stage('C:\\Users\\bob\\broken.kicad_pcb', 'kicad', 10, () => { throw new Error('parse fail'); });
  assert.equal(failed.status, 'failed');
  assert.equal(failed.name, 'broken.kicad_pcb');
  assert.ok(failed.warnings.some((w) => /local filesystem path/.test(w)));
  assert.equal(target.data, 'original');
  const good = staging.stage('good', 'kicad', 10, () => 'parsed');
  assert.equal(staging.commit(good.id, target).committed, false);
  assert.equal(target.data, 'original');
  assert.equal(staging.validate(good.id, () => ['nope']).ok, false);
  assert.equal(staging.commit(good.id, target).committed, false);
  const good2 = staging.stage('good2', 'kicad', 10, () => 'parsed2');
  assert.equal(staging.validate(good2.id, () => []).ok, true);
  const committed = staging.commit(good2.id, target);
  assert.equal(committed.committed, true);
  assert.equal(target.data, 'parsed2');
  assert.equal(staging.discard(good.id), true);
  assert.equal(staging.list().length, 3);
  assert.equal(staging.get('nope'), null);
});

test('Merge preview lists added, removed and changed entities before merging', () => {
  const preview = buildMergePreview({ A: '1', B: '2' }, { B: '3', C: '4' });
  assert.deepEqual(preview.added, ['C']);
  assert.deepEqual(preview.removed, ['A']);
  assert.deepEqual(preview.changed, [{ key: 'B', before: '2', after: '3' }]);
  assert.equal(preview.unchanged, 0);
  assert.equal(preview.hasChanges, true);
  assert.match(preview.summary, /1 added, 1 removed, 1 changed/);
  assert.equal(buildMergePreview({ A: '1' }, { A: '1' }).hasChanges, false);

  // A staged sub-circuit can be previewed against the open project before commit.
  const staging = new ImportStagingArea();
  const current = { R1: '10k', R2: '1k' };
  const staged = staging.stage('sub-circuit', 'schematic', 32, () => ({ R2: '2k', R3: '100nF' }));
  const mergePreview = staging.previewMerge(staged.id, current);
  assert.equal(mergePreview.ok, true);
  assert.deepEqual(mergePreview.preview?.added, ['R3']);
  assert.deepEqual(mergePreview.preview?.removed, ['R1']);
  assert.deepEqual(mergePreview.preview?.changed, [{ key: 'R2', before: '1k', after: '2k' }]);
  assert.deepEqual(current, { R1: '10k', R2: '1k' }, 'preview never mutates the open project');
  assert.equal(staging.get(staged.id)?.status, 'staged');
  assert.equal(staging.previewMerge('missing', current).ok, false);
  const notObject = staging.stage('bad', 'schematic', 1, () => 'text');
  assert.equal(staging.previewMerge(notObject.id, current).ok, false);
  staging.discard(staged.id);
  assert.equal(staging.previewMerge(staged.id, current).ok, false);
});

test('Duplicate names resolve with rename, skip and overwrite policies', () => {
  const rename = resolveDuplicateNames(['R'], ['R', 'R', 'S']);
  assert.deepEqual(rename.renamed.map((r) => r.to), ['R__2', 'R__3']);
  assert.deepEqual(rename.skipped, []);
  const skip = resolveDuplicateNames(['R'], ['R', 'S'], 'skip');
  assert.deepEqual(skip.skipped, ['R']);
  assert.equal(skip.accepted.find((a) => a.original === 'S')?.action, 'add');
  const overwrite = resolveDuplicateNames(['R'], ['R'], 'overwrite');
  assert.deepEqual(overwrite.overwritten, ['R']);
  const caseInsensitive = resolveDuplicateNames(['abc'], ['ABC'], 'rename', { caseSensitive: false });
  assert.equal(caseInsensitive.renamed.length, 1);
});

test('Imported footprints are validated for pad shapes, drills and courtyards, then quarantined', () => {
  const good = {
    name: 'R_0603',
    pads: [
      { number: '1', shape: 'roundrect', widthMm: 0.8, heightMm: 0.9, xMm: -0.8, yMm: 0 },
      { number: '2', shape: 'roundrect', widthMm: 0.8, heightMm: 0.9, xMm: 0.8, yMm: 0 }
    ],
    courtyard: { xMm: -1.5, yMm: -1, widthMm: 3, heightMm: 2 }
  };
  assert.equal(validateFootprint(good).ok, true);
  const bigDrill = validateFootprint({ ...good, name: 'bad-drill', pads: [{ number: '1', shape: 'circle', widthMm: 0.8, heightMm: 0.8, drillMm: 0.9, xMm: 0, yMm: 0 }] });
  assert.equal(bigDrill.ok, false);
  assert.ok(bigDrill.errors.some((e) => /not smaller than the pad/.test(e)));
  const thinRing = validateFootprint({ ...good, name: 'thin-ring', pads: [{ number: '1', shape: 'circle', widthMm: 0.8, heightMm: 0.8, drillMm: 0.75, xMm: 0, yMm: 0 }] });
  assert.ok(thinRing.errors.some((e) => /annular ring/.test(e)));
  const outside = validateFootprint({ ...good, name: 'outside', pads: [{ number: '1', shape: 'rect', widthMm: 1, heightMm: 1, xMm: 10, yMm: 10 }] });
  assert.ok(outside.errors.some((e) => /outside the courtyard/.test(e)));
  const noCourtyard = validateFootprint({ ...good, name: 'no-yard', courtyard: null });
  assert.equal(noCourtyard.ok, true);
  assert.ok(noCourtyard.warnings.some((w) => /no courtyard/.test(w)));
  const empty = validateFootprint({ name: '', pads: [] });
  assert.equal(empty.ok, false);
  assert.ok(empty.errors.some((e) => /no name/.test(e)));
  assert.ok(empty.errors.some((e) => /no pads/.test(e)));
  const quarantine = quarantineFootprints([good, { ...good, name: 'bad', pads: [{ number: '', shape: 'weird', widthMm: -1, heightMm: 0 }] }]);
  assert.deepEqual(quarantine.summary, { accepted: 1, quarantined: 1 });
  assert.equal(quarantine.quarantined[0]?.name, 'bad');
});

test('vendorExt bags preserve unmapped vendor metadata losslessly with a size cap', () => {
  const bag = new VendorExtBag().add({ format: 'kicad', key: 'vendor_field', payload: { a: 1, b: [2, 3] } });
  bag.merge([{ format: 'eagle', key: 'attribute', payload: 'x' }]);
  const record = bag.toRecord();
  assert.deepEqual(record['kicad:vendor_field'], [{ a: 1, b: [2, 3] }]);
  const restored = VendorExtBag.fromRecord(record, 'kicad');
  assert.deepEqual(restored.list().map((e) => e.payload), [{ a: 1, b: [2, 3] }, 'x']);
  assert.equal(restored.get('eagle', 'attribute').length, 1);
  const capped = serializeVendorExt(new VendorExtBag().add({ format: 'x', key: 'y', payload: 'z'.repeat(1000) }), 100);
  assert.equal(capped.truncated, true);
  assert.ok(capped.errors.length > 0);
  assert.throws(() => bag.add({ format: '', key: 'x', payload: 1 }));
});

test('Multi-file drops group into Gerber sets, KiCad projects and sketches', () => {
  const files = [
    { name: 'kicad/board.kicad_pcb', bytes: enc.encode('(kicad_pcb (version 1))') },
    { name: 'kicad/board.kicad_sch', bytes: enc.encode('(kicad_sch (version 1))') },
    { name: 'fab/top.gtl', bytes: enc.encode('%FSLAX46Y46*%\n%MOMM*%') },
    { name: 'fab/bottom.gbl', bytes: enc.encode('%FSLAX46Y46*%\n%MOMM*%') },
    { name: 'Blink/Blink.ino', bytes: enc.encode('void setup(){}') },
    { name: 'Blink/Blink.h', bytes: enc.encode('#pragma once') },
    { name: '资料 空格/板 子.gbr', bytes: enc.encode('%FSLAX46Y46*%\n%MOMM*%') }
  ];
  const result = groupDroppedFiles(files);
  assert.deepEqual(result.errors, []);
  const ids = result.groups.map((g) => g.id);
  assert.ok(ids.includes('kicad-project:kicad'));
  assert.ok(ids.includes('gerber-set:fab'));
  assert.ok(ids.includes('arduino-sketch:Blink'));
  assert.ok(ids.includes('gerber-set:资料 空格'));
  const fab = result.groups.find((g) => g.id === 'gerber-set:fab')!;
  assert.equal(fab.files.length, 2);
  assert.deepEqual(fab.files.map((f) => f.relativePath), ['fab/bottom.gbl', 'fab/top.gtl']);
  const withDuplicate = groupDroppedFiles([...files, { name: 'Blink/Blink.h', bytes: enc.encode('duplicate') }]);
  assert.ok(withDuplicate.warnings.some((w) => /Duplicate dropped path/.test(w)));
  assert.deepEqual(groupDroppedFiles([]).errors.length, 1);
});

/* ------------------------------------------------------------------ *
 * Archives, 3D quarantine, matrix, fidelity, industrial, timings     *
 * ------------------------------------------------------------------ */

test('Project archives bundle project, parts, assets and manifest with Unicode names', () => {
  const built = buildProjectArchive({
    project: { name: 'Demo', version: '1.2.3', data: { board: 'x', path: 'C:\\Users\\bob\\proj\\secret.kicad_pcb' } },
    customParts: [{ name: 'My Part', data: { value: 1 } }],
    assets: [{ name: '资料/logo 图.png', content: new Uint8Array([1, 2, 3]) }],
    createdAt: '2024-01-01T00:00:00.000Z',
    appVersion: '3.5.2'
  });
  assert.deepEqual(built.errors, []);
  assert.ok(built.warnings.some((w) => /local filesystem path/.test(w)));
  assert.equal(built.manifest?.counts.parts, 1);
  assert.equal(built.manifest?.counts.assets, 1);
  assert.ok(built.entryNames.includes('project.json'));
  assert.ok(built.entryNames.includes('manifest.json'));
  assert.ok(built.entryNames.includes('parts/My Part.json'));
  assert.ok(built.entryNames.includes('assets/资料/logo 图.png'));
  assert.equal(inspectZip(built.zip).ok, true);
  const read = readProjectArchive(built.zip);
  assert.deepEqual(read.errors, []);
  assert.equal(read.manifest?.schema, 'schemarick-archive');
  assert.deepEqual((read.project as { name: string }).name, 'Demo');
  assert.deepEqual(read.parts['My Part.json'], { value: 1 });
  assert.deepEqual([...(read.assets['资料/logo 图.png'] ?? [])], [1, 2, 3]);
  assert.ok(!JSON.stringify(read.project).includes('bob'));

  const circular: Record<string, unknown> = {};
  circular.self = circular;
  const failed = buildProjectArchive({ project: { name: 'bad', data: circular } });
  assert.equal(failed.zip.length, 0);
  assert.ok(failed.errors.length > 0);
  assert.equal(failed.manifest, null);
  assert.ok(readProjectArchive(new Uint8Array([1, 2, 3])).errors.length > 0);
});

test('3D models are structurally validated and quarantined instead of crashing', () => {
  const validObj = validate3dModel('part.obj', enc.encode('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n'));
  assert.equal(validObj.ok, true);
  assert.equal(validObj.format, 'obj');
  assert.equal(validObj.stats.vertices, 3);
  const badFace = validate3dModel('part.obj', enc.encode('v 0 0 0\nf 1 2 3\n'));
  assert.equal(badFace.quarantined, true);
  assert.ok(badFace.errors.some((e) => /missing vertex/.test(e)));
  const validGltf = validate3dModel('part.gltf', enc.encode(JSON.stringify({ asset: { version: '2.0' }, meshes: [{}], nodes: [{}] })));
  assert.equal(validGltf.ok, true);
  assert.equal(validGltf.stats.meshes, 1);
  const badGltf = validate3dModel('part.gltf', enc.encode('{bad json'));
  assert.equal(badGltf.quarantined, true);
  const json = enc.encode(JSON.stringify({ asset: { version: '2.0' }, meshes: [] }));
  const jsonPadded = new Uint8Array(Math.ceil(json.length / 4) * 4);
  jsonPadded.set(json);
  for (let i = json.length; i < jsonPadded.length; i++) jsonPadded[i] = 0x20;
  const glb = new Uint8Array(12 + 8 + jsonPadded.length);
  const view = new DataView(glb.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, glb.length, true);
  view.setUint32(12, jsonPadded.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  glb.set(jsonPadded, 20);
  const validGlb = validate3dModel('part.glb', glb);
  assert.equal(validGlb.ok, true, validGlb.errors.join('; '));
  const badGlb = validate3dModel('part.glb', glb.subarray(0, glb.length - 4));
  assert.equal(badGlb.quarantined, true);
  const step = validate3dModel('part.step', enc.encode('ISO-10303-21;\nHEADER;\nENDSEC;\nDATA;\n#1=DUMMY();\nENDSEC;\nEND-ISO-10303-21;'));
  assert.equal(step.ok, true);
  const truncatedStep = validate3dModel('part.step', enc.encode('ISO-10303-21;\nDATA;\n#1=DUMMY();'));
  assert.ok(truncatedStep.errors.length > 0);
  assert.equal(validate3dModel('empty.obj', new Uint8Array()).quarantined, true);
  assert.equal(validate3dModel('unknown.xyz', enc.encode('hello')).quarantined, true);
});

test('Custom 3D models are quarantined in batches before reaching the viewer (0499)', () => {
  const batch = quarantine3dModelAssets([
    { name: 'good.obj', bytes: enc.encode('v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n') },
    { name: 'bad.gltf', bytes: enc.encode('{bad json') },
    { name: 'empty.step', bytes: new Uint8Array() },
    { name: 'huge.obj', bytes: enc.encode('v 0 0 0\nf 1 2 3\n') }
  ]);
  assert.equal(batch.accepted.length, 1);
  assert.equal(batch.accepted[0]?.name, 'good.obj');
  assert.equal(batch.accepted[0]?.format, 'obj');
  assert.equal(batch.quarantined.length, 3);
  assert.deepEqual(batch.quarantined.map((q) => q.name), ['bad.gltf', 'empty.step', 'huge.obj']);
  assert.ok(batch.quarantined.every((q) => q.errors.length > 0));
  assert.equal(batch.quarantined[2]?.errors[0]?.includes('missing vertex'), true);
  assert.deepEqual(quarantine3dModelAssets([]).quarantined, []);
  // The 3D viewport must actually route custom models through the quarantine.
  const viewer = readFileSync(join(process.cwd(), 'src', 'studio', 'PcbPhotoAnd3DView.tsx'), 'utf8');
  assert.match(viewer, /quarantine3dModelAssets/);
  assert.match(viewer, /pcb-3d-model-quarantine/);
});

test('Format compatibility matrix is complete, queryable and renders Markdown', () => {
  const ids = new Set<string>();
  for (const entry of FORMAT_COMPATIBILITY_MATRIX) {
    assert.ok(!ids.has(entry.id), `duplicate matrix id ${entry.id}`);
    ids.add(entry.id);
    assert.ok(entry.extensions.length > 0);
    assert.ok(entry.supported.length > 0);
  }
  assert.equal(compatibilityFor('kicad_pcb')?.id, 'kicad-pcb');
  assert.equal(compatibilityFor('gtl')?.id, 'gerber');
  assert.equal(compatibilityFor('fzz')?.id, 'fritzing-fzz');
  assert.equal(compatibilityFor('nope'), null);
  const markdown = renderCompatibilityMatrixMarkdown();
  assert.ok(markdown.startsWith('| Format |'));
  for (const entry of FORMAT_COMPATIBILITY_MATRIX) assert.ok(markdown.includes(entry.format));
});

test('Lossy export warnings fire for features a target cannot represent', () => {
  const features = { blindVias: true, designRules: 3, customProperties: 5, boardOutline: true, drillFiles: true, layers: 4 };
  const gerber = assessExportFidelity('gerber', features);
  assert.equal(gerber.lossy, true);
  const codes = gerber.warnings.map((w) => w.feature);
  assert.ok(codes.includes('blind-vias'));
  assert.ok(codes.includes('design-rules'));
  assert.ok(codes.includes('custom-properties'));
  const kicad = assessExportFidelity('kicad', features);
  assert.equal(kicad.lossy, false);
  const dxf = assessExportFidelity('dxf', { netClasses: 2 });
  assert.ok(dxf.warnings.some((w) => w.feature === 'net-classes'));
  const empty = assessExportFidelity('vcd', {});
  assert.ok(empty.warnings.some((w) => w.severity === 'info'));
});

test('IPC-2581 / ODB++ roadmap hooks validate tier-1 EMS inputs', () => {
  const complete = { boardName: 'Board', revision: 'A', layers: 4, stackup: true, netlistCount: 10, drill: true, bom: true, testPoints: 5, impedanceControlled: true, panelization: true };
  for (const format of ['ipc2581', 'odbpp'] as const) {
    const result = validateIndustrialExport(format, complete);
    assert.equal(result.ok, true);
    assert.equal(result.tier1Ready, true);
    assert.ok(result.roadmap.length > 0);
  }
  const incomplete = validateIndustrialExport('ipc2581', { boardName: '', revision: '', layers: 0, stackup: false, netlistCount: 0, drill: false, bom: false, testPoints: 0, impedanceControlled: false, panelization: false });
  assert.equal(incomplete.ok, false);
  assert.ok(incomplete.errors.length >= 5);
  assert.ok(incomplete.warnings.length >= 2);
});

test('Interop timings and parser warnings are logged into diagnostics', () => {
  clearLogs();
  const record = recordInteropTiming({ operation: 'import', format: 'kicad-pcb', file: 'C:\\Users\\bob\\board.kicad_pcb', durationMs: 12.345, bytes: 2048, warnings: ['pad 1 has no drill'] });
  assert.equal(record.logged, true);
  assert.equal(record.level, 'WARN');
  assert.match(record.summary, /12\.35 ms/);
  const logs = getRecentLogs(50);
  assert.ok(logs.some((l) => l.module === 'interop.kicad-pcb' && /12\.35 ms/.test(l.message)));
  assert.ok(logs.some((l) => l.module === 'interop.parser' && /pad 1/.test(l.message)));
  assert.ok(logs.every((l) => !l.message.includes('bob')));
  const timed = timeInterop('import', 'dxf', 'a.dxf', () => 42);
  assert.equal(timed.value, 42);
  assert.equal(timed.record.logged, true);
  assert.throws(() => timeInterop('import', 'dxf', 'a.dxf', () => { throw new Error('boom'); }));
  assert.ok(getRecentLogs(50).some((l) => l.level === 'ERROR' && /boom/.test(l.message)));
});

/* ------------------------------------------------------------------ *
 * Worker protocol                                                   *
 * ------------------------------------------------------------------ */

test('Worker protocol dispatches tasks, captures errors and gates heavy imports', () => {
  const handle = createInteropWorkerHandler({
    echo: (payload) => payload,
    fail: () => { throw new Error('boom'); }
  });
  const echo = handle.handle({ id: 1, kind: 'echo', payload: { a: 1 } });
  assert.equal(echo.ok, true);
  assert.deepEqual(echo.result, { a: 1 });
  assert.equal(handle.handle({ id: 2, kind: 'nope' }).ok, false);
  const failed = handle.handle({ id: 3, kind: 'fail' });
  assert.equal(failed.ok, false);
  assert.equal(failed.error, 'boom');
  assert.equal(handle.handled(), 3);
  assert.equal(shouldUseImportWorker(1024), false);
  assert.equal(shouldUseImportWorker(64 * 1024 * 1024), true);
  const encoded = encodeWorkerMessage({ id: 1, kind: 'parse', payload: [1, 2] });
  assert.deepEqual(encoded.errors, []);
  const decoded = decodeWorkerMessage(encoded.json);
  assert.deepEqual(decoded.errors, []);
  assert.equal((decoded.message as { id: number }).id, 1);
  assert.ok(decodeWorkerMessage('not json').errors.length > 0);
  assert.ok(decodeWorkerMessage('{"id":1}').errors.length > 0);
  assert.ok(encodeWorkerMessage({ id: 1, kind: 'x' }, 5).errors.length > 0);
});

/** In-memory Worker double: dispatches posts synchronously through the real handler table. */
class FakeWorker implements WorkerLike {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  readonly posted: InteropWorkerRequest[] = [];
  terminated = false;
  private readonly handle: InteropWorkerHandle;
  constructor(handle: InteropWorkerHandle) { this.handle = handle; }
  postMessage(message: unknown): void {
    const request = message as InteropWorkerRequest;
    this.posted.push(request);
    const response = this.handle.handle(request);
    queueMicrotask(() => this.onmessage?.({ data: response }));
  }
  terminate(): void { this.terminated = true; }
}

test('Heavy interop parsing is routed to the worker and light payloads stay in-process (0493)', async () => {
  const handlers = buildInteropParseHandlers();
  const fake = new FakeWorker(createInteropWorkerHandler(handlers));
  const client = createInteropWorkerClient({ spawn: () => fake, fallbackHandlers: handlers, timeoutMs: 5000 });
  const board = '(kicad_pcb (version 20240108) (generator pcbnew) (net 0 "") (net 1 "GND") (gr_line (start 0 0) (end 10 0) (layer "Edge.Cuts")))';
  const heavy = await client.run('kicad', { text: board, name: 'board.kicad_pcb' }, 50 * 1024 * 1024);
  assert.equal(heavy.ok, true);
  assert.equal((heavy.result as { kind: string }).kind, 'pcb');
  assert.equal(fake.posted.length, 1, '50 MB import goes through the worker');
  const light = await client.run('kicad', { text: board }, 1024);
  assert.equal(light.ok, true);
  assert.equal(fake.posted.length, 1, 'small imports do not pay worker overhead');
  const dxf = await client.run('dxf', { text: '0\nSECTION\n2\nENTITIES\n0\nEOF\n' }, 8 * 1024 * 1024);
  assert.equal(dxf.ok, true);
  assert.equal(fake.posted.length, 2);
  const unknown = await client.run('nope', {}, 1024);
  assert.equal(unknown.ok, false);
  client.dispose();
  assert.equal(fake.terminated, true);
  assert.equal((await client.run('kicad', { text: board }, 1024)).ok, true, 'fallback still works after dispose');

  const silent: WorkerLike = { onmessage: null, postMessage: () => {}, terminate: () => {} };
  const timeoutClient = createInteropWorkerClient({ spawn: () => silent, fallbackHandlers: handlers, timeoutMs: 10 });
  const timedOut = await timeoutClient.run('kicad', { text: board }, 50 * 1024 * 1024);
  assert.equal(timedOut.ok, false);
  assert.match(timedOut.error ?? '', /timed out/);
  timeoutClient.dispose();

  const noWorker = createInteropWorkerClient({ spawn: () => null, fallbackHandlers: handlers });
  const fallback = await noWorker.run('kicad', { text: board }, 64 * 1024 * 1024);
  assert.equal(fallback.ok, true, 'without a Worker the same handler runs in-process');
  noWorker.dispose();

  // Node has no global Worker, so spawning must safely return null.
  assert.equal(spawnInteropParseWorker(), null);
});

/* ------------------------------------------------------------------ *
 * Share URL bounds and schema                                       *
 * ------------------------------------------------------------------ */

function incompressibleString(length: number): string {
  let state = 0x12345678;
  let out = '';
  const alphabet = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let i = 0; i < length; i++) {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5; state >>>= 0;
    out += alphabet[state % alphabet.length];
  }
  return out;
}

test('Share URLs are bounded, schema-validated and warn when oversized', async () => {
  assert.equal(validateSharePayload({ a: [1, 'x', { b: true }] }).ok, true);
  let deep: unknown = 1;
  for (let i = 0; i < 40; i++) deep = { nested: deep };
  assert.ok(validateSharePayload(deep).errors.some((e) => /nesting/.test(e)));
  assert.ok(validateSharePayload({ big: 'x'.repeat(3_000_000) }).errors.some((e) => /string/.test(e)));
  assert.ok(validateSharePayload(JSON.parse('{"__proto__":{"x":1},"safe":1}')).errors.some((e) => /unsafe key/.test(e)));
  assert.ok(validateSharePayload(undefined).errors.length > 0);

  assert.deepEqual(extractShareCodeFromUrl('https://x/#share=S1.abc'), { code: 'S1.abc', source: 'hash' });
  assert.deepEqual(extractShareCodeFromUrl('https://x/?s=abc12345'), { code: 'abc12345', source: 'query' });
  assert.deepEqual(extractShareCodeFromUrl('S0.xyz'), { code: 'S0.xyz', source: 'raw' });
  assert.equal(extractShareCodeFromUrl('https://x/'), null);

  const payload = { version: 1, name: 'demo', parts: [{ id: 'R1', value: '10k' }] };
  const encoded = await encodeShareUrl(payload, 'https://schemarick.app/');
  assert.deepEqual(encoded.errors, []);
  assert.ok(encoded.url.includes('#share='));
  const decoded = await decodeShareUrl(encoded.url);
  assert.equal(decoded.ok, true, decoded.errors.join('; '));
  assert.deepEqual(decoded.payload, payload);

  assert.equal((await decodeShareUrl('')).ok, false);
  assert.equal((await decodeShareUrl('https://x/')).ok, false);
  assert.equal((await decodeShareUrl('https://x/#share=!!!not-base64!!!')).ok, false);
  assert.ok((await decodeShareUrl('https://x/#share=' + 'A'.repeat(MAX_SHARE_URL_CHARS))).errors.some((e) => /exceeding/.test(e)));

  const bigPayload = { blob: incompressibleString(OVERSIZED_SHARE_URL_WARN_CHARS + 20_000) };
  const bigUrl = await encodeShareUrl(bigPayload);
  assert.ok(bigUrl.url.length > OVERSIZED_SHARE_URL_WARN_CHARS);
  const bigDecoded = await decodeShareUrl(bigUrl.url);
  assert.equal(bigDecoded.ok, true);
  assert.ok(bigDecoded.warnings.some((w) => /long URLs/.test(w)));
});

/* ------------------------------------------------------------------ *
 * Conversion engine + CLI                                           *
 * ------------------------------------------------------------------ */

const BOARD = `(kicad_pcb (version 20240108) (generator pcbnew)
  (gr_line (start 0 0) (end 10 0) (layer "Edge.Cuts"))
  (gr_line (start 10 0) (end 10 5) (layer "Edge.Cuts"))
  (gr_line (start 10 5) (end 0 5) (layer "Edge.Cuts"))
  (gr_line (start 0 5) (end 0 0) (layer "Edge.Cuts"))
)`;

test('KiCad board outline converts to closed-loop DXF, Gerber profile and JSON', () => {
  const dxf = convertKicadToDxf(BOARD);
  assert.equal(dxf.ok, true, dxf.errors.join('; '));
  assert.equal(dxf.stats.loops, 1);
  const parsed = parseDxfDocument(dxf.output);
  const poly = parsed.entities.find((e) => e.type === 'LWPOLYLINE');
  assert.ok(poly);
  assert.equal(poly!.closed, true);
  assert.equal(poly!.points.length, 4);

  const gerber = convertKicadToGerber(BOARD);
  assert.equal(gerber.ok, true);
  assert.match(gerber.output, /%TF\.FileFunction,Profile,NP\*%/);
  assert.match(gerber.output, /%FSLAX46Y46\*%/);
  assert.match(gerber.output, /D02\*/);
  assert.match(gerber.output, /D01\*/);
  assert.match(gerber.output, /M02\*/);

  const json = convertKicadToJson(BOARD);
  assert.equal(json.ok, true);
  const summary = JSON.parse(json.output) as { kind: string; layers: unknown[] };
  assert.equal(summary.kind, 'pcb');
  assert.ok(summary.layers.length >= 1);

  const dxfToJson = convertInterop({ from: 'dxf', to: 'json', input: dxf.output });
  assert.equal(dxfToJson.ok, true);
  const gerberToJson = convertInterop({ from: 'gerber', to: 'json', input: gerber.output, fileName: 'outline.gm1' });
  assert.equal(gerberToJson.ok, true);
  assert.equal((JSON.parse(gerberToJson.output) as { role: string }).role, 'board-outline');
  const unsupported = convertInterop({ from: 'kicad', to: 'kicad', input: BOARD });
  assert.equal(unsupported.ok, false);
  assert.match(unsupported.errors[0] ?? '', /Unsupported conversion/);
  assert.ok(SUPPORTED_CONVERSIONS.length >= 5);
});

test('CLI core handles help, usage errors, stdout and output files', () => {
  const makeIo = (files: Record<string, string> = {}): ConvertCliIo & { out: string; err: string; written: Map<string, string> } => {
    const written = new Map<string, string>();
    const io = {
      out: '',
      err: '',
      written,
      readFile: (path: string) => {
        if (path in files) return files[path] ?? '';
        throw new Error(`ENOENT ${path}`);
      },
      writeFile: (path: string, content: string) => { written.set(path, content); },
      stdout: (text: string) => { io.out += text; },
      stderr: (text: string) => { io.err += text; }
    };
    return io;
  };
  const help = makeIo();
  assert.equal(runConvertCli(['--help'], help), 0);
  assert.match(help.out, /Usage: interop-cli/);
  const noArgs = makeIo();
  assert.equal(runConvertCli([], noArgs), 2);
  const missing = makeIo();
  assert.equal(runConvertCli(['convert', '--from', 'kicad'], missing), 2);
  assert.match(missing.err, /Missing/);

  const stdoutIo = makeIo({ 'board.kicad_pcb': BOARD });
  assert.equal(runConvertCli(['convert', '--from', 'kicad', '--to', 'dxf', '--input', 'board.kicad_pcb'], stdoutIo), 0);
  assert.match(stdoutIo.out, /\$INSUNITS/);

  const fileIo = makeIo({ 'board.kicad_pcb': BOARD });
  assert.equal(runConvertCli(['convert', '--from', 'kicad', '--to', 'gerber', '--input', 'board.kicad_pcb', '--output', 'board.gbr'], fileIo), 0);
  assert.ok(fileIo.written.get('board.gbr')?.includes('M02*'));

  const unreadable = makeIo();
  assert.equal(runConvertCli(['convert', '--from', 'kicad', '--to', 'dxf', '--input', 'nope.kicad_pcb'], unreadable), 1);
  assert.match(unreadable.err, /Cannot read/);
});

test('CLI script converts files end-to-end via the shared core engines', () => {
  const dir = mkdtempSync(join(tmpdir(), 'interop-cli-'));
  try {
    const input = join(dir, 'board.kicad_pcb');
    const output = join(dir, 'board.dxf');
    writeFileSync(input, BOARD, 'utf8');
    const result = spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/interop-cli.ts', 'convert', '--from', 'kicad', '--to', 'dxf', '--input', input, '--output', output], { cwd: process.cwd(), encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    const dxf = readFileSync(output, 'utf8');
    assert.match(dxf, /\$INSUNITS/);
    assert.match(dxf, /LWPOLYLINE/);
    const help = spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/interop-cli.ts', '--help'], { cwd: process.cwd(), encoding: 'utf8' });
    assert.equal(help.status, 0);
    assert.match(help.stdout, /Usage: interop-cli/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
