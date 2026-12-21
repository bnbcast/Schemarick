/* Browser capability detection with explicit degradation paths (hardening 0045).
 *
 * The Studio must keep working when WebGL2, WebGPU, WebSerial, SharedArrayBuffer
 * or OffscreenCanvas are missing (older browsers, private mode, non-secure
 * origins, embedded webviews). Detection is a pure function over an injected
 * environment so Node tests can exercise every combination, and the report
 * tells the UI which fallback to use instead of silently failing.
 */

export type BrowserCapability =
  | 'webgl2'
  | 'webgpu'
  | 'webserial'
  | 'webusb'
  | 'clipboard'
  | 'shared-array-buffer'
  | 'offscreen-canvas'
  | 'web-audio'
  | 'web-worker'
  | 'indexeddb'
  | 'local-storage'
  | 'wasm'
  | 'file-system-access'
  | 'notifications';

export interface BrowserEnvironment {
  /** `globalThis.navigator`-like object. */
  navigator?: {
    gpu?: unknown;
    serial?: unknown;
    usb?: unknown;
    clipboard?: unknown;
    storage?: { getDirectory?: unknown };
  };
  WebGL2RenderingContext?: unknown;
  WebAssembly?: unknown;
  SharedArrayBuffer?: unknown;
  OffscreenCanvas?: unknown;
  AudioContext?: unknown;
  Worker?: unknown;
  indexedDB?: unknown;
  localStorage?: unknown;
  Notification?: unknown;
  /** `globalThis.crossOriginIsolated` (SharedArrayBuffer needs it in browsers). */
  crossOriginIsolated?: boolean;
  /** `globalThis.isSecureContext`; WebSerial/USB/clipboard require it. */
  isSecureContext?: boolean;
}

export interface CapabilityState {
  supported: boolean;
  /** True when the API exists but the context blocks it (e.g. non-secure origin). */
  blocked: boolean;
  reason?: string;
}

export interface DegradationPlan {
  renderer3d: 'webgl2' | 'webgpu' | 'canvas2d';
  serial: 'webserial' | 'none';
  storage: 'indexeddb' | 'local-storage' | 'memory';
  /** SharedArrayBuffer vs structured-clone copy for worker payloads. */
  workerTransfer: 'shared-array-buffer' | 'copy';
  canvas: 'offscreen' | 'main-thread';
  audio: 'web-audio' | 'silent';
  worker: 'worker' | 'main-thread';
}

export interface CapabilityReport {
  capabilities: Record<BrowserCapability, CapabilityState>;
  missing: BrowserCapability[];
  degradation: DegradationPlan;
}

const ALL_CAPABILITIES: readonly BrowserCapability[] = Object.freeze([
  'webgl2', 'webgpu', 'webserial', 'webusb', 'clipboard', 'shared-array-buffer',
  'offscreen-canvas', 'web-audio', 'web-worker', 'indexeddb', 'local-storage',
  'wasm', 'file-system-access', 'notifications'
]);

function state(supported: boolean, blocked = false, reason?: string): CapabilityState {
  return { supported, blocked, ...(reason !== undefined ? { reason } : {}) };
}

/** Default environment: reads globalThis only, never imports DOM globals. */
export function currentBrowserEnvironment(): BrowserEnvironment {
  const g = globalThis as unknown as BrowserEnvironment & { navigator?: BrowserEnvironment['navigator'] };
  return {
    ...(g.navigator ? { navigator: g.navigator } : {}),
    ...(g.WebGL2RenderingContext ? { WebGL2RenderingContext: g.WebGL2RenderingContext } : {}),
    ...(g.WebAssembly ? { WebAssembly: g.WebAssembly } : {}),
    ...(g.SharedArrayBuffer ? { SharedArrayBuffer: g.SharedArrayBuffer } : {}),
    ...(g.OffscreenCanvas ? { OffscreenCanvas: g.OffscreenCanvas } : {}),
    ...(g.AudioContext ? { AudioContext: g.AudioContext } : {}),
    ...(g.Worker ? { Worker: g.Worker } : {}),
    ...(g.indexedDB ? { indexedDB: g.indexedDB } : {}),
    ...(g.localStorage ? { localStorage: g.localStorage } : {}),
    ...(g.Notification ? { Notification: g.Notification } : {}),
    crossOriginIsolated: g.crossOriginIsolated ?? false,
    isSecureContext: g.isSecureContext ?? false
  };
}

/** Detect every capability and derive the fallback plan used by the UI. */
export function detectBrowserCapabilities(env: BrowserEnvironment = currentBrowserEnvironment()): CapabilityReport {
  const secure = env.isSecureContext ?? false;
  const nav = env.navigator;
  const secureOnly = (present: boolean): CapabilityState =>
    present ? (secure ? state(true) : state(false, true, 'requires a secure context (https or localhost)')) : state(false, false, 'API not available');

  const capabilities: Record<BrowserCapability, CapabilityState> = {
    webgl2: env.WebGL2RenderingContext ? state(true) : state(false, false, 'WebGL2 unavailable; 2D canvas fallback'),
    webgpu: nav?.gpu ? state(true) : state(false, false, 'WebGPU unavailable; WebGL2/canvas fallback'),
    webserial: secureOnly(!!nav?.serial),
    webusb: secureOnly(!!nav?.usb),
    clipboard: secureOnly(!!nav?.clipboard),
    'shared-array-buffer': env.SharedArrayBuffer
      ? (env.crossOriginIsolated ? state(true) : state(false, true, 'SharedArrayBuffer requires cross-origin isolation; using copies'))
      : state(false, false, 'SharedArrayBuffer unavailable; using structured-clone copies'),
    'offscreen-canvas': env.OffscreenCanvas ? state(true) : state(false, false, 'OffscreenCanvas unavailable; rendering on the main thread'),
    'web-audio': env.AudioContext ? state(true) : state(false, false, 'Web Audio unavailable; audio stays silent'),
    'web-worker': env.Worker ? state(true) : state(false, false, 'Web Workers unavailable; running inline'),
    indexeddb: env.indexedDB ? state(true) : state(false, false, 'IndexedDB unavailable; autosave falls back to localStorage'),
    'local-storage': env.localStorage ? state(true) : state(false, false, 'localStorage unavailable; in-memory fallback'),
    wasm: env.WebAssembly ? state(true) : state(false, false, 'WebAssembly unavailable; pure-JS solver fallback'),
    'file-system-access': secureOnly(!!nav?.storage?.getDirectory),
    notifications: secureOnly(!!env.Notification)
  };

  const missing = ALL_CAPABILITIES.filter((capability) => !capabilities[capability].supported);
  const degradation: DegradationPlan = {
    renderer3d: capabilities.webgl2.supported ? 'webgl2' : capabilities.webgpu.supported ? 'webgpu' : 'canvas2d',
    serial: capabilities.webserial.supported ? 'webserial' : 'none',
    storage: capabilities.indexeddb.supported ? 'indexeddb' : capabilities['local-storage'].supported ? 'local-storage' : 'memory',
    workerTransfer: capabilities['shared-array-buffer'].supported ? 'shared-array-buffer' : 'copy',
    canvas: capabilities['offscreen-canvas'].supported ? 'offscreen' : 'main-thread',
    audio: capabilities['web-audio'].supported ? 'web-audio' : 'silent',
    worker: capabilities['web-worker'].supported ? 'worker' : 'main-thread'
  };

  return { capabilities, missing, degradation };
}

export function hasCapability(report: CapabilityReport, capability: BrowserCapability): boolean {
  return report.capabilities[capability].supported;
}

/** One-line summary for the About/Support panel. */
export function describeCapabilities(report: CapabilityReport): string {
  if (report.missing.length === 0) return 'All optional browser APIs available.';
  return `Degraded: ${report.missing.join(', ')}. Fallbacks: 3D=${report.degradation.renderer3d}, storage=${report.degradation.storage}, serial=${report.degradation.serial}.`;
}
