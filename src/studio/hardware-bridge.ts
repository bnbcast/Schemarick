import { reportCaughtError } from './error-reporting.ts';
/* Browser hardware-bridge wrappers for interactive sketches & physical boards (strict TypeScript, zero deps).
   Gracefully degrades when APIs are unavailable (SSR / unsupported browsers). */

interface GamepadSnapshot {
  id: string;
  axes: number[];
  buttons: boolean[];
}

export interface HardwarePromptContext {
  secureContext: boolean;
  userActivation: boolean;
  origin: string | null;
  crossOriginFrame?: boolean;
  allowedOrigins?: string[] | undefined;
}

export interface HardwarePromptDecision {
  allowed: boolean;
  reason: string;
}

export interface HardwarePromptOptions {
  /** Optional exact origin allowlist; when set, the page origin must match one entry. */
  allowedOrigins?: string[];
}

/** Pure decision table for hardware permission prompts (secure context, user gesture, origin, framing). */
export function evaluateHardwarePrompt(ctx: HardwarePromptContext): HardwarePromptDecision {
  if (!ctx.secureContext) return { allowed: false, reason: 'Hardware access requires a secure context (HTTPS or localhost).' };
  if (!ctx.userActivation) return { allowed: false, reason: 'Hardware access must be requested by a direct user gesture (click or tap).' };
  if (!ctx.origin || ctx.origin === 'null') return { allowed: false, reason: 'Hardware access is not allowed from an opaque origin.' };
  if (ctx.allowedOrigins && ctx.allowedOrigins.length > 0 && !ctx.allowedOrigins.includes(ctx.origin)) {
    return { allowed: false, reason: `Origin ${ctx.origin} is not allowed to access hardware.` };
  }
  if (ctx.crossOriginFrame) return { allowed: false, reason: 'Hardware access is blocked inside a cross-origin frame.' };
  return { allowed: true, reason: 'ok' };
}

function assertHardwarePromptAllowed(kind: string, options?: HardwarePromptOptions): void {
  if (typeof window === 'undefined') return;
  const activation = (typeof navigator !== 'undefined' ? (navigator as unknown as { userActivation?: { isActive?: boolean } }).userActivation : undefined);
  const decision = evaluateHardwarePrompt({
    secureContext: window.isSecureContext !== false,
    userActivation: activation ? activation.isActive === true : true,
    origin: typeof window.location?.origin === 'string' ? window.location.origin : null,
    crossOriginFrame: Boolean(window.top && window.top !== window.self),
    allowedOrigins: options?.allowedOrigins
  });
  if (!decision.allowed) throw new Error(`${kind}: ${decision.reason}`);
}

/** Explicit-consent gate for reconnecting to or flashing hardware after a session ends. */
export class HardwareConsentGate {
  private approved = new Set<string>();

  approve(kind: string): void {
    this.approved.add(kind);
  }

  revoke(kind: string): void {
    this.approved.delete(kind);
  }

  isApproved(kind: string): boolean {
    return this.approved.has(kind);
  }

  /** Run a hardware action only after the user explicitly approved it; approval is single-use. */
  async run<T>(kind: string, action: () => Promise<T>): Promise<T> {
    if (!this.approved.has(kind)) throw new Error(`Explicit user confirmation is required before ${kind}.`);
    this.approved.delete(kind);
    return action();
  }
}

/** Poll all connected standard gamepads via the browser Gamepad API. */
export function pollGamepads(): GamepadSnapshot[] {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return [];
  const list = navigator.getGamepads();
  const out: GamepadSnapshot[] = [];
  for (const gp of list) {
    if (!gp) continue;
    out.push({
      id: gp.id,
      axes: Array.from(gp.axes),
      buttons: gp.buttons.map((b) => b.pressed)
    });
  }
  return out;
}

interface ImuReading {
  alpha: number | null;
  beta: number | null;
  gamma: number | null;
}

/** Subscribe to mobile/tablet accelerometer & gyroscope orientation events. Returns unsubscribe function. */
export function listenDeviceOrientation(cb: (r: ImuReading) => void): () => void {
  if (typeof window === 'undefined') return () => { /* noop */ };
  const handler = (e: DeviceOrientationEvent) => cb({ alpha: e.alpha, beta: e.beta, gamma: e.gamma });
  window.addEventListener('deviceorientation', handler);
  return () => window.removeEventListener('deviceorientation', handler);
}

/** Request a live webcam `MediaStream` for Processing-style `Capture` frames. */
export async function openWebcam(constraints: MediaTrackConstraints = { width: 640, height: 480 }): Promise<MediaStream | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null;
  return navigator.mediaDevices.getUserMedia({ video: constraints, audio: false });
}

interface AudioMeterHandle {
  getAmplitude: () => number;
  getSpectrum: () => Uint8Array;
  dispose: () => void;
}

/** Open microphone `AudioIn` with live RMS amplitude and FFT frequency bins. */
export async function openAudioInput(fftSize = 256): Promise<AudioMeterHandle | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  const isPow2 = Number.isInteger(fftSize) && fftSize >= 32 && fftSize <= 32768 && (fftSize & (fftSize - 1)) === 0;
  const safeFftSize = isPow2 ? fftSize : 256;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioCtx();
    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = safeFftSize;
    src.connect(analyser);
    const timeBuf = new Uint8Array(analyser.fftSize);
    const freqBuf = new Uint8Array(analyser.frequencyBinCount);
    return {
      getAmplitude: () => {
        analyser.getByteTimeDomainData(timeBuf);
        let sum = 0;
        for (let i = 0; i < timeBuf.length; i++) {
          const v = ((timeBuf[i] ?? 128) - 128) / 128;
          sum += v * v;
        }
        return Math.sqrt(sum / Math.max(1, timeBuf.length));
      },
      getSpectrum: () => {
        analyser.getByteFrequencyData(freqBuf);
        return freqBuf;
      },
      dispose: () => {
        stream.getTracks().forEach((t) => t.stop());
        void ctx?.close().catch(() => { /* ignore */ });
      }
    };
  } catch (err) {
    stream.getTracks().forEach((t) => t.stop());
    void ctx?.close().catch(() => { /* ignore */ });
    throw err;
  }
}

export interface SerialSettings {
  baudRate: number;
  /** Web Serial supports 7 or 8 data bits. */
  dataBits: 7 | 8;
  parity: 'none' | 'even' | 'odd';
  stopBits: 1 | 2;
  flowControl: 'none' | 'hardware';
  /** Data Terminal Ready asserted after open. */
  dtr: boolean;
  /** Request To Send asserted after open. */
  rts: boolean;
}

export const SERIAL_BAUD_PRESETS = [300, 1200, 2400, 4800, 9600, 19200, 38400, 57600, 74880, 115200, 230400, 250000, 460800, 921600, 1_000_000, 2_000_000] as const;

/** Validate and clamp serial settings (accepts a plain baud number for back-compat). */
export function normalizeSerialSettings(input?: number | Partial<SerialSettings>): SerialSettings {
  const raw: Partial<SerialSettings> = typeof input === 'number' ? { baudRate: input } : (input ?? {});
  const baud = Number.isFinite(raw.baudRate) && (raw.baudRate as number) > 0 ? Math.floor(raw.baudRate as number) : 9600;
  const dataBits = raw.dataBits === 7 ? 7 : 8;
  const parity = raw.parity === 'even' || raw.parity === 'odd' ? raw.parity : 'none';
  const stopBits = raw.stopBits === 2 ? 2 : 1;
  return {
    baudRate: Math.min(12_000_000, baud),
    dataBits,
    parity,
    stopBits,
    flowControl: raw.flowControl === 'hardware' ? 'hardware' : 'none',
    dtr: raw.dtr !== false,
    rts: raw.rts !== false
  };
}

/** Human-readable settings line, e.g. `115200 8N1 flow=none DTR=on RTS=off`. */
export function describeSerialSettings(settings: SerialSettings): string {
  const parityChar = settings.parity === 'none' ? 'N' : settings.parity === 'even' ? 'E' : 'O';
  return `${settings.baudRate} ${settings.dataBits}${parityChar}${settings.stopBits} flow=${settings.flowControl} DTR=${settings.dtr ? 'on' : 'off'} RTS=${settings.rts ? 'on' : 'off'}`;
}

export interface SerialLockLike {
  cancel?: () => Promise<void>;
  releaseLock?: () => void;
}

/** Release WebSerial reader/writer locks exactly once, collecting errors instead of throwing. */
export async function releaseStreamLocks(locks: { reader?: SerialLockLike | null; writer?: SerialLockLike | null; closeWriter?: boolean }): Promise<{ released: string[]; errors: string[] }> {
  const released: string[] = [];
  const errors: string[] = [];
  const reader = locks.reader;
  if (reader) {
    try { if (reader.cancel) await reader.cancel(); } catch (e) { errors.push(`reader.cancel: ${e instanceof Error ? e.message : String(e)}`); }
    try {
      if (reader.releaseLock) { reader.releaseLock(); released.push('reader'); }
    } catch (e) { errors.push(`reader.releaseLock: ${e instanceof Error ? e.message : String(e)}`); }
  }
  const writer = locks.writer;
  if (writer) {
    try {
      if (locks.closeWriter) await (writer as SerialLockLike & { close?: () => Promise<void> }).close?.();
      if (writer.releaseLock) { writer.releaseLock(); released.push('writer'); }
    } catch (e) { errors.push(`writer.releaseLock: ${e instanceof Error ? e.message : String(e)}`); }
  }
  return { released, errors };
}

export type HardwareSessionStatus = 'idle' | 'requesting' | 'connected' | 'unplugged' | 'closed' | 'error';

/** Connection lifecycle model: immediate unplug status update and exactly-once resource release. */
export class HardwareSessionState {
  private _status: HardwareSessionStatus = 'idle';
  private _reason = '';
  private disposers = new Set<() => void>();

  get status(): HardwareSessionStatus { return this._status; }
  get reason(): string { return this._reason; }

  beginRequest(): void { if (this._status !== 'connected') { this._status = 'requesting'; this._reason = ''; } }
  connect(): void { this._status = 'connected'; this._reason = ''; }
  fail(message: string): void { this._status = 'error'; this._reason = String(message || 'unknown error'); this.disposeAll(); }

  /** USB unplug mid-session: status flips immediately and every resource is released. */
  unplug(reason = 'USB cable unplugged'): { status: HardwareSessionStatus; released: number } {
    if (this._status === 'unplugged' || this._status === 'closed') return { status: this._status, released: 0 };
    this._status = 'unplugged';
    this._reason = reason;
    const released = this.disposeAll();
    return { status: this._status, released };
  }

  close(): { status: HardwareSessionStatus; released: number } {
    if (this._status === 'closed') return { status: this._status, released: 0 };
    const released = this.disposeAll();
    this._status = 'closed';
    return { status: this._status, released };
  }

  /** Register a cleanup function (reader cancel, writer release, listener removal). */
  onDispose(fn: () => void): () => void {
    this.disposers.add(fn);
    return () => this.disposers.delete(fn);
  }

  private disposeAll(): number {
    let released = 0;
    for (const fn of Array.from(this.disposers)) {
      try { fn(); released++; } catch (caught) { reportCaughtError('studio-hardware-bridge', caught); /* cleanup must not throw */ }
      this.disposers.delete(fn);
    }
    return released;
  }

  get resourceCount(): number { return this.disposers.size; }
}

interface MinimalEventTarget {
  addEventListener: (type: string, handler: (event: unknown) => void) => void;
  removeEventListener: (type: string, handler: (event: unknown) => void) => void;
}

/** Tracks event listeners so connect/disconnect cycles cannot leak them. */
export class ListenerRegistry {
  private entries = new Set<{ target: MinimalEventTarget; type: string; handler: (event: unknown) => void }>();

  add(target: MinimalEventTarget, type: string, handler: (event: unknown) => void): () => void {
    target.addEventListener(type, handler);
    const entry = { target, type, handler };
    this.entries.add(entry);
    return () => this.remove(entry);
  }

  private remove(entry: { target: MinimalEventTarget; type: string; handler: (event: unknown) => void }): void {
    if (!this.entries.delete(entry)) return;
    try { entry.target.removeEventListener(entry.type, entry.handler); } catch (caught) { reportCaughtError('studio-hardware-bridge', caught); /* target gone */ }
  }

  removeAll(): number {
    const count = this.entries.size;
    for (const entry of Array.from(this.entries)) this.remove(entry);
    return count;
  }

  get size(): number { return this.entries.size; }
}

/**
 * Keyed subscription registry used by the hardware panel: replacing a key
 * releases the previous subscription, so connect/disconnect cycles cannot
 * accumulate listeners or unplug callbacks.
 */
export class SubscriptionRegistry {
  private entries = new Map<string, () => void>();

  set(key: string, unsubscribe: () => void): void {
    this.delete(key);
    this.entries.set(key, unsubscribe);
  }

  delete(key: string): boolean {
    const fn = this.entries.get(key);
    if (!fn) return false;
    this.entries.delete(key);
    try { fn(); } catch (caught) { reportCaughtError('studio-hardware-bridge', caught); /* unsubscribe must not throw */ }
    return true;
  }

  releaseAll(): number {
    let count = 0;
    for (const key of Array.from(this.entries.keys())) if (this.delete(key)) count++;
    return count;
  }

  get size(): number { return this.entries.size; }
}

export interface WebSerialHandle {
  write: (text: string) => Promise<void>;
  readLine: () => Promise<string | null>;
  close: () => Promise<void>;
  settings: SerialSettings;
  status: () => 'open' | 'closed' | 'unplugged';
  /** Subscribe to unplug/close; returns an unsubscribe function. */
  onUnplug: (cb: (reason: string) => void) => () => void;
}

interface SerialPortLike {
  open: (opts: Record<string, unknown>) => Promise<void>;
  close: () => Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  setSignals?: (signals: { dataTerminalReady?: boolean; requestToSend?: boolean }) => Promise<void>;
  addEventListener?: (type: 'disconnect', listener: (event: unknown) => void) => void;
  removeEventListener?: (type: 'disconnect', listener: (event: unknown) => void) => void;
}

interface SerialLike {
  requestPort: () => Promise<SerialPortLike>;
}

export interface WebSerialOpenOptions extends HardwarePromptOptions {
  /** Called when the USB cable is unplugged or the port is closed by the OS. */
  onUnplug?: (reason: string) => void;
}

/** Open a Web Serial connection with configurable baud/data/parity/stop/flow and DTR/RTS. */
export async function openWebSerial(settings: number | Partial<SerialSettings> = 9600, options?: WebSerialOpenOptions): Promise<WebSerialHandle | null> {
  if (typeof navigator === 'undefined') return null;
  const serial = (navigator as unknown as { serial?: SerialLike }).serial;
  if (!serial || typeof serial.requestPort !== 'function') return null;
  assertHardwarePromptAllowed('Web Serial', options);
  const cfg = normalizeSerialSettings(settings);
  const port = await serial.requestPort();
  await port.open({
    baudRate: cfg.baudRate,
    dataBits: cfg.dataBits,
    parity: cfg.parity,
    stopBits: cfg.stopBits,
    flowControl: cfg.flowControl
  });
  if (port.setSignals) {
    try { await port.setSignals({ dataTerminalReady: cfg.dtr, requestToSend: cfg.rts }); } catch (caught) { reportCaughtError('studio-hardware-bridge', caught); /* signals unsupported */ }
  }
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = port.readable ? port.readable.getReader() : null;
  const writer = port.writable ? port.writable.getWriter() : null;
  let carry = '';
  let state: 'open' | 'closed' | 'unplugged' = 'open';
  let closePromise: Promise<void> | null = null;
  const unplugListeners = new Set<(reason: string) => void>();
  const notifyUnplug = (reason: string) => {
    if (state !== 'open') return;
    state = 'unplugged';
    session.unplug(reason);
    for (const cb of unplugListeners) {
      try { cb(reason); } catch (caught) { reportCaughtError('studio-hardware-bridge', caught); /* listener faults must not break cleanup */ }
    }
    unplugListeners.clear();
    // Release locks in the background; the browser has already closed the port.
    void releaseStreamLocks({ reader, writer }).catch(() => { /* ignore */ });
  };
  const onPortDisconnect = () => notifyUnplug('USB cable unplugged');
  try { port.addEventListener?.('disconnect', onPortDisconnect); } catch (caught) { reportCaughtError('studio-hardware-bridge', caught); /* unsupported */ }
  const session = new HardwareSessionState();
  session.connect();
  session.onDispose(() => { try { port.removeEventListener?.('disconnect', onPortDisconnect); } catch (caught) { reportCaughtError('studio-hardware-bridge', caught); /* ignore */ } });

  return {
    settings: cfg,
    status: () => state,
    onUnplug: (cb: (reason: string) => void) => {
      if (state === 'unplugged') { cb('USB cable unplugged'); return () => { /* already unplugged */ }; }
      unplugListeners.add(cb);
      return () => unplugListeners.delete(cb);
    },
    write: async (text: string) => {
      if (!writer || state !== 'open') throw new Error('Serial port is not open.');
      await writer.write(encoder.encode(text));
    },
    readLine: async () => {
      if (!reader) return null;
      while (true) {
        const nl = carry.indexOf('\n');
        if (nl >= 0) {
          const line = carry.slice(0, nl).replace(/\r$/, '');
          carry = carry.slice(nl + 1);
          return line;
        }
        try {
          const { value, done } = await reader.read();
          if (done) return carry.length ? carry : null;
          carry += decoder.decode(value, { stream: true });
        } catch {
          // Unplug/close surfaces as a rejected read: report it as end-of-stream.
          return carry.length ? carry : null;
        }
      }
    },
    close: () => {
      if (closePromise) return closePromise;
      closePromise = (async () => {
        session.close();
        if (state === 'open') state = 'closed';
        try { port.removeEventListener?.('disconnect', onPortDisconnect); } catch (caught) { reportCaughtError('studio-hardware-bridge', caught); /* ignore */ }
        await releaseStreamLocks({ reader, writer });
        try { await port.close(); } catch (caught) { reportCaughtError('studio-hardware-bridge', caught); /* already closed by unplug */ }
      })();
      return closePromise;
    }
  };
}

interface MidiMessage {
  status: number;
  data1: number;
  data2: number;
  raw: Uint8Array;
}

interface WebMidiHandle {
  inputs: string[];
  outputs: string[];
  send: (bytes: number[] | Uint8Array, outputIndex?: number) => void;
  dispose: () => void;
}

interface MidiAccessLike {
  inputs: Map<string, { name?: string; onmidimessage: ((e: { data: Uint8Array }) => void) | null }>;
  outputs: Map<string, { name?: string; send: (data: Uint8Array | number[]) => void }>;
}

/** Open Web MIDI inputs & outputs for keyboard / knob controller sketches. */
export async function openWebMidi(onMessage?: (msg: MidiMessage) => void, options?: HardwarePromptOptions): Promise<WebMidiHandle | null> {
  if (typeof navigator === 'undefined') return null;
  const req = (navigator as unknown as { requestMIDIAccess?: () => Promise<MidiAccessLike> }).requestMIDIAccess;
  if (typeof req !== 'function') return null;
  assertHardwarePromptAllowed('Web MIDI', options);
  const access = await req.call(navigator);
  const inputs = Array.from(access.inputs.values());
  const outputs = Array.from(access.outputs.values());
  if (onMessage) {
    for (const inp of inputs) {
      inp.onmidimessage = (e) => {
        const d = e.data;
        onMessage({ status: d[0] || 0, data1: d[1] || 0, data2: d[2] || 0, raw: d });
      };
    }
  }
  return {
    inputs: inputs.map((i) => i.name || 'MIDI In'),
    outputs: outputs.map((o) => o.name || 'MIDI Out'),
    send: (bytes, outputIndex = 0) => {
      const out = outputs[outputIndex];
      if (out) out.send(bytes);
    },
    dispose: () => { for (const inp of inputs) inp.onmidimessage = null; }
  };
}

interface WebBleHandle {
  write: (text: string) => Promise<void>;
  disconnect: () => void;
}

/* Minimal Web Bluetooth surface (not part of lib.dom): only what this bridge uses. */
interface BleCharacteristic extends EventTarget {
  value?: DataView;
  startNotifications(): Promise<BleCharacteristic>;
  writeValue(value: BufferSource): Promise<void>;
}
interface BleService { getCharacteristic(uuid: string): Promise<BleCharacteristic>; }
interface BleServer { getPrimaryService(uuid: string): Promise<BleService>; }
interface BleDevice {
  gatt?: { connected?: boolean; connect(): Promise<BleServer>; disconnect(): void };
}
interface BluetoothLike {
  requestDevice(options: { filters: Array<{ services: string[] }> }): Promise<BleDevice>;
}
interface NavigatorWithBluetooth extends Navigator { bluetooth?: BluetoothLike; }

/** Connect to an ESP32 BLE device exposing the Nordic UART Service (`6e400001-...`). */
export async function openWebBluetooth(onLine?: (line: string) => void, options?: HardwarePromptOptions): Promise<WebBleHandle | null> {
  if (typeof navigator === 'undefined') return null;
  const bt = (navigator as NavigatorWithBluetooth).bluetooth;
  if (!bt || typeof bt.requestDevice !== 'function') return null;
  assertHardwarePromptAllowed('Web Bluetooth', options);
  const NUS = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
  const TX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
  const RX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
  const device = await bt.requestDevice({ filters: [{ services: [NUS] }] });
  const server = await device.gatt?.connect();
  if (!server) return null;
  const svc = await server.getPrimaryService(NUS);
  const txChar = await svc.getCharacteristic(TX);
  const rxChar = await svc.getCharacteristic(RX);
  const dec = new TextDecoder();
  const enc = new TextEncoder();
  if (onLine) {
    await rxChar.startNotifications();
    rxChar.addEventListener('characteristicvaluechanged', (ev: Event) => {
      const val = (ev.target as BleCharacteristic | null)?.value;
      if (val) onLine(dec.decode(val));
    });
  }
  return {
    write: async (text: string) => { await txChar.writeValue(enc.encode(text)); },
    disconnect: () => { if (device.gatt?.connected) device.gatt.disconnect(); }
  };
}

/** Validate a relay endpoint: WSS only, except plain WS on loopback during development. */
export function validateRelayUrl(url: string): string {
  try {
    const parsed = new URL(String(url));
    const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]';
    if (parsed.protocol === 'wss:' || (parsed.protocol === 'ws:' && local)) return parsed.toString();
  } catch (caught) { reportCaughtError('studio-hardware-bridge', caught); /* fall through to the error below */ }
  throw new Error('WebSocket relay URL must use wss:// (ws:// is allowed only on localhost).');
}

/** Lightweight WebSocket client relay wrapper for IoT dashboards. */
export function openWebSocketBridge(url: string, onMessage: (data: string) => void): {
  send: (payload: string) => void;
  close: () => void;
} {
  const ws = new WebSocket(validateRelayUrl(url));
  ws.onmessage = (e) => onMessage(typeof e.data === 'string' ? e.data : String(e.data));
  return {
    send: (payload: string) => { if (ws.readyState === WebSocket.OPEN) ws.send(payload); },
    close: () => ws.close()
  };
}

/** Subscribe to browser Geolocation updates. Returns unsubscribe function. */
export function watchGeolocation(cb: (lat: number, lon: number, acc: number) => void): () => void {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return () => { /* noop */ };
  const id = navigator.geolocation.watchPosition((pos) => {
    cb(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
  });
  return () => navigator.geolocation.clearWatch(id);
}

interface TweakParam {
  name: string;
  min: number;
  max: number;
  defaultValue: number;
}

/** Parse `@param name min max default` doc comments for auto-generated Tweak Panels. */
export function parseParamAnnotations(source: string): TweakParam[] {
  const re = /@param\s+([A-Za-z_]\w*)\s+([-+]?\d*\.?\d+)\s+([-+]?\d*\.?\d+)(?:\s+([-+]?\d*\.?\d+))?/g;
  const out: TweakParam[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    const name = m[1];
    const minRaw = m[2];
    const maxRaw = m[3];
    if (name === undefined || minRaw === undefined || maxRaw === undefined) continue;
    const min = parseFloat(minRaw);
    const max = parseFloat(maxRaw);
    const def = m[4] != null ? parseFloat(m[4]) : (min + max) / 2;
    out.push({ name, min, max, defaultValue: def });
  }
  return out;
}

/** Bind drag-and-drop local file handling onto a canvas/container element. */
export function bindFileDrop(el: HTMLElement, onFiles: (files: File[]) => void): () => void {
  const onOver = (e: DragEvent) => { e.preventDefault(); };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    const list = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
    if (list.length) onFiles(list);
  };
  el.addEventListener('dragover', onOver);
  el.addEventListener('drop', onDrop);
  return () => {
    el.removeEventListener('dragover', onOver);
    el.removeEventListener('drop', onDrop);
  };
}

/** Listen for clipboard paste events containing plain text or images. */
export function bindClipboardPaste(onPaste: (payload: { text?: string | undefined; image?: File | undefined }) => void): () => void {
  if (typeof window === 'undefined') return () => { /* noop */ };
  const handler = (e: ClipboardEvent) => {
    const dt = e.clipboardData;
    if (!dt) return;
    const text = dt.getData('text/plain') || undefined;
    const imgItem = Array.from(dt.items || []).find((it) => it.type.startsWith('image/'));
    const image = imgItem ? (imgItem.getAsFile() || undefined) : undefined;
    if (text || image) onPaste({ text, image });
  };
  window.addEventListener('paste', handler);
  return () => window.removeEventListener('paste', handler);
}

/** Read browser Battery Status API snapshot when supported. */
export async function getBatteryInfo(): Promise<{ level: number; charging: boolean } | null> {
  if (typeof navigator === 'undefined') return null;
  const getBattery = (navigator as unknown as { getBattery?: () => Promise<{ level: number; charging: boolean }> }).getBattery;
  if (typeof getBattery !== 'function') return null;
  const b = await getBattery.call(navigator);
  return { level: b.level, charging: b.charging };
}

interface RecordedInputEvent {
  tMs: number;
  kind: 'move' | 'down' | 'up' | 'key';
  x?: number;
  y?: number;
  key?: string;
}

/** Deterministic input event recorder & replay helper for sketch bug reports. */
export class InputRecorder {
  private events: RecordedInputEvent[] = [];
  private startMs = 0;

  start(nowMs = performance.now()): void {
    this.events = [];
    this.startMs = nowMs;
  }

  record(kind: RecordedInputEvent['kind'], data: { x?: number; y?: number; key?: string }, nowMs = performance.now()): void {
    this.events.push({ tMs: Math.max(0, nowMs - this.startMs), kind, ...data });
  }

  exportEvents(): RecordedInputEvent[] {
    return this.events.slice();
  }

  replay(cb: (ev: RecordedInputEvent) => void): number[] {
    return this.events.map((ev) => window.setTimeout(() => cb(ev), ev.tMs));
  }
}

/* ---------------------------------------------------------------------------
 * Simulated vs physical output indicator (0635), permission guidance (0636),
 * bridge diagnostics (0637) and platform support matrix (0650).
 * ------------------------------------------------------------------------- */

export type OutputSourceKind = 'simulated' | 'serial' | 'bluetooth' | 'websocket' | 'gamepad' | 'midi' | 'clipboard';

export interface OutputSourceBadge {
  kind: OutputSourceKind;
  label: string;
  detail: string;
  tone: 'sim' | 'hardware';
  color: string;
  ariaLabel: string;
}

/** Visual indicator model separating simulated output from live physical hardware. */
export function describeOutputSource(kind: OutputSourceKind): OutputSourceBadge {
  const table: Record<OutputSourceKind, Omit<OutputSourceBadge, 'kind' | 'ariaLabel'>> = {
    simulated: { label: 'SIM', detail: 'Virtual sketch simulation', tone: 'sim', color: '#38bdf8' },
    serial: { label: 'USB', detail: 'Web Serial hardware', tone: 'hardware', color: '#f59e0b' },
    bluetooth: { label: 'BLE', detail: 'Web Bluetooth hardware', tone: 'hardware', color: '#f59e0b' },
    websocket: { label: 'NET', detail: 'WebSocket relay hardware', tone: 'hardware', color: '#a78bfa' },
    gamepad: { label: 'PAD', detail: 'Browser Gamepad input', tone: 'hardware', color: '#f59e0b' },
    midi: { label: 'MIDI', detail: 'Web MIDI hardware', tone: 'hardware', color: '#f59e0b' },
    clipboard: { label: 'CLIP', detail: 'Clipboard input', tone: 'sim', color: '#94a3b8' }
  };
  const resolvedKind: OutputSourceKind = kind in table ? kind : 'simulated';
  const entry = table[resolvedKind];
  return {
    kind: resolvedKind,
    ...entry,
    ariaLabel: `${entry.tone === 'hardware' ? 'Live hardware' : 'Simulated'}: ${entry.detail}`
  };
}

export type HardwareApi = 'serial' | 'usb' | 'bluetooth' | 'midi';

export interface PermissionGuidance {
  title: string;
  steps: string[];
  retryable: boolean;
}

/** Actionable instructions for denied/blocked WebSerial/WebUSB/WebBLE/WebMIDI prompts. */
export function hardwarePermissionGuidance(api: HardwareApi, error?: unknown): PermissionGuidance {
  const name = error && typeof error === 'object' && 'name' in error ? String((error as { name: unknown }).name) : '';
  const message = error instanceof Error ? error.message : String(error ?? '');
  const apiLabel = api === 'serial' ? 'Web Serial' : api === 'usb' ? 'WebUSB' : api === 'bluetooth' ? 'Web Bluetooth' : 'Web MIDI';
  const common = [
    'Use a secure context: https:// or http://localhost (not plain http on a LAN address).',
    'Click the Connect button directly - browsers reject requests that are not from a user gesture.',
    'Open the site permissions (padlock icon in the address bar) and allow the device permission.'
  ];
  if (/NotFoundError|no device|No port selected/i.test(`${name} ${message}`)) {
    return {
      title: `${apiLabel}: no device selected`,
      steps: ['Plug the board in with a data-capable USB cable (not charge-only).', `Press Connect and pick the board's serial port.`, ...common.slice(0, 2)],
      retryable: true
    };
  }
  if (/SecurityError/i.test(name)) {
    return {
      title: `${apiLabel} blocked by browser security policy`,
      steps: ['Make sure the page is served over HTTPS or localhost.', 'Exit private/incognito mode or allow the device there.', ...common],
      retryable: true
    };
  }
  if (/NotAllowedError|Permission denied|denied/i.test(`${name} ${message}`)) {
    return {
      title: `${apiLabel} permission denied`,
      steps: [...common, 'If you dismissed the picker, press Connect again and choose the port.', 'On managed machines an administrator policy may block serial devices.'],
      retryable: true
    };
  }
  if (/NetworkError|busy|Failed to open|access denied/i.test(`${name} ${message}`)) {
    return {
      title: `${apiLabel} port busy or inaccessible`,
      steps: ['Close the Arduino IDE, PlatformIO monitor, or any other terminal using this port.', 'Unplug and replug the board, then press Connect again.', 'Windows: install the USB-serial driver (CH340, CP210x or FTDI).', 'Linux: add your user to the dialout group and install a udev rule.'],
      retryable: true
    };
  }
  return {
    title: `${apiLabel}: ${message || 'request failed'}`,
    steps: common,
    retryable: true
  };
}

export interface BridgeDiagnosticsInput {
  apis?: Partial<Record<HardwareApi, boolean>>;
  ports?: Array<{ id: string; label?: string; connected?: boolean }>;
  settings?: Partial<SerialSettings> | number;
  droppedBytes?: number;
  overruns?: number;
  sessionStatus?: HardwareSessionStatus;
  unplugReason?: string;
  appVersion?: string;
  now?: number;
}

/** One-click copyable bridge diagnostics report (APIs, ports, baud, dropped bytes). */
export function buildBridgeDiagnostics(input: BridgeDiagnosticsInput = {}): string {
  const apis = input.apis ?? {};
  const settings = normalizeSerialSettings(input.settings ?? 9600);
  const ports = Array.isArray(input.ports) ? input.ports : [];
  const nowMs = Number.isFinite(input.now) ? (input.now as number) : Date.now();
  const lines = [
    '# Schemarick hardware bridge diagnostics',
    `generated: ${new Date(nowMs).toISOString()}`,
    ...(input.appVersion ? [`app: ${input.appVersion}`] : []),
    `session: ${input.sessionStatus ?? 'idle'}${input.unplugReason ? ` (${input.unplugReason})` : ''}`,
    `web-serial: ${apis.serial ? 'supported' : 'unsupported'} | web-usb: ${apis.usb ? 'supported' : 'unsupported'} | web-bluetooth: ${apis.bluetooth ? 'supported' : 'unsupported'} | web-midi: ${apis.midi ? 'supported' : 'unsupported'}`,
    `serial: ${describeSerialSettings(settings)}`,
    `ports: ${ports.length === 0 ? 'none' : ports.map((p) => `${p.id}${p.label ? ` (${p.label})` : ''}:${p.connected === false ? 'disconnected' : 'connected'}`).join(', ')}`,
    `dropped-bytes: ${Math.max(0, Math.trunc(input.droppedBytes ?? 0))} | buffer-overruns: ${Math.max(0, Math.trunc(input.overruns ?? 0))}`
  ];
  if (!apis.serial) lines.push('hint: Web Serial needs Chrome/Edge on desktop over HTTPS or localhost.');
  if (ports.length === 0) lines.push('hint: plug in a board with a data USB cable, then press Connect.');
  return lines.join('\n');
}

export interface McuSupportEntry {
  id: string;
  name: string;
  usbBridge: string;
  bootloader: string;
  webSerial: 'supported' | 'driver' | 'native';
  notes: string;
}

export const SUPPORTED_MCUS: ReadonlyArray<McuSupportEntry> = Object.freeze([
  { id: 'uno', name: 'Arduino Uno R3 (ATmega328P)', usbBridge: 'ATmega16U2 USB-serial', bootloader: 'Optiboot (115200)', webSerial: 'supported', notes: '5 V logic; 32 KB flash / 2 KB SRAM.' },
  { id: 'nano', name: 'Arduino Nano (ATmega328P)', usbBridge: 'FTDI or CH340 clone', bootloader: 'Optiboot (57600 on clones)', webSerial: 'driver', notes: 'Clones need the CH340 driver on Windows/macOS.' },
  { id: 'mega', name: 'Arduino Mega 2560', usbBridge: 'ATmega16U2 USB-serial', bootloader: 'STK500 (115200)', webSerial: 'supported', notes: '5 V logic; 256 KB flash / 8 KB SRAM.' },
  { id: 'esp32', name: 'ESP32 DevKit', usbBridge: 'CP210x / CH340 / native USB', bootloader: 'esptool ROM loader (DTR/RTS)', webSerial: 'driver', notes: '3.3 V logic; needs driver for CP210x/CH340 variants.' },
  { id: 'esp8266', name: 'ESP8266 NodeMCU', usbBridge: 'CH340', bootloader: 'esptool ROM loader', webSerial: 'driver', notes: '3.3 V logic; CH340 driver required.' },
  { id: 'rp2040', name: 'Raspberry Pi Pico (RP2040)', usbBridge: 'Native USB CDC (BOOTSEL UF2)', bootloader: 'BOOTSEL mass storage / UF2', webSerial: 'native', notes: '3.3 V logic; double-tap RESET for BOOTSEL.' },
  { id: 'stm32', name: 'STM32 Blue Pill (STM32F103C8)', usbBridge: 'STM32Cube CDC or ST-Link', bootloader: 'STM32 ROM DFU / ST-Link', webSerial: 'driver', notes: '3.3 V logic; ST-Link or DFU recommended.' }
]);

export interface BrowserSupportEntry {
  name: string;
  webSerial: boolean;
  webUsb: boolean;
  webBluetooth: boolean;
  webMidi: boolean;
  notes: string;
}

export const SUPPORTED_BROWSERS: ReadonlyArray<BrowserSupportEntry> = Object.freeze([
  { name: 'Chrome (desktop)', webSerial: true, webUsb: true, webBluetooth: true, webMidi: true, notes: 'Best support; HTTPS or localhost required.' },
  { name: 'Edge (desktop)', webSerial: true, webUsb: true, webBluetooth: true, webMidi: true, notes: 'Chromium-based; same flags as Chrome.' },
  { name: 'Opera (desktop)', webSerial: true, webUsb: true, webBluetooth: true, webMidi: true, notes: 'Chromium-based.' },
  { name: 'Firefox (desktop)', webSerial: false, webUsb: false, webBluetooth: false, webMidi: true, notes: 'No Web Serial/WebUSB/WebBLE; MIDI only. Use the simulation or the WebSocket relay.' },
  { name: 'Safari (macOS/iOS)', webSerial: false, webUsb: false, webBluetooth: true, webMidi: false, notes: 'No Web Serial; Web Bluetooth on newer Safari. Simulation or relay recommended.' },
  { name: 'Chrome (Android)', webSerial: false, webUsb: true, webBluetooth: true, webMidi: false, notes: 'No Web Serial; WebUSB/WebBLE device-dependent.' }
]);

export interface UsbDriverEntry {
  chip: string;
  boards: string;
  driver: string;
  notes: string;
}

export const USB_DRIVERS: Readonly<Record<'windows' | 'macos' | 'linux', ReadonlyArray<UsbDriverEntry>>> = Object.freeze({
  windows: Object.freeze([
    { chip: 'ATmega16U2', boards: 'Uno R3 / Mega 2560 originals', driver: 'Built-in usbser (Windows 10+)', notes: 'No extra driver needed.' },
    { chip: 'CH340 / CH341', boards: 'Nano/ESP32/ESP8266 clones', driver: 'WCH CH341SER', notes: 'Install from wch.cn; old drivers can cause yellow-bang devices.' },
    { chip: 'CP2102 / CP2104', boards: 'ESP32 DevKit, some RP2040 adapters', driver: 'Silicon Labs CP210x VCP', notes: 'Install from silabs.com.' },
    { chip: 'FT232R', boards: 'Older Nano clones', driver: 'FTDI VCP', notes: 'Windows Update usually installs it.' },
    { chip: 'STM32 CDC', boards: 'Blue Pill with USB CDC', driver: 'STMicroelectronics VCP or usbser', notes: 'ST-Link is more reliable for flashing.' }
  ]),
  macos: Object.freeze([
    { chip: 'ATmega16U2', boards: 'Uno R3 / Mega 2560 originals', driver: 'Built-in', notes: 'No extra driver needed.' },
    { chip: 'CH340 / CH341', boards: 'Nano/ESP32/ESP8266 clones', driver: 'WCH CH34x VCP', notes: 'Required on many macOS versions; needs kext approval.' },
    { chip: 'CP210x', boards: 'ESP32 DevKit', driver: 'Silicon Labs CP210x VCP', notes: 'Built-in on macOS 10.15+; older versions need the driver.' },
    { chip: 'FT232R', boards: 'Older Nano clones', driver: 'Built-in', notes: 'Apple FTDI driver ships with macOS.' }
  ]),
  linux: Object.freeze([
    { chip: 'ATmega16U2', boards: 'Uno R3 / Mega 2560 originals', driver: 'cdc_acm (kernel)', notes: 'Usually appears as /dev/ttyACM0.' },
    { chip: 'CH340 / CH341', boards: 'Nano/ESP32/ESP8266 clones', driver: 'ch341 (kernel)', notes: 'Add a udev rule or join dialout group.' },
    { chip: 'CP210x', boards: 'ESP32 DevKit', driver: 'cp210x (kernel)', notes: 'Appears as /dev/ttyUSB0.' },
    { chip: 'FT232R', boards: 'Older Nano clones', driver: 'ftdi_sio (kernel)', notes: 'Appears as /dev/ttyUSB0.' }
  ])
});

/** Detect browser + hardware API support from a user-agent string. */
export function browserHardwareSupport(userAgent: string): { browser: string; webSerial: boolean; webUsb: boolean; webBluetooth: boolean; webMidi: boolean; notes: string } {
  const ua = String(userAgent || '');
  const entry = SUPPORTED_BROWSERS.find((b) => ua && ua.toLowerCase().includes((b.name.split(' ')[0] ?? '').toLowerCase()))
    ?? { name: 'Unknown browser', webSerial: false, webUsb: false, webBluetooth: false, webMidi: false, notes: 'Unrecognized user agent; feature detection at runtime decides.' };
  return { browser: entry.name, webSerial: entry.webSerial, webUsb: entry.webUsb, webBluetooth: entry.webBluetooth, webMidi: entry.webMidi, notes: entry.notes };
}

/** Render the supported-MCU/browser/driver matrix as Markdown (docs + in-app help). */
export function formatHardwareSupportDoc(): string {
  const lines = ['## Supported MCUs', '', '| Board | USB bridge | Bootloader | Web Serial | Notes |', '| --- | --- | --- | --- | --- |'];
  for (const m of SUPPORTED_MCUS) lines.push(`| ${m.name} | ${m.usbBridge} | ${m.bootloader} | ${m.webSerial} | ${m.notes} |`);
  lines.push('', '## Supported browsers', '', '| Browser | Serial | USB | BLE | MIDI | Notes |', '| --- | --- | --- | --- | --- | --- |');
  for (const b of SUPPORTED_BROWSERS) lines.push(`| ${b.name} | ${b.webSerial ? 'yes' : 'no'} | ${b.webUsb ? 'yes' : 'no'} | ${b.webBluetooth ? 'yes' : 'no'} | ${b.webMidi ? 'yes' : 'no'} | ${b.notes} |`);
  for (const os of ['windows', 'macos', 'linux'] as const) {
    lines.push('', `## ${os} drivers`, '', '| Chip | Boards | Driver | Notes |', '| --- | --- | --- | --- |');
    for (const d of USB_DRIVERS[os]) lines.push(`| ${d.chip} | ${d.boards} | ${d.driver} | ${d.notes} |`);
  }
  lines.push('', '## Known limitations', '', '- Web Serial/WebUSB/WebBLE require a Chromium desktop browser over HTTPS or localhost.', '- iOS and Android cannot use Web Serial; use the simulator or the WebSocket relay.', '- Flashing over the browser bridge is board-specific and may require the vendor bootloader port.', '- One physical port can be held by only one app at a time (close the Arduino IDE monitor).');
  return lines.join('\n');
}
