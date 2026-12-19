/* Logic-protocol decoders and peripheral hardware models (strict TypeScript, zero deps). */

export interface I2cEvent {
  type: 'START' | 'ADDR' | 'DATA' | 'STOP';
  address?: number;
  rw?: 'W' | 'R';
  byte?: number;
  ack?: boolean;
}

/** Decode sampled I2C `sda`/`scl` boolean arrays into START/ADDR/DATA/STOP events. */
export function decodeI2cFrame(sda: boolean[], scl: boolean[]): I2cEvent[] {
  const len = Math.min(sda.length, scl.length);
  const events: I2cEvent[] = [];
  let inFrame = false;
  let bits: boolean[] = [];
  let sawAddr = false;

  for (let i = 1; i < len; i++) {
    const sclHigh = scl[i] && scl[i - 1];
    // START: SDA falling while SCL high
    if (sclHigh && sda[i - 1] && !sda[i]) {
      events.push({ type: 'START' });
      inFrame = true;
      bits = [];
      sawAddr = false;
      continue;
    }
    // STOP: SDA rising while SCL high
    if (sclHigh && !sda[i - 1] && sda[i]) {
      events.push({ type: 'STOP' });
      inFrame = false;
      bits = [];
      continue;
    }
    // Sample bit on SCL rising edge
    if (inFrame && !scl[i - 1] && scl[i]) {
      bits.push(sda[i]);
      if (bits.length === 9) {
        const val = bits.slice(0, 8).reduce((acc, b, idx) => acc | (b ? 1 << (7 - idx) : 0), 0);
        const ack = !bits[8];
        if (!sawAddr) {
          events.push({ type: 'ADDR', address: val >> 1, rw: val & 1 ? 'R' : 'W', ack });
          sawAddr = true;
        } else {
          events.push({ type: 'DATA', byte: val, ack });
        }
        bits = [];
      }
    }
  }
  return events;
}

/** Decode sampled SPI frames (active-low CS, rising-edge CPOL=0/CPHA=0) into MOSI/MISO bytes. */
export function decodeSpiFrame(
  mosi: boolean[],
  miso: boolean[],
  sck: boolean[],
  cs: boolean[]
): Array<{ mosi: number; miso: number }> {
  const len = Math.min(mosi.length, miso.length, sck.length, cs.length);
  const out: Array<{ mosi: number; miso: number }> = [];
  let bitIdx = 0;
  let tx = 0;
  let rx = 0;
  for (let i = 1; i < len; i++) {
    if (cs[i]) {
      bitIdx = 0;
      tx = 0;
      rx = 0;
      continue;
    }
    if (!sck[i - 1] && sck[i]) {
      tx = (tx << 1) | (mosi[i] ? 1 : 0);
      rx = (rx << 1) | (miso[i] ? 1 : 0);
      bitIdx++;
      if (bitIdx === 8) {
        out.push({ mosi: tx & 0xff, miso: rx & 0xff });
        bitIdx = 0;
        tx = 0;
        rx = 0;
      }
    }
  }
  return out;
}

/** Decode 8N1 UART serial bytes from a sampled RX boolean waveform. */
export function decodeUartBytes(rx: boolean[], sampleRateHz: number, baud = 9600): Array<{ byte: number; framingOk: boolean }> {
  const spb = sampleRateHz / Math.max(1, baud);
  const out: Array<{ byte: number; framingOk: boolean }> = [];
  let i = 1;
  while (i < rx.length) {
    // Detect idle-high -> start-bit-low transition
    if (rx[i - 1] && !rx[i]) {
      const startMid = i + spb * 0.5;
      let val = 0;
      for (let b = 0; b < 8; b++) {
        const idx = Math.round(startMid + spb * (b + 1));
        if (idx >= rx.length) return out;
        if (rx[idx]) val |= 1 << b;
      }
      const stopIdx = Math.round(startMid + spb * 9);
      if (stopIdx >= rx.length) return out;
      out.push({ byte: val, framingOk: rx[stopIdx] === true });
      i = stopIdx + 1;
    } else {
      i++;
    }
  }
  return out;
}

/** Quadrature rotary encoder model producing phase A/B signals and position count. */
export class QuadratureEncoder {
  private stepIdx = 0;
  public position = 0;
  public pressed = false;
  private static readonly SEQ: Array<[boolean, boolean]> = [
    [false, false],
    [true, false],
    [true, true],
    [false, true]
  ];

  step(dir: 1 | -1): { a: boolean; b: boolean; position: number } {
    this.position += dir;
    this.stepIdx = (this.stepIdx + dir + 4) % 4;
    const [a, b] = QuadratureEncoder.SEQ[this.stepIdx];
    return { a, b, position: this.position };
  }

  read(): { a: boolean; b: boolean; position: number; pressed: boolean } {
    const [a, b] = QuadratureEncoder.SEQ[this.stepIdx];
    return { a, b, position: this.position, pressed: this.pressed };
  }
}

/** Format a valid NMEA-0183 `$GPGGA` GPS fix sentence with XOR checksum. */
export function formatNmeaGpgga(latDeg: number, lonDeg: number, altMeters = 10, sats = 8): string {
  const toDm = (deg: number, isLat: boolean) => {
    const abs = Math.abs(deg);
    const d = Math.floor(abs);
    const m = (abs - d) * 60;
    const dStr = String(d).padStart(isLat ? 2 : 3, '0');
    const mStr = m.toFixed(4).padStart(7, '0');
    const hemi = isLat ? (deg >= 0 ? 'N' : 'S') : (deg >= 0 ? 'E' : 'W');
    return `${dStr}${mStr},${hemi}`;
  };
  const now = new Date();
  const hh = String(now.getUTCHours()).padStart(2, '0');
  const mm = String(now.getUTCMinutes()).padStart(2, '0');
  const ss = String(now.getUTCSeconds()).padStart(2, '0');
  const body = `GPGGA,${hh}${mm}${ss}.00,${toDm(latDeg, true)},${toDm(lonDeg, false)},1,${String(sats).padStart(2, '0')},1.0,${altMeters.toFixed(1)},M,0.0,M,,`;
  let cksum = 0;
  for (let i = 0; i < body.length; i++) cksum ^= body.charCodeAt(i);
  return `$${body}*${cksum.toString(16).toUpperCase().padStart(2, '0')}`;
}

/** Schmitt trigger hysteresis state model (high/low thresholds prevent chatter). */
export class SchmittTrigger {
  private state = false;

  constructor(private readonly lowV = 1.6, private readonly highV = 3.2) {}

  update(vin: number): boolean {
    if (!this.state && vin >= this.highV) this.state = true;
    else if (this.state && vin <= this.lowV) this.state = false;
    return this.state;
  }

  get output(): boolean {
    return this.state;
  }
}

/** CD4051 / 74HC4067 analog multiplexer channel selector. */
export class AnalogMux16 {
  public channel = 0;
  public enabled = true;

  select(ch: number): void {
    this.channel = Math.max(0, Math.min(15, Math.floor(ch)));
  }

  route(inputs: number[]): number | null {
    if (!this.enabled) return null;
    return inputs[this.channel] ?? null;
  }
}

/** Daisy-chained 74HC595 shift register array (arbitrary chip count). */
export class ShiftRegisterChain {
  private bits: boolean[];
  private latched: boolean[];

  constructor(public readonly chipCount = 1) {
    const n = Math.max(1, Math.floor(chipCount)) * 8;
    this.bits = new Array<boolean>(n).fill(false);
    this.latched = new Array<boolean>(n).fill(false);
  }

  shiftIn(bit: boolean): void {
    this.bits.pop();
    this.bits.unshift(bit);
  }

  latch(): void {
    this.latched = this.bits.slice();
  }

  readBytes(): number[] {
    const bytes: number[] = [];
    for (let i = 0; i < this.latched.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) if (this.latched[i + j]) b |= 1 << j;
      bytes.push(b);
    }
    return bytes;
  }
}

/** Evaluate single-cell LiPo BMS protection limits (over-charge, over-discharge, short-circuit). */
export function evaluateLipoBms(cellV: number, dischargeCurrentA: number, maxCurrentA = 3.0): {
  allowCharge: boolean;
  allowDischarge: boolean;
  fault: 'none' | 'overcharge' | 'overdischarge' | 'short';
} {
  if (dischargeCurrentA > maxCurrentA) return { allowCharge: false, allowDischarge: false, fault: 'short' };
  if (cellV >= 4.25) return { allowCharge: false, allowDischarge: true, fault: 'overcharge' };
  if (cellV <= 2.90) return { allowCharge: true, allowDischarge: false, fault: 'overdischarge' };
  return { allowCharge: true, allowDischarge: true, fault: 'none' };
}

export const USB_PD_PROFILES = [5, 9, 12, 15, 20] as const;

/** Negotiate USB Power Delivery trigger voltage against advertised source profiles. */
export function negotiateUsbPd(requestedV: number, maxSourceV = 20): { grantedV: number; maxCurrentA: number } {
  const candidates = USB_PD_PROFILES.filter((v) => v <= maxSourceV && v <= requestedV);
  const grantedV = candidates.length > 0 ? candidates[candidates.length - 1] : 5;
  const maxCurrentA = grantedV >= 20 ? 5 : 3;
  return { grantedV, maxCurrentA };
}
