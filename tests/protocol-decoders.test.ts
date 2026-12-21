import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeI2cFrame, decodeSpiFrame, decodeUartBytes, estimateUartBaud } from '../src/studio/protocol-decoders.ts';

/* ---------- I2C waveform builder ---------- */
type I2cPart = { type: 'start' | 'stop' } | { byte: number; ack: boolean };

function buildI2c(parts: I2cPart[]): { sda: boolean[]; scl: boolean[] } {
  const sda: boolean[] = [];
  const scl: boolean[] = [];
  const push = (s: boolean, c: boolean) => { sda.push(s); scl.push(c); };
  push(true, true); // idle
  for (const p of parts) {
    if ('type' in p) {
      if (p.type === 'start') { push(true, true); push(false, true); push(false, false); }
      else { push(false, false); push(false, true); push(true, true); }
      continue;
    }
    for (let b = 7; b >= 0; b--) {
      const bit = ((p.byte >> b) & 1) === 1;
      push(bit, false); push(bit, true); push(bit, false);
    }
    const ackBit = !p.ack; // SDA low during the 9th clock = ACK
    push(ackBit, false); push(ackBit, true); push(ackBit, false);
  }
  return { sda, scl };
}

test('decodeI2cFrame handles START, 7-bit address, ACK/NACK, data and STOP', () => {
  const { sda, scl } = buildI2c([
    { type: 'start' },
    { byte: 0xa0, ack: true },  // 0x50 write
    { byte: 0x12, ack: true },
    { byte: 0x34, ack: false },
    { type: 'stop' }
  ]);
  const events = decodeI2cFrame(sda, scl);
  assert.deepEqual(events[0], { type: 'START' });
  assert.deepEqual(events[1], { type: 'ADDR', address: 0x50, rw: 'W', ack: true });
  assert.deepEqual(events[2], { type: 'DATA', byte: 0x12, ack: true });
  assert.deepEqual(events[3], { type: 'DATA', byte: 0x34, ack: false });
  assert.deepEqual(events[4], { type: 'STOP' });
});

test('decodeI2cFrame resolves 10-bit addresses and repeated START', () => {
  // 10-bit address 0x123: header 11110 01 0 (0xF2), then low byte 0x23.
  const { sda, scl } = buildI2c([
    { type: 'start' },
    { byte: 0xf2, ack: true },
    { byte: 0x23, ack: true },
    { byte: 0x55, ack: true },
    { type: 'start' }, // repeated START
    { byte: 0xf3, ack: true }, // read, same upper bits
    { byte: 0x23, ack: true },
    { type: 'stop' }
  ]);
  const events = decodeI2cFrame(sda, scl);
  const addrs = events.filter((e) => e.type === 'ADDR');
  assert.equal(addrs.length, 2);
  assert.equal(addrs[0]?.address, 0x123);
  assert.equal(addrs[0]?.rw, 'W');
  assert.equal(addrs[0]?.tenBit, true);
  assert.equal(addrs[1]?.address, 0x123);
  assert.equal(addrs[1]?.rw, 'R');
  assert.equal(events.filter((e) => e.type === 'DATA').length, 1);
});

/* ---------- SPI waveform builder ---------- */
function buildSpi(bitsMsb: number[], opts: { cpol: 0 | 1; cpha: 0 | 1 }): { sck: boolean[]; mosi: boolean[]; miso: boolean[]; cs: boolean[] } {
  const sck: boolean[] = [];
  const mosi: boolean[] = [];
  const miso: boolean[] = [];
  const cs: boolean[] = [];
  const idle = opts.cpol === 1;
  const active = !idle;
  const push = (clock: boolean, data: boolean) => { sck.push(clock); mosi.push(data); miso.push(data); cs.push(false); };
  push(idle, false);
  let prev = false;
  for (const bit of bitsMsb) {
    if (opts.cpha === 0) {
      prev = !!bit;
      push(active, prev); push(idle, prev);
    } else {
      push(active, prev); prev = !!bit; push(idle, prev);
    }
  }
  push(idle, false);
  return { sck, mosi, miso, cs };
}

test('decodeSpiFrame supports all four CPOL/CPHA modes', () => {
  const bits = [1, 0, 1, 1, 0, 0, 1, 0]; // 0xB2
  for (const cpol of [0, 1] as const) {
    for (const cpha of [0, 1] as const) {
      const w = buildSpi(bits, { cpol, cpha });
      const frames = decodeSpiFrame(w.mosi, w.miso, w.sck, w.cs, { cpol, cpha });
      assert.equal(frames.length, 1, `CPOL=${cpol} CPHA=${cpha}`);
      assert.equal(frames[0]?.mosi, 0xb2, `CPOL=${cpol} CPHA=${cpha}`);
      assert.equal(frames[0]?.miso, 0xb2, `CPOL=${cpol} CPHA=${cpha}`);
    }
  }
});

test('decodeSpiFrame honors LSB-first and chip-select framing', () => {
  const bits = [0, 1, 0, 0, 1, 1, 0, 1]; // LSB-first encodes 0xB2 as well (mirror of MSB order)
  const w = buildSpi(bits, { cpol: 0, cpha: 0 });
  const frames = decodeSpiFrame(w.mosi, w.miso, w.sck, w.cs, { bitOrder: 'lsb' });
  assert.equal(frames[0]?.mosi, 0xb2);
  // CS high mid-stream discards the partial byte.
  w.cs[w.cs.length - 4] = true;
  assert.equal(decodeSpiFrame(w.mosi, w.miso, w.sck, w.cs, {}).length, 0);
});

/* ---------- UART waveform builder ---------- */
function buildUart(byte: number, opts: { spb?: number; parity?: 'none' | 'even' | 'odd'; stop?: 1 | 2; forceParity?: boolean; forceStopLow?: boolean; break?: boolean } = {}): { rx: boolean[]; sampleRate: number; baud: number } {
  const spb = opts.spb ?? 16;
  const parity = opts.parity ?? 'none';
  const stop = opts.stop ?? 1;
  const rx: boolean[] = new Array(spb * 4).fill(true); // idle
  const add = (v: boolean, n = spb) => { for (let i = 0; i < n; i++) rx.push(v); };
  if (opts.break) {
    add(false, spb * 12);
    return { rx, sampleRate: spb * 9600, baud: 9600 };
  }
  add(false); // start
  for (let b = 0; b < 8; b++) add(((byte >> b) & 1) === 1);
  if (parity !== 'none') {
    const ones = byte.toString(2).split('').filter((x) => x === '1').length;
    const p = parity === 'even' ? ones % 2 === 0 : ones % 2 === 1;
    add(opts.forceParity ? !p : p);
  }
  add(!opts.forceStopLow, spb * stop);
  add(true, spb * 4);
  return { rx, sampleRate: spb * 9600, baud: 9600 };
}

test('decodeUartBytes decodes 8N1 cleanly and flags framing errors', () => {
  const ok = buildUart(0x41);
  const [frame] = decodeUartBytes(ok.rx, ok.sampleRate, ok.baud);
  assert.equal(frame?.byte, 0x41);
  assert.equal(frame?.framingOk, true);
  assert.equal(frame?.parityOk, true);
  assert.equal(frame?.break, false);

  const bad = buildUart(0x41, { forceStopLow: true });
  const [badFrame] = decodeUartBytes(bad.rx, bad.sampleRate, bad.baud);
  assert.equal(badFrame?.byte, 0x41);
  assert.equal(badFrame?.framingOk, false);
});

test('decodeUartBytes checks even/odd parity and detects break conditions', () => {
  const evenOk = buildUart(0x03, { parity: 'even' }); // two ones -> even parity bit 0
  assert.equal(decodeUartBytes(evenOk.rx, evenOk.sampleRate, evenOk.baud, { parity: 'even' })[0]?.parityOk, true);

  const evenBad = buildUart(0x03, { parity: 'even', forceParity: true });
  assert.equal(decodeUartBytes(evenBad.rx, evenBad.sampleRate, evenBad.baud, { parity: 'even' })[0]?.parityOk, false);

  const oddOk = buildUart(0x03, { parity: 'odd' });
  assert.equal(decodeUartBytes(oddOk.rx, oddOk.sampleRate, oddOk.baud, { parity: 'odd' })[0]?.parityOk, true);

  const brk = buildUart(0, { break: true });
  const frames = decodeUartBytes(brk.rx, brk.sampleRate, brk.baud);
  assert.equal(frames[0]?.break, true);
  assert.equal(frames[0]?.framingOk, false);
});

test('decodeUartBytes rejects impossible sample-rate/baud ratios', () => {
  const w = buildUart(0x55);
  assert.deepEqual(decodeUartBytes(w.rx, 0, w.baud), []);
  assert.deepEqual(decodeUartBytes(w.rx, w.sampleRate, 0), []);
  assert.deepEqual(decodeUartBytes(w.rx, 100, 9600), []); // < 2 samples per bit
  assert.deepEqual(decodeUartBytes(w.rx, w.sampleRate * 1e6, w.baud), []); // absurd ratio
});

test('estimateUartBaud snaps to the standard baud rate and rejects noise', () => {
  const w = buildUart(0x41, { spb: 16 });
  assert.equal(estimateUartBaud(w.rx, w.sampleRate), 9600);
  const fast = buildUart(0x55, { spb: 8 });
  assert.equal(estimateUartBaud(fast.rx, fast.sampleRate), 9600);
  assert.equal(estimateUartBaud([true, true, true, true], 153600), null);
  assert.equal(estimateUartBaud([], 153600), null);
  assert.equal(estimateUartBaud(w.rx, Number.NaN), null);
  // 7 samples/bit at the same sample rate is far from any standard rate -> null rather than a wrong guess
  const odd = buildUart(0x41, { spb: 7 });
  assert.equal(estimateUartBaud(odd.rx, 153600), null);
});
