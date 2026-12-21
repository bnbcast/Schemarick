import { reportCaughtError } from './error-reporting.ts';
/* MQTT, BLE GATT, CAN bus, SPI Flash, OSC, MIDI & encoder/stepper helpers (strict TS, zero deps). */

/** Compute optical incremental encoder RPM from pulse count over elapsed milliseconds. */
export function opticalEncoderRpm(pulses: number, elapsedMs: number, pulsesPerRev = 20): number {
  if (elapsedMs <= 0 || pulsesPerRev <= 0) return 0;
  return Math.round(((pulses / pulsesPerRev) / (elapsedMs / 60000)) * 10) / 10;
}

/** Calculate NEMA 17 / DRV8825 / TMC2209 shaft angle (deg) from step count and microstepping factor. */
export function tmcMicrostepAngleDeg(steps: number, microsteps: 1 | 2 | 4 | 8 | 16 | 32 = 16, fullStepsPerRev = 200): number {
  const degPerStep = 360 / (Math.max(1, fullStepsPerRev) * microsteps);
  return Math.round(steps * degPerStep * 1000) / 1000;
}

const MAX_MQTT_HISTORY = 500;
const MAX_SPI_FLASH_BYTES = 16 * 1024 * 1024;

/** Lightweight in-memory MQTT pub/sub broker for virtual ESP32/IoT sketches. */
export class VirtualMqttBroker {
  private subs = new Map<string, Array<(topic: string, payload: string) => void>>();
  public history: Array<{ topic: string; payload: string }> = [];

  subscribe(topic: string, handler: (topic: string, payload: string) => void): void {
    const list = this.subs.get(topic) ?? [];
    list.push(handler);
    this.subs.set(topic, list);
  }

  publish(topic: string, payload: string): void {
    this.history.push({ topic, payload });
    if (this.history.length > MAX_MQTT_HISTORY) {
      this.history.splice(0, this.history.length - MAX_MQTT_HISTORY);
    }
    for (const h of this.subs.get(topic) ?? []) {
      try {
        h(topic, payload);
      } catch (caught) { reportCaughtError('studio-comms-buses', caught); /* isolate subscriber faults */ }
    }
  }
}

/** Mock BLE GATT characteristic registry for inspecting and updating values. */
export class BleGattRegistry {
  private chars = new Map<string, Uint8Array>();

  write(uuid: string, value: Uint8Array): void {
    this.chars.set(uuid.toLowerCase(), value.slice());
  }

  read(uuid: string): Uint8Array | null {
    return this.chars.get(uuid.toLowerCase()) ?? null;
  }

  listUuids(): string[] {
    return Array.from(this.chars.keys());
  }
}

interface CanBusFrame {
  id: number;
  extended?: boolean;
  data: number[];
}

/** Format a CAN 2.0A/B frame into compact hex log notation (`ID#DATA`). */
export function formatCanFrame(frame: CanBusFrame): string {
  const width = frame.extended ? 8 : 3;
  const idHex = (frame.id >>> 0).toString(16).toUpperCase().padStart(width, '0');
  const dataHex = frame.data.slice(0, 8).map((b) => (b & 0xff).toString(16).toUpperCase().padStart(2, '0')).join('');
  return `${idHex}#${dataHex}`;
}

export const OV2640_SAMPLE_SCENES: ReadonlyArray<{ id: string; label: string; resolution: string }> = [
  { id: 'checker', label: 'Checkerboard Calibration', resolution: '320x240' },
  { id: 'colorbars', label: 'SMPTE Color Bars', resolution: '320x240' },
  { id: 'lab', label: 'Electronics Workbench', resolution: '640x480' }
];

/** Map PWM duty (`0..255`) to normalized haptic vibration motor intensity (`0..1`). */
export function vibrationIntensity01(pwmDuty: number): number {
  return Math.round(Math.max(0, Math.min(1, pwmDuty / 255)) * 1000) / 1000;
}

/** Virtual external SPI Flash / SRAM chip with page read/write and hex inspection. */
export class SpiFlashMemory {
  private mem: Uint8Array;

  constructor(sizeBytes = 4096) {
    const safeSize = Number.isFinite(sizeBytes)
      ? Math.min(MAX_SPI_FLASH_BYTES, Math.max(16, Math.floor(sizeBytes)))
      : 4096;
    this.mem = new Uint8Array(safeSize).fill(0xff);
  }

  writeBytes(addr: number, bytes: number[]): void {
    for (let i = 0; i < bytes.length; i++) {
      if (addr + i >= 0 && addr + i < this.mem.length) this.mem[addr + i] = (bytes[i] ?? 0) & 0xff;
    }
  }

  readBytes(addr: number, len: number): number[] {
    return Array.from(this.mem.slice(Math.max(0, addr), Math.min(this.mem.length, addr + len)));
  }

  eraseAll(): void {
    this.mem.fill(0xff);
  }
}

/** Lightweight OSC message monitor & bounded packet logger. */
export class OscPacketMonitor {
  public packets: Array<{ address: string; args: unknown[]; tsMs: number }> = [];

  record(address: string, args: unknown[] = [], tsMs = Date.now()): void {
    this.packets.push({ address, args, tsMs });
    if (this.packets.length > 200) this.packets.shift();
  }

  clear(): void {
    this.packets = [];
  }
}

/** Live MIDI note-on/note-off and control-change (CC) state tracker. */
export class MidiNoteTracker {
  public activeNotes = new Map<number, number>();
  public ccValues = new Map<number, number>();

  noteOn(note: number, velocity = 127): void {
    if (velocity <= 0) this.activeNotes.delete(note);
    else this.activeNotes.set(note, velocity & 0x7f);
  }

  noteOff(note: number): void {
    this.activeNotes.delete(note);
  }

  setCc(controller: number, value: number): void {
    this.ccValues.set(controller & 0x7f, value & 0x7f);
  }
}
