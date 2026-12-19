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
  constructor(public readonly count: number) {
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
