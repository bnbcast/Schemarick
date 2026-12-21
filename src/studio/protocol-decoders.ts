/* Logic-protocol decoders and peripheral hardware models (strict TypeScript, zero deps). */
import { escapeCsvCell } from './industrial-engine.ts';

interface I2cEvent {
  type: 'START' | 'ADDR' | 'DATA' | 'STOP';
  address?: number;
  rw?: 'W' | 'R';
  byte?: number;
  ack?: boolean;
  /** True for the second header byte of a 10-bit address (already folded into `address`). */
  tenBit?: boolean;
}

/** Decode sampled I2C `sda`/`scl` boolean arrays into START/ADDR/DATA/STOP events.
 *  Handles repeated START, 7-bit and 10-bit addressing, and ACK/NACK. Sampling is
 *  edge-based, so clock stretching needs no special handling. */
export function decodeI2cFrame(sda: boolean[], scl: boolean[]): I2cEvent[] {
  if (!Array.isArray(sda) || !Array.isArray(scl)) return [];
  const len = Math.min(sda.length, scl.length);
  const events: I2cEvent[] = [];
  let inFrame = false;
  let bits: boolean[] = [];
  let sawAddr = false;
  let pendingTenBit: { hi: number; rw: 'W' | 'R' } | null = null;

  for (let i = 1; i < len; i++) {
    const sclHigh = scl[i] && scl[i - 1];
    // START: SDA falling while SCL high
    if (sclHigh && sda[i - 1] && !sda[i]) {
      events.push({ type: 'START' });
      inFrame = true;
      bits = [];
      sawAddr = false;
      pendingTenBit = null;
      continue;
    }
    // STOP: SDA rising while SCL high
    if (sclHigh && !sda[i - 1] && sda[i]) {
      events.push({ type: 'STOP' });
      inFrame = false;
      bits = [];
      pendingTenBit = null;
      continue;
    }
    // Sample bit on SCL rising edge
    if (inFrame && !scl[i - 1] && scl[i]) {
      bits.push(sda[i] ?? false);
      if (bits.length === 9) {
        const val = bits.slice(0, 8).reduce((acc, b, idx) => acc | (b ? 1 << (7 - idx) : 0), 0);
        const ack = !bits[8];
        if (pendingTenBit) {
          // Second half of a 10-bit address: 11110xx + 8 low bits.
          events.push({ type: 'ADDR', address: ((pendingTenBit.hi & 0x3) << 8) | val, rw: pendingTenBit.rw, ack, tenBit: true });
          pendingTenBit = null;
          sawAddr = true;
        } else if (!sawAddr) {
          if ((val >> 3) === 0b11110) {
            pendingTenBit = { hi: val >> 1, rw: val & 1 ? 'R' : 'W' };
          } else {
            events.push({ type: 'ADDR', address: val >> 1, rw: val & 1 ? 'R' : 'W', ack });
            sawAddr = true;
          }
        } else {
          events.push({ type: 'DATA', byte: val, ack });
        }
        bits = [];
      }
    }
  }
  return events;
}

export interface SpiDecodeOptions {
  cpol?: 0 | 1;
  cpha?: 0 | 1;
  bitOrder?: 'msb' | 'lsb';
}

/** Decode sampled SPI frames (active-low CS) into MOSI/MISO bytes.
 *  Supports all four CPOL/CPHA modes and MSB/LSB-first; defaults keep the
 *  original rising-edge, MSB-first behavior. */
export function decodeSpiFrame(
  mosi: boolean[],
  miso: boolean[],
  sck: boolean[],
  cs: boolean[],
  options: SpiDecodeOptions = {}
): Array<{ mosi: number; miso: number }> {
  if (!Array.isArray(mosi) || !Array.isArray(miso) || !Array.isArray(sck) || !Array.isArray(cs)) return [];
  const opts = options ?? {};
  const len = Math.min(mosi.length, miso.length, sck.length, cs.length);
  const cpol = opts.cpol === 1 ? 1 : 0;
  const cpha = opts.cpha === 1 ? 1 : 0;
  const lsbFirst = opts.bitOrder === 'lsb';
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
    const edge = sck[i] !== sck[i - 1];
    if (!edge) continue;
    const rising = sck[i] === true;
    const leading = cpol === 0 ? rising : !rising;
    if ((cpha === 0) !== leading) continue; // sample on leading edge for CPHA=0, trailing for CPHA=1
    const m = mosi[i] ? 1 : 0;
    const s = miso[i] ? 1 : 0;
    if (lsbFirst) {
      tx |= m << bitIdx;
      rx |= s << bitIdx;
    } else {
      tx = (tx << 1) | m;
      rx = (rx << 1) | s;
    }
    bitIdx++;
    if (bitIdx === 8) {
      out.push({ mosi: tx & 0xff, miso: rx & 0xff });
      bitIdx = 0;
      tx = 0;
      rx = 0;
    }
  }
  return out;
}

export interface UartDecodeOptions {
  dataBits?: 5 | 6 | 7 | 8;
  parity?: 'none' | 'even' | 'odd';
  stopBits?: 1 | 2;
}

/** Decode UART serial bytes from a sampled RX boolean waveform (idle high, LSB first).
 *  Reports framing errors, parity errors and break conditions; defaults to 8N1.
 *  Supports the usual 5–8 data bits, even/odd parity and 1–2 stop bits. */
export function decodeUartBytes(
  rx: boolean[],
  sampleRateHz: number,
  baud = 9600,
  options: UartDecodeOptions = {}
): Array<{ byte: number; framingOk: boolean; parityOk: boolean; break: boolean }> {
  if (!Array.isArray(rx) || !Number.isFinite(sampleRateHz) || sampleRateHz <= 0 || !Number.isFinite(baud) || baud <= 0) {
    return [];
  }
  const opts = options ?? {};
  const dataBits = opts.dataBits && opts.dataBits >= 5 && opts.dataBits <= 8 ? opts.dataBits : 8;
  const parity = opts.parity === 'even' || opts.parity === 'odd' ? opts.parity : 'none';
  const stopBits = opts.stopBits === 2 ? 2 : 1;
  const spb = sampleRateHz / baud;
  // Autobaud sanity window: below 2 samples/bit is unreliable, above 100k means the
  // baud/sample-rate pair cannot be a real UART capture.
  if (!Number.isFinite(spb) || spb < 2 || spb > 100_000) return [];
  const out: Array<{ byte: number; framingOk: boolean; parityOk: boolean; break: boolean }> = [];
  let i = 1;
  while (i < rx.length) {
    // Detect idle-high -> start-bit-low transition
    if (rx[i - 1] && !rx[i]) {
      const startMid = i + spb * 0.5;
      let val = 0;
      for (let b = 0; b < dataBits; b++) {
        const idx = Math.round(startMid + spb * (b + 1));
        if (idx >= rx.length) return out;
        if (rx[idx]) val |= 1 << b;
      }
      let parityOk = true;
      let cursor = dataBits + 1;
      if (parity !== 'none') {
        const pIdx = Math.round(startMid + spb * cursor);
        if (pIdx >= rx.length) return out;
        const ones = popcount(val & ((1 << dataBits) - 1));
        const expected = parity === 'even' ? ones % 2 === 0 : ones % 2 === 1;
        parityOk = rx[pIdx] === expected;
        cursor++;
      }
      const stopIdx = Math.round(startMid + spb * (cursor + stopBits - 1));
      if (stopIdx >= rx.length) return out;
      // A break is a run of low samples spanning at least data+parity+stop bits.
      const frameSpan = Math.round(spb * (cursor + stopBits));
      let lowRun = 0;
      for (let k = i; k < Math.min(rx.length, i + frameSpan); k++) if (!rx[k]) lowRun++; else break;
      const isBreak = lowRun >= frameSpan - 1 && rx[stopIdx] !== true;
      out.push({ byte: val, framingOk: rx[stopIdx] === true, parityOk, break: isBreak });
      i = Math.max(i + 1, stopIdx + 1);
    } else {
      i++;
    }
  }
  return out;
}

function popcount(n: number): number {
  let count = 0;
  while (n) { n &= n - 1; count++; }
  return count;
}

/** Estimate a UART baud rate from a sampled RX waveform using the shortest stable
 *  bit-length run (start/data/stop bits are all one bit long). Snaps to the nearest
 *  standard candidate within ±5%; returns null for noisy, empty or out-of-range captures. */
export function estimateUartBaud(
  rx: boolean[],
  sampleRateHz: number,
  candidates: number[] = [300, 1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600]
): number | null {
  if (!Array.isArray(rx) || !Number.isFinite(sampleRateHz) || sampleRateHz <= 0 || rx.length < 4) return null;
  let minRun = Infinity;
  let run = 1;
  let edges = 0;
  for (let i = 1; i < rx.length; i++) {
    if (rx[i] === rx[i - 1]) run++;
    else {
      edges++;
      if (run >= 2 && run < minRun) minRun = run; // ignore 1-sample glitches
      run = 1;
    }
  }
  if (!edges) return null; // a flat line carries no timing information
  if (run >= 2 && run < minRun) minRun = run;
  if (!Number.isFinite(minRun)) return null;
  const raw = sampleRateHz / minRun;
  let best: number | null = null;
  let bestErr = 0.05;
  for (const c of Array.isArray(candidates) ? candidates : []) {
    if (!Number.isFinite(c) || c <= 0) continue;
    const err = Math.abs(c - raw) / raw;
    if (err <= bestErr) { bestErr = err; best = c; }
  }
  return best;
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
    const [a = false, b = false] = QuadratureEncoder.SEQ[this.stepIdx] ?? [];
    return { a, b, position: this.position };
  }

  read(): { a: boolean; b: boolean; position: number; pressed: boolean } {
    const [a = false, b = false] = QuadratureEncoder.SEQ[this.stepIdx] ?? [];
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
  private readonly lowV: number;
  private readonly highV: number;

  constructor(lowV = 1.6, highV = 3.2) {
    this.lowV = Number.isFinite(lowV) ? lowV : 1.6;
    this.highV = Number.isFinite(highV) ? highV : 3.2;
  }

  update(vin: number): boolean {
    if (!Number.isFinite(vin)) return this.state;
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

/** Daisy-chained 74HC595 shift register array (arbitrary chip count, capped at 64). */
export class ShiftRegisterChain {
  private bits: boolean[];
  private latched: boolean[];
  public readonly chipCount: number;

  constructor(chipCount = 1) {
    this.chipCount = Number.isFinite(chipCount) ? Math.min(64, Math.max(1, Math.floor(chipCount))) : 1;
    const n = this.chipCount * 8;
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

/* ---------------------------------------------------------------------------
 * Robust decoding: glitchy captures never throw (0619).
 * ------------------------------------------------------------------------- */

/** Run a decoder defensively; malformed captures yield the fallback instead of an exception. */
export function safeDecode<T>(decoder: () => T, fallback: T): { ok: boolean; value: T; error?: string } {
  try {
    const value = decoder();
    return { ok: true, value };
  } catch (error) {
    return { ok: false, value: fallback, error: error instanceof Error ? error.message : String(error) };
  }
}

/* ---------------------------------------------------------------------------
 * CAN 2.0A/B decoder: bit-stuffing, CRC-15, 29-bit IDs and error frames (0623).
 * ------------------------------------------------------------------------- */

export interface DecodedCanFrame {
  startBit: number;
  endBit: number;
  id: number;
  extended: boolean;
  rtr: boolean;
  dlc: number;
  data: number[];
  crc: number;
  crcOk: boolean;
  stuffError: boolean;
  formError: boolean;
  errorFrame: boolean;
  partial: boolean;
}

type CanBit = boolean | number;

function toCanBit(value: CanBit): number {
  if (typeof value === 'boolean') return value ? 1 : 0;
  return value ? 1 : 0;
}

/** CRC-15 for CAN (polynomial 0x4599, MSB-first over unstuffed bits including SOF). */
export function canCrc15(bits: Array<CanBit>): number {
  let crc = 0;
  for (const raw of bits) {
    const bit = toCanBit(raw);
    const feedback = ((crc >> 14) & 1) ^ bit;
    crc = (crc << 1) & 0x7fff;
    if (feedback) crc ^= 0x4599;
  }
  return crc & 0x7fff;
}

/** Encode a CAN frame (unstuffed payload -> stuffing -> ACK/EOF) for tests and generators. */
export function encodeCanFrameBits(
  frame: { id: number; extended?: boolean; rtr?: boolean; data?: number[] },
  opts: { corruptCrc?: boolean; corruptStuff?: boolean; omitStuff?: boolean } = {}
): boolean[] {
  const id = Math.max(0, Math.trunc(frame.id || 0));
  const extended = Boolean(frame.extended);
  const data = (frame.data ?? []).slice(0, 8).map((b) => Math.trunc(b) & 0xff);
  const bits: number[] = [0]; // SOF dominant
  const push = (v: number) => bits.push(v ? 1 : 0);
  if (extended) {
    const base = (id >>> 18) & 0x7ff;
    const ext = id & 0x3ffff;
    for (let b = 10; b >= 0; b--) push((base >> b) & 1);
    push(1); // SRR recessive
    push(1); // IDE recessive (extended)
    for (let b = 17; b >= 0; b--) push((ext >> b) & 1);
    push(frame.rtr ? 1 : 0);
    push(0); // r1
    push(0); // r0
  } else {
    const std = id & 0x7ff;
    for (let b = 10; b >= 0; b--) push((std >> b) & 1);
    push(frame.rtr ? 1 : 0);
    push(0); // IDE dominant (standard)
    push(0); // r0
  }
  const dlc = data.length;
  for (let b = 3; b >= 0; b--) push((dlc >> b) & 1);
  for (const byte of data) for (let b = 7; b >= 0; b--) push((byte >> b) & 1);
  const crc = canCrc15(bits) ^ (opts.corruptCrc ? 0x1234 : 0);
  for (let b = 14; b >= 0; b--) push((crc >> b) & 1);
  // Bit stuffing applies from SOF through the CRC sequence.
  const stuffed: boolean[] = [];
  let run = 0;
  let last: number | null = null;
  let omitted = false;
  for (let i = 0; i < bits.length; i++) {
    const bit = bits[i] ?? 0;
    if (last !== null && run === 5) {
      if (opts.omitStuff && !omitted) {
        omitted = true; // deliberately produce a stuffing violation
      } else {
        stuffed.push(last !== 1); // stuff bit is the opposite of the 5-bit run
        run = 0;
        last = null;
      }
    }
    stuffed.push(bit === 1);
    run = bit === last ? run + 1 : 1;
    last = bit;
  }
  if (opts.corruptStuff) {
    const idx = Math.min(stuffed.length - 1, 6);
    stuffed[idx] = !stuffed[idx];
  }
  // CRC delimiter (recessive), ACK slot (dominant), ACK delimiter + EOF (8 recessive).
  return [...stuffed, true, false, true, true, true, true, true, true, true, true];
}

class CanBitReader {
  private pos: number;
  private run = 0;
  private last: number | null = null;
  private readonly bits: boolean[];
  public stuffError = false;

  constructor(bits: boolean[], start: number) {
    this.bits = bits;
    this.pos = start;
  }

  /** Read one destuffed bit; returns null at the end of the capture. */
  read(): { bit: number; rawIndex: number } | null {
    while (this.pos < this.bits.length) {
      const bit = this.bits[this.pos] ? 1 : 0;
      if (this.last !== null && this.run === 5) {
        if (bit === this.last) this.stuffError = true;
        this.pos++;
        this.run = 0;
        this.last = null;
        continue;
      }
      const rawIndex = this.pos;
      this.pos++;
      this.run = bit === this.last ? this.run + 1 : 1;
      this.last = bit;
      return { bit, rawIndex };
    }
    return null;
  }

  /** Read a raw (never destuffed) bit for CRC delimiter / ACK / EOF. */
  readRaw(): { bit: number; rawIndex: number } | null {
    if (this.pos >= this.bits.length) return null;
    const bit = this.bits[this.pos] ? 1 : 0;
    const rawIndex = this.pos++;
    return { bit, rawIndex };
  }

  get position(): number { return this.pos; }
}

/**
 * Decode a sampled CAN bus (true = recessive, false = dominant; 0/1 also accepted)
 * into frames. Verifies bit-stuffing, CRC-15, extended 29-bit IDs and reports
 * error frames / partial captures without throwing.
 */
export function decodeCanFrames(bits: CanBit[]): DecodedCanFrame[] {
  if (!Array.isArray(bits)) return [];
  const raw = bits.map((b) => typeof b === 'boolean' ? b : b === 1);
  const frames: DecodedCanFrame[] = [];
  let i = 0;
  let guard = 0;
  while (i < raw.length && guard++ < 10_000) {
    if (raw[i]) { i++; continue; } // idle recessive
    let dominantRun = 0;
    while (i + dominantRun < raw.length && !raw[i + dominantRun]) dominantRun++;
    if (dominantRun >= 6) {
      frames.push({
        startBit: i, endBit: i + dominantRun - 1, id: 0, extended: false, rtr: false, dlc: 0, data: [],
        crc: 0, crcOk: false, stuffError: false, formError: false, errorFrame: true, partial: false
      });
      i += dominantRun;
      continue;
    }
    const reader = new CanBitReader(raw, i);
    const collected: number[] = [];
    const take = (): number | null => {
      const r = reader.read();
      if (!r) return null;
      collected.push(r.bit);
      return r.bit;
    };
    const first = take();
    if (first !== 0) { i++; continue; }
    let id = 0;
    let ok = true;
    for (let b = 0; b < 11 && ok; b++) {
      const v = take();
      if (v === null) ok = false;
      else id = (id << 1) | v;
    }
    const rtrOrSrr = take();
    const ide = take();
    if (!ok || rtrOrSrr === null || ide === null) { i++; continue; }
    let extended = ide === 1;
    let rtr = rtrOrSrr === 1;
    if (extended) {
      let ext = 0;
      for (let b = 0; b < 18; b++) {
        const v = take();
        if (v === null) { ok = false; break; }
        ext = (ext << 1) | v;
      }
      id = (id << 18) | ext;
      const r = take(); // RTR in extended frames
      if (r === null) ok = false; else rtr = r === 1;
      take(); // r1
      take(); // r0
    } else {
      take(); // r0
    }
    let dlc = 0;
    for (let b = 0; b < 4; b++) {
      const v = take();
      if (v === null) { ok = false; break; }
      dlc = (dlc << 1) | v;
    }
    const dataLen = Math.min(8, dlc);
    const data: number[] = [];
    for (let byte = 0; byte < dataLen; byte++) {
      let value = 0;
      for (let b = 0; b < 8; b++) {
        const v = take();
        if (v === null) { ok = false; break; }
        value = (value << 1) | v;
      }
      data.push(value & 0xff);
      if (!ok) break;
    }
    const expectedCrc = canCrc15(collected);
    let receivedCrc = 0;
    for (let b = 0; b < 15; b++) {
      const v = take();
      if (v === null) { ok = false; break; }
      receivedCrc = (receivedCrc << 1) | v;
    }
    const crcDelim = reader.readRaw();
    const ackSlot = reader.readRaw();
    const ackDelim = reader.readRaw();
    const eof: number[] = [];
    for (let b = 0; b < 7; b++) { const r = reader.readRaw(); if (r) eof.push(r.bit); }
    const formError = ok && (crcDelim?.bit !== 1 || ackSlot?.bit !== 0 || ackDelim?.bit !== 1 || eof.some((b) => b !== 1));
    frames.push({
      startBit: i,
      endBit: Math.max(i, reader.position - 1),
      id: id >>> 0,
      extended,
      rtr,
      dlc,
      data,
      crc: receivedCrc,
      crcOk: ok && receivedCrc === expectedCrc,
      stuffError: reader.stuffError,
      formError: Boolean(formError),
      errorFrame: false,
      partial: !ok
    });
    i = Math.max(i + 1, reader.position);
  }
  return frames;
}

/* ---------------------------------------------------------------------------
 * 1-Wire / I2S / SWD decoders for noisy captures (0619).
 * ------------------------------------------------------------------------- */

export interface OneWireDecodeResult {
  bytes: number[];
  bits: number[];
  resetCount: number;
  errors: string[];
}

/** Decode 1-Wire low-pulse widths (µs): >=480 resets, <45 is a 1 bit, otherwise a 0 bit. */
export function decodeOneWireBytes(pulsesUs: number[], thresholdUs = 45): OneWireDecodeResult {
  const result: OneWireDecodeResult = { bytes: [], bits: [], resetCount: 0, errors: [] };
  if (!Array.isArray(pulsesUs)) { result.errors.push('No pulse capture.'); return result; }
  let current = 0;
  let bitCount = 0;
  for (const raw of pulsesUs) {
    if (!Number.isFinite(raw) || raw < 0) { result.errors.push('Ignored non-finite pulse.'); continue; }
    if (raw >= 480) {
      result.resetCount++;
      if (bitCount > 0) result.errors.push(`Reset in the middle of a byte (${bitCount} bits).`);
      current = 0;
      bitCount = 0;
      continue;
    }
    if (raw < 5) { result.errors.push('Ignored glitch pulse.'); continue; }
    const bit = raw < thresholdUs ? 1 : 0;
    result.bits.push(bit);
    if (bit) current |= 1 << bitCount;
    bitCount++;
    if (bitCount === 8) {
      result.bytes.push(current & 0xff);
      current = 0;
      bitCount = 0;
    }
  }
  if (bitCount > 0) result.errors.push(`Partial byte (${bitCount} bits) discarded.`);
  return result;
}

export interface I2sDecodeResult {
  left: number[];
  right: number[];
  frames: number;
  errors: string[];
}

/** Decode I2S samples: data shifts MSB-first on the BCLK rising edge, channel from WS. */
export function decodeI2sSamples(
  bclk: boolean[],
  ws: boolean[],
  sdin: boolean[],
  opts: { bitsPerSample?: 16 | 24 | 32; leftWhenWsLow?: boolean } = {}
): I2sDecodeResult {
  const result: I2sDecodeResult = { left: [], right: [], frames: 0, errors: [] };
  if (!Array.isArray(bclk) || !Array.isArray(ws) || !Array.isArray(sdin)) {
    result.errors.push('Missing I2S waveforms.');
    return result;
  }
  const width = opts.bitsPerSample === 24 || opts.bitsPerSample === 32 ? opts.bitsPerSample : 16;
  const leftLow = opts.leftWhenWsLow !== false;
  const len = Math.min(bclk.length, ws.length, sdin.length);
  let acc = 0;
  let count = 0;
  let channel: 'left' | 'right' | null = null;
  for (let i = 1; i < len; i++) {
    if (!bclk[i] || bclk[i - 1]) continue; // rising edge only
    const isLeft = ws[i] === (leftLow ? false : true);
    const next = isLeft ? 'left' : 'right';
    if (channel !== null && next !== channel) {
      if (count === width) {
        const signed = acc & (1 << (width - 1)) ? acc - (1 << width) : acc;
        if (channel === 'left') result.left.push(signed); else result.right.push(signed);
        result.frames++;
      } else if (count > 0) result.errors.push(`Dropped ${count}-bit ${channel} word.`);
      acc = 0;
      count = 0;
    }
    channel = next;
    acc = (acc << 1) | (sdin[i] ? 1 : 0);
    count++;
  }
  return result;
}

export interface SwdDecodeResult {
  bytes: Array<{ value: number; parityOk: boolean }>;
  errors: string[];
}

/** Simplified SWD payload decoder: 8 data bits LSB-first + parity, sampled on SWCLK rising. */
export function decodeSwdTransactions(swclk: boolean[], swdio: boolean[]): SwdDecodeResult {
  const result: SwdDecodeResult = { bytes: [], errors: [] };
  if (!Array.isArray(swclk) || !Array.isArray(swdio)) {
    result.errors.push('Missing SWD waveforms.');
    return result;
  }
  const len = Math.min(swclk.length, swdio.length);
  let value = 0;
  let bit = 0;
  let parity = 0;
  for (let i = 1; i < len; i++) {
    if (!swclk[i] || swclk[i - 1]) continue;
    const b = swdio[i] ? 1 : 0;
    if (bit < 8) {
      value |= b << bit;
      parity ^= b;
      bit++;
    } else {
      result.bytes.push({ value, parityOk: b === parity });
      value = 0;
      bit = 0;
      parity = 0;
    }
  }
  if (bit > 0) result.errors.push(`Partial SWD transfer (${bit} bits).`);
  return result;
}

/* ---------------------------------------------------------------------------
 * Frame export with exact microsecond/nanosecond timestamps (0624).
 * ------------------------------------------------------------------------- */

export interface TimedProtocolFrame {
  protocol: 'I2C' | 'SPI' | 'UART' | 'CAN' | '1-Wire' | 'I2S' | 'SWD' | string;
  /** Integer microseconds since capture start. */
  timestampUs: number;
  /** Optional integer nanoseconds since capture start for sub-µs exactness. */
  timestampNs?: number;
  fields?: Record<string, string | number | boolean | null>;
  error?: boolean;
}

function exactTimestamp(value: number | undefined): string {
  return value === undefined || !Number.isFinite(value) ? '' : String(Math.trunc(value));
}

/** CSV export (`protocol,timestamp_us,timestamp_ns,error,fields`) with exact integer timestamps. */
export function exportProtocolFramesCsv(frames: TimedProtocolFrame[]): string {
  const rows = (frames || []).map((f) => {
    const fields = escapeCsvCell(JSON.stringify(f.fields ?? {}));
    return [escapeCsvCell(f.protocol), exactTimestamp(f.timestampUs), exactTimestamp(f.timestampNs), f.error ? 'true' : 'false', fields].join(',');
  });
  return ['protocol,timestamp_us,timestamp_ns,error,fields', ...rows].join('\n') + (rows.length ? '\n' : '');
}

/** JSON export preserving exact integer timestamps (no float rounding). */
export function exportProtocolFramesJson(frames: TimedProtocolFrame[]): string {
  const clean = (frames || []).map((f) => ({
    protocol: String(f.protocol),
    timestamp_us: Number.isFinite(f.timestampUs) ? Math.trunc(f.timestampUs) : 0,
    ...(f.timestampNs !== undefined && Number.isFinite(f.timestampNs) ? { timestamp_ns: Math.trunc(f.timestampNs) } : {}),
    error: Boolean(f.error),
    fields: f.fields ?? {}
  }));
  return JSON.stringify({ format: 'schemarick-frames-v1', count: clean.length, frames: clean }, null, 2);
}

export const USB_PD_PROFILES = [5, 9, 12, 15, 20] as const;

/** Negotiate USB Power Delivery trigger voltage against advertised source profiles. */
export function negotiateUsbPd(requestedV: number, maxSourceV = 20): { grantedV: number; maxCurrentA: number } {
  const candidates = USB_PD_PROFILES.filter((v) => v <= maxSourceV && v <= requestedV);
  const grantedV = candidates.length > 0 ? candidates[candidates.length - 1] ?? 5 : 5;
  const maxCurrentA = grantedV >= 20 ? 5 : 3;
  return { grantedV, maxCurrentA };
}
