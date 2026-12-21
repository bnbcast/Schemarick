/* 3D orbit camera, lights, PBR materials, uniforms, fog, L-systems & instancing helpers (strict TS, zero deps). */

/** Interactive spherical orbit camera controller (`drag()` and `zoom()`). */
export class OrbitCameraState {
  public yawRad = 0.785;
  public pitchRad = 0.55;
  public radius = 12;

  drag(dx: number, dy: number, sensitivity = 0.008): void {
    this.yawRad += dx * sensitivity;
    this.pitchRad = Math.max(-1.45, Math.min(1.45, this.pitchRad + dy * sensitivity));
  }

  zoom(delta: number): void {
    this.radius = Math.max(1.5, Math.min(200, this.radius + delta));
  }

  getEyePosition(): [number, number, number] {
    const cp = Math.cos(this.pitchRad);
    return [
      this.radius * cp * Math.cos(this.yawRad),
      this.radius * Math.sin(this.pitchRad),
      this.radius * cp * Math.sin(this.yawRad)
    ];
  }
}

interface LightSpec {
  type: 'ambient' | 'directional' | 'point' | 'spot';
  color: [number, number, number];
  intensity: number;
  position?: [number, number, number] | undefined;
  direction?: [number, number, number] | undefined;
  coneAngleDeg?: number | undefined;
}

export function createLight(type: LightSpec['type'], opts?: Partial<Omit<LightSpec, 'type'>>): LightSpec {
  return {
    type,
    color: opts?.color ?? [1, 1, 1],
    intensity: opts?.intensity ?? 1,
    position: opts?.position,
    direction: opts?.direction,
    coneAngleDeg: opts?.coneAngleDeg
  };
}

/** Default 3-point studio lighting rig (key, fill, and rim lights). */
export function defaultThreePointLights(): LightSpec[] {
  return [
    createLight('ambient', { color: [0.22, 0.24, 0.28], intensity: 0.6 }),
    createLight('directional', { color: [1.0, 0.96, 0.9], intensity: 1.2, direction: [1, -1.2, -0.8] }),
    createLight('directional', { color: [0.6, 0.75, 1.0], intensity: 0.55, direction: [-1, -0.5, 0.6] }),
    createLight('directional', { color: [0.9, 0.95, 1.0], intensity: 0.45, direction: [0, 0.6, 1] })
  ];
}

interface MaterialSpec {
  kind: 'normal' | 'ambient' | 'specular' | 'emissive';
  color: [number, number, number];
  shininess?: number;
}

export function createMaterial(kind: MaterialSpec['kind'], color: [number, number, number] = [0.8, 0.85, 0.9], shininess = 32): MaterialSpec {
  return { kind, color, shininess };
}

/** Convert Blinn-Phong specular shininess exponent to approximate PBR roughness (`0..1`). */
export function shininessToRoughness(shininess: number): number {
  const s = Math.max(0, shininess);
  return Math.round(Math.sqrt(2 / (s + 2)) * 1000) / 1000;
}

/** Standard built-in GLSL shader uniform bundle (`u_time`, `u_resolution`, `u_mouse`). */
export function createShaderUniforms(timeSec: number, width: number, height: number, mouseX = 0, mouseY = 0): {
  u_time: number;
  u_resolution: [number, number];
  u_mouse: [number, number];
} {
  return {
    u_time: timeSec,
    u_resolution: [width, height],
    u_mouse: [mouseX, mouseY]
  };
}

/** Compute screen-space linear atmospheric fog blend factor (`0`=clear, `1`=full fog). */
export function linearFogFactor(depth: number, nearDist: number, farDist: number): number {
  const span = Math.max(1e-6, farDist - nearDist);
  return Math.max(0, Math.min(1, (depth - nearDist) / span));
}

/** Expand a procedural L-system grammar string for botanical trees and fractals. */
export function expandLSystem(axiom: string, rules: Record<string, string>, iterations: number): string {
  let current = axiom;
  const steps = Math.max(0, Math.min(8, Math.floor(iterations)));
  for (let i = 0; i < steps; i++) {
    let next = '';
    for (const ch of current) next += rules[ch] ?? ch;
    current = next;
    if (current.length > 100000) break;
  }
  return current;
}

interface VectorArrow {
  origin: [number, number, number];
  tip: [number, number, number];
}

/** Sample a 3D vector field function over a grid into line-segment arrows. */
export function buildVectorFieldArrows(
  fieldFn: (x: number, y: number, z: number) => [number, number, number],
  min = -2,
  max = 2,
  step = 1,
  scale = 0.5
): VectorArrow[] {
  const out: VectorArrow[] = [];
  for (let x = min; x <= max; x += step) {
    for (let y = min; y <= max; y += step) {
      for (let z = min; z <= max; z += step) {
        const [vx, vy, vz] = fieldFn(x, y, z);
        out.push({ origin: [x, y, z], tip: [x + vx * scale, y + vy * scale, z + vz * scale] });
      }
    }
  }
  return out;
}

/** Pack translation offsets into a flat Float32Array of 4x4 column-major instance matrices. */
export function buildInstanceMatrices(positions: Array<[number, number, number]>): Float32Array {
  const mats = new Float32Array(positions.length * 16);
  for (let i = 0; i < positions.length; i++) {
    const o = i * 16;
    const p = positions[i];
    if (p === undefined) continue;
    const [x, y, z] = p;
    mats[o] = 1; mats[o + 5] = 1; mats[o + 10] = 1; mats[o + 15] = 1;
    mats[o + 12] = x; mats[o + 13] = y; mats[o + 14] = z;
  }
  return mats;
}

