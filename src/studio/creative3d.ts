/* Processing-inspired 3D math, camera, projection & mesh builders (strict TypeScript, zero deps).
   Produces indexed triangle meshes ready for WebGL or `.obj`/`.stl` export. */

type Vec3 = [number, number, number];
type Mat4 = Float32Array;

interface Mesh3D {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
}

export function perspectiveMatrix(fovRad: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / Math.max(aspect, 1e-6);
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}

export function orthoMatrix(left: number, right: number, bottom: number, top: number, near: number, far: number): Mat4 {
  const lr = 1 / (left - right);
  const bt = 1 / (bottom - top);
  const nf = 1 / (near - far);
  const m = new Float32Array(16);
  m[0] = -2 * lr;
  m[5] = -2 * bt;
  m[10] = 2 * nf;
  m[12] = (left + right) * lr;
  m[13] = (top + bottom) * bt;
  m[14] = (far + near) * nf;
  m[15] = 1;
  return m;
}

function sub3(a: Vec3, b: Vec3): Vec3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross3(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function dot3(a: Vec3, b: Vec3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function norm3(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** Right-handed `lookAt` view matrix (`camera(eye, center, up)`). */
export function lookAtMatrix(eye: Vec3, center: Vec3, up: Vec3 = [0, 1, 0]): Mat4 {
  const z = norm3(sub3(eye, center));
  const x = norm3(cross3(up, z));
  const y = cross3(z, x);
  const m = new Float32Array(16);
  m[0] = x[0]; m[1] = y[0]; m[2] = z[0]; m[3] = 0;
  m[4] = x[1]; m[5] = y[1]; m[6] = z[1]; m[7] = 0;
  m[8] = x[2]; m[9] = y[2]; m[10] = z[2]; m[11] = 0;
  m[12] = -dot3(x, eye);
  m[13] = -dot3(y, eye);
  m[14] = -dot3(z, eye);
  m[15] = 1;
  return m;
}

export function buildPlaneMesh(w = 1, h = 1): Mesh3D {
  const hw = w / 2;
  const hh = h / 2;
  return {
    positions: new Float32Array([-hw, -hh, 0, hw, -hh, 0, hw, hh, 0, -hw, hh, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3])
  };
}

export function buildBoxMesh(w = 1, h = 1, d = 1): Mesh3D {
  const x = w / 2, y = h / 2, z = d / 2;
  const faces: Array<{ n: Vec3; v: Vec3[] }> = [
    { n: [0, 0, 1], v: [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]] },
    { n: [0, 0, -1], v: [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]] },
    { n: [0, 1, 0], v: [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]] },
    { n: [0, -1, 0], v: [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]] },
    { n: [1, 0, 0], v: [[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]] },
    { n: [-1, 0, 0], v: [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]] }
  ];
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  faces.forEach((f, fi) => {
    const base = fi * 4;
    for (const v of f.v) { pos.push(v[0], v[1], v[2]); nrm.push(f.n[0], f.n[1], f.n[2]); }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  return { positions: new Float32Array(pos), normals: new Float32Array(nrm), indices: new Uint32Array(idx) };
}

export function buildSphereMesh(radius = 0.5, detailU = 24, detailV = 16): Mesh3D {
  const segU = Math.max(3, Math.round(detailU));
  const segV = Math.max(2, Math.round(detailV));
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  for (let v = 0; v <= segV; v++) {
    const phi = (v / segV) * Math.PI;
    const sp = Math.sin(phi), cp = Math.cos(phi);
    for (let u = 0; u <= segU; u++) {
      const th = (u / segU) * Math.PI * 2;
      const nx = Math.cos(th) * sp, ny = cp, nz = Math.sin(th) * sp;
      pos.push(nx * radius, ny * radius, nz * radius);
      nrm.push(nx, ny, nz);
    }
  }
  const stride = segU + 1;
  for (let v = 0; v < segV; v++) {
    for (let u = 0; u < segU; u++) {
      const a = v * stride + u;
      const b = a + stride;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return { positions: new Float32Array(pos), normals: new Float32Array(nrm), indices: new Uint32Array(idx) };
}

export function buildCylinderMesh(radius = 0.5, height = 1, detail = 24): Mesh3D {
  const seg = Math.max(3, Math.round(detail));
  const hh = height / 2;
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const th = (i / seg) * Math.PI * 2;
    const cx = Math.cos(th), sz = Math.sin(th);
    pos.push(cx * radius, -hh, sz * radius, cx * radius, hh, sz * radius);
    nrm.push(cx, 0, sz, cx, 0, sz);
  }
  for (let i = 0; i < seg; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  return { positions: new Float32Array(pos), normals: new Float32Array(nrm), indices: new Uint32Array(idx) };
}

export function buildConeMesh(radius = 0.5, height = 1, detail = 24): Mesh3D {
  const seg = Math.max(3, Math.round(detail));
  const hh = height / 2;
  const pos: number[] = [0, hh, 0];
  const nrm: number[] = [0, 1, 0];
  const idx: number[] = [];
  const slope = radius / Math.max(height, 1e-6);
  for (let i = 0; i <= seg; i++) {
    const th = (i / seg) * Math.PI * 2;
    const cx = Math.cos(th), sz = Math.sin(th);
    const n = norm3([cx, slope, sz]);
    pos.push(cx * radius, -hh, sz * radius);
    nrm.push(n[0], n[1], n[2]);
  }
  for (let i = 1; i <= seg; i++) idx.push(0, i + 1, i);
  return { positions: new Float32Array(pos), normals: new Float32Array(nrm), indices: new Uint32Array(idx) };
}

export function buildTorusMesh(majorR = 0.6, minorR = 0.2, detailU = 24, detailV = 14): Mesh3D {
  const su = Math.max(3, Math.round(detailU));
  const sv = Math.max(3, Math.round(detailV));
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  for (let u = 0; u <= su; u++) {
    const th = (u / su) * Math.PI * 2;
    const ct = Math.cos(th), st = Math.sin(th);
    for (let v = 0; v <= sv; v++) {
      const ph = (v / sv) * Math.PI * 2;
      const cp = Math.cos(ph), sp = Math.sin(ph);
      const r = majorR + minorR * cp;
      pos.push(r * ct, minorR * sp, r * st);
      nrm.push(cp * ct, sp, cp * st);
    }
  }
  const stride = sv + 1;
  for (let u = 0; u < su; u++) {
    for (let v = 0; v < sv; v++) {
      const a = u * stride + v;
      const b = a + stride;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  return { positions: new Float32Array(pos), normals: new Float32Array(nrm), indices: new Uint32Array(idx) };
}

/** Ray-sphere intersection returning nearest positive hit distance `t`, or `null`. */
export function intersectRaySphere(origin: Vec3, dir: Vec3, center: Vec3, radius: number): number | null {
  const oc = sub3(origin, center);
  const a = dot3(dir, dir);
  const b = 2 * dot3(oc, dir);
  const c = dot3(oc, oc) - radius * radius;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t >= 0 ? t : null;
}

/** Export a `Mesh3D` to Wavefront OBJ text. */
export function exportMeshObj(mesh: Mesh3D, name = 'schemarick_mesh'): string {
  const lines = [`# ${name}`];
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const x = mesh.positions[i] ?? 0;
    const y = mesh.positions[i + 1] ?? 0;
    const z = mesh.positions[i + 2] ?? 0;
    lines.push(`v ${x.toFixed(4)} ${y.toFixed(4)} ${z.toFixed(4)}`);
  }
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = mesh.indices[i] ?? 0;
    const b = mesh.indices[i + 1] ?? 0;
    const c = mesh.indices[i + 2] ?? 0;
    lines.push(`f ${a + 1} ${b + 1} ${c + 1}`);
  }
  return lines.join('\n') + '\n';
}

/** Export a `Mesh3D` to ASCII STL text. */
export function exportMeshStl(mesh: Mesh3D, name = 'schemarick_mesh'): string {
  const lines = [`solid ${name}`];
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = (mesh.indices[i] ?? 0) * 3;
    const b = (mesh.indices[i + 1] ?? 0) * 3;
    const c = (mesh.indices[i + 2] ?? 0) * 3;
    const p = mesh.positions;
    const pa: Vec3 = [p[a] ?? 0, p[a + 1] ?? 0, p[a + 2] ?? 0];
    const pb: Vec3 = [p[b] ?? 0, p[b + 1] ?? 0, p[b + 2] ?? 0];
    const pc: Vec3 = [p[c] ?? 0, p[c + 1] ?? 0, p[c + 2] ?? 0];
    const ab = sub3(pb, pa);
    const ac = sub3(pc, pa);
    const n = norm3(cross3(ab, ac));
    lines.push(
      `facet normal ${(n[0] ?? 0).toFixed(4)} ${(n[1] ?? 0).toFixed(4)} ${(n[2] ?? 0).toFixed(4)}`,
      '  outer loop',
      `    vertex ${pa[0].toFixed(4)} ${pa[1].toFixed(4)} ${pa[2].toFixed(4)}`,
      `    vertex ${pb[0].toFixed(4)} ${pb[1].toFixed(4)} ${pb[2].toFixed(4)}`,
      `    vertex ${pc[0].toFixed(4)} ${pc[1].toFixed(4)} ${pc[2].toFixed(4)}`,
      '  endloop',
      'endfacet'
    );
  }
  lines.push(`endsolid ${name}`);
  return lines.join('\n') + '\n';
}

/** Axis-aligned bounding box of a `Mesh3D`. */
export function computeMeshBounds(mesh: Mesh3D): { min: Vec3; max: Vec3; center: Vec3; size: Vec3 } {
  const p = mesh.positions;
  if (!p.length) return { min: [0, 0, 0], max: [0, 0, 0], center: [0, 0, 0], size: [0, 0, 0] };
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i] ?? 0;
    const y = p[i + 1] ?? 0;
    const z = p[i + 2] ?? 0;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  return {
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
    center: [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2],
    size: [maxX - minX, maxY - minY, maxZ - minZ]
  };
}

/** Parse a Wavefront `.obj` string (vertices + triangle/quad faces) into a `Mesh3D`. */
export function parseObjMesh(objText: string): Mesh3D {
  const pos: number[] = [];
  const idx: number[] = [];
  for (const raw of objText.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    if (parts[0] === 'v' && parts.length >= 4) {
      pos.push(parseFloat(parts[1] ?? '') || 0, parseFloat(parts[2] ?? '') || 0, parseFloat(parts[3] ?? '') || 0);
    } else if (parts[0] === 'f' && parts.length >= 4) {
      const fIdx = parts.slice(1).map((t) => Math.max(0, (parseInt(t.split('/')[0] ?? '', 10) || 1) - 1));
      for (let i = 1; i + 1 < fIdx.length; i++) idx.push(fIdx[0] ?? 0, fIdx[i] ?? 0, fIdx[i + 1] ?? 0);
    }
  }
  return { positions: new Float32Array(pos), normals: new Float32Array(pos.length), indices: new Uint32Array(idx) };
}

/** Parse an ASCII `.stl` string into an indexed `Mesh3D`. */
export function parseAsciiStlMesh(stlText: string): Mesh3D {
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  const vRe = /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g;
  let m: RegExpExecArray | null;
  let count = 0;
  while ((m = vRe.exec(stlText)) !== null) {
    pos.push(parseFloat(m[1] ?? '') || 0, parseFloat(m[2] ?? '') || 0, parseFloat(m[3] ?? '') || 0);
    nrm.push(0, 1, 0);
    idx.push(count++);
  }
  return { positions: new Float32Array(pos), normals: new Float32Array(nrm), indices: new Uint32Array(idx) };
}

/** Build a 3D heightmap terrain mesh from a `(x, z) => height` function. */
export function buildTerrainMesh(
  cols: number,
  rows: number,
  scale = 1,
  heightFn: (x: number, z: number) => number = () => 0
): Mesh3D {
  const c = Math.max(1, Math.round(cols));
  const r = Math.max(1, Math.round(rows));
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  for (let z = 0; z <= r; z++) {
    for (let x = 0; x <= c; x++) {
      const px = (x - c / 2) * scale;
      const pz = (z - r / 2) * scale;
      pos.push(px, heightFn(x, z), pz);
      nrm.push(0, 1, 0);
    }
  }
  const stride = c + 1;
  for (let z = 0; z < r; z++) {
    for (let x = 0; x < c; x++) {
      const a = z * stride + x;
      const b = a + stride;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  return { positions: new Float32Array(pos), normals: new Float32Array(nrm), indices: new Uint32Array(idx) };
}

/** Compute smooth area-weighted per-vertex normals for an indexed `Mesh3D`. */
export function computeVertexNormals(mesh: Mesh3D): Float32Array {
  const nrm = new Float32Array(mesh.positions.length);
  const p = mesh.positions;
  const idx = mesh.indices;
  for (let i = 0; i < idx.length; i += 3) {
    const a = (idx[i] ?? 0) * 3;
    const b = (idx[i + 1] ?? 0) * 3;
    const c = (idx[i + 2] ?? 0) * 3;
    const pa: Vec3 = [p[a] ?? 0, p[a + 1] ?? 0, p[a + 2] ?? 0];
    const pb: Vec3 = [p[b] ?? 0, p[b + 1] ?? 0, p[b + 2] ?? 0];
    const pc: Vec3 = [p[c] ?? 0, p[c + 1] ?? 0, p[c + 2] ?? 0];
    const ab = sub3(pb, pa);
    const ac = sub3(pc, pa);
    const fn = cross3(ab, ac);
    const fx = fn[0] ?? 0, fy = fn[1] ?? 0, fz = fn[2] ?? 0;
    nrm[a] = (nrm[a] ?? 0) + fx; nrm[a + 1] = (nrm[a + 1] ?? 0) + fy; nrm[a + 2] = (nrm[a + 2] ?? 0) + fz;
    nrm[b] = (nrm[b] ?? 0) + fx; nrm[b + 1] = (nrm[b + 1] ?? 0) + fy; nrm[b + 2] = (nrm[b + 2] ?? 0) + fz;
    nrm[c] = (nrm[c] ?? 0) + fx; nrm[c + 1] = (nrm[c + 1] ?? 0) + fy; nrm[c + 2] = (nrm[c + 2] ?? 0) + fz;
  }
  for (let i = 0; i < nrm.length; i += 3) {
    const x = nrm[i] ?? 0, y = nrm[i + 1] ?? 0, z = nrm[i + 2] ?? 0;
    const l = Math.hypot(x, y, z);
    if (l > 1e-12) { nrm[i] = x / l; nrm[i + 1] = y / l; nrm[i + 2] = z / l; }
  }
  return nrm;
}

/** Extract deduplicated edge vertex index pairs for wireframe overlay rendering. */
export function extractWireframeEdges(mesh: Mesh3D): Uint32Array {
  const seen = new Set<string>();
  const edges: number[] = [];
  const add = (u: number, v: number) => {
    const a = Math.min(u, v), b = Math.max(u, v);
    const key = `${a}:${b}`;
    if (!seen.has(key)) { seen.add(key); edges.push(a, b); }
  };
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const a = mesh.indices[i] ?? 0, b = mesh.indices[i + 1] ?? 0, c = mesh.indices[i + 2] ?? 0;
    add(a, b); add(b, c); add(c, a);
  }
  return new Uint32Array(edges);
}

/** Processing-style custom mesh builder (`beginShape` / `normal` / `vertex` / `endShape`). */
export class MeshBuilder3D {
  private mode: 'TRIANGLES' | 'TRIANGLE_STRIP' | 'QUADS' = 'TRIANGLES';
  private pos: number[] = [];
  private nrm: number[] = [];
  private curNormal: Vec3 = [0, 0, 1];

  beginShape(mode: 'TRIANGLES' | 'TRIANGLE_STRIP' | 'QUADS' = 'TRIANGLES'): this {
    this.mode = mode;
    this.pos = [];
    this.nrm = [];
    return this;
  }

  normal(nx: number, ny: number, nz: number): this {
    this.curNormal = norm3([nx, ny, nz]);
    return this;
  }

  vertex(x: number, y: number, z: number): this {
    this.pos.push(x, y, z);
    this.nrm.push(this.curNormal[0], this.curNormal[1], this.curNormal[2]);
    return this;
  }

  endShape(): Mesh3D {
    const count = Math.floor(this.pos.length / 3);
    const idx: number[] = [];
    if (this.mode === 'TRIANGLE_STRIP') {
      for (let i = 0; i + 2 < count; i++) {
        if (i % 2 === 0) idx.push(i, i + 1, i + 2);
        else idx.push(i + 1, i, i + 2);
      }
    } else if (this.mode === 'QUADS') {
      for (let i = 0; i + 3 < count; i += 4) idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
    } else {
      for (let i = 0; i + 2 < count; i += 3) idx.push(i, i + 1, i + 2);
    }
    return {
      positions: new Float32Array(this.pos),
      normals: new Float32Array(this.nrm),
      indices: new Uint32Array(idx)
    };
  }
}

/** Unit quaternion class for gimbal-lock-free 3D rotations. */
export class Quat {
  x: number; y: number; z: number; w: number;

  constructor(x = 0, y = 0, z = 0, w = 1) {
    this.x = x; this.y = y; this.z = z; this.w = w;
  }

  static fromAxisAngle(axis: Vec3, rad: number): Quat {
    const n = norm3(axis);
    const half = rad / 2;
    const s = Math.sin(half);
    return new Quat(n[0] * s, n[1] * s, n[2] * s, Math.cos(half));
  }

  static fromEuler(pitch: number, yaw: number, roll: number): Quat {
    const cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2);
    const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2);
    const cr = Math.cos(roll / 2), sr = Math.sin(roll / 2);
    return new Quat(
      sr * cp * cy - cr * sp * sy,
      cr * sp * cy + sr * cp * sy,
      cr * cp * sy - sr * sp * cy,
      cr * cp * cy + sr * sp * sy
    );
  }

  normalize(): this {
    const l = Math.hypot(this.x, this.y, this.z, this.w) || 1;
    this.x /= l; this.y /= l; this.z /= l; this.w /= l;
    return this;
  }

  multiply(q: Quat): Quat {
    return new Quat(
      this.w * q.x + this.x * q.w + this.y * q.z - this.z * q.y,
      this.w * q.y - this.x * q.z + this.y * q.w + this.z * q.x,
      this.w * q.z + this.x * q.y - this.y * q.x + this.z * q.w,
      this.w * q.w - this.x * q.x - this.y * q.y - this.z * q.z
    );
  }

  toMat4(): Mat4 {
    const { x, y, z, w } = this;
    const xx = x * x, yy = y * y, zz = z * z;
    const xy = x * y, xz = x * z, yz = y * z;
    const wx = w * x, wy = w * y, wz = w * z;
    return new Float32Array([
      1 - 2 * (yy + zz), 2 * (xy + wz),     2 * (xz - wy),     0,
      2 * (xy - wz),     1 - 2 * (xx + zz), 2 * (yz + wx),     0,
      2 * (xz + wy),     2 * (yz - wx),     1 - 2 * (xx + yy), 0,
      0,                 0,                 0,                 1
    ]);
  }
}

type ToneMapMode = 'linear' | 'reinhard' | 'aces';

/** Apply scalar HDR tone-mapping (`linear`, `reinhard`, or ACES Filmic). */
export function toneMap(x: number, mode: ToneMapMode = 'aces'): number {
  const v = Math.max(0, x);
  if (mode === 'linear') return Math.min(1, v);
  if (mode === 'reinhard') return v / (1 + v);
  const a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return Math.max(0, Math.min(1, (v * (a * v + b)) / (v * (c * v + d) + e)));
}

/** Wrap a Schemarick fragment shader body using `time`/`resolution`/`mouse` into Shadertoy format. */
export function exportToShadertoy(fragBody: string): string {
  return [
    '// Exported from Schemarick Studio -> Shadertoy compatible',
    'void mainImage(out vec4 fragColor, in vec2 fragCoord) {',
    '  float time = iTime;',
    '  vec2 resolution = iResolution.xy;',
    '  vec2 mouse = iMouse.xy;',
    fragBody,
    '}',
    ''
  ].join('\n');
}
