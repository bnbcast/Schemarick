/* Domain 10 (0500): continuous fuzzing for every external-format parser.
 *
 * Deterministic xorshift PRNG + mutation of valid seed documents, plus raw
 * garbage. Every parser must return structured errors instead of throwing.
 * The nightly workflow runs this with INTEROP_FUZZ_ITERATIONS set high; a
 * local run defaults to a fast iteration count.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseKicadDocument, parseSexp } from '../src/studio/interop-sexpr.ts';
import { inspectZip, parseFritzingFzp, parseXmlHardened, sanitizeSvg, validateFritzingBundle } from '../src/studio/interop-xml.ts';
import { classifyFabricationFile, parseEagleDocument } from '../src/studio/interop-pcb.ts';
import { classifyDxfFeatures, parseDxfDocument } from '../src/studio/interop-dxf.ts';
import { importDxfOutline } from '../src/studio/pcb-geometry-dxf.ts';
import { importFabricationSet } from '../src/studio/interop-fabrication.ts';
import { importArduinoSketch, importLogicCapture, parseVcd } from '../src/studio/interop-captures.ts';
import { importBomTable, parseCsvTable, resolveSpiceIncludes } from '../src/studio/interop-data.ts';
import { quarantine3dModelAssets } from '../src/studio/interop-archive.ts';
import { validate3dModel } from '../src/studio/interop-archive.ts';
import { parseGerberPreview } from '../src/studio/export-gerber.ts';
import { parseExcellonFile } from '../src/studio/export-excellon.ts';
import { parseKicadNetlistSExpr } from '../src/studio/eda-format-tools.ts';

const ITERATIONS = Math.max(1, Math.min(5000, Number.parseInt(process.env.INTEROP_FUZZ_ITERATIONS ?? '30', 10) || 30));

/** Deterministic xorshift PRNG - every fuzz run is reproducible. */
function makeRng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

const FRAGMENTS = [
  '(', ')', '"', '\\', '\n', '\r\n', '\r', '\t', '\u0000', '\uFEFF', 'é', '日本', '\u001b[31m',
  'kicad_pcb', 'kicad_sch', 'footprint', 'pad', 'net', 'layer', 'uuid', 'version',
  '<svg', '</svg>', '<module', '<fritzing', '<eagle', '<!DOCTYPE', '<!ENTITY x SYSTEM "file:///etc/passwd">',
  'SECTION', 'ENTITIES', 'LINE', 'ARC', 'EOF', '$INSUNITS', '$ACADVER',
  'M48', 'METRIC', 'T1C0.8', '%FSLAX46Y46*%', '%MOMM*%', '%ADD10C,0.2*%', 'D10*', 'X0Y0D02*', 'M02*',
  '.include', '.lib', '.subckt', '.model', '* comment', 'R1 1 2 10k',
  'time_ms', 'd0', '0,1', '{"a":1}', 'v 0 0 0', 'f 1 2 3', 'ISO-10303-21;', 'glTF',
  '#share=', 'S1.', 'refs,value', 'R1,R2'
];

function randomToken(rng: () => number): string {
  const token = FRAGMENTS[Math.floor(rng() * FRAGMENTS.length)] ?? '';
  return rng() > 0.85 ? token.toUpperCase() : token;
}

function randomGarbage(rng: () => number, maxLen = 512): string {
  const len = Math.floor(rng() * maxLen);
  let out = '';
  while (out.length < len) out += randomToken(rng);
  return out;
}

/** Mutate a valid seed: truncate, delete, duplicate, insert or splice garbage. */
function mutate(rng: () => number, seed: string, other: string): string {
  const op = Math.floor(rng() * 6);
  const at = Math.floor(rng() * (seed.length + 1));
  if (op === 0) return seed.slice(0, at);
  if (op === 1) return seed.slice(0, at) + seed.slice(at + Math.floor(rng() * 32));
  if (op === 2) return seed.slice(0, at) + seed.slice(at, at + 32) + seed.slice(at);
  if (op === 3) return seed.slice(0, at) + randomToken(rng) + seed.slice(at);
  if (op === 4) {
    const otherAt = Math.floor(rng() * (other.length + 1));
    return seed.slice(0, at) + other.slice(otherAt, otherAt + 64) + seed.slice(at);
  }
  return seed.slice(0, at) + randomGarbage(rng, 64) + seed.slice(at);
}

const KICAD_PCB = '(kicad_pcb (version 20240108) (generator pcbnew) (layers (0 "F.Cu" signal) (31 "B.Cu" signal)) (net 0 "") (net 1 "GND") (footprint "R" (layer "F.Cu") (uuid "11111111-2222-3333-4444-555555555555") (pad "1" smd circle (at 0 0) (size 1 1) (net 1 "GND"))) (segment (start 0 0) (end 10 0) (width 0.25) (layer "F.Cu") (net 1)))';
const KICAD_SCH = '(kicad_sch (version 20231120) (generator eeschema) (uuid "u1") (symbol (lib_id "Device:R") (at 0 0 0) (property "Reference" "R1")))';
const DXF = '0\nSECTION\n2\nHEADER\n9\n$INSUNITS\n70\n1\n0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nLINE\n8\nOUTLINE\n10\n0\n20\n0\n11\n10\n21\n0\n0\nLWPOLYLINE\n8\nX\n90\n2\n70\n1\n10\n0\n20\n0\n42\n0.5\n10\n10\n20\n0\n0\nSPLINE\n8\nLOGO\n71\n3\n10\n0\n20\n0\n10\n5\n20\n5\n10\n10\n20\n0\n0\nENDSEC\n0\nEOF\n';
const FRITZING = '<module fritzingVersion="0.9.3" moduleId="test.part"><title>T</title><views><iconView><layers image="i.svg"/></iconView></views><connectors><connector id="0" name="a" type="male"/></connectors></module>';
const EAGLE = '<eagle version="9.6.2"><drawing><board><plain><polygon layer="1" width="0" fill="1"><vertex x="0" y="0"/><vertex x="10" y="0"/><vertex x="10" y="10"/></polygon></plain><elements><element name="R1" library="rcl" package="R0603" x="1" y="2" rot="R90"/></elements><signals><signal name="GND"><wire x1="0" y1="0" x2="1" y2="1" width="0.25" layer="1"/></signal></signals></board></drawing></eagle>';
const GERBER = '%TF.FileFunction,Copper,L1,Top*%\n%FSLAX46Y46*%\n%MOMM*%\n%ADD10C,0.2*%\nD10*\nX0Y0D02*\nX1000000Y0D01*\nM02*\n';
const EXCELLON = 'M48\n;TYPE=PLATED\n;FILE_FORMAT=3:3\nMETRIC,TZ\nT1C0.8\n%\nG90\nG05\nT1\nX5.0Y5.0\nM30\n';
const SPICE = '* demo\n.include "sub.cir"\n.lib models.lib mos\nR1 1 2 10k\nV1 1 0 5\n';
const BOM = 'Refs,Value,Footprint,Qty\nR1 R2,10k,0603,2\n';
const CAPTURE = 'time_ms,d0,d1\n0,0,1\n1,1,1\n2,1,0\n';
const VCD = '$timescale 1ns $end\n$var wire 1 ! clk $end\n$enddefinitions $end\n#0\n0!\n#10\n1!\n';
const OBJ = 'v 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n';
const NETLIST = '(export (version D) (components (comp (ref R1) (value 10k) (footprint R_0603))) (nets (net (code 1) (name GND) (node (ref R1) (pin 1)))))';

function randomBytes(rng: () => number, maxLen = 256): Uint8Array {
  const len = Math.floor(rng() * maxLen);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i++) out[i] = Math.floor(rng() * 256);
  return out;
}

test('0500 fuzz: S-expression and KiCad parsers never throw', () => {
  const rng = makeRng(0x5001);
  for (let i = 0; i < ITERATIONS; i++) {
    const input = mutate(rng, rng() > 0.5 ? KICAD_PCB : KICAD_SCH, KICAD_SCH);
    let sexp;
    assert.doesNotThrow(() => { sexp = parseSexp(input); });
    assert.ok(Array.isArray(sexp!.roots) && Array.isArray(sexp!.errors));
    let doc;
    assert.doesNotThrow(() => { doc = parseKicadDocument(input); });
    assert.ok(Array.isArray(doc!.errors) && Array.isArray(doc!.warnings));
    assert.ok(doc!.summary.totalEntities >= 0);
    assert.ok(Number.isFinite(doc!.stats.tokens));
  }
});

test('0500 fuzz: XML, SVG, Fritzing and ZIP parsers never throw', () => {
  const rng = makeRng(0x5002);
  for (let i = 0; i < ITERATIONS; i++) {
    const xml = mutate(rng, rng() > 0.5 ? FRITZING : EAGLE, FRITZING);
    let parsed;
    assert.doesNotThrow(() => { parsed = parseXmlHardened(xml); });
    assert.ok(Array.isArray(parsed!.errors));
    let svg;
    assert.doesNotThrow(() => { svg = sanitizeSvg(xml); });
    assert.equal(typeof svg!.ok, 'boolean');
    assert.equal(typeof svg!.svg, 'string');
    let fzp;
    assert.doesNotThrow(() => { fzp = parseFritzingFzp(xml); });
    assert.ok(Array.isArray(fzp!.errors));
    const bytes = i % 2 ? randomBytes(rng) : new TextEncoder().encode(xml);
    let zip;
    assert.doesNotThrow(() => { zip = inspectZip(bytes); });
    assert.ok(Array.isArray(zip!.errors));
    let bundle;
    assert.doesNotThrow(() => { bundle = validateFritzingBundle('x.fzz', bytes); });
    assert.equal(typeof bundle!.ok, 'boolean');
  }
});

test('0500 fuzz: Eagle, DXF and fabrication parsers never throw', () => {
  const rng = makeRng(0x5003);
  for (let i = 0; i < ITERATIONS; i++) {
    const eagleText = mutate(rng, EAGLE, FRITZING);
    let eagle;
    assert.doesNotThrow(() => { eagle = parseEagleDocument(eagleText); });
    assert.ok(Array.isArray(eagle!.errors));

    const dxfText = mutate(rng, DXF, DXF);
    let dxf;
    assert.doesNotThrow(() => { dxf = parseDxfDocument(dxfText); });
    assert.ok(Array.isArray(dxf!.errors));
    assert.doesNotThrow(() => classifyDxfFeatures(dxf!));
    assert.doesNotThrow(() => importDxfOutline(dxfText));

    const gerberText = mutate(rng, GERBER, GERBER);
    assert.equal(typeof classifyFabricationFile('x.gtl', gerberText).role, 'string');
    let preview;
    assert.doesNotThrow(() => { preview = parseGerberPreview(gerberText); });
    assert.ok(Array.isArray(preview!.errors));

    const excellonText = mutate(rng, EXCELLON, EXCELLON);
    let drill;
    assert.doesNotThrow(() => { drill = parseExcellonFile(excellonText); });
    assert.ok(Array.isArray(drill!.errors));

    assert.doesNotThrow(() => importFabricationSet([
      { name: 'b-F_Cu.gtl', content: gerberText },
      { name: 'b.drl', content: excellonText }
    ]));
  }
});

test('0500 fuzz: SPICE, BOM, capture, VCD and netlist parsers never throw', () => {
  const rng = makeRng(0x5004);
  for (let i = 0; i < ITERATIONS; i++) {
    const spiceText = mutate(rng, SPICE, SPICE);
    let spice;
    assert.doesNotThrow(() => { spice = resolveSpiceIncludes(spiceText, (path) => (path.includes('..') ? null : spiceText)); });
    assert.ok(Array.isArray(spice!.errors));

    const bomText = mutate(rng, BOM, BOM);
    assert.doesNotThrow(() => importBomTable(bomText));
    assert.doesNotThrow(() => parseCsvTable(bomText));

    const captureText = mutate(rng, CAPTURE, CAPTURE);
    assert.doesNotThrow(() => importLogicCapture(captureText));

    const vcdText = mutate(rng, VCD, VCD);
    let vcd;
    assert.doesNotThrow(() => { vcd = parseVcd(vcdText); });
    assert.ok(Array.isArray(vcd!.errors));

    assert.doesNotThrow(() => importArduinoSketch([
      { path: 'Blink/Blink.ino', content: mutate(rng, '#include <Wire.h>\nvoid setup(){}', '') },
      { path: 'Blink/notes.h', content: randomGarbage(rng, 128) }
    ]));

    const netlistText = mutate(rng, NETLIST, NETLIST);
    assert.doesNotThrow(() => parseKicadNetlistSExpr(netlistText));
  }
});

test('0500: the nightly workflow runs this fuzz suite with an extended budget', () => {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const nightly = readFileSync(join(repoRoot, '.github', 'workflows', 'nightly.yml'), 'utf8');
  assert.match(nightly, /tests\/interop-fuzz\.test\.ts/);
  assert.match(nightly, /INTEROP_FUZZ_ITERATIONS/);
  assert.match(nightly, /schedule:/);
});

test('0500 fuzz: 3D model validation quarantines arbitrary bytes without throwing', () => {
  const rng = makeRng(0x5005);
  for (let i = 0; i < ITERATIONS; i++) {
    const bytes = i % 2 ? randomBytes(rng) : new TextEncoder().encode(mutate(rng, OBJ, OBJ));
    const name = ['part.obj', 'part.step', 'part.gltf', 'part.glb', 'part.xyz'][Math.floor(rng() * 5)] ?? 'part.obj';
    let result;
    assert.doesNotThrow(() => { result = validate3dModel(name, bytes); });
    assert.equal(typeof result!.quarantined, 'boolean');
    assert.ok(Array.isArray(result!.errors));
    let batch;
    assert.doesNotThrow(() => { batch = quarantine3dModelAssets([{ name, bytes }]); });
    assert.equal(batch!.accepted.length + batch!.quarantined.length, 1);
  }
});
