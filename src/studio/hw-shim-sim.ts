/* Deterministic headless hardware-shim simulation suite shared by ShimLab and CI (0644).
   Every simulation is pure: no Date.now(), no Math.random(), no DOM. */
import { OneWireTempShim, MqttClientShim, GfxCanvasShim, TaskSchedulerShim, newPingDistanceToEchoUs, DotStarStripShim, gpsDistanceMeters, IrRemoteShim, PreferencesNvsShim, ads1115VoltsToRaw } from './library-builtins.ts';
import { RunningAverage, DebounceButtonShim } from './library-shims.ts';
import { evaluateBreakpointCondition } from './debugger-core.ts';
import { encodeCanFrameBits, decodeCanFrames, decodeUartBytes, exportProtocolFramesJson } from './protocol-decoders.ts';
import { SerialScrollback, serialLinesToTimestampedCsv } from './serial-tools.ts';
import { crc32 } from './hw-flashing.ts';

export interface ShimSimulation {
  id: string;
  label: string;
  run: () => string;
}

export interface ShimSimulationResult {
  id: string;
  output: string;
  ok: boolean;
}

/** The canonical deterministic simulations; the same list drives the UI and headless tests. */
export const SHIM_SIMULATIONS: ReadonlyArray<ShimSimulation> = Object.freeze([
  { id: 'onewire', label: 'DS18B20 temperature', run: () => { const s = new OneWireTempShim(); s.tempC = 22.5; return `${s.getTempC()} °C = ${s.getTempF()} °F`; } },
  { id: 'mqtt', label: 'MQTT publish', run: () => { const c = new MqttClientShim(); c.publish('home/temp', '22.5'); c.publish('home/hum', '45'); return c.outbox.map((m) => `${m.topic}=${m.payload}`).join(' · '); } },
  { id: 'gfx', label: 'GFX draw ops', run: () => { const g = new GfxCanvasShim(); g.drawPixel(1, 2, 0xffff); g.drawLine(0, 0, 10, 10, 0xf800); g.drawRect(2, 2, 8, 8, 0x07e0); return `${g.ops.length} ops · ${g.ops.map((o) => o.op).join(', ')}`; } },
  { id: 'tasks', label: 'Cooperative tasks', run: () => { const s = new TaskSchedulerShim(); let n = 0; s.add(100, () => n++); s.add(250, () => (n += 10)); const ran = s.execute(300); return `${ran} ran @300ms → counter ${n}`; } },
  { id: 'ping', label: 'HC-SR04 echo', run: () => `${newPingDistanceToEchoUs(100)} µs round-trip` },
  { id: 'dotstar', label: 'DotStar pixel', run: () => { const d = new DotStarStripShim(8); d.setPixel(3, 255, 0, 128, 20); const p = d.getPixel(3); return `px3 R${p[0]} G${p[1]} B${p[2]} @${p[3]}/31`; } },
  { id: 'gps', label: 'GPS distance', run: () => `${gpsDistanceMeters(48.8584, 2.2945, 51.5007, -0.1246)} m (Eiffel → Big Ben)` },
  { id: 'ir', label: 'IR NEC frame', run: () => { const r = new IrRemoteShim(); r.sendNec(0x20df10ef); return `decoded 0x${((r.decode() ?? 0) >>> 0).toString(16).toUpperCase()}`; } },
  { id: 'nvs', label: 'NVS preferences', run: () => { const p = new PreferencesNvsShim(); p.put('wifi', 'ssid', 'Schemarick'); p.put('wifi', 'ch', 6); return `ssid=${p.get('wifi', 'ssid')} · ch=${p.get('wifi', 'ch')}`; } },
  { id: 'ads', label: 'ADS1115 code', run: () => `raw ${ads1115VoltsToRaw(1.25)} @ ±4.096 V` },
  { id: 'avg', label: 'Running average', run: () => { const a = new RunningAverage(4); [2, 4, 6, 8, 10].forEach((x) => a.add(x)); return `window avg = ${a.average().toFixed(2)}`; } },
  { id: 'debounce', label: 'Button debounce', run: () => { const d = new DebounceButtonShim(20); let roses = 0; ([[true, 0], [false, 5], [true, 12], [true, 25], [true, 40]] as Array<[boolean, number]>).forEach(([p, t]) => { d.update(p, t); if (d.rose()) roses++; }); return `stable=${d.read() ? 'down' : 'up'} · rose edges=${roses}`; } },
  { id: 'watch', label: 'Breakpoint condition', run: () => `i=42 -> ${evaluateBreakpointCondition('i == 42', { i: 42 })}, i=7 -> ${evaluateBreakpointCondition('i == 42', { i: 7 })}` },
  { id: 'can', label: 'CAN roundtrip', run: () => { const bits = encodeCanFrameBits({ id: 0x123, data: [0xde, 0xad] }); const frame = decodeCanFrames(bits)[0]; if (!frame) return 'no CAN frame decoded'; return `id=0x${frame.id.toString(16).toUpperCase()} data=${frame.data.map((b) => b.toString(16).padStart(2, '0')).join(' ')} crc=${frame.crcOk ? 'ok' : 'bad'}`; } },
  { id: 'uart', label: 'UART decode', run: () => { const rx: boolean[] = [true, true]; for (let k = 0; k < 16; k++) rx.push(false); for (let b = 0; b < 8; b++) { const bit = ((0x41 >> b) & 1) === 1; for (let k = 0; k < 16; k++) rx.push(bit); } for (let k = 0; k < 32; k++) rx.push(true); const frame = decodeUartBytes(rx, 16 * 9600, 9600)[0]; if (!frame) return 'no UART frame decoded'; return `0x${frame.byte.toString(16).toUpperCase()} framing=${frame.framingOk}`; } },
  { id: 'scrollback', label: 'Scrollback cap', run: () => { const sb = new SerialScrollback({ maxLines: 3 }); ['a', 'b', 'c', 'd', 'e'].forEach((l) => sb.append(l)); return `kept=${sb.lines().join('')} evicted=${sb.evictedLines}`; } },
  { id: 'csv', label: 'Timestamped CSV', run: () => serialLinesToTimestampedCsv([{ line: 'temp,22', receivedAtMs: 1_700_000_000_123 }]).trim().split('\n')[1] ?? '' },
  { id: 'crc', label: 'CRC-32', run: () => `0x${crc32(new Uint8Array([1, 2, 3, 4])).toString(16).toUpperCase()}` },
  { id: 'frames-json', label: 'Frame JSON export', run: () => { const json = exportProtocolFramesJson([{ protocol: 'CAN', timestampUs: 1234, timestampNs: 1_234_567, fields: { id: 0x123 } }]); return json.includes('"timestamp_us": 1234') && json.includes('"timestamp_ns": 1234567') ? 'exact timestamps preserved' : 'timestamp mismatch'; } }
]);

/** Run every simulation once, capturing failures instead of throwing. */
export function runHeadlessShimSuite(): ShimSimulationResult[] {
  return SHIM_SIMULATIONS.map((sim) => {
    try {
      return { id: sim.id, output: String(sim.run()), ok: true };
    } catch (error) {
      return { id: sim.id, output: `error: ${error instanceof Error ? error.message : String(error)}`, ok: false };
    }
  });
}

/** Stable FNV-1a fingerprint of a suite run, for determinism checks in CI. */
export function shimSuiteFingerprint(results: ShimSimulationResult[]): string {
  let h = 0x811c9dc5;
  const text = results.map((r) => `${r.id}:${r.ok ? 1 : 0}:${r.output}`).join('\n');
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}
