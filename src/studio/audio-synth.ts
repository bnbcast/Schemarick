import { reportCaughtError } from './error-reporting.ts';
/* Zero-dependency Web Audio API synthesizer & analyzer helpers (strict TypeScript).
   Processing Sound-inspired primitives: oscillators, noise, ADSR, filters, delay, FFT & waveform. */

type OscWave = 'sine' | 'triangle' | 'square' | 'sawtooth';
type NoiseColor = 'white' | 'pink' | 'brown';
type FilterKind = 'lowpass' | 'highpass' | 'bandpass';

interface AdsrParams {
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  peak?: number;
}

/** Create and configure a Web Audio oscillator node (`SinOsc`, `TriOsc`, `SqrOsc`, `SawOsc`). */
export function createOsc(ctx: AudioContext, wave: OscWave = 'sine', freqHz = 440): OscillatorNode {
  const osc = ctx.createOscillator();
  osc.type = wave;
  osc.frequency.value = Number.isFinite(freqHz) ? Math.max(0, Math.min(24000, freqHz)) : 440;
  return osc;
}

/** Generate a mono `AudioBuffer` of white, pink, or brown noise (capped at 30 s). */
export function createNoiseBuffer(ctx: AudioContext, color: NoiseColor = 'white', seconds = 2): AudioBuffer {
  const safeSec = Number.isFinite(seconds) ? Math.max(0.01, Math.min(30, seconds)) : 2;
  const len = Math.max(1, Math.round(ctx.sampleRate * safeSec));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    if (color === 'white') {
      data[i] = white;
    } else if (color === 'brown') {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    } else {
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
  }
  return buf;
}

/** Schedule an ADSR gain envelope starting at `startTime` (seconds) with optional gate duration. */
export function applyAdsr(gain: GainNode, startTime: number, env: AdsrParams, gateSec = 0.3): void {
  const peak = env.peak ?? 1;
  const sus = Math.max(0, Math.min(1, env.sustain)) * peak;
  const tA = startTime + Math.max(0.001, env.attack);
  const tD = tA + Math.max(0.001, env.decay);
  const tOff = Math.max(tD, startTime + gateSec);
  const tR = tOff + Math.max(0.001, env.release);
  gain.gain.cancelScheduledValues(startTime);
  gain.gain.setValueAtTime(0, startTime);
  gain.gain.linearRampToValueAtTime(peak, tA);
  gain.gain.linearRampToValueAtTime(sus, tD);
  gain.gain.setValueAtTime(sus, tOff);
  gain.gain.linearRampToValueAtTime(0, tR);
}

/** Create a biquad filter node (`lowpass`, `highpass`, or `bandpass`). */
export function createFilter(ctx: AudioContext, kind: FilterKind = 'lowpass', freqHz = 1000, q = 1): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = kind;
  f.frequency.value = Math.max(10, freqHz);
  f.Q.value = Math.max(0.001, q);
  return f;
}

/** Build a feedback delay node pair suitable for echo/reverb tails. */
export function createDelayFx(ctx: AudioContext, timeSec = 0.25, feedback = 0.35): {
  input: DelayNode;
  output: GainNode;
} {
  const delay = ctx.createDelay(Math.max(1, timeSec));
  delay.delayTime.value = Math.max(0, timeSec);
  const fb = ctx.createGain();
  fb.gain.value = Math.max(0, Math.min(0.95, feedback));
  const out = ctx.createGain();
  delay.connect(fb);
  fb.connect(delay);
  delay.connect(out);
  return { input: delay, output: out };
}

/** Build a soft-clipping waveshaper curve for distortion effects (capped at 65536 samples). */
export function createDistortionCurve(amount = 20, samples = 1024): Float32Array {
  const k = Number.isFinite(amount) ? Math.max(0, amount) : 20;
  const n = Number.isFinite(samples) ? Math.max(2, Math.min(65536, Math.floor(samples))) : 1024;
  const curve = new Float32Array(n);
  const deg = Math.PI / 180;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

/** Create a reusable FFT spectrum analyzer. */
export function createFftAnalyzer(ctx: AudioContext, fftSize = 256): {
  node: AnalyserNode;
  read: () => Uint8Array;
} {
  const node = ctx.createAnalyser();
  node.fftSize = fftSize;
  const buf = new Uint8Array(node.frequencyBinCount);
  return {
    node,
    read: () => { node.getByteFrequencyData(buf); return buf; }
  };
}

/** Create a reusable time-domain waveform & RMS amplitude analyzer. */
export function createWaveformAnalyzer(ctx: AudioContext, fftSize = 512): {
  node: AnalyserNode;
  read: () => Uint8Array;
  amplitude: () => number;
} {
  const node = ctx.createAnalyser();
  node.fftSize = fftSize;
  const buf = new Uint8Array(node.fftSize);
  return {
    node,
    read: () => { node.getByteTimeDomainData(buf); return buf; },
    amplitude: () => {
      node.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = ((buf[i] ?? 128) - 128) / 128;
        sum += v * v;
      }
      return Math.sqrt(sum / Math.max(1, buf.length));
    }
  };
}

/** Simple energy-threshold beat/onset detector for music visualizers. */
export class BeatDetector {
  private history: number[] = [];
  private maxHistory: number;
  private sensitivity: number;

  constructor(maxHistory = 43, sensitivity = 1.35) {
    this.maxHistory = Math.max(8, maxHistory);
    this.sensitivity = sensitivity;
  }

  push(energy: number): boolean {
    const avg = this.history.length
      ? this.history.reduce((s, v) => s + v, 0) / this.history.length
      : energy;
    this.history.push(energy);
    if (this.history.length > this.maxHistory) this.history.shift();
    return energy > 0.01 && energy > avg * this.sensitivity;
  }
}

/** Encode mono Float32 PCM samples (`[-1, 1]`) as a downloadable 16-bit PCM `.wav` byte array. */
export function encodeWavPcm16(samples: Float32Array, sampleRate = 44100): Uint8Array {
  const numSamples = samples.length;
  const dataBytes = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);
  const writeStr = (off: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i] ?? 0));
    view.setInt16(44 + i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  return new Uint8Array(buf);
}

/** BPM tempo clock / metronome invoking `onBeat(beatIndex)` cleanly until stopped. */
export function createMetronome(bpm: number, onBeat: (beatIndex: number) => void): { start: () => void; stop: () => void } {
  const intervalMs = Math.max(40, Math.round(60000 / Math.max(20, bpm)));
  let timer = 0;
  let beat = 0;
  return {
    start: () => {
      if (timer) return;
      onBeat(beat++);
      timer = window.setInterval(() => onBeat(beat++), intervalMs);
    },
    stop: () => { if (timer) { window.clearInterval(timer); timer = 0; } }
  };
}

/** Lightweight `SoundFile` loader/player supporting WAV/MP3/OGG playback & scrubbing. */
export async function loadSoundFile(ctx: AudioContext, url: string, signal?: AbortSignal): Promise<{
  duration: number;
  play: (offsetSec?: number, rate?: number) => AudioBufferSourceNode;
}> {
  const res = await fetch(url, signal ? { signal } : {});
  if (!res.ok) throw new Error(`HTTP ${res.status} loading audio ${url}`);
  const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
  return {
    duration: buffer.duration,
    play: (offsetSec = 0, rate = 1) => {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = Math.max(0.1, Math.min(4, rate));
      src.connect(ctx.destination);
      src.start(0, Math.max(0, Math.min(buffer.duration, offsetSec)));
      return src;
    }
  };
}

/** Create a stereo panner node (`pan ∈ [-1, 1]`). */
export function createStereoPanner(ctx: AudioContext, pan = 0): StereoPannerNode {
  const node = ctx.createStereoPanner();
  node.pan.value = Math.max(-1, Math.min(1, pan));
  return node;
}

/** Minimal AudioContext surface used by lifecycle helpers (injectable for tests). */
export interface AudioContextLike {
  state: string;
  resume?: () => Promise<void>;
  suspend?: () => Promise<void>;
  close?: () => Promise<void>;
}

/**
 * Resume an AudioContext from a user gesture, swallowing autoplay-policy rejections.
 * Returns the resulting state so callers can show a "tap to enable audio" hint.
 */
export async function resumeAudioContext(ctx: AudioContextLike): Promise<string> {
  if (ctx.state === 'running' || ctx.state === 'closed') return ctx.state;
  try {
    await ctx.resume?.();
  } catch (caught) { reportCaughtError('studio-audio-synth', caught); /* autoplay blocked until the next gesture */ }
  return ctx.state;
}

/**
 * Cleanly suspend then close an AudioContext on unmount/project switch.
 * Idempotent, and never throws when the context is already closed.
 */
export async function disposeAudioContext(ctx: AudioContextLike): Promise<void> {
  if (ctx.state === 'closed') return;
  try {
    if (ctx.state === 'running') await ctx.suspend?.();
  } catch (caught) { reportCaughtError('studio-audio-synth', caught); /* ignore */ }
  try {
    await ctx.close?.();
  } catch (caught) { reportCaughtError('studio-audio-synth', caught); /* already closed or interrupted */ }
}

/**
 * Bounded voice pool for oscillators/buffer sources: caps simultaneous voices,
 * steals the oldest voice when full, and tracks active ids so nothing leaks.
 */
export class VoiceLimiter {
  readonly maxVoices: number;
  private order: string[] = [];
  private stolen = 0;

  constructor(maxVoices = 8) {
    this.maxVoices = Number.isFinite(maxVoices) ? Math.max(1, Math.floor(maxVoices)) : 8;
  }

  /** Ask for a voice slot. Returns `{ allowed, stolenId }`; refused only when the id is already active. */
  acquire(id: string): { allowed: boolean; stolenId: string | null } {
    const existing = this.order.indexOf(id);
    if (existing >= 0) return { allowed: false, stolenId: null };
    let stolenId: string | null = null;
    while (this.order.length >= this.maxVoices) {
      stolenId = this.order.shift() ?? null;
      if (stolenId) this.stolen++;
    }
    this.order.push(id);
    return { allowed: true, stolenId };
  }

  release(id: string): boolean {
    const i = this.order.indexOf(id);
    if (i < 0) return false;
    this.order.splice(i, 1);
    return true;
  }

  releaseAll(): string[] {
    const ids = this.order;
    this.order = [];
    return ids;
  }

  has(id: string): boolean {
    return this.order.includes(id);
  }

  get activeCount(): number {
    return this.order.length;
  }

  get activeIds(): readonly string[] {
    return this.order;
  }

  get stealCount(): number {
    return this.stolen;
  }
}
