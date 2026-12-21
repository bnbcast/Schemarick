/* Built-in Arduino/sensor library shims (OneWire, MQTT, GFX, TaskScheduler, NewPing, APA102, GPS, IR, NVS) (strict TS, zero deps). */

/** Minimal `OneWire` / `DallasTemperature` temperature sensor shim (°C/°F). */
export class OneWireTempShim {
  public tempC = 22.5;
  getTempC(): number { return this.tempC; }
  getTempF(): number { return Math.round((this.tempC * 9 / 5 + 32) * 100) / 100; }
}

/** Minimal `PubSubClient`-style MQTT client shim recording published messages. */
export class MqttClientShim {
  public connected = true;
  public outbox: Array<{ topic: string; payload: string }> = [];
  publish(topic: string, payload: string): boolean {
    if (!this.connected) return false;
    this.outbox.push({ topic, payload });
    return true;
  }
}

/** Minimal `Adafruit_GFX` drawing primitive recorder for virtual displays. */
export class GfxCanvasShim {
  public ops: Array<{ op: 'pixel' | 'line' | 'rect'; args: number[] }> = [];
  drawPixel(x: number, y: number, color: number): void { this.ops.push({ op: 'pixel', args: [x, y, color] }); }
  drawLine(x0: number, y0: number, x1: number, y1: number, color: number): void { this.ops.push({ op: 'line', args: [x0, y0, x1, y1, color] }); }
  drawRect(x: number, y: number, w: number, h: number, color: number): void { this.ops.push({ op: 'rect', args: [x, y, w, h, color] }); }
  clear(): void { this.ops = []; }
}

/** Cooperative `TaskScheduler`-style periodic callback runner. */
export class TaskSchedulerShim {
  private tasks: Array<{ intervalMs: number; lastRunMs: number; cb: () => void }> = [];
  add(intervalMs: number, cb: () => void): void { this.tasks.push({ intervalMs, lastRunMs: 0, cb }); }
  execute(nowMs: number): number {
    let ran = 0;
    for (const t of this.tasks) {
      if (nowMs - t.lastRunMs >= t.intervalMs) { t.lastRunMs = nowMs; t.cb(); ran++; }
    }
    return ran;
  }
}

/** Convert HC-SR04 target distance (cm) to round-trip ultrasonic echo pulse (µs). */
export function newPingDistanceToEchoUs(distanceCm: number): number {
  return Math.round(Math.max(0, distanceCm) * 58.3);
}

/** `APA102` / `DotStar` RGB+brightness pixel buffer. */
export class DotStarStripShim {
  private pixels: Array<[number, number, number, number]>;
  public readonly count: number;

  constructor(count: number) {
    this.count = count;
    this.pixels = Array.from({ length: Math.max(1, count) }, () => [0, 0, 0, 31]);
  }
  setPixel(i: number, r: number, g: number, b: number, brightness = 31): void {
    if (i >= 0 && i < this.pixels.length) this.pixels[i] = [r & 0xff, g & 0xff, b & 0xff, brightness & 31];
  }
  getPixel(i: number): [number, number, number, number] { return this.pixels[i] ?? [0, 0, 0, 0]; }
}

/** Minimal `TinyGPS++` coordinate holder & Haversine distance calculator (meters). */
export function gpsDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

/** Minimal `IRremote` send/receive code queue shim. */
export class IrRemoteShim {
  private queue: number[] = [];
  sendNec(code: number): void { this.queue.push(code >>> 0); }
  decode(): number | null { return this.queue.shift() ?? null; }
}

/** Minimal ESP32 `Preferences` (NVS) namespaced key-value store shim. */
export class PreferencesNvsShim {
  private store = new Map<string, string | number | boolean>();
  put(namespace: string, key: string, value: string | number | boolean): void { this.store.set(`${namespace}:${key}`, value); }
  get(namespace: string, key: string): string | number | boolean | null { return this.store.get(`${namespace}:${key}`) ?? null; }
}

/** Typed voltage/current/environmental helpers for ADS1115, INA219, and BME680 shims. */
export function ads1115VoltsToRaw(volts: number, fullScaleV = 4.096): number {
  return Math.max(-32768, Math.min(32767, Math.round((volts / Math.max(0.1, fullScaleV)) * 32767)));
}

/* ---------------------------------------------------------------------------
 * Shim API signature audit against the real upstream APIs (0625).
 * ------------------------------------------------------------------------- */

export interface ShimApiSignature {
  /** Exported shim class name in this module or library-shims.ts. */
  symbol: string;
  /** Real upstream library the shim emulates. */
  upstream: string;
  supported: 'full' | 'partial' | 'simulated-only';
  methods: Array<{ name: string; arity: number }>;
  /** Documented difference from the upstream API, when partial. */
  deviation?: string;
}

export const SHIM_API_SIGNATURES: ReadonlyArray<ShimApiSignature> = Object.freeze([
  { symbol: 'OneWireTempShim', upstream: 'DallasTemperature', supported: 'partial', methods: [{ name: 'getTempC', arity: 0 }, { name: 'getTempF', arity: 0 }], deviation: 'Zero-arg convenience helpers instead of getTempCByIndex(uint8_t)/getTempC(DeviceAddress).' },
  { symbol: 'MqttClientShim', upstream: 'PubSubClient', supported: 'partial', methods: [{ name: 'publish', arity: 2 }], deviation: 'No connect()/loop()/subscribe() state machine; publish is the shimmed subset.' },
  { symbol: 'GfxCanvasShim', upstream: 'Adafruit_GFX', supported: 'partial', methods: [{ name: 'drawPixel', arity: 3 }, { name: 'drawLine', arity: 5 }, { name: 'drawRect', arity: 5 }] },
  { symbol: 'TaskSchedulerShim', upstream: 'TaskScheduler', supported: 'partial', methods: [{ name: 'add', arity: 2 }, { name: 'execute', arity: 1 }], deviation: 'add() takes interval + callback instead of Task objects.' },
  { symbol: 'DotStarStripShim', upstream: 'Adafruit_DotStar', supported: 'partial', methods: [{ name: 'setPixel', arity: 4 }, { name: 'getPixel', arity: 1 }] },
  { symbol: 'IrRemoteShim', upstream: 'IRremote', supported: 'partial', methods: [{ name: 'sendNec', arity: 1 }, { name: 'decode', arity: 0 }] },
  { symbol: 'PreferencesNvsShim', upstream: 'Preferences (ESP32)', supported: 'partial', methods: [{ name: 'put', arity: 3 }, { name: 'get', arity: 2 }], deviation: 'Namespace is passed per call instead of begin(namespace).' },
  { symbol: 'RunningAverage', upstream: 'RunningAverage', supported: 'full', methods: [{ name: 'add', arity: 1 }, { name: 'average', arity: 0 }, { name: 'clear', arity: 0 }] },
  { symbol: 'DebounceButtonShim', upstream: 'Bounce2', supported: 'partial', methods: [{ name: 'update', arity: 2 }, { name: 'read', arity: 0 }, { name: 'rose', arity: 0 }, { name: 'fell', arity: 0 }], deviation: 'update(rawPressed, nowMs) instead of update() reading a pin.' }
]);

/** Compare exported shim classes' real method arities against the upstream reference table. */
export function checkShimApiCompatibility(registry: Record<string, unknown>): Array<{
  symbol: string;
  upstream: string;
  supported: ShimApiSignature['supported'];
  ok: boolean;
  missing: string[];
  arityMismatches: Array<{ method: string; expected: number; actual: number }>;
  deviation?: string | undefined;
}> {
  return SHIM_API_SIGNATURES.map((spec) => {
    const ctor = registry[spec.symbol];
    const proto = ctor && typeof ctor === 'function' ? (ctor as { prototype?: Record<string, unknown> }).prototype : undefined;
    const missing: string[] = [];
    const arityMismatches: Array<{ method: string; expected: number; actual: number }> = [];
    for (const method of spec.methods) {
      const fn = proto ? proto[method.name] : undefined;
      if (typeof fn !== 'function') { missing.push(method.name); continue; }
      const actual = (fn as (...args: unknown[]) => unknown).length;
      if (actual !== method.arity) arityMismatches.push({ method: method.name, expected: method.arity, actual });
    }
    return { symbol: spec.symbol, upstream: spec.upstream, supported: spec.supported, ok: missing.length === 0 && arityMismatches.length === 0, missing, arityMismatches, deviation: spec.deviation };
  });
}

/* ---------------------------------------------------------------------------
 * Board pinout reference & validation (0625).
 * ------------------------------------------------------------------------- */

export interface BoardPinout {
  boardId: 'uno' | 'esp32' | 'rp2040' | 'stm32';
  boardName: string;
  logicVolts: number;
  adcBits: number;
  i2c: { sda: string; scl: string };
  spi: { mosi: string; miso: string; sck: string; cs: string };
  uart: { tx: string; rx: string };
  notes: string[];
}

export const BOARD_PINOUTS: Readonly<Record<BoardPinout['boardId'], BoardPinout>> = Object.freeze({
  uno: { boardId: 'uno', boardName: 'Arduino Uno R3', logicVolts: 5, adcBits: 10, i2c: { sda: 'A4', scl: 'A5' }, spi: { mosi: '11', miso: '12', sck: '13', cs: '10' }, uart: { tx: '1', rx: '0' }, notes: ['UART pins double as USB serial.', 'SPI header is the ICSP/6-pin block.'] },
  esp32: { boardId: 'esp32', boardName: 'ESP32 DevKit', logicVolts: 3.3, adcBits: 12, i2c: { sda: '21', scl: '22' }, spi: { mosi: '23', miso: '19', sck: '18', cs: '5' }, uart: { tx: '1', rx: '3' }, notes: ['Default Wire pins; remappable in matrix.', 'ADC2 is unavailable while Wi-Fi is on.'] },
  rp2040: { boardId: 'rp2040', boardName: 'Raspberry Pi Pico', logicVolts: 3.3, adcBits: 12, i2c: { sda: '4', scl: '5' }, spi: { mosi: '19', miso: '16', sck: '18', cs: '17' }, uart: { tx: '0', rx: '1' }, notes: ['I2C0 default pins.', 'SPI0 default pins (RX=16, CSn=17, SCK=18, TX=19).'] },
  stm32: { boardId: 'stm32', boardName: 'STM32 Blue Pill', logicVolts: 3.3, adcBits: 12, i2c: { sda: 'PB7', scl: 'PB6' }, spi: { mosi: 'PA7', miso: 'PA6', sck: 'PA5', cs: 'PA4' }, uart: { tx: 'PA9', rx: 'PA10' }, notes: ['I2C1 is PB6/PB7.', 'USART1 is PA9/PA10.'] }
});

/** Validate a pinout table: every pin present, unique within a bus, and no cross-bus collisions. */
export function validateBoardPinout(board: BoardPinout): string[] {
  const problems: string[] = [];
  const buses: Array<[string, string[]]> = [
    ['I2C', [board.i2c.sda, board.i2c.scl]],
    ['SPI', [board.spi.mosi, board.spi.miso, board.spi.sck, board.spi.cs]],
    ['UART', [board.uart.tx, board.uart.rx]]
  ];
  const owner = new Map<string, string[]>();
  for (const [bus, pins] of buses) {
    if (pins.some((p) => !p || !String(p).trim())) problems.push(`${bus} has an empty pin.`);
    const unique = new Set(pins.map((p) => String(p).trim().toUpperCase()));
    if (unique.size !== pins.length) problems.push(`${bus} assigns the same pin to multiple signals.`);
    for (const pin of unique) {
      const list = owner.get(pin) ?? [];
      list.push(bus);
      owner.set(pin, list);
    }
  }
  for (const [pin, list] of owner) {
    if (list.length > 1) problems.push(`Pin ${pin} is shared by ${list.join(' and ')}.`);
  }
  if (!(board.logicVolts > 0)) problems.push('Logic voltage must be positive.');
  if (![8, 10, 12, 16].includes(board.adcBits)) problems.push(`Unusual ADC width ${board.adcBits}.`);
  return problems;
}
