/* Browser hardware-bridge wrappers for interactive sketches & physical boards (strict TypeScript, zero deps).
   Gracefully degrades when APIs are unavailable (SSR / unsupported browsers). */

export interface GamepadSnapshot {
  id: string;
  axes: number[];
  buttons: boolean[];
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

export interface ImuReading {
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

export interface AudioMeterHandle {
  getAmplitude: () => number;
  getSpectrum: () => Uint8Array;
  dispose: () => void;
}

/** Open microphone `AudioIn` with live RMS amplitude and FFT frequency bins. */
export async function openAudioInput(fftSize = 256): Promise<AudioMeterHandle | null> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  const ctx = new AudioCtx();
  const src = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = fftSize;
  src.connect(analyser);
  const timeBuf = new Uint8Array(analyser.fftSize);
  const freqBuf = new Uint8Array(analyser.frequencyBinCount);
  return {
    getAmplitude: () => {
      analyser.getByteTimeDomainData(timeBuf);
      let sum = 0;
      for (let i = 0; i < timeBuf.length; i++) {
        const v = (timeBuf[i] - 128) / 128;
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
      ctx.close().catch(() => { /* ignore */ });
    }
  };
}

export interface WebSerialHandle {
  write: (text: string) => Promise<void>;
  readLine: () => Promise<string | null>;
  close: () => Promise<void>;
}

interface SerialLike {
  requestPort: () => Promise<{
    open: (opts: { baudRate: number }) => Promise<void>;
    close: () => Promise<void>;
    readable: ReadableStream<Uint8Array> | null;
    writable: WritableStream<Uint8Array> | null;
  }>;
}

/** Open a Web Serial connection to a physical Arduino/ESP32 board at `baudRate`. */
export async function openWebSerial(baudRate = 9600): Promise<WebSerialHandle | null> {
  if (typeof navigator === 'undefined') return null;
  const serial = (navigator as unknown as { serial?: SerialLike }).serial;
  if (!serial || typeof serial.requestPort !== 'function') return null;
  const port = await serial.requestPort();
  await port.open({ baudRate });
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = port.readable ? port.readable.getReader() : null;
  const writer = port.writable ? port.writable.getWriter() : null;
  let carry = '';
  return {
    write: async (text: string) => {
      if (writer) await writer.write(encoder.encode(text));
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
        const { value, done } = await reader.read();
        if (done) return carry.length ? carry : null;
        carry += decoder.decode(value, { stream: true });
      }
    },
    close: async () => {
      try { if (reader) await reader.cancel(); } catch { /* ignore */ }
      try { if (writer) writer.releaseLock(); } catch { /* ignore */ }
      await port.close();
    }
  };
}

export interface MidiMessage {
  status: number;
  data1: number;
  data2: number;
  raw: Uint8Array;
}

export interface WebMidiHandle {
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
export async function openWebMidi(onMessage?: (msg: MidiMessage) => void): Promise<WebMidiHandle | null> {
  if (typeof navigator === 'undefined') return null;
  const req = (navigator as unknown as { requestMIDIAccess?: () => Promise<MidiAccessLike> }).requestMIDIAccess;
  if (typeof req !== 'function') return null;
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

export interface WebBleHandle {
  write: (text: string) => Promise<void>;
  disconnect: () => void;
}

/** Connect to an ESP32 BLE device exposing the Nordic UART Service (`6e400001-...`). */
export async function openWebBluetooth(onLine?: (line: string) => void): Promise<WebBleHandle | null> {
  if (typeof navigator === 'undefined') return null;
  const bt = (navigator as unknown as { bluetooth?: { requestDevice: (opts: unknown) => Promise<any> } }).bluetooth;
  if (!bt || typeof bt.requestDevice !== 'function') return null;
  const NUS = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
  const TX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
  const RX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
  const device = await bt.requestDevice({ filters: [{ services: [NUS] }] });
  const server = await device.gatt.connect();
  const svc = await server.getPrimaryService(NUS);
  const txChar = await svc.getCharacteristic(TX);
  const rxChar = await svc.getCharacteristic(RX);
  const dec = new TextDecoder();
  const enc = new TextEncoder();
  if (onLine) {
    await rxChar.startNotifications();
    rxChar.addEventListener('characteristicvaluechanged', (ev: any) => {
      const val = ev?.target?.value;
      if (val) onLine(dec.decode(val));
    });
  }
  return {
    write: async (text: string) => { await txChar.writeValue(enc.encode(text)); },
    disconnect: () => { if (device.gatt?.connected) device.gatt.disconnect(); }
  };
}

/** Lightweight WebSocket client relay wrapper for IoT dashboards. */
export function openWebSocketBridge(url: string, onMessage: (data: string) => void): {
  send: (payload: string) => void;
  close: () => void;
} {
  const ws = new WebSocket(url);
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

export interface TweakParam {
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
    const min = parseFloat(m[2]);
    const max = parseFloat(m[3]);
    const def = m[4] != null ? parseFloat(m[4]) : (min + max) / 2;
    out.push({ name: m[1], min, max, defaultValue: def });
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
export function bindClipboardPaste(onPaste: (payload: { text?: string; image?: File }) => void): () => void {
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

export interface RecordedInputEvent {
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
