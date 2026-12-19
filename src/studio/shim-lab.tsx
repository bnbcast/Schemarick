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
import { LcdCgramBuffer, SEVEN_SEG_FONT, encodeSevenSegDigit, STEPPER_HALF_STEP_SEQ, dcMotorStep, encodeNecIrFrame, buildModbusRtuFrame, hx711WeightToAdc, pressureToAltitudeM, peltierSideTemps, ssrZeroCrossGate, optocouplerOutputMa, RtcClockState } from './sensor-models.ts';
import { decodeI2cFrame, decodeSpiFrame, decodeUartBytes, QuadratureEncoder, formatNmeaGpgga, SchmittTrigger, AnalogMux16, ShiftRegisterChain, evaluateLipoBms, USB_PD_PROFILES, negotiateUsbPd } from './protocol-decoders.ts';
import { checkThermalWattageExceeded, FuseModel, inductorFlybackVoltage, astable555Waveform, pwmRipplePeakToPeakV, simulateContactBounce, checkContinuityBeep, bridgeRectifierOutputV, buckInductorRippleA, checkOpAmpClipping } from './power-sim-tools.ts';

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
    },
    {
      id: 'lcd', label: 'LCD custom char', hint: 'LcdCgramBuffer',
      run: () => { const b = new LcdCgramBuffer(); b.createChar(0, [14, 17, 17, 17, 14, 0, 0, 0]); return 'char0 rows: ' + b.getChar(0).join(','); }
    },
    {
      id: 'sevenseg', label: 'Seven-segment font', hint: 'SEVEN_SEG_FONT · encodeSevenSegDigit',
      run: () => 'font keys: ' + Object.keys(SEVEN_SEG_FONT).length + ' · "4"+dp = 0x' + encodeSevenSegDigit('4', true).toString(16).toUpperCase()
    },
    {
      id: 'stepper', label: 'Stepper sequence', hint: 'STEPPER_HALF_STEP_SEQ',
      run: () => STEPPER_HALF_STEP_SEQ.length + ' half-steps · first [' + STEPPER_HALF_STEP_SEQ[0].join(',') + ']'
    },
    {
      id: 'dcmotor', label: 'DC motor step', hint: 'dcMotorStep',
      run: () => { const r = dcMotorStep(0, 6, 0.1); return 'rpm ' + r.rpm + ' · back-EMF ' + r.backEmfV + ' V'; }
    },
    {
      id: 'nec', label: 'NEC IR frame', hint: 'encodeNecIrFrame',
      run: () => '0x' + encodeNecIrFrame(0x04, 0x10).toString(16).toUpperCase()
    },
    {
      id: 'modbus', label: 'Modbus RTU frame', hint: 'buildModbusRtuFrame',
      run: () => 'frame: ' + Array.from(buildModbusRtuFrame(1, 3, [0, 10])).map((x) => x.toString(16).padStart(2, '0')).join(' ')
    },
    {
      id: 'hx711', label: 'HX711 scale', hint: 'hx711WeightToAdc',
      run: () => '250 g → ' + hx711WeightToAdc(250) + ' counts'
    },
    {
      id: 'bmp', label: 'Pressure altitude', hint: 'pressureToAltitudeM',
      run: () => '900 hPa → ' + pressureToAltitudeM(900).toFixed(0) + ' m'
    },
    {
      id: 'peltier', label: 'Peltier sides', hint: 'peltierSideTemps',
      run: () => { const p = peltierSideTemps(25, 0.5); return 'hot ' + p.hotC + ' °C · cold ' + p.coldC + ' °C'; }
    },
    {
      id: 'ssr', label: 'SSR zero-cross', hint: 'ssrZeroCrossGate',
      run: () => 'ac 0V: request on → ' + ssrZeroCrossGate(true, false, 0) + ' · ac 120V: ' + ssrZeroCrossGate(true, false, 120)
    },
    {
      id: 'opto', label: 'Optocoupler out', hint: 'optocouplerOutputMa',
      run: () => '10 mA LED @80% CTR → ' + optocouplerOutputMa(10, 80) + ' mA'
    },
    {
      id: 'rtc', label: 'RTC clock', hint: 'RtcClockState',
      run: () => { const r = new RtcClockState(); r.setEpochMs(1700000000000); return 'now ≈ ' + r.now().toISOString().slice(0, 19).replace('T', ' '); }
    },
    {
      id: 'i2c', label: 'I2C decoder', hint: 'decodeI2cFrame',
      run: () => {
        const sda: boolean[] = [], scl: boolean[] = [];
        const push = (s: boolean, c: boolean, k = 2) => { for (let i = 0; i < k; i++) { sda.push(s); scl.push(c); } };
        push(true, true); push(false, true);
        [1, 0, 1, 0, 0, 0, 0, 0, 0].forEach((b) => { push(b === 1, false); push(b === 1, true); });
        push(false, false); push(false, true); push(true, true);
        const ev = decodeI2cFrame(sda, scl);
        return ev.map((e) => e.type === 'ADDR' ? 'ADDR 0x' + (e.address ?? 0).toString(16).toUpperCase() + e.rw + (e.ack ? ' ACK' : ' NAK') : e.type === 'DATA' ? 'DATA 0x' + (e.byte ?? 0).toString(16) : e.type).join(' · ');
      }
    },
    {
      id: 'spi', label: 'SPI decoder', hint: 'decodeSpiFrame',
      run: () => {
        const mosi: boolean[] = [], miso: boolean[] = [], sck: boolean[] = [], cs: boolean[] = [];
        const push = (m: boolean, mi: boolean, s: boolean, c: boolean, k = 1) => { for (let i = 0; i < k; i++) { mosi.push(m); miso.push(mi); sck.push(s); cs.push(c); } };
        push(false, false, false, true, 2);
        for (let b = 7; b >= 0; b--) { const mb = ((0xA5 >> b) & 1) === 1, rb = ((0x3C >> b) & 1) === 1; push(mb, rb, false, false); push(mb, rb, true, false); }
        push(false, false, false, true, 2);
        const r = decodeSpiFrame(mosi, miso, sck, cs)[0];
        return 'MOSI 0x' + (r ? r.mosi.toString(16).toUpperCase() : '--') + ' · MISO 0x' + (r ? r.miso.toString(16).toUpperCase() : '--');
      }
    },
    {
      id: 'uart', label: 'UART decoder', hint: 'decodeUartBytes',
      run: () => {
        const rx: boolean[] = [];
        const push = (v: boolean, k: number) => { for (let i = 0; i < k; i++) rx.push(v); };
        push(true, 12); push(false, 10);
        for (let b = 0; b < 8; b++) push(((0x41 >> b) & 1) === 1, 10);
        push(true, 12);
        const r = decodeUartBytes(rx, 96000, 9600)[0];
        return r ? '"' + String.fromCharCode(r.byte) + '" (0x' + r.byte.toString(16).toUpperCase() + ') framing ' + (r.framingOk ? 'OK' : 'ERR') : 'no frame';
      }
    },
    {
      id: 'encoder', label: 'Quadrature encoder', hint: 'QuadratureEncoder',
      run: () => { const q = new QuadratureEncoder(); q.step(1); q.step(1); q.step(-1); const s = q.read(); return 'pos ' + s.position + ' · A' + Number(s.a) + ' B' + Number(s.b); }
    },
    {
      id: 'nmea', label: 'NMEA GPGGA', hint: 'formatNmeaGpgga',
      run: () => formatNmeaGpgga(48.8584, 2.2945).slice(0, 44) + '…'
    },
    {
      id: 'schmitt', label: 'Schmitt trigger', hint: 'SchmittTrigger',
      run: () => { const t = new SchmittTrigger(1.0, 2.0); const seq = [0.5, 1.5, 2.2, 1.4, 0.8].map((v) => (t.update(v) ? 1 : 0)); return '0.5/1.5/2.2/1.4/0.8 V → ' + seq.join(' '); }
    },
    {
      id: 'mux', label: 'Analog mux 16', hint: 'AnalogMux16',
      run: () => { const m = new AnalogMux16(); m.select(3); return 'select 3 @ [10,20,30,40] → ' + m.route([10, 20, 30, 40]); }
    },
    {
      id: 'shiftreg', label: 'Shift register', hint: 'ShiftRegisterChain',
      run: () => { const sr = new ShiftRegisterChain(1); for (let i = 0; i < 8; i++) sr.shiftIn(((0xB4 >> i) & 1) === 1); sr.latch(); return 'latched 0x' + sr.readBytes()[0].toString(16).toUpperCase(); }
    },
    {
      id: 'lipo', label: 'LiPo BMS', hint: 'evaluateLipoBms',
      run: () => { const a = evaluateLipoBms(3.7, 1.2); const b = evaluateLipoBms(4.3, 0.5); return '3.7V/1.2A → ' + a.fault + ' · 4.3V → ' + b.fault; }
    },
    {
      id: 'usbpd', label: 'USB-PD negotiate', hint: 'USB_PD_PROFILES · negotiateUsbPd',
      run: () => { const n = negotiateUsbPd(15, 20); return 'profiles ' + USB_PD_PROFILES.join('/') + ' V · request 15V → ' + n.grantedV + 'V @' + n.maxCurrentA + 'A'; }
    },
    {
      id: 'thermal', label: 'Thermal wattage', hint: 'checkThermalWattageExceeded',
      run: () => { const t = checkThermalWattageExceeded(0.5, 0.25); return t.status + ' · ' + t.utilizationPct + '% of rating'; }
    },
    {
      id: 'fuse', label: 'Fuse / PTC', hint: 'FuseModel',
      run: () => { const f = new FuseModel(2, true); const tripped = f.step(2.5); f.step(0.2); return '2.5A → tripped ' + tripped + ' · after cool-down ' + f.tripped; }
    },
    {
      id: 'flyback', label: 'Inductive flyback', hint: 'inductorFlybackVoltage',
      run: () => inductorFlybackVoltage(0.01, 1, 1e-6, 40) + ' V clamped (10 mH @1A in 1µs)'
    },
    {
      id: 'a555', label: '555 astable', hint: 'astable555Waveform',
      run: () => { const w = astable555Waveform(1000, 47000, 10e-6, 0.01); return w.freqHz + ' Hz · ' + w.dutyPct + '% duty · ' + (w.high ? 'HIGH' : 'LOW'); }
    },
    {
      id: 'ripple', label: 'PWM RC ripple', hint: 'pwmRipplePeakToPeakV',
      run: () => pwmRipplePeakToPeakV(5, 0.5, 490, 1000, 1e-6).toFixed(3) + ' Vpp (5V 50% 490Hz · 1k + 1µF)'
    },
    {
      id: 'bounce', label: 'Contact bounce', hint: 'simulateContactBounce',
      run: () => { const s = simulateContactBounce(true, 4); return s.length + ' levels: ' + s.map((x) => (x ? '1' : '0')).join(''); }
    },
    {
      id: 'continuity', label: 'Continuity beep', hint: 'checkContinuityBeep',
      run: () => '0.5Ω → ' + (checkContinuityBeep(0.5) ? 'BEEP' : 'open') + ' · 47Ω → ' + (checkContinuityBeep(47) ? 'BEEP' : 'open')
    },
    {
      id: 'rectifier', label: 'Bridge rectifier', hint: 'bridgeRectifierOutputV',
      run: () => { const r = bridgeRectifierOutputV(12, 0.7, 0.5, 1000e-6); return '12Vac → ' + r.dcPeakV + ' V peak · ' + r.rippleVpp.toFixed(2) + ' Vpp ripple'; }
    },
    {
      id: 'buck', label: 'Buck ripple', hint: 'buckInductorRippleA',
      run: () => { const b = buckInductorRippleA(12, 5, 100e-6, 500000, 1); return 'duty ' + (b.duty01 * 100).toFixed(0) + '% · ΔI ' + b.rippleA + ' A · peak ' + b.peakA + ' A'; }
    },
    {
      id: 'opamp', label: 'Op-amp clipping', hint: 'checkOpAmpClipping',
      run: () => { const c = checkOpAmpClipping(5, 3.3); return c.clipped ? 'clipped to ' + c.actualVout.toFixed(2) + ' V (' + c.rail + ')' : 'ideal ' + c.actualVout + ' V'; }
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
