/* Virtual-peripherals lab: interactive demos for the built-in library shims.
   Each row runs a real shim instance and shows its output, so the shims are exercised by the app UI. */
import { useState } from 'react';
import { Icon } from '../icons.tsx';
import {
  OneWireTempShim, MqttClientShim, GfxCanvasShim, TaskSchedulerShim, newPingDistanceToEchoUs,
  DotStarStripShim, gpsDistanceMeters, IrRemoteShim, PreferencesNvsShim, ads1115VoltsToRaw
} from './library-builtins.ts';
import { RunningAverage, DebounceButtonShim } from './library-shims.ts';
import { NeoPixelStrip, Max7219Matrix, escPwmToThrottle, differentialDriveMix, RfidCardEmulator, VirtualSdFs, soilMoistureToAdc, gasPpmToVoltage, solenoidStrokePosition, RPI_40PIN_GPIO_MAP } from './robotics-sensors.ts';

export function ShimLab() {
  const [out, setOut] = useState<Record<string, string>>({});
  const [adsV, setAdsV] = useState('1.25');
  const [pingCm, setPingCm] = useState('100');
  const run = (id: string, fn: () => string) => setOut((o) => ({ ...o, [id]: fn() }));

  const demos: Array<{ id: string; label: string; hint: string; run: () => string }> = [
    {
      id: 'onewire', label: 'DS18B20 temperature', hint: 'OneWireTempShim',
      run: () => { const s = new OneWireTempShim(); s.tempC = 22.5; return s.getTempC() + ' °C = ' + s.getTempF() + ' °F'; }
    },
    {
      id: 'mqtt', label: 'MQTT publish', hint: 'MqttClientShim',
      run: () => { const c = new MqttClientShim(); c.publish('home/temp', '22.5'); c.publish('home/hum', '45'); return c.outbox.map((m) => m.topic + '=' + m.payload).join(' · '); }
    },
    {
      id: 'gfx', label: 'GFX draw ops', hint: 'GfxCanvasShim',
      run: () => { const g = new GfxCanvasShim(); g.drawPixel(1, 2, 0xFFFF); g.drawLine(0, 0, 10, 10, 0xF800); g.drawRect(2, 2, 8, 8, 0x07E0); return g.ops.length + ' ops · ' + g.ops.map((o) => o.op).join(', '); }
    },
    {
      id: 'tasks', label: 'Cooperative tasks', hint: 'TaskSchedulerShim',
      run: () => { const s = new TaskSchedulerShim(); let n = 0; s.add(100, () => n++); s.add(250, () => (n += 10)); const ran = s.execute(300); return ran + ' ran @300ms → counter ' + n; }
    },
    {
      id: 'ping', label: 'HC-SR04 echo · ' + pingCm + ' cm', hint: 'newPingDistanceToEchoUs',
      run: () => newPingDistanceToEchoUs(parseFloat(pingCm) || 0) + ' µs round-trip'
    },
    {
      id: 'dotstar', label: 'DotStar pixel', hint: 'DotStarStripShim',
      run: () => { const d = new DotStarStripShim(8); d.setPixel(3, 255, 0, 128, 20); const p = d.getPixel(3); return 'px3 R' + p[0] + ' G' + p[1] + ' B' + p[2] + ' @' + p[3] + '/31'; }
    },
    {
      id: 'gps', label: 'GPS distance', hint: 'gpsDistanceMeters',
      run: () => gpsDistanceMeters(48.8584, 2.2945, 51.5007, -0.1246) + ' m (Eiffel → Big Ben)'
    },
    {
      id: 'ir', label: 'IR NEC frame', hint: 'IrRemoteShim',
      run: () => { const r = new IrRemoteShim(); r.sendNec(0x20DF10EF); return 'decoded 0x' + ((r.decode() ?? 0) >>> 0).toString(16).toUpperCase(); }
    },
    {
      id: 'nvs', label: 'NVS preferences', hint: 'PreferencesNvsShim',
      run: () => { const p = new PreferencesNvsShim(); p.put('wifi', 'ssid', 'Schemarick'); p.put('wifi', 'ch', 6); return 'ssid=' + p.get('wifi', 'ssid') + ' · ch=' + p.get('wifi', 'ch'); }
    },
    {
      id: 'ads', label: 'ADS1115 code · ' + adsV + ' V', hint: 'ads1115VoltsToRaw',
      run: () => 'raw ' + ads1115VoltsToRaw(parseFloat(adsV) || 0) + ' @ ±4.096 V'
    },
    {
      id: 'avg', label: 'Running average', hint: 'RunningAverage',
      run: () => { const a = new RunningAverage(4); [2, 4, 6, 8, 10].forEach((x) => a.add(x)); return 'window avg = ' + a.average().toFixed(2); }
    },
    {
      id: 'debounce', label: 'Button debounce', hint: 'DebounceButtonShim',
      run: () => { const d = new DebounceButtonShim(20); let roses = 0; ([[true, 0], [false, 5], [true, 12], [true, 25], [true, 40]] as Array<[boolean, number]>).forEach(([p, t]) => { d.update(p, t); if (d.rose()) roses++; }); return 'stable=' + (d.read() ? 'down' : 'up') + ' · rose edges=' + roses; }
    },
    {
      id: 'neopixel', label: 'NeoPixel strip', hint: 'NeoPixelStrip',
      run: () => { const s = new NeoPixelStrip(8); s.setPixel(0, 255, 0, 0); s.setPixel(1, 0, 255, 0); const p = s.getPixel(1); return 'px1 = rgb(' + p.join(',') + ') of 8'; }
    },
    {
      id: 'max7219', label: 'MAX7219 matrix', hint: 'Max7219Matrix',
      run: () => { const m = new Max7219Matrix(2); m.setRow(0, 3, 0b10110010); return 'row3 = 0x' + m.getRow(0, 3).toString(16).toUpperCase(); }
    },
    {
      id: 'esc', label: 'ESC PWM throttle', hint: 'escPwmToThrottle',
      run: () => { const r = escPwmToThrottle(1600); return Math.round(r.throttle01 * 100) + '% → ' + Math.round(r.rpm) + ' rpm'; }
    },
    {
      id: 'drivetrain', label: 'Differential drive', hint: 'differentialDriveMix',
      run: () => { const m = differentialDriveMix(0.6, 0.3); return 'left ' + m.left.toFixed(2) + ' · right ' + m.right.toFixed(2); }
    },
    {
      id: 'rfid', label: 'RFID tap', hint: 'RfidCardEmulator',
      run: () => { const r = new RfidCardEmulator(); r.tap('04A2B3C4'); const uid = r.readUid(); r.remove(); return 'uid ' + uid + ' → after remove ' + r.readUid(); }
    },
    {
      id: 'sd', label: 'Virtual SD card', hint: 'VirtualSdFs',
      run: () => { const fs = new VirtualSdFs(); fs.write('/data.csv', 't,v\n0,5'); const n = fs.read('/data.csv')?.length || 0; return fs.list().length + ' file · ' + n + ' bytes'; }
    },
    {
      id: 'soil', label: 'Soil moisture', hint: 'soilMoistureToAdc',
      run: () => '40% → ADC ' + soilMoistureToAdc(40) + ' (10-bit)'
    },
    {
      id: 'gas', label: 'Gas sensor', hint: 'gasPpmToVoltage',
      run: () => '300 ppm → ' + gasPpmToVoltage(300).toFixed(2) + ' V'
    },
    {
      id: 'solenoid', label: 'Solenoid stroke', hint: 'solenoidStrokePosition',
      run: () => '50% coil, energized → ' + solenoidStrokePosition(0.5, true).toFixed(2)
    },
    {
      id: 'rpi', label: 'RPi GPIO map', hint: 'RPI_40PIN_GPIO_MAP',
      run: () => 'pin 3 = ' + (RPI_40PIN_GPIO_MAP[3] ?? 'n/a') + ' · pin 40 = ' + (RPI_40PIN_GPIO_MAP[40] ?? 'n/a')
    }
  ];

  return (
    <section className="glass calc-card">
      <div className="calc-head">
        <div className="calc-title">
          <span className="calc-ic" style={{ color: '#BF5AF2' }}><Icon name="layers" size={16} /></span>
          <div><h3>Virtual Peripherals</h3><span className="calc-formula">built-in library shims · run each demo</span></div>
        </div>
      </div>
      <div className="shim-list">
        {demos.map((d) => (
          <div key={d.id} className="shim-row">
            <div className="shim-main">
              <b>{d.label}</b>
              <span className="shim-hint mono">{d.hint}</span>
              {out[d.id] && <span className="shim-out mono">{out[d.id]}</span>}
            </div>
            {d.id === 'ping' && (
              <input className="txt-in mono shim-in" type="number" aria-label="Distance in cm" value={pingCm} onChange={(e: any) => setPingCm(e.target.value)} />
            )}
            {d.id === 'ads' && (
              <input className="txt-in mono shim-in" type="number" step="0.1" aria-label="Voltage for ADS1115" value={adsV} onChange={(e: any) => setAdsV(e.target.value)} />
            )}
            <button type="button" className="btn btn-sm" onClick={() => run(d.id, d.run)}>Run</button>
          </div>
        ))}
      </div>
      <p className="calc-note">Each demo instantiates the same shim classes the sketch runtime uses for virtual sensors, displays and radios.</p>
    </section>
  );
}
