/* Texture wrap, ping-pong buffers, SDFs, equalizer bars, IMU tilt, volume slice & optical flow (strict TS, zero deps). */

export const TEXTURE_CONFIG = {
  modes: ['NORMAL', 'IMAGE'] as const,
  wraps: ['REPEAT', 'CLAMP'] as const
};

/** Track alternating read/write framebuffer indices for ping-pong simulations. */
export class PingPongBufferState {
  public readIndex: 0 | 1 = 0;
  get writeIndex(): 0 | 1 { return this.readIndex === 0 ? 1 : 0; }
  swap(): void { this.readIndex = this.writeIndex; }
}

/** 2D signed distance to a circle centered at the origin. */
export function sdfCircle2d(px: number, py: number, radius: number): number {
  return Math.hypot(px, py) - radius;
}

/** 2D signed distance to an axis-aligned box with half-extents `(bx, by)`. */
export function sdfBox2d(px: number, py: number, bx: number, by: number): number {
  const dx = Math.abs(px) - bx;
  const dy = Math.abs(py) - by;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0);
}

/** Bucket an FFT spectrum array into `barCount` normalized equalizer bar heights (`0..1`). */
export function fftToEqualizerBars(spectrum: number[], barCount = 16): number[] {
  const n = Math.max(1, barCount);
  const binSize = Math.max(1, Math.floor(spectrum.length / n));
  return Array.from({ length: n }, (_, i) => {
    const slice = spectrum.slice(i * binSize, (i + 1) * binSize);
    const avg = slice.length ? slice.reduce((a, b) => a + b, 0) / slice.length : 0;
    return Math.round(Math.max(0, Math.min(1, avg)) * 1000) / 1000;
  });
}

/** Convert accelerometer `(ax, ay, az)` readings to pitch and roll angles in degrees. */
export function imuAccelToPitchRoll(ax: number, ay: number, az: number): { pitchDeg: number; rollDeg: number } {
  const rollDeg = (Math.atan2(ay, az) * 180) / Math.PI;
  const pitchDeg = (Math.atan2(-ax, Math.hypot(ay, az)) * 180) / Math.PI;
  return { pitchDeg: Math.round(pitchDeg * 100) / 100, rollDeg: Math.round(rollDeg * 100) / 100 };
}

/** Map ultrasonic sensor distance (cm) to a clamped 3D camera zoom distance. */
export function ultrasonicToCameraZoom(distanceCm: number, minCm = 5, maxCm = 120, minZoom = 4, maxZoom = 30): number {
  const t = Math.max(0, Math.min(1, (distanceCm - minCm) / Math.max(1, maxCm - minCm)));
  return Math.round((minZoom + t * (maxZoom - minZoom)) * 100) / 100;
}

export const MSAA_SAMPLE_PRESETS = [0, 2, 4, 8] as const;

/** Sample a 2D slice at fixed `z` from a 3D scalar volume function. */
export function sliceScalarVolume(fn: (x: number, y: number, z: number) => number, size: number, z: number): number[] {
  const out: number[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) out.push(fn(x / Math.max(1, size), y / Math.max(1, size), z));
  }
  return out;
}

/** Estimate a simple integer `(dx, dy)` motion vector comparing two small grayscale patches via SAD. */
export function estimateMotionVector(
  prev: number[],
  curr: number[],
  width: number,
  height: number,
  maxShift = 2
): { dx: number; dy: number } {
  let bestDx = 0; let bestDy = 0; let bestErr = Infinity;
  for (let dy = -maxShift; dy <= maxShift; dy++) {
    for (let dx = -maxShift; dx <= maxShift; dx++) {
      let err = 0;
      for (let y = maxShift; y < height - maxShift; y++) {
        for (let x = maxShift; x < width - maxShift; x++) {
          const a = prev[y * width + x] ?? 0;
          const b = curr[(y + dy) * width + (x + dx)] ?? 0;
          err += Math.abs(a - b);
        }
      }
      if (err < bestErr) { bestErr = err; bestDx = dx; bestDy = dy; }
    }
  }
  return { dx: bestDx, dy: bestDy };
}

/** Check whether runtime environment provides canvas & audio track muxing primitives. */
export function canMuxCanvasAudio(): boolean {
  return typeof MediaStream !== 'undefined' && typeof MediaRecorder !== 'undefined';
}
