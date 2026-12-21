/* Schemarick Studio simulation core (CK extraction): state-parameterised buildNets/solvePass/
   sketchApi/tickInner moved verbatim from Studio.jsx so Node tests can drive the real sim.
   UMD root-first (browser: window globals set by logic.js/data.js/sketch.js; Node: require).
   Studio.jsx keeps rendering/camera/wiring and delegates tick() here via hooks. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SchemarickStudioSim = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  var L = root.SchemarickLogic;
  var D = root.SCHEMARICK_DATA;
  var SK = root.SchemarickSketch;
  if (!L && typeof module !== 'undefined' && module.exports) { try { L = require('./core/logic.js'); } catch (e) {} }
  if (!D && typeof module !== 'undefined' && module.exports) { try { D = require('./core/data.js'); } catch (e) {} }
  if (!SK && typeof module !== 'undefined' && module.exports) { try { SK = require('./sketch.js'); } catch (e) {} }
  if (!L || !D || !SK) throw new Error('studio-sim: logic/data/sketch must load first');
  var bySlug = root.__SCHEMARICK_BY_SLUG || new Map(D.generateCatalog().map(function (c) { return [c.slug, c]; }));

  /* Per-board pin-role map (mirrors Studio.jsx) */
  var ROLES = {
    'arduino-uno': { a0: 'A0', a1: 'A1', d2: 'D2', d5: 'D5', d6: 'D6', d7: 'D7', d8: 'D8', d9: 'D9', d10: 'D10', d11: 'D11', d13: 'D13', sda: 'A4', scl: 'A5', sck: 'D13', miso: 'D12', mosi: 'D11', ss: 'D10' },
    'arduino-nano': { a0: 'A0', a1: 'A1', d2: 'D2', d3: 'D3', d5: 'D5', d6: 'D6', d9: 'D9', d10: 'D10', d11: 'D11', d13: 'D13', sda: 'A4', scl: 'A5', sck: 'D13', miso: 'D12', mosi: 'D11', ss: 'D10' },
    'arduino-nano-every': { a0: 'A0', a1: 'A1', d2: 'D2', d3: 'D3', d5: 'D5', d6: 'D6', d9: 'D9', d10: 'D10', d11: 'D11', d13: 'D13', sda: 'A4', scl: 'A5', sck: 'D13', miso: 'D12', mosi: 'D11', ss: 'D10' },
    'esp32-devkit': { a0: 'GPIO36', a1: 'GPIO39', a2: 'GPIO34', a3: 'GPIO35', a4: 'GPIO32', a5: 'GPIO33', d2: 'GPIO4', d5: 'GPIO18', d6: 'GPIO19', d7: 'GPIO21', d8: 'GPIO22', d9: 'GPIO23', d10: 'GPIO13', d11: 'GPIO14', d13: 'GPIO2', sda: 'GPIO21', scl: 'GPIO22', sck: 'GPIO18', miso: 'GPIO19', mosi: 'GPIO23', ss: 'GPIO5' },
    'nodemcu-esp8266': { a0: 'A0', d2: 'D2', d5: 'D5', d6: 'D6', d7: 'D7', d8: 'D8', d13: 'D4', sda: 'D2', scl: 'D1', sck: 'D5', miso: 'D6', mosi: 'D7', ss: 'D8' },
    'pi-pico': { a0: 'GP26', a1: 'GP27', a2: 'GP28', d2: 'GP0', d5: 'GP14', d6: 'GP15', d7: 'GP16', sda: 'GP4', scl: 'GP5', sck: 'GP18', miso: 'GP16', mosi: 'GP19', ss: 'GP17' },
    'pi-pico-w': { a0: 'GP26', a1: 'GP27', a2: 'GP28', d2: 'GP0', d5: 'GP14', d6: 'GP15', d7: 'GP16', sda: 'GP4', scl: 'GP5', sck: 'GP18', miso: 'GP16', mosi: 'GP19', ss: 'GP17' },
    'pi-pico-2': { a0: 'GP26', a1: 'GP27', a2: 'GP28', d2: 'GP0', d5: 'GP14', d6: 'GP15', d7: 'GP16', sda: 'GP4', scl: 'GP5', sck: 'GP18', miso: 'GP16', mosi: 'GP19', ss: 'GP17' },
    'pi-pico-2-w': { a0: 'GP26', a1: 'GP27', a2: 'GP28', d2: 'GP0', d5: 'GP14', d6: 'GP15', d7: 'GP16', sda: 'GP4', scl: 'GP5', sck: 'GP18', miso: 'GP16', mosi: 'GP19', ss: 'GP17' },
    'arduino-uno-r4-wifi': { a0: 'A0', a1: 'A1', d2: 'D2', d5: 'D5', d6: 'D6', d7: 'D7', d8: 'D8', d9: 'D9', d10: 'D10', d11: 'D11', d13: 'D13', sda: 'A4', scl: 'A5', sck: 'D13', miso: 'D12', mosi: 'D11', ss: 'D10' },
    'arduino-uno-r4-minima': { a0: 'A0', a1: 'A1', d2: 'D2', d5: 'D5', d6: 'D6', d7: 'D7', d8: 'D8', d9: 'D9', d10: 'D10', d11: 'D11', d13: 'D13', sda: 'A4', scl: 'A5', sck: 'D13', miso: 'D12', mosi: 'D11', ss: 'D10' },
    'arduino-mega-2560': { a0: 'A0', a1: 'A1', d2: 'D2', d3: 'D3', d4: 'D4', d5: 'D5', d6: 'D6', d7: 'D7', d8: 'D8', d9: 'D9', d10: 'D10', d11: 'D11', d12: 'D12', d13: 'D13', sda: 'SDA', scl: 'SCL', sck: 'D52', miso: 'D50', mosi: 'D51', ss: 'D53' },
    'teensy-40': { a0: '14', a1: '15', d13: '13', sda: '18', scl: '17', sck: '13', miso: '12', mosi: '11', ss: '10' },
    'stm32-bluepill': { a0: 'PA0', a1: 'PB1', a2: 'PA2', a3: 'PA3', a4: 'PA4', a5: 'PA5', d13: 'PC13', sda: 'PB7', scl: 'PB6', sck: 'PA5', miso: 'PA6', mosi: 'PA7', ss: 'PA4' },
    'esp32-s3-devkitc': { a0: 'GPIO1', a1: 'GPIO2', a2: 'GPIO3', a3: 'GPIO4', a4: 'GPIO5', a5: 'GPIO6', d2: 'GPIO21', d5: 'GPIO18', d6: 'GPIO17', d7: 'GPIO16', d8: 'GPIO15', d9: 'GPIO42', d10: 'GPIO38', d11: 'GPIO37', d13: 'GPIO13', sda: 'GPIO8', scl: 'GPIO9' }, // S3 ADC1 = GPIO1-10 (was classic-ESP32 GPIO36/34)
    'bbc-microbit': { a0: 'P0', a1: 'P1', a2: 'P2', d2: 'P2', d5: 'P5', d6: 'P6', d7: 'P7', d8: 'P8', d9: 'P9', d10: 'P10', d11: 'P11', d13: 'P13', sda: 'P19', scl: 'P20' },
    'esp32-c3-supermini': { a0: 'GPIO0', a1: 'GPIO1', a2: 'GPIO2', a3: 'GPIO3', d2: 'GPIO2', d5: 'GPIO5', d6: 'GPIO6', d7: 'GPIO7', d8: 'GPIO8', d10: 'GPIO10', sda: 'GPIO8', scl: 'GPIO9' },
    'seeed-xiao-esp32c3': { a0: 'D0', a1: 'D1', a2: 'D2', a3: 'D3', a4: 'D4', a5: 'D5', sda: 'SDA', scl: 'SCL' },
    'seeed-wio-terminal': { sda: 'SDA', scl: 'SCL' },
    'adafruit-feather-esp32': { sda: 'SDA', scl: 'SCL', sck: 'SCK', miso: 'MISO', mosi: 'MOSI' },
    'waveshare-rp2040-zero': { sda: 'GP4', scl: 'GP5', sck: 'GP18', miso: 'GP16', mosi: 'GP19', ss: 'GP17' },
    'adafruit-metro-m4': { sda: 'SDA', scl: 'SCL' },
    'arduino-leonardo': { sda: 'SDA', scl: 'SCL' },
    'seeed-xiao-rp2040': { a0: 'D0', a1: 'D1', a2: 'D2', a3: 'D3', d2: 'D2', d5: 'D5', d6: 'D6', d7: 'D7', d8: 'D8', d9: 'D9', sda: 'SDA', scl: 'SCL' },
    'esp32-cam': { a0: 'GPIO14', d2: 'GPIO2', d13: 'GPIO13', sda: 'GPIO21' },
    'esp-01': { d1: 'TXD', d0: 'RXD', d2: 'GPIO2' }
  };
  var ROLE_RAIL = { 'esp32-devkit': 3.3, 'nodemcu-esp8266': 3.3, 'pi-pico': 3.3, 'pi-pico-w': 3.3, 'pi-pico-2': 3.3, 'pi-pico-2-w': 3.3, 'teensy-40': 3.3, 'stm32-bluepill': 3.3, 'esp32-s3-devkitc': 3.3, 'bbc-microbit': 3.3, 'esp32-c3-supermini': 3.3, 'seeed-xiao-rp2040': 3.3, 'esp32-cam': 3.3, 'esp-01': 3.3, 'seeed-xiao-esp32c3': 3.3, 'seeed-wio-terminal': 3.3, 'adafruit-feather-esp32': 3.3, 'waveshare-rp2040-zero': 3.3, 'adafruit-metro-m4': 3.3 };
  var MOTOR_DRIVERS = { // hoisted evalMotorDriver maps (was per-call literals + closures)
    'l298n-module': { vs: '12V', rows: [['OUT1', 'IN1', 'ENA'], ['OUT2', 'IN2', 'ENA'], ['OUT3', 'IN3', 'ENB'], ['OUT4', 'IN4', 'ENB']] },
    'tb6612fng': { vs: 'VM', stby: 'STBY', rows: [['AO1', 'AIN1', 'PWMA'], ['AO2', 'AIN2', 'PWMA'], ['BO1', 'BIN1', 'PWMB'], ['BO2', 'BIN2', 'PWMB']] },
    'l293d': { vs: '8', rows: [['3', '2', '1'], ['6', '7', '1'], ['11', '10', '9'], ['14', '15', '9']] }
  };
  var SHIFT595_QPINS = ['1', '2', '3', '4', '5', '6', '7', '15'];

  var _defCache = new Map();
  function compDef(slug) {
    var hit = _defCache.get(slug);
    if (hit) return hit;
    var c = bySlug.get(slug); if (!c) return null;
    var pins0 = c.pins || [];
    var pinIds0 = pins0.map(function (p) { return p.id; });
    var pinIdSet0 = new Set(pinIds0);
    var relayChans0 = [];
    for (var rk = 1; rk <= 4; rk++) if (pinIdSet0.has('IN' + rk)) relayChans0.push(rk);
    var def = { c: c, w: (c.sim && c.sim.w) || 140, h: (c.sim && c.sim.h) || 90, pins: pins0, pinIds: pinIds0, pinIdSet: pinIdSet0, relayChans: relayChans0, roleCache: new Map() };
    _defCache.set(slug, def);
    return def;
  }
  function createState() {
    return { instances: [], wires: [], selected: null, selWire: null, pendingPin: null, running: false, simMs: 0, serial: [], plot: [], counter: 0, autoscroll: true, timer: null, code: '', codeTitle: '', warnings: [], presetId: '', short: false, nets: null, _topoVer: 0, _netsVer: -1, mouseXY: null, cam: { x: 0, y: 0, k: 1 }, snap: true, sketchError: '', loadWarnings: [], _prevPinVolts: null, _runner: null, _runnerSrc: undefined, _execLine: 0, _serBuf: '', _serDirty: false, _sketchErrShown: false, _sketchT0: 0, sketchStopped: false, _sketchCtx: null, _loadSig: null };
  }
  function findInst(st, id) { return st.instances.find(function (i) { return i.id === id; }); }
  function isBreadboardSlug(s) { return typeof s === 'string' && s.indexOf('breadboard-') === 0; }
  function instByK(st, k) { return st.instances.find(function (i) { return i.k === k; }) || null; }
  function rolePin(inst, role) {
    var def0 = compDef(inst.slug);
    if (!def0) return null;
    var cache = def0.roleCache; // per-slug memo (was regex + 2x pins.map per call, hundreds/tick)
    if (cache.has(role)) return cache.get(role);
    var coreSlug = (def0.c && def0.c.familySlug) || inst.slug;
    var result = null;
    // Native-numbered boards (ESP32/Pico): digitalWrite(N) means GPIO N / GP N directly —
    // resolve before ROLES so NodeMCU-style D-label maps cannot misroute ESP32/Pico sketches.
    // (C3 excluded: Arduino numbering there is D-labels via ROLES.)
    var dm = /^d(\d+)$/.exec(role);
    if (dm && coreSlug !== 'esp32-c3-supermini') {
      var g0 = 'GPIO' + dm[1], g1 = 'GP' + dm[1];
      if (def0.pinIdSet.has(g0)) result = g0;
      else if (def0.pinIdSet.has(g1)) result = g1;
    }
    if (!result) {
      var m = ROLES[inst.slug] || ROLES[coreSlug];
      // Existence check: generated variants inherit template ROLES via familySlug, but their own pin
      // lists differ (Wio/micro:bit/S3/C3 variants) — a ROLES hit that isn't a real pin must fall through.
      if (m && m[role] && def0.pinIdSet.has(m[role])) result = m[role];
    }
    if (!result) {
      // Fallback for boards without an explicit map (incl. generated variants): match pin ids directly.
      var nn = String(role).slice(1);
      var cands = role[0] === 'a' ? ['A' + nn, 'GPIO' + nn, 'GP' + (26 + (+nn || 0)), 'P' + nn] : ['D' + nn, 'GPIO' + nn, 'GP' + nn, 'P' + nn, '' + nn];
      for (var ci = 0; ci < cands.length; ci++) if (def0.pinIdSet.has(cands[ci])) { result = cands[ci]; break; }
    }
    cache.set(role, result);
    return result;
  }
  function logLine(st, line, hooks) {
    st.serial.push('[' + (st.simMs / 1000).toFixed(1) + 's] ' + line);
    if (st.serial.length > 300) st.serial.shift();
    st._serDirty = true; // coalesced: joined + painted once per tick in flushSerial (was join+layout per line)
  }
  function flushSerial(st, hooks) {
    if (!st._serDirty) return;
    st._serDirty = false; // clear before callback (re-entrancy)
    if (hooks && hooks.onLog) hooks.onLog(st.serial.join('\n'));
  }
  function voltsOf(st, k, pin) {
    var inst = instByK(st, k);
    if (!inst || !st.nets) return null;
    var ni = st.nets.netOf(inst.id, pin);
    return ni >= 0 ? st.nets.list[ni].volts : null;
  }

function newInstance(st, slug, x, y, params, k, rot) {
    const def = compDef(slug);
    if (!def) return null;
    st.counter += 1;
    const p = {};
    const simParams = (def.c.sim && def.c.sim.params) || {};
    Object.keys(simParams).forEach((key) => { p[key] = simParams[key]; });
    if (def.c.params) Object.keys(def.c.params).forEach((key) => { p[key] = def.c.params[key]; }); // variant identity BEFORE control defaults (audit P1-6)
    (def.c.sim.controls || []).forEach((ctl) => { if (p[ctl.id] == null) p[ctl.id] = ctl.def; });
    if (params) Object.keys(params).forEach((key) => { p[key] = params[key]; });
    if (p.ohms != null && def.c.sim && def.c.sim.behavior === 'potentiometer') { if (!params || params.totalOhms == null || params.totalOhms === 10000) p.totalOhms = p.ohms; delete p.ohms; } // heal pre-fix ohms-keyed pot saves into canonical totalOhms (genuine slider drags respected)
    const inst = { id: 'i' + st.counter, k: k || ('part' + st.counter), slug, x, y, rot: [0, 90, 180, 270].includes(rot) ? rot : 0, params: p, state: {} };
    st.instances.push(inst); invalidateTopology(st);
    return inst;
  }

function invalidateTopology(st) { st._topoVer = (st._topoVer || 0) + 1; } // bump at every wire/instance topology funnel (Studio.jsx + newInstance)
function buildNets(st) {
  if (st.nets && st._netsVer === (st._topoVer || 0)) return st.nets; // cached: topology unchanged since last build
  const nets = buildNetsFresh(st);
  st.nets = nets; st._netsVer = st._topoVer || 0;
  return nets;
}
function buildNetsFresh(st) {
    const parent = new Map();
    function find(x) { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; }
    function ensure(x) { if (!parent.has(x)) parent.set(x, x); }
    st.instances.forEach((inst) => compDef(inst.slug).pins.forEach((p) => ensure(inst.id + ':' + p.id)));
    // BV P0-2: strip nets are created lazily in the wire loop below (134 dead nets/board otherwise).
    st.wires.forEach((w) => {
      if (!w.a.inst || !w.b.inst || !findInst(st, w.a.inst) || !findInst(st, w.b.inst)) return; // free-floating endpoint (part deleted, wire left as-is): electrically absent — NEVER union dangling wires through a shared phantom key
      ensure(w.a.inst + ':' + w.a.pin); ensure(w.b.inst + ':' + w.b.pin);
      parent.set(find(w.a.inst + ':' + w.a.pin), find(w.b.inst + ':' + w.b.pin));
      [w.a, w.b].forEach((ep) => {
        const inst2 = findInst(st, ep.inst);
        if (inst2 && isBreadboardSlug(inst2.slug)) {
          const bbRows = L.bbSizeFor(inst2.slug).rows;
          const parsed = L.bbParseHole(ep.pin, bbRows) || (L.bbLegacyPin(ep.pin) ? L.bbParseHole(L.bbLegacyPin(ep.pin), bbRows) : null);
          if (parsed) { ensure(ep.inst + ':@' + parsed.strip); parent.set(find(ep.inst + ':' + ep.pin), find(ep.inst + ':@' + parsed.strip)); }
        }
      });
    });
    // Wire-to-wire joins: loose (free) ends become synthetic nodes keyed by their exact world
    // coords. Two loose ends at the same point join; a loose end landing exactly on another
    // wire's waypoint joins that wire. Synthetic keys are stripped from the final pin lists
    // below (pinIdx/netOf only ever resolve real inst:pin keys).
    const freeKey = (ep) => 'free:' + Math.round(ep.x || 0) + ',' + Math.round(ep.y || 0);
    const epNode = (ep) => (!ep.inst || !findInst(st, ep.inst)) ? freeKey(ep) : ep.inst + ':' + ep.pin;
    const wpNode = new Map(); // waypoint coord -> endpoint node of a wire passing through it
    st.wires.forEach((w) => {
      const aFree = !w.a.inst || !findInst(st, w.a.inst), bFree = !w.b.inst || !findInst(st, w.b.inst);
      if (aFree || bFree) { const ka = epNode(w.a), kb = epNode(w.b); ensure(ka); ensure(kb); parent.set(find(ka), find(kb)); }
      if (w.waypoints) w.waypoints.forEach((p) => { const c = Math.round(p[0]) + ',' + Math.round(p[1]); if (!wpNode.has(c)) wpNode.set(c, epNode(w.a)); });
    });
    st.wires.forEach((w) => {
      [w.a, w.b].forEach((ep) => {
        if (ep.inst && findInst(st, ep.inst)) return;
        const tk = wpNode.get(Math.round(ep.x || 0) + ',' + Math.round(ep.y || 0));
        if (tk) { ensure(tk); const fk = freeKey(ep); ensure(fk); parent.set(find(fk), find(tk)); }
      });
    });
    const nets = new Map();
    parent.forEach((v, key) => { if (key.startsWith('free:')) return; const r = find(key); if (!nets.has(r)) nets.set(r, []); nets.get(r).push(key); });
    const pinIdx = new Map(); const list = [];
    nets.forEach((pins) => { const idx = list.length; pins.forEach((k) => pinIdx.set(k, idx)); list.push({ pins, volts: null }); });
    function netOf(instId, pin) { const v = pinIdx.get(instId + ':' + pin); return v === undefined ? -1 : v; } // flat map: one concat + one get (was union-find walk per lookup)
    return { list, netOf, pinIdx };
  }
  function solvePass(st, fixedByNet, extraEdges) {
    const nets = st.nets;
    const fixed = new Map(Object.keys(fixedByNet).map((k) => [+k, fixedByNet[k]]));
    const edges = [];
    st.instances.forEach((inst) => {
      const def = compDef(inst.slug), beh = def.c.sim && def.c.sim.behavior;
      function E(pinA, pinB, ohms) { const a = nets.netOf(inst.id, pinA), b = nets.netOf(inst.id, pinB); if (a >= 0 && b >= 0 && a !== b && ohms > 0) edges.push({ a, b, ohms }); }
      if (beh === 'resistor') E(def.pins[0] && def.pins[0].id, def.pins[1] && def.pins[1].id, Math.max(1, inst.params.ohms || 220));
    else if (beh === 'inductor') E(def.pins[0] && def.pins[0].id, def.pins[1] && def.pins[1].id, Math.max(0.05, inst.params.dcrOhms != null ? inst.params.dcrOhms : 0.5)); // DC steady state = DCR (no transient model)
      else if (beh === 'potentiometer') { const tot = inst.params.totalOhms ?? inst.params.ohms ?? 10000, w = (inst.params.wiper != null ? inst.params.wiper : 50) / 100; E('1', '2', Math.max(1, (1 - w) * tot)); E('2', '3', Math.max(1, w * tot)); } // wiper 0% is truly 0 (was ||50)
      else if (beh === 'ldr') E('1', '2', L.clamp(L.ldrOhms(inst.params.lux || 300), 50, 1e7));
      else if (beh === 'thermistor') { const tk = (inst.params.tempC || 25) + 273.15; const rr2 = (inst.params.r0 || 10000) * Math.exp((inst.params.beta || 3950) * (1 / tk - 1 / 298.15)); E('1', '2', Math.max(10, rr2)); }
      else if (beh === 'led') { if (def.pins.some((p) => p.id === 'R')) { E('C', 'R', 240); E('C', 'G', 240); E('C', 'B', 240); } else E('A', 'K', 240); } // RGB: common pin C to each die
      else if (beh === 'button') { const isNc = inst.params.contactMode === 'NC' || inst.params.nc > 0.5; const closed = isNc ? !(inst.params.pressed > 0.5) : (inst.params.pressed > 0.5); if (closed) { E('A1', 'B1', 1); E('A2', 'B2', 1); } } // Supports NO (default) and NC contact modes
      else if (beh === 'diode') E('A', 'K', 120);
      else if (beh === 'sensor-analog' && (def.c.familySlug === 'flex-2p2' || inst.slug === 'flex-2p2')) E('1', '2', Math.max(100, 10000 * (1 + (inst.params.bendDeg || 0) / 90 * 5))); // BQ P0-3: flex is a resistor
      else if (beh === 'controller' && inst._pinModes) {
        // BQ P0-2: INPUT_PULLUP as a 35 kΩ edge to the board rail net — read in phase 1, never a short.
        const railPin = def.pins.find((p) => p.id === '5V' || p.id === 'VBUS' || p.id === '3V3');
        const gndPin2 = def.pins.find((p) => /^GND/.test(p.id));
        if (railPin || gndPin2) Object.keys(inst._pinModes).forEach((pn) => {
          const mode2 = inst._pinModes[pn];
          if (mode2 !== 2 && mode2 !== 3) return;
          const n2 = +pn;
          const role = n2 >= 14 && n2 <= 19 ? 'a' + (n2 - 14) : 'd' + n2;
          const rp = rolePin(inst, role);
          if (rp && mode2 === 2 && railPin) E(rp, railPin.id, 35000);
          if (rp && mode2 === 3 && gndPin2) E(rp, gndPin2.id, 35000); // INPUT_PULLDOWN (ESP32)
        });
      }
    });
    (extraEdges || []).forEach((e) => { if (e.a >= 0 && e.b >= 0 && e.a !== e.b && e.ohms > 0 && isFinite(e.ohms)) edges.push(e); });
    const sol = L.solveNodal(nets.list.length, edges, fixed);
    nets.list.forEach((net, i) => { net.volts = sol.volts[i]; });
    return sol;
  }
  function pushPlotSample(st, value) {
    if (typeof value !== 'number' || !isFinite(value)) return false; // 0196: NaN/Infinity never reach the scope plotter
    st.plot.push(value);
    if (st.plot.length > 140) st.plot.shift();
    return true;
  }
  function sketchApi(st, inst, hooks) {
    function roleOf(pinNum) { const nn = Math.round(+pinNum || 0); return nn >= 14 && nn <= 19 ? 'a' + (nn - 14) : 'd' + nn; }
    function ctx() { return st._sketchCtx; }
    function writePin(pinNum, volts) { (inst._sketchOut = inst._sketchOut || {})[Math.round(+pinNum || 0)] = volts; const c = ctx(); if (!c) return; const r = rolePin(inst, roleOf(pinNum)); if (r) c.setFixed2(inst.id, r, volts); spiCsEdge(Math.round(+pinNum || 0), volts); }
    // CS falling edge (tracked at latch-write time, so multiple transactions within one tick each reset
    // their frame state — the per-tick phase-1 detector in evalSpiFrameReset cannot see intra-tick edges).
    function spiCsEdge(pinNum, volts) {
      const ssP = rolePin(inst, 'ss'); if (!ssP || rolePin(inst, roleOf(pinNum)) !== ssP) return;
      if (volts > 1.0) { inst._ssHigh = true; return; }
      if (inst._ssHigh) { inst._ssHigh = false; const hit = findSpiDevice(); if (hit && !hit.dead) { const s = spiState(hit.dev); s.nbytes = 0; s.phase = 'seek'; s.outBits = []; s.outIdx = 0; } }
    }
    function readVolts(pinNum) { const c = ctx(); if (!c) return null; const r = rolePin(inst, roleOf(pinNum)); return r ? c.netVolts(inst.id, r) : null; }
    // DS18B20 parasitic power: VDD unwired, chip powered from the DQ line through its internal capacitor.
    // Requires a real pull-up rail on DQ (>=2.8V solved) with the master wired on DQ and GND actually
    // returned (both nets shared with another instance) — no pull-up, no power.
    function dsParasitic(dev) {
      const c = ctx(); if (!c || !st.nets) return false;
      const eff = compDef(dev.slug).c.familySlug || dev.slug;
      if (eff !== 'ds18b20' && eff !== 'ds18b20-waterproof') return false;
      const vddNow = c.netVolts(dev.id, 'VDD');
      if (vddNow != null && vddNow > 1.8) return false; // normal power path handles it
      const dqV = c.netVolts(dev.id, 'DQ');
      if (dqV == null || dqV < 2.8) return false;
      const distinctN = (ni) => { if (ni < 0) return false; const ss4 = new Set(); st.nets.list[ni].pins.forEach((pp) => ss4.add(String(pp).split(':')[0])); return ss4.size > 1; };
      return distinctN(st.nets.netOf(dev.id, 'DQ')) && distinctN(st.nets.netOf(dev.id, 'GND'));
    }
    function dhtVal(pinNum, key) {
      const c = ctx(); if (!c) return NaN;
      const rp = rolePin(inst, roleOf(pinNum));
      const sen = st.instances.find((i) => compDef(i.slug).c.sim.behavior === 'sensor-env' && rp && ['DAT', 'SDA', 'DQ', 'SO', 'SDO'].some((dp) => st.nets.netOf(i.id, dp) >= 0 && st.nets.netOf(i.id, dp) === st.nets.netOf(inst.id, rp))); // DHT DAT, I2C SDA, DS18B20 DQ, MAX31855 SO, MAX31865 SDO
      if (!sen) return NaN;
      const pwSen = ['VDD', 'VCC', 'VIN', '5V', '3V3'].some((ppId) => compDef(sen.slug).pins.some((pp) => pp.id === ppId) && (c.netVolts(sen.id, ppId) || 0) > 1.8) || dsParasitic(sen);
      if (!pwSen) return NaN; // unpowered sensor reads nothing (was: slider value regardless of wiring/power)
      const v = sen.params[key];
      return v == null ? NaN : v;
    }
    // I2C bus devices (v1: INA219/MPU6050/ADS1115 raw-Wire register reads; net+address+power matched like dhtVal)
    function findBusDevice(addr) {
      const c = ctx(); if (!c || !st.nets) return null;
      const sdaP = rolePin(inst, 'sda'), sclP = rolePin(inst, 'scl');
      if (!sdaP || !sclP) return null;
      const sdaNet = st.nets.netOf(inst.id, sdaP), sclNet = st.nets.netOf(inst.id, sclP);
      if (sdaNet < 0 || sclNet < 0) return null;
      for (const i of st.instances) {
        const eff = compDef(i.slug).c.familySlug || i.slug;
        let devAddr = null;
        if (eff === 'ina219') devAddr = 0x40;
        else if (eff === 'ads1115') devAddr = 0x48;
        else if (eff === 'mpu6050') { const ad0 = c.netVolts(i.id, 'AD0'); devAddr = (ad0 != null && ad0 > 1.8) ? 0x69 : 0x68; }
        else if (eff === 'pcf8574-expander') devAddr = 0x20; // module A-jumpers default (no strap pins on the backpack)
        else if (eff === 'mcp23017') { const bb3 = (pp) => { const vv = c.netVolts(i.id, pp); return vv != null && vv > 1.8 ? 1 : 0; }; devAddr = 0x20 | (bb3('A2') << 2) | (bb3('A1') << 1) | bb3('A0'); }
        else if (eff === 'pca9685') devAddr = 0x40;
        else if (eff === 'ds3231') devAddr = 0x68;
        else if (eff === '24c02') { const bb4 = (pp) => { const vv = c.netVolts(i.id, pp); return vv != null && vv > 1.8 ? 1 : 0; }; devAddr = 0x50 | (bb4('3') << 2) | (bb4('2') << 1) | bb4('1'); } // DIP8 straps: pin1=A0 pin2=A1 pin3=A2
        else if (eff === 'bme280' || eff === 'bmp280') devAddr = 0x76; // module SDO grounded (0x77 with SDO high not modeled: module has no strap pin)
        else continue;
        if (devAddr !== addr) continue;
        if (st.nets.netOf(i.id, 'SDA') !== sdaNet || st.nets.netOf(i.id, 'SCL') !== sclNet) continue;
        const pw = ['VDD', 'VCC', 'VIN', '5V', '3V3'].some((ppId) => compDef(i.slug).pins.some((pp) => pp.id === ppId) && (c.netVolts(i.id, ppId) || 0) > 1.8) || (eff === '24c02' && (c.netVolts(i.id, '8') || 0) > 1.8); // 24C02 VCC is DIP pin 8
        if (!pw) continue;
        return { dev: i, kind: eff };
      }
      return null;
    }
    function devState(dev, kind) {
      dev.state = dev.state || {};
      if (!dev.state._i2c) dev.state._i2c =
        kind === 'ina219' ? { ptr: 0, config: 0x399F, cal: 0 } :
        kind === 'mpu6050' ? { ptr: 0, regs: { 0x6B: 0x40 } } :
        kind === 'pcf8574-expander' ? { latch: 0xFF } :
        kind === 'mcp23017' ? { ptr: 0, regs: { 0x00: 0xFF, 0x01: 0xFF } } : // IODIRA/B power-on = inputs
        kind === 'pca9685' ? { ptr: 0, regs: { 0x00: 0x11 } } : // MODE1 power-on SLEEP|AI-off
        kind === 'ds3231' ? { ptr: 0, regs: {}, snap: Math.floor(Date.UTC(2026, 0, 1) / 1000), t0: 0 } :
        kind === 'bme280' || kind === 'bmp280' ? { ptr: 0, regs: {} } :
        kind === '24c02' ? { ptr: 0, mem: new Array(256).fill(0) } :
        { ptr: 0, cfg: 0x8583, lo: 0, hi: 0x7FFF };
      return dev.state._i2c;
    }
    // DS3231 BCD time helpers (epoch = UTC seconds; snap/t0 re-based on any time-register write)
    function bcd2dec(x) { x &= 255; return (x >> 4) * 10 + (x & 15); }
    function dec2bcd(x) { return ((Math.floor(x / 10) & 15) << 4) | (x % 10); }
    function dsEpochFromRegs(rg) {
      var ss = bcd2dec(rg[0] || 0), mm = bcd2dec(rg[1] || 0), hh = bcd2dec((rg[2] || 0) & 0x3F);
      var dd = bcd2dec(rg[4] || 1), mo = bcd2dec((rg[5] || 0) & 0x1F), yy = 2000 + bcd2dec(rg[6] || 0);
      var ms = Date.UTC(yy, mo - 1, dd, hh, mm, ss);
      return isFinite(ms) ? Math.floor(ms / 1000) : Math.floor(Date.UTC(2026, 0, 1) / 1000);
    }
    function dsNowEpoch(s) { return s.snap + Math.max(0, st.simMs - (s.t0 || 0)) / 1000; }
    function dsTimeBytes(s) {
      var d = new Date(dsNowEpoch(s) * 1000);
      var wd = d.getUTCDay() + 1; // 1=Sun..7=Sat (DS3231 numbering is user-defined; this matches common libs)
      return [dec2bcd(d.getUTCSeconds()), dec2bcd(d.getUTCMinutes()), dec2bcd(d.getUTCHours()), dec2bcd(wd), dec2bcd(d.getUTCDate()), dec2bcd(d.getUTCMonth() + 1), dec2bcd(d.getUTCFullYear() - 2000)];
    }
    // BME280/BMP280: real published calibration coefficients of a typical sensor. Raw ADCs are synthesized
    // by inverting the Bosch compensation (binary search on the monotonic transfer), so a library applying
    // the datasheet formulas to our registers recovers the slider temp/pressure/humidity exactly.
    var BME_CAL = { T1: 27504, T2: 26435, T3: -1000, P1: 36477, P2: -10685, P3: 3024, P4: 2855, P5: 140, P6: -7, P7: 15500, P8: -14600, P9: 6000, H1: 75, H2: 361, H3: 0, H4: 320, H5: 50, H6: 30 };
    // Compensation = Adafruit_BME280 integer algorithm (datasheet reference implementation), C truncating division via idiv.
    var idiv = (a, b) => Math.trunc(a / b);
    function bmeTfInt(adcT) {
      var c = BME_CAL;
      var v1 = Math.trunc(adcT / 8) - c.T1 * 2;
      v1 = idiv(v1 * c.T2, 2048);
      var v2 = Math.trunc(adcT / 16) - c.T1;
      v2 = idiv(idiv(v2 * v2, 4096) * c.T3, 16384);
      return v1 + v2;
    }
    function bmeTC(adcT) { var tf = bmeTfInt(adcT); return idiv(tf * 5 + 128, 256) / 100; }
    function bmePressPaInt(adcP, tf) {
      var c = BME_CAL;
      var var1 = tf - 128000;
      var var2 = var1 * var1 * c.P6;
      var2 = var2 + ((var1 * c.P5) * 131072);
      var2 = var2 + (c.P4 * 34359738368);
      var1 = idiv(var1 * var1 * c.P3, 256) + (var1 * c.P2 * 4096);
      var var3 = 140737488355328;
      var1 = idiv((var3 + var1) * c.P1, 8589934592);
      if (!var1) return 0;
      var var4 = 1048576 - adcP;
      var4 = idiv(((var4 * 2147483648) - var2) * 3125, var1);
      var1 = idiv(c.P9 * idiv(var4, 8192) * idiv(var4, 8192), 33554432);
      var2 = idiv(c.P8 * var4, 524288);
      var4 = idiv(var4 + var1 + var2, 256) + (c.P7 * 16);
      return var4 / 256;
    }
    function bmeHumInt(adcH, tf) {
      var c = BME_CAL;
      var var1 = tf - 76800;
      var var2 = adcH * 16384;
      var var5 = idiv(((var2 - (c.H4 * 1048576) - (c.H5 * var1)) + 16384), 32768);
      var2 = idiv(var1 * c.H6, 1024);
      var var3 = idiv(var1 * c.H3, 2048);
      var var4 = idiv(var2 * (var3 + 32768), 1024) + 2097152;
      var2 = idiv((var4 * c.H2) + 8192, 16384);
      var3 = var5 * var2;
      var4 = idiv(idiv(var3, 32768) * idiv(var3, 32768), 128);
      var5 = var3 - idiv(var4 * c.H1, 16);
      var5 = var5 < 0 ? 0 : var5;
      var5 = var5 > 419430400 ? 419430400 : var5;
      return idiv(var5, 4096) / 1024;
    }
    function invertMonotonic(fn, target, max, decreasing, loBound) {
      var lo = loBound || 0, hi = max, best = lo, bd = Infinity;
      for (var it = 0; it < 30; it++) { var mid = (lo + hi) >> 1; var v = fn(mid); var dd = Math.abs(v - target); if (dd < bd) { bd = dd; best = mid; } if (decreasing ? v > target : v < target) lo = mid + 1; else hi = mid - 1; }
      return best;
    }
    function bmeRawAdcs(dev, kind) {
      var adcT = invertMonotonic(function (a) { return bmeTC(a); }, +dev.params.tempC || 21.5, 1048575, false);
      var tf = bmeTfInt(adcT);
      var adcP = invertMonotonic(function (a) { return bmePressPaInt(a, tf); }, (+dev.params.pressureHPa || 1013.2) * 100, 1048575, true, 200000);
      var adcH = kind === 'bmp280' ? 0 : invertMonotonic(function (a) { return bmeHumInt(a, tf); }, +dev.params.humidity || 0, 65535, false);
      return { t: adcT, p: adcP, h: adcH };
    }
    function bmeCalByte(r) {
      var c = BME_CAL;
      function le16(v, hi) { return (v >> (hi ? 8 : 0)) & 255; }
      switch (r) {
        case 0x88: return le16(c.T1); case 0x89: return le16(c.T1, 1);
        case 0x8A: return le16(c.T2); case 0x8B: return le16(c.T2, 1);
        case 0x8C: return le16(c.T3); case 0x8D: return le16(c.T3, 1);
        case 0x8E: return le16(c.P1); case 0x8F: return le16(c.P1, 1);
        case 0x90: return le16(c.P2); case 0x91: return le16(c.P2, 1);
        case 0x92: return le16(c.P3); case 0x93: return le16(c.P3, 1);
        case 0x94: return le16(c.P4); case 0x95: return le16(c.P4, 1);
        case 0x96: return le16(c.P5); case 0x97: return le16(c.P5, 1);
        case 0x98: return le16(c.P6); case 0x99: return le16(c.P6, 1);
        case 0x9A: return le16(c.P7); case 0x9B: return le16(c.P7, 1);
        case 0x9C: return le16(c.P8); case 0x9D: return le16(c.P8, 1);
        case 0x9E: return le16(c.P9); case 0x9F: return le16(c.P9, 1);
        case 0xA1: return c.H1 & 255;
        case 0xE1: return le16(c.H2); case 0xE2: return le16(c.H2, 1);
        case 0xE3: return c.H3 & 255;
        case 0xE4: return (c.H4 >> 4) & 255;
        case 0xE5: return ((c.H5 & 15) << 4) | (c.H4 & 15);
        case 0xE6: return (c.H5 >> 4) & 255;
        case 0xE7: return c.H6 & 255;
      }
      return null;
    }
    function be16(v) { v &= 0xffff; return [(v >> 8) & 255, v & 255]; }
    function i2cWriteDev(addr, bytes) {
      const txt = (bytes || []).filter((b) => b >= 32 && b < 127).map((b) => String.fromCharCode(b)).join('');
      if (txt && addr >= 0x20 && addr <= 0x3f) setDisp([txt]); // legacy LCD/OLED text path
      const hit = findBusDevice(addr); if (!hit) return 2;
      const s = devState(hit.dev, hit.kind), bs = bytes || [];
      if (!bs.length) return 0;
      if (hit.kind === 'mpu6050') { s.ptr = bs[0] & 255; for (let i = 1; i < bs.length; i++) s.regs[(s.ptr++) & 255] = bs[i] & 255; }
      else if (hit.kind === 'pcf8574-expander') { s.latch = bs[0] & 255; } // no register pointer: the byte IS the output latch
      else if (hit.kind === '24c02') {
        s.ptr = bs[0] & 255;
        for (let i = 1; i < bs.length; i++) { s.mem[s.ptr] = bs[i] & 255; s.ptr = (s.ptr & 0xF8) | ((s.ptr + 1) & 7); } // 8-byte page write wraps inside the page
        hit.dev.state._eepromWrites = (hit.dev.state._eepromWrites || 0) + Math.max(0, bs.length - 1);
      }
      else if (hit.kind === 'mcp23017') { s.ptr = bs[0] & 255; for (let i = 1; i < bs.length; i++) { s.regs[s.ptr] = bs[i] & 255; s.ptr = (s.ptr + 1) & 31; } }
      else if (hit.kind === 'pca9685') { s.ptr = bs[0] & 255; const incP = (s.regs[0x00] & 0x20) !== 0; for (let i = 1; i < bs.length; i++) { s.regs[s.ptr] = bs[i] & 255; if (incP) s.ptr = (s.ptr + 1) & 255; } }
      else if (hit.kind === 'ds3231') {
        s.ptr = bs[0] & 255; let touched = false;
        for (let i = 1; i < bs.length; i++) { s.regs[s.ptr] = bs[i] & 255; if (s.ptr <= 6) touched = true; s.ptr = s.ptr >= 0x12 ? 0 : s.ptr + 1; }
        if (touched) { s.snap = dsEpochFromRegs(s.regs); s.t0 = st.simMs; }
      }
      else if (hit.kind === 'bme280' || hit.kind === 'bmp280') {
        s.ptr = bs[0] & 255;
        for (let i = 1; i < bs.length; i++) { s.regs[s.ptr] = bs[i] & 255; s.ptr = (s.ptr + 1) & 255; }
        if (s.regs[0xE0] === 0xB6) s.regs = {}; // soft reset clears config regs (calibration is fuse-trim, unaffected)
      }
      else {
        s.ptr = bs[0] & 255;
        if (bs.length >= 3) { const v = ((bs[1] & 255) << 8) | (bs[2] & 255); if (hit.kind === 'ina219') { if (s.ptr === 0) s.config = v; else if (s.ptr === 5) s.cal = v; } else { if (s.ptr === 1) s.cfg = v; else if (s.ptr === 2) s.lo = v; else if (s.ptr === 3) s.hi = v; } }
      }
      return 0;
    }
    function i2cReadDev(addr, n) {
      const hit = findBusDevice(addr); if (!hit || !(n > 0)) return [];
      n = Math.min(32, n | 0);
      const dev = hit.dev, s = devState(dev, hit.kind), out = [];
      if (hit.kind === 'ina219') {
        const curLSB = s.cal ? 0.04096 / (s.cal * 0.1) : 0.001;
        const busV = +dev.params.busV || 0, loadA = +dev.params.loadA || 0;
        const pgFull = [40, 80, 160, 320][Math.min(3, (s.config >> 11) & 7)];
        const cl16 = (v) => Math.max(-32768, Math.min(32767, Math.round(v)));
        const regs = { 0: s.config, 1: Math.max(-pgFull * 100, Math.min(pgFull * 100, cl16(loadA * 10000))), 2: (Math.max(0, Math.min(6500, Math.round(busV / 0.004))) << 3) | 0x2, 3: Math.max(0, Math.min(65535, Math.round(busV * loadA / (20 * curLSB)))), 4: cl16(loadA / curLSB), 5: s.cal, 0xFE: 0x5449 };
        const bb = be16(regs[s.ptr] != null ? regs[s.ptr] : 0); for (let i = 0; i < n; i++) out.push(i < 2 ? bb[i] : 0);
      } else if (hit.kind === 'mpu6050') {
        const aFS = [2, 4, 8, 16][(s.regs[0x1C] >> 3) & 3], gFS = [250, 500, 1000, 2000][(s.regs[0x1B] >> 3) & 3];
        const rad = (+dev.params.tiltDeg || 0) * Math.PI / 180, spin = +dev.params.spinDps || 0;
        const blk = [].concat(be16(Math.round(Math.sin(rad) * 32768 / aFS)), be16(0), be16(Math.round(Math.cos(rad) * 32768 / aFS)), be16(Math.round((24 - 36.53) * 340)), be16(0), be16(0), be16(Math.round(spin * 32768 / gFS)));
        for (let i = 0; i < n; i++) { const r = (s.ptr + i) & 255; out.push(r >= 0x3B && r <= 0x48 ? blk[r - 0x3B] : (r === 0x75 ? 0x68 : (s.regs[r] || 0))); }
        s.ptr = (s.ptr + n) & 255;
      } else if (hit.kind === 'pcf8574-expander') {
        // quasi-bidirectional read: latch-0 pins are sunk hard (read 0); latch-1 pins are weak-high, read the external drive
        const cx = ctx(); let bv = 0;
        for (let i = 0; i < 8; i++) { const pinV = cx ? cx.netVolts(dev.id, 'P' + i) : null; bv |= (((s.latch >> i) & 1) && pinV != null && pinV > 1.8 ? 1 : 0) << i; }
        for (let i = 0; i < n; i++) out.push(bv);
      } else if (hit.kind === 'mcp23017') {
        const cx2 = ctx();
        const gpioByte = (bank) => { const iodir = s.regs[bank ? 0x01 : 0x00] ?? 255, olat = s.regs[bank ? 0x15 : 0x14] || 0; let bv = 0; for (let i = 0; i < 8; i++) { const pinV = cx2 ? cx2.netVolts(dev.id, (bank ? 'GPB' : 'GPA') + i) : null; bv |= (((iodir >> i) & 1) ? (pinV != null && pinV > 1.8 ? 1 : 0) : (olat >> i) & 1) << i; } return bv; };
        for (let i = 0; i < n; i++) { const r = s.ptr; out.push(r === 0x12 ? gpioByte(0) : r === 0x13 ? gpioByte(1) : (s.regs[r] || 0)); s.ptr = (s.ptr + 1) & 31; }
      } else if (hit.kind === 'pca9685') {
        const incR = (s.regs[0x00] & 0x20) !== 0;
        for (let i = 0; i < n; i++) { out.push(s.regs[s.ptr] || 0); if (incR) s.ptr = (s.ptr + 1) & 255; }
      } else if (hit.kind === 'ds3231') {
        const tb = dsTimeBytes(s);
        const tv = Math.round((+dev.params.tempC || 25) * 64);
        for (let i = 0; i < n; i++) { const r = s.ptr; out.push(r <= 6 ? tb[r] : r === 0x0F ? 0x00 : r === 0x11 ? (Math.floor(tv / 4) & 255) : r === 0x12 ? ((tv & 3) << 6) : (s.regs[r] || 0)); s.ptr = r >= 0x12 ? 0 : r + 1; }
      } else if (hit.kind === '24c02') {
        for (let i = 0; i < n; i++) { out.push(s.mem[s.ptr] & 255); s.ptr = (s.ptr + 1) & 255; }
      } else if (hit.kind === 'bme280' || hit.kind === 'bmp280') {
        const adcs = bmeRawAdcs(dev, hit.kind);
        const regByte = (r) => {
          if (r === 0xD0) return hit.kind === 'bmp280' ? 0x58 : 0x60;
          if (r >= 0xF7 && r <= 0xFE) {
            if (hit.kind === 'bmp280' && r >= 0xFD) return 0;
            if (r === 0xF7) return (adcs.p >> 12) & 255;
            if (r === 0xF8) return (adcs.p >> 4) & 255;
            if (r === 0xF9) return (adcs.p << 4) & 255;
            if (r === 0xFA) return (adcs.t >> 12) & 255;
            if (r === 0xFB) return (adcs.t >> 4) & 255;
            if (r === 0xFC) return (adcs.t << 4) & 255;
            if (r === 0xFD) return (adcs.h >> 8) & 255;
            return adcs.h & 255;
          }
          if (r === 0xF3) return 0;
          const cb = bmeCalByte(r); if (cb != null) return cb;
          return s.regs[r] || 0;
        };
        for (let i = 0; i < n; i++) { out.push(regByte(s.ptr) & 255); s.ptr = (s.ptr + 1) & 255; }
      } else {
        const c2 = ctx();
        const chan = (cn) => { const w = c2 ? c2.netVolts(dev.id, 'A' + cn) : null; return w != null ? w : (cn === 0 ? (+dev.params.inputV || 0) : 0); };
        const mux = (s.cfg >> 12) & 7, FS = [6.144, 4.096, 2.048, 1.024, 0.512, 0.256, 0.256, 0.256][(s.cfg >> 9) & 7];
        let vin; if (mux >= 4) vin = chan(mux - 4); else { const pr = [[0, 1], [0, 3], [1, 3], [2, 3]][mux]; vin = chan(pr[0]) - chan(pr[1]); }
        const raw = Math.max(-32768, Math.min(32767, Math.round(vin / (FS / 32768))));
        const bb2 = be16([raw, s.cfg | 0x8000, s.lo, s.hi][s.ptr] || 0); for (let i = 0; i < n; i++) out.push(i < 2 ? bb2[i] : 0);
      }
      return out;
    }
    // SPI slaves (MAX31855 thermocouple / MCP3008 ADC / MAX31865 PT100): matched on SCK+MISO nets
    // (+MOSI/CS when the controller exposes those role pins), power-gated like the I2C bus. CS level
    // is read from the device CS net each transfer: high = deselected (frame resets, MISO floats 0xFF),
    // low or unwired = selected (tying CS to GND is the standard single-slave hookup).
    function findSpiDevice() {
      const c = ctx(); if (!c || !st.nets) return null;
      const sckP = rolePin(inst, 'sck'), misoP = rolePin(inst, 'miso'), mosiP = rolePin(inst, 'mosi'), ssP = rolePin(inst, 'ss');
      if (!sckP || !misoP) return null;
      const sckN = st.nets.netOf(inst.id, sckP), misoN = st.nets.netOf(inst.id, misoP);
      const mosiN = mosiP ? st.nets.netOf(inst.id, mosiP) : -1;
      const ssN2 = ssP ? st.nets.netOf(inst.id, ssP) : -1;
      if (sckN < 0 || misoN < 0) return null;
      for (const i of st.instances) {
        const eff = compDef(i.slug).c.familySlug || i.slug;
        let kind = null, csPin = 'CS', sckPin, misoPin, mosiPin = null;
        if (eff === 'max31855') { kind = eff; sckPin = 'SCK'; misoPin = 'SO'; }
        else if (eff === 'mcp3008-adc') { kind = eff; sckPin = 'CLK'; misoPin = 'DOUT'; mosiPin = 'DIN'; }
        else if (eff === 'max31865-pt100') { kind = eff; sckPin = 'SCLK'; misoPin = 'SDO'; mosiPin = 'SDI'; }
        else if (eff === 'rfid-rc522') { kind = eff; csPin = 'SDA'; sckPin = 'SCK'; misoPin = 'MISO'; mosiPin = 'MOSI'; } // module labels SS as SDA
        else continue;
        if (st.nets.netOf(i.id, sckPin) !== sckN || st.nets.netOf(i.id, misoPin) !== misoN) continue;
        if (mosiPin && mosiN >= 0 && st.nets.netOf(i.id, mosiPin) !== mosiN) continue;
        if (ssN2 >= 0 && st.nets.netOf(i.id, csPin) !== ssN2) continue;
        const pw = ['VDD', 'VCC', 'VIN', '5V', '3V3'].some((ppId) => {
          if (!compDef(i.slug).pins.some((pp) => pp.id === ppId)) return false;
          if (ppId === '5V' || ppId === '3V3') { const ni2 = st.nets.netOf(i.id, ppId); if (ni2 < 0 || st.nets.list[ni2].pins.length <= 1) return false; } // auto-fixed ids: require actual wiring
          return (c.netVolts(i.id, ppId) || 0) > 1.8;
        });
        if (!pw) return { dev: i, kind, csPin, dead: true, ssPinId: ssP || null }; // bus-matched but unpowered: MISO floats high (0xFF), distinct from no-slave echo below
        return { dev: i, kind, csPin, ssPinId: ssP || null };
      }
      return null;
    }
    function spiState(dev) { dev.state = dev.state || {}; if (!dev.state._spi) dev.state._spi = { nbytes: 0, phase: 'seek', sgl: 1, ch: 0, chLeft: 0, outBits: [], outIdx: 0, regs: { 0x00: 0x0C }, regsPtr: 0 }; return dev.state._spi; }
    function spiTransfer(b) {
      const hit = findSpiDevice(); if (!hit) return b & 255; // no slave on the bus: echo (stub contract CK8 relies on; MOSI-only displays write through it)
      if (hit.dead) return 0xFF;
      const dev = hit.dev, s = spiState(dev), c = ctx();
      let csV = c ? c.netVolts(dev.id, hit.csPin) : null;
      // Same-tick CS: the controlling sketch's latched outputs this tick override the solved volts
      // (otherwise CS toggles inside one setup()/loop iteration would be invisible until next tick).
      if (hit.ssPinId && inst._sketchOut) { for (const kk2 in inst._sketchOut) { if (rolePin(inst, roleOf(+kk2)) === hit.ssPinId) { csV = inst._sketchOut[kk2]; break; } } }
      const selected = csV == null || csV < 1.0;
      if (!selected) { s.nbytes = 0; s.phase = 'seek'; s.outBits = []; s.outIdx = 0; return 0xFF; }
      b &= 255;
      if (hit.kind === 'max31855') {
        // 32-bit frame: D31..D18 thermocouple (0.25C/LSB signed), D16 fault, D15..D4 internal (0.0625C/LSB)
        const tc14 = Math.max(-8192, Math.min(8191, Math.round((+dev.params.tempC || 24) * 4))) & 0x3FFF;
        const int12 = 400 & 0xFFF; // internal junction 25.0C
        const frame = [(tc14 >> 6) & 255, ((tc14 & 63) << 2), (int12 >> 4) & 255, ((int12 & 15) << 4)];
        const resp = s.nbytes < 4 ? frame[s.nbytes] : 0xFF;
        s.nbytes = (s.nbytes + 1) % 4;
        return resp;
      }
      if (hit.kind === 'max31865-pt100') {
        let resp;
        if (s.nbytes === 0) { s.regsPtr = b; resp = 0xFF; }
        else if (s.regsPtr & 0x80) { s.regs[s.regsPtr & 0x7F] = b; resp = 0xFF; }
        else {
          const r = s.regsPtr & 0x7F;
          if (r === 0x01 || r === 0x02) {
            const T = +dev.params.tempC || 25;
            const R = 100 * (1 + 0.00385 * T - 5.775e-7 * T * (T - 100)); // Callendar-Van Dyke PT100
            const code = Math.max(0, Math.min(32767, Math.round(R / 430 * 32768)));
            const v16 = code << 1;
            resp = r === 0x01 ? (v16 >> 8) & 255 : v16 & 255;
          } else resp = s.regs[r] ?? 0;
        }
        const wasAddr = s.nbytes === 0;
        s.nbytes++;
        if (!wasAddr) s.regsPtr = (s.regsPtr & 0x80) ? (0x80 | (((s.regsPtr & 0x7F) + 1) & 127)) : ((s.regsPtr + 1) & 127); // pointer advances after DATA bytes, not the address byte
        return resp & 255;
      }
      if (hit.kind === 'rfid-rc522') {
        // MFRC522 SPI framing: byte0 = address ((addr<<1) | R/W<<7), then data bytes; address
        // auto-increments except FIFODataReg (0x09). RST low holds the chip in reset (MISO 0xFF).
        const R = s.rc522 || (s.rc522 = { regs: {}, fifo: [], halted: false });
        let rstV = c ? c.netVolts(dev.id, 'RST') : null;
        if (rstV == null || rstV >= 1.0) { // same-tick latch override (sketch drove RST this tick; solved volts lag)
          if (inst._sketchOut) { const rstNi = st.nets.netOf(dev.id, 'RST'); for (const kk3 in inst._sketchOut) { const rp3 = rolePin(inst, roleOf(+kk3)); if (rp3 && st.nets.netOf(inst.id, rp3) === rstNi) { rstV = inst._sketchOut[kk3]; break; } } }
        }
        if (rstV != null && rstV < 1.0) return 0xFF;
        if (s.nbytes === 0) { s.rcAddr = (b >> 1) & 0x3F; s.rcRd = (b & 0x80) !== 0; s.nbytes = 1; return 0; }
        s.nbytes++;
        const a = s.rcAddr;
        if (s.rcRd) {
          let v;
          if (a === 0x37) v = 0x91; // VersionReg
          else if (a === 0x0A) v = R.fifo.length & 127; // FIFOLevelReg
          else if (a === 0x09) v = R.fifo.length ? R.fifo.shift() : 0;
          else v = R.regs[a] || 0;
          if (a !== 0x09) s.rcAddr = (a + 1) & 0x3F;
          return v & 255;
        }
        rc522Write(R, dev, a, b);
        if (a !== 0x09) s.rcAddr = (a + 1) & 0x3F;
        return 0;
      }
      // MCP3008 bit stream: seek start bit, SGL/DIFF, D2..D0, then null + B9..B0 on MISO
      let respB = 0;
      for (let k = 7; k >= 0; k--) {
        const bit = (b >> k) & 1;
        let mbit = 0;
        if (s.phase === 'seek') { if (bit) s.phase = 'sgl'; }
        else if (s.phase === 'sgl') { s.sgl = bit; s.phase = 'ch'; s.chLeft = 3; s.ch = 0; }
        else if (s.phase === 'ch') {
          s.ch = (s.ch << 1) | bit;
          if (--s.chLeft <= 0) {
            const vrefV = (() => { const vr = c ? c.netVolts(dev.id, 'VREF') : null; const vd = c ? c.netVolts(dev.id, 'VDD') : null; return vr != null && vr > 0.5 ? vr : vd != null && vd > 0.5 ? vd : 5; })();
            let vin = null;
            if (s.sgl) vin = c ? c.netVolts(dev.id, 'CH' + s.ch) : null;
            else { const base = s.ch & 6, vp = c ? c.netVolts(dev.id, 'CH' + base) : null, vn = c ? c.netVolts(dev.id, 'CH' + (base + 1)) : null; vin = vp != null && vn != null ? vp - vn : null; }
            const code = vin == null ? 0 : Math.max(0, Math.min(1023, Math.round(vin / vrefV * 1023)));
            s.outBits = [0]; for (let kk = 9; kk >= 0; kk--) s.outBits.push((code >> kk) & 1);
            s.outIdx = 0; s.phase = 'out';
            dev.state.ch = s.ch; dev.state.code = code;
          }
        } else if (s.phase === 'out') { mbit = s.outIdx < s.outBits.length ? s.outBits[s.outIdx++] : 0; }
        respB = (respB << 1) | mbit;
      }
      s.nbytes++;
      return respB;
    }
    function spiTransfer16(v) { const hi = spiTransfer((+v >> 8) & 255); const lo = spiTransfer(+v & 255); return ((hi & 255) << 8) | (lo & 255); }
    // MFRC522 register writes + transceive card engine (REQA/WAKEUP -> ATQA, anticollision select -> UID+SAK,
    // HALT parks the card until WAKEUP). Antenna must be on (TxControlReg bits1:0) and a card presented.
    function rc522Write(R, dev, a, v) {
      if (a === 0x09) { if (R.fifo.length < 64) R.fifo.push(v & 255); return; }
      if (a === 0x0A && (v & 0x80)) { R.fifo = []; return; } // FlushFIFO
      R.regs[a] = v & 255;
      if (a === 0x01) {
        if (v === 0x0F) { R.regs = {}; R.fifo = []; R.halted = false; dev.state.rc522card = null; return; } // soft reset
        if ((v & 0x0F) === 0x0C) { rc522Transceive(R, dev); R.regs[0x01] = 0; } // Transceive -> back to Idle
      }
    }
    function rc522Transceive(R, dev) {
      R.regs[0x04] = (R.regs[0x04] || 0) & ~0x60; // clear RxIRq/TxIRq
      const sent = R.fifo.slice();
      const antOn = (R.regs[0x14] & 3) === 3;
      const card = (+dev.params.cardPresent || 0) > 0;
      const timeout = () => { R.regs[0x04] |= 0x01; }; // TimerIRq
      const respond = (resp) => { R.fifo = resp; R.regs[0x04] |= 0x20; dev.state.rc522card = { uid: [0x04, 0xA3, 0x12, 0x5F], sak: 0x08 }; };
      if (!antOn || !card) { timeout(); return; }
      if (sent.includes(0x50)) { R.halted = true; timeout(); return; }
      if (sent.includes(0x26) || sent.includes(0x52)) {
        if (R.halted && sent.includes(0x26) && !sent.includes(0x52)) { timeout(); return; }
        R.halted = false;
        respond([0x04, 0x00]); // ATQA: MIFARE Classic
        return;
      }
      if (sent.includes(0x93)) { respond([0x04, 0xA3, 0x12, 0x5F, 0x04 ^ 0xA3 ^ 0x12 ^ 0x5F, 0x08]); return; }
      timeout();
    }
    function setDisp(lines) { st.instances.forEach((i) => { const b = compDef(i.slug).c.sim.behavior; if (b === 'oled' || b === 'lcd') { i._sketchLines = (lines || []).slice(0, 8).map(String); i.state = i.state || {}; i.state.lines = i._sketchLines; if (b === 'lcd') { i.params.line1 = i._sketchLines[0] || ''; i.params.line2 = i._sketchLines[1] || ''; i.params.line3 = i._sketchLines[2] || ''; i.params.line4 = i._sketchLines[3] || ''; } } }); }
    function setTftOps(data) { if (!data) return; st.instances.forEach((i) => { if (/tft|7735|7789|9341|gc9a01/i.test(i.slug)) { i._sketchTft = data; i.state = i.state || {}; i.state.tftOps = data; i.state.tftRev = (i.state.tftRev || 0) + 1; } }); } // sketch TFT draw calls → glass content (rev counter busts the art cache on every redraw)
    return {
      pinMode: (pin, mode) => { (inst._pinModes = inst._pinModes || {})[Math.round(+pin || 0)] = +mode || 0; },
      setDigital: (pin, v) => writePin(pin, v ? (ctx() ? ctx().rail : 5) : 0),
      setPwm: (pin, val) => writePin(pin, (ctx() ? ctx().rail : 5) * L.clamp((+val || 0) / 255, 0, 1)),
      digitalRead: (pin) => { const c = ctx(); const v = readVolts(pin); return v == null ? 0 : (v > (c ? c.rail : 5) / 2 ? 1 : 0); },
      analogRead: (pin) => {
        const c = ctx(); if (!c) return 0;
        const nn = Math.round(+pin || 0);
        const role = nn >= 14 && nn <= 19 ? 'a' + (nn - 14) : 'a' + nn; // Arduino: analogRead(0..5) reads A0..A5 too (BT-5)
        const rp = rolePin(inst, role);
        const v = rp ? c.netVolts(inst.id, rp) : null;
        if (v == null) return 0;
        return L.voltageToAdc(v, c.rail === 3.3 ? 12 : 10, c.rail);
      },
      millis: () => Math.max(0, st.simMs - (st._sketchT0 || 0)),
      tone: (pin, freq, dur) => { writePin(pin, ctx() ? ctx().rail : 5); if (+dur > 0) { st._toneOff = st._toneOff || {}; st._toneOff[Math.round(+pin || 0)] = st.simMs + (+dur); } },
      noTone: (pin) => { if (st._toneOff) delete st._toneOff[Math.round(+pin || 0)]; writePin(pin, 0); },
      serialAvailable: () => (st._serialIn || '').length,
      serialRead: () => { const q = st._serialIn || ''; if (!q.length) return -1; st._serialIn = q.slice(1); return q.charCodeAt(0); },
      serialPeek: () => { const q = st._serialIn || ''; return q.length ? q.charCodeAt(0) : -1; },
      pulseIn: (pin) => {
        const c = ctx(); if (!c) return 0;
        const rp = rolePin(inst, roleOf(pin));
        const sonar = st.instances.find((i) => compDef(i.slug).c.sim.behavior === 'sensor-distance' && rp && compDef(i.slug).pins.some((p) => st.nets.netOf(i.id, p.id) >= 0 && st.nets.netOf(i.id, p.id) === st.nets.netOf(inst.id, rp)));
        if (!sonar) return 0;
        const pwSon = ['VIN', 'VCC', 'VDD', '5V', '3V3'].some((p) => compDef(sonar.slug).pins.some((pp) => pp.id === p) && (c.netVolts(sonar.id, p) || 0) > 1.8);
        return pwSon ? Math.round(L.ultrasonicUs(sonar.params.distanceCm || 0)) : 0; // unpowered ranger = no echo (timeout 0), HC-SR04 and ToF/UART parts alike
      },
      dhtTemperature: (pin) => dhtVal(pin, 'tempC'),
      dhtHumidity: (pin) => dhtVal(pin, 'humidity'),
      log: (txt, nl) => {
        if (nl) { logLine(st, ((st._serBuf || '') + txt).replace(/\n$/, ''), hooks); st._serBuf = ''; } /* sketch println appends '\n' itself: strip one so the join('\n') paint doesn't double-space output */
        else st._serBuf = (st._serBuf || '') + txt;
      },
      serialFlush: () => { const b = (st._serBuf || '').replace(/\n$/, ''); if (b) logLine(st, b, hooks); st._serBuf = ''; },
      ledBuiltin: () => { var lbm = { 'esp32-devkit': 2, 'esp32-s3-devkitc': 2, 'esp32-c3-supermini': 8, 'seeed-xiao-rp2040': 25, 'esp32-cam': 4, 'pi-pico': 25, 'pi-pico-2': 25 }; var lbs = (compDef(inst.slug).c.familySlug) || inst.slug; return lbm[inst.slug] != null ? lbm[inst.slug] : (lbm[lbs] != null ? lbm[lbs] : 13); },
      setDisplayLines: (lines) => setDisp(lines),
      setTftOps: (data) => setTftOps(data),
      setTm1637: (data) => { if (!data) return; st.instances.forEach((i) => { if (compDef(i.slug).c.sim.behavior === 'tm1637') { i._sketchTm = data; i.state = i.state || {}; i.state.tmDigits = data.digits; i.state.tmColon = data.colon !== false; i.state.tmRev = (i.state.tmRev || 0) + 1; if (data.brightness != null) i.params.brightness = data.brightness; } }); },
      setMax7219: (data) => { if (!data) return; st.instances.forEach((i) => { const b = compDef(i.slug).c.sim.behavior; if (b === 'max7219') { i._sketchMx = data; i.state = i.state || {}; i.state.mx = data; i.state.mxRev = (i.state.mxRev || 0) + 1; if (data.intensity != null) i.params.brightness = data.intensity; } }); },
      i2cSend: (addr, bytes) => { const txt = (bytes || []).filter((b) => b >= 32 && b < 127).map((b) => String.fromCharCode(b)).join(''); if (txt && addr >= 0x20 && addr <= 0x3f) setDisp([txt]); },
      i2cWrite: i2cWriteDev, i2cRead: i2cReadDev,
      spiTransfer, spiTransfer16,
      tempC: () => { const c = ctx(); const pwOf = (i) => !c || ['VDD', 'VCC', 'VIN', '5V', '3V3'].some((ppId) => compDef(i.slug).pins.some((pp) => pp.id === ppId) && (c.netVolts(i.id, ppId) || 0) > 1.8) || dsParasitic(i); const sen = st.instances.find((i) => compDef(i.slug).c.sim.behavior === 'sensor-env' && pwOf(i)) || st.instances.find((i) => compDef(i.slug).c.sim.behavior === 'sensor-env'); return sen && sen.params.tempC != null ? sen.params.tempC : 24; }, // prefer a powered (incl. parasitic) env sensor; ambient 24 fallback only when none
      stepperStep: (steps) => { const sInst = st.instances.find((i) => compDef(i.slug).c.sim.behavior === 'stepper'); if (!sInst) return; sInst.state = sInst.state || {}; const per = /nema17/.test(sInst.slug) ? 1.8 : 360 / 2048; sInst.state.rot = (((sInst.state.rot || 0) + (+steps || 0) * per) % 360 + 360) % 360; },
      stripShow: (pixels, brightness) => { const sInst = st.instances.find((i) => compDef(i.slug).c.sim.behavior === 'ws2812' || /strip/.test(i.slug)); if (!sInst || !pixels || !pixels.length) return; const c0 = pixels[0] || { r: 255, g: 0, b: 0 }; const mx = Math.max(c0.r, c0.g, c0.b), mn = Math.min(c0.r, c0.g, c0.b), dd = mx - mn; let hh = 0; if (dd) { if (mx === c0.r) hh = ((c0.g - c0.b) / dd) % 6; else if (mx === c0.g) hh = (c0.b - c0.r) / dd + 2; else hh = (c0.r - c0.g) / dd + 4; hh *= 60; if (hh < 0) hh += 360; } sInst.params = sInst.params || {}; sInst.params.hue = Math.round(hh); if (brightness != null) sInst.params.brightness = brightness; }
    };
  }
  function tick(st, advance, hooks) {
    function logSerial(line) { logLine(st, line, hooks); }
    function paintDynamic() { if (hooks && hooks.paint) hooks.paint(); }
    if (advance !== false) st.simMs += 100;
    st.dangerInsts = []; /* per-tick danger set (shorts + overstress) — drives warn-bar tiers + smoke FX */
    const nets = buildNets(st); st.nets = nets;
    const conflicts = new Set();
    const conflictDetail = [];
    function makeSetter(map, conflictSet) {
      const cs = conflictSet || conflicts;
      const srcOf = {};
      return (instId, pin, v) => {
        if (v == null) return;
        const ni = nets.netOf(instId, pin); if (ni < 0) return;
        if (map[ni] != null && Math.abs(map[ni] - v) > 0.01) {
          cs.add(ni);
          const wantPin = instId + ':' + pin;
          if (conflictDetail.length < 8 && !conflictDetail.some((d) => d.ni === ni && d.wantPin === wantPin)) conflictDetail.push({ ni, have: map[ni], havePin: srcOf[ni] || '?', want: v, wantPin });
          return;
        } // BQ P1-5: first writer wins, never silent overwrite
        map[ni] = v; srcOf[ni] = instId + ':' + pin;
      };
    }
    function shortMessage() {
      const refOf = (key) => { const parts = String(key).split(':'); const inst = st.instances.find((i) => i.id === parts[0]); return (inst ? inst.k : parts[0]) + ':' + (parts[1] || '?'); };
      const fv = (v) => (Math.round(v * 10) / 10) + 'V';
      const parts = conflictDetail.slice(0, 2).map((d) => `${refOf(d.havePin)} (${fv(d.have)}) ↔ ${refOf(d.wantPin)} (${fv(d.want)})`);
      return '⚠ Short circuit: ' + (parts.length ? parts.join(' · ') : 'conflicting fixed voltages on one net') + (conflictDetail.length > 2 ? ` · +${conflictDetail.length - 2} more` : '') + ' — separate the supplies.';
    }
    function haltForShort(immediate) {
      nets.list.forEach((n) => { n.volts = null; });
      /* Debounce phase-1 (convergence) flicker only: phase-0 rail-seeding conflicts
         are hard shorts and warn immediately. Phase-1 conflicts can flicker for a
         single tick during solver convergence (nets still null that tick, sim
         recovers next tick) — only warn when they persist 2+ consecutive ticks.
         NOTE: never stop the sketch runner here — latching sketchStopped killed
         sketches permanently (CK2 regression). */
      st._shortRun = (st._shortRun || 0) + 1;
      const dangIds = new Set(); conflictDetail.forEach((d) => { dangIds.add(String(d.havePin).split(':')[0]); dangIds.add(String(d.wantPin).split(':')[0]); });
      st.dangerInsts = [...dangIds];
      st.instances.forEach((ii) => { ii.state.danger = dangIds.has(ii.id); });
      st.warnings = (immediate || st._shortRun >= 2) ? [shortMessage()] : [];
      flushSerial(st, hooks); paintDynamic();
    }
    let fixed = {};
    const setFixed = makeSetter(fixed);
    st.instances.forEach((inst) => {
      const def = compDef(inst.slug), beh = def.c.sim.behavior;
      def.pins.forEach((p) => {
        if (p.id === '5V' || p.id === 'VBUS') setFixed(inst.id, p.id, 5);
        else if (p.id === '3V3' || p.id === '3V') setFixed(inst.id, p.id, 3.3); // Feather/micro:bit label the 3.3V rail pad '3V'
        else if (p.type === 'power' && (p.id === 'GND' || p.id === 'GND2')) setFixed(inst.id, p.id, 0);
      });
      if (beh === 'controller') inst._rail = ROLE_RAIL[inst.slug] || ROLE_RAIL[def.c.familySlug] || 5; // generated board-* variants take their core's rail (3.3V boards ran at 5V)
      if (beh === 'battery') { const pct = L.clamp(inst.params.chargePct != null ? inst.params.chargePct : 80, 0, 100); const vLo = inst.params.vNom != null ? inst.params.vNom * 0.82 : 3.0; const vHi = inst.params.vMax != null ? inst.params.vMax : vLo + 1.2; const bv = vLo + pct / 100 * (vHi - vLo); setFixed(inst.id, '+', bv); setFixed(inst.id, '-', 0); inst.state.v = +bv.toFixed(2); inst.state.pct = Math.round(pct); } // HUD renders state.v/pct — the same value injected as the rail (was hardcoded 3.0-4.2V in the pill)
      if (beh === 'sensor-motion') {
        // BQ P0-3: unpowered PIR/SW-420 must not drive its output.
        const vccNiM = nets.netOf(inst.id, 'VCC');
        const pwr = vccNiM >= 0 && fixed[vccNiM] != null && fixed[vccNiM] > 1.8;
        if (pwr) { const mv = (inst.params.motion != null ? inst.params.motion : (inst.params.vibration || 0)) > 0.5 ? 3.3 : 0; setFixed(inst.id, 'OUT', mv); setFixed(inst.id, 'DO', mv); setFixed(inst.id, 'AO', mv); }
      }
      if (beh === 'sensor-hall') {
        // A3144 Hall switch (had NO driver — output floated): open-collector, ACTIVE-LOW on a south pole
        // (field <= ~-100 G operate point, ~-50 G release). Bare chip = OUT; KY-024 module = DO/AO.
        const vccNiH = nets.netOf(inst.id, 'VCC');
        const railH = vccNiH >= 0 ? fixed[vccNiH] : null;
        if (railH != null && railH > 1.8) {
          const fg = inst.params.fieldGauss != null ? inst.params.fieldGauss : 0;
          const south = fg <= -100;
          const hv = south ? 0 : railH;
          setFixed(inst.id, 'OUT', hv); setFixed(inst.id, 'DO', hv); setFixed(inst.id, 'AO', hv);
        }
      }
    });
    // sensor analog outputs need final rails (two-phase, audit P1-7); BQ P0-3: gate on real power, pin-name aware.
    st.instances.forEach((inst) => {
      const defS = compDef(inst.slug);
      const beh = defS.c.sim.behavior;
      const fam = defS.c.familySlug || inst.slug;
      if (beh === 'sensor-analog' || beh === 'sensor-pulse-wave') {
        if (fam === 'flex-2p2') return; // resistive edge in solvePass
        const hasPin = (pid) => defS.pins.some((p) => p.id === pid);
        const vccPin = inst.slug === 'ic-mq2' ? 'P5' : inst.slug === 'ic-mics4514' ? 'C' : inst.slug === 'ic-mics6814' ? 'B' : inst.slug === 'ic-tgs2620' ? 'H1' : hasPin('VDD') ? 'VDD' : hasPin('VCC') ? 'VCC' : hasPin('VIN') ? 'VIN' : 'VCC'; // VEML7700 powers from VIN; bare MQ-2 gates on heater pin 5; MiCS-4514 on RED heater pin C; MiCS-6814 on RED common pin B; TGS2620 on heater pin 1
        const outPin = hasPin('OUT') ? 'OUT' : hasPin('SIG') ? 'SIG' : 'AO';
        const vccNi = nets.netOf(inst.id, vccPin);
        let railV = vccNi >= 0 ? fixed[vccNi] : null;
        if (railV == null && st._prevPinVolts) { const sv = st._prevPinVolts[inst.id + ':' + vccPin]; if (sv != null) railV = sv; }
        if (railV == null || railV < 1.8) { inst.state.analogOn = false; inst.state.lux = null; inst.state.gasPpm = null; return; } // unpowered → output floats
        inst.state.analogOn = true;
        if (fam === 'veml7700' || inst.slug === 'ic-tsl2591' || inst.slug === 'ic-opt3001' || inst.slug === 'ic-veml6030' || inst.slug === 'ic-tcs3771' || inst.slug === 'ic-tsl45315' || inst.slug === 'ic-tsl2561' || inst.slug === 'ic-max44009') inst.state.lux = inst.params.lux != null ? inst.params.lux : 300;
        if (/^mq-/.test(fam) || /^mq-/.test(inst.slug) || inst.slug === 'ic-mq2' || inst.slug === 'ic-mics4514' || inst.slug === 'ic-mics6814' || inst.slug === 'ic-tgs2620') inst.state.gasPpm = inst.params.gasPpm != null ? inst.params.gasPpm : 300;
        let ao = 0;
        if (fam === 'soil-capacitive') ao = railV * (1 - (inst.params.moisturePct != null ? inst.params.moisturePct : 42) / 100) * 0.9;
        else if (fam === 'fc-37-rain') ao = railV * (1 - (inst.params.rainPct != null ? inst.params.rainPct : 30) / 100) * 0.9;
        else if (fam === 'guva-s12sd-uv') ao = railV * L.clamp((inst.params.uvIndex || 3) / 11, 0, 1) * 0.9;
        else if (inst.slug === 'ic-veml6070' || inst.slug === 'ic-as7331' || inst.slug === 'ic-veml6075') ao = railV * L.clamp((inst.params.uvIndex || 0) / 11, 0, 1); // I2C UV sensors: ao/demo only (no AO pin; power-gated live state)
        else if (fam === 'ky-039-pulse') ao = railV * ((inst.params.fingerPresent || 0) > 0.5 ? 0.45 + 0.1 * Math.sin(st.simMs / 1000 * 2 * Math.PI * (inst.params.heartRateBpm || 72) / 60) : 0.5);
        else if (fam === 'vs1838b-ir-receiver') ao = railV; // IR receiver idles HIGH (no carrier burst in sim)
        else if (fam === 'acs712') ao = L.clamp(railV * 0.5 + (inst.params.currentA || 0) * 0.185, 0, railV); // ratiometric mid-rail ±185 mV/A (5 A variant)
        else if (fam === 'soil-resistive-module') ao = railV * L.clamp((inst.params.moisturePct != null ? inst.params.moisturePct : 40) / 100, 0, 1) * 0.9;
        else if (fam === 'hx711') ao = railV * L.clamp(0.5 + (inst.params.weightG || 0) / 5000 * 0.4, 0.05, 0.95);
        else ao = railV * L.clamp((inst.params.gasPpm || 300) / 10000, 0, 1);
        if (inst.slug === 'ic-mq2') setFixed(inst.id, 'P1', ao); // sensing electrode pair (1·3) output proxy
        if (inst.slug === 'ic-mics4514') setFixed(inst.id, 'B', ao); // Rs1 OX sense output proxy
        if (inst.slug === 'ic-mics6814') setFixed(inst.id, 'H', ao); // Rs2 RED sense output proxy
        if (inst.slug === 'ic-tgs2620') setFixed(inst.id, 'SP', ao); // sensor electrode (+) output proxy
        setFixed(inst.id, outPin, ao);
        if (hasPin('DT') && fam === 'hx711') setFixed(inst.id, 'DT', ao);
        if (hasPin('S')) setFixed(inst.id, 'S', ao);
        if (hasPin('DO')) setFixed(inst.id, 'DO', ao < railV * 0.5 ? railV : 0); // BQ P2-16: comparator DO follows AO threshold
      }
    });
    // Latched sketch outputs seed phase 1 so stateless drivers (motor drivers, 595) see this tick's
    // IN levels even though sketch code runs in phase 2 (setup()-latched pins would otherwise lag forever).
    st.instances.forEach((inst) => { if (inst._sketchOut) Object.keys(inst._sketchOut).forEach((pn0) => { const nn0 = +pn0; const rr0 = rolePin(inst, nn0 >= 14 && nn0 <= 19 ? 'a' + (nn0 - 14) : 'd' + nn0); if (rr0) setFixed(inst.id, rr0, inst._sketchOut[pn0]); }); });
    // Piezo knock source (was slider-dead): MINUS grounded + PLUS wired to an undriven net → PLUS carries knockPct-scaled volts, so analogRead sees the knock. Driven PLUS (MCU output) wins — no fight.
    st.instances.forEach((inst) => {
      if (compDef(inst.slug).c.sim.behavior !== 'piezo') return;
      const pnN = nets.netOf(inst.id, 'PLUS'), mnN = nets.netOf(inst.id, 'MINUS');
      if (pnN >= 0 && mnN >= 0 && pnN !== mnN && fixed[mnN] === 0 && fixed[pnN] == null) setFixed(inst.id, 'PLUS', L.clamp((inst.params.knockPct || 0) / 100, 0, 1) * 3.3);
    });
    // CH: phase-1 fixed-point for stateless drivers (555, LM7805, comparator/TL431 dyn edges) so
    // cascades (rail→7805→555→comparator) resolve the same tick. Controllers/sketch stay phase-2
    // (never re-run per round — would double-run delay segments and Serial output).
    const baseFixed = Object.assign({}, fixed);
    let p1DynEdges = [];
    let p1Fixed = Object.assign({}, fixed);
    const p1DrivenNets = new Set();
    function sameFixedMap(a, b) {
      const ka = Object.keys(a), kb = Object.keys(b);
      if (ka.length !== kb.length) return false;
      return ka.every((k) => Math.abs((a[k] || 0) - (b[k] || 0)) <= 1e-6);
    }
    let p1Converged = false; // perf (batch 30): loop's last solvePass already used the converged inputs
    if (!conflicts.size) {
      for (let round = 0; round < 3; round++) {
        solvePass(st, p1Fixed, p1DynEdges);
        const workFixed = Object.assign({}, baseFixed);
        const roundConflicts = new Set();
        const setWork = makeSetter(workFixed, roundConflicts);
        st.instances.forEach((inst) => {
          const beh = compDef(inst.slug).c.sim.behavior;
          if (beh === 'ne555') eval555(inst, setWork);
          if (inst.slug === 'lm7805') eval7805(inst, setWork);
          if (inst.slug === 'ams1117-33-module') evalAMS1117(inst, setWork);
          if (beh === 'buck') evalConverter(inst, setWork, false);
          if (beh === 'boost') evalConverter(inst, setWork, true);
          if (beh === 'atx-psu') evalATXPSU(inst, setWork);
          if (beh === 'pcf8574') evalPCF8574(inst, setWork);
          if (beh === 'io-expander') evalMCP23017(inst, setWork);
          { const effSpi = compDef(inst.slug).c.familySlug || inst.slug; if (effSpi === 'max31855' || effSpi === 'max31865-pt100' || effSpi === 'mcp3008-adc' || effSpi === 'rfid-rc522') evalSpiFrameReset(inst); }
          if (beh === 'motor') evalMotorDriver(inst, setWork);
          if (beh === 'shift') evalShift595(inst, setWork);
          if (beh === 'shift-in') evalShift165(inst, setWork);
          if (beh === 'encoder' && inst.slug === 'ky040-rotary-encoder') { const rv = netVolts(inst.id, 'VCC'); if (rv != null && rv > 1.8) { const ph = (((Math.floor(inst.params.detents || 0)) % 2) + 2) % 2 === 0; setWork(inst.id, 'CLK', ph ? rv : 0); setWork(inst.id, 'DT', ph ? 0 : rv); } }
        });
        const nd = evalDynEdges(round === 2);
        if (roundConflicts.size) { conflicts.add(Array.from(roundConflicts)[0]); break; }
        const changed = !sameFixedMap(workFixed, p1Fixed) || !sameEdges(nd, p1DynEdges);
        p1Fixed = workFixed; p1DynEdges = nd;
        if (!changed) { p1Converged = true; break; }
      }
    }
    st.short = conflicts.size > 0;
    if (st.short) { haltForShort(true); return; }
    fixed = p1Fixed;
    if (!p1Converged) solvePass(st, fixed, p1DynEdges);
    Object.keys(fixed).forEach((k) => { if (baseFixed[k] !== fixed[k]) p1DrivenNets.add(+k); });
    p1DynEdges.forEach((e) => { p1DrivenNets.add(e.a); p1DrivenNets.add(e.b); });
    const fixed2 = Object.assign({}, fixed);
    const setFixed2 = makeSetter(fixed2);
    function netVolts(instId, pin) { const ni = nets.netOf(instId, pin); return ni >= 0 ? nets.list[ni].volts : null; }
    // BQ P0-1(b): phase-2 reads that must see phase-2 drivers (555/7805/op-amp/comparator/sketch outputs)
    // use the previous tick's final solved volts — 1-tick latency, converges over ticks.
    function snapVolts(instId, pin) { const m = st._prevPinVolts; if (!m) return undefined; const k = instId + ':' + pin; return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : undefined; }
    // CH: phase-1-driven nets (555/7805/comparator/TL431) read LIVE same-tick; everything else
    // (op-amp outputs, sketch outputs) keeps snapshot-first 1-tick latency — no algebraic loop.
    function phase2Volts(instId, pin) {
      const ni = nets.netOf(instId, pin);
      if (ni >= 0 && p1DrivenNets.has(ni)) return netVolts(instId, pin);
      const sv = snapVolts(instId, pin);
      return sv !== undefined ? sv : netVolts(instId, pin);
    }
    function roleVolts(inst, role) { const pin = rolePin(inst, role); return pin ? phase2Volts(inst.id, pin) : null; }
    function setRole(inst, role, v) { const pin = rolePin(inst, role); if (pin) setFixed2(inst.id, pin, v); }
    function powered(inst, vccPin = 'VCC') { const v = netVolts(inst.id, vccPin); return v != null && v > 1.5; }
    function sensorWired(sen) {
      const dataPin = compDef(sen.slug).pins.find((p) => p.id === 'DAT' || p.id === 'SDA');
      if (!dataPin) return false;
      const dn = nets.netOf(sen.id, dataPin.id);
      return st.instances.some((ci) => compDef(ci.slug).c.sim.behavior === 'controller' && ['d2', 'sda'].some((r) => { const rp = rolePin(ci, r); return rp && nets.netOf(ci.id, rp) === dn && dn >= 0; }));
    }
    // CH: stateless phase-1 driver evaluators (hoisted; called by the fixed-point loop above and,
    // for dyn edges, again by op-amp probing via updateDyn).
    function eval555(inst, setFn) {
      const vccR = netVolts(inst.id, '8');
      const rst = netVolts(inst.id, '4');
      if (vccR == null || vccR < 3) { inst.state.freq = null; inst.state.duty = null; return; }
      const calc = L.ic555Astable(inst.params.raOhms || 1000, inst.params.rbOhms || 47000, inst.params.cFarad || 1e-5);
      inst.state.freq = calc.fHz; inst.state.duty = calc.duty;
      if (rst != null && rst < 1) { setFn(inst.id, '3', 0); return; }
      if (calc.periodS < 0.2) setFn(inst.id, '3', vccR * calc.duty);
      else { const phase = (st.simMs / 1000) % calc.periodS; setFn(inst.id, '3', phase < calc.tHigh ? vccR : 0); }
    }
    function eval7805(inst, setFn) {
      const inV = netVolts(inst.id, '1');
      if (inV != null) setFn(inst.id, '3', inV >= 7 ? 5 : Math.max(0, inV - 2));
      inst.state.outV = inV == null ? null : (inV >= 7 ? 5 : Math.max(0, inV - 2));
    }
    function evalMotorDriver(inst, setFn) {
      const cfg = MOTOR_DRIVERS[inst.slug]; if (!cfg) return;
      let vs = netVolts(inst.id, cfg.vs);
      if (cfg.stby) { const sb = netVolts(inst.id, cfg.stby); if (sb != null && sb <= 1.5) vs = null; } // floating STBY = enabled (demo)
      for (let ri = 0; ri < cfg.rows.length; ri++) {
        const row = cfg.rows[ri], enV = netVolts(inst.id, row[2]), inV = netVolts(inst.id, row[1]);
        if (vs != null && (enV == null || enV > 1.5) && inV != null && inV > 1.5) setFn(inst.id, row[0], vs); // unconnected enable = on (demo)
        else if (vs != null) setFn(inst.id, row[0], 0);
      }
      inst.state.out1V = netVolts(inst.id, cfg.rows[0][0]); inst.state.out2V = netVolts(inst.id, cfg.rows[1][0]);
    }
    function evalShift595(inst, setFn) {
      const vcc = netVolts(inst.id, '16'); const gnd = netVolts(inst.id, '8');
      if (vcc == null || vcc < 2 || gnd == null || gnd > 0.5) return;
      const pat = Math.trunc(inst.params.pattern || 0) & 255;
      for (let qi = 0; qi < 8; qi++) setFn(inst.id, SHIFT595_QPINS[qi], ((pat >> qi) & 1) ? vcc : 0); // Q0..Q7 (pin 15 = Q7)
      inst.state.pattern = pat;
    }
    function evalShift165(inst, setFn) {
      const vcc = netVolts(inst.id, '16'); const gnd = netVolts(inst.id, '8');
      if (vcc == null || vcc < 2 || gnd == null || gnd > 0.5) return;
      const pat = Math.trunc(inst.params.pattern || 0) & 255;
      setFn(inst.id, '9', ((pat >> 7) & 1) ? vcc : 0); // QH serial out = MSB of parallel pattern
      inst.state.pattern = pat;
    }
    function evalAMS1117(inst, setFn) {
      const inV = netVolts(inst.id, 'VIN');
      if (inV != null) setFn(inst.id, 'VOUT', inV >= 4.4 ? 3.3 : Math.max(0, inV - 1.1));
      inst.state.outV = inV == null ? null : (inV >= 4.4 ? 3.3 : Math.max(0, inV - 1.1));
    }
    // SPI frame state resets on the CS falling edge (hardware behavior), tracked per tick in phase 1 —
    // a transfer while CS is high is not required for the reset to happen.
    function evalSpiFrameReset(inst) {
      const s = inst.state._spi; if (!s) return;
      const csPinR = ['CS', 'SDA', 'SS'].find((pp) => compDef(inst.slug).pinIdSet.has(pp)) || 'CS'; // RC522 module labels SS as SDA
      const cs = netVolts(inst.id, csPinR);
      const hi = cs != null && cs > 1.8;
      if (inst._csHi && !hi) { s.nbytes = 0; s.phase = 'seek'; s.outBits = []; s.outIdx = 0; }
      inst._csHi = hi;
    }
    // PCF8574 quasi-bidirectional pins: latch-0 sinks hard to GND (phase-1 fixed 0); latch-1 is a weak
    // pull-up (no fixed drive — external drivers win, matching the datasheet read semantics).
    function evalPCF8574(inst, setFn) {
      const s = inst.state._i2c; if (!s) return;
      for (let i = 0; i < 8; i++) if (!((s.latch >> i) & 1)) setFn(inst.id, 'P' + i, 0);
    }
    // MCP23017 push-pull outputs drive VDD/0 from OLAT where IODIR says output. Without any bus
    // configuration yet, the patternA/B demo sliders drive the pins (pre-existing demo controls).
    function evalMCP23017(inst, setFn) {
      const s = inst.state._i2c;
      const vdd = netVolts(inst.id, 'VDD'); if (vdd == null) return;
      const driveBank = (bank, iodir, olat) => { for (let i = 0; i < 8; i++) if (!((iodir >> i) & 1)) setFn(inst.id, (bank ? 'GPB' : 'GPA') + i, ((olat >> i) & 1) ? vdd : 0); };
      if (s && s.regs) { driveBank(0, s.regs[0x00] ?? 255, s.regs[0x14] || 0); driveBank(1, s.regs[0x01] ?? 255, s.regs[0x15] || 0); }
      else { driveBank(0, 0, Math.trunc(+inst.params.patternA || 0) & 255); driveBank(1, 0, Math.trunc(+inst.params.patternB || 0) & 255); }
    }
    // Buck/boost converter modules (LM2596/XL4015/MT3608): common-negative strap — OUT- sits at the IN-
    // potential, OUT+ is driven to IN- + regulated target. Gated: unwired input floats (no drive, state
    // null), below vinMin the chip is in UVLO standby (no drive). Buck saturates at vin-dropout; boost
    // passes ~vin-0.4V through when the pot asks for less than the input (a boost cannot go below Vin).
    function evalConverter(inst, setFn, isBoost) {
      const ip = netVolts(inst.id, 'IN+'), im = netVolts(inst.id, 'IN-');
      const P = inst.params;
      if (ip == null || im == null) { inst.state.vin = null; inst.state.vout = null; inst.state.duty = null; inst.state.powered = false; return; }
      const vin = ip - im;
      inst.state.vin = +vin.toFixed(2);
      if (vin < (P.vinMin || 2)) { inst.state.vout = null; inst.state.duty = null; inst.state.powered = false; return; }
      const setV = P.voutSet != null ? P.voutSet : 5;
      let target = isBoost
        ? Math.max(L.clamp(setV, P.voutMin || 5, P.voutMax || 28), vin - 0.4)
        : L.clamp(setV, P.voutMin || 1.25, Math.min(P.voutMax || 35, vin - (P.dropout || 1.5)));
      target = Math.max(0, target);
      setFn(inst.id, 'OUT-', im);
      setFn(inst.id, 'OUT+', im + target);
      inst.state.vout = +target.toFixed(2);
      inst.state.duty = +L.clamp(isBoost ? 1 - vin / Math.max(0.01, target) : target / Math.max(0.01, vin), 0, 1).toFixed(3);
      inst.state.powered = true;
    }
    /* ATX PSU (ATX12V): the +5VSB standby domain is always live (so a PS_ON→COM jumper on this same
       instance resolves in the next fixed-point round); main rails drive only while PS_ON# reads low
       (<1V). Floating PS_ON = standby, exactly like the real internal pull-up. Rail pin ids avoid the
       phase-0 auto-fix set (5V/3V3/VBUS/GND) so unwired rails honestly float to null when off. */
    function evalATXPSU(inst, setFn) {
      setFn(inst.id, 'COM', 0);
      setFn(inst.id, '+5VSB', 5);
      const psOn = netVolts(inst.id, 'PS_ON');
      const on = psOn != null && psOn < 1.0;
      if (on) { setFn(inst.id, '+12V', 12); setFn(inst.id, '+5V', 5); setFn(inst.id, '+3V3', 3.3); setFn(inst.id, '-12V', -12); setFn(inst.id, 'PWR_OK', 5); }
      inst.state.on = on; inst.state.powered = on; inst.state.psOnV = psOn;
      inst.state.v12 = on ? 12 : null; inst.state.v5 = on ? 5 : null; inst.state.v33 = on ? 3.3 : null; inst.state.vsb = 5;
    }
    function evalDynEdges(commitState) {
      const nd = [];
      st.instances.forEach((inst2) => {
        const b2 = compDef(inst2.slug).c.sim.behavior;
        if (b2 === 'comparator') {
          const cchans = inst2.params.channels || [['3', '2', '1'], ['5', '6', '7']];
          const cgnd = inst2.params.gndPin || '4';
          cchans.forEach(([inp, inm, out]) => {
            const s = L.lm393Sink(netVolts(inst2.id, inp), netVolts(inst2.id, inm), inst2.params);
            if (s.on) { const a = nets.netOf(inst2.id, out), bb = nets.netOf(inst2.id, cgnd); if (a >= 0 && bb >= 0 && a !== bb) nd.push({ a, b: bb, ohms: s.ohms }); }
          });
        } else if (b2 === 'transistor') {
          const vb = netVolts(inst2.id, 'B'), vc = netVolts(inst2.id, 'C'), ve = netVolts(inst2.id, 'E');
          if (vb != null && vc != null && ve != null && vb - ve > 0.7) { const a = nets.netOf(inst2.id, 'C'), bb = nets.netOf(inst2.id, 'E'); if (a >= 0 && bb >= 0 && a !== bb) nd.push({ a, b: bb, ohms: 60 }); } // NPN saturation switch
          if (commitState) inst2.state.on = vb != null && ve != null && vb - ve > 0.7;
        } else if (b2 === 'shunt-regulator') {
          const tg = L.tl431Target(netVolts(inst2.id, 'REF'), netVolts(inst2.id, 'K'));
          if (commitState) inst2.state.target = tg.target;
          const vk = netVolts(inst2.id, 'K');
          const on = tg.target != null && vk != null && vk > tg.target * (inst2.state._tlOn ? 0.98 : 1);
          if (commitState) inst2.state._tlOn = on;
          if (on) { const a = nets.netOf(inst2.id, 'K'), bb = nets.netOf(inst2.id, 'A'); if (a >= 0 && bb >= 0 && a !== bb) nd.push({ a, b: bb, ohms: inst2.params.shuntOhms || 8 }); }
        } else if (b2 === 'multimeter') {
          const a = nets.netOf(inst2.id, 'VΩmA'), bb = nets.netOf(inst2.id, 'COM');
          if (a >= 0 && bb >= 0 && a !== bb) nd.push({ a, b: bb, ohms: 1e7 }); // 10 MOhm voltage-mode input resistance loads the measured node
        } else if (b2 === 'dso138') {
          const a = nets.netOf(inst2.id, 'IN'), bb = nets.netOf(inst2.id, 'GND');
          if (a >= 0 && bb >= 0 && a !== bb) nd.push({ a, b: bb, ohms: 1e6 }); // 1 MOhm scope input
        } else if (b2 === 'logic-analyzer') {
          const g = nets.netOf(inst2.id, 'GND');
          for (let i = 0; i < 8; i++) { const a = nets.netOf(inst2.id, 'D' + i); if (a >= 0 && g >= 0 && a !== g) nd.push({ a, b: g, ohms: 1e5 }); } // ~100k per-channel input to GND
        } else if (b2 === 'a4988') {
          // A4988 chopper driver: VDD logic + VMOT>=7.5V (real UVLO) + RST/SLP not asserted (active-low;
          // floating = demo-asserted, as modules tie them to VDD) + EN not high (active-low, floating = on).
          // MS1/MS2/MS3 select 1/2/4/8/16 microsteps (floating = 0 = full step, as on bare modules).
          // STEP rising edges (counted once per tick on commit calls) advance the signed step count;
          // coil currents follow sin/cos of the electrical phase and steer dyn edges between VMOT and GND2.
          const S = inst2.state;
          const vdd = netVolts(inst2.id, 'VDD'), vmot = netVolts(inst2.id, 'VMOT');
          const enV = netVolts(inst2.id, 'ENABLE'), rstV = netVolts(inst2.id, 'RESET'), slpV = netVolts(inst2.id, 'SLEEP');
          const msBit = (pid) => { const v = netVolts(inst2.id, pid); return v != null && v > 1.5 ? 1 : 0; };
          const micro = ({ 0: 1, 1: 2, 2: 4, 3: 8, 7: 16 })[msBit('MS1') + 2 * msBit('MS2') + 4 * msBit('MS3')] || 1;
          const logicOk = vdd != null && vdd > 1.8;
          const vmOk = vmot != null && vmot >= 7.5;
          const disabled = (rstV != null && rstV <= 1.5) || (slpV != null && slpV <= 1.5) || (enV != null && enV > 1.5);
          const on = logicOk && vmOk && !disabled;
          const stpV = netVolts(inst2.id, 'STEP'), hi = stpV != null && stpV > 1.5;
          if (commitState) {
            S.micro = micro; S.vdd = vdd; S.vmot = vmot; S.powered = on;
            S.vmLow = vmot != null && vmot < 7.5 && logicOk; S.disabled = logicOk && vmOk && disabled;
            if (on && inst2._a4988Tick !== st.simMs) {
              inst2._a4988Tick = st.simMs;
              if (hi && !inst2._stepHi) {
                const dirV = netVolts(inst2.id, 'DIR'), sgn = dirV != null && dirV > 1.5 ? 1 : -1;
                S.steps = (S.steps || 0) + sgn;
                const dAng = sgn * 360 / (200 * micro); // 1.8deg full step / microsteps
                S.angle = (((S.angle || 0) + dAng) % 360 + 360) % 360;
                const coilPins = ['1A', '1B', '2A', '2B'], wired = new Set();
                st.wires.forEach((w) => { [['a', 'b'], ['b', 'a']].forEach(([x, y]) => { if (w[x].inst === inst2.id && coilPins.includes(w[x].pin)) wired.add(w[y].inst); }); });
                wired.forEach((oid) => { const oi = st.instances.find((i) => i.id === oid); if (oi && compDef(oi.slug).c.sim.behavior === 'stepper' && /nema17/.test(oi.slug)) oi.state.rot = (((oi.state.rot || 0) + dAng) % 360 + 360) % 360; });
              }
            }
            inst2._stepHi = hi;
          }
          if (on) {
            const phi = (S.steps || 0) * (Math.PI / 2) / micro + Math.PI / 4;
            const iA = Math.sin(phi), iB = Math.cos(phi);
            if (commitState) { S.iA = +iA.toFixed(2); S.iB = +iB.toFixed(2); }
            const vmNi = nets.netOf(inst2.id, 'VMOT'), gNi = nets.netOf(inst2.id, 'GND2');
            const eadd = (pid, nb, ohms) => { const a = nets.netOf(inst2.id, pid); if (a >= 0 && nb >= 0 && a !== nb) nd.push({ a, b: nb, ohms }); };
            const drive = (cur, pA, pB) => { if (cur > 0.08) { eadd(pA, vmNi, L.clamp(2.5 / cur, 2, 50)); eadd(pB, gNi, L.clamp(2.5 / cur, 2, 50)); } else if (cur < -0.08) { eadd(pA, gNi, L.clamp(-2.5 / cur, 2, 50)); eadd(pB, vmNi, L.clamp(-2.5 / cur, 2, 50)); } };
            drive(iA, '1A', '1B'); drive(iB, '2A', '2B');
          }
        }
      });
      return nd;
    }
    function updateDyn() { return evalDynEdges(true); }
    st.instances.forEach((inst) => {
      const beh = compDef(inst.slug).c.sim.behavior;
      const rail = inst._rail || 5;
      if (beh === 'controller') {
        const mode = inst.params.mode || 'blink'; const t = st.simMs;
        const a0v = roleVolts(inst, 'a0');
        inst.state.a0v = a0v;
        if (mode === 'sketch') {
          st._sketchCtx = { inst, setFixed2, netVolts: (iid, pin) => phase2Volts(iid, pin), rail };
          try {
            const srcNow = inst.params.files && SK.combinedSource ? SK.combinedSource(inst.params.mainFile || 'main.ino', inst.params.files).code : (inst.params.sketchSource || ''); // multifile: inlined project files (quoted #includes)
            let createdNow = false;
            if (!st.sketchStopped && (!st._runner || st._runnerSrc !== srcNow)) {
              inst._sketchOut = {}; // new sketch: clear latched pin outputs (setup() re-writes them)
              st._runner = SK.createRunner(srcNow, sketchApi(st, inst, hooks));
              st._runner.compile(); st._runner.begin(); st._runnerSrc = srcNow; st._sketchErrShown = false;
              st._bpPaused = false; st._bpSuppress = 0;
              st._sketchT0 = st.simMs;
              st._runner.tick(advance === false ? 0 : 100); // prime IS this tick's segment (BQ P1-10: no double-run)
              createdNow = true;
            }
            // Breakpoints: freeze the runner when its suspended line is breakpointed (Studio resumes via _bpPaused=false + _bpSuppress=hitLine)
            if (!st._bpPaused && st.breakpoints && st.breakpoints.size && st._runner && st._runner.currentLine) {
              const cl = st._runner.currentLine();
              if (cl && st.breakpoints.has(cl) && st._bpSuppress !== cl) {
                st._bpPaused = true; st._bpHitLine = cl;
                if (hooks && hooks.onBreakpoint) hooks.onBreakpoint(cl);
              }
            }
            if (!st._bpPaused) {
              if (!createdNow && st._runner) st._runner.tick(advance === false ? 0 : 100);
            }
            if (st._bpSuppress && st._runner && st._runner.currentLine && st._runner.currentLine() !== st._bpSuppress) st._bpSuppress = 0;
            st._execLine = st._runner && st._runner.currentLine ? st._runner.currentLine() : 0; // execution trace: line suspended at this tick's delay boundary
            // Latch sketch pin outputs: a setup()-only digitalWrite(HIGH) must hold its level on
            // later ticks (sketch is suspended in delay() and doesn't re-write). Fresh writes this
            // tick already set fixed2; latch fills only pins not written this tick.
            if (inst._sketchOut) Object.keys(inst._sketchOut).forEach((pn0) => { const nn0 = +pn0; const rr0 = rolePin(inst, nn0 >= 14 && nn0 <= 19 ? 'a' + (nn0 - 14) : 'd' + nn0); if (rr0) setFixed2(inst.id, rr0, inst._sketchOut[pn0]); });
            if (st._toneOff) Object.keys(st._toneOff).forEach(function (pn) { if (st.simMs >= st._toneOff[pn]) { var tn = +pn; var tr = tn >= 14 && tn <= 19 ? 'a' + (tn - 14) : 'd' + tn; var trp = rolePin(inst, tr); if (trp) setFixed2(inst.id, trp, 0); delete st._toneOff[pn]; } });
            // BQ P0-2: INPUT_PULLUP is a 35 kΩ phase-1 edge (solvePass) — reads see it the same tick.
          } catch (err) {
            st._runner = null; st.sketchStopped = true; st._serBuf = ''; st._execLine = 0;
            if (!st._sketchErrShown) { st._sketchErrShown = true; logSerial('⚠ Sketch error' + (err.line ? ' (line ' + err.line + ')' : '') + ': ' + err.message); st.sketchError = (err.line ? 'Line ' + err.line + ': ' : '') + err.message; if (hooks && hooks.onSketchError) hooks.onSketchError(st.sketchError); }
          }
        } else if (mode === 'blink') { const on = (t % 1000) < 500; setRole(inst, 'd9', on ? rail : 0); setRole(inst, 'd13', on ? rail : 0); }
        else if (mode === 'traffic') {
          const cyc = t % 4700; const onRole = cyc < 2000 ? 'd11' : cyc < 2700 ? 'd10' : 'd9';
          ['d9', 'd10', 'd11'].forEach((r) => setRole(inst, r, r === onRole ? rail : 0));
        } else if (mode === 'servoFollow') {
          const deg = a0v == null ? 90 : L.mapRange(L.clamp(a0v, 0, rail), 0, rail, 0, 180);
          setRole(inst, 'd9', rail * deg / 180);
          inst.state.deg = deg;
          if (advance !== false && t % 500 === 0) logSerial('A0 ' + (a0v == null ? 'floating' : a0v.toFixed(2) + 'V') + ' → servo ' + Math.round(deg) + '°');
        } else if (mode === 'sensorLog') {
          const sensors = st.instances.filter((i) => compDef(i.slug).c.sim.behavior === 'sensor-env' && powered(i) && sensorWired(i));
          // open-drain buses idle HIGH via pull-ups: drive D2/SDA/SCL nets to rail so they don't read floating
          if (sensors.length) { setRole(inst, 'd2', rail); setRole(inst, 'sda', rail); setRole(inst, 'scl', rail); }
          sensors.forEach((sen) => {
            const p = sen.params;
            const humPart = p.humidity != null ? '  ' + Math.round(p.humidity) + ' %RH' : '';
            const humShort = p.humidity != null ? '°C ' + Math.round(p.humidity) + '%RH' : '°C';
            if (advance !== false && t % 2000 === 0) logSerial((+p.tempC).toFixed(1) + ' C' + humPart + (p.pressureHPa ? '  ' + (+p.pressureHPa).toFixed(1) + ' hPa' : ''));
            st.instances.filter((i) => compDef(i.slug).c.sim.behavior === 'oled').forEach((oled) => {
              const sdaP = rolePin(inst, 'sda'), sclP = rolePin(inst, 'scl');
              const shared = sdaP && sclP && powered(oled) && nets.netOf(oled.id, 'SDA') === nets.netOf(inst.id, sdaP) && nets.netOf(oled.id, 'SCL') === nets.netOf(inst.id, sclP);
              oled.state.lines = shared ? [(+p.tempC).toFixed(1) + humShort, p.pressureHPa ? (+p.pressureHPa).toFixed(0) + ' hPa alt ' + Math.round(44330 * (1 - Math.pow(p.pressureHPa / 1013.25, 0.1903))) + 'm' : 'I2C OK'] : ['NO I2C', 'check A4/A5 wiring'];
            });
          });
          if (!sensors.length && advance !== false && t % 2000 === 0) logSerial('(no powered/wired env sensor — check VCC/DATA/GND)');
        } else if (mode === 'ultrasonic') {
          const sonar = st.instances.find((i) => i.slug === 'hc-sr04');
          const ok = sonar && powered(sonar);
          const cm = ok ? (sonar.params.distanceCm || 85) : 999;
          if (sonar) sonar.state.cm = ok ? cm : null;
          setRole(inst, 'd5', ok && cm > 100 ? rail : 0);
          setRole(inst, 'd6', ok && cm <= 100 && cm > 50 ? rail : 0);
          setRole(inst, 'd7', ok && cm <= 50 ? rail : 0);
          const beepRate = !ok || cm > 100 ? 0 : cm > 50 ? 600 : 200;
          setRole(inst, 'd9', beepRate ? ((t % (beepRate * 2)) < beepRate ? rail : 0) : 0);
          if (advance !== false && t % 500 === 0) logSerial(ok ? ('distance ' + Math.round(cm) + ' cm → ' + (cm > 100 ? 'GREEN clear' : cm > 50 ? 'YELLOW slow-beep' : '🔴 RED fast-beep')) : 'HC-SR04 unpowered/unwired — no echo');
        } else if (mode === 'ldrDimmer') {
          const duty = a0v == null ? 0 : 1 - L.clamp(a0v / rail, 0, 1);
          setRole(inst, 'd9', rail * duty);
          if (advance !== false && t % 500 === 0) logSerial('A0 ' + (a0v == null ? 'floating' : a0v.toFixed(2) + 'V') + ' → PWM duty ' + Math.round(duty * 100) + '%');
        } else if (mode === 'burglar') {
          const d2v = roleVolts(inst, 'd2');
          const alarm = d2v != null && d2v > 1.5;
          setRole(inst, 'd9', alarm ? rail : 0);
          setRole(inst, 'd8', alarm ? rail : 0);
          if (advance !== false && inst.state._alarm !== alarm) { inst.state._alarm = alarm; logSerial(alarm ? '⚠ PIR MOTION — alarm sounding' : 'PIR clear — alarm off'); }
        } else if (mode === 'analogLog') {
          if (advance !== false && t % 500 === 0) logSerial('A0 ' + (a0v == null ? 'floating' : a0v.toFixed(2) + 'V (' + L.voltageToAdc(a0v, 10, rail) + ')'));
        }
      }
      // CH: NE555 + LM7805 now evaluate in the phase-1 fixed-point loop (eval555/eval7805 above).
    });
    // Batch 29: BSS138 level shifter — bidirectional MOSFET channels. A side reads HIGH (>50% of its
    // rail) while the other side is not already HIGH → drive the far side to its own rail. Reads use
    // phase2Volts (prev-tick snapshot for sketch outputs) so no algebraic loop in the same tick.
    st.instances.forEach((inst) => {
      if (compDef(inst.slug).c.sim.behavior !== 'level-shifter') return;
      const lvRail = netVolts(inst.id, 'LVB'), hvRail = netVolts(inst.id, 'HVB');
      for (let ch = 1; ch <= 4; ch++) {
        const lv = phase2Volts(inst.id, 'LV' + ch), hv = phase2Volts(inst.id, 'HV' + ch);
        const lvHi = lv != null && lvRail != null && lv > lvRail * 0.5;
        const hvHi = hv != null && hvRail != null && hv > hvRail * 0.5;
        // A far side sitting exactly at its own rail is either this shifter's previous drive or a
        // same-rail pull-up — reinforcing it is idempotent. Only a DIFFERENT foreign voltage blocks.
        const lvForeign = lvHi && Math.abs(lv - lvRail) > 0.01;
        const hvForeign = hvHi && Math.abs(hv - hvRail) > 0.01;
        if (lvHi && !hvForeign && hvRail != null) setFixed2(inst.id, 'HV' + ch, hvRail);
        else if (hvHi && !lvForeign && lvRail != null) setFixed2(inst.id, 'LV' + ch, lvRail);
        inst.state['lv' + ch] = lv; inst.state['hv' + ch] = hv;
      }
    });
    // --- Op-amp probing (bisection over solver) + comparator/TL431 dynamic edges (Cluster AL) ---
    let dynEdges = p1DynEdges.slice(); // CH: seed probing with phase-1 sinks
    const probe = Object.assign({}, fixed2);
    function sameEdges(x, y) { return x.length === y.length && x.every((e, i) => e.a === y[i].a && e.b === y[i].b && Math.abs(e.ohms - y[i].ohms) < 1e-9); }
    // perf (batch 30): remember the exact inputs of the last solvePass so an identical final solve can be skipped
    const hasOpamp = st.instances.some((i) => compDef(i.slug).c.sim.behavior === 'opamp');
    solvePass(st, probe, dynEdges); let lastSolveDyn = dynEdges; dynEdges = updateDyn();
    for (let outer = 0; outer < 3; outer++) {
      st.instances.filter((i) => compDef(i.slug).c.sim.behavior === 'opamp').forEach((inst2) => {
        const vcc = netVolts(inst2.id, inst2.params.vccPin || '8'); const gnd = netVolts(inst2.id, inst2.params.gndPin || '4') || 0;
        (inst2.params.channels || [['1', '3', '2'], ['7', '5', '6']]).forEach(([out, inp, inm], ci) => {
          const outNi = nets.netOf(inst2.id, out);
          if (vcc == null || outNi < 0) { inst2.state['out' + (ci + 1)] = null; inst2.state['sat' + (ci + 1)] = null; return; }
          let lo = gnd, hi = Math.max(gnd, vcc - (inst2.params.headroom != null ? inst2.params.headroom : 1.5));
          // BV P0-5: a singleton output net cannot feed back — take the analytic value, skip probing.
          if (nets.list[outNi].pins.length <= 1) {
            const ip0 = netVolts(inst2.id, inp), im0 = netVolts(inst2.id, inm);
            if (ip0 == null || im0 == null) { inst2.state['out' + (ci + 1)] = null; inst2.state['sat' + (ci + 1)] = null; return; } // BQ P0-4: floating input → floating output, never mid-rail fiction
            const r0 = L.opAmpSolve(ip0, im0, vcc, gnd, inst2.params);
            if (!r0 || r0.out == null) { inst2.state['out' + (ci + 1)] = null; inst2.state['sat' + (ci + 1)] = null; return; }
            const val0 = L.clamp(r0.out, lo, hi);
            probe[outNi] = val0;
            inst2.state['out' + (ci + 1)] = val0; inst2.state['sat' + (ci + 1)] = r0.sat;
            setFixed2(inst2.id, out, val0);
            return;
          }
          let floatInput = false;
          for (let it = 0; it < 12; it++) {
            const mid = (lo + hi) / 2; probe[outNi] = mid; solvePass(st, probe, dynEdges);
            const r = L.opAmpSolve(netVolts(inst2.id, inp), netVolts(inst2.id, inm), vcc, gnd, inst2.params);
            if (r.out == null) { floatInput = true; break; }
            if (r.out > mid) lo = mid; else hi = mid;
          }
          if (floatInput) { inst2.state['out' + (ci + 1)] = null; inst2.state['sat' + (ci + 1)] = null; delete probe[outNi]; return; }
          const val = (lo + hi) / 2; probe[outNi] = val;
          solvePass(st, probe, dynEdges); // re-solve at final val so sat classification is fresh (BQ P0-4)
          const fin = L.opAmpSolve(netVolts(inst2.id, inp), netVolts(inst2.id, inm), vcc, gnd, inst2.params);
          inst2.state['out' + (ci + 1)] = val; inst2.state['sat' + (ci + 1)] = fin ? fin.sat : null;
          setFixed2(inst2.id, out, val);
        });
      });
      // perf (batch 30): with no op-amps probing mutated nothing, so round-0's re-solve would repeat
      // the seeding solvePass above with identical inputs (probe untouched, dynEdges unchanged since).
      if (hasOpamp || outer > 0) { solvePass(st, probe, dynEdges); lastSolveDyn = dynEdges; }
      const nd2 = updateDyn();
      if (sameEdges(nd2, dynEdges)) { dynEdges = nd2; break; }
      dynEdges = nd2;
    }
    st.short = conflicts.size > 0;
    if (st.short) { haltForShort(); return; }
    // perf (batch 30): skip the final solve when the last probe solve already used identical inputs
    // (probe still equals fixed2 — only op-amp probing mutates it — and the dyn edges match).
    if (!(sameFixedMap(probe, fixed2) && sameEdges(lastSolveDyn, dynEdges))) solvePass(st, fixed2, dynEdges);
    // BQ P0-1(b): snapshot final volts per pin for next tick's phase-2 reads.
    try {
      const snap = {};
      nets.list.forEach((net) => { const v = net.volts; net.pins.forEach((k) => { snap[k] = v; }); }); // iterate grouped nets (was P x netOf)
      st._prevPinVolts = snap;
    } catch (e) {}
    const stressWarn = []; const dangerSet = new Set(st.dangerInsts || []);
    st.instances.forEach((inst) => {
      const beh = compDef(inst.slug).c.sim.behavior;
      function V(pin) { return netVolts(inst.id, pin); }
      if (beh === 'led') {
        if (V('R') != null || V('C') != null) { // RGB 4-lead (was dead: A/K pins don't exist)
          const com = V('C');
          const ch = (p) => { const v = V(p); return (com != null && v != null) ? L.clamp(Math.abs(v - com) / 3.6, 0, 1) : 0; };
          inst.state.r = ch('R'); inst.state.g = ch('G'); inst.state.b = ch('B');
          inst.state.brightness = Math.max(inst.state.r, inst.state.g, inst.state.b);
          [['R', 2.0], ['G', 3.2], ['B', 3.2]].forEach(([p2, vf2]) => { const v2 = V(p2); if (com != null && v2 != null && Math.abs(v2 - com) > vf2 + 2.2) { stressWarn.push('⚡ ' + inst.k + ' RGB ' + p2 + ' overvoltage ' + Math.abs(v2 - com).toFixed(1) + 'V — add a series resistor.'); dangerSet.add(inst.id); } });
        } else {
          const va = V('A'), vk = V('K'); const vf = (inst.params && inst.params.vf) || compDef(inst.slug).c.vf || 2.0;
          inst.state.brightness = (va != null && vk != null && va - vk > vf * 0.75) ? L.clamp((va - vk) / (vf + 1.6), 0, 1) : 0;
          inst.state.va = va; inst.state.vk = vk;
          if (va != null && vk != null) {
            const dvL = va - vk;
            if (dvL > vf + 2.0) { stressWarn.push('⚡ ' + inst.k + ' LED overvoltage ' + dvL.toFixed(1) + 'V across (Vf≈' + vf + 'V) — add a series resistor.'); dangerSet.add(inst.id); }
            else if (dvL < -5) { stressWarn.push('⚡ ' + inst.k + ' LED reverse voltage ' + (-dvL).toFixed(1) + 'V (max ~5V) — will break down.'); dangerSet.add(inst.id); }
          }
        }
      } else if (beh === 'capacitor') {
        inst.state.volts = L.clamp(inst.params.chargeV != null ? inst.params.chargeV : 0, 0, 50);
        const dvCap = (V('+') != null && V('-') != null) ? V('+') - V('-') : null;
        inst.state.reverse = dvCap != null && dvCap < -1;
        if (inst.state.reverse) { stressWarn.push('⚡ ' + inst.k + ' capacitor reverse-biased ' + dvCap.toFixed(1) + 'V — electrolytics vent/leak if reversed.'); dangerSet.add(inst.id); }
      } else if (beh === 'servo') {
        const vs = V('SIG'), vc = V('VCC');
        // Power-gated + rail-scaled. GND continuity must be WIRING-based: GND/GND2 pins are auto-fixed
        // 0V in phase 0, so V('GND') solved 0 even for a singleton unwired net and the old != null check
        // was dead code (unwired-GND servo drove to 180). Require a GND net shared with another instance
        // (distinct inst ids in "inst:pin" entries) — same wired() pattern as ws2812/instruments gates.
        const gndNi = nets.netOf(inst.id, 'GND');
        let gndWired = false;
        if (gndNi >= 0) { const gids = new Set(); nets.list[gndNi].pins.forEach((pp) => gids.add(String(pp).split(':')[0])); gndWired = gids.size > 1; }
        const pw = vc != null && vc > 1.8 && gndWired;
        inst.state.powered = pw;
        if (!pw) inst.state.angle = null;
        // BQ P1-8: actuators only integrate on real time advances, not every edit tick.
        else if (vs != null && advance !== false) { const target = L.mapRange(L.clamp(vs / vc, 0, 1), 0, 1, 0, 180); const cur = inst.state.angle == null ? target : inst.state.angle; inst.state.angle = cur + L.clamp(target - cur, -24, 24); }
        else if (vs == null) inst.state.angle = null;
      } else if (beh === 'buzzer') {
        inst.state.on = (V('VCC') || 0) > 2.2;
      } else if (beh === 'oled') {
        if (inst._sketchTft) inst.state.tftOps = inst._sketchTft; // TFT sketch drawing persists across ticks
        if (inst._sketchLines) inst.state.lines = inst._sketchLines;
        else if (!st.instances.some((ci) => compDef(ci.slug).c.sim.behavior === 'controller' && ci.params.mode === 'sensorLog'))
          inst.state.lines = powered(inst) ? ['I2C ready', 'waiting for sensor…'] : ['NO POWER', ''];
      } else if (beh === 'relay') {
        // Per-channel for 2ch/4ch (IN1..INn active-LOW); 1ch compat: state.on mirrors IN/IN1.
        // Coil supply = JD-VCC (jumpered to VCC on modules) or VCC. energizedN sliders demo-drive channels whose IN floats (wiring wins when driven); onX always assigned for existing channels (no stale CLOSED).
        const coilPw = (V('JD-VCC') || 0) > 2 || (V('VCC') || 0) > 2;
        inst.state.powered = coilPw;
        const relayChans = compDef(inst.slug).relayChans; // precomputed INn channels (was pins.some per channel per tick)
        let anyCh = false;
        for (let rci = 0; rci < relayChans.length; rci++) {
          const ci = relayChans[rci];
          anyCh = true;
          const v = V('IN' + ci);
          if (v != null) inst.state['on' + ci] = coilPw && v < 1.2;
          else { const en = inst.params['energized' + ci] != null ? inst.params['energized' + ci] : inst.params.energized; inst.state['on' + ci] = coilPw && en > 0.5; }
        }
        if (!anyCh) { const v1 = V('IN'); inst.state.on = v1 != null ? (coilPw && v1 < 1.2) : (coilPw && inst.params.energized > 0.5); }
        else inst.state.on = !!inst.state.on1;
      } else if (beh === 'motor-load') {
        if (advance !== false) {
          const vm = V('M+'), vn = V('M-');
          if (vm != null && vn != null) { const tgt = L.clamp((vm - vn) / 5, -1, 1) * 3000; inst.state.rpm = (inst.state.rpm || 0) * 0.85 + tgt * 0.15; } // real pin voltage drives the motor
          else inst.state.rpm = (inst.state.rpm || 0) * 0.9 + (inst.params.drivePct || 0) * 6;
          inst.state.rot = ((inst.state.rot || 0) + inst.state.rpm * 0.36) % 360;
        }
      } else if (beh === 'stepper') {
        // Slider demo-advance only when no A4988 driver is wired to the coils (the driver owns rotation then)
        if (advance !== false && !st.wires.some((w) => (w.a.inst === inst.id || w.b.inst === inst.id) && st.instances.some((i) => i.id === (w.a.inst === inst.id ? w.b.inst : w.a.inst) && compDef(i.slug).c.sim.behavior === 'a4988'))) inst.state.rot = ((inst.state.rot || 0) + (inst.params.stepRate || 0) * 0.1 * 0.088) % 360;
      } else if (beh === 'ws2812') {
        // DIN gating: pixels light only with real power wired in AND a driven DIN signal. The '5V' pin
        // id auto-fixes 5V in phase 0, so power requires the net to be wired to something else (and GND
        // likewise) at >=3.5V (WS2812B operating minimum). Sliders/sketch stripShow supply frame contents,
        // but with no DIN wire the frame never arrives — a real strip powers up dark; HUD says so.
        const wired = (pid) => { const ni = nets.netOf(inst.id, pid); return ni >= 0 && nets.list[ni].pins.length > 1; };
        const pw = wired('5V') && wired('GND') && (V('5V') || 0) >= 3.5;
        const hasData = pw && wired('DIN') && V('DIN') != null;
        inst.state.powered = pw; inst.state.hasData = hasData;
        inst.state.bright = hasData ? L.clamp((inst.params.brightness != null ? inst.params.brightness : 80) / 100, 0, 1) : 0;
        inst.state.hue = inst.params.hue != null ? inst.params.hue : 200;
      } else if (beh === 'phone-board' || beh === 'pc-board') {
        // Gated board (phone logic board, ATX motherboard, GPU, DIMM): powered only when its main
        // power pin is wired to a DIFFERENT instance at a plausible voltage (distinct-instance check —
        // auto-fixed rail pin ids read correct volts even as unwired singletons, so volts alone lie).
        const dwB = (pid) => { const ni = nets.netOf(inst.id, pid); if (ni < 0) return false; const ss = new Set(); nets.list[ni].pins.forEach((pp) => ss.add(String(pp).split(':')[0])); return ss.size > 1; };
        const pwrPin = beh === 'phone-board' ? 'VBAT' : (inst.params.pwrPin || 'ATX24');
        const thr = inst.params.pwrMin != null ? +inst.params.pwrMin : (beh === 'phone-board' ? 3.0 : 10.0);
        const vinB = V(pwrPin);
        const pwB = dwB(pwrPin) && (dwB('GND') || dwB('VSS') || dwB('FGND')) && vinB != null && vinB >= thr; /* ground return under any of its common names */
        inst.state.powered = pwB; inst.state.vin = pwB ? +vinB.toFixed(2) : null;
      } else if (beh === 'pc-fan') {
        const dwF = (pid) => { const ni = nets.netOf(inst.id, pid); if (ni < 0) return false; const ss = new Set(); nets.list[ni].pins.forEach((pp) => ss.add(String(pp).split(':')[0])); return ss.size > 1; };
        const v12F = V('P12V');
        const onF = dwF('P12V') && dwF('FGND') && v12F != null && v12F >= 10;
        const pwmF = V('PWM');
        const pctF = onF ? (pwmF != null && dwF('PWM') ? L.clamp(pwmF / 12 * 100, 8, 100) : 100) : 0; // no PWM wire = full speed (real Intel 4-wire behaviour)
        inst.state.on = onF; inst.state.vin = v12F != null ? +v12F.toFixed(2) : null;
        inst.state.speedPct = Math.round(pctF); inst.state.rpm = Math.round(pctF * 15); // 1500 rpm class at 100%
      } else if (beh === 'multimeter') {
        // Sink model: reads V(VΩmA)-V(COM) through the 10MOhm dyn edge. Open leads read ~0 (real DMM
        // floats near zero); OFF blanks the LCD; diode mode shows the drop only inside its window.
        const mode = inst.params.mode || 'VDC';
        const wiredIn = (pid) => { const ni = nets.netOf(inst.id, pid); return ni >= 0 && nets.list[ni].pins.length > 1; };
        const vp = V('VΩmA'), vc3 = V('COM');
        inst.state.mode = mode;
        if (mode === 'OFF') inst.state.reading = null;
        else if (wiredIn('VΩmA') && wiredIn('COM') && vp != null && vc3 != null) {
          const diff = vp - vc3;
          inst.state.reading = mode === 'diode' ? (diff > 0.05 && diff < 1.2 ? +diff.toFixed(3) : null) : +(mode === 'VAC' ? Math.abs(diff) : diff).toFixed(3);
        } else inst.state.reading = mode === 'diode' ? null : 0;
      } else if (beh === 'dso138') {
        // Sink model: needs real 5V+GND wired (>=4.5V; '5V' pin id auto-fixes, so wiring is checked).
        // Tracks IN level, a 24-sample trace for the screen, and decaying peak-to-peak.
        const wiredIn2 = (pid) => { const ni = nets.netOf(inst.id, pid); return ni >= 0 && nets.list[ni].pins.length > 1; };
        const pwD2 = wiredIn2('5V') && wiredIn2('GND') && (V('5V') || 0) >= 4.5;
        inst.state.powered = pwD2;
        const vin2 = V('IN');
        inst.state.vin = pwD2 ? vin2 : null;
        if (pwD2 && vin2 != null) {
          const smp = inst.state.samples || (inst.state.samples = []);
          smp.push(vin2); if (smp.length > 24) smp.shift();
          inst.state._min = inst.state._min == null ? vin2 : Math.min(inst.state._min + (vin2 - inst.state._min) * 0.03, vin2);
          inst.state._max = inst.state._max == null ? vin2 : Math.max(inst.state._max + (vin2 - inst.state._max) * 0.03, vin2);
          inst.state.vpp = +(inst.state._max - inst.state._min).toFixed(2);
        } else { inst.state.samples = []; inst.state.vpp = null; }
      } else if (beh === 'logic-analyzer') {
        // Sniffer: samples D0-D7 against a VCC-relative threshold (VCC/2, min 0.9V). VCC+GND must be
        // wired (>=1.5V sense rail); unpowered captures nothing (bits null, never a stale pattern).
        const wiredIn3 = (pid) => { const ni = nets.netOf(inst.id, pid); return ni >= 0 && nets.list[ni].pins.length > 1; };
        const vccLA = V('VCC');
        const pwLA = wiredIn3('VCC') && wiredIn3('GND') && vccLA != null && vccLA > 1.5;
        inst.state.powered = pwLA;
        const thLA = pwLA ? Math.max(0.9, vccLA / 2) : 1.5;
        inst.state.threshold = thLA;
        if (pwLA) { let bits = 0; for (let i = 0; i < 8; i++) { const v = V('D' + i); if (v != null && v > thLA) bits |= (1 << i); } inst.state.bits = bits; }
        else inst.state.bits = null;
      } else if (beh === 'pcf8574') {
        const sP = inst.state._i2c || { latch: 0xFF };
        let bitsP = 0;
        for (let i = 0; i < 8; i++) { const pv = V('P' + i); bitsP |= (((sP.latch >> i) & 1) && pv != null && pv > 1.8 ? 1 : 0) << i; }
        inst.state.bits = bitsP; inst.state.latch = sP.latch;
      } else if (beh === 'io-expander') {
        const sM = inst.state._i2c;
        const vddM = V('VDD');
        const gpioM = (bank) => {
          const iodir = sM ? (sM.regs[bank ? 0x01 : 0x00] ?? 255) : 0;
          const olat = sM ? (sM.regs[bank ? 0x15 : 0x14] || 0) : Math.trunc(+(bank ? inst.params.patternB : inst.params.patternA) || 0) & 255;
          let bv = 0;
          for (let i = 0; i < 8; i++) { const pv = V((bank ? 'GPB' : 'GPA') + i); bv |= (((iodir >> i) & 1) ? (pv != null && pv > (vddM != null ? vddM / 2 : 1.8) ? 1 : 0) : (olat >> i) & 1) << i; }
          return bv;
        };
        inst.state.gpioA = gpioM(0); inst.state.gpioB = gpioM(1);
      } else if (beh === 'pca9685') {
        const s9 = inst.state._i2c;
        const rg9 = (s9 && s9.regs) || {};
        inst.state.mode1 = rg9[0x00] != null ? rg9[0x00] : 0x11;
        const allOn = ((rg9[0xFB] || 0) << 8) | (rg9[0xFA] || 0), allOff = ((rg9[0xFD] || 0) << 8) | (rg9[0xFC] || 0);
        const noBus9 = !s9;
        inst.state.duties = [];
        for (let ch = 0; ch < 16; ch++) {
          if (noBus9) { inst.state.duties.push(ch === 0 ? L.clamp((+inst.params.pulseUs || 1500) * (+inst.params.freqHz || 50) / 1e6, 0, 1) : 0); continue; }
          let on9 = ((rg9[0x07 + 4 * ch] || 0) << 8) | (rg9[0x06 + 4 * ch] || 0);
          let off9 = ((rg9[0x09 + 4 * ch] || 0) << 8) | (rg9[0x08 + 4 * ch] || 0);
          if (!on9 && !off9 && (allOn || allOff)) { on9 = allOn; off9 = allOff; }
          inst.state.duties.push(on9 >= 4096 ? 1 : off9 >= 4096 ? 0 : ((off9 - on9 + 4096) % 4096) / 4096);
        }
      } else if (beh === 'rtc') {
        const sR = inst.state._i2c;
        const epochR = sR && sR.snap != null ? sR.snap + Math.max(0, st.simMs - (sR.t0 || 0)) / 1000 : Math.floor(Date.UTC(2026, 0, 1) / 1000) + (+inst.params.fastDays || 0) * 86400 + st.simMs / 1000; // bus time wins; else fastDays demo clock
        const dR = new Date(epochR * 1000); const p2R = (x) => String(x).padStart(2, '0');
        inst.state.time = `${dR.getUTCFullYear()}-${p2R(dR.getUTCMonth() + 1)}-${p2R(dR.getUTCDate())} ${p2R(dR.getUTCHours())}:${p2R(dR.getUTCMinutes())}:${p2R(dR.getUTCSeconds())}`;
      } else if (beh === 'eeprom-24c02') {
        const sE = inst.state._i2c;
        const aE = Math.trunc(+inst.params.addr || 0) & 255;
        inst.state.byte = sE ? (sE.mem[aE] & 255) : Math.trunc(+inst.params.storedByte || 0) & 255;
        inst.state.writes = inst.state._eepromWrites || 0;
      } else if (inst.slug === 'mcp3008-adc') {
        // state.ch/code are latched at sample time by spiTransfer; power flag for HUD honesty
        inst.state.poweredSpi = (V('VDD') || 0) > 1.8;
      } else if (beh === 'rfid') {
        const R522 = inst.state._spi && inst.state._spi.rc522;
        inst.state.antennaOn = !!(R522 && (R522.regs[0x14] & 3) === 3);
        inst.state.poweredDown = !!(R522 && (R522.regs[0x01] & 0x10));
        inst.state.version = (V('3V3') || 0) > 1.8 ? 0x91 : null;
        const card522 = inst.state.rc522card;
        inst.state.uidHex = card522 ? card522.uid.map((x) => x.toString(16).toUpperCase().padStart(2, '0')).join(' ') : null;
      } else if (beh === 'sensor-distance') {
        // Power-gated for every ranging family (HC-SR04 VCC, VL53 VIN, TFmini VCC, JSN VCC): unpowered → cm null (HUD 'no echo/no return', pulseIn 0). Ultrasonic-mode cm is recomputed identically here.
        const hasPinD = (pid) => compDef(inst.slug).pins.some((p) => p.id === pid);
        const pwD = ['VIN', 'VCC', 'VDD', 'AVDD', '5V', '3V3'].some((p) => hasPinD(p) && powered(inst, p)); // AVDD: bare VL53L1X rail
        inst.state.cm = pwD ? (inst.params.distanceCm != null ? inst.params.distanceCm : 85) : null;
        inst.state.powered = pwD;
      } else if (beh === 'sensor-env') {
        // Gated env state (was: no tick branch — HUD/art echoed the slider unpowered). VDD-first for DS18B20.
        const pinsE = compDef(inst.slug).pins;
        const pwE = pinsE.some((p) => (/^(VDD|VCC|VIN|5V|3V3)/.test(p.id) || /^(VDD|VCC|VIN|5V|3V3)/.test(p.name || '')) && powered(inst, p.id)); // id-or-name: numeric-id parts (BMP384 '10'=VDD) power too
        // DS18B20 parasitic power: VDD unwired but DQ pulled up (>=2.8V) with master + GND wired (see dsParasitic).
        let parasiticE = false;
        if (!pwE) {
          const effE = compDef(inst.slug).c.familySlug || inst.slug;
          if (effE === 'ds18b20' || effE === 'ds18b20-waterproof') {
            const distinctE = (ni) => { if (ni < 0) return false; const ss5 = new Set(); nets.list[ni].pins.forEach((pp) => ss5.add(String(pp).split(':')[0])); return ss5.size > 1; };
            parasiticE = distinctE(nets.netOf(inst.id, 'DQ')) && distinctE(nets.netOf(inst.id, 'GND')) && (V('DQ') || 0) >= 2.8;
          }
        }
        inst.state.parasitic = parasiticE;
        inst.state.tempC = (pwE || parasiticE) ? inst.params.tempC : null;
        inst.state.humidity = pwE ? inst.params.humidity : null;
        inst.state.powered = pwE || parasiticE;
      } else if (beh === 'sensor-air') {
        // Was dead (no branch — sliders echoed, HUD blank): gate on a real supply pin (id-or-name), expose air readings.
        const pinsA = compDef(inst.slug).pins;
        const pwA = pinsA.some((p) => (/^(VDD|VCC|VIN|5V|3V3)/.test(p.id) || /^(VDD|VCC|VIN|5V|3V3)/.test(p.name || '')) && powered(inst, p.id));
        inst.state.powered = pwA;
        inst.state.co2Ppm = pwA ? inst.params.co2Ppm : null;
        inst.state.tvocPpb = pwA ? inst.params.tvocPpb : null;
        inst.state.pm25 = pwA ? inst.params.pm25UgM3 : null;
        inst.state.lux = pwA ? inst.params.lux : null;
      } else if (beh === 'sensor-color') {
        // Was dead (no branch): gate on supply pin (id-or-name), expose RGB+LUX counts.
        const pinsC = compDef(inst.slug).pins;
        const pwC = pinsC.some((p) => (/^(VDD|VCC|VIN|5V|3V3)/.test(p.id) || /^(VDD|VCC|VIN|5V|3V3)/.test(p.name || '')) && powered(inst, p.id));
        inst.state.powered = pwC;
        inst.state.red = pwC ? inst.params.red : null;
        inst.state.green = pwC ? inst.params.green : null;
        inst.state.blue = pwC ? inst.params.blue : null;
        inst.state.clearLux = pwC ? inst.params.clearLux : null;
      } else if (beh === 'sensor-pulseox') {
        // Was dead (no branch): gate on VIN/VCC, expose BPM/SpO2 from the finger slider.
        const pinsP = compDef(inst.slug).pins;
        const pwP = pinsP.some((p) => (/^(VIN|VCC|VDD|5V|3V3)/.test(p.id) || /^(VIN|VCC|VDD|5V|3V3)/.test(p.name || '')) && powered(inst, p.id));
        inst.state.powered = pwP;
        inst.state.bpm = pwP ? inst.params.heartRateBpm : null;
        inst.state.spo2 = pwP ? inst.params.spo2Pct : null;
        inst.state.finger = pwP ? inst.params.fingerPresent : null;
      } else if (beh === 'sensor-imu' || beh === 'sensor-power' || beh === 'bluetooth' || beh === 'usb-uart' || beh === 'charger' || beh === 'lora' || beh === 'gsm' || beh === 'ethernet' || beh === 'sdcard') {
        // Params existed but no branch/HUD (sliders echoed nowhere): power-gate on a WIRED supply net
        // (distinct instances) so phase-0 auto-fixed 5V/3V3 pins can't fake power unwired.
        const pinsM = compDef(inst.slug).pins;
        const pwM = pinsM.some((p) => {
          if (!(/^(VDD|VCC|VIN|IN\+|VS|5V|3V3)/.test(p.id) || /^(VDD|VCC|VIN|VS|5V|3V3)/.test(p.name || '')) || !powered(inst, p.id)) return false;
          const ni = nets.netOf(inst.id, p.id); if (ni < 0) return false;
          const ssM = new Set(); nets.list[ni].pins.forEach((pp) => ssM.add(String(pp).split(':')[0]));
          return ssM.size > 1;
        });
        inst.state.powered = pwM;
        if (beh === 'sensor-imu') { inst.state.tiltDeg = pwM ? inst.params.tiltDeg : null; inst.state.spinDps = pwM ? inst.params.spinDps : null; }
        else if (beh === 'sensor-power') { inst.state.busV = pwM ? inst.params.busV : null; inst.state.loadA = pwM ? inst.params.loadA : null; }
        else if (beh === 'bluetooth' || beh === 'usb-uart') { inst.state.connected = pwM ? inst.params.connected : null; inst.state.baud = pwM ? inst.params.baud : null; }
        else if (beh === 'charger') { inst.state.cellPct = pwM ? inst.params.cellPct : null; inst.state.charging = pwM && (inst.params.cellPct || 0) < 100; }
        else if (beh === 'lora') { inst.state.sf = pwM ? inst.params.sf : null; inst.state.rssi = pwM ? inst.params.rssi : null; inst.state.txDbm = pwM ? inst.params.txDbm : null; }
        else if (beh === 'gsm') { inst.state.registered = pwM ? inst.params.registered : null; inst.state.csq = pwM ? inst.params.signalCsq : null; }
        else if (beh === 'ethernet') { inst.state.linkUp = pwM ? inst.params.linkUp : null; inst.state.throughputMbps = pwM ? inst.params.throughputMbps : null; }
        else if (beh === 'sdcard') { inst.state.inserted = pwM ? inst.params.inserted : null; inst.state.usedPct = pwM ? inst.params.usedPct : null; }
      } else if (beh === 'sensor-motion') {
        inst.state.powered = powered(inst, 'VCC');
      } else if (beh === 'gps') {
        inst.state.powered = powered(inst, 'VCC') || powered(inst, 'VIN');
      } else if (beh === 'piezo') {
        inst.state.v = V('PLUS');
      } else if (beh === 'hx711') {
        const pw = powered(inst, 'DVDD') || powered(inst, 'AVDD') || powered(inst, 'VSUP');
        inst.state.powered = pw; inst.state.kg = pw ? (inst.params.weightKg || 0) : null;
      } else if (beh === 'acs712') {
        const pw = powered(inst, 'VCC');
        inst.state.powered = pw; inst.state.amps = pw ? (inst.params.currentA || 0) : null;
      } else if (beh === 'ina226') {
        const pw = powered(inst, 'VS');
        inst.state.powered = pw; inst.state.busV = pw ? V('VBUS') : null;
      } else if (beh === 'max7219' || beh === 'tm1637') {
        inst.state.powered = powered(inst, 'VCC');
        if (beh === 'tm1637' && inst._sketchTm) { inst.state.tmDigits = inst._sketchTm.digits; inst.state.tmColon = inst._sketchTm.colon !== false; }
        if (beh === 'max7219' && inst._sketchMx) { inst.state.mx = inst._sketchMx; if (inst._sketchMx.on === false) inst.state.powered = false; }
      } else if (beh === 'comparator') {
        const cchans2 = inst.params.channels || [['3', '2', '1'], ['5', '6', '7']];
        cchans2.forEach((ch, ci) => {
          inst.state['on' + (ci + 1)] = L.lm393Sink(V(ch[0]), V(ch[1]), inst.params).on;
          inst.state['out' + (ci + 1) + 'V'] = V(ch[2]);
        });
        inst.state.out1V = V(cchans2[0][2]); inst.state.out2V = cchans2[1] ? V(cchans2[1][2]) : inst.state.out2V;
      } else if (beh === 'shunt-regulator') {
        inst.state.vk = V('K');
      } else if (beh === 'encoder') {
        if (inst.slug === 'as5600-rotary-encoder') inst.state.label = Math.round(inst.params.angleDeg || 0) + '° magnet';
        else inst.state.label = Math.round(inst.params.detents || 0) + ' detents' + ((inst.params.pressed || 0) > 0.5 ? ' · SW▼' : '');
      }
    });
    const ctrl = st.instances.find((i) => compDef(i.slug).c.sim.behavior === 'controller');
    if (advance !== false && ctrl && ctrl.state.a0v != null) pushPlotSample(st, ctrl.state.a0v);
    // Overvoltage/stress warnings HOLD for 1.5s after the condition clears so the status
    // never strobes on/off when a voltage hovers at the trip threshold (DOM/UI flap fix).
    if (stressWarn.length) { st._stressHold = { msgs: stressWarn.slice(0, 4), until: st.simMs + 1500 }; st.warnings = st._stressHold.msgs; }
    else if (st._stressHold && st.simMs < st._stressHold.until) st.warnings = st._stressHold.msgs;
    else { st._stressHold = null; st.warnings = []; }
    st._shortRun = 0;
    st.dangerInsts = stressWarn.length ? [...dangerSet] : (st.warnings.length ? (st.dangerInsts || []) : []);
    st.instances.forEach((ii) => { ii.state.danger = st.dangerInsts.includes(ii.id); });
    flushSerial(st, hooks); if (hooks && hooks.onExecLine) hooks.onExecLine(ctrl && ctrl.params.mode === 'sketch' ? (st._execLine || 0) : 0); paintDynamic();
    try { if (hooks && hooks.evaluateTutor) hooks.evaluateTutor(); } catch (e) {} // CJ: every tick funnels here (interval, Step, all edits)
  }

  return {
    createState: createState, compDef: compDef, instById: findInst, instByK: instByK, rolePin: rolePin,
    buildNets: buildNets, invalidateTopology: invalidateTopology, solvePass: solvePass, sketchApi: sketchApi, tick: tick, logLine: logLine, flushSerial: flushSerial,
    pushPlotSample: pushPlotSample,
    newInstance: newInstance, voltsOf: voltsOf, ROLES: ROLES, ROLE_RAIL: ROLE_RAIL, bySlug: bySlug
  };
});
