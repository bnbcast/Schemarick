/* NeoPixel, MAX7219, ESC/diff-drive, RFID, virtual SD, gas/soil sensors & RPi GPIO map (strict TS, zero deps). */

/** Addressable WS2812B / NeoPixel RGB pixel buffer (capped at 4096 LEDs). */
export class NeoPixelStrip {
  private pixels: Array<[number, number, number]>;
  public readonly count: number;

  constructor(count: number) {
    this.count = Number.isFinite(count) ? Math.min(4096, Math.max(1, Math.floor(count))) : 1;
    this.pixels = Array.from({ length: this.count }, () => [0, 0, 0]);
  }

  setPixel(index: number, r: number, g: number, b: number): void {
    if (index >= 0 && index < this.pixels.length) {
      this.pixels[index] = [r & 0xff, g & 0xff, b & 0xff];
    }
  }

  clear(): void {
    for (let i = 0; i < this.pixels.length; i++) this.pixels[i] = [0, 0, 0];
  }

  getPixel(index: number): [number, number, number] {
    return this.pixels[index] ?? [0, 0, 0];
  }
}

/** MAX7219 8x8 dot-matrix chained frame buffer (1 byte per row per module, capped at 64). */
export class Max7219Matrix {
  private rows: Uint8Array;
  public readonly modules: number;

  constructor(modules = 1) {
    this.modules = Number.isFinite(modules) ? Math.min(64, Math.max(1, Math.floor(modules))) : 1;
    this.rows = new Uint8Array(this.modules * 8);
  }

  setRow(moduleIndex: number, row: number, bits: number): void {
    const idx = moduleIndex * 8 + (row & 7);
    if (idx >= 0 && idx < this.rows.length) this.rows[idx] = bits & 0xff;
  }

  getRow(moduleIndex: number, row: number): number {
    return this.rows[moduleIndex * 8 + (row & 7)] ?? 0;
  }
}

/** Convert standard RC ESC PWM pulse width (1000..2000 µs) to normalized throttle (`0..1`) and estimated RPM. */
export function escPwmToThrottle(pulseUs: number, maxRpm = 12000): { throttle01: number; rpm: number } {
  const t = Math.max(0, Math.min(1, (pulseUs - 1000) / 1000));
  return { throttle01: Math.round(t * 1000) / 1000, rpm: Math.round(t * maxRpm) };
}

/** Mix arcade-drive `throttle` (`-1..1`) and `steer` (`-1..1`) into differential left/right motor speeds. */
export function differentialDriveMix(throttle: number, steer: number): { left: number; right: number } {
  const l = throttle + steer;
  const r = throttle - steer;
  const norm = Math.max(1, Math.abs(l), Math.abs(r));
  return {
    left: Math.round((l / norm) * 1000) / 1000,
    right: Math.round((r / norm) * 1000) / 1000
  };
}

/** RFID / NFC card tap emulator holding selectable UID hex tags. */
export class RfidCardEmulator {
  private activeUid: string | null = null;

  tap(uidHex: string): void {
    this.activeUid = uidHex.trim().toUpperCase();
  }

  remove(): void {
    this.activeUid = null;
  }

  readUid(): string | null {
    return this.activeUid;
  }
}

const MAX_SD_FILES = 256;
const MAX_SD_FILE_BYTES = 1024 * 1024;

/** Virtual MicroSD card filesystem inspector for simulation sketches. */
export class VirtualSdFs {
  private files = new Map<string, string>();

  write(path: string, content: string): boolean {
    const clean = String(path || '').replace(/\0/g, '').replace(/\\/g, '/').trim();
    if (!clean || clean.includes('..')) return false;
    if (!this.files.has(clean) && this.files.size >= MAX_SD_FILES) return false;
    const text = String(content ?? '');
    if (text.length > MAX_SD_FILE_BYTES) return false;
    this.files.set(clean, text);
    return true;
  }

  read(path: string): string | null {
    return this.files.get(path) ?? null;
  }

  remove(path: string): boolean {
    return this.files.delete(path);
  }

  list(): string[] {
    return Array.from(this.files.keys()).sort();
  }
}

/** Convert soil moisture or tank water level (`0..100%`) to a raw ADC count. */
export function soilMoistureToAdc(percent: number, bits = 10, inverted = true): number {
  const p = Math.max(0, Math.min(100, percent)) / 100;
  const max = (1 << bits) - 1;
  return Math.round((inverted ? 1 - p : p) * max);
}

/** Approximate MQ-2/MQ-135 gas sensor analog output voltage from gas concentration (ppm). */
export function gasPpmToVoltage(ppm: number, vcc = 5.0, scalePpm = 1000): number {
  const x = Math.max(0, ppm) / Math.max(1, scalePpm);
  return Math.round(vcc * (x / (1 + x)) * 1000) / 1000;
}

/** Compute normalized linear solenoid plunger travel (`0..1`) given energized state and step ratio. */
export function solenoidStrokePosition(current01: number, energized: boolean, rate = 0.25): number {
  const target = energized ? 1 : 0;
  const next = current01 + (target - current01) * Math.max(0, Math.min(1, rate));
  return Math.round(next * 1000) / 1000;
}

/** Subset of Raspberry Pi 40-pin header physical-to-BCM GPIO mapping. */
export const RPI_40PIN_GPIO_MAP: Readonly<Record<number, string>> = {
  1: '3V3', 2: '5V', 3: 'GPIO2 (SDA1)', 4: '5V', 5: 'GPIO3 (SCL1)', 6: 'GND',
  7: 'GPIO4', 8: 'GPIO14 (TXD)', 9: 'GND', 10: 'GPIO15 (RXD)',
  11: 'GPIO17', 12: 'GPIO18 (PWM0)', 13: 'GPIO27', 14: 'GND', 15: 'GPIO22',
  16: 'GPIO23', 17: '3V3', 18: 'GPIO24', 19: 'GPIO10 (MOSI)', 20: 'GND',
  21: 'GPIO9 (MISO)', 22: 'GPIO25', 23: 'GPIO11 (SCLK)', 24: 'GPIO8 (CE0)',
  25: 'GND', 26: 'GPIO7 (CE1)', 39: 'GND', 40: 'GPIO21 (PCM_DOUT)'
};
