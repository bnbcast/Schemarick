/* Hardware sensor, display, motor, IR, Modbus & RTC simulation models (strict TS, zero deps). */

/** HD44780 16x2 / 20x4 LCD custom 5x8 CGRAM glyph buffer (8 programmable slots). */
export class LcdCgramBuffer {
  private slots: number[][] = Array.from({ length: 8 }, () => new Array<number>(8).fill(0));

  createChar(slot: number, rows: number[]): void {
    const idx = Math.max(0, Math.min(7, Math.floor(slot)));
    this.slots[idx] = Array.from({ length: 8 }, (_, r) => (rows[r] ?? 0) & 0x1f);
  }

  getChar(slot: number): number[] {
    return (this.slots[Math.max(0, Math.min(7, Math.floor(slot)))] ?? []).slice();
  }
}

/** Standard common-cathode 7-segment bitmask encoding (`bit0=A .. bit6=G`). */
export const SEVEN_SEG_FONT: Record<string, number> = {
  '0': 0x3f, '1': 0x06, '2': 0x5b, '3': 0x4f, '4': 0x66,
  '5': 0x6d, '6': 0x7d, '7': 0x07, '8': 0x7f, '9': 0x6f,
  A: 0x77, B: 0x7c, C: 0x39, D: 0x5e, E: 0x79, F: 0x71, '-': 0x40, ' ': 0x00
};

export function encodeSevenSegDigit(ch: string, dp = false): number {
  const base = SEVEN_SEG_FONT[ch.toUpperCase()] ?? 0;
  return dp ? base | 0x80 : base;
}

/** 28BYJ-48 / ULN2003 4-coil 8-phase half-step drive sequence. */
export const STEPPER_HALF_STEP_SEQ: ReadonlyArray<[number, number, number, number]> = [
  [1, 0, 0, 0], [1, 1, 0, 0], [0, 1, 0, 0], [0, 1, 1, 0],
  [0, 0, 1, 0], [0, 0, 1, 1], [0, 0, 0, 1], [1, 0, 0, 1]
];

/** Update a brushed DC motor state using applied voltage, inertia, and back-EMF. */
export function dcMotorStep(
  prevRpm: number,
  voltageV: number,
  dtSec: number,
  opts?: { kvRpmPerV?: number; tauSec?: number }
): { rpm: number; backEmfV: number } {
  const kv = opts?.kvRpmPerV ?? 1000;
  const tau = Math.max(0.01, opts?.tauSec ?? 0.25);
  const targetRpm = voltageV * kv;
  const alpha = 1 - Math.exp(-Math.max(0, dtSec) / tau);
  const rpm = prevRpm + (targetRpm - prevRpm) * alpha;
  const backEmfV = rpm / kv;
  return {
    rpm: Math.round(rpm * 10) / 10,
    backEmfV: Math.round(backEmfV * 1000) / 1000
  };
}

/** Encode a 32-bit NEC IR remote frame (`address`, `~address`, `command`, `~command`). */
export function encodeNecIrFrame(address: number, command: number): number {
  const a = address & 0xff;
  const c = command & 0xff;
  return ((a << 24) | ((~a & 0xff) << 16) | (c << 8) | (~c & 0xff)) >>> 0;
}

/** Build a Modbus RTU frame with appended little-endian CRC-16. */
export function buildModbusRtuFrame(slaveId: number, fnCode: number, payload: number[]): Uint8Array {
  const bytes = [slaveId & 0xff, fnCode & 0xff, ...payload.map((b) => b & 0xff)];
  let crc = 0xffff;
  for (const b of bytes) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >> 1) ^ 0xa001 : crc >> 1;
  }
  return new Uint8Array([...bytes, crc & 0xff, (crc >> 8) & 0xff]);
}

/** Convert physical weight (grams) to a signed 24-bit HX711 ADC count. */
export function hx711WeightToAdc(weightG: number, countsPerGram = 420, tareOffset = 0): number {
  const raw = Math.round(tareOffset + weightG * countsPerGram);
  return Math.max(-0x800000, Math.min(0x7fffff, raw));
}

/** Convert BMP/BME barometric pressure (hPa) to approximate altitude (m) using ISA formula. */
export function pressureToAltitudeM(pressureHpa: number, seaLevelHpa = 1013.25): number {
  const ratio = Math.max(0.01, pressureHpa / Math.max(1, seaLevelHpa));
  return Math.round(44330 * (1 - Math.pow(ratio, 0.1903)) * 100) / 100;
}

/** Estimate Peltier TEC hot/cold side temperatures (°C) from ambient and normalized drive (`-1..1`). */
export function peltierSideTemps(ambientC: number, driveMinus1To1: number, maxDeltaC = 32): {
  hotC: number;
  coldC: number;
} {
  const d = Math.max(-1, Math.min(1, driveMinus1To1));
  const half = (d * maxDeltaC) / 2;
  return {
    hotC: Math.round((ambientC + half) * 10) / 10,
    coldC: Math.round((ambientC - half) * 10) / 10
  };
}

/** Solid-state relay zero-cross switching gate: latches output change only near AC zero crossing. */
export function ssrZeroCrossGate(
  requestedOn: boolean,
  currentOn: boolean,
  acVoltageV: number,
  thresholdV = 5
): boolean {
  if (Math.abs(acVoltageV) <= thresholdV) return requestedOn;
  return currentOn;
}

/** Compute optocoupler (4N35/PC817) output collector current (mA) from LED current and CTR (%). */
export function optocouplerOutputMa(ledCurrentMa: number, ctrPercent = 100, maxCollectorMa = 50): number {
  const out = Math.max(0, ledCurrentMa) * (Math.max(0, ctrPercent) / 100);
  return Math.round(Math.min(maxCollectorMa, out) * 100) / 100;
}

/** DS3231/PCF8523 RTC timekeeping helper synced to system clock or a custom offset. */
export class RtcClockState {
  private offsetMs = 0;

  setEpochMs(targetEpochMs: number): void {
    this.offsetMs = targetEpochMs - Date.now();
  }

  now(): Date {
    return new Date(Date.now() + this.offsetMs);
  }
}

