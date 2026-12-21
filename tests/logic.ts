'use strict';
import type { SmokeContext } from './smoke-context.ts';
export default function runLogicTests({ t, assert, approx, L, D, cat }: SmokeContext) {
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
t('nodal WASM hook delegates and falls back safely', () => {
  const fixed = new Map([[0, 10], [2, 0]]);
  const edges = [{ a: 0, b: 1, ohms: 1000 }, { a: 1, b: 2, ohms: 1000 }];
  let called = 0;
  try {
    L.setNodalWasmSolver((n) => { called++; return { volts: Array.from({ length: n }, (_, i) => i === 1 ? 5 : (i === 0 ? 10 : 0)), short: false }; });
    approx(L.solveNodal(3, edges, fixed).volts[1], 5, 1e-9);
    assert.equal(called, 1);
    L.setNodalWasmSolver(() => { throw new Error('boom'); });
    approx(L.solveNodal(3, edges, fixed).volts[1], 5, 1e-9);
  } finally {
    L.setNodalWasmSolver(null);
  }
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

};
