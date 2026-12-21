/* 3D board model export aligned with the PCB origin and real component heights
 * (0423): OBJ, ASCII STL, glTF 2.0 (embedded base64 buffer) and STEP AP214 faceted
 * solids. All formats share one millimetre model so their bounding boxes agree.
 */

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Board3DComponent {
  ref: string;
  /** Placement centre in board millimetres (PCB origin). */
  xMm: number;
  yMm: number;
  widthMm: number;
  depthMm: number;
  heightMm: number;
  rotationDeg?: number;
  side?: 'top' | 'bottom';
}

export interface Board3DInput {
  widthMm: number;
  heightMm: number;
  thicknessMm?: number;
  components?: readonly Board3DComponent[];
  /** PCB origin offset; coordinates are shifted so the board starts at (0,0,0). */
  originXMm?: number;
  originYMm?: number;
}

export interface Board3DModel {
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  originXMm: number;
  originYMm: number;
  components: Board3DComponent[];
}

export interface BoundingBox3D {
  min: Vec3;
  max: Vec3;
  size: Vec3;
}

const HEIGHT_RULES: ReadonlyArray<{ pattern: RegExp; heightMm: number }> = [
  { pattern: /to-?220|regulator|ldo|lm7805/, heightMm: 15 },
  { pattern: /esp32|pico|uno|nano|mega|teensy|stm32|nodemcu/, heightMm: 12 },
  { pattern: /relay|servo|motor|buzzer|speaker/, heightMm: 10 },
  { pattern: /usb|jack|connector|header|terminal|barrel/, heightMm: 8.5 },
  { pattern: /electrolytic|elec-?cap|cap-?elec/, heightMm: 7 },
  { pattern: /oled|lcd|tft|display/, heightMm: 6.5 },
  { pattern: /button|switch|tact/, heightMm: 4.5 },
  { pattern: /dip|pdip|dil/, heightMm: 4.5 },
  { pattern: /crystal|xtal|inductor|coil/, heightMm: 2.5 },
  { pattern: /soic|sop|sot-?223|dpak/, heightMm: 1.75 },
  { pattern: /led|rgb/, heightMm: 1.6 },
  { pattern: /sot-?23|sot23|sc-?70/, heightMm: 1.1 },
  { pattern: /qfn|qfp|tqfp|bga/, heightMm: 1.0 },
  { pattern: /resistor|capacitor|diode|0603|0805|1206|0402/, heightMm: 0.9 }
];

/** Realistic default package height for a component slug (overridable per part). */
export function estimateComponentHeightMm(slug: string): number {
  const s = String(slug ?? '').toLowerCase();
  for (const rule of HEIGHT_RULES) if (rule.pattern.test(s)) return rule.heightMm;
  return 1.6;
}

/** Validate and normalize a 3D board model (origin applied, components sorted). */
export function buildBoard3DModel(input: Board3DInput): Board3DModel {
  if (!Number.isFinite(input.widthMm) || input.widthMm <= 0) throw new Error('3D board width must be positive.');
  if (!Number.isFinite(input.heightMm) || input.heightMm <= 0) throw new Error('3D board height must be positive.');
  const thicknessMm = input.thicknessMm ?? 1.6;
  if (!Number.isFinite(thicknessMm) || thicknessMm <= 0) throw new Error('3D board thickness must be positive.');
  const originXMm = input.originXMm ?? 0;
  const originYMm = input.originYMm ?? 0;
  const components = (input.components ?? []).map((c) => {
    if (!Number.isFinite(c.xMm) || !Number.isFinite(c.yMm)) throw new Error(`Component ${c.ref} has a non-finite placement.`);
    if (!(c.widthMm > 0) || !(c.depthMm > 0) || !(c.heightMm > 0)) throw new Error(`Component ${c.ref} has invalid dimensions.`);
    return { ...c, ref: String(c.ref).toUpperCase(), side: c.side ?? 'top' as const, rotationDeg: c.rotationDeg ?? 0 };
  }).sort((a, b) => a.ref.localeCompare(b.ref, undefined, { numeric: true }));
  return { widthMm: input.widthMm, heightMm: input.heightMm, thicknessMm, originXMm, originYMm, components };
}

interface Triangle {
  a: Vec3;
  b: Vec3;
  c: Vec3;
}

/** Rotated rectangle corners (XY, board millimetres) for a placed component. */
function rotatedRectCorners(cx: number, cy: number, w: number, d: number, rotationDeg: number): Array<[number, number]> {
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corners: Array<[number, number]> = [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2]
  ];
  return corners.map(([x, y]) => [cx + x * cos - y * sin, cy + x * sin + y * cos]);
}

export interface FootprintAabb2 {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * XY footprint of a component in the 3D model, after origin shift and rotation.
 * Shared with the 2D canvas parity check (0284) so both views place parts alike.
 */
export function componentFootprint3d(c: Board3DComponent, model?: Pick<Board3DModel, 'originXMm' | 'originYMm'>): FootprintAabb2 {
  const corners = rotatedRectCorners(c.xMm - (model?.originXMm ?? 0), c.yMm - (model?.originYMm ?? 0), c.widthMm, c.depthMm, c.rotationDeg ?? 0);
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const [x, y] of corners) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY };
}

function prism(cx: number, cy: number, w: number, d: number, rotationDeg: number, z0: number, z1: number): Triangle[] {
  const bottom: Vec3[] = rotatedRectCorners(cx, cy, w, d, rotationDeg).map(([x, y]) => ({ x, y, z: z0 }));
  const top: Vec3[] = bottom.map((p) => ({ ...p, z: z1 }));
  const tris: Triangle[] = [];
  const pushTri = (a: Vec3 | undefined, b: Vec3 | undefined, c: Vec3 | undefined): void => {
    if (!a || !b || !c) return;
    tris.push({ a, b, c });
  };
  // top (CCW from +z) and bottom (reversed)
  for (let i = 1; i + 1 < top.length; i++) pushTri(top[0], top[i], top[i + 1]);
  for (let i = 1; i + 1 < bottom.length; i++) pushTri(bottom[0], bottom[i + 1], bottom[i]);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    pushTri(bottom[i], bottom[j], top[j]);
    pushTri(bottom[i], top[j], top[i]);
  }
  return tris;
}

/** All triangles of the board slab plus every component, in board millimetres. */
export function board3dTriangles(model: Board3DModel): Triangle[] {
  const tris = prism(model.widthMm / 2, model.heightMm / 2, model.widthMm, model.heightMm, 0, 0, model.thicknessMm);
  for (const c of model.components) {
    const x = c.xMm - model.originXMm;
    const y = c.yMm - model.originYMm;
    if (c.side === 'bottom') tris.push(...prism(x, y, c.widthMm, c.depthMm, c.rotationDeg ?? 0, -c.heightMm, 0));
    else tris.push(...prism(x, y, c.widthMm, c.depthMm, c.rotationDeg ?? 0, model.thicknessMm, model.thicknessMm + c.heightMm));
  }
  return tris;
}

export function board3dBoundingBox(model: Board3DModel): BoundingBox3D {
  const tris = board3dTriangles(model);
  const min: Vec3 = { x: Number.POSITIVE_INFINITY, y: Number.POSITIVE_INFINITY, z: Number.POSITIVE_INFINITY };
  const max: Vec3 = { x: Number.NEGATIVE_INFINITY, y: Number.NEGATIVE_INFINITY, z: Number.NEGATIVE_INFINITY };
  for (const t of tris) {
    for (const p of [t.a, t.b, t.c]) {
      min.x = Math.min(min.x, p.x); min.y = Math.min(min.y, p.y); min.z = Math.min(min.z, p.z);
      max.x = Math.max(max.x, p.x); max.y = Math.max(max.y, p.y); max.z = Math.max(max.z, p.z);
    }
  }
  if (!tris.length) return { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 }, size: { x: 0, y: 0, z: 0 } };
  return { min, max, size: { x: max.x - min.x, y: max.y - min.y, z: max.z - min.z } };
}

function fmt(n: number): string {
  return (Math.round(n * 1e6) / 1e6).toString();
}

/** Wavefront OBJ with one group per board/component. */
export function exportBoardObj(model: Board3DModel): string {
  const lines: string[] = [
    '# Schemarick 3D board export (mm)',
    `# origin: ${fmt(model.originXMm)},${fmt(model.originYMm)} mm`,
    `# board: ${fmt(model.widthMm)} x ${fmt(model.heightMm)} x ${fmt(model.thicknessMm)} mm`,
    'o Board'
  ];
  let vertexBase = 1;
  const emit = (tris: Triangle[], name: string): void => {
    lines.push(`o ${name}`);
    for (const t of tris) {
      for (const p of [t.a, t.b, t.c]) lines.push(`v ${fmt(p.x)} ${fmt(p.y)} ${fmt(p.z)}`);
      lines.push(`f ${vertexBase} ${vertexBase + 1} ${vertexBase + 2}`);
      vertexBase += 3;
    }
  };
  const boardTris = prism(model.widthMm / 2, model.heightMm / 2, model.widthMm, model.heightMm, 0, 0, model.thicknessMm);
  emit(boardTris, 'Board');
  for (const c of model.components) {
    const x = c.xMm - model.originXMm;
    const y = c.yMm - model.originYMm;
    const tris = c.side === 'bottom'
      ? prism(x, y, c.widthMm, c.depthMm, c.rotationDeg ?? 0, -c.heightMm, 0)
      : prism(x, y, c.widthMm, c.depthMm, c.rotationDeg ?? 0, model.thicknessMm, model.thicknessMm + c.heightMm);
    emit(tris, c.ref);
  }
  return lines.join('\n') + '\n';
}

/** ASCII STL of the same aligned model. */
export function exportBoardStl3d(model: Board3DModel): string {
  const tris = board3dTriangles(model);
  const lines: string[] = ['solid schemarick_board_3d'];
  for (const t of tris) {
    const ux = t.b.x - t.a.x, uy = t.b.y - t.a.y, uz = t.b.z - t.a.z;
    const vx = t.c.x - t.a.x, vy = t.c.y - t.a.y, vz = t.c.z - t.a.z;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    lines.push(`  facet normal ${fmt(nx / len)} ${fmt(ny / len)} ${fmt(nz / len)}`, '    outer loop');
    for (const p of [t.a, t.b, t.c]) lines.push(`      vertex ${fmt(p.x)} ${fmt(p.y)} ${fmt(p.z)}`);
    lines.push('    endloop', '  endfacet');
  }
  lines.push('endsolid schemarick_board_3d');
  return lines.join('\n') + '\n';
}

function base64(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const b1 = i + 1 < bytes.length ? bytes[i + 1] ?? 0 : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] ?? 0 : 0;
    out += alphabet[b0 >> 2];
    out += alphabet[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? alphabet[((b1 & 15) << 2) | (b2 >> 6)] : '=';
    out += i + 2 < bytes.length ? alphabet[b2 & 63] : '=';
  }
  return out;
}

/** glTF 2.0 JSON with an embedded binary buffer (positions + indices, mm). */
export function exportBoardGltf(model: Board3DModel): string {
  const tris = board3dTriangles(model);
  const positions = new Float32Array(tris.length * 9);
  const indices = new Uint32Array(tris.length * 3);
  const box = board3dBoundingBox(model);
  tris.forEach((t, i) => {
    [t.a, t.b, t.c].forEach((p, j) => {
      positions[(i * 3 + j) * 3] = p.x;
      positions[(i * 3 + j) * 3 + 1] = p.y;
      positions[(i * 3 + j) * 3 + 2] = p.z;
      indices[i * 3 + j] = i * 3 + j;
    });
  });
  const posBytes = new Uint8Array(positions.buffer);
  const idxBytes = new Uint8Array(indices.buffer);
  const buffer = new Uint8Array(posBytes.length + idxBytes.length);
  buffer.set(posBytes, 0);
  buffer.set(idxBytes, posBytes.length);
  const gltf = {
    asset: { version: '2.0', generator: 'Schemarick Studio' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'Schemarick PCB' }],
    meshes: [{ name: 'PCB', primitives: [{ attributes: { POSITION: 0 }, indices: 1, mode: 4 }] }],
    buffers: [{ byteLength: buffer.length, uri: `data:application/octet-stream;base64,${base64(buffer)}` }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posBytes.length, target: 34962 },
      { buffer: 0, byteOffset: posBytes.length, byteLength: idxBytes.length, target: 34963 }
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: positions.length / 3, type: 'VEC3', min: [box.min.x, box.min.y, box.min.z], max: [box.max.x, box.max.y, box.max.z] },
      { bufferView: 1, componentType: 5125, count: indices.length, type: 'SCALAR' }
    ]
  };
  return JSON.stringify(gltf, null, 2) + '\n';
}

/**
 * STEP AP214 file with millimetre units and one faceted solid per board/component.
 * FACETED_BREP + CLOSED_SHELL + FACE_OUTER_BOUND + POLY_LOOP keeps the geometry
 * a real manifold solid without hand-written edge topology.
 */
export function exportBoardStep(model: Board3DModel, name = 'Schemarick_PCB'): string {
  const lines: string[] = [];
  let nextId = 1;
  const add = (body: string): number => {
    const id = nextId++;
    lines.push(`#${id} = ${body};`);
    return id;
  };
  const appCtx = add("APPLICATION_CONTEXT('core data for automotive mechanical design processes')");
  const prodCtx = add(`PRODUCT_CONTEXT('',#${appCtx},'mechanical')`);
  const product = add(`PRODUCT('${name}','${name}','',(#${prodCtx}))`);
  const formation = add(`PRODUCT_DEFINITION_FORMATION('','',#${product})`);
  const defCtx = add(`PRODUCT_DEFINITION_CONTEXT('part definition',#${appCtx},'design')`);
  const prodDef = add(`PRODUCT_DEFINITION('design','',#${formation},#${defCtx})`);
  const prodShape = add(`PRODUCT_DEFINITION_SHAPE('','',#${prodDef})`);
  const lengthUnit = add('(LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.))');
  const angleUnit = add('(NAMED_UNIT(*) PLANE_ANGLE_UNIT() SI_UNIT($,.RADIAN.))');
  const solidAngleUnit = add('(NAMED_UNIT(*) SI_UNIT($,.STERADIAN.) SOLID_ANGLE_UNIT())');
  const uncertainty = add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-6),#${lengthUnit},'distance_accuracy_value','confusion accuracy')`);
  const context = add(`(GEOMETRIC_REPRESENTATION_CONTEXT(3) GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${uncertainty})) GLOBAL_UNIT_ASSIGNED_CONTEXT((#${lengthUnit},#${angleUnit},#${solidAngleUnit})) REPRESENTATION_CONTEXT('Context','3D'))`);
  const origin = add("CARTESIAN_POINT('',(0.,0.,0.))");
  const dirZ = add("DIRECTION('',(0.,0.,1.))");
  const dirX = add("DIRECTION('',(1.,0.,0.))");
  const axis = add(`AXIS2_PLACEMENT_3D('',#${origin},#${dirZ},#${dirX})`);

  const faceted = (solidName: string, min: Vec3, max: Vec3): number => {
    const x0 = min.x, y0 = min.y, z0 = min.z, x1 = max.x, y1 = max.y, z1 = max.z;
    const faces: number[] = [];
    const face = (points: Array<[number, number, number]>): void => {
      const pointIds = points.map((p) => add(`CARTESIAN_POINT('',(${fmt(p[0])},${fmt(p[1])},${fmt(p[2])}))`));
      const loop = add(`POLY_LOOP('',(${pointIds.map((id) => `#${id}`).join(',')}))`);
      const bound = add(`FACE_OUTER_BOUND('',#${loop},.T.)`);
      faces.push(add(`FACE('',(#${bound}))`));
    };
    // Outward-oriented quads: bottom (-Z), top (+Z), front (-Y), right (+X), back (+Y), left (-X)
    face([[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]]);
    face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]);
    face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]);
    face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]);
    face([[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]]);
    face([[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]]);
    const shell = add(`CLOSED_SHELL('',(${faces.map((id) => `#${id}`).join(',')}))`);
    return add(`FACETED_BREP('${solidName}',#${shell})`);
  };

  const solids: number[] = [];
  solids.push(faceted('Board', { x: 0, y: 0, z: 0 }, { x: model.widthMm, y: model.heightMm, z: model.thicknessMm }));
  for (const c of model.components) {
    const x = c.xMm - model.originXMm;
    const y = c.yMm - model.originYMm;
    const hw = c.widthMm / 2;
    const hd = c.depthMm / 2;
    const min: Vec3 = { x: x - hw, y: y - hd, z: c.side === 'bottom' ? -c.heightMm : model.thicknessMm };
    const max: Vec3 = { x: x + hw, y: y + hd, z: c.side === 'bottom' ? 0 : model.thicknessMm + c.heightMm };
    solids.push(faceted(c.ref, min, max));
  }
  const rep = add(`ADVANCED_BREP_SHAPE_REPRESENTATION('${name}',(${solids.map((id) => `#${id}`).join(',')},#${axis}),#${context})`);
  add(`SHAPE_DEFINITION_REPRESENTATION(#${prodShape},#${rep})`);

  return [
    'ISO-10303-21;',
    'HEADER;',
    "FILE_DESCRIPTION(('Schemarick 3D board export'),'2;1');",
    `FILE_NAME('${name}.step','1970-01-01T00:00:00',(''),(''),'Schemarick Studio','Schemarick','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
    'ENDSEC;',
    'DATA;',
    ...lines,
    'ENDSEC;',
    'END-ISO-10303-21;',
    ''
  ].join('\n');
}
