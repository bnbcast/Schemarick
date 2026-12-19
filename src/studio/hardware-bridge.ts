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
