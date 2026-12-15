/* Schemarick smoke + golden-value tests. Run: node test-smoke.js */
'use strict';
const assert = require('node:assert/strict');
const L = require('./logic.js');
const D = require('./data.js');

let failures = 0;
function t(name, fn) {
  try { fn(); console.log('PASS  ' + name); }
  catch (e) { failures++; console.log('FAIL  ' + name + ' :: ' + e.message); }
}
function approx(a, b, eps) { assert.ok(Math.abs(a - b) <= (eps == null ? 1e-6 : eps), a + ' !~= ' + b); }

/* --- Catalog scale & integrity (objective: >= 10000 components, unique slugs) --- */
const cat = D.generateCatalog();
t('catalog >= 10000 entries', () => assert.ok(cat.length >= 10000, 'got ' + cat.length));
t('all slugs unique', () => assert.equal(new Set(cat.map(c => c.slug)).size, cat.length));
t('all slugs well-formed', () => cat.forEach(c => assert.match(c.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, c.slug)));
t('deterministic regeneration', () => assert.deepEqual(D.generateCatalog().map(c => c.slug), cat.map(c => c.slug)));
t('every entry has name/cat/pins/datasheet', () => cat.forEach(c => {
  assert.ok(c.name && c.cat, c.slug);
  assert.ok(Array.isArray(c.pins) && c.pins.length >= 2, c.slug + ' pins');
  assert.ok(c.datasheet && /^https:\/\//.test(c.datasheet.url), c.slug + ' datasheet');
}));
t('core articles >= 40 with deep fields', () => {
  assert.ok(D.CORE.length >= 40, 'core=' + D.CORE.length);
  D.CORE.forEach(c => {
    assert.ok(c.lead && c.how, c.slug + ' lead/how');
    assert.ok(c.specs.length >= 3, c.slug + ' specs');
    assert.ok(c.sim && c.sim.behavior, c.slug + ' sim behavior');
  });
});
t('family counts per category sane', () => {
  const counts = {};
  cat.forEach(c => counts[c.cat] = (counts[c.cat] || 0) + 1);
  D.CATEGORIES.forEach(k => assert.ok(counts[k] > 0, k));
  console.log('      counts:', counts);
});

/* --- Golden calculator values (Clusters M/R) --- */
t('LED resistor 5V/Vf2.0/20mA = 150 ohm, 60 mW', () => {
  const r = L.ledResistor(5, 2.0, 20); approx(r.ohms, 150, 1e-9); approx(r.powerW, 0.06, 1e-9);
});
t('voltage divider 12V 10k/10k = 6V', () => approx(L.voltageDivider(12, 10000, 10000), 6, 1e-9));
t('voltage divider 3.3V 1k/2k = 2.2V', () => approx(L.voltageDivider(3.3, 1000, 2000), 2.2, 1e-9));
t('RC tau 1k*10uF = 10ms; charge at tau = 3.16V', () => {
  approx(L.rcTau(1000, 10e-6), 0.01, 1e-12);
  approx(L.rcChargeAt(1000, 10e-6, 0.01, 5), 3.1606, 1e-3);
});
t('555 astable RA1k RB47k C10uF ~1.52Hz duty~52%', () => {
  const r = L.ic555Astable(1000, 47000, 10e-6);
  approx(r.fHz, 1.5158, 0.01); approx(r.duty, 0.5046, 0.01);
});
t('555 golden RA1k RB10k C100nF = 687Hz-ish', () => {
  const r = L.ic555Astable(1000, 10000, 100e-9);
  assert.ok(Math.abs(r.fHz - 687) < 3, r.fHz);
});
t('ohm law 9V/100ohm via v+r', () => {
  const o = L.ohmLaw({ v: 9, r: 100 }); approx(o.i, 0.09, 1e-9); approx(o.power, 0.81, 1e-9);
});
t('ADC 10-bit 2.5V/5V = 512', () => assert.equal(L.voltageToAdc(2.5, 10, 5), 512));
t('ultrasonic round-trip 100cm', () => approx(L.ultrasonicCm(L.ultrasonicUs(100)), 100, 1e-6));
t('thermistor 10k(B3950) = 25C', () => approx(L.thermistorC(10000, 10000, 3950), 25, 1e-9));
t('resistor bands 4700 5% = Y/V/Red/Gold (4-band IEC)', () => {
  const b = L.resistorColorBands(4700, 5).map(x => x.name);
  assert.equal(b.length, 4, b.join(','));
  assert.ok(b[0].startsWith('Yellow') && b[1].startsWith('Violet') && b[2].startsWith('Red') && b[3].startsWith('Gold'), b.join(','));
  const b1 = L.resistorColorBands(4700, 1).map(x => x.name); // 1% precision stays 5-band
  assert.equal(b1.length, 5, b1.join(','));
});
t('ceramic code 100nF = 104', () => assert.match(L.ceramicCode(100e-9), /^104/));

/* --- Nodal solver (Cluster N/M cases) --- */
t('nodal divider 10V-1k-1k-0V mid=5V', () => {
  const fixed = new Map([[0, 10], [2, 0]]);
  const sol = L.solveNodal(3, [{ a: 0, b: 1, ohms: 1000 }, { a: 1, b: 2, ohms: 1000 }], fixed);
  approx(sol.volts[1], 5, 1e-9);
});
t('nodal floating net stays null (no NaN)', () => {
  const fixed = new Map([[0, 5]]);
  const sol = L.solveNodal(2, [], fixed);
  assert.equal(sol.volts[1], null);
  assert.ok(sol.volts.every(v => v === null || Number.isFinite(v)));
});
t('nodal loaded divider 12V 10k/10k||10k = 4V', () => {
  const fixed = new Map([[0, 12], [2, 0]]);
  const sol = L.solveNodal(3, [{ a: 0, b: 1, ohms: 10000 }, { a: 1, b: 2, ohms: 5000 }], fixed);
  approx(sol.volts[1], 4, 1e-9);
});

/* --- Presets: wiring references resolve --- */
const pinSets = {};
D.CORE.forEach(c => pinSets[c.slug] = new Set(c.pins.map(p => p.id)));
t('all preset wire pins exist', () => {
  D.PRESETS.forEach(p => {
    const byK = {};
    p.build.forEach(b => byK[b.k] = b.slug);
    p.wires.forEach(w => {
      if (!w || w.length < 4) throw new Error(p.id + ' malformed wire ' + JSON.stringify(w));
      assert.ok(byK[w[0]] && pinSets[byK[w[0]]].has(w[1]), p.id + ' ' + w[0] + ':' + w[1]);
      assert.ok(byK[w[2]] && pinSets[byK[w[2]]].has(w[3]), p.id + ' ' + w[2] + ':' + w[3]);
    });
  });
});
t('8 studio presets defined with code', () => {
  assert.ok(D.PRESETS.length >= 8);
  D.PRESETS.forEach(p => assert.ok(p.code && p.code.length > 20, p.id + ' code'));
});
t('12 projects defined', () => assert.equal(D.PROJECTS.length, 12));
t('opAmpSolve rails + null', () => {
  assert.deepEqual((({ out, sat }) => ({ out, sat }))(L.opAmpSolve(2, 1, 5, 0)), { out: 3.5, sat: 'hi' });
  assert.deepEqual((({ out, sat }) => ({ out, sat }))(L.opAmpSolve(1, 2, 5, 0)), { out: 0, sat: 'lo' });
  assert.equal(L.opAmpSolve(null, 1, 5, 0).out, null);
});
t('lm393Sink sink/float/null', () => {
  assert.equal(L.lm393Sink(3, 2).on, true); approx(L.lm393Sink(3, 2).ohms, 150);
  assert.equal(L.lm393Sink(2, 3).on, false);
  assert.equal(L.lm393Sink(null, 1).on, false);
});
t('tl431Target fixed + ratio', () => {
  approx(L.tl431Target(2.495, 2.495).target, 2.495, 1e-9);
  approx(L.tl431Target(1.2475, 4.99).target, 9.98, 1e-9);
  assert.equal(L.tl431Target(null, 5).target, null);
});
t('wave-6 core articles present', () => {
  ['lm358', 'lm393', 'tl431', 'ds18b20', 'vl53l0x', 'ky040-rotary-encoder', 'adxl345', 'thermistor-ntc'].forEach((s) => {
    const c = D.CORE.find((x) => x.slug === s);
    assert.ok(c, s); assert.ok(c.pins.length >= 2 && c.specs.length >= 3, s);
  });
});
t('pin positions in bounds (AZ-5 audit)', () => {
  D.CORE.forEach((c) => {
    const w = (c.sim && c.sim.w) || 140, h = (c.sim && c.sim.h) || 90;
    (c.pins || []).forEach((p) => {
      if (!p.pos) return;
      assert.ok(p.pos[0] >= -2 && p.pos[0] <= w + 2 && p.pos[1] >= -2 && p.pos[1] <= h + 2, c.slug + ':' + p.id + ' @ ' + p.pos + ' in ' + w + 'x' + h);
    });
  });
});

t('wave90: VEML7700 datasheet pins/supply + MPU6050 8-pin header + new bare-die/board cores', () => {
  const v = D.CORE.find((x) => x.slug === 'veml7700');
  assert.deepEqual(v.pins.map((p) => p.id), ['SCL', 'VDD', 'GND', 'SDA']);
  assert.ok(!v.voltage.startsWith('1.8'), 'veml voltage ' + v.voltage);
  const m = D.CORE.find((x) => x.slug === 'mpu6050');
  assert.deepEqual(m.pins.map((p) => p.id), ['VCC', 'GND', 'SCL', 'SDA', 'XDA', 'XCL', 'AD0', 'INT']);
  ['ic-tsl2591', 'ic-ams1117', 'esp-01s', 'wemos-d1-mini', 'lcd-20x4-i2c', 'ic-st7796s', 'ic-pcd8544', 'ic-ssd1680', 'ic-ssd1306', 'ic-ili9341', 'esp32-devkitc', 'ic-bmp280', 'ic-sgp30', 'ili9488-tft', 'ic-bme680', 'ic-scd41', 'ic-stm32f103c8', 'ic-tp4056', 'ic-gc9a01', 'ic-vl53l1x', 'ic-lm2596', 'ic-esp32s3', 'ic-aht20', 'ic-neo-m9n', 'ic-esp32c3', 'ic-xl4015', 'ic-rp2350', 'ic-ch9102', 'ic-lm1117', 'ic-esp32h2', 'ic-bl602', 'ic-pcf8563', 'ic-nrf52840', 'ic-esp32c6', 'ic-esp32', 'ic-ds1307', 'ic-bk7231n', 'ic-tca9548a', 'ic-cc2642r', 'ic-cyw43439', 'ic-lm2576', 'ic-sgm2212', 'ic-sw6106', 'ic-mc34063a', 'ic-xl1509', 'ic-me6211', 'ic-ina219', 'ic-l298', 'ic-is31fl3731', 'ic-tm1637', 'ic-rtl8720dn', 'ic-ref5025', 'tip120', 'ic-tmp117', 'ic-ws2811', 'ic-78l05', 's8050', 'ic-mic5205', 'ic-23lc1024', 'ic-sy8205', 'ic-eta9740', 'ic-xc6206', 'ic-rv3028c7', 'ic-mp2307', 'ic-ina3221', 'ic-ov2640', 'ic-dac8551', 'ic-ref3025', 'ic-tps7a47', 'ic-vl53l0x', 'ic-mlx90614', 'ic-scd40', 'ic-ens210', 'ic-sy8089', 'ic-fs8205a', 'ic-sgp40', 'ic-sht41', 'ic-vl53l4cd', 'ic-opt3001', 'ic-lis3mdl', 'ic-bmp581', 'ic-lis2dw12', 'ic-mlx90621', 'ic-icm42688', 'ic-bme280', 'ic-apds9960', 'ic-ens160', 'ic-veml6030', 'ic-mq2', 'ic-si7021', 'ic-sht30', 'ic-sfh7776', 'ic-bme688', 'ic-hmc5883l', 'ic-tcs34725', 'ic-vl6180x', 'ic-tcs3771', 'ic-ccs811', 'ic-max30102', 'ic-tsl45315', 'ic-mlx90393', 'ic-as7262', 'ic-aht10', 'ic-tsl2561', 'ic-veml6070', 'ic-bno055', 'ic-bmp388', 'ic-lps22hh', 'ic-lis2mdl', 'ic-max44009', 'ic-lsm6dso', 'ic-mlx90640', 'ic-pmw3360', 'ic-sht85', 'ic-vl53l8cx', 'ic-adxl345', 'ic-qmc5883l', 'ic-ina238', 'ic-lis3dhh', 'sfa30', 'ic-mlx90377', 'ic-mcp9808', 'ic-mpl3115a2', 'ic-bno080', 'ic-amg8833', 'ic-dps310', 'ic-stc31', 'ic-mlx90632', 'ic-ds3231', 'ic-lsm6ds3', 'ic-vl53l7cx', 'ic-bmp180', 'ic-mics4514', 'sdp810', 'ic-mics6814', 'ic-icm42605', 'ic-lis2du12', 'ic-tle493d', 'ic-tgs2620', 'ic-bmm150', 'ic-icm42670', 'ic-ms4525do', 'ic-as7341', 'ic-ics43434', 'ic-pasco2v01', 'ic-sph0645', 'ic-tps62840', 'ic-bmm350', 'ic-as3935', 'ic-as7331', 'ic-veml6075', 'ic-iis3dwb', 'ic-sca830d07', 'ic-lsm9ds1', 'ic-scd43', 'ic-vl53l4ed', 'ic-lsm6dsv', 'ic-bmp580', 'ic-ina241', 'ic-lsm6dsv16x', 'ic-mlx90615', 'ic-bma580', 'ic-lsm6dsm', 'ic-bma530', 'ic-adis16470', 'ic-ms5837', 'ic-bma550', 'ic-stc31c', 'ic-bma456', 'ic-lis2dux12', 'ic-tlf35584', 'ic-ism330dhcx', 'ic-asm330lhh', 'slf3s-0600f', 'ic-tli4971', 'ic-sph0641', 'ic-lsm6dsv32x'].forEach((s) => {
    const e = D.CORE.find((x) => x.slug === s);
    assert.ok(e, s); assert.ok(e.pins.length >= 3 && e.specs.length >= 3, s);
  });
  assert.equal(D.CORE.find((x) => x.slug === 'ic-sgp30').sim.behavior, 'sensor-air');
  assert.ok(D.CORE.find((x) => x.slug === 'ic-vl53l1x').pins.some((p) => p.id === 'AVDD'));
  assert.ok(D.CORE.find((x) => x.slug === 'ic-stm32f103c8').pins.find((p) => p.id === 'PA11').name.includes('32'));
  assert.ok(!D.CORE.find((x) => x.slug === 'pn532-nfc-module').pins.some((p) => p.id === 'TX'), 'PN532 V4 has no combined TX pin');
  assert.equal(D.CORE.find((x) => x.slug === 'tcs34725').sim.behavior, 'sensor-color');
  assert.equal(D.CORE.find((x) => x.slug === 'max30102').sim.behavior, 'sensor-pulseox');
  assert.equal(D.CORE.find((x) => x.slug === 'sx1278').pins.length, 17); // Ra-02: 16 pads + ANT testpad
  assert.deepEqual(D.CORE.find((x) => x.slug === 'sd-card-module').pins.map((p) => p.id), ['GND', 'VCC', 'MISO', 'MOSI', 'SCK', 'CS']); // HW-125 verified order
});

/* --- Sketch interpreter (src/sketch.js) --- */
const SK = require('./src/sketch.js');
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
/* --- Studio sim core (src/studio-sim.js, CK extraction) --- */
const SIM = require('./src/studio-sim.js');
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
  const SK2 = require('./src/sketch.js');
  const diffCode = 'const int LED = 9;\nvoid setup() { pinMode(LED, OUTPUT); }\nvoid loop() { digitalWrite(LED, HIGH); delay(500); }\nconst int LED = 13;\nvoid loop() { digitalWrite(LED, LOW); delay(500); }\n';
  const diffWarns = SK2.lint(diffCode);
  assert.ok(diffWarns.some((i) => /Duplicate declaration of "LED"/.test(i.message)), 'differing duplicate declaration still warned: ' + JSON.stringify(diffWarns));
  assert.ok(diffWarns.some((i) => /Duplicate function "loop"/.test(i.message)), 'differing duplicate loop() still warned');
  const SK = require('./src/sketch.js');
  let perr = null;
  try { SK.parse('int x = ;\nvoid loop() {}\n'); } catch (e) { perr = e; }
  assert.ok(perr && perr.line === 1 && perr.col > 0 && perr.code === 'syntax', 'parse error carries original line/col/code trace: ' + JSON.stringify({ l: perr && perr.line, c: perr && perr.col, code: perr && perr.code, m: perr && perr.message }));
});

t('studio-sim CK-LINT: static lint diagnostics (pinMode/delay/Serial/unknown/unused/parse)', () => {
  const SK = require('./src/sketch.js');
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

/* --- Learn layer (learn.js) --- */
const LEARN = require('./learn.js');
t('learn: 12 concepts partition 3 tracks exactly once', () => {
  assert.equal(LEARN.CONCEPTS.length, 12);
  assert.equal(LEARN.TRACKS.length, 3);
  const seen = [];
  LEARN.TRACKS.forEach((tr) => tr.conceptIds.forEach((cid) => seen.push(cid)));
  assert.equal(new Set(seen).size, 12);
  LEARN.CONCEPTS.forEach((c) => assert.ok(seen.includes(c.id), c.id));
});
t('learn: concept slugs and presets resolve in catalog', () => {
  const slugs = new Set(cat.map((c) => c.slug));
  const presetIds = new Set(D.PRESETS.map((p) => p.id));
  LEARN.CONCEPTS.forEach((c) => {
    c.slugs.forEach((s) => assert.ok(slugs.has(s), c.id + ' slug ' + s));
    if (c.preset) assert.ok(presetIds.has(c.preset), c.id + ' preset ' + c.preset);
    assert.ok(c.body && c.body.length >= 1 && c.steps && c.steps.length >= 1, c.id + ' content');
  });
});
t('learn quiz: deterministic per seed, seed-sensitive', () => {
  const a = LEARN.generateQuiz({ seed: 'demo', n: 5 });
  const b = LEARN.generateQuiz({ seed: 'demo', n: 5 });
  assert.deepEqual(a, b);
  const c = LEARN.generateQuiz({ seed: 'demo-2', n: 5 });
  assert.notDeepEqual(a.questions.map((q) => q.prompt), c.questions.map((q) => q.prompt));
});
t('learn tutor checks: aligned with steps, endpoints resolve in preset', () => {
  const catBySlug = new Map(cat.map((c) => [c.slug, c]));
  LEARN.CONCEPTS.forEach((c) => {
    assert.ok(Array.isArray(c.checks), c.id + ' checks array');
    assert.equal(c.checks.length, c.steps.length, c.id + ' checks/steps aligned');
    const preset = D.PRESETS.find((p) => p.id === c.preset);
    assert.ok(preset, c.id + ' preset exists');
    const buildByK = {};
    preset.build.forEach((b) => { buildByK[b.k] = b; });
    const flat = [];
    c.checks.forEach((ch) => { (Array.isArray(ch) ? ch : (ch ? [ch] : [])).forEach((x) => flat.push(x)); });
    flat.forEach((x) => {
      if (x.type === 'wire') {
        [x.a, x.b].forEach((ep) => {
          const ix = ep.indexOf(':'); const k = ep.slice(0, ix), pin = ep.slice(ix + 1);
          assert.ok(buildByK[k], c.id + ' wire part ' + k + ' in preset ' + c.preset);
          const def = catBySlug.get(buildByK[k].slug);
          assert.ok((def.pins || []).some((p) => p.id === pin), c.id + ' pin ' + ep + ' exists on ' + buildByK[k].slug);
        });
      } else if (x.type === 'param') {
        assert.ok(buildByK[x.part], c.id + ' param part ' + x.part);
        const def = catBySlug.get(buildByK[x.part].slug);
        const ctlIds = (def.sim.controls || []).map((cc) => cc.id);
        assert.ok(ctlIds.includes(x.id), c.id + ' param ' + x.part + '.' + x.id + ' is a control of ' + def.slug);
      } else {
        assert.equal(x.type, 'running', c.id + ' unknown check type ' + x.type);
      }
    });
  });
});
t('learn quiz: every question has 4 unique choices and a valid answer', () => {
  ['voltage-current', 'ohms-law', 'voltage-divider', 'led-current-limiting', 'resistor-bands', 'rc-time-constant', 'capacitor-energy', 'timer-555', 'analog-adc', 'ldr-thermistor-sensing', 'pwm-actuation', 'ultrasonic-timing'].forEach((cid) => {
    const quiz = LEARN.generateQuiz({ seed: 'schemarick-1', conceptId: cid, n: 3 });
    assert.equal(quiz.questions.length, 3, cid);
    quiz.questions.forEach((q) => {
      assert.equal(q.choices.length, 4, cid + ' choices');
      assert.equal(new Set(q.choices).size, 4, cid + ' unique: ' + q.choices.join('|'));
      assert.ok(q.answerIndex >= 0 && q.answerIndex < 4, cid + ' answerIndex');
      assert.ok(q.prompt.length > 0 && q.explain.length > 0, cid + ' text');
    });
  });
  const trackQuiz = LEARN.generateQuiz({ seed: 't1', trackId: 'foundations', n: 12 });
  assert.equal(trackQuiz.questions.length, 12);
  trackQuiz.questions.forEach((q) => assert.ok(LEARN.byId(q.conceptId).track === 'foundations'));
});

console.log('\nCatalog total:', cat.length, '| core:', D.CORE.length, '| failures:', failures);
if (failures) { console.log('SMOKE FAIL'); process.exit(1); }
console.log('SMOKE PASS failures=0');
