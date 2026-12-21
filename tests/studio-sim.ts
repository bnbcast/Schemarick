'use strict';
import SIM from '../src/studio-sim.ts';
import SK_MOD from '../src/sketch.ts';
import type { SmokeContext } from './smoke-context.ts';
export default function runStudioSimTests({ t, assert, approx, L, D, cat }: SmokeContext) {
/* --- Studio sim core (src/studio-sim.js, CK extraction) --- */

function simWire(st, a, pin, b, pin2) { st.wires.push({ a: { inst: a.id, pin }, b: { inst: b.id, pin: pin2 } }); SIM.invalidateTopology(st); }
t('studio-sim CK1: blink LED voltages', () => {
  const st = SIM.createState();
  const uno = SIM.newInstance(st, 'arduino-uno', 40, 70, { mode: 'blink' }, 'uno', 0);
  const r1 = SIM.newInstance(st, 'resistor', 360, 60, { ohms: 220 }, 'r1', 0);
  const led = SIM.newInstance(st, 'led-5mm', 540, 50, { vf: 2.2, colorHex: '#30d158' }, 'led1', 0);
  simWire(st, uno, 'D9', r1, '1'); simWire(st, r1, '2', led, 'A'); simWire(st, led, 'K', uno, 'GND');
  SIM.tick(st, false, {});
  assert.equal(SIM.voltsOf(st, 'uno', 'D9'), 5);
  assert.ok(Math.abs(SIM.voltsOf(st, 'led1', 'A') - 2.61) < 0.01, 'anode ' + SIM.voltsOf(st, 'led1', 'A'));
  assert.ok(led.state.brightness > 0.5);
  for (let i = 0; i < 6; i++) SIM.tick(st, true, {});
  assert.equal(SIM.voltsOf(st, 'uno', 'D9'), 0);
  assert.equal(led.state.brightness, 0);
});
t('studio-sim CK-W2W: loose-end coincidence joins + waypoint tap', () => {
  const st = SIM.createState();
  const uno = SIM.newInstance(st, 'arduino-uno', 40, 70, { mode: 'blink' }, 'uno', 0);
  const r1 = SIM.newInstance(st, 'resistor', 300, 60, { ohms: 220 }, 'r1', 0);
  const led = SIM.newInstance(st, 'led-5mm', 540, 50, { vf: 2.2 }, 'led1', 0);
  const free = (x, y) => ({ inst: null, pin: null, x, y });
  st.wires.push({ a: { inst: uno.id, pin: 'D9' }, b: free(200, 200) });
  st.wires.push({ a: free(200, 200), b: { inst: r1.id, pin: '1' } }); // end-to-end coincidence join
  st.wires.push({ a: { inst: r1.id, pin: '2' }, b: { inst: led.id, pin: 'A' }, waypoints: [[400, 100]] });
  st.wires.push({ a: { inst: uno.id, pin: 'D2' }, b: free(400, 100) }); // tap onto the r1.2–ledA waypoint
  st.wires.push({ a: { inst: uno.id, pin: 'GND' }, b: { inst: led.id, pin: 'K' } });
  SIM.invalidateTopology(st);
  const nets = SIM.buildNets(st);
  assert.equal(nets.netOf(uno.id, 'D9'), nets.netOf(r1.id, '1'), 'coincident loose ends join D9 to r1.1');
  assert.equal(nets.netOf(uno.id, 'D2'), nets.netOf(led.id, 'A'), 'loose end on waypoint taps r1.2–ledA wire');
  assert.ok(nets.list.every((n) => n.pins.every((k) => !String(k).startsWith('free:'))), 'synthetic free nodes stripped from pin lists');
  SIM.tick(st, false, {});
  assert.ok(Math.abs(SIM.voltsOf(st, 'led1', 'A') - 2.61) < 0.01, 'LED still driven through joined/tapped nets, A=' + SIM.voltsOf(st, 'led1', 'A'));
});

t('studio-sim CK-WARN: duplicate declarations/functions warn but sketch still runs', () => {
  const block = 'const int LED = 9;\nvoid setup() { pinMode(LED, OUTPUT); }\nvoid loop() {\n  digitalWrite(LED, HIGH); delay(500);\n  digitalWrite(LED, LOW); delay(500);\n}\n';
  const st = SIM.createState();
  const uno = SIM.newInstance(st, 'arduino-uno', 40, 70, { mode: 'sketch', sketchSource: block + block + block }, 'uno', 0);
  const led = SIM.newInstance(st, 'led-5mm', 400, 60, { vf: 2.2 }, 'led1', 0);
  const r1 = SIM.newInstance(st, 'resistor', 260, 60, { ohms: 220 }, 'r1', 0);
  simWire(st, uno, 'D9', r1, '1'); simWire(st, r1, '2', led, 'A'); simWire(st, uno, 'GND', led, 'K');
  SIM.tick(st, true, {}); SIM.tick(st, true, {}); SIM.tick(st, true, {});
  assert.equal(st.sketchError, '', 'duplicates are warnings, not a fatal sketch error');
  assert.equal(st.sketchStopped, false, 'sketch keeps running despite duplicate check findings');
  assert.equal(SIM.voltsOf(st, 'uno', 'D9'), 5, 'loop() drives D9 HIGH in first segment');
  const warns = st._runner && st._runner.warnings ? st._runner.warnings() : [];
  assert.equal(warns.length, 0, 'byte-identical re-pasted blocks are benign (no duplicate warnings): ' + JSON.stringify(warns));
  const SK2 = SK_MOD;
  const diffCode = 'const int LED = 9;\nvoid setup() { pinMode(LED, OUTPUT); }\nvoid loop() { digitalWrite(LED, HIGH); delay(500); }\nconst int LED = 13;\nvoid loop() { digitalWrite(LED, LOW); delay(500); }\n';
  const diffWarns = SK2.lint(diffCode);
  assert.ok(diffWarns.some((i) => /Duplicate declaration of "LED"/.test(i.message)), 'differing duplicate declaration still warned: ' + JSON.stringify(diffWarns));
  assert.ok(diffWarns.some((i) => /Duplicate function "loop"/.test(i.message)), 'differing duplicate loop() still warned');
  const SK = SK_MOD;
  let perr = null;
  try { SK.parse('int x = ;\nvoid loop() {}\n'); } catch (e) { perr = e; }
  assert.ok(perr && perr.line === 1 && perr.col > 0 && perr.code === 'syntax', 'parse error carries original line/col/code trace: ' + JSON.stringify({ l: perr && perr.line, c: perr && perr.col, code: perr && perr.code, m: perr && perr.message }));
});

t('studio-sim CK-LINT: static lint diagnostics (pinMode/delay/Serial/unknown/unused/parse)', () => {
  const SK = SK_MOD;
  const has = (issues, re) => issues.some((i) => re.test(i.message));
  const bad = 'const int LED = 9;\nconst int UNUSEDV = 3;\nvoid setup() { Serial.print("hi"); }\nvoid loop() { digitalWrite(LED, HIGH); frobnicate(1); }\n';
  const iss = SK.lint(bad);
  assert.ok(has(iss, /pinMode\(LED/), 'pinMode coverage warned: ' + JSON.stringify(iss));
  assert.ok(has(iss, /never calls delay/), 'missing delay in loop warned');
  assert.ok(has(iss, /Serial\.begin/), 'Serial without begin warned');
  assert.ok(has(iss, /Unknown function "frobnicate"/), 'unknown function warned');
  assert.ok(has(iss, /UNUSEDV.*never used/), 'unused global warned');
  const dup = SK.lint('const int A = 1;\nconst int A = 2;\nvoid loop() { delay(10); }\n');
  assert.ok(has(dup, /Duplicate declaration of "A"/), 'duplicate global warned: ' + JSON.stringify(dup));
  const perr = SK.lint('int x = ;\nvoid loop() {}\n');
  assert.equal(perr.length, 1, 'parse failure is a single lint error');
  assert.equal(perr[0].kind, 'error');
  assert.ok(perr[0].line === 1 && perr[0].col > 0, 'parse lint carries line/col: ' + JSON.stringify(perr[0]));
  const clean = SK.lint('void setup() { pinMode(9, OUTPUT); Serial.begin(9600); }\nvoid loop() { digitalWrite(9, HIGH); delay(100); }\n');
  assert.equal(clean.filter((i) => i.kind === 'error').length, 0, 'clean sketch has no lint errors: ' + JSON.stringify(clean));
  // Built-in helper fix metadata (wave236): each fixable finding carries a machine-applicable fix
  const fixOf = (re) => (iss.find((i) => re.test(i.message)) || {}).fix;
  assert.deepEqual(fixOf(/pinMode\(LED/), { type: 'pinMode', pin: 'LED' }, 'pinMode finding carries pinMode fix');
  assert.deepEqual(fixOf(/Serial\.begin/), { type: 'serialBegin' }, 'Serial finding carries serialBegin fix');
  assert.equal(fixOf(/never calls delay/).type, 'addDelay', 'missing-delay finding carries addDelay fix');
  assert.equal(fixOf(/UNUSEDV.*never used/).type, 'removeLines', 'unused-global finding carries removeLines fix');
  const dupFix = (SK.lint('void loop() {\n  digitalWrite(9, HIGH); delay(100);\n}\nvoid loop() {\n  digitalWrite(9, LOW); delay(200);\n}\n').find((i) => /Duplicate function "loop"/.test(i.message)) || {}).fix;
  assert.ok(dupFix && dupFix.type === 'removeLines' && dupFix.startLine === 4 && dupFix.endLine === 6, 'duplicate loop() fix removes exactly the later definition (lines 4-6): ' + JSON.stringify(dupFix));
});

t('studio-sim CK-BP: breakpoint pauses runner, resume continues', () => {
  const code = 'void setup() { pinMode(9, OUTPUT); }\nvoid loop() {\n  digitalWrite(9, HIGH); delay(500);\n  digitalWrite(9, LOW); delay(500);\n}\n';
  const st = SIM.createState();
  st.breakpoints = new Set([4]); // the digitalWrite(9, LOW) line
  const uno = SIM.newInstance(st, 'arduino-uno', 40, 70, { mode: 'sketch', sketchSource: code }, 'uno', 0);
  let bpHits = 0;
  const hooks = { onBreakpoint: () => { bpHits++; } };
  for (let i = 0; i < 30 && !st._bpPaused; i++) SIM.tick(st, true, hooks);
  assert.ok(st._bpPaused, 'runner paused at breakpoint, hitLine=' + st._bpHitLine);
  assert.equal(st._bpHitLine, 4);
  assert.equal(bpHits, 1, 'onBreakpoint fired once');
  const frozenAt = SIM.voltsOf(st, 'uno', 'D9');
  for (let i = 0; i < 5; i++) SIM.tick(st, true, hooks);
  assert.equal(SIM.voltsOf(st, 'uno', 'D9'), frozenAt, 'outputs frozen while paused at breakpoint');
  assert.equal(bpHits, 1, 'no repeated breakpoint hits while paused');
  st._bpPaused = false; st._bpSuppress = st._bpHitLine; // Studio resume path
  let progressed = false;
  for (let i = 0; i < 30 && !progressed; i++) { SIM.tick(st, true, hooks); if (!st._bpPaused) progressed = true; }
  assert.ok(progressed, 'runner advances again after resume (suppress cleared once past the line)');
});

t('logic log-slider: geometric mapping, 3-sig-fig values, round-trip', () => {
  assert.equal(L.logSliderValue(0, 10, 1e6), 10);
  assert.equal(L.logSliderValue(1, 10, 1e6), 1000000);
  assert.equal(L.logSliderPos(10, 10, 1e6), 0);
  assert.equal(L.logSliderPos(1e6, 10, 1e6), 1);
  for (const v of [47, 220, 4700, 10000, 470000]) {
    const back = L.logSliderValue(L.logSliderPos(v, 10, 1e6), 10, 1e6);
    assert.ok(Math.abs(back - v) / v < 0.02, 'round-trip ' + v + ' -> ' + back);
  }
  assert.equal(L.logSliderValue(0.5, 100, 1e6), 10000, 'midpoint of 100..1M log range is 10k (geometric), not 500k (linear)');
});

t('studio-sim CK6: Hall A3144 active-LOW south-pole drive (bare OUT + module DO/AO)', () => {
  const st = SIM.createState();
  const uno = SIM.newInstance(st, 'arduino-uno', 40, 70, { mode: 'blink' }, 'uno', 0);
  const hall = SIM.newInstance(st, 'a3144-hall', 360, 60, { fieldGauss: 0 }, 'hall1', 0);
  const mod = SIM.newInstance(st, 'sensor-module-hall-a3144-module-digital-5v', 360, 200, { fieldGauss: -300 }, 'hallm', 0);
  simWire(st, uno, '5V', hall, 'VCC'); simWire(st, hall, 'GND', uno, 'GND'); simWire(st, hall, 'OUT', uno, 'D2');
  simWire(st, uno, '5V', mod, 'VCC'); simWire(st, mod, 'GND', uno, 'GND'); simWire(st, mod, 'DO', uno, 'D3');
  SIM.tick(st, false, {});
  assert.equal(SIM.voltsOf(st, 'uno', 'D2'), 5, 'no field: OUT pulled high to VCC rail');
  assert.equal(SIM.voltsOf(st, 'uno', 'D3'), 0, 'south pole -300G: module DO active-LOW');
  hall.params.fieldGauss = -300; SIM.tick(st, false, {});
  assert.equal(SIM.voltsOf(st, 'uno', 'D2'), 0, 'south pole: bare OUT active-LOW');
  hall.params.fieldGauss = 300; SIM.tick(st, false, {});
  assert.equal(SIM.voltsOf(st, 'uno', 'D2'), 5, 'north pole does nothing');
});
t('studio-sim CK7: sketch libraries Servo + LiquidCrystal_I2C + EEPROM + Wire', () => {
  const st = SIM.createState();
  const code = [
    '#include <Wire.h>',
    '#include <Servo.h>',
    '#include <LiquidCrystal_I2C.h>',
    '#include <EEPROM.h>',
    'Servo servo;',
    'LiquidCrystal_I2C lcd(0x27, 16, 2);',
    'void setup() { Wire.begin(); servo.attach(9); lcd.init(); lcd.backlight(); EEPROM.write(0, 42); }',
    'void loop() { servo.write(90); lcd.setCursor(0, 0); lcd.print("Hi"); Serial.println(EEPROM.read(0)); delay(500); }'
  ].join('\n');
  const uno = SIM.newInstance(st, 'arduino-uno', 40, 70, { mode: 'sketch', sketchSource: code }, 'uno', 0);
  const servo = SIM.newInstance(st, 'sg90-servo', 360, 60, {}, 'servo1', 0);
  const lcd = SIM.newInstance(st, 'lcd-16x2', 360, 200, {}, 'lcd1', 0);
  simWire(st, uno, 'D9', servo, 'SIG'); simWire(st, uno, '5V', servo, 'VCC'); simWire(st, uno, 'GND', servo, 'GND');
  simWire(st, uno, 'A4', lcd, 'SDA'); simWire(st, uno, 'A5', lcd, 'SCL'); simWire(st, uno, '5V', lcd, 'VCC'); simWire(st, uno, 'GND', lcd, 'GND');
  for (let i = 0; i < 6; i++) SIM.tick(st, true, {});
  const v = SIM.voltsOf(st, 'uno', 'D9');
  assert.ok(v > 2 && v < 3.5, 'servo PWM ~2.5V at 90deg, got ' + v);
  assert.ok((lcd.state.lines || []).join(' ').includes('Hi'), 'lcd lines ' + JSON.stringify(lcd.state.lines));
  assert.ok(st.serial.join('\n').includes('42'), 'serial eeprom: ' + st.serial.join('|'));
});
t('studio-sim CK10: I2C register reads (INA219/MPU6050/ADS1115 raw Wire)', () => {
  function i2cScene(devSlug, devParams, code, pwr) {
    const st = SIM.createState();
    const uno = SIM.newInstance(st, 'arduino-uno', 40, 70, { mode: 'sketch', sketchSource: code }, 'uno', 0);
    const dev = SIM.newInstance(st, devSlug, 360, 70, devParams, 'dev', 0);
    simWire(st, uno, 'A4', dev, 'SDA'); simWire(st, uno, 'A5', dev, 'SCL'); simWire(st, uno, 'GND', dev, 'GND');
    if (pwr !== false) simWire(st, uno, '5V', dev, 'VCC');
    for (let i = 0; i < 8; i++) SIM.tick(st, true, {});
    assert.ok(!st.sketchError, st.sketchError || '');
    return st.serial.join('\n');
  }
  const inaCode = 'void wr16(int a,int r,int v){Wire.beginTransmission(a);Wire.write(r);Wire.write((v>>8)&255);Wire.write(v&255);Wire.endTransmission();} int rd16(int a,int r){Wire.beginTransmission(a);Wire.write(r);Wire.endTransmission(false);Wire.requestFrom(a,2);return (Wire.read()<<8)|Wire.read();} int s16(int v){if(v>32767){return v-65536;}return v;} void setup(){Serial.begin(9600);Wire.begin();wr16(64,5,4096);wr16(64,0,16383);} void loop(){Wire.beginTransmission(64);Wire.write(2);Serial.print("TX ");Serial.println(Wire.endTransmission());Serial.print("BUS ");Serial.println(rd16(64,2)>>3);Serial.print("SHUNT ");Serial.println(s16(rd16(64,1)));Serial.print("CUR ");Serial.println(s16(rd16(64,4)));Serial.print("PWR ");Serial.println(rd16(64,3));Serial.print("ID ");Serial.println(rd16(64,254));delay(200);}';
  const ina = i2cScene('ina219', { busV: 12, loadA: 0.5 }, inaCode);
  assert.ok(/TX 0/.test(ina) && /BUS 3000/.test(ina) && /SHUNT 5000/.test(ina) && /CUR 5000/.test(ina) && /PWR 3000/.test(ina) && /ID 21577/.test(ina), 'ina219 serial: ' + ina.slice(-300));
  const inaOff = i2cScene('ina219', { busV: 12, loadA: 0.5 }, inaCode, false);
  assert.ok(/TX 2/.test(inaOff), 'unpowered INA219 must NACK: ' + inaOff.slice(-200));
  const mpuCode = 'void setup(){Serial.begin(9600);Wire.begin();Wire.beginTransmission(104);Wire.write(107);Wire.write(0);Wire.endTransmission();} void loop(){Wire.beginTransmission(104);Wire.write(117);Wire.endTransmission(false);Wire.requestFrom(104,1);Serial.print("WHO ");Serial.println(Wire.read());Wire.beginTransmission(104);Wire.write(59);Wire.endTransmission(false);Wire.requestFrom(104,14);byte buf[14];Wire.readBytes(buf,14);Serial.print("AZ ");Serial.println((buf[4]<<8)|buf[5]);Serial.print("GZ ");Serial.println((buf[12]<<8)|buf[13]);delay(200);}';
  const mpu = i2cScene('mpu6050', { tiltDeg: 0, spinDps: 90 }, mpuCode);
  assert.ok(/WHO 104/.test(mpu) && /AZ 16384/.test(mpu) && /GZ 11796/.test(mpu), 'mpu6050 serial: ' + mpu.slice(-300));
  const adsCode = 'void setup(){Serial.begin(9600);Wire.begin();Wire.beginTransmission(72);Wire.write(1);Wire.write(195);Wire.write(131);Serial.println(Wire.endTransmission());} void loop(){Wire.beginTransmission(72);Wire.write(1);Wire.endTransmission(false);Wire.requestFrom(72,2);Serial.print("CFG ");Serial.println((Wire.read()<<8)|Wire.read());Wire.beginTransmission(72);Wire.write(0);Wire.endTransmission(false);Wire.requestFrom(72,2);int v=(Wire.read()<<8)|Wire.read();if(v>32767)v-=65536;Serial.print("ADS ");Serial.println(v);delay(200);}';
  const ads = i2cScene('ads1115', { inputV: 1.65 }, adsCode);
  assert.ok(/CFG 50051/.test(ads) && /ADS 13200/.test(ads), 'ads1115 serial: ' + ads.slice(-300));
});
t('studio-sim CK8: sketch libraries SoftwareSerial + Stepper + SPI', () => {
  const st = SIM.createState();
  const code = [
    '#include <SoftwareSerial.h>',
    '#include <Stepper.h>',
    '#include <SPI.h>',
    'SoftwareSerial sw(10, 11);',
    'Stepper stepper(200, 8, 9, 10, 11);',
    'void setup() { sw.begin(9600); SPI.begin(); stepper.setSpeed(60); }',
    'void loop() { sw.println("hello sw"); stepper.step(200); Serial.println(SPI.transfer(65)); delay(100); }'
  ].join('\n');
  SIM.newInstance(st, 'arduino-uno', 40, 70, { mode: 'sketch', sketchSource: code }, 'uno', 0);
  for (let i = 0; i < 4; i++) SIM.tick(st, true, {});
  const ser = st.serial.join('\n');
  assert.ok(ser.includes('hello sw'), 'swserial: ' + ser);
  assert.ok(/(^|\n).*65/.test(ser), 'spi echo 65: ' + ser);
});
t('studio-sim CK9: sketch ArduinoJson + Adafruit_SSD1306 display', () => {
  const st = SIM.createState();
  const code = [
    '#include <Wire.h>',
    '#include <Adafruit_SSD1306.h>',
    '#include <ArduinoJson.h>',
    'Adafruit_SSD1306 display(128, 64, &Wire);',
    'StaticJsonDocument<200> doc;',
    'void setup() { Serial.begin(115200); display.begin(0x3C); doc["temp"] = 23.5; doc["ok"] = true; }',
    'void loop() { display.clearDisplay(); display.setCursor(0, 0); display.print("T="); display.print(doc["temp"]); display.display(); serializeJson(doc, Serial); Serial.println(); delay(1000); }'
  ].join('\n');
  const uno = SIM.newInstance(st, 'arduino-uno', 40, 70, { mode: 'sketch', sketchSource: code }, 'uno', 0);
  const oled = SIM.newInstance(st, 'oled-ssd1306', 360, 60, {}, 'oled1', 0);
  simWire(st, uno, 'A4', oled, 'SDA'); simWire(st, uno, 'A5', oled, 'SCL'); simWire(st, uno, '5V', oled, 'VCC'); simWire(st, uno, 'GND', oled, 'GND');
  for (let i = 0; i < 3; i++) SIM.tick(st, true, {});
  const lines = (oled.state.lines || []).join(' ');
  assert.ok(lines.includes('T=') && lines.includes('23.5'), 'oled lines: ' + lines);
  assert.ok(st.serial.join('\n').includes('"temp":23.5'), 'json serial: ' + st.serial.join('|'));
});
t('studio-sim CK12: serial flush coalescing (dirty flag)', () => {
  const st = SIM.createState(); let calls = 0, last = '';
  const hooks = { onLog: (tx) => { calls++; last = tx; } };
  SIM.logLine(st, 'a', hooks); SIM.logLine(st, 'b', hooks);
  assert.equal(calls, 0, 'logLine must not paint per line');
  SIM.flushSerial(st, hooks);
  assert.equal(calls, 1); assert.ok(last.includes('a') && last.includes('b'), last);
  SIM.flushSerial(st, hooks);
  assert.equal(calls, 1, 'clean flush is a no-op');
});
t('studio-sim CK10: ESP32-S3 sketch (LED_BUILTIN + bitwise) drives GPIO2 at 3.3V', () => { // Arduino-ESP32 native mapping: pin 2 = GPIO2 (present on J3 now; ROLES d2=GPIO21 applies only where no GPIO2 pad exists)
  const st = SIM.createState();
  const code = [
    'void setup() { pinMode(2, OUTPUT); pinMode(LED_BUILTIN, OUTPUT); }',
    'void loop() { int x = (1 << 4) | (255 & 15); digitalWrite(2, x > 10); digitalWrite(LED_BUILTIN, HIGH); Serial.println(x); delay(100); }'
  ].join('\n');
  SIM.newInstance(st, 'esp32-s3-devkitc', 40, 70, { mode: 'sketch', sketchSource: code }, 's3', 0);
  for (let i = 0; i < 3; i++) SIM.tick(st, true, {});
  const v = SIM.voltsOf(st, 's3', 'GPIO2');
  assert.ok(v != null && v > 3, 'GPIO2 high at 3.3V rail, got ' + v);
  assert.ok(/(^|\n).*31/.test(st.serial.join('\n')), 'bitwise result 31: ' + st.serial.join('|'));
});
t('studio-sim CK11: BSS138 level shifter translates Uno 5V logic to battery rail', () => {
  const st = SIM.createState();
  const code = 'void setup() { pinMode(9, OUTPUT); } void loop() { digitalWrite(9, HIGH); delay(10); }';
  const uno = SIM.newInstance(st, 'arduino-uno', 40, 70, { mode: 'sketch', sketchSource: code }, 'uno', 0);
  const bat = SIM.newInstance(st, 'cell-18650', 420, 70, { chargePct: 100 }, 'bat', 0);
  const ls = SIM.newInstance(st, 'bss138-level-shifter', 220, 240, {}, 'ls', 0);
  simWire(st, uno, '5V', ls, 'LVB'); simWire(st, uno, 'GND', ls, 'GNDB');
  simWire(st, bat, '+', ls, 'HVB'); simWire(st, bat, '-', ls, 'GNDH');
  simWire(st, uno, 'D9', ls, 'LV1');
  for (let i = 0; i < 5; i++) SIM.tick(st, true, {});
  const hv = SIM.voltsOf(st, 'ls', 'HV1');
  assert.ok(hv != null && hv > 3.9 && hv < 4.4, 'HV1 driven to HV rail ~4.2V, got ' + hv);
});
t('studio-sim CK12: AMS1117-3.3 module regulates battery input (dropout below 4.4V in)', () => {
  const st = SIM.createState();
  const bat = SIM.newInstance(st, 'cell-18650', 60, 70, { chargePct: 100 }, 'bat', 0);
  const reg = SIM.newInstance(st, 'ams1117-33-module', 320, 70, {}, 'reg', 0);
  simWire(st, bat, '+', reg, 'VIN'); simWire(st, bat, '-', reg, 'GND');
  for (let i = 0; i < 3; i++) SIM.tick(st, true, {});
  const v = SIM.voltsOf(st, 'reg', 'VOUT');
  assert.ok(v != null && v > 2.9 && v < 3.35, 'VOUT ~3.1V (4.2V in minus dropout), got ' + v);
});
t('studio-sim CK13: VS1838B idles OUT at rail + batch-29 catalog clones', () => {
  const st = SIM.createState();
  const bat = SIM.newInstance(st, 'cell-18650', 60, 70, { chargePct: 100 }, 'bat', 0);
  const ir = SIM.newInstance(st, 'vs1838b-ir-receiver', 320, 70, {}, 'ir', 0);
  simWire(st, bat, '+', ir, 'VCC'); simWire(st, bat, '-', ir, 'GND');
  for (let i = 0; i < 3; i++) SIM.tick(st, true, {});
  const v = SIM.voltsOf(st, 'ir', 'OUT');
  assert.ok(v != null && v > 3.9, 'OUT idles at rail ~4.2V, got ' + v);
  const bySlug = (s) => D.CORE.find((c) => c.slug === s);
  assert.equal(bySlug('pi-pico-2-w').pins.length, 40, 'pico2w pins cloned');
  assert.equal(bySlug('arduino-nano-every').pins.length, 30, 'nano-every pins cloned');
  assert.deepEqual(bySlug('vl53l4cd').pins.map((p) => p.id), bySlug('vl53l0x').pins.map((p) => p.id));
  assert.equal(bySlug('bss138-level-shifter').pins.length, 12);
  assert.ok(!bySlug('arduino-nano').aliases.includes('nano every'), 'classic nano alias removed');
});
t('studio-sim CK14: && || ! logical operators in sketch conditions', () => {
  const st = SIM.createState();
  const code = 'void setup() { Serial.begin(9600); } void loop() { int cm = 75; int a = cm <= 100 && cm > 50; int b = a || cm > 200; int c = !a ? 1 : 0; Serial.println(a); Serial.println(b); Serial.println(c); delay(50); }';
  SIM.newInstance(st, 'arduino-uno', 40, 70, { mode: 'sketch', sketchSource: code }, 'uno', 0);
  for (let i = 0; i < 3; i++) SIM.tick(st, true, {});
  const ser = st.serial.join('\n');
  const vals = ser.split('\n').map((l) => l.replace(/^\[[^\]]*\]\s*/, '').replace(/^\[Serial \d+ baud\]/, '').trim()).filter((x) => /^\d+$/.test(x));
  assert.equal(vals.slice(0, 3).join(','), '1,1,0', 'logical op results a=1 b=1 c=0: ' + vals.slice(0, 6).join(','));
  assert.ok(!st.sketchError, 'no sketch error: ' + (st.sketchError || ''));
});
t('studio-sim CK2: INPUT_PULLUP button template', () => {
  const st = SIM.createState();
  const code = 'void setup(){ pinMode(2, INPUT_PULLUP); pinMode(9, OUTPUT); } void loop(){ int pressed = digitalRead(2) == LOW; digitalWrite(9, pressed); delay(20); }';
  const uno = SIM.newInstance(st, 'arduino-uno', 40, 70, { mode: 'sketch', sketchSource: code }, 'uno', 0);
  const btn = SIM.newInstance(st, 'pushbutton', 300, 60, { pressed: 0 }, 'btn', 0);
  const r1 = SIM.newInstance(st, 'resistor', 420, 60, { ohms: 220 }, 'r1', 0);
  const led = SIM.newInstance(st, 'led-5mm', 540, 50, { vf: 2.0 }, 'led1', 0);
  simWire(st, uno, 'D2', btn, 'A1'); simWire(st, btn, 'B1', uno, 'GND');
  simWire(st, uno, 'D9', r1, '1'); simWire(st, r1, '2', led, 'A'); simWire(st, led, 'K', uno, 'GND');
  for (let i = 0; i < 4; i++) SIM.tick(st, true, {});
  assert.equal(uno._pinModes && uno._pinModes[2], 2, 'pinMode recorded');
  assert.equal(led.state.brightness, 0, 'unpressed LED off, D2 volts=' + SIM.voltsOf(st, 'uno', 'D2'));
  btn.params.pressed = 1;
  for (let i = 0; i < 4; i++) SIM.tick(st, true, {});
  assert.ok(led.state.brightness > 0.5, 'pressed LED on, got ' + led.state.brightness);
});
t('studio-sim CK4: breadboard strip conduction + centre gap', () => {
  const st = SIM.createState();
  const uno = SIM.newInstance(st, 'arduino-uno', 30, 60, { mode: 'blink' }, 'uno', 0);
  const bb = SIM.newInstance(st, 'breadboard-830', 330, 60, {}, 'bb', 0);
  const r1 = SIM.newInstance(st, 'resistor', 420, 300, { ohms: 220 }, 'r1', 0);
  const led = SIM.newInstance(st, 'led-5mm', 540, 300, { vf: 2.0 }, 'led1', 0);
  simWire(st, uno, '5V', bb, 'a17'); simWire(st, bb, 'e17', r1, '1'); simWire(st, r1, '2', led, 'A'); simWire(st, led, 'K', uno, 'GND');
  SIM.tick(st, false, {});
  assert.equal(st.nets.netOf(bb.id, 'a17'), st.nets.netOf(bb.id, 'e17'), 'a17-e17 same strip');
  assert.ok(Math.abs(SIM.voltsOf(st, 'led1', 'A') - 2.61) < 0.01, 'LED anode via strip ' + SIM.voltsOf(st, 'led1', 'A'));
  st.wires[1] = { a: { inst: bb.id, pin: 'f17' }, b: { inst: r1.id, pin: '1' } }; // across centre gap
  SIM.invalidateTopology(st); // same-length endpoint edit must bust the nets cache
  SIM.tick(st, false, {});
  assert.notEqual(st.nets.netOf(bb.id, 'e17'), st.nets.netOf(bb.id, 'f17'));
  assert.equal(SIM.voltsOf(st, 'led1', 'A'), 0, 'across gap: LED branch pulls A to GND, no longer 2.61');
  assert.equal(led.state.brightness, 0);
});
t('studio-sim CK-BB400: half-size breadboard strips conduct, row31 rejected', () => {
  const mk = (hole) => {
    const st = SIM.createState();
    const uno = SIM.newInstance(st, 'arduino-uno', 30, 60, { mode: 'blink' }, 'uno', 0);
    const bb = SIM.newInstance(st, 'breadboard-400', 330, 60, {}, 'bb', 0);
    const r1 = SIM.newInstance(st, 'resistor', 420, 300, { ohms: 220 }, 'r1', 0);
    const led = SIM.newInstance(st, 'led-5mm', 540, 300, { vf: 2.0 }, 'led1', 0);
    simWire(st, uno, 'D9', bb, hole);
    simWire(st, bb, 'e30', r1, '1');
    simWire(st, r1, '2', led, 'A');
    simWire(st, led, 'K', bb, 'tma1');
    simWire(st, uno, 'GND', bb, 'tma5');
    SIM.tick(st, false, {});
    return SIM.voltsOf(st, 'led1', 'A');
  };
  assert.ok(Math.abs(mk('a30') - 2.61) < 0.01, 'a30/e30 same strip on 400 board conducts, A=' + mk('a30'));
  assert.ok(Math.abs(mk('a31') - 2.61) > 0.01, 'row 31 does not exist on 400 board (no strip conduction)');
});

t('studio-sim CK5: short circuit warning', () => {
  const st = SIM.createState();
  const uno = SIM.newInstance(st, 'arduino-uno', 40, 70, {}, 'uno', 0);
  simWire(st, uno, '5V', uno, 'GND');
  SIM.tick(st, false, {});
  assert.equal(st.short, true);
  assert.match(st.warnings.join(' '), /Short circuit/);
  assert.equal(SIM.voltsOf(st, 'uno', '5V'), null);
});
t('studio-sim CK-MULTI: multifile #include "pins.h" inlines project file', () => {
  const st = SIM.createState();
  const files = {
    'main.ino': '#include "pins.h"\nvoid setup(){ pinMode(LED_PIN, OUTPUT); } void loop(){ digitalWrite(LED_PIN, HIGH); delay(20); }',
    'pins.h': '#pragma once\nconst int LED_PIN = 9;\n'
  };
  const uno = SIM.newInstance(st, 'arduino-uno', 40, 70, { mode: 'sketch', files, mainFile: 'main.ino', sketchSource: '' }, 'uno', 0);
  const r1 = SIM.newInstance(st, 'resistor', 300, 60, { ohms: 220 }, 'r1', 0);
  const led = SIM.newInstance(st, 'led-5mm', 420, 50, { vf: 2.0 }, 'led1', 0);
  simWire(st, uno, 'D9', r1, '1'); simWire(st, r1, '2', led, 'A'); simWire(st, led, 'K', uno, 'GND');
  for (let i = 0; i < 4; i++) SIM.tick(st, true, {});
  assert.ok(!st.sketchError, 'no sketch error: ' + (st.sketchError || ''));
  assert.ok((led.state.brightness || 0) > 0.1, 'LED lit via header-defined pin, got ' + led.state.brightness);
});
t('studio-sim CK-TFT: sketch TFT draw calls land on ili9341 state', () => {
  const st = SIM.createState();
  const code = 'void setup(){ } void loop(){ }';
  const uno = SIM.newInstance(st, 'arduino-uno', 40, 70, { mode: 'sketch', sketchSource: code }, 'uno', 0);
  const tft = SIM.newInstance(st, 'ili9341-tft', 400, 60, {}, 'tft1', 0);
  const drawCode = '#include <Adafruit_ILI9341.h>\nAdafruit_ILI9341 tft = Adafruit_ILI9341(10, 9);\nvoid setup(){ tft.begin(); tft.fillScreen(TFT_BLACK); tft.fillRect(10, 20, 100, 40, TFT_RED); tft.setCursor(5, 5); tft.setTextColor(TFT_YELLOW); tft.setTextSize(2); tft.print("Hi407"); }\nvoid loop(){ delay(100); }';
  uno.params.sketchSource = drawCode;
  for (let i = 0; i < 4; i++) SIM.tick(st, true, {});
  assert.ok(!st.sketchError, 'no sketch error: ' + (st.sketchError || ''));
  assert.ok(tft.state.tftOps && tft.state.tftOps.ops && tft.state.tftOps.ops.length >= 2, 'tft ops recorded: ' + JSON.stringify(tft.state.tftOps && tft.state.tftOps.ops));
  assert.ok(tft.state.tftOps.ops.some((o) => o.k === 'fr' && o.w === 100), 'fillRect op present');
  assert.ok(tft.state.tftOps.ops.some((o) => o.k === 'text' && o.s === 'Hi407'), 'text op present: ' + JSON.stringify(tft.state.tftOps.ops.filter((o) => o.k === 'text')));
});
t('studio-sim CK-FREE: free-floating wire end (part deleted, wire left) is inert', () => {
  const st = SIM.createState();
  const uno = SIM.newInstance(st, 'arduino-uno', 40, 70, {}, 'uno', 0);
  const led = SIM.newInstance(st, 'led-5mm', 400, 60, { vf: 2.0 }, 'led1', 0);
  simWire(st, uno, '5V', led, 'A');
  SIM.tick(st, false, {});
  assert.ok(Math.abs((SIM.voltsOf(st, 'led1', 'A') || 0) - 5) < 0.01 || (led.state.brightness || 0) > 0, 'wired LED sees 5V before free-end conversion');
  // simulate Studio delete-leaves-wires: endpoint becomes a free world point
  st.wires[0].a = { inst: null, pin: null, x: 44, y: 94 };
  SIM.invalidateTopology(st);
  SIM.tick(st, false, {});
  assert.equal(st.short, false, 'no phantom short from dangling wire');
  assert.equal(SIM.voltsOf(st, 'led1', 'A'), null, 'LED anode floats once its wire end is free');
  assert.equal(led.state.brightness || 0, 0, 'LED dark with free-ended wire');
});
t('studio-sim CK-DISP: TM1637Display + LedControl sketch output lands on module state', () => {
  const st = SIM.createState();
  const uno = SIM.newInstance(st, 'arduino-uno', 40, 70, { mode: 'sketch', sketchSource: '' }, 'uno', 0);
  const tm = SIM.newInstance(st, 'tm1637', 400, 60, {}, 'tm1', 0);
  const mx = SIM.newInstance(st, 'max7219', 400, 200, {}, 'mx1', 0);
  simWire(st, uno, '5V', tm, 'VCC'); simWire(st, uno, 'GND', tm, 'GND');
  simWire(st, uno, '5V', mx, 'VCC'); simWire(st, uno, 'GND', mx, 'GND');
  uno.params.sketchSource = '#include <TM1637Display.h>\n#include <LedControl.h>\nTM1637Display d(2, 3);\nLedControl lc = LedControl(12, 11, 10, 1);\nvoid setup(){ d.setBrightness(3); d.showNumberDec(407, 0x40, true, 4, 0); lc.shutdown(0, false); lc.setLed(0, 0, 0, true); lc.setDigit(0, 3, 7, false); }\nvoid loop(){ delay(100); }';
  for (let i = 0; i < 4; i++) SIM.tick(st, true, {});
  assert.ok(!st.sketchError, 'no sketch error: ' + (st.sketchError || ''));
  assert.equal(tm.state.tmDigits, '0407', 'TM1637 digits from sketch: ' + tm.state.tmDigits);
  assert.equal(tm.params.brightness, 3, 'TM1637 brightness from sketch');
  assert.ok(mx.state.mx && mx.state.mx.leds[0][0] === true, 'MAX7219 LED(0,0) lit from sketch');
  assert.equal(mx.state.mx.digits[3], '7', 'MAX7219 digit 3 = 7 from sketch');
});
t('studio-sim CK3: 7805 cascade resolves same-tick (CH fixed-point)', () => {
  const st = SIM.createState();
  const uno = SIM.newInstance(st, 'arduino-uno', 30, 60, {}, 'uno', 0);
  const a = SIM.newInstance(st, 'lm7805', 300, 60, {}, 'rega', 0);
  const b = SIM.newInstance(st, 'lm7805', 460, 60, {}, 'regb', 0);
  const r1 = SIM.newInstance(st, 'resistor', 620, 60, { ohms: 220 }, 'r1', 0);
  const led = SIM.newInstance(st, 'led-5mm', 740, 60, { vf: 2.0 }, 'led1', 0);
  simWire(st, uno, '5V', a, '1'); simWire(st, a, '2', uno, 'GND');
  simWire(st, a, '3', b, '1'); simWire(st, b, '2', uno, 'GND');
  simWire(st, b, '3', r1, '1'); simWire(st, r1, '2', led, 'A'); simWire(st, led, 'K', uno, 'GND');
  SIM.tick(st, false, {});
  assert.equal(a.state.outV, 3, 'A dropout 5-2');
  assert.equal(b.state.outV, 1, 'B cascade same tick (CH loop), got ' + b.state.outV);
  assert.ok(Math.abs(SIM.voltsOf(st, 'led1', 'A') - 0.52) < 0.02, 'LED anode ≈0.52, got ' + SIM.voltsOf(st, 'led1', 'A'));
});
t('solveNodal: dead-net compression keeps voltages, floats stay null', () => {
  const edges = [{ a: 0, b: 2, ohms: 1000 }, { a: 2, b: 1, ohms: 1000 }];
  const fixed = new Map([[0, 5], [1, 0]]);
  const small = L.solveNodal(3, edges, fixed);
  assert.ok(Math.abs(small.volts[2] - 2.5) < 1e-9, 'divider midpoint ' + small.volts[2]);
  const padded = L.solveNodal(380, edges.concat([{ a: 5, b: 6, ohms: 100 }]), fixed);
  assert.ok(Math.abs(padded.volts[2] - 2.5) < 1e-9, 'padded midpoint');
  assert.equal(padded.volts[3], null, 'isolated net floats');
  assert.equal(padded.volts[5], null, 'disconnected island floats');
  assert.equal(padded.volts.length, 380);
});

};
