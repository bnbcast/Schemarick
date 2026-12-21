'use strict';
import SK from '../src/sketch.ts';
import type { SmokeContext } from './smoke-context.ts';
export default function runSketchTests({ t, assert, L, cat }: SmokeContext) {
/* --- Sketch interpreter (src/sketch.js) --- */

t('sketch interpreter: blink + delay + serial', () => {
  const outs = [], logs = [];
  const api = { millis: () => 0, log: (t2, nl) => logs.push(t2 + (nl ? '\n' : '')), setDigital: (p, v) => outs.push([p, v]), setPwm: () => {}, pinMode: () => {}, digitalRead: () => 0, analogRead: () => 512, pulseIn: () => 0, dhtTemperature: () => 24, dhtHumidity: () => 45 };
  const r = SK.createRunner('void setup(){ pinMode(9, OUTPUT); Serial.begin(9600); } void loop(){ digitalWrite(9, HIGH); Serial.println(analogRead(A0)); delay(500); digitalWrite(9, LOW); delay(500); }', api);
  r.compile(); r.begin();
  r.tick(100);
  assert.deepEqual(outs[0], [9, 1]);
  assert.ok(logs.join('').includes('512'), logs.join('|'));
  for (let i = 0; i < 5; i++) r.tick(100);
  assert.ok(outs.some((o) => o[0] === 9 && o[1] === 0), JSON.stringify(outs));
});
t('sketch interpreter: user function + delay inside helper', () => {
  const outs = [];
  const api = { millis: () => 0, log: () => {}, setDigital: (p, v) => outs.push([p, v]), setPwm: () => {}, pinMode: () => {}, digitalRead: () => 0, analogRead: () => 0, pulseIn: () => 0 };
  const src = 'void blip(int pin, int ms){ digitalWrite(pin, HIGH); delay(ms); digitalWrite(pin, LOW); } void setup(){ pinMode(9, OUTPUT); } void loop(){ blip(9, 300); delay(700); }';
  const r = SK.createRunner(src, api);
  r.compile(); r.begin();
  r.tick(100);
  assert.deepEqual(outs[0], [9, 1]);
  r.tick(100); r.tick(100); r.tick(100);
  assert.ok(outs.some((o) => o[0] === 9 && o[1] === 0), JSON.stringify(outs));
});
t('sketch interpreter: compile error carries line', () => {
  const r = SK.createRunner('void setup(){\n int x = ;\n}', {});
  assert.throws(() => r.compile(), (e) => e.line >= 2);
});
t('sketch debugger: runner.vars snapshots globals, locals and arrays', () => {
  const api = { millis: () => 0, log: () => {}, setDigital: () => {}, setPwm: () => {}, pinMode: () => {}, digitalRead: () => 0, analogRead: () => 0, pulseIn: () => 0 };
  const r = SK.createRunner('int counter = 0; int arr[3]; void setup(){ counter = 7; } void loop(){ int local = counter + 1; counter = local; delay(100); }', api);
  r.compile(); r.begin(); r.tick(100);
  const vars = r.vars();
  assert.equal(vars.counter, 8, 'global updated');
  assert.equal(vars.local, 8, 'local visible at pause point');
  assert.deepEqual(vars.arr, [0, 0, 0], 'array snapshot');
  assert.equal(typeof vars.Serial, 'undefined', 'library handles excluded');
});
function sketchOut(src, apiExtra) {
  const logs = [];
  const api = Object.assign({ millis: () => 0, log: (t2) => logs.push(t2), setDigital: () => {}, setPwm: () => {}, pinMode: () => {}, digitalRead: () => 0, analogRead: () => 0, pulseIn: () => 0 }, apiExtra || {});
  const r = SK.createRunner(src, api);
  r.compile(); r.begin(); r.tick(100);
  return logs.join('');
}
t('sketch BZ-1/7: int division truncates, div-by-zero throws', () => {
  assert.equal(sketchOut('void setup(){int x=-5/2; Serial.println(x);} void loop(){}'), '2\n'.replace('2', '-2'));
  assert.equal(sketchOut('void setup(){int x=512*5/1023; Serial.println(x);} void loop(){}'), '2\n');
  assert.throws(() => sketchOut('void setup(){Serial.println(5/0);} void loop(){}'), /Division by zero/);
});
t('sketch BZ-2/3: char prints as char, HEX/BIN bases', () => {
  assert.equal(sketchOut("void setup(){char c='A'; Serial.println(c);} void loop(){}"), 'A\n');
  assert.equal(sketchOut('void setup(){Serial.println(255,HEX); Serial.println(5,BIN);} void loop(){}'), 'ff\n101\n');
});
t('sketch BZ-4: parenthesised #define expands', () => {
  assert.equal(sketchOut('#define THRESH (500)\nvoid setup(){Serial.println(THRESH);} void loop(){}'), '500\n');
});
t('sketch BZ-5: switch/break/continue', () => {
  const out = sketchOut('void setup(){int x=2; switch(x){case 1: Serial.println(1); break; case 2: Serial.println(2); break; default: Serial.println(9);} for(int i=0;i<4;i++){if(i==1)continue; if(i==3)break; Serial.println(i);}} void loop(){}');
  assert.equal(out, '2\n0\n2\n');
});
t('sketch BZ-6: sized arrays zero-init, OOB throws', () => {
  assert.equal(sketchOut('void setup(){int a[5]; Serial.println(a[0]+a[4]);} void loop(){}'), '0\n');
  assert.throws(() => sketchOut('void setup(){int a[2]; Serial.println(a[5]);} void loop(){}'), /out of bounds/);
});
t('sketch BZ-8/9: top-level statements run, prototypes accepted', () => {
  assert.equal(sketchOut('int g=0; if(1){g=1;} for(int i=0;i<3;i++){g++;} void setup(){Serial.println(g);} void loop(){}'), '4\n');
  assert.equal(sketchOut('void f(int); void setup(){f(3);} void f(int x){Serial.println(x);} void loop(){}'), '3\n');
});

t('sketch BZ-10: compound assignment (typed stores)', () => {
  assert.equal(sketchOut('void setup(){int x=1; x+=2; x*=3; x-=1; x/=2; Serial.println(x);} void loop(){}'), '4\n');
  assert.equal(sketchOut('void setup(){float f=5; f/=2; Serial.println(f);} void loop(){}'), '2.50\n');
  assert.equal(sketchOut('void setup(){int a[3]; a[1]=10; a[1]+=5; a[1]<<=1; Serial.println(a[1]);} void loop(){}'), '30\n');
  assert.equal(sketchOut('void setup(){String s="ab"; s+="c"; Serial.println(s);} void loop(){}'), 'abc\n');
  assert.equal(sketchOut('void setup(){int b=1; Serial.println(b+=41);} void loop(){}'), '42\n');
});
t('sketch BZ-11: float division typing', () => {
  assert.equal(sketchOut('void setup(){Serial.println(5.0/2);} void loop(){}'), '2.50\n');
  assert.equal(sketchOut('void setup(){float f=5.0; Serial.println(f/2);} void loop(){}'), '2.50\n');
  assert.equal(sketchOut('void setup(){int raw=512; float volt=raw*(5.0/1023.0); Serial.println(volt);} void loop(){}'), '2.50\n');
  assert.equal(sketchOut('float g(){return 5;} void setup(){Serial.println(g()/2);} void loop(){}'), '2.50\n');
  assert.equal(sketchOut('void setup(){float a[2]; a[0]=5.0; Serial.println(a[0]/2);} void loop(){}'), '2.50\n');
  assert.equal(sketchOut('void setup(){float volt=5.0; Serial.println(volt,2);} void loop(){}'), '5.00\n');
  assert.equal(sketchOut('void setup(){Serial.println(512*5/1023);} void loop(){}'), '2\n');
  assert.equal(sketchOut('void setup(){Serial.println(-5/2);} void loop(){}'), '-2\n');
});

t('datasheetStatus derivation', () => {
  const S = (ds) => L.datasheetStatus(ds);
  assert.equal(S(null), 'none'); assert.equal(S({ url: '#' }), 'none');
  assert.equal(S({ url: 'http://x.pdf' }), 'none');
  assert.equal(S({ url: 'https://www.digikey.com/en/products/result?keywords=x' }), 'blocked');
  assert.equal(S({ url: 'https://www.ti.com/lit/ds/symlink/ne555.pdf' }), 'pdf');
  assert.equal(S({ url: 'https://datasheet.lcsc.com/datasheet/pdf/0.pdf?productCode=C1' }), 'pdf');
  assert.equal(S({ url: 'https://www.ti.com/lit/ds/symlink/ne555.pdf', status: 'dead' }), 'dead');
  assert.equal(S({ url: 'not a url' }), 'none');
});
t('catalog datasheet status sane', () => {
  let pdf = 0;
  cat.forEach((c) => {
    const s = L.datasheetStatus(c.datasheet);
    assert.ok(['pdf', 'blocked', 'dead', 'none'].includes(s), c.slug);
    if (s === 'pdf') pdf++;
    assert.ok(c.datasheet.verified === null || /^\d{4}-\d{2}-\d{2}$/.test(c.datasheet.verified), c.slug);
  });
  assert.ok(pdf >= 180, 'pdf=' + pdf); // floor 800->320->200->180: 2026-12-13 honesty wave removed 134 wrong-family/dead PDFs (crystals inherited NE555, diodes/zener inherited 1N4148, 5 dead core links marked dead) -> 217; retarget/TFT wave removed 25 more inherited PDFs (S3/XIAO/microbit variants to correct-family HTML docs, TFT/WS2811 to datasheet searches) -> 192 correct-family. Was 800; CU batches pruned nonexistent SKUs + stopped variants inheriting UNRELATED boards' pdf datasheets (GPS->HC-SR04, SG90->OLED, logic->NE555, opamps->LM358...) — remaining pdfs are correct-family links; batch 17 interface pruning removed ~324 wrong-interface sensor variants (incl. their datasheet links); batch 21 package allow-lists removed ~64 impossible transistor/diode package combos
});

t('breadboard model: census + strips', () => {
  const holes = L.bbAllHoles();
  assert.equal(holes.length, 830);
  assert.equal(new Set(holes).size, 830);
  const strips = new Set(holes.map((h) => L.bbStripKey(h)));
  assert.equal(strips.size, 134);
  assert.equal(L.bbStripKey('a17'), L.bbStripKey('e17'));
  assert.notEqual(L.bbStripKey('a17'), L.bbStripKey('f17'));
  assert.equal(L.bbStripKey('tpa1'), L.bbStripKey('tpa25'));
  assert.notEqual(L.bbStripKey('tpa25'), L.bbStripKey('tpb1'));
});
t('breadboard model: parse rejects + positions + nearest', () => {
  ['a0', 'a64', 'k1', 'tpb26', 'tpa0', '+', 'a01'].forEach((h) => assert.equal(L.bbParseHole(h), null, h));
  assert.deepEqual(L.bbHolePos('a1'), [26, 62]);
  assert.deepEqual(L.bbHolePos('a2'), [39, 62]);
  assert.deepEqual(L.bbHolePos('f17'), [26 + 16 * 13, 153]);
  assert.deepEqual(L.bbHolePos('tpa1'), [26, 20]); // CU18: top + rail is OUTER row (y20), - inner (y33)
  assert.deepEqual(L.bbHolePos('tpb1'), [26 + 25 * 13, 20]);
  assert.equal(L.bbLegacyPin('+'), 'tpa1');
  const c17 = L.bbHolePos('c17');
  assert.equal(L.bbNearestHole(c17[0], c17[1]), 'c17');
  const e17 = L.bbHolePos('e17'), f17 = L.bbHolePos('f17');
  assert.equal(L.bbNearestHole(e17[0], (e17[1] + f17[1]) / 2), null); // centre gap
});

t('pinTagOf: poster function tags', () => {
  const T = (id, name, type, desc) => L.pinTagOf({ id, name, type, desc: desc || '' });
  assert.deepEqual(T('GND', 'Ground', 'power'), ['GND']);
  assert.deepEqual(T('GND2', 'Ground', 'power'), ['GND']);
  assert.deepEqual(T('5V', '5V', 'power'), ['Power']);
  assert.deepEqual(T('3V3', '3.3V output', 'power'), ['Power']);
  assert.deepEqual(T('A0', 'Analog input', 'analog-in'), ['ADC']);
  assert.deepEqual(T('SDA', 'I2C data', 'i2c'), ['I2C']);
  assert.deepEqual(T('GPIO36', 'ADC1_0 SensVP', 'analog-in'), ['Touch', 'ADC']); // PA1: SensVP → Touch, family suppresses GPIO basis
  assert.deepEqual(T('GPIO18', 'GPIO18', 'digital', 'SPI2 SCK'), ['SPI']); // PA1: family tag suppresses GPIO basis
  assert.deepEqual(T('A0', 'Address', 'digital', 'address strap'), ['CTRL']);
  assert.deepEqual(T('1', 'GND', 'power', 'Ground'), ['GND']);
  assert.ok(T('D9', 'Digital 9', 'pwm').includes('PWM'));
  assert.ok(T('EN', 'Enable', 'digital').includes('EN'));
  assert.ok(T('TX2', 'UART2 TX', 'uart').includes('UART'));
  Object.values(L.PIN_TAG_COLORS).forEach((hex) => assert.match(hex, /^#[0-9A-F]{6}$/i));
});
};
