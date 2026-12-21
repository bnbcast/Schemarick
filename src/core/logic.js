/* Schemarick pure logic: calculators, color codes, formatters. No DOM. UMD for browser + Node tests. */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SchemarickLogic = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var E24 = [10,11,12,13,15,16,18,20,22,24,27,30,33,36,39,43,47,51,56,62,68,75,82,91];
  var E12 = [10,12,15,18,22,27,33,39,47,56,68,82];
  var E6  = [10,15,22,33,47,68];

  function mantissaValues(series, decades) { // decades: array of exponents e.g. [1,2,3] meaning x10^1..
    var out = [];
    decades.forEach(function (d) { series.forEach(function (m) { out.push(m * Math.pow(10, d - 1)); }); });
    return out;
  }

  var _fmtCache = {};
  function fmtOhms(r) {
    if (_fmtCache[r] !== undefined) return _fmtCache[r];
    var out = fmtOhmsRaw(r);
    if (Object.keys(_fmtCache).length < 5000) _fmtCache[r] = out;
    return out;
  }
  function fmtOhmsRaw(r) {
    if (r == null || isNaN(r) || !isFinite(r)) return '—';
    if (r < 1000) return trim(r) + ' Ω';
    if (r < 1e6) return trim(r / 1e3) + ' kΩ';
    return trim(r / 1e6) + ' MΩ';
  }
  function fmtFarad(f) {
    if (f < 1e-9) return trim(f * 1e12) + ' pF';
    if (f < 1e-6) return trim(f * 1e9) + ' nF';
    if (f < 1) return trim(f * 1e6) + ' µF';
    return trim(f) + ' F';
  }
  function fmtHenry(h) {
    if (h < 1e-6) return trim(h * 1e9) + ' nH';
    if (h < 1e-3) return trim(h * 1e6) + ' µH';
    return trim(h * 1e3) + ' mH';
  }
  function trim(n) { return String(Math.round(n * 1000) / 1000); }
  /* Log-scale slider mapping for wide-range values (resistance, capacitance, baud…):
     t in [0,1] <-> value in [min,max] geometrically; values rounded to 3 significant
     figures so readouts stay clean (220, 4.7k, 115k) instead of float noise. */
  function logSliderValue(t, min, max) {
    if (!(min > 0) || !(max > min)) return min;
    if (!(+t > 0)) return min;
    if (+t >= 1) return max;
    var tt = Math.max(0, Math.min(1, +t || 0));
    var v = min * Math.pow(max / min, tt);
    var p = Math.pow(10, 2 - Math.floor(Math.log10(v)));
    return Math.round(v * p) / p;
  }
  function logSliderPos(v, min, max) {
    if (!(min > 0) || !(max > min) || !(v > 0)) return 0;
    if (v <= min) return 0;
    if (v >= max) return 1;
    return Math.max(0, Math.min(1, Math.log(v / min) / Math.log(max / min)));
  }
  var _slugCache = {};
  function slugify(s) {
    var key = String(s);
    if (_slugCache[key] !== undefined) return _slugCache[key];
    var out = key.toLowerCase().replace(/µ/g, 'u').replace(/Ω/g, 'ohm').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (Object.keys(_slugCache).length < 5000) _slugCache[key] = out;
    return out;
  }

  /* ---- Calculators (golden-value tested in test-smoke.js) ---- */
  function ohmLaw(p) { // any two of v,i,r
    if (p.r == null && p.v != null && p.i != null) return { r: p.v / p.i, v: p.v, i: p.i, power: p.v * p.i };
    if (p.v == null && p.i != null && p.r != null) { var v = p.i * p.r; return { v: v, i: p.i, r: p.r, power: v * p.i }; }
    if (p.i == null && p.v != null && p.r != null && p.r !== 0) { var i = p.v / p.r; return { v: p.v, i: i, r: p.r, power: p.v * i }; }
    return null;
  }
  function voltageDivider(vin, r1, r2) { // r1 top, r2 bottom
    if (r1 + r2 === 0) return null;
    return vin * r2 / (r1 + r2);
  }
  function ledResistor(vsupply, vf, currentMa) {
    var i = currentMa / 1000;
    if (i <= 0) return null;
    var r = (vsupply - vf) / i;
    return { ohms: r, powerW: (vsupply - vf) * i, nearestE24: nearestE24(r) };
  }
  function nearestE24(r) {
    if (!(r > 0) || !isFinite(r)) return null;
    var best = null, bd = Infinity;
    E24.forEach(function (m) { for (var e = -2; e <= 7; e++) { var v = m * Math.pow(10, e - 1); var d = Math.abs(Math.log10(v / r)); if (d < bd) { bd = d; best = v; } } });
    return best;
  }
  function rcTau(r, c) { return r * c; }
  function rcChargeAt(r, c, t, vs) { return vs * (1 - Math.exp(-t / (r * c))); }
  function capEnergy(c, v) { return 0.5 * c * v * v; }
  function adcVoltage(counts, bits, vref) { return counts * vref / Math.pow(2, bits); }
  function voltageToAdc(v, bits, vref) { return Math.max(0, Math.min(Math.pow(2, bits) - 1, Math.round(v / vref * (Math.pow(2, bits) - 1)))); }
  function mapRange(x, a, b, c, d) { return c + (x - a) * (d - c) / (b - a); }
  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  /* 555 astable: f = 1.44 / ((RA + 2 RB) * C); duty = (RA+RB)/(RA+2RB) */
  function ic555Astable(ra, rb, c) {
    var f = 1.44 / ((ra + 2 * rb) * c);
    return { fHz: f, periodS: 1 / f, duty: (ra + rb) / (ra + 2 * rb), tHigh: 0.693 * (ra + rb) * c, tLow: 0.693 * rb * c };
  }
  function ic555Monostable(r, c) { var t = 1.1 * r * c; return { pulseS: t }; }
  /* Steinhart-Hart simplified B-parameter thermistor: T(K)=1/(1/T0 + ln(R/R0)/B) */
  function thermistorC(r, r0, b) {
    var T0 = 298.15;
    var t = 1 / (1 / T0 + Math.log(r / r0) / b);
    return t - 273.15;
  }
  /* Ultrasonic: distance(cm) = echoUs * 0.0343 / 2 (speed of sound ~343 m/s) */
  function ultrasonicCm(echoUs) { return echoUs * 0.0343 / 2; }
  function ultrasonicUs(cm) { return cm * 2 / 0.0343; }
  /* LDR approx: R = R10 * (10/lux)^gamma, gamma~0.7, R10 = resistance at 10 lux (module dependent) */
  function ldrOhms(lux, r10) { return (r10 || 50000) * Math.pow(10 / Math.max(lux, 0.01), 0.7); }

  /* Op-amp ideal solve with rail clamp (LM358: satHi = VCC-1.5V, satLo ~ GND). Studio probes/bisects this. */
  function opAmpSolve(vp, vn, vcc, gnd, opts) {
    if (vp == null || vn == null || vcc == null) return { out: null, sat: null, raw: null };
    var gain = (opts && opts.gain) || 100000, hr = (opts && opts.headroom != null) ? opts.headroom : 1.5;
    var lo = gnd || 0, hi = vcc - hr, raw = (vp - vn) * gain;
    return { out: clamp(raw, lo, hi), sat: raw > hi ? 'hi' : raw < lo ? 'lo' : 'lin', raw: raw };
  }
  /* LM393 comparator: open-collector sink only — never drives high (needs pull-up). on = sinking. */
  function lm393Sink(vp, vn, opts) {
    var on = vp != null && vn != null && vp > vn;
    return { on: on, ohms: on ? ((opts && opts.onOhms) || 150) : Infinity };
  }
  /* TL431 shunt target: REF divider off K pin; ratio = VK/VREF (>=1 when regulating). REF==K -> 2.495V. */
  function tl431Target(refV, vkV) {
    if (refV == null) return { target: null, ratio: null };
    var ratio = (vkV != null && refV > 0.05) ? Math.max(1, vkV / refV) : 1;
    return { target: 2.495 * ratio, ratio: ratio };
  }

  /* ---- Resistor color bands ---- */
  var BAND_COLORS = [
    { name: 'Black', hex: '#26221f', digit: 0 }, { name: 'Brown', hex: '#8a4b21', digit: 1 },
    { name: 'Red', hex: '#d0342c', digit: 2 }, { name: 'Orange', hex: '#f07d18', digit: 3 },
    { name: 'Yellow', hex: '#f5c518', digit: 4 }, { name: 'Green', hex: '#2e9e4f', digit: 5 },
    { name: 'Blue', hex: '#2b5fd9', digit: 6 }, { name: 'Violet', hex: '#7b4fd3', digit: 7 },
    { name: 'Gray', hex: '#8a8f98', digit: 8 }, { name: 'White', hex: '#f2f2f2', digit: 9 }
  ];
  function multiplierBand(e) { // e = power of ten exponent for multiplier band
    if (e === -1) return { name: 'Gold (×0.1)', hex: '#d4af37' };
    if (e === -2) return { name: 'Silver (×0.01)', hex: '#c0c0c0' };
    var map = { 0:0,1:1,2:2,3:3,4:4,5:5,6:6,7:7,8:8,9:9 };
    var c = BAND_COLORS[map[e]]; return { name: c.name + ' (×10^' + e + ')', hex: c.hex };
  }
  function resistorColorBands(ohms, tolerancePct) {
    if (!(ohms > 0) || !isFinite(ohms)) return null;
    var rawExp = Math.floor(Math.log10(ohms)) - 2;
    if (rawExp < -2 || rawExp > 9) return null; // outside gold/silver..white multiplier range
    var tol = tolerancePct === 1 ? { name: 'Brown ±1%', hex: '#8a4b21' }
      : tolerancePct === 2 ? { name: 'Red ±2%', hex: '#d0342c' }
      : tolerancePct === 0.5 ? { name: 'Green ±0.5%', hex: '#2e9e4f' }
      : { name: 'Gold ±5%', hex: '#d4af37' };
    // IEC 60062: 5% parts use 4 bands (2 sig. figs); ≤2% precision parts use 5 bands (3 sig. figs) — CU10.
    if (tolerancePct >= 5 || tolerancePct == null) {
      var exp4 = Math.floor(Math.log10(ohms));
      var sig4 = Math.round(ohms / Math.pow(10, exp4 - 1)); // 2 sig figs, 10..99
      if (sig4 >= 100) { sig4 = 10; exp4 += 1; }
      var d4 = String(sig4).padStart(2, '0');
      return [
        BAND_COLORS[Number(d4[0])], BAND_COLORS[Number(d4[1])],
        multiplierBand(exp4 - 1), tol
      ].map(function (b) { return { name: b.name, hex: b.hex }; });
    }
    var exp = Math.floor(Math.log10(ohms));
    var sig = Math.round(ohms / Math.pow(10, exp - 2)); // 3 sig figs, 100..999
    if (sig >= 1000) { sig = 100; exp += 1; }
    var d = String(sig).padStart(3, '0');
    return [
      BAND_COLORS[Number(d[0])], BAND_COLORS[Number(d[1])], BAND_COLORS[Number(d[2])],
      multiplierBand(exp - 2), tol
    ].map(function (b) { return { name: b.name, hex: b.hex }; });
  }
  function ceramicCode(farad) { // 3-digit code e.g. 104 = 10 x 10^4 pF = 100nF
    var pf = Math.round(farad * 1e12);
    if (pf < 10) return trim(pf) + ' pF (code ' + pf + ')';
    var s = String(pf), first2 = s.slice(0, 2), zeros = s.length - 2;
    return first2 + zeros + ' (' + fmtFarad(farad) + ')';
  }

  /* ---- Pin function tags for pinout diagrams (poster color system, PA1) ----
     Returns up to 3 tags per pin, priority order: GND/Power exclusive, then bus, ADC/DAC/Touch,
     PWM, EN, GPIO. Colors match the chips on reference pinout posters. */
  var PIN_TAG_COLORS = {
    Power: '#D92D20', GND: '#3A4048', EN: '#38BDF8', ADC: '#F79009', DAC: '#FDE047',
    Touch: '#2DD4BF', UART: '#15803D', SPI: '#64748B', I2C: '#2F6FED', GPIO: '#7C3AED',
    PWM: '#DB2777', CTRL: '#6B7280', ANALOG: '#DC6803', Signal: '#565D66'
  };
  var PIN_CTRL_TOKENS = { RST: 1, RESET: 1, INT: 1, INTA: 1, INTB: 1, INT1: 1, INT2: 1, IRQ: 1, DIO0: 1, DIO1: 1, DIO2: 1, WP: 1, OE: 1, STBY: 1, XSHUT: 1, WAK: 1, WAKE: 1, SET: 1, KEY: 1, SRCLK: 1, RCLK: 1, 'SH/LD': 1 };
  function pinTagOf(pin) {
    if (!pin) return ['Signal'];
    var id = String(pin.id || ''), nm = String(pin.name || ''), ds = String(pin.desc || '');
    var idU = id.toUpperCase();
    var idNameU = (id + ' ' + nm).toUpperCase();
    var dsClean = ds.replace(/\([^)]*\)/g, ' ').toUpperCase(); // PA1: parenthetical alt-modes must not fire
    var ty = pin.type || '';
    if (/^GND/i.test(id) || /\b(GND|VSS)\b/i.test(nm)) return ['GND'];
    if (ty === 'power' || /\b(VCC\d*|VDD|VIN|VBUS|VSYS|3V3|3\.3V|5V|12V|VM)\b/i.test(id + ' ' + nm) || /BAT\+|OUT\+/.test(idNameU)) return ['Power'];
    var out = [];
    var push = function (t) { if (out.indexOf(t) === -1) out.push(t); };
    if (/\b\d?EN[AB]?\b/i.test(id + ' ' + nm)) push('EN');
    var spiPresent = ty === 'spi' || /\b(MOSI|MISO|SCK|SDI|NSS|SS)\b/.test(idNameU) || /\bSPI\d*\b/.test(idNameU + ' ' + dsClean);
    var i2cPresent = /\b(SDA|SCL)\b/.test(idNameU) || (/\bI2C\d*\b/.test(dsClean) && !/\bNOT\s+I2C\b/.test(dsClean));
    if (ty === 'i2c') push('I2C'); else if (ty === 'spi') push('SPI'); else if (ty === 'uart') push('UART');
    if (ty !== 'i2c' && i2cPresent) push('I2C');
    if (ty !== 'spi' && spiPresent) push('SPI');
    if (ty !== 'uart' && (/\b(USART|UART)\d*\b/.test(idNameU + ' ' + dsClean) || (((/\bTXD\b|\bRXD\b/.test(idNameU)) || /\bTX\b/.test(idNameU) || /\bRX\b/.test(idNameU)) && !spiPresent))) push('UART');
    if (/\bDAC\d?\b/i.test(id + ' ' + nm + ' ' + dsClean)) push('DAC');
    if (/touch|sens_?vp/i.test(id + ' ' + nm + ' ' + ds)) push('Touch');
    var adcStrong = /\bADC\d*(?:_CH\d+)?\b/i.test(id + ' ' + nm + ' ' + dsClean);
    var adcShape = ty === 'analog-in' && /^(A\d+|GP\d+|GPIO\d+|P[ABCD]\d+)$/i.test(id);
    if (adcStrong || adcShape) push('ADC');
    if ((ty === 'analog-in' || ty === 'analog-out') && out.indexOf('ADC') === -1 && out.indexOf('DAC') === -1) push('ANALOG');
    var toks = idNameU.match(/[A-Z0-9]+\/[A-Z0-9]+|[A-Z0-9]+/g) || [];
    var ctrlDedicated = toks.some(function (t) { return PIN_CTRL_TOKENS[t]; })
      || (/\b(INT|IRQ)\b/.test(idNameU) && /interrupt/i.test(ds))
      || (toks.indexOf('CLK') !== -1 && /shift clock/i.test(ds))
      || /address strap/i.test(ds);
    var ctrlSecondary = !ctrlDedicated && (/strap/i.test(ds) || /boot mode/i.test(ds) || /\bINT\d+\b/.test(idNameU + ' ' + dsClean));
    var gpioPat = /(?:^|[^A-Z0-9])(?:GPIO|GP|PA|PB|PC|PD|PE|D|A)\d+(?:[^A-Z0-9]|$)/.test(idNameU);
    var hasFamily = out.length > 0;
    if (ctrlDedicated) push('CTRL');
    if (!hasFamily && !ctrlDedicated) push(ty !== 'signal' && (gpioPat || ty === 'digital') ? 'GPIO' : 'Signal');
    if (ctrlSecondary && out.indexOf('CTRL') === -1) out.push('CTRL');
    var pwm = ty === 'pwm' || /\bPWM[AB]?\b/i.test(id + ' ' + nm) || /\bPWM\b/.test(dsClean);
    if (pwm && !/no pwm|without pwm/i.test(ds)) out.push('PWM');
    var ORDER = ['GND', 'Power', 'Touch', 'DAC', 'ADC', 'I2C', 'SPI', 'UART', 'EN', 'ANALOG', 'CTRL', 'GPIO', 'Signal', 'PWM'];
    out.sort(function (a, b) { return ORDER.indexOf(a) - ORDER.indexOf(b); });
    return out;
  }
  function pinColorOf(pin) { var t = pinTagOf(pin); return PIN_TAG_COLORS[t[0]] || '#888'; }

  /* Datasheet link classification (BO spec): curated status wins; else derive from URL. */
  var EMBED_BLOCKED_HOSTS = { 'www.digikey.com': 1, 'digikey.com': 1, 'www.alldatasheet.com': 1, 'alldatasheet.com': 1, 'octopart.com': 1, 'www.octopart.com': 1, 'www.google.com': 1 };
  function datasheetStatus(ds) {
    if (!ds || !ds.url || ds.url === '#') return 'none';
    if (['pdf', 'blocked', 'dead', 'none'].indexOf(ds.status) >= 0) return ds.status;
    var u;
    try { u = new URL(ds.url); } catch (e) { return 'none'; }
    if (u.protocol !== 'https:') return 'none';
    if (EMBED_BLOCKED_HOSTS[u.hostname]) return 'blocked';
    if (/\.pdf$/i.test(u.pathname)) return 'pdf';
    return 'blocked';
  }

  /* ---- MB-102 breadboard model (AK spec): 630 terminal + 200 rail holes, 134 strips ---- */
  var BB_COL_Y = { a: 62, b: 75, c: 88, d: 101, e: 114, f: 153, g: 166, h: 179, i: 192, j: 205 };
  var BB_RAIL_Y = { t: { p: 20, m: 33 }, b: { p: 234, m: 247 } }; // CU18: red/+ is OUTER on top (blue/- inner, adjacent a-e); bottom mirrored (+ inner/red adjacent f-j)
  var BB_W = 864, BB_H = 264;
  /* Board sizes share one hole grid (same local coords per hole id); they differ in row
     count, rail segments and canvas size. 830: 63 rows + 200 rail = 830 tie points.
     400: 30 rows + 100 rail (one 25-hole segment per sign/side). 170: 17 rows, no rails. */
  var BB_SIZES = {
    'breadboard-830': { rows: 63, railIdx: 25, railSegs: ['a', 'b'], w: 864, h: 264 },
    'breadboard-400': { rows: 30, railIdx: 25, railSegs: ['a'], w: 440, h: 264 },
    'breadboard-170': { rows: 17, railIdx: 0, railSegs: [], w: 272, h: 240 }
  };
  function bbSizeFor(slug) { return BB_SIZES[slug] || BB_SIZES['breadboard-830']; }
  function bbX(n) { return 26 + (n - 1) * 13; } // symmetric margins: col63 at x832, ~26-32px both ends
  function bbParseHole(id, maxRow) {
    if (typeof id !== 'string') return null;
    var m = id.match(/^([a-j])(\d{1,2})$/);
    if (m) {
      var row = +m[2], lim = maxRow || 63;
      if (row < 1 || row > lim || String(row) !== m[2]) return null;
      return { kind: 'term', col: m[1], row: row, strip: (m[1] <= 'e' ? 'L' : 'R') + row };
    }
    m = id.match(/^([tb])([pm])([ab])(\d{1,2})$/);
    if (m) {
      var idx = +m[4];
      if (idx < 1 || idx > 25 || String(idx) !== m[4]) return null;
      return { kind: 'rail', side: m[1], sign: m[2], seg: m[3], idx: idx, strip: m[1] + m[2] + m[3] };
    }
    return null;
  }
  function bbStripKey(idOrParsed) {
    var p = typeof idOrParsed === 'string' ? bbParseHole(idOrParsed) : idOrParsed;
    return p ? p.strip : null;
  }
  function bbHolePos(id) {
    var p = bbParseHole(id);
    if (!p) return null;
    if (p.kind === 'term') return [bbX(p.row), BB_COL_Y[p.col]];
    var g = (p.seg === 'b' ? 25 : 0) + p.idx;
    return [bbX(g), BB_RAIL_Y[p.side][p.sign]];
  }
  function bbLegacyPin(pin) { return { '+': 'tpa1', '-': 'tma1', 'a1-e30': 'a1' }[pin] || null; }
  var _bbAll = null;
  function bbAllHoles(size) {
    var s = typeof size === 'string' ? bbSizeFor(size) : (size && size.rows ? size : BB_SIZES['breadboard-830']);
    var cacheKey = s.rows + '/' + s.railIdx + '/' + s.railSegs.join('');
    if (_bbAll && _bbAll._key === cacheKey) return _bbAll.slice();
    var out = [], cols = 'abcdefghij';
    for (var r = 1; r <= s.rows; r++) for (var ci = 0; ci < 10; ci++) out.push(cols[ci] + r);
    ['t', 'b'].forEach(function (sd) { ['p', 'm'].forEach(function (sg) { s.railSegs.forEach(function (seg) { for (var i = 1; i <= s.railIdx; i++) out.push(sd + sg + seg + i); }); }); });
    out._key = cacheKey;
    _bbAll = out;
    return out.slice();
  }
  var _bbPosTable = null;
  function bbPosTable(size) {
    var s = typeof size === 'string' ? bbSizeFor(size) : (size && size.rows ? size : BB_SIZES['breadboard-830']);
    var cacheKey = s.rows + '/' + s.railIdx + '/' + s.railSegs.join('');
    if (_bbPosTable && _bbPosTable._key === cacheKey) return _bbPosTable;
    var tab = bbAllHoles(s).map(function (id) { var p = bbHolePos(id); return { id: id, x: p[0], y: p[1] }; });
    tab._key = cacheKey;
    _bbPosTable = tab;
    return tab;
  }
  function bbNearestHole(lx, ly, tol, size) {
    var t = tol != null ? tol : 8;
    var best = null, bd = t * t;
    var tab = bbPosTable(size);
    for (var i = 0; i < tab.length; i++) {
      var dx = tab[i].x - lx, dy = tab[i].y - ly;
      var d = dx * dx + dy * dy;
      if (d <= bd) { bd = d; best = tab[i].id; }
    }
    return best;
  }

  /* ---- Nodal solver (resistive network between nets) ----
     edges: [{a:netIdx,b:netIdx,ohms}]  fixed: Map netIdx->volts. Returns {volts:[], short:bool} */
  var _nodalWasmSolver = null;
  function setNodalWasmSolver(fn) { _nodalWasmSolver = typeof fn === 'function' ? fn : null; }

  function solveNodal(nCount, edges, fixed) {
    if (_nodalWasmSolver) {
      try {
        var wr = _nodalWasmSolver(nCount, edges, fixed);
        if (wr && Array.isArray(wr.volts) && wr.volts.length === nCount) return wr;
      } catch (e) { /* fall back to pure-JS solver */ }
    }
    // BV P0-1: skip electrically dead nets (no incident edge) — dense matrix only over active nets.
    var active = new Array(nCount).fill(false);
    edges.forEach(function (e) {
      if (e.ohms > 0 && e.a !== e.b && e.a >= 0 && e.b >= 0 && e.a < nCount && e.b < nCount) {
        if (!fixed.has(e.a)) active[e.a] = true;
        if (!fixed.has(e.b)) active[e.b] = true;
      }
    });
    var idx = [], n = 0, i, j;
    for (i = 0; i < nCount; i++) { if (!fixed.has(i) && active[i]) idx[i] = n++; else idx[i] = -1; }
    var volts = new Array(nCount).fill(null);
    fixed.forEach(function (v, k) { volts[k] = v; });
    if (n === 0) return { volts: volts, short: false };
    var A = [], B = new Array(n).fill(0);
    for (i = 0; i < n; i++) { A.push(new Array(n).fill(0)); B[i] = 0; }
    edges.forEach(function (e) {
      if (!(e.ohms > 0) || e.a === e.b) return;
      var g = 1 / e.ohms;
      var ia = idx[e.a], ib = idx[e.b];
      if (ia >= 0) { A[ia][ia] += g; if (ib >= 0) A[ia][ib] -= g; else B[ia] += g * volts[e.b]; }
      if (ib >= 0) { A[ib][ib] += g; if (ia >= 0) A[ib][ia] -= g; else B[ib] += g * volts[e.a]; }
    });
    // Gaussian elimination with partial pivot
    for (i = 0; i < n; i++) {
      var piv = i, max = Math.abs(A[i][i]);
      for (j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > max) { max = Math.abs(A[j][i]); piv = j; }
      if (max < 1e-12) continue; // floating node stays null
      if (piv !== i) { var t = A[i]; A[i] = A[piv]; A[piv] = t; var tb = B[i]; B[i] = B[piv]; B[piv] = tb; }
      for (j = i + 1; j < n; j++) {
        var f = A[j][i] / A[i][i]; if (!f) continue;
        for (var k = i; k < n; k++) A[j][k] -= f * A[i][k];
        B[j] -= f * B[i];
      }
    }
    var x = new Array(n).fill(null);
    for (i = n - 1; i >= 0; i--) {
      if (Math.abs(A[i][i]) < 1e-12) { x[i] = null; continue; }
      var s = B[i], floating = false;
      for (j = i + 1; j < n; j++) {
        if (Math.abs(A[i][j]) > 1e-15) { if (x[j] == null) floating = true; else s -= A[i][j] * x[j]; }
      }
      x[i] = floating ? null : s / A[i][i]; // coupled to a floating island -> stays floating
    }
    for (i = 0; i < nCount; i++) if (idx[i] >= 0) volts[i] = x[idx[i]];
    return { volts: volts, short: false };
  }

  /* ---- 4-state digital logic (0/1/X/Z) ---- */
  var LOGIC_X = 'X', LOGIC_Z = 'Z';
  function logicValue(v) {
    if (v === 0 || v === false || v === '0') return 0;
    if (v === 1 || v === true || v === '1') return 1;
    if (v === 'Z' || v === 'z' || v === 3) return 'Z';
    return 'X';
  }
  function logicNot(a) { a = logicValue(a); return a === 0 ? 1 : a === 1 ? 0 : 'X'; }
  function logicAnd(a, b) { a = logicValue(a); b = logicValue(b); if (a === 0 || b === 0) return 0; if (a === 1 && b === 1) return 1; return 'X'; }
  function logicOr(a, b) { a = logicValue(a); b = logicValue(b); if (a === 1 || b === 1) return 1; if (a === 0 && b === 0) return 0; return 'X'; }
  function logicXor(a, b) { a = logicValue(a); b = logicValue(b); if ((a === 0 || a === 1) && (b === 0 || b === 1)) return (a ^ b); return 'X'; }
  function logicNand(a, b) { return logicNot(logicAnd(a, b)); }
  function logicNor(a, b) { return logicNot(logicOr(a, b)); }
  function logicXnor(a, b) { return logicNot(logicXor(a, b)); }
  function resolveWiredLogic(drivers) { // multiple drivers on one net: Z = no drive, 0+1 = contention
    var has0 = false, has1 = false, hasX = false;
    (drivers || []).forEach(function (d) { d = logicValue(d); if (d === 0) has0 = true; else if (d === 1) has1 = true; else if (d === 'X') hasX = true; });
    if (has0 && has1) return { value: 'X', contention: true };
    if (hasX) return { value: 'X', contention: false };
    if (has1) return { value: 1, contention: false };
    if (has0) return { value: 0, contention: false };
    return { value: 'Z', contention: false };
  }
  function checkSetupHold(dataChangeSec, clockEdgeSec, setupSec, holdSec) {
    var setupSlack = clockEdgeSec - dataChangeSec - setupSec;
    var holdSlack = dataChangeSec - clockEdgeSec - holdSec;
    var violation = null;
    if (dataChangeSec <= clockEdgeSec) { if (setupSlack < 0) violation = 'setup'; }
    else if (holdSlack < 0) violation = 'hold';
    return { ok: !violation, setupSlack: setupSlack, holdSlack: holdSlack, violation: violation };
  }
  /* ---- end 4-state digital logic ---- */

  return {
    E24: E24, E12: E12, E6: E6, mantissaValues: mantissaValues,
    fmtOhms: fmtOhms, fmtFarad: fmtFarad, fmtHenry: fmtHenry, slugify: slugify,
    logSliderValue: logSliderValue, logSliderPos: logSliderPos,
    ohmLaw: ohmLaw, voltageDivider: voltageDivider, ledResistor: ledResistor, nearestE24: nearestE24,
    rcTau: rcTau, rcChargeAt: rcChargeAt, capEnergy: capEnergy,
    adcVoltage: adcVoltage, voltageToAdc: voltageToAdc, mapRange: mapRange, clamp: clamp,
    ic555Astable: ic555Astable, ic555Monostable: ic555Monostable,
    thermistorC: thermistorC, ultrasonicCm: ultrasonicCm, ultrasonicUs: ultrasonicUs, ldrOhms: ldrOhms,
    opAmpSolve: opAmpSolve, lm393Sink: lm393Sink, tl431Target: tl431Target, datasheetStatus: datasheetStatus,
    BAND_COLORS: BAND_COLORS, resistorColorBands: resistorColorBands, ceramicCode: ceramicCode,
    BB_COL_Y: BB_COL_Y, BB_RAIL_Y: BB_RAIL_Y, BB_W: BB_W, BB_H: BB_H, BB_SIZES: BB_SIZES, bbSizeFor: bbSizeFor,
    bbParseHole: bbParseHole, bbStripKey: bbStripKey, bbHolePos: bbHolePos, bbLegacyPin: bbLegacyPin, bbAllHoles: bbAllHoles, bbNearestHole: bbNearestHole,
    solveNodal: solveNodal, setNodalWasmSolver: setNodalWasmSolver,
    logicValue: logicValue, logicNot: logicNot, logicAnd: logicAnd, logicOr: logicOr, logicXor: logicXor,
    logicNand: logicNand, logicNor: logicNor, logicXnor: logicXnor, resolveWiredLogic: resolveWiredLogic,
    checkSetupHold: checkSetupHold, LOGIC_X: LOGIC_X, LOGIC_Z: LOGIC_Z,
    PIN_TAG_COLORS: PIN_TAG_COLORS, pinTagOf: pinTagOf, pinColorOf: pinColorOf
  };
});
