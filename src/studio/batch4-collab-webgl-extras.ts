/* Batch 4: Real-time CRDT collab & presence cursors, student submissions, File System Access backup,
 * cloud sync adapters, tutorial narration, pop-out windows, keyboard-only wiring, plugin API,
 * failure-mode case studies, PWM vs DAC audio, WebGL P3D textures, GLSL shaders & WebGPU compute.
 * Strict TypeScript, zero dependencies.
 */

// 0401. Real-time multiplayer circuit editing (CRDT / WebSocket op envelope)
export interface CrdtCircuitOp {
  lamport: number;
  peerId: string;
  entityId: string;
  action: 'upsert' | 'delete';
  payload?: Record<string, unknown>;
}

export class LwwCircuitCrdt {
  private clock = 0;
  private entries = new Map<string, CrdtCircuitOp>();

  apply(op: CrdtCircuitOp): boolean {
    this.clock = Math.max(this.clock, op.lamport);
    const cur = this.entries.get(op.entityId);
    if (cur && (cur.lamport > op.lamport || (cur.lamport === op.lamport && cur.peerId > op.peerId))) {
      return false;
    }
    this.entries.set(op.entityId, op);
    return true;
  }

  localUpsert(peerId: string, entityId: string, payload: Record<string, unknown>): CrdtCircuitOp {
    const op: CrdtCircuitOp = { lamport: ++this.clock, peerId, entityId, action: 'upsert', payload };
    this.entries.set(entityId, op);
    return op;
  }

  snapshot(): Record<string, Record<string, unknown>> {
    const out: Record<string, Record<string, unknown>> = {};
    for (const [id, op] of this.entries) {
      if (op.action === 'upsert' && op.payload) out[id] = op.payload;
    }
    return out;
  }
}

// 0402. Live cursors & presence avatars for collaborators
export interface CollaboratorPresence {
  peerId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  lastSeenMs: number;
}

export function pruneStalePresence(peers: ReadonlyArray<CollaboratorPresence>, nowMs: number, ttlMs = 15000): CollaboratorPresence[] {
  return peers.filter((p) => nowMs - p.lastSeenMs <= ttlMs);
}

// 0412. Student submission gallery & progress tracker
export interface StudentSubmission {
  studentId: string;
  name: string;
  assignmentId: string;
  score: number;
  passedChecks: number;
  totalChecks: number;
  submittedAt: number;
}

export function summarizeClassProgress(subs: ReadonlyArray<StudentSubmission>): { count: number; avgScore: number; passRate: number } {
  if (subs.length === 0) return { count: 0, avgScore: 0, passRate: 0 };
  const avgScore = subs.reduce((s, x) => s + x.score, 0) / subs.length;
  const passed = subs.filter((x) => x.totalChecks > 0 && x.passedChecks === x.totalChecks).length;
  return { count: subs.length, avgScore: Number(avgScore.toFixed(1)), passRate: Number(((passed / subs.length) * 100).toFixed(1)) };
}

// 0417. Auto-backup to local folder (File System Access API helper)
export function supportsFileSystemAccess(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

export function formatBackupFilename(projectName: string, now = new Date()): string {
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';
  const stamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return `${slug}-${stamp}.schemarick.json`;
}

// 0418. Google Drive / Dropbox / GitHub repo two-way sync descriptors
export type CloudSyncProvider = 'github' | 'gdrive' | 'dropbox';

export function buildCloudSyncState(provider: CloudSyncProvider, remotePath: string, localRev: string, remoteRev: string) {
  const status = localRev === remoteRev ? 'synced' : 'diverged';
  return { provider, remotePath, localRev, remoteRev, status, checkedAt: Date.now() };
}

// 0435. Audio narration cues optional for tutorial playback
export function buildNarrationCue(stepIndex: number, text: string, rate = 1.0) {
  return { stepIndex, text: text.trim(), rate: Math.max(0.5, Math.min(2.0, rate)), lang: 'en-US' };
}

// 0441. Multi-monitor pop-out windows (Code, Serial, Scope, PCB)
export type PopoutPaneKind = 'code' | 'serial' | 'scope' | 'pcb';

export function buildPopoutWindowUrl(kind: PopoutPaneKind, projectId: string): string {
  return `/studio?popout=${encodeURIComponent(kind)}&project=${encodeURIComponent(projectId)}`;
}

// 0444. Complete keyboard-only wiring mode without mouse
export interface KeyboardWiringCursor {
  pinIndex: number;
  sourcePin: string | null;
  totalPins: number;
}

export function stepKeyboardWiringCursor(
  state: KeyboardWiringCursor,
  key: 'ArrowRight' | 'ArrowLeft' | 'Enter' | 'Escape',
  pinIds: ReadonlyArray<string>
): { state: KeyboardWiringCursor; completedWire?: { from: string; to: string } } {
  if (pinIds.length === 0) return { state };
  if (key === 'ArrowRight') {
    return { state: { ...state, pinIndex: (state.pinIndex + 1) % pinIds.length, totalPins: pinIds.length } };
  }
  if (key === 'ArrowLeft') {
    return { state: { ...state, pinIndex: (state.pinIndex - 1 + pinIds.length) % pinIds.length, totalPins: pinIds.length } };
  }
  if (key === 'Escape') {
    return { state: { ...state, sourcePin: null } };
  }
  const active = pinIds[state.pinIndex];
  if (active === undefined) return { state };
  if (!state.sourcePin) {
    return { state: { ...state, sourcePin: active } };
  }
  if (state.sourcePin === active) return { state: { ...state, sourcePin: null } };
  return { state: { ...state, sourcePin: null }, completedWire: { from: state.sourcePin, to: active } };
}

// 0447. Plugin/extension API for custom Studio panels
export interface StudioPluginPanel {
  id: string;
  title: string;
  mount: (container: HTMLElement) => void | (() => void);
}

export class StudioPluginRegistry {
  private panels = new Map<string, StudioPluginPanel>();
  register(panel: StudioPluginPanel): void { this.panels.set(panel.id, panel); }
  unregister(id: string): void { this.panels.delete(id); }
  list(): StudioPluginPanel[] { return Array.from(this.panels.values()); }
}

// 0449. Headless screenshot generator config for GitHub Actions PRs
export function buildPrScreenshotJobConfig(projectPath: string, outDir = 'artifacts/screenshots') {
  return { projectPath, outDir, views: ['breadboard', 'schematic', 'pcb'] as const, viewport: { width: 1280, height: 720 } };
}

// 0450. Automated pinout accuracy audit against vendor revisions
export function auditPinoutRevision(
  localPins: ReadonlyArray<string>,
  vendorPins: ReadonlyArray<string>
): { match: boolean; missing: string[]; extra: string[] } {
  const localSet = new Set(localPins.map((p) => p.toUpperCase()));
  const vendorSet = new Set(vendorPins.map((p) => p.toUpperCase()));
  const missing = vendorPins.filter((p) => !localSet.has(p.toUpperCase()));
  const extra = localPins.filter((p) => !vendorSet.has(p.toUpperCase()));
  return { match: missing.length === 0 && extra.length === 0, missing, extra };
}

// 0482. Real-world failure-mode case studies per component family
export const FAILURE_MODE_CASE_STUDIES: ReadonlyArray<{ family: string; mode: string; rootCause: string; mitigation: string }> = [
  { family: 'Electrolytic Capacitor', mode: 'Vent bulging / short', rootCause: 'Reverse polarity or ripple current overheating', mitigation: 'Verify polarity stripe and derate voltage by 20%+' },
  { family: 'MOSFET', mode: 'Gate oxide punch-through', rootCause: 'ESD or Vgs spike exceeding ±20V', mitigation: 'Add gate pull-down and TVS/Zener clamp' },
  { family: 'Linear Regulator', mode: 'Thermal shutdown oscillation', rootCause: 'Excessive (Vin - Vout) * Iload dissipation', mitigation: 'Add heatsink or switch to buck converter' },
  { family: 'Inductive Relay Coil', mode: 'MCU reset / driver destruction', rootCause: 'Flyback voltage spike when switching off', mitigation: 'Place reverse-biased flyback diode across coil' }
];

// 0486. PWM vs DAC audio quality A/B comparison helper
export function computePwmVsDacSnrDb(pwmBits: number, dacBits: number): { pwmSnrDb: number; dacSnrDb: number; deltaDb: number } {
  const snr = (bits: number) => Number((6.02 * bits + 1.76).toFixed(2));
  const pwmSnrDb = snr(pwmBits);
  const dacSnrDb = snr(dacBits);
  return { pwmSnrDb, dacSnrDb, deltaDb: Number((dacSnrDb - pwmSnrDb).toFixed(2)) };
}

// 0551. P3D WebGL hardware-accelerated 3D rendering mode descriptor
export interface P3dRenderState {
  mode: 'P3D';
  webglVersion: 1 | 2;
  antialias: boolean;
  depthTest: boolean;
  clearColor: [number, number, number, number];
}

export function createP3dRenderState(antialias = true): P3dRenderState {
  return { mode: 'P3D', webglVersion: 2, antialias, depthTest: true, clearColor: [0.05, 0.07, 0.1, 1] };
}

// 0561. texture() mapping live PImage or PGraphics onto 3D meshes
export function buildTextureBindingDescriptor(sourceId: string, wrap: 'REPEAT' | 'CLAMP' = 'CLAMP') {
  return { sourceId, target: 'TEXTURE_2D', wrapS: wrap, wrapT: wrap, flipY: true };
}

// 0566. Custom GLSL vertex & fragment shader editor (loadShader)
export const DEFAULT_GLSL_VERTEX = `attribute vec3 aPosition;
attribute vec2 aTexCoord;
varying vec2 vUv;
void main() {
  vUv = aTexCoord;
  gl_Position = vec4(aPosition, 1.0);
}`;

export const DEFAULT_GLSL_FRAGMENT = `precision mediump float;
uniform float uTime;
uniform vec2 uResolution;
varying vec2 vUv;
void main() {
  vec3 col = 0.5 + 0.5 * cos(uTime + vUv.xyx + vec3(0.0, 2.0, 4.0));
  gl_FragColor = vec4(col, 1.0);
}`;

// 0571. Depth-buffer shadow mapping for directional lights
export function createShadowMapConfig(resolution = 1024, bias = 0.0005) {
  return { width: resolution, height: resolution, bias, pcfSoftShadows: true };
}

// 0573. Particle instancing buffer layout for 100k+ GPU particles at 60 FPS
export function allocateInstancedParticleBuffer(count: number): { count: number; floatsPerParticle: number; data: Float32Array } {
  const floatsPerParticle = 8; // x, y, z, vx, vy, vz, life, size
  return { count, floatsPerParticle, data: new Float32Array(Math.max(1, count) * floatsPerParticle) };
}

// 0578. Skybox / HDRI environment map reflection loader
export function createEnvironmentMapConfig(preset: 'studio' | 'sunset' | 'warehouse' | 'night') {
  const intensity = preset === 'studio' ? 1.15 : preset === 'sunset' ? 0.9 : preset === 'warehouse' ? 0.8 : 0.45;
  return { preset, intensity, pmrem: true };
}

// 0580. WebGPU experimental backend toggle for heavy compute
export function isWebGpuAvailable(): boolean {
  return typeof navigator !== 'undefined' && 'gpu' in navigator;
}

// 0581. Compute shader particle/physics demo templates
export const WGSL_PARTICLE_COMPUTE_TEMPLATE = `@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  // Update particle position using velocity and dt
}`;

// 0594. Inline GLSL syntax highlighting & autocomplete keywords
export const GLSL_KEYWORDS: ReadonlyArray<string> = [
  'attribute', 'uniform', 'varying', 'precision', 'highp', 'mediump', 'lowp',
  'vec2', 'vec3', 'vec4', 'mat3', 'mat4', 'sampler2D', 'void', 'float', 'int',
  'gl_Position', 'gl_FragColor', 'mix', 'clamp', 'smoothstep', 'dot', 'cross', 'normalize', 'texture2D'
];

export function autocompleteGlslToken(prefix: string): string[] {
  const p = prefix.trim().toLowerCase();
  if (!p) return [];
  return GLSL_KEYWORDS.filter((k) => k.toLowerCase().startsWith(p));
}
