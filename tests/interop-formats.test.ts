import test from 'node:test';
import assert from 'node:assert/strict';
import {
  escapeSexpString,
  mapKicadLayer,
  parseKicadDocument,
  parseSexp,
  serializeKicadDocument,
  sexpTreesEqual
} from '../src/studio/interop-sexpr.ts';
import {
  inspectZip,
  parseFritzingFzp,
  parseXmlHardened,
  sanitizeSvg,
  validateFritzingBundle,
  xmlTextContent
} from '../src/studio/interop-xml.ts';
import {
  analyzeEaglePolygon,
  arcFromBulge,
  arcFromThreePoints,
  arcMidpoint,
  bulgeFromArc,
  checkFabricationSetAlignment,
  classifyFabricationFile,
  compareArcPrecision,
  convertRotation,
  detectEagleUnits,
  parseEagleDocument
} from '../src/studio/interop-pcb.ts';
import {
  classifyDxfFeatures,
  exportDxfDocument,
  parseDxfDocument
} from '../src/studio/interop-dxf.ts';
import { importArduinoSketch, importLogicCapture, exportVcd, parseVcd } from '../src/studio/interop-captures.ts';
import { GerberLayerBuilder } from '../src/studio/export-gerber.ts';
import { buildExcellonSet } from '../src/studio/export-excellon.ts';
import { fabricationToCanvas, importFabricationSet } from '../src/studio/interop-fabrication.ts';
import { assessKicadRoundTrip } from '../src/studio/interop-roundtrip.ts';
import { buildZip } from '../src/studio/zip.ts';
import { diffKicadNetlists, exportKicadNetlistSExpr, parseKicadNetlistSExpr } from '../src/studio/eda-format-tools.ts';

const KICAD_PCB = `(kicad_pcb (version 20240108) (generator pcbnew)
  (layers
    (0 "F.Cu" signal)
    (31 "B.Cu" signal)
    (36 "B.CrtYd" user)
    (37 "F.CrtYd" user)
    (38 "B.Fab" user)
    (39 "F.Fab" user)
    (40 "User.Drawings" user)
    (41 "Eco1.User" user)
    (42 "Eco2.User" user)
  )
  (net 0 "")
  (net 1 "GND")
  (net 2 "VCC")
  (footprint "Resistor_SMD:R_0603" (layer "F.Cu") (uuid "11111111-2222-3333-4444-555555555555")
    (property "Reference" "R1")
    (property "Value" "10k")
    (property "Footprint" "Resistor_SMD:R_0603")
    (fp_text reference "R1" (at 0 0) (layer "F.SilkS") (effects (font (size 1 1)) (justify left top)))
    (pad "1" smd roundrect (at -0.8 0) (size 0.8 0.9) (layers "F.Cu" "F.Paste" "F.Mask") (net 1 "GND"))
    (vendor_field "keep-me" 42)
  )
  (segment (start 0 0) (end 10 0) (width 0.25) (layer "F.Cu") (net 1))
  (gr_text "Line 1\\nLine 2" (at 0 5) (layer "F.SilkS") (effects (font (size 1.5 1.2)) (justify right bottom)))
)`;

/* ------------------------------------------------------------------ *
 * S-expression + KiCad                                               *
 * ------------------------------------------------------------------ */

test('S-expression parser enforces recursion depth and token limits', () => {
  const deep = '('.repeat(100) + 'x' + ')'.repeat(100);
  const depthLimited = parseSexp(deep, { maxDepth: 10 });
  assert.equal(depthLimited.truncated, true);
  assert.ok(depthLimited.errors.some((e) => /depth limit/i.test(e)));

  const wide = 'a '.repeat(100);
  const tokenLimited = parseSexp(wide, { maxTokens: 10 });
  assert.equal(tokenLimited.truncated, true);
  assert.ok(tokenLimited.errors.some((e) => /token limit/i.test(e)));

  const huge = parseSexp('(a b)', { maxInputChars: 3 });
  assert.equal(huge.truncated, true);
  assert.match(huge.errors[0] ?? '', /character limit/);
});

test('S-expression escaping round-trips quotes, backslashes, tabs and newlines', () => {
  const original = 'a "quoted" \\ path\nsecond\tline';
  const escaped = escapeSexpString(original);
  const parsed = parseSexp(`(value "${escaped}")`);
  assert.deepEqual(parsed.errors, []);
  const root = parsed.roots[0] as unknown[];
  assert.equal(root[1], original);
});

test('KiCad PCB import preserves UUIDs, layers, net codes, properties and multi-line text', () => {
  const doc = parseKicadDocument(KICAD_PCB, 'pcb');
  assert.equal(doc.kind, 'pcb');
  assert.equal(doc.version, 20240108);
  assert.equal(doc.futureVersion, false);
  assert.ok(doc.uuids.includes('11111111-2222-3333-4444-555555555555'));
  assert.deepEqual(doc.netCodes.map((n) => [n.code, n.name]), [[0, ''], [1, 'GND'], [2, 'VCC']]);
  assert.deepEqual(doc.properties.Reference, ['R1']);
  assert.deepEqual(doc.properties.Value, ['10k']);
  const layers = new Map(doc.layers.map((l) => [l.original, l]));
  for (const name of ['Eco1.User', 'Eco2.User', 'User.Drawings', 'B.CrtYd', 'F.Fab']) assert.ok(layers.has(name), `missing layer ${name}`);
  assert.equal(layers.get('Eco1.User')?.canonical, 'user-eco1');
  assert.equal(layers.get('User.Drawings')?.kind, 'user');
  assert.equal(layers.get('B.CrtYd')?.kind, 'courtyard');
  assert.equal(layers.get('F.Fab')?.kind, 'fab');
  assert.equal(doc.summary.mapped.footprint, 1);
  assert.equal(doc.summary.mapped.segment, 1);
  assert.equal(doc.summary.unsupported.vendor_field, 1);
  assert.ok(doc.vendorExt.vendor_field?.length === 1, 'unknown entity preserved in vendorExt');
  const multi = doc.textBlocks.find((t) => t.kind === 'gr_text');
  assert.ok(multi);
  assert.equal(multi.multiline, true);
  assert.deepEqual(multi.fontSizeMm, { height: 1.5, width: 1.2 });
  assert.deepEqual(multi.justify, ['right', 'bottom']);
  assert.equal(doc.errors.length, 0);
});

test('KiCad document round-trips structurally through serialization', () => {
  const doc = parseKicadDocument(KICAD_PCB, 'pcb');
  const again = parseKicadDocument(serializeKicadDocument(doc), 'pcb');
  assert.deepEqual(again.errors, []);
  assert.equal(doc.roots.length, again.roots.length);
  const rootA = doc.roots[0];
  const rootB = again.roots[0];
  assert.ok(rootA !== undefined && rootB !== undefined);
  assert.ok(sexpTreesEqual(rootA, rootB), 'tree equality after serialize/parse');
  assert.deepEqual(again.netCodes.map((n) => n.name), ['', 'GND', 'VCC']);
  assert.deepEqual(again.properties.Reference, ['R1']);
});

test('KiCad round-trip assessment reports malformed input instead of throwing', () => {
  const good = assessKicadRoundTrip('good', KICAD_PCB);
  assert.equal(good.ok, true);
  assert.equal(good.facets.treesEqual, true);
  assert.equal(good.facets.netCodesEqual, true);
  assert.ok(good.serializedChars > 0);
  const truncated = assessKicadRoundTrip('truncated', '(kicad_pcb (version 1) (footprint "x"');
  assert.equal(truncated.ok, false);
  assert.ok(truncated.errors.length > 0);
  const empty = assessKicadRoundTrip('empty', '');
  assert.equal(empty.ok, false);
  assert.equal(empty.kind, 'unknown');
});

test('KiCad detects all four file kinds and warns on future version headers', () => {
  const sch = parseKicadDocument('(kicad_sch (version 20231120) (generator eeschema) (uuid "u1"))');
  assert.equal(sch.kind, 'schematic');
  const sym = parseKicadDocument('(kicad_symbol_lib (version 20231120) (generator kicad_symbol_editor) (symbol "R"))');
  assert.equal(sym.kind, 'symbol-library');
  const mod = parseKicadDocument('(footprint "My:Part" (version 20240108) (layer "F.Cu"))');
  assert.equal(mod.kind, 'footprint');
  const future = parseKicadDocument('(kicad_pcb (version 99999999) (generator pcbnew))');
  assert.equal(future.futureVersion, true);
  assert.ok(future.warnings.some((w) => /newer than the newest known/.test(w)));
  const legacy = parseKicadDocument('(module "Legacy" (layer F.Cu))');
  assert.equal(legacy.kind, 'footprint');
});

test('KiCad layer mapping has no data loss for user and auxiliary layers', () => {
  const names = ['F.Cu', 'In1.Cu', 'B.Cu', 'Edge.Cuts', 'Eco1.User', 'Eco2.User', 'Cmts.User', 'Dwgs.User', 'User.Drawings', 'User.Comments', 'User.1', 'User.Eco1', 'F.CrtYd', 'B.CrtYd', 'F.Fab', 'B.Fab', 'F.SilkS', 'B.SilkS', 'F.Mask', 'B.Mask', 'F.Paste', 'B.Paste'];
  for (const name of names) {
    const mapped = mapKicadLayer(name);
    assert.equal(mapped.original, name, 'original layer name retained');
    assert.equal(mapped.mapped, true, `${name} should map`);
    assert.ok(mapped.canonical.length > 0);
  }
  // Old and new KiCad spellings of the same user layer map to one canonical layer.
  assert.equal(mapKicadLayer('Eco1.User').canonical, mapKicadLayer('User.Eco1').canonical);
  assert.equal(mapKicadLayer('Dwgs.User').canonical, mapKicadLayer('User.Drawings').canonical);
  assert.equal(mapKicadLayer('Cmts.User').canonical, mapKicadLayer('User.Comments').canonical);
  assert.equal(mapKicadLayer('Something.Weird').mapped, false);
  assert.equal(mapKicadLayer('In7.Cu').canonical, 'inner-copper-7');
});

test('KiCad parser survives truncated, binary, empty and BOM-prefixed input', () => {
  const truncated = parseKicadDocument('(kicad_pcb (version 1) (footprint "x"');
  assert.ok(truncated.errors.length > 0);
  const binary = parseKicadDocument('\u0000\u0001PK\u0003\u0004(kicad_pcb');
  assert.ok(Array.isArray(binary.errors));
  const empty = parseKicadDocument('');
  assert.equal(empty.kind, 'unknown');
  const bom = parseKicadDocument('\uFEFF(kicad_pcb (version 20240108) (generator pcbnew))');
  assert.equal(bom.kind, 'pcb');
  assert.equal(bom.version, 20240108);
});

/* ------------------------------------------------------------------ *
 * XML / SVG / Fritzing / ZIP                                         *
 * ------------------------------------------------------------------ */

test('XML parser rejects DTDs and external entities (XXE) without resolving them', () => {
  const xxe = `<?xml version="1.0"?>
<!DOCTYPE foo [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>
<foo>&xxe;</foo>`;
  const parsed = parseXmlHardened(xxe);
  assert.equal(parsed.dtdRejected, true);
  assert.ok(parsed.entityRefs.includes('xxe'));
  assert.ok(parsed.root);
  assert.equal(xmlTextContent(parsed.root!), '&xxe;');
  assert.ok(!xmlTextContent(parsed.root!).includes('passwd'));
  const laughs = `<!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;">]><lolz>&lol2;</lolz>`;
  const bomb = parseXmlHardened(laughs);
  assert.equal(bomb.dtdRejected, true);
  assert.equal(xmlTextContent(bomb.root!), '&lol2;');
});

test('XML parser enforces depth limits and decodes only built-in entities', () => {
  const deep = '<a>'.repeat(20) + '</a>'.repeat(20);
  const limited = parseXmlHardened(deep, { maxDepth: 5 });
  assert.ok(limited.errors.some((e) => /depth limit/i.test(e)));
  const ok = parseXmlHardened('<a>&amp;&#65;&lt;</a>');
  assert.equal(xmlTextContent(ok.root!), '&A<');
  const unclosed = parseXmlHardened('<a><b></a>');
  assert.ok(unclosed.errors.length > 0);
  const empty = parseXmlHardened('');
  assert.equal(empty.root, null);
});

test('SVG sanitizer strips scripts, event handlers, foreignObject and external URLs', () => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">
    <script>alert(1)</script>
    <foreignObject><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject>
    <rect width="10" height="10" onclick="evil()" fill="url(http://evil/x)"/>
    <image href="https://evil/x.png"/>
    <use href="http://evil#x"/>
    <use href="#ok"/>
    <text>Hi &amp; bye</text>
  </svg>`;
  const result = sanitizeSvg(svg);
  assert.equal(result.ok, true);
  assert.ok(!/script|foreignObject|onload|onclick|https?:\/\/evil/i.test(result.svg), result.svg);
  assert.ok(result.svg.includes('<rect'));
  assert.ok(result.svg.includes('href="#ok"'));
  assert.ok(result.svg.includes('Hi &amp; bye'));
  assert.ok(result.removed.length >= 5);
  const notSvg = sanitizeSvg('<html><body>x</body></html>');
  assert.equal(notSvg.ok, false);
});

const FRITZING_FZP = `<module fritzingVersion="0.9.3" moduleId="test.part">
  <title>Test Part</title><label>TP</label><version>1.0</version><author>Me</author><description>Desc</description>
  <tags><tag>led</tag></tags>
  <properties><property name="family">LED</property></properties>
  <views>
    <iconView><layers image="icon.svg"><layer layerId="icon"/></layers></iconView>
    <breadboardView><layers image="breadboard.svg"/></breadboardView>
  </views>
  <connectors><connector id="0" name="anode" type="male"><description>A</description></connector></connectors>
  <buses><bus id="bus0"/></buses>
</module>`;

test('Fritzing .fzp parser extracts parts, connectors, views and warns on future versions', () => {
  const parsed = parseFritzingFzp(FRITZING_FZP);
  assert.deepEqual(parsed.errors, []);
  assert.ok(parsed.part);
  assert.equal(parsed.part!.moduleId, 'test.part');
  assert.equal(parsed.part!.title, 'Test Part');
  assert.equal(parsed.part!.properties.family, 'LED');
  assert.deepEqual(parsed.part!.tags, ['led']);
  assert.equal(parsed.part?.connectors[0]?.name, 'anode');
  assert.equal(parsed.part?.connectors[0]?.description, 'A');
  assert.deepEqual(parsed.part!.views.map((v) => v.layer), ['icon', 'breadboard']);
  assert.deepEqual(parsed.part!.buses, ['bus0']);
  const future = parseFritzingFzp(FRITZING_FZP.replace('0.9.3', '1.2.0'));
  assert.equal(future.part!.futureVersion, true);
  const malformed = parseFritzingFzp('<not-a-module/>');
  assert.equal(malformed.part, null);
  assert.ok(malformed.errors.length > 0);
});

interface CraftEntry { name: string; data?: Uint8Array; uncompressed?: number; compressed?: number; unixMode?: number; method?: number; encrypted?: boolean }

function craftZip(entries: CraftEntry[]): Uint8Array {
  const enc = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = enc.encode(entry.name);
    const data = entry.data ?? new Uint8Array(0);
    const compressed = entry.compressed ?? data.length;
    const uncompressed = entry.uncompressed ?? data.length;
    const flags = 0x0800 | (entry.encrypted ? 1 : 0);
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, flags, true);
    lv.setUint16(8, entry.method ?? 0, true);
    lv.setUint32(18, compressed, true);
    lv.setUint32(22, uncompressed, true);
    lv.setUint16(26, name.length, true);
    local.set(name, 30);
    locals.push(local, data);
    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 0x0314, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, flags, true);
    cv.setUint16(10, entry.method ?? 0, true);
    cv.setUint32(20, compressed, true);
    cv.setUint32(24, uncompressed, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(38, ((entry.unixMode ?? 0) & 0xffff) * 0x10000, true);
    cv.setUint32(42, offset, true);
    central.set(name, 46);
    centrals.push(central);
    offset += local.length + data.length;
  }
  const centralSize = centrals.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const all = [...locals, ...centrals, end];
  const total = all.reduce((n, part) => n + part.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of all) { out.set(part, at); at += part.length; }
  return out;
}

test('ZIP inspection rejects zip-slip, absolute paths, symlinks and ratio bombs', () => {
  const good = buildZip([{ name: 'part.fzp', content: FRITZING_FZP }, { name: 'icon.svg', content: '<svg/>' }]);
  const goodInspection = inspectZip(good);
  assert.equal(goodInspection.ok, true);
  assert.deepEqual(goodInspection.errors, []);

  const slip = inspectZip(craftZip([{ name: '../../evil.sh' }]));
  assert.equal(slip.ok, false);
  assert.ok(slip.errors.some((e) => /zip-slip/.test(e)));

  const absolute = inspectZip(craftZip([{ name: 'C:/Windows/system32/x.dll' }]));
  assert.ok(absolute.errors.some((e) => /absolute path/.test(e)));

  const symlink = inspectZip(craftZip([{ name: 'link', unixMode: 0o120777 }]));
  assert.ok(symlink.errors.some((e) => /symbolic link/.test(e)));

  const bomb = inspectZip(craftZip([{ name: 'bomb.bin', compressed: 10, uncompressed: 10 * 1024 * 1024 }]));
  assert.ok(bomb.errors.some((e) => /compression ratio/.test(e)));

  const encrypted = inspectZip(craftZip([{ name: 'secret', encrypted: true }]));
  assert.ok(encrypted.errors.some((e) => /encrypted/.test(e)));

  const truncated = inspectZip(good.subarray(0, good.length - 12));
  assert.equal(truncated.ok, false);
  assert.ok(truncated.errors.some((e) => /truncated|end-of-central/.test(e)));
});

test('Fritzing bundle validation accepts good .fzz and rejects malicious archives', () => {
  const good = buildZip([{ name: 'part.fzp', content: FRITZING_FZP }, { name: 'icon.svg', content: '<svg/>' }]);
  const validated = validateFritzingBundle('part.fzz', good);
  assert.equal(validated.ok, true);
  assert.equal(validated.kind, 'fzz');
  const noPart = buildZip([{ name: 'readme.txt', content: 'hi' }]);
  assert.equal(validateFritzingBundle('part.fzz', noPart).ok, false);
  const fzpBytes = new TextEncoder().encode(FRITZING_FZP);
  const direct = validateFritzingBundle('part.fzp', fzpBytes);
  assert.equal(direct.ok, true);
  assert.equal(direct.kind, 'fzp');
  const sketch = validateFritzingBundle('sketch.fz', new TextEncoder().encode('<fritzing version="0.9"><instances/></fritzing>'));
  assert.equal(sketch.ok, true);
  assert.equal(sketch.kind, 'fz');
  const badSketch = validateFritzingBundle('sketch.fz', new TextEncoder().encode('<fritzing><instances></fritzing>'));
  assert.equal(badSketch.ok, false);
  const badZip = validateFritzingBundle('part.fzz', craftZip([{ name: '../evil.fzp' }]));
  assert.equal(badZip.ok, false);
  assert.ok(badZip.errors.some((e) => /zip-slip/.test(e)));
  const xxe = validateFritzingBundle('part.fzp', new TextEncoder().encode('<!DOCTYPE m [<!ENTITY x SYSTEM "file:///etc/passwd">]><module moduleId="x">&x;</module>'));
  assert.equal(xxe.part?.moduleId, 'x');
  assert.ok(xxe.warnings.some((w) => /DOCTYPE/.test(w)));
});

test('Netlist equality survives KiCad S-expression round-trip conversion', () => {
  const components = [
    { ref: 'R1', value: '10k', footprint: 'R_0603' },
    { ref: 'C1', value: '100nF', footprint: 'C_0603' }
  ];
  const nets = {
    GND: [{ ref: 'R1', pin: '1' }, { ref: 'C1', pin: '2' }],
    VCC: [{ ref: 'R1', pin: '2' }]
  };
  const text = exportKicadNetlistSExpr('board', components, nets);
  const parsed = parseKicadNetlistSExpr(text);
  assert.equal(parsed.components.length, 2);
  assert.equal(Object.keys(parsed.nets).length, 2);
  assert.deepEqual(diffKicadNetlists(parsed, parsed), { equal: true, differences: [] });
  const expected = {
    version: parsed.version,
    components,
    nets: {
      GND: [{ ref: 'R1', pin: '1' }, { ref: 'C1', pin: '2' }],
      VCC: [{ ref: 'R1', pin: '2' }]
    }
  };
  assert.equal(diffKicadNetlists(parsed, expected).equal, true);
  const changed = { ...expected, nets: { ...expected.nets, VCC: [{ ref: 'R1', pin: '3' }] } };
  const diff = diffKicadNetlists(parsed, changed);
  assert.equal(diff.equal, false);
  assert.ok(diff.differences.some((d) => /R1\.2|R1\.3/.test(d)));
});

/* ------------------------------------------------------------------ *
 * Eagle / Gerber / rotation / arcs                                   *
 * ------------------------------------------------------------------ */

const EAGLE_BOARD = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE eagle SYSTEM "eagle.dtd">
<eagle version="9.6.2">
  <drawing>
    <board>
      <plain>
        <polygon layer="1" width="0" fill="1"><vertex x="0" y="0"/><vertex x="10" y="0"/><vertex x="10" y="10"/><vertex x="0" y="10"/></polygon>
        <polygon layer="1" width="0" fill="1"><vertex x="0" y="0"/><vertex x="0" y="10"/><vertex x="10" y="10"/><vertex x="10" y="0"/></polygon>
        <polygon layer="41" width="0" fill="1"><vertex x="0" y="0"/><vertex x="4" y="0"/><vertex x="4" y="4"/></polygon>
      </plain>
      <elements><element name="R1" library="rcl" package="R0603" x="1" y="2" rot="R90"/></elements>
      <signals><signal name="GND"><wire x1="0" y1="0" x2="1" y2="1" width="0.25" layer="1"/></signal></signals>
    </board>
  </drawing>
</eagle>`;

test('Eagle import parses parts, elements, signals and polygons with DTD hardening', () => {
  const doc = parseEagleDocument(EAGLE_BOARD);
  assert.equal(doc.version, '9.6.2');
  assert.equal(doc.boardElements.length, 1);
  assert.equal(doc.boardElements[0]?.rotationDeg, 90);
  assert.equal(doc.signals.length, 1);
  assert.equal(doc.signals[0]?.wires.length, 1);
  assert.equal(doc.polygons.length, 3);
  assert.deepEqual(doc.errors, []);
  const notEagle = parseEagleDocument('<nope/>');
  assert.ok(notEagle.errors.length > 0);
});

test('Eagle unit detection distinguishes mm, mil and inch magnitudes', () => {
  assert.equal(detectEagleUnits([1.6, 0.8, 2.4, 5]).unit, 'mm');
  assert.equal(detectEagleUnits([63, 31, 94, 200]).unit, 'mil');
  assert.equal(detectEagleUnits([0.063, 0.031, 0.094, 0.2]).unit, 'inch');
  const declared = detectEagleUnits([63, 31], 'mil');
  assert.equal(declared.unit, 'mil');
  const conflict = detectEagleUnits([63, 31, 94], 'mm');
  assert.equal(conflict.unit, 'mm');
  assert.ok(conflict.warnings.some((w) => /look like/.test(w)));
  assert.equal(detectEagleUnits([]).warnings.length, 1);
});

test('Eagle polygon winding determines fill polarity, and negative layers are cutouts', () => {
  const ccw = analyzeEaglePolygon({ layer: 1, width: 0, fill: true, vertices: [{ x: 0, y: 0, curve: 0 }, { x: 10, y: 0, curve: 0 }, { x: 10, y: 10, curve: 0 }, { x: 0, y: 10, curve: 0 }] });
  assert.equal(ccw.winding, 'ccw');
  assert.equal(ccw.polarity, 'positive');
  assert.equal(ccw.areaMm2, 100);
  const cw = analyzeEaglePolygon({ layer: 1, width: 0, fill: true, vertices: [{ x: 0, y: 0, curve: 0 }, { x: 0, y: 10, curve: 0 }, { x: 10, y: 10, curve: 0 }, { x: 10, y: 0, curve: 0 }] });
  assert.equal(cw.winding, 'cw');
  assert.equal(cw.polarity, 'negative');
  const restrict = analyzeEaglePolygon({ layer: 41, width: 0, fill: true, vertices: [{ x: 0, y: 0, curve: 0 }, { x: 4, y: 0, curve: 0 }, { x: 4, y: 4, curve: 0 }] });
  assert.equal(restrict.polarity, 'negative');
  const outline = analyzeEaglePolygon({ layer: 1, width: 0, fill: false, vertices: [{ x: 0, y: 0, curve: 0 }, { x: 2, y: 0, curve: 0 }, { x: 2, y: 2, curve: 0 }] });
  assert.equal(outline.fillMode, 'outline');
});

test('Gerber/Excellon files are classified by extension, content and X2 attributes', () => {
  const top = classifyFabricationFile('board-F_Cu.gtl', '%TF.FileFunction,Copper,L1,Top*%\n%FSLAX46Y46*%\n%MOMM*%\n%ADD10C,0.2*%\nD10*\nX0Y0D02*\nX100Y0D01*\nM02*');
  assert.equal(top.format, 'gerber');
  assert.equal(top.role, 'top-copper');
  assert.equal(top.units, 'mm');
  assert.equal(top.coordinateFormat, '4.6');
  assert.ok(top.confidence >= 0.9);
  const drill = classifyFabricationFile('board.drl', 'M48\nMETRIC\nT1C0.800\n%\nG90\nT1\nX0Y0\nM30');
  assert.equal(drill.format, 'excellon');
  assert.equal(drill.role, 'drill');
  assert.equal(drill.units, 'mm');
  const inch = classifyFabricationFile('board-B_Cu.gbl', '%FSLAX24Y24*%\n%MOIN*%\n%ADD10C,0.01*%\nD10*\nX0Y0D02*\nM02*');
  assert.equal(inch.units, 'inch');
  const x2Override = classifyFabricationFile('mystery.gbr', '%TF.FileFunction,Soldermask,Top*%\n%FSLAX46Y46*%\n%MOMM*%\n%ADD10C,0.2*%\nD10*');
  assert.equal(x2Override.role, 'top-mask');
  const unknown = classifyFabricationFile('notes.txt', 'hello');
  assert.equal(unknown.format, 'unknown');
  assert.equal(unknown.role, 'unknown');
});

test('Fabrication set alignment flags unit mixing, duplicates and missing layers', () => {
  const top = classifyFabricationFile('b-F_Cu.gtl', '%FSLAX46Y46*%\n%MOMM*%');
  const bottom = classifyFabricationFile('b-B_Cu.gbl', '%FSLAX46Y46*%\n%MOMM*%');
  const drill = classifyFabricationFile('b.drl', 'M48\nMETRIC\nT1C0.8\n%\nM30');
  const outline = classifyFabricationFile('b-Edge_Cuts.gm1', '%FSLAX46Y46*%\n%MOMM*%');
  const good = checkFabricationSetAlignment([top, bottom, drill, outline]);
  assert.equal(good.ok, true);
  assert.equal(good.drillPresent, true);
  assert.equal(good.outlinePresent, true);

  const mixed = checkFabricationSetAlignment([top, classifyFabricationFile('b-B_Cu.gbl', '%FSLAX24Y24*%\n%MOIN*%')]);
  assert.equal(mixed.ok, false);
  assert.ok(mixed.errors.some((e) => /mixes millimeter and inch/.test(e)));
  assert.ok(mixed.errors.some((e) => /coordinate formats/.test(e)));

  const duplicates = checkFabricationSetAlignment([top, classifyFabricationFile('b2-F_Cu.gtl', '%FSLAX46Y46*%\n%MOMM*%')]);
  assert.ok(duplicates.errors.some((e) => /Duplicate top-copper/.test(e)));
  assert.ok(duplicates.warnings.some((w) => /Missing drill/.test(w)));
  assert.equal(checkFabricationSetAlignment([]).ok, false);
});

test('Gerber + Excellon import back into the PCB canvas auto-classifies layers and checks alignment', () => {
  const top = new GerberLayerBuilder({ title: 'F.Cu', fileFunction: 'Copper,L1,Top' });
  top.drawLine({ xMm: 0, yMm: 0 }, { xMm: 10, yMm: 0 }, { kind: 'circle', diameterMm: 0.25 });
  top.flash({ xMm: 5, yMm: 5 }, { kind: 'circle', diameterMm: 1.4 });
  const bottom = new GerberLayerBuilder({ title: 'B.Cu', fileFunction: 'Copper,L2,Bot' });
  bottom.drawLine({ xMm: 0, yMm: 2 }, { xMm: 10, yMm: 2 }, { kind: 'circle', diameterMm: 0.3 });
  const outline = new GerberLayerBuilder({ title: 'Edge', fileFunction: 'Profile,NP' });
  outline.region([{ xMm: -1, yMm: -1 }, { xMm: 20, yMm: -1 }, { xMm: 20, yMm: 20 }, { xMm: -1, yMm: 20 }]);
  const drill = buildExcellonSet([{ xMm: 5, yMm: 5, diameterMm: 0.8 }], [], {});
  const files = [
    { name: 'board-F_Cu.gtl', content: top.finish() },
    { name: 'board-B_Cu.gbl', content: new TextEncoder().encode(bottom.finish()) },
    { name: 'board-Edge_Cuts.gm1', content: outline.finish() },
    { name: 'board-PTH.drl', content: drill.pth.content }
  ];
  const result = importFabricationSet(files);
  assert.deepEqual(result.errors, []);
  assert.equal(result.ok, true);
  assert.equal(result.alignment.ok, true);
  assert.equal(result.alignment.drillPresent, true);
  assert.equal(result.alignment.outlinePresent, true);
  assert.deepEqual(result.files.map((f) => f.role), ['top-copper', 'bottom-copper', 'board-outline', 'drill']);
  assert.ok(result.tracks.length >= 2);
  assert.equal(result.pads.length, 1);
  assert.equal(result.pads[0]?.shape?.kind, 'circle');
  assert.equal(result.regions.length, 1);
  assert.equal(result.drills.length, 1);
  assert.deepEqual(result.stats, { files: 4, gerberLayers: 3, drillFiles: 1, tracks: result.tracks.length, pads: 1, regions: 1, drills: 1, slots: 0 });

  const canvas = fabricationToCanvas(result);
  assert.deepEqual(canvas.traces.map((t) => t.layer), ['TopLayer', 'BottomLayer']);
  assert.equal(canvas.traces[1]?.widthMm, 0.3);
  assert.equal(canvas.vias.length, 1);
  assert.equal(canvas.vias[0]?.drillMm, 0.8);

  // A drill hit outside the outline is an alignment error, not a silent import.
  const offsetDrill = buildExcellonSet([{ xMm: 100, yMm: 100, diameterMm: 0.8 }], [], {});
  const misaligned = importFabricationSet([...files.slice(0, 3), { name: 'board-PTH.drl', content: offsetDrill.pth.content }]);
  assert.equal(misaligned.ok, false);
  assert.ok(misaligned.errors.some((e) => /outside the board outline/.test(e)));

  // Mixing inch and metric layers is rejected by the alignment check.
  const inchTop = new GerberLayerBuilder({ title: 'F.Cu', fileFunction: 'Copper,L1,Top', units: 'in' });
  inchTop.drawLine({ xMm: 0, yMm: 0 }, { xMm: 1, yMm: 0 }, { kind: 'circle', diameterMm: 0.25 });
  const mixed = importFabricationSet([{ name: 'board-F_Cu.gtl', content: inchTop.finish() }, ...files.slice(1)]);
  assert.ok(mixed.errors.some((e) => /mixes millimeter and inch/.test(e)));

  // Malformed input never throws.
  const malformed = importFabricationSet([{ name: 'broken.gtl', content: '%FSLAX46Y46*%\n%MOMM*%\nX' }]);
  assert.equal(malformed.ok, false);
  assert.ok(malformed.errors.length > 0);
  assert.equal(importFabricationSet([]).ok, false);
});

test('Rotation conventions convert explicitly between KiCad, Eagle, Gerber, CPL and DXF', () => {
  assert.equal(convertRotation(90, 'kicad', 'eagle'), 270);
  assert.equal(convertRotation(270, 'kicad', 'eagle'), 90);
  assert.equal(convertRotation(90, 'eagle', 'cpl'), 90);
  assert.equal(convertRotation(90, 'kicad', 'eagle'), convertRotation(90, 'kicad', 'dxf'));
  assert.equal(convertRotation(-90, 'eagle', 'gerber'), 270);
  assert.equal(convertRotation(720, 'eagle', 'gerber'), 0);
  const roundTrip = convertRotation(convertRotation(37.5, 'kicad', 'cpl'), 'cpl', 'kicad');
  assert.ok(Math.abs(roundTrip - 37.5) < 1e-9);
});

test('Arc precision: bulge <-> center/radius and three-point arcs agree', () => {
  const p1 = { x: 0, y: 0 };
  const p2 = { x: 10, y: 0 };
  const semi = arcFromBulge(p1, p2, 1)!;
  assert.equal(semi.center.x, 5);
  assert.equal(semi.center.y, 0);
  assert.equal(semi.radius, 5);
  assert.equal(semi.sweepDeg, 180);
  const mid = arcMidpoint(semi);
  assert.ok(Math.abs(mid.x - 5) < 1e-9);
  assert.ok(Math.abs(mid.y + 5) < 1e-9);
  for (const bulge of [0.4142135623730951, -0.5, 1, 2, -0.2]) {
    const arc = arcFromBulge(p1, p2, bulge)!;
    assert.ok(Math.abs(bulgeFromArc(p1, p2, arc) - bulge) < 1e-9, `bulge ${bulge}`);
  }
  const three = arcFromThreePoints({ x: 10, y: 0 }, { x: 0, y: 10 }, { x: -10, y: 0 })!;
  assert.equal(three.center.x, 0);
  assert.equal(three.center.y, 0);
  assert.equal(three.radius, 10);
  assert.equal(three.ccw, true);
  const threeMid = arcMidpoint(three);
  assert.ok(Math.abs(threeMid.x) < 1e-9 && Math.abs(threeMid.y - 10) < 1e-9);
  const report = compareArcPrecision(three, arcFromThreePoints({ x: 10, y: 0.000001 }, { x: 0, y: 10 }, { x: -10, y: 0 })!, 1e-3);
  assert.equal(report.ok, true);
  assert.equal(arcFromBulge(p1, p2, 0), null);
  assert.equal(arcFromThreePoints({ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }), null);
});

/* ------------------------------------------------------------------ *
 * DXF                                                                *
 * ------------------------------------------------------------------ */

const DXF_HEADER = `0
SECTION
2
HEADER
9
$ACADVER
1
AC1015
9
$INSUNITS
70
1
0
ENDSEC
`;

const DXF_BODY = `0
SECTION
2
ENTITIES
0
LINE
8
OUTLINE
10
0
20
0
11
10
21
0
0
CIRCLE
8
HOLES
10
5
20
5
40
2
0
LWPOLYLINE
8
OUTLINE
90
4
70
1
10
0
20
0
42
0.5
10
10
20
0
10
10
20
10
10
0
20
10
0
POLYLINE
8
CUT
70
1
0
VERTEX
10
0
20
0
0
VERTEX
10
5
20
5
0
SEQEND
0
SPLINE
8
LOGO
71
3
10
0
20
0
10
5
20
5
10
10
20
0
10
15
20
5
0
INSERT
8
X
0
HATCH
8
X
0
ENDSEC
0
EOF
`;

test('DXF parser handles LINE, ARC, CIRCLE, LWPOLYLINE, POLYLINE, SPLINE and flags unsupported entities', () => {
  const doc = parseDxfDocument(DXF_HEADER + DXF_BODY);
  assert.equal(doc.version, 'AC1015');
  assert.equal(doc.insunits, 1);
  assert.equal(doc.unitName, 'inch');
  assert.equal(doc.unitScaleMm, 25.4);
  const byType = (t: string) => doc.entities.filter((e) => e.type === t);
  assert.equal(byType('LINE').length, 1);
  assert.equal(byType('CIRCLE')[0]?.radius, 2);
  const lw = byType('LWPOLYLINE')[0];
  assert.ok(lw);
  assert.equal(lw.closed, true);
  assert.equal(lw.points.length, 4);
  assert.equal(lw.bulges[0], 0.5);
  const poly = byType('POLYLINE')[0];
  assert.ok(poly);
  assert.equal(poly.closed, true);
  assert.equal(poly.points.length, 2);
  assert.equal(byType('SPLINE')[0]?.points.length, 4);
  assert.equal(doc.unsupported.INSERT, 1);
  assert.equal(doc.unsupported.HATCH, 1);
  assert.equal(doc.stats.unsupported, 2);
  assert.ok(doc.layers.includes('OUTLINE'));
});

test('DXF feature classification recognizes outlines, cutouts, mounting holes and logos', () => {
  const doc = parseDxfDocument(DXF_HEADER + DXF_BODY);
  const summary = classifyDxfFeatures(doc);
  assert.ok(summary.counts.outline >= 1);
  assert.ok(summary.counts['mounting-hole'] >= 1);
  assert.ok(summary.counts['silkscreen-logo'] >= 1);
  assert.equal(summary.counts.unsupported, 2);
  assert.ok(summary.warnings.some((w) => /unsupported/.test(w)));
});

test('DXF export preserves exact $INSUNITS and closed loops, and round-trips', () => {
  const shapes = [
    { kind: 'line' as const, layer: 'EDGE', start: { x: 1, y: 2 }, end: { x: 3, y: 4 } },
    { kind: 'circle' as const, layer: 'HOLES', center: { x: 10, y: 10 }, radius: 1.5 },
    { kind: 'arc' as const, layer: 'EDGE', center: { x: 0, y: 0 }, radius: 5, startAngleDeg: 0, endAngleDeg: 90 },
    { kind: 'polyline' as const, layer: 'EDGE', points: [{ x: 0, y: 0 }, { x: 0, y: 10 }, { x: 10, y: 10 }, { x: 10, y: 0 }], closed: true }
  ];
  const mm = exportDxfDocument(shapes, { units: 'mm' });
  assert.match(mm, /\$INSUNITS\r?\n70\r?\n4/);
  assert.match(mm, /LWPOLYLINE[\s\S]*?70\r?\n1/);
  const parsedMm = parseDxfDocument(mm);
  assert.equal(parsedMm.unitScaleMm, 1);
  assert.equal(parsedMm.stats.entities, 4);
  const poly = parsedMm.entities.find((e) => e.type === 'LWPOLYLINE')!;
  assert.equal(poly.closed, true);
  assert.deepEqual(poly.points, shapes[3]?.points);
  const circle = parsedMm.entities.find((e) => e.type === 'CIRCLE')!;
  assert.equal(circle.radius, 1.5);
  const arc = parsedMm.entities.find((e) => e.type === 'ARC')!;
  assert.equal(arc.startAngleDeg, 0);
  assert.equal(arc.endAngleDeg, 90);
  const inch = exportDxfDocument(shapes, { units: 'inch' });
  assert.match(inch, /\$INSUNITS\r?\n70\r?\n1/);
  assert.equal(parseDxfDocument(inch).unitScaleMm, 25.4);
  assert.equal(parseDxfDocument('').errors.length, 1);
  assert.ok(parseDxfDocument('0\nSECTION\n2\nENTITIES\n0\nLINE\n8\nX\n10\nNaN\n20\n0\n0\nENDSEC\n0\nEOF').warnings.length >= 0);
  const weirdLayer = exportDxfDocument([{ kind: 'line', layer: 'bad\nlayer', start: { x: Number.NaN, y: 0 }, end: { x: 1, y: 1 } }], { units: 'mm' });
  assert.ok(!weirdLayer.includes('NaN'));
  assert.ok(!weirdLayer.includes('bad\nlayer'));
});

/* ------------------------------------------------------------------ *
 * Captures: Arduino sketch, logic capture, VCD                       *
 * ------------------------------------------------------------------ */

test('Arduino sketch import preserves folder structure and library dependencies', () => {
  const files = [
    { path: 'Blink/Blink.ino', content: '#include <Arduino.h>\n#include <FastLED.h>\n#include "local.h"\nvoid setup(){}' },
    { path: 'Blink/local.h', content: '#pragma once\n#include <Wire.h>' },
    { path: 'Blink/src/helper.cpp', content: '#include "local.h"' },
    { path: 'Blink/platformio.ini', content: '[env:uno]\nplatform = atmelavr\nboard = uno\nframework = arduino\nlib_deps =\n  adafruit/Adafruit GFX Library@1.11.0\n' },
    { path: '../escape.txt', content: 'x' },
    { path: 'Blink/data.bin', content: '\u0000\u0001' }
  ];
  const imported = importArduinoSketch(files);
  assert.equal(imported.root, 'Blink');
  assert.equal(imported.mainFile, 'Blink/Blink.ino');
  assert.equal(imported.inoFiles.length, 1);
  assert.deepEqual(imported.boards, ['uno']);
  assert.deepEqual(imported.platforms, ['atmelavr']);
  assert.equal(imported.framework, 'arduino');
  assert.ok(imported.files.every((f) => !f.path.includes('..')));
  assert.ok(imported.warnings.some((w) => /sanitized/.test(w)));
  assert.ok(imported.warnings.some((w) => /Binary/.test(w)));
  const local = imported.libraries.find((l) => l.name === 'local');
  assert.equal(local?.local, true);
  const fastled = imported.libraries.find((l) => l.name === 'FastLED');
  assert.equal(fastled?.local, false);
  assert.ok(imported.libraries.some((l) => l.source === 'platformio'));
  const none = importArduinoSketch([{ path: 'x.h', content: '' }]);
  assert.ok(none.errors.some((e) => /no \.ino/.test(e)));
});

test('Logic capture JSON/CSV import validates timestamps and detects time units', () => {
  const json = JSON.stringify([
    { time_ms: 0, d0: 0, d1: 1 },
    { time_ms: 1, d0: 1, d1: 1 },
    { time_ms: 2, d0: 1, d1: 0 }
  ]);
  const imported = importLogicCapture(json);
  assert.equal(imported.ok, true);
  assert.equal(imported.format, 'json');
  assert.equal(imported.timeUnit, 'ms');
  assert.deepEqual(imported.channels.map((c) => c.kind), ['digital', 'digital']);
  assert.ok(Math.abs(imported.durationSeconds - 0.002) < 1e-12);
  assert.ok(imported.sampleRateHz && imported.sampleRateHz > 0);

  const csv = 'time_us,chA,chB\n0,0,1\n10,1,1\n20,1,0\n';
  const fromCsv = importLogicCapture(csv);
  assert.equal(fromCsv.ok, true);
  assert.equal(fromCsv.timeUnit, 'us');
  assert.equal(fromCsv.samples.length, 3);

  const backwards = importLogicCapture('time,ch\n10,0\n5,1\n');
  assert.equal(backwards.ok, false);
  assert.ok(backwards.errors.some((e) => /backwards/.test(e)));
  const duplicate = importLogicCapture('time,ch\n0,0\n0,1\n');
  assert.ok(duplicate.warnings.some((w) => /duplicate timestamp/.test(w)));

  const badJson = importLogicCapture('{ not json');
  assert.equal(badJson.ok, false);
  assert.equal(importLogicCapture('').ok, false);
  const noTime = importLogicCapture('a,b\n1,2\n');
  assert.equal(noTime.ok, false);
});

test('VCD export is GTKWave-shaped and round-trips through the parser', () => {
  const result = exportVcd({
    timescale: '1ns',
    vars: [
      { id: '!', name: 'clk', width: 1 },
      { id: '"', name: 'data bus', width: 4 }
    ],
    changes: [
      { time: 10, id: '!', value: '1' },
      { time: 0, id: '!', value: '0' },
      { time: 0, id: '"', value: '1010' },
      { time: 20, id: '"', value: '0011' }
    ]
  });
  assert.deepEqual(result.errors, []);
  assert.match(result.vcd, /\$timescale\n {2}1ns\n\$end/);
  assert.match(result.vcd, /\$var wire 1 ! clk \$end/);
  assert.match(result.vcd, /\$var wire 4 " data_bus \$end/);
  assert.match(result.vcd, /\$dumpvars/);
  assert.match(result.vcd, /#10/);
  assert.ok(result.vcd.indexOf('#0') < result.vcd.indexOf('#10'));
  assert.ok(result.warnings.some((w) => /normalized/.test(w)));
  const parsed = parseVcd(result.vcd);
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.timescale, '1ns');
  assert.equal(parsed.vars.length, 2);
  assert.deepEqual(parsed.changes.map((c) => [c.time, c.id, c.value]), [[0, '!', '0'], [0, '"', '1010'], [10, '!', '1'], [20, '"', '0011']]);
  const invalid = exportVcd({ vars: [{ id: 'bad id', name: 'x', width: 1 }], changes: [] });
  assert.ok(invalid.errors.length > 0);
  const duplicate = exportVcd({ vars: [{ id: '!', name: 'a', width: 1 }, { id: '!', name: 'b', width: 1 }], changes: [] });
  assert.ok(duplicate.errors.some((e) => /Duplicate/.test(e)));
});
