import '../logic.js';
import '../data.js';
import '../learn.js';
import './sketch.js';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';

const BASE_NOSLASH = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
const L = window.SchemarickLogic;
const D = window.SCHEMARICK_DATA;
const SK = window.SchemarickSketch;
const LEARN = window.SCHEMARICK_LEARN || null;
const CATALOG = D.generateCatalog();
const bySlug = new Map(CATALOG.map((c) => [c.slug, c]));
const CAT_ICON = { 'Microcontrollers': ['⬢', '#0A84FF'], 'Sensors': ['◎', '#30D158'], 'Actuators & Displays': ['✦', '#BF5AF2'], 'Passive Components': ['∿', '#FF9F0A'], 'Power & Modules': ['⚡', '#FFD60A'] };
const PIN_COLORS = { power: '#FF9F0A', gnd: '#8A8F98', digital: '#30D158', 'analog-in': '#64D2FF', 'analog-out': '#7D7AFF', pwm: '#BF5AF2', i2c: '#409CFF', spi: '#FF6482', uart: '#FFD60A', signal: '#A7ADB8' };
const PCB_BODY = { 'arduino-uno': '#00979D', 'arduino-nano': '#00979D', 'esp32-devkit': '#17181C', 'nodemcu-esp8266': '#20242E', 'pi-pico': '#009444', 'stm32-bluepill': '#1663B8', 'hc-sr04': '#1D5FBF', 'pir-hc-sr501': '#B3272D', 'relay-1ch': '#1E5AA8', 'gps-neo6m': '#23262B', 'dht22': '#F0EBDD', 'dht11': '#2E6FD8', 'bme280': '#1B4F9C', 'mpu6050': '#B4232A', 'ds3231': '#14161A', 'l298n-module': '#B3272D', 'thermistor-ntc': '#2E5F8A', 'tb6612fng': '#B3272D' };
function catIcon(cat) { return CAT_ICON[cat] || ['▪', '#8A8F98']; }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function norm(s) { return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function fmtCtlValue(ctl, v) {
  if (ctl.kind === 'logselect' || ctl.id === 'ohms') return L.fmtOhms(Math.round(v));
  if (ctl.id === 'cFarad') return L.fmtFarad(v);
  if (ctl.id === 'henry') return L.fmtHenry(v);
  return (+v).toFixed(Math.abs(ctl.step) < 1 ? 1 : 0) + (ctl.unit ? ' ' + ctl.unit : '');
}
function download(name, text, type) {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function csvCell(v) {
  let s = String(v == null ? '' : v);
  if (/^[=+@-]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/* Per-board pin-role map: controller sketch modes use roles, not Uno pin names (audit P1-5) */
const ROLES = {
  'arduino-uno': { a0: 'A0', a1: 'A1', d2: 'D2', d5: 'D5', d6: 'D6', d7: 'D7', d8: 'D8', d9: 'D9', d10: 'D10', d11: 'D11', d13: 'D13', sda: 'A4', scl: 'A5' },
  'arduino-nano': { a0: 'A0', d2: 'D2', d9: 'D9', d13: 'D13' },
  'esp32-devkit': { a0: 'GPIO32', d2: 'GPIO4', d5: 'GPIO18', d6: 'GPIO19', d7: 'GPIO21', d8: 'GPIO22', d9: 'GPIO23', d10: 'GPIO13', d11: 'GPIO14', d13: 'GPIO2', sda: 'GPIO21', scl: 'GPIO22' },
  'nodemcu-esp8266': { a0: 'A0', d2: 'D2', d5: 'D5', d6: 'D6', d7: 'D7', d8: 'D8', d13: 'D4', sda: 'D2', scl: 'D1' },
  'pi-pico': { a0: 'GP26', d2: 'GP0', d5: 'GP14', d6: 'GP15', d7: 'GP16', sda: 'GP4', scl: 'GP5' },
  'stm32-bluepill': { a0: 'PA0', d13: 'PC13', sda: 'PB7', scl: 'PB6' }
};
const ROLE_RAIL = { 'esp32-devkit': 3.3, 'nodemcu-esp8266': 3.3, 'pi-pico': 3.3, 'stm32-bluepill': 3.3 };

const SKETCH_TEMPLATES = [
  { id: 'blink', name: 'Blink LED', code: 'const int LED = 9;\nvoid setup() {\n  pinMode(LED, OUTPUT);\n}\nvoid loop() {\n  digitalWrite(LED, HIGH);\n  delay(500);\n  digitalWrite(LED, LOW);\n  delay(500);\n}' },
  { id: 'analog', name: 'Analog in → Serial', code: 'void setup() {\n  Serial.begin(9600);\n}\nvoid loop() {\n  int raw = analogRead(A0);\n  float volt = raw * (5.0 / 1023.0);\n  Serial.print("A0=");\n  Serial.print(raw);\n  Serial.print("  ");\n  Serial.println(volt);\n  delay(500);\n}' },
  { id: 'servo', name: 'Potentiometer → Servo (analogWrite duty)', code: '// Wire: pot across 5V/GND, wiper to A0. Servo SIG to D9.\n// In this simulator analogWrite duty 0-255 maps to servo 0-180 degrees.\nconst int SERVO = 9;\nconst int POT = A0;\nvoid setup() {\n  pinMode(SERVO, OUTPUT);\n  Serial.begin(9600);\n}\nvoid loop() {\n  int raw = analogRead(POT);\n  int duty = map(raw, 0, 1023, 0, 255);\n  analogWrite(SERVO, duty);\n  Serial.println(map(raw, 0, 1023, 0, 180));\n  delay(50);\n}' },
  { id: 'dht', name: 'DHT22 monitor', code: '// Wire DHT22 DATA to D2 (module pull-up included).\nvoid setup() {\n  Serial.begin(9600);\n}\nvoid loop() {\n  float t = dhtTemperature(2);\n  float h = dhtHumidity(2);\n  Serial.print("Temp: ");\n  Serial.print(t);\n  Serial.print(" C   Humidity: ");\n  Serial.println(h);\n  delay(2000);\n}' },
  { id: 'ultrasonic', name: 'Ultrasonic parking sensor', code: '// HC-SR04: TRIG to D9, ECHO to D8. LEDs via 220 ohm on D5/D6/D7.\nvoid setup() {\n  pinMode(9, OUTPUT);\n  Serial.begin(9600);\n}\nvoid loop() {\n  long us = pulseIn(8, HIGH);\n  long cm = us * 0.0343 / 2;\n  digitalWrite(5, cm > 100);\n  digitalWrite(6, cm <= 100 && cm > 50);\n  digitalWrite(7, cm <= 50);\n  Serial.println(cm);\n  delay(200);\n}' },
  { id: 'button', name: 'Button → LED', code: '// Button from D2 to GND, LED (with 220 ohm) on D9.\nvoid setup() {\n  pinMode(2, INPUT_PULLUP);\n  pinMode(9, OUTPUT);\n}\nvoid loop() {\n  int pressed = digitalRead(2) == LOW;\n  digitalWrite(9, pressed);\n  delay(20);\n}' }
];
const CODE_BY_MODE = {
  blink: 'const int LED = 9;\nvoid setup() { pinMode(LED, OUTPUT); }\nvoid loop() {\n  digitalWrite(LED, HIGH); delay(500);\n  digitalWrite(LED, LOW);  delay(500);\n}',
  traffic: 'int pins[] = {11, 10, 9}; // G Y R\nvoid setup(){ for(int i=0;i<3;i++) pinMode(pins[i],OUTPUT); }\nvoid loop(){\n  digitalWrite(11,HIGH); delay(2000); digitalWrite(11,LOW);\n  digitalWrite(10,HIGH); delay(700);  digitalWrite(10,LOW);\n  digitalWrite(9,HIGH);  delay(2000); digitalWrite(9,LOW);\n}',
  servoFollow: '#include <Servo.h>\nServo s;\nvoid setup(){ s.attach(9); Serial.begin(9600); }\nvoid loop(){\n  int deg = map(analogRead(A0),0,1023,0,180);\n  s.write(deg); Serial.println(deg); delay(50);\n}',
  sensorLog: 'DHT dht(2, DHT22);\nvoid setup(){ Serial.begin(9600); dht.begin(); }\nvoid loop(){\n  float t = dht.readTemperature();\n  float h = dht.readHumidity();\n  Serial.print(t); Serial.print(" C  "); Serial.println(h);\n  delay(2000);\n}',
  ultrasonic: 'long cm = pulseIn(8, HIGH) * 0.0343 / 2;\n// D5 green >100 · D6 yellow 50–100 · D7 red <50\nSerial.println(cm); delay(200);',
  ldrDimmer: 'int raw = analogRead(A0);\nint pwm = map(raw, 0, 1023, 255, 0);\nanalogWrite(9, pwm);\nSerial.println(raw); delay(100);',
  burglar: 'if (digitalRead(2) == HIGH) { tone(9, 2000); digitalWrite(8,HIGH); }\nelse { noTone(9); digitalWrite(8,LOW); }\ndelay(100);',
  analogLog: 'void setup(){ Serial.begin(9600); }\nvoid loop(){\n  int raw = analogRead(A0);\n  Serial.println(raw); delay(500);\n}'
};
function codeHTML(code) {
  // tokenize RAW code first, escape per-slice (BF spec — strings/preprocessor actually highlight)
  const re = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(#[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(0[xX][0-9a-fA-F]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?[uUlLfF]*)\b|\b(void|bool|boolean|char|byte|short|int|long|float|double|unsigned|signed|const|static|volatile|if|else|for|while|do|switch|case|break|continue|return|sizeof|true|false)\b|\b(HIGH|LOW|INPUT|INPUT_PULLUP|OUTPUT|LED_BUILTIN|A[0-5]|Serial)\b|([A-Za-z_]\w*)(?=\s*\()/g;
  let out = '', last = 0, m;
  while ((m = re.exec(code))) {
    out += esc(code.slice(last, m.index));
    const cls = m[1] ? 'cm' : m[2] ? 'pp' : m[3] ? 'str' : m[4] ? 'num' : m[5] ? 'kw' : m[6] ? 'const' : 'fn';
    out += `<span class="${cls}">${esc(m[0])}</span>`;
    last = m.index + m[0].length;
  }
  out += esc(code.slice(last));
  return out;
}
const BB_HOLE_D = L.bbAllHoles().map((id) => { const p = L.bbHolePos(id); return `M${p[0] - 3} ${p[1] - 3}h6v6h-6Z`; }).join('');
const BB_LETTERS = 'abcdefghij'.split('').map((ch) => `<text x="20" y="${L.BB_COL_Y[ch] + 3}" text-anchor="middle" font-size="9" font-weight="700" fill="#55555A">${ch}</text>`).join('');
const BB_NUMBERS = [1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 63].map((n) => `<text x="${40 + (n - 1) * 13}" y="138" text-anchor="middle" font-size="8" fill="#55555A">${n}</text>`).join('');
const BB_SYMBOL = `<symbol id="bb102-static" viewBox="0 0 864 264"><rect x="2" y="2" width="860" height="260" rx="14" fill="#E9EBEF" stroke="#C7CAD1"/><rect x="18" y="8" width="828" height="10" rx="5" fill="#DEE1E7"/><rect x="18" y="21" width="828" height="10" rx="5" fill="#DEE1E7"/><rect x="18" y="228" width="828" height="10" rx="5" fill="#DEE1E7"/><rect x="18" y="241" width="828" height="10" rx="5" fill="#DEE1E7"/><rect x="30" y="120" width="816" height="22" rx="6" fill="#DFE2E8"/>${BB_LETTERS}${BB_NUMBERS}<text x="24" y="36" font-size="11" font-weight="800" fill="#C2241F">+</text><text x="24" y="23" font-size="11" font-weight="800" fill="#1D4FB8">−</text><text x="24" y="237" font-size="11" font-weight="800" fill="#C2241F">+</text><text x="24" y="250" font-size="11" font-weight="800" fill="#1D4FB8">−</text><text x="840" y="14" text-anchor="end" font-size="8" fill="#9A9EA8">MB-102 · 830</text><line x1="358.5" y1="42" x2="358.5" y2="222" stroke="#C9CDD4" stroke-width="1" stroke-dasharray="3 4"/><line x1="358.5" y1="14" x2="358.5" y2="39" stroke="#C2241F" stroke-width="1.6" stroke-dasharray="2.5 2"/><line x1="358.5" y1="228" x2="358.5" y2="253" stroke="#C2241F" stroke-width="1.6" stroke-dasharray="2.5 2"/><text x="358.5" y="11" text-anchor="middle" font-size="7" font-weight="700" letter-spacing="1.2" fill="#C2241F">SPLIT</text><path d="${BB_HOLE_D}" fill="#26282E" pointer-events="none"/></symbol>`;
const SVG_DEFS = '<defs>' + BB_SYMBOL +
  [['Red', '#ff453a'], ['Green', '#30d158'], ['Blue', '#0a84ff'], ['Amber', '#ff9f0a'], ['Purple', '#bf5af2'], ['White', '#ffffff']].map(([n, c]) =>
    `<radialGradient id="glow${n}"><stop offset="0%" stop-color="${c}" stop-opacity=".9"/><stop offset="100%" stop-color="${c}" stop-opacity="0"/></radialGradient>`).join('') +
  '<filter id="part-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="2.4" flood-opacity=".28"/></filter>' +
  '<linearGradient id="s-metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F2F4F8"/><stop offset=".48" stop-color="#C7CDD6"/><stop offset="1" stop-color="#8F98A5"/></linearGradient>' +
  '<linearGradient id="s-can" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9AA3B2"/><stop offset=".35" stop-color="#EEF1F5"/><stop offset=".72" stop-color="#C7CDD6"/><stop offset="1" stop-color="#7D8590"/></linearGradient>' +
  '<radialGradient id="s-canTop"><stop offset="0" stop-color="#F4F6F9"/><stop offset=".7" stop-color="#C7CDD6"/><stop offset="1" stop-color="#8F98A5"/></radialGradient>' +
  '<radialGradient id="s-gpsPatch"><stop offset="0" stop-color="#F7F4EA"/><stop offset="1" stop-color="#D6D0BE"/></radialGradient>' +
  '<linearGradient id="s-sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".14"/></linearGradient>' +
  '<pattern id="s-ant" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="2" y="2" fill="#000" opacity=".28"/></pattern>' +
  '<pattern id="studio-grid" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="var(--surface-1)"/><circle cx="1.5" cy="1.5" r="1.3" fill="var(--text-3)" opacity=".35"/></pattern></defs><rect x="-3000" y="-3000" width="7000" height="5000" fill="url(#studio-grid)"/><g id="wires-layer"></g><g id="comps-layer"></g><g id="holes-layer"></g>';
function bodyTextColor(body) {
  if (!body || body[0] !== '#') return 'var(--text-1)';
  let h = body.slice(1);
  if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('');
  const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#1A1D22' : '#E9EDF3';
}

export default function Studio({ presetId, addSlug, shareState, tutor, concept, onToast }) {
  const S = useRef({ instances: [], wires: [], selected: null, selWire: null, pendingPin: null, running: false, simMs: 0, serial: [], plot: [], counter: 0, autoscroll: true, timer: null, code: '', codeTitle: '', warnings: [], presetId: '', short: false, nets: null, mouseXY: null, cam: { x: 0, y: 0, k: 1 }, snap: true });
  const defCacheRef = useRef(new Map());
  const svgRef = useRef(null);
  const serialRef = useRef(null);
  const plotRef = useRef(null);
  const clockRef = useRef(null);
  const warnRef = useRef(null);
  const pinsRef = useRef(null);
  const dragRef = useRef(null);
  const pointersRef = useRef(new Map());
  const panRef = useRef(null);
  const pinchRef = useRef(null);
  const spaceRef = useRef(false);
  const zoomLabelRef = useRef(null);
  const minimapRef = useRef(null);
  const mmDragRef = useRef(null);
  const [snapUi, setSnapUi] = useState(true);
  const VIEW_W = 980, VIEW_H = 620, K_MIN = 0.25, K_MAX = 4;
  const [selectedId, setSelectedId] = useState(null);
  const [runningUi, setRunningUi] = useState(false);
  const [dockTab, setDockTab] = useState('serial');
  const [tutorStep, setTutorStep] = useState(0);
  const tutorRef = useRef({ step: 0, tcId: null, armedKey: null, baseline: null, done: new Set() });
  const [code, setCode] = useState('');
  const [codeTitle, setCodeTitle] = useState('main.ino');
  const [bump, setBump] = useState(0);
  const [sketchErr, setSketchErr] = useState('');
  const taRef = useRef(null), hlRef = useRef(null), numsRef = useRef(null);
  const hlCodeRef = useRef(null), numsInnerRef = useRef(null), composingRef = useRef(false);
  const codeHistRef = useRef({ undo: [], redo: [], last: 0 });
  const deferredCode = useDeferredValue(code);
  const hlHTML = useMemo(() => codeHTML(deferredCode) + '\n', [deferredCode]);
  const codeLineCount = useMemo(() => code.split('\n').length, [code]);
  const [palFilter, setPalFilter] = useState('');
  const [wireFrom, setWireFrom] = useState('');
  const [wireTo, setWireTo] = useState('');
  const [holeMode, setHoleMode] = useState(false);
  const [holeFrom, setHoleFrom] = useState('a17');
  const [holeTo, setHoleTo] = useState('b17');
  const wireHintRef = useRef(null);
  const mountedRef = useRef(true);

  /* ---------- geometry / defs ---------- */
  function compDef(slug) {
    const cache = defCacheRef.current;
    const hit = cache.get(slug);
    if (hit) return hit;
    const c = bySlug.get(slug); if (!c) return null;
    const def = { c, w: (c.sim && c.sim.w) || 140, h: (c.sim && c.sim.h) || 90, pins: c.pins || [] };
    cache.set(slug, def);
    return def;
  }
  function pinLocal(def, pinId) {
    const pin = def.pins.find((p) => p.id === pinId);
    if (pin && pin.pos) return pin.pos.slice();
    const idx = Math.max(0, def.pins.findIndex((p) => p.id === pinId));
    const leftCount = Math.ceil(def.pins.length / 2);
    if (idx < leftCount) return [0, (idx + 1) * def.h / (leftCount + 1)];
    const r = idx - leftCount;
    return [def.w, (r + 1) * def.h / (def.pins.length - leftCount + 1)];
  }
  function effDims(inst) {
    const d = compDef(inst.slug), rot = (inst.rot || 0) % 360;
    const swapped = rot === 90 || rot === 270;
    return { w: swapped ? d.h : d.w, h: swapped ? d.w : d.h, dw: d.w, dh: d.h };
  }
  function pinPosOf(inst, pinId) {
    const def = compDef(inst.slug);
    if (inst.slug === 'breadboard-830') {
      const hole = L.bbParseHole(pinId) ? pinId : L.bbLegacyPin(pinId);
      const p = hole && L.bbHolePos(hole);
      if (p) return [inst.x + p[0], inst.y + p[1]];
    }
    const { dw, dh, w, h } = effDims(inst);
    const [px, py] = pinLocal(def, pinId);
    const dx = px - dw / 2, dy = py - dh / 2, rot = (inst.rot || 0) % 360;
    const [rx, ry] = rot === 90 ? [-dy, dx] : rot === 180 ? [-dx, -dy] : rot === 270 ? [dy, -dx] : [dx, dy];
    return [inst.x + w / 2 + rx, inst.y + h / 2 + ry];
  }
  function compTransform(inst) {
    const { w, h, dw, dh } = effDims(inst);
    return `translate(${inst.x + w / 2} ${inst.y + h / 2}) rotate(${inst.rot || 0}) translate(${-dw / 2} ${-dh / 2})`;
  }
  function rotateInstance(id, dir) {
    const inst = instById(id); if (!inst || dragRef.current) return;
    if (inst.slug === 'breadboard-830') { onToast('The breadboard stays put — drag it instead.'); return; }
    pushUndo();
    const o = effDims(inst), cx = inst.x + o.w / 2, cy = inst.y + o.h / 2;
    inst.rot = (((inst.rot || 0) + dir * 90) % 360 + 360) % 360;
    const n = effDims(inst);
    inst.x = L.clamp(Math.round(cx - n.w / 2), -60, 920);
    inst.y = L.clamp(Math.round(cy - n.h / 2), -30, 580);
    tick(false); onToast('Rotated to ' + inst.rot + '°');
  }
  function instById(id) { return S.current.instances.find((i) => i.id === id); }

  /* ---- CJ: tutor step verification (transition-based; baseline armed per step) ---- */
  function tutorCheckList(tc, idx) {
    const ch = tc && tc.checks && tc.checks[idx];
    if (!ch) return [];
    return Array.isArray(ch) ? ch : [ch];
  }
  function resolveTutorConcept() {
    if (!tutor || !LEARN) return null;
    if (concept) { const c = LEARN.byId(concept); if (c) return c; }
    const tr = tutorRef.current;
    if (tr.tcId) { const c2 = LEARN.byId(tr.tcId); if (c2) return c2; }
    return LEARN.forPreset(S.current.presetId || presetId);
  }
  function tutorInstByK(k) { return S.current.instances.find((i) => i.k === k) || null; }
  function tutorParseEp(ep) { const ix = String(ep).indexOf(':'); return ix < 0 ? null : { k: String(ep).slice(0, ix), pin: String(ep).slice(ix + 1) }; }
  function tutorWirePresent(aEp, bEp) {
    const st = S.current;
    const A = tutorParseEp(aEp), B = tutorParseEp(bEp);
    if (!A || !B) return false;
    const ia = tutorInstByK(A.k), ib = tutorInstByK(B.k);
    if (!ia || !ib) return false;
    const direct = st.wires.some((w) => (w.a.inst === ia.id && w.a.pin === A.pin && w.b.inst === ib.id && w.b.pin === B.pin) || (w.b.inst === ia.id && w.b.pin === A.pin && w.a.inst === ib.id && w.a.pin === B.pin));
    if (direct) return true;
    if (st.nets) { const na = st.nets.netOf(ia.id, A.pin), nb = st.nets.netOf(ib.id, B.pin); if (na >= 0 && na === nb) return true; }
    return false;
  }
  function tutorParamNow(partK, id) { const inst = tutorInstByK(partK); return inst ? inst.params[id] : undefined; }
  function tutorSnapshot(check) {
    if (!check) return null;
    if (check.type === 'wire') return { present: tutorWirePresent(check.a, check.b) };
    if (check.type === 'param') return { v: tutorParamNow(check.part, check.id) };
    if (check.type === 'running') return { t: S.current.simMs };
    return null;
  }
  function tutorEvalOne(check, base) {
    if (!check) return false;
    if (check.type === 'wire') {
      const now = tutorWirePresent(check.a, check.b);
      return check.mode === 'present' ? now : (now && !!base && !base.present);
    }
    if (check.type === 'param') {
      const v = tutorParamNow(check.part, check.id);
      if (v === undefined) return false;
      let ok = true;
      if (check.changed) ok = ok && !!base && typeof v === 'number' && typeof base.v === 'number' && Math.abs(v - base.v) > 1e-9;
      if (check.eq !== undefined) ok = ok && v === check.eq;
      if (check.gt !== undefined) ok = ok && v > check.gt;
      if (check.gte !== undefined) ok = ok && v >= check.gte;
      if (check.lt !== undefined) ok = ok && v < check.lt;
      if (check.lte !== undefined) ok = ok && v <= check.lte;
      return ok;
    }
    if (check.type === 'running') return S.current.running && S.current.simMs > (base ? base.t : 0) + (check.minMs || 0);
    return false;
  }
  function armTutorStep(tc, idx) {
    const tr = tutorRef.current;
    tr.tcId = tc.id; tr.step = idx;
    tr.armedKey = tc.id + ':' + idx;
    tr.baseline = tutorCheckList(tc, idx).map(tutorSnapshot);
  }
  function gotoTutorStep(n) {
    const tc = resolveTutorConcept(); if (!tc) return;
    const steps = tc.steps || [];
    const clamped = Math.max(0, Math.min(Math.max(0, steps.length - 1), n));
    setTutorStep(clamped);
    armTutorStep(tc, clamped);
  }
  function evaluateTutor() {
    if (!tutor || !LEARN) return;
    const tc = resolveTutorConcept();
    if (!tc) return;
    const tr = tutorRef.current;
    const key = tc.id + ':' + tr.step;
    if (tr.armedKey !== key) { armTutorStep(tc, tr.step); return; }
    const checks = tutorCheckList(tc, tr.step);
    if (!checks.length) return;
    const satisfied = checks.every((chk, i) => tutorEvalOne(chk, tr.baseline && tr.baseline[i]));
    if (!satisfied) return;
    tr.done.add(key);
    onToast('✓ Step done — ' + tc.title);
    const steps = tc.steps || [];
    if (tr.step < steps.length - 1) gotoTutorStep(tr.step + 1);
    else setBump((b) => b + 1);
  }
  function rolePin(inst, role) { const m = ROLES[inst.slug]; return m ? m[role] : null; }

  function newInstance(slug, x, y, params, k, rot) {
    const def = compDef(slug);
    if (!def) return null;
    S.current.counter += 1;
    const p = {};
    const simParams = (def.c.sim && def.c.sim.params) || {};
    Object.keys(simParams).forEach((key) => { p[key] = simParams[key]; });
    if (def.c.params) Object.keys(def.c.params).forEach((key) => { p[key] = def.c.params[key]; }); // variant identity BEFORE control defaults (audit P1-6)
    (def.c.sim.controls || []).forEach((ctl) => { if (p[ctl.id] == null) p[ctl.id] = ctl.def; });
    if (params) Object.keys(params).forEach((key) => { p[key] = params[key]; });
    const inst = { id: 'i' + S.current.counter, k: k || ('part' + S.current.counter), slug, x, y, rot: [0, 90, 180, 270].includes(rot) ? rot : 0, params: p, state: {} };
    S.current.instances.push(inst);
    return inst;
  }
  function loadPreset(preset) {
    const st = S.current;
    st.instances = []; st.wires = []; st.selected = null; st.selWire = null; st.pendingPin = null;
    st.serial = []; st.plot = []; st.simMs = 0; st.presetId = preset.id; st.short = false;
    st._runner = null; st._runnerSrc = undefined; st._sketchErrShown = false; st._serBuf = ''; st.sketchStopped = false; st._sketchT0 = 0; st._prevPinVolts = null; // CH §8.7: no snapshot bleed across preset loads
    const idmap = {};
    preset.build.forEach((b) => { const inst = newInstance(b.slug, b.x, b.y, b.params, b.k, b.rot || 0); if (inst) idmap[b.k] = inst.id; });
    // CJ: in tutor mode, strip wires the learner must add themselves (mode:'added' checks).
    let tutorStrip = null;
    if (tutor && LEARN) {
      const tc = (concept && LEARN.byId(concept)) || LEARN.forPreset(preset.id);
      if (tc && tc.checks) {
        tutorStrip = new Set();
        tc.checks.forEach((ch) => {
          const list = Array.isArray(ch) ? ch : (ch ? [ch] : []);
          list.forEach((c1) => { if (c1.type === 'wire' && c1.mode !== 'present') tutorStrip.add([c1.a, c1.b].sort().join('|')); });
        });
        if (tutorStrip.size) tutorRef.current.tcId = tc.id;
      }
    }
    preset.wires.forEach((w) => {
      if (!w || w.length < 4 || !idmap[w[0]] || !idmap[w[2]]) return;
      if (tutorStrip && tutorStrip.has([w[0] + ':' + w[1], w[2] + ':' + w[3]].sort().join('|'))) return;
      st.wires.push({ a: { inst: idmap[w[0]], pin: w[1] }, b: { inst: idmap[w[2]], pin: w[3] } });
    });
    let savedSketch = null;
    try { savedSketch = localStorage.getItem('schemarick:sketch:' + preset.id); } catch (e) {}
    st.code = savedSketch || preset.code; st.codeTitle = 'main.ino — ' + preset.title + (savedSketch ? ' (your saved sketch)' : '');
    setCode(st.code); setCodeTitle(st.codeTitle); setSketchErr('');
    setSelectedId(null);
    resetCam();
    markLoaded();
  }
  function sanitizeParams(params) {
    // BW P0-1/P0-2: imported params must never reach innerHTML paint raw or poison the solver.
    if (!params || typeof params !== 'object') return {};
    const out = {};
    Object.keys(params).forEach((key) => {
      const v = params[key];
      if (key === 'colorHex') { if (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)) out[key] = v; return; }
      if (key === 'hue') { const n = +v; if (isFinite(n)) out[key] = L.clamp(n, 0, 360); return; }
      if (typeof v === 'number') { if (isFinite(v)) out[key] = v; return; }
      if (typeof v === 'string' && v.length <= 500) out[key] = v;
      else if (typeof v === 'boolean') out[key] = v;
    });
    return out;
  }
  function loadCircuitData(data, sourceLabel) {
    const st = S.current;
    if (!data || !Array.isArray(data.instances)) { onToast('Not a Schemarick circuit (' + sourceLabel + ').'); return false; }
    if (data.instances.length > 500 || (data.wires != null && !Array.isArray(data.wires)) || (Array.isArray(data.wires) && data.wires.length > 5000) || (typeof data.code === 'string' && data.code.length > 200000)) {
      onToast('That circuit file is too large or malformed (' + sourceLabel + '). Nothing was changed.');
      return false;
    }
    st.instances = []; st.wires = []; st.counter = 0; st.simMs = 0; st.serial = []; st.plot = []; st.selWire = null; st.pendingPin = null;
    st.selected = null; st.nets = null; st.warnings = []; st.short = false;
    st._runner = null; st._runnerSrc = undefined; st._sketchErrShown = false; st._serBuf = ''; st.sketchStopped = false; st._sketchT0 = 0; st._prevPinVolts = null;
    setSketchErr('');
    const byK = Object.create(null); let skipped = 0;
    data.instances.forEach((it) => {
      if (!it || !bySlug.has(it.slug) || !isFinite(it.x) || !isFinite(it.y)) { skipped++; return; }
      const inst = newInstance(it.slug, L.clamp(+it.x, -100, 1100), L.clamp(+it.y, -60, 700), sanitizeParams(it.params), (typeof it.k === 'string' && it.k && !byK[it.k]) ? it.k : undefined, it.slug === 'breadboard-830' ? 0 : (it.rot || 0)); // BU P2-1: board rot forced 0
      if (inst) byK[inst.k] = inst.id;
    });
    (data.wires || []).forEach((w) => {
      const a = w && w.a, b = w && w.b;
      if (!a || !b || !byK[a.k] || !byK[b.k]) return;
      const ia = instById(byK[a.k]), ib = instById(byK[b.k]);
      if (!ia || !ib) return;
      const pinOK = (inst2, pid) => compDef(inst2.slug).pins.some((p) => p.id === pid) || (inst2.slug === 'breadboard-830' && (L.bbParseHole(pid) || L.bbLegacyPin(pid)));
      if (pinOK(ia, a.pin) && pinOK(ib, b.pin)) st.wires.push({ a: { inst: ia.id, pin: a.pin }, b: { inst: ib.id, pin: b.pin } });
    });
    let restoredSketch = null;
    try { restoredSketch = localStorage.getItem('schemarick:sketch:custom'); } catch (e) {}
    st.code = (typeof data.code === 'string' && data.code) ? data.code : (restoredSketch || CODE_BY_MODE.blink);
    st.codeTitle = 'main.ino — ' + sourceLabel;
    st.presetId = '';
    setCode(st.code); setCodeTitle(st.codeTitle);
    setSelectedId(null);
    fitView();
    markLoaded();
    if (skipped) onToast('Imported with ' + skipped + ' invalid part(s) skipped.');
    return true;
  }
  function serializeCircuit() {
    const st = S.current;
    return {
      schema: 'schemarick/circuit', version: 2, // v2: breadboard hole endpoints are wires with pin=holeId
      instances: st.instances.map((i) => {
        const isSketchCtrl = compDef(i.slug) && compDef(i.slug).c.sim.behavior === 'controller' && i.params.mode === 'sketch';
        return { k: i.k, slug: i.slug, x: i.x, y: i.y, rot: i.rot || 0, params: isSketchCtrl ? Object.assign({}, i.params, { sketchSource: st.code }) : i.params };
      }),
      wires: st.wires.map((w) => ({ a: { k: (instById(w.a.inst) || {}).k, pin: w.a.pin }, b: { k: (instById(w.b.inst) || {}).k, pin: w.b.pin } })),
      code: st.code
    };
  }
  /* ---- undo/redo + autosave (BP P0-2/P0-3) ---- */
  const undoRef = useRef([]);
  const redoRef = useRef([]);
  const autosaveRef = useRef({ last: 0, timer: null });
  function snapshotCircuit() { return JSON.parse(JSON.stringify(serializeCircuit())); }
  function pushUndo(snap) {
    try {
      undoRef.current.push(snap || snapshotCircuit());
      if (undoRef.current.length > 40) undoRef.current.shift();
      redoRef.current = [];
    } catch (e) {}
    setBump((b) => b + 1);
  }
  function scheduleAutosave(force) {
    const now = Date.now(), a = autosaveRef.current;
    if (a.timer) clearTimeout(a.timer);
    // BW P0-3: always leave a trailing timer so the last edit is never dropped by the throttle.
    const delay = force ? 250 : Math.max(250, 900 - (now - a.last));
    a.timer = setTimeout(() => {
      a.last = Date.now();
      try {
        const payload = JSON.stringify(serializeCircuit());
        // Don't clobber the resume point with an untouched explicit-route mount.
        if (S.current._loadSig && payload === S.current._loadSig) return;
        if (payload.length < 900000) localStorage.setItem('schemarick:autosave', payload);
        else if (!a._warned) { a._warned = true; onToast('Circuit too large to autosave — use Export JSON.'); }
      } catch (e) { if (!a._warned) { a._warned = true; onToast('Autosave unavailable (storage full or blocked).'); } }
    }, delay);
  }
  function markLoaded() {
    try { S.current._loadSig = JSON.stringify(serializeCircuit()); } catch (e) { S.current._loadSig = null; }
  }
  function applySnapshot(snap) {
    if (!snap) return false;
    stopSim();
    try { if (!loadCircuitData(snap, 'undo snapshot')) return false; } catch (e) { onToast('Could not restore that snapshot.'); return false; }
    tick(false); scheduleAutosave(true); setBump((b) => b + 1);
    return true;
  }
  function undo() {
    const snap = undoRef.current.pop();
    if (!snap) { onToast('Nothing to undo.'); return; }
    redoRef.current.push(snapshotCircuit());
    if (applySnapshot(snap)) onToast('Undone — ' + (redoRef.current.length ? redoRef.current.length + ' redo step(s) available.' : 'back to the previous state.'));
  }
  function redo() {
    const snap = redoRef.current.pop();
    if (!snap) { onToast('Nothing to redo.'); return; }
    undoRef.current.push(snapshotCircuit());
    if (applySnapshot(snap)) onToast('Redone.');
  }

  /* ---------- nets + solver ---------- */
  function buildNets() {
    const st = S.current;
    const parent = new Map();
    function find(x) { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; }
    function ensure(x) { if (!parent.has(x)) parent.set(x, x); }
    st.instances.forEach((inst) => compDef(inst.slug).pins.forEach((p) => ensure(inst.id + ':' + p.id)));
    // BV P0-2: strip nets are created lazily in the wire loop below (134 dead nets/board otherwise).
    st.wires.forEach((w) => {
      ensure(w.a.inst + ':' + w.a.pin); ensure(w.b.inst + ':' + w.b.pin);
      parent.set(find(w.a.inst + ':' + w.a.pin), find(w.b.inst + ':' + w.b.pin));
      [w.a, w.b].forEach((ep) => {
        const inst2 = instById(ep.inst);
        if (inst2 && inst2.slug === 'breadboard-830') {
          const parsed = L.bbParseHole(ep.pin) || (L.bbLegacyPin(ep.pin) ? L.bbParseHole(L.bbLegacyPin(ep.pin)) : null);
          if (parsed) { ensure(ep.inst + ':@' + parsed.strip); parent.set(find(ep.inst + ':' + ep.pin), find(ep.inst + ':@' + parsed.strip)); }
        }
      });
    });
    const nets = new Map();
    parent.forEach((v, key) => { const r = find(key); if (!nets.has(r)) nets.set(r, []); nets.get(r).push(key); });
    const netIndex = new Map(); const list = [];
    nets.forEach((pins, root) => { netIndex.set(root, list.length); list.push({ pins, volts: null }); });
    function netOf(instId, pin) { const k = instId + ':' + pin; if (!parent.has(k)) return -1; return netIndex.get(find(k)); }
    return { list, netOf };
  }
  function solvePass(fixedByNet, extraEdges) {
    const st = S.current; const nets = st.nets;
    const fixed = new Map(Object.keys(fixedByNet).map((k) => [+k, fixedByNet[k]]));
    const edges = [];
    st.instances.forEach((inst) => {
      const def = compDef(inst.slug), beh = def.c.sim && def.c.sim.behavior;
      function E(pinA, pinB, ohms) { const a = nets.netOf(inst.id, pinA), b = nets.netOf(inst.id, pinB); if (a >= 0 && b >= 0 && a !== b && ohms > 0) edges.push({ a, b, ohms }); }
      if (beh === 'resistor') E(def.pins[0] && def.pins[0].id, def.pins[1] && def.pins[1].id, Math.max(1, inst.params.ohms || 220));
      else if (beh === 'potentiometer') { const tot = inst.params.totalOhms || 10000, w = (inst.params.wiper || 50) / 100; E('1', '2', Math.max(1, (1 - w) * tot)); E('2', '3', Math.max(1, w * tot)); }
      else if (beh === 'ldr') E('1', '2', L.clamp(L.ldrOhms(inst.params.lux || 300), 50, 1e7));
      else if (beh === 'thermistor') { const tk = (inst.params.tempC || 25) + 273.15; const rr2 = (inst.params.r0 || 10000) * Math.exp((inst.params.beta || 3950) * (1 / tk - 1 / 298.15)); E('1', '2', Math.max(10, rr2)); }
      else if (beh === 'led') E('A', 'K', 240);
      else if (beh === 'button') { const closed = inst.params.pressed > 0.5; if (closed) { E('A1', 'B1', 1); E('A2', 'B2', 1); } } // BQ P2-12: open button is an open circuit, not 10 MΩ leakage
      else if (beh === 'diode') E('A', 'K', 120);
      else if (beh === 'sensor-analog' && (def.c.familySlug === 'flex-2p2' || inst.slug === 'flex-2p2')) E('1', '2', Math.max(100, 10000 * (1 + (inst.params.bendDeg || 0) / 90 * 5))); // BQ P0-3: flex is a resistor
      else if (beh === 'controller' && inst._pinModes) {
        // BQ P0-2: INPUT_PULLUP as a 35 kΩ edge to the board rail net — read in phase 1, never a short.
        const railPin = def.pins.find((p) => p.id === '5V' || p.id === 'VBUS' || p.id === '3V3');
        if (railPin) Object.keys(inst._pinModes).forEach((pn) => {
          if (inst._pinModes[pn] !== 2) return;
          const n2 = +pn;
          const role = n2 >= 14 && n2 <= 19 ? 'a' + (n2 - 14) : 'd' + n2;
          const rp = rolePin(inst, role);
          if (rp) E(rp, railPin.id, 35000);
        });
      }
    });
    (extraEdges || []).forEach((e) => { if (e.a >= 0 && e.b >= 0 && e.a !== e.b && e.ohms > 0 && isFinite(e.ohms)) edges.push(e); });
    const sol = L.solveNodal(nets.list.length, edges, fixed);
    nets.list.forEach((net, i) => { net.volts = sol.volts[i]; });
    return sol;
  }
  function sketchApi(inst) {
    function roleOf(pinNum) { const nn = Math.round(+pinNum || 0); return nn >= 14 && nn <= 19 ? 'a' + (nn - 14) : 'd' + nn; }
    function ctx() { return S.current._sketchCtx; }
    function writePin(pinNum, volts) { const c = ctx(); if (!c) return; const r = rolePin(inst, roleOf(pinNum)); if (r) c.setFixed2(inst.id, r, volts); }
    function readVolts(pinNum) { const c = ctx(); if (!c) return null; const r = rolePin(inst, roleOf(pinNum)); return r ? c.netVolts(inst.id, r) : null; }
    function dhtVal(pinNum, key) {
      const c = ctx(); if (!c) return NaN;
      const rp = rolePin(inst, roleOf(pinNum));
      const sen = S.current.instances.find((i) => compDef(i.slug).c.sim.behavior === 'sensor-env' && rp && (S.current.nets.netOf(i.id, 'DAT') === S.current.nets.netOf(inst.id, rp) || S.current.nets.netOf(i.id, 'SDA') === S.current.nets.netOf(inst.id, rp)));
      if (!sen) return NaN;
      const v = sen.params[key];
      return v == null ? NaN : v;
    }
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
      millis: () => Math.max(0, S.current.simMs - (S.current._sketchT0 || 0)),
      tone: (pin) => writePin(pin, ctx() ? ctx().rail : 5),
      noTone: (pin) => writePin(pin, 0),
      pulseIn: (pin) => {
        const c = ctx(); if (!c) return 0;
        const rp = rolePin(inst, roleOf(pin));
        const sonar = S.current.instances.find((i) => i.slug === 'hc-sr04' && rp && S.current.nets.netOf(i.id, 'ECHO') === S.current.nets.netOf(inst.id, rp));
        return sonar ? Math.round(L.ultrasonicUs(sonar.params.distanceCm || 0)) : 0;
      },
      dhtTemperature: (pin) => dhtVal(pin, 'tempC'),
      dhtHumidity: (pin) => dhtVal(pin, 'humidity'),
      log: (txt, nl) => {
        if (nl) { logSerial((S.current._serBuf || '') + txt); S.current._serBuf = ''; }
        else S.current._serBuf = (S.current._serBuf || '') + txt;
      }
    };
  }
  // BY #2: editor-local undo (synthetic Enter/Tab edits would truncate the native undo stack).
  function commitCode(next, ns, ne) {
    const h = codeHistRef.current;
    const t = taRef.current;
    h.undo.push({ v: S.current.code, s: t ? t.selectionStart : ns, e: t ? t.selectionEnd : ne });
    if (h.undo.length > 100) h.undo.shift();
    h.redo = [];
    S.current.code = next; setCode(next);
    requestAnimationFrame(() => { const t2 = taRef.current; if (t2) { t2.selectionStart = ns; t2.selectionEnd = ne; } });
  }
  function applyCodeHist(entry) {
    S.current.code = entry.v; setCode(entry.v);
    requestAnimationFrame(() => { const t2 = taRef.current; if (t2) { t2.selectionStart = entry.s; t2.selectionEnd = entry.e; } });
  }
  function resetCodeHist() { codeHistRef.current = { undo: [], redo: [], last: 0 }; }
  function compileAndRunSketch() {
    const ctrl = S.current.instances.find((i) => compDef(i.slug).c.sim.behavior === 'controller');
    if (!ctrl) { onToast('Add a controller (Uno / ESP32 / Pico…) to the canvas first, then run your sketch.'); return; }
    S.current._sketchCtx = { inst: ctrl, setFixed2: () => {}, netVolts: () => null, rail: ctrl._rail || ROLE_RAIL[ctrl.slug] || 5 };
    try { const r = SK.createRunner(code, sketchApi(ctrl)); r.compile(); }
    catch (e) { setSketchErr((e.line ? 'Line ' + e.line + ': ' : '') + e.message); setDockTab('code'); onToast('Sketch does not compile — see the Code tab.'); return; }
    setSketchErr('');
    ctrl.params.mode = 'sketch'; ctrl.params.sketchSource = code;
    S.current._runner = null; S.current._runnerSrc = undefined; S.current._sketchErrShown = false; S.current._serBuf = ''; S.current.code = code; S.current.sketchStopped = false; S.current._sketchT0 = S.current.simMs;
    ctrl._pinModes = {};
    try { localStorage.setItem('schemarick:sketch:' + (S.current.presetId || 'custom'), code); } catch (e) {}
    selectInstance(ctrl.id);
    tick(false);
    if (!S.current.running) startSim();
    setBump((b) => b + 1);
    onToast('Sketch running on ' + ctrl.k + ' — edit the code, then ⌘↵ recompiles.');
  }
  function stopSketch() {
    S.current._runner = null; S.current._runnerSrc = undefined; S.current._serBuf = ''; S.current.sketchStopped = true;
    tick(false);
    onToast('Sketch stopped. Choose a built-in mode in the Inspector, or press Run sketch to start it again.');
  }

  function tick(advance) {
    // BW P1-6: every synchronous tick call site is guarded; a throw stops the sim instead of wedging handlers.
    try { tickInner(advance); } catch (e) {
      stopSim();
      logSerial('⚠ Simulation error: ' + (e && e.message ? e.message : e));
      onToast('Simulation error — see Serial monitor.');
      try { paintDynamic(); } catch (e2) {}
    }
  }
  function tickInner(advance) {
    const st = S.current;
    if (advance !== false) st.simMs += 100;
    const nets = buildNets(); st.nets = nets;
    const conflicts = new Set();
    function makeSetter(map, conflictSet) {
      const cs = conflictSet || conflicts;
      return (instId, pin, v) => {
        if (v == null) return;
        const ni = nets.netOf(instId, pin); if (ni < 0) return;
        if (map[ni] != null && Math.abs(map[ni] - v) > 0.01) { cs.add(ni); return; } // BQ P1-5: first writer wins, never silent overwrite
        map[ni] = v;
      };
    }
    let fixed = {};
    const setFixed = makeSetter(fixed);
    st.instances.forEach((inst) => {
      const def = compDef(inst.slug), beh = def.c.sim.behavior;
      def.pins.forEach((p) => {
        if (p.id === '5V' || p.id === 'VBUS') setFixed(inst.id, p.id, 5);
        else if (p.id === '3V3') setFixed(inst.id, p.id, 3.3);
        else if (p.type === 'power' && (p.id === 'GND' || p.id === 'GND2')) setFixed(inst.id, p.id, 0);
      });
      if (beh === 'controller') inst._rail = ROLE_RAIL[inst.slug] || 5;
      if (beh === 'battery') { const pct = L.clamp(inst.params.chargePct || 80, 0, 100); setFixed(inst.id, '+', 3.0 + pct / 100 * 1.2); setFixed(inst.id, '-', 0); }
      if (beh === 'sensor-motion') {
        // BQ P0-3: unpowered PIR/SW-420 must not drive its output.
        const vccNiM = nets.netOf(inst.id, 'VCC');
        const pwr = vccNiM >= 0 && fixed[vccNiM] != null && fixed[vccNiM] > 1.8;
        if (pwr) { const mv = (inst.params.motion != null ? inst.params.motion : (inst.params.vibration || 0)) > 0.5 ? 3.3 : 0; setFixed(inst.id, 'OUT', mv); setFixed(inst.id, 'DO', mv); setFixed(inst.id, 'AO', mv); }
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
        const vccPin = hasPin('VDD') ? 'VDD' : 'VCC';
        const outPin = hasPin('OUT') ? 'OUT' : 'AO';
        const vccNi = nets.netOf(inst.id, vccPin);
        let railV = vccNi >= 0 ? fixed[vccNi] : null;
        if (railV == null && st._prevPinVolts) { const sv = st._prevPinVolts[inst.id + ':' + vccPin]; if (sv != null) railV = sv; }
        if (railV == null || railV < 1.8) return; // unpowered → output floats
        let ao = 0;
        if (fam === 'soil-capacitive') ao = railV * (1 - (inst.params.moisturePct != null ? inst.params.moisturePct : 42) / 100) * 0.9;
        else if (fam === 'fc-37-rain') ao = railV * (1 - (inst.params.rainPct != null ? inst.params.rainPct : 30) / 100) * 0.9;
        else if (fam === 'guva-s12sd-uv') ao = railV * L.clamp((inst.params.uvIndex || 3) / 11, 0, 1) * 0.9;
        else if (fam === 'ky-039-pulse') ao = railV * ((inst.params.fingerPresent || 0) > 0.5 ? 0.45 + 0.1 * Math.sin(st.simMs / 1000 * 2 * Math.PI * (inst.params.heartRateBpm || 72) / 60) : 0.5);
        else ao = railV * L.clamp((inst.params.gasPpm || 300) / 10000, 0, 1);
        setFixed(inst.id, outPin, ao);
        if (hasPin('S')) setFixed(inst.id, 'S', ao);
        if (hasPin('DO')) setFixed(inst.id, 'DO', ao < railV * 0.5 ? railV : 0); // BQ P2-16: comparator DO follows AO threshold
      }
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
    if (!conflicts.size) {
      for (let round = 0; round < 3; round++) {
        solvePass(p1Fixed, p1DynEdges);
        const workFixed = Object.assign({}, baseFixed);
        const roundConflicts = new Set();
        const setWork = makeSetter(workFixed, roundConflicts);
        st.instances.forEach((inst) => {
          const beh = compDef(inst.slug).c.sim.behavior;
          if (beh === 'ne555') eval555(inst, setWork);
          if (inst.slug === 'lm7805') eval7805(inst, setWork);
        });
        const nd = evalDynEdges(round === 2);
        if (roundConflicts.size) { conflicts.add(Array.from(roundConflicts)[0]); break; }
        const changed = !sameFixedMap(workFixed, p1Fixed) || !sameEdges(nd, p1DynEdges);
        p1Fixed = workFixed; p1DynEdges = nd;
        if (!changed) break;
      }
    }
    st.short = conflicts.size > 0;
    if (st.short) { nets.list.forEach((n) => { n.volts = null; }); st.warnings = ['⚠ Short circuit: two different supply voltages are wired together (e.g. 5 V ↔ GND or 5 V ↔ 3.3 V). Separate the nets.']; paintDynamic(); return; }
    fixed = p1Fixed;
    solvePass(fixed, p1DynEdges);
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
    function evalDynEdges(commitState) {
      const nd = [];
      st.instances.forEach((inst2) => {
        const b2 = compDef(inst2.slug).c.sim.behavior;
        if (b2 === 'comparator') {
          [['3', '2', '1'], ['5', '6', '7']].forEach(([inp, inm, out]) => {
            const s = L.lm393Sink(netVolts(inst2.id, inp), netVolts(inst2.id, inm), inst2.params);
            if (s.on) { const a = nets.netOf(inst2.id, out), bb = nets.netOf(inst2.id, '4'); if (a >= 0 && bb >= 0 && a !== bb) nd.push({ a, b: bb, ohms: s.ohms }); }
          });
        } else if (b2 === 'shunt-regulator') {
          const tg = L.tl431Target(netVolts(inst2.id, 'REF'), netVolts(inst2.id, 'K'));
          if (commitState) inst2.state.target = tg.target;
          const vk = netVolts(inst2.id, 'K');
          const on = tg.target != null && vk != null && vk > tg.target * (inst2.state._tlOn ? 0.98 : 1);
          if (commitState) inst2.state._tlOn = on;
          if (on) { const a = nets.netOf(inst2.id, 'K'), bb = nets.netOf(inst2.id, 'A'); if (a >= 0 && bb >= 0 && a !== bb) nd.push({ a, b: bb, ohms: inst2.params.shuntOhms || 8 }); }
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
            const srcNow = inst.params.sketchSource || '';
            let createdNow = false;
            if (!st.sketchStopped && (!st._runner || st._runnerSrc !== srcNow)) {
              st._runner = SK.createRunner(srcNow, sketchApi(inst));
              st._runner.compile(); st._runner.begin(); st._runnerSrc = srcNow; st._sketchErrShown = false;
              st._sketchT0 = st.simMs;
              st._runner.tick(advance === false ? 0 : 100); // prime IS this tick's segment (BQ P1-10: no double-run)
              createdNow = true;
            }
            if (!createdNow && st._runner) st._runner.tick(advance === false ? 0 : 100);
            // BQ P0-2: INPUT_PULLUP is a 35 kΩ phase-1 edge (solvePass) — reads see it the same tick.
          } catch (err) {
            st._runner = null; st.sketchStopped = true; st._serBuf = '';
            if (!st._sketchErrShown) { st._sketchErrShown = true; logSerial('⚠ Sketch error' + (err.line ? ' (line ' + err.line + ')' : '') + ': ' + err.message); setSketchErr((err.line ? 'Line ' + err.line + ': ' : '') + err.message); }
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
    // --- Op-amp probing (bisection over solver) + comparator/TL431 dynamic edges (Cluster AL) ---
    let dynEdges = p1DynEdges.slice(); // CH: seed probing with phase-1 sinks
    const probe = Object.assign({}, fixed2);
    function sameEdges(x, y) { return x.length === y.length && x.every((e, i) => e.a === y[i].a && e.b === y[i].b && Math.abs(e.ohms - y[i].ohms) < 1e-9); }
    solvePass(probe, dynEdges); dynEdges = updateDyn();
    for (let outer = 0; outer < 3; outer++) {
      st.instances.filter((i) => compDef(i.slug).c.sim.behavior === 'opamp').forEach((inst2) => {
        const vcc = netVolts(inst2.id, '8'); const gnd = netVolts(inst2.id, '4') || 0;
        [['1', '3', '2'], ['7', '5', '6']].forEach(([out, inp, inm], ci) => {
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
            const mid = (lo + hi) / 2; probe[outNi] = mid; solvePass(probe, dynEdges);
            const r = L.opAmpSolve(netVolts(inst2.id, inp), netVolts(inst2.id, inm), vcc, gnd, inst2.params);
            if (r.out == null) { floatInput = true; break; }
            if (r.out > mid) lo = mid; else hi = mid;
          }
          if (floatInput) { inst2.state['out' + (ci + 1)] = null; inst2.state['sat' + (ci + 1)] = null; delete probe[outNi]; return; }
          const val = (lo + hi) / 2; probe[outNi] = val;
          solvePass(probe, dynEdges); // re-solve at final val so sat classification is fresh (BQ P0-4)
          const fin = L.opAmpSolve(netVolts(inst2.id, inp), netVolts(inst2.id, inm), vcc, gnd, inst2.params);
          inst2.state['out' + (ci + 1)] = val; inst2.state['sat' + (ci + 1)] = fin ? fin.sat : null;
          setFixed2(inst2.id, out, val);
        });
      });
      solvePass(probe, dynEdges);
      const nd2 = updateDyn();
      if (sameEdges(nd2, dynEdges)) { dynEdges = nd2; break; }
      dynEdges = nd2;
    }
    st.short = conflicts.size > 0;
    if (st.short) { nets.list.forEach((n) => { n.volts = null; }); st.warnings = ['⚠ Short circuit: conflicting fixed voltages on one net. Separate the supplies.']; paintDynamic(); return; }
    solvePass(fixed2, dynEdges);
    // BQ P0-1(b): snapshot final volts per pin for next tick's phase-2 reads.
    try {
      const snap = {};
      st.instances.forEach((inst) => compDef(inst.slug).pins.forEach((p) => { snap[inst.id + ':' + p.id] = netVolts(inst.id, p.id); }));
      st._prevPinVolts = snap;
    } catch (e) {}
    st.instances.forEach((inst) => {
      const beh = compDef(inst.slug).c.sim.behavior;
      function V(pin) { return netVolts(inst.id, pin); }
      if (beh === 'led') {
        const va = V('A'), vk = V('K'); const vf = (inst.params && inst.params.vf) || compDef(inst.slug).c.vf || 2.0;
        inst.state.brightness = (va != null && vk != null && va - vk > vf * 0.75) ? L.clamp((va - vk) / (vf + 1.6), 0, 1) : 0;
        inst.state.va = va; inst.state.vk = vk;
      } else if (beh === 'servo') {
        const vs = V('SIG');
        // BQ P1-8: actuators only integrate on real time advances, not every edit tick.
        if (vs != null && advance !== false) { const target = L.mapRange(L.clamp(vs / 5, 0, 1), 0, 1, 0, 180); const cur = inst.state.angle == null ? target : inst.state.angle; inst.state.angle = cur + L.clamp(target - cur, -24, 24); }
        if (inst.state.angle == null) inst.state.angle = inst.params.targetDeg || 90;
      } else if (beh === 'buzzer') {
        inst.state.on = (V('VCC') || 0) > 2.2;
      } else if (beh === 'oled') {
        if (!st.instances.some((ci) => compDef(ci.slug).c.sim.behavior === 'controller' && ci.params.mode === 'sensorLog'))
          inst.state.lines = powered(inst) ? ['I2C ready', 'waiting for sensor…'] : ['NO POWER', ''];
      } else if (beh === 'relay') {
        inst.state.on = (V('VCC') || 0) > 2 && V('IN') != null && V('IN') < 1.2;
      } else if (beh === 'motor-load') {
        if (advance !== false) { inst.state.rpm = (inst.state.rpm || 0) * 0.9 + (inst.params.drivePct || 0) * 6; inst.state.rot = ((inst.state.rot || 0) + inst.state.rpm * 0.36) % 360; }
      } else if (beh === 'stepper') {
        if (advance !== false) inst.state.rot = ((inst.state.rot || 0) + (inst.params.stepRate || 0) * 0.1 * 0.088) % 360;
      } else if (beh === 'sensor-distance') {
        if (inst.state.cm !== undefined) { /* set by ultrasonic mode */ }
        else inst.state.cm = inst.params.distanceCm;
      } else if (beh === 'comparator') {
        inst.state.on1 = L.lm393Sink(V('3'), V('2'), inst.params).on;
        inst.state.on2 = L.lm393Sink(V('5'), V('6'), inst.params).on;
        inst.state.out1V = V('1'); inst.state.out2V = V('7');
      } else if (beh === 'shunt-regulator') {
        inst.state.vk = V('K');
      } else if (beh === 'encoder') {
        inst.state.label = Math.round(inst.params.detents || 0) + ' detents' + ((inst.params.pressed || 0) > 0.5 ? ' · SW▼' : '');
      }
    });
    const ctrl = st.instances.find((i) => compDef(i.slug).c.sim.behavior === 'controller');
    if (advance !== false && ctrl && ctrl.state.a0v != null) { st.plot.push(ctrl.state.a0v); if (st.plot.length > 140) st.plot.shift(); }
    st.warnings = [];
    paintDynamic();
    try { evaluateTutor(); } catch (e) {} // CJ: every tick funnels here (interval, Step, all edits)
  }
  function logSerial(line) {
    const st = S.current;
    st.serial.push('[' + (st.simMs / 1000).toFixed(1) + 's] ' + line);
    if (st.serial.length > 300) st.serial.shift();
    const el = serialRef.current;
    if (el) { el.textContent = st.serial.join('\n') || '— waiting for output —'; if (st.autoscroll !== false) el.scrollTop = el.scrollHeight; }
  }
  function wireColor(volts, isShort) {
    if (isShort) return '#FF453A';
    if (volts == null) return '#FF6961';
    if (volts === 0) return '#8A8F98';
    if (volts >= 4.2) return '#FF9F0A';
    if (volts >= 2.8) return '#409CFF';
    if (volts > 0.3) return '#30D158';
    return '#A7ADB8';
  }
  function manhattan(x1, y1, x2, y2) {
    const mx = Math.round((x1 + x2) / 2 / 10) * 10;
    return `M ${x1} ${y1} H ${mx} V ${y2} H ${x2}`;
  }
  function paintWires() {
    const svg = svgRef.current; if (!svg) return;
    const layer = svg.querySelector('#wires-layer'); if (!layer) return;
    const st = S.current; const nets = st.nets;
    let html = st.wires.map((w, wi) => {
      const a = instById(w.a.inst), b = instById(w.b.inst); if (!a || !b) return '';
      const pa = pinPosOf(a, w.a.pin), pb = pinPosOf(b, w.b.pin);
      const ni = nets ? nets.netOf(w.a.inst, w.a.pin) : -1;
      const volts = ni >= 0 && nets.list[ni] ? nets.list[ni].volts : null;
      const d = manhattan(pa[0], pa[1], pb[0], pb[1]);
      const flow = (volts != null && volts > 0.3 && !st.running) ? '' : (volts != null && volts > 0.3 ? `<path class="wire-flow" d="${d}"/>` : '');
      const dash = volts == null ? ' stroke-dasharray="6 5"' : '';
      return `<path class="wire-hit" data-wire="${wi}" d="${d}" stroke="transparent" stroke-width="22" fill="none" pointer-events="stroke" tabindex="0" role="button" aria-label="Wire ${esc(a.k)} pin ${esc(w.a.pin)} to ${esc(b.k)} pin ${esc(w.b.pin)}. Press Enter to select, Delete to remove."/><path class="wire${st.selWire === wi ? ' sel' : ''}" data-wire="${wi}" d="${d}" stroke="${wireColor(volts, st.short)}"${dash}/>` + flow;
    }).join('');
    // BU P1-1: occupied-hole dots paint in the top holes-layer (wires-layer sits under the opaque board).
    let dotsHtml = '';
    st.wires.forEach((w) => {
      [w.a, w.b].forEach((ep) => {
        const inst2 = instById(ep.inst);
        if (inst2 && inst2.slug === 'breadboard-830' && (L.bbParseHole(ep.pin) || L.bbLegacyPin(ep.pin))) {
          const pp = pinPosOf(inst2, ep.pin);
          const ni = nets ? nets.netOf(ep.inst, ep.pin) : -1;
          const vv = ni >= 0 && nets.list[ni] ? nets.list[ni].volts : null;
          dotsHtml += `<circle cx="${pp[0]}" cy="${pp[1]}" r="4.5" fill="#17181C" stroke="${wireColor(vv, st.short)}" stroke-width="2" pointer-events="none"/>`;
        }
      });
    });
    const holesLayer = svg.querySelector('#holes-layer');
    if (holesLayer) holesLayer.innerHTML = dotsHtml;
    if (st.pendingPin && st.mouseXY) {
      const inst = instById(st.pendingPin.inst);
      if (inst) { const p0 = pinPosOf(inst, st.pendingPin.pin); html += `<path d="${manhattan(p0[0], p0[1], Math.round(st.mouseXY[0]), Math.round(st.mouseXY[1]))}" style="stroke:var(--accent-bright)" stroke-width="2.5" fill="none" stroke-dasharray="4 4"/>`; }
    }
    layer.innerHTML = html;
  }
  function compVisual(inst) {
    const st = S.current;
    const def = compDef(inst.slug), c = def.c, beh = c.sim.behavior;
    const sel = st.selected === inst.id ? ' selected' : '';
    const bodyFill = PCB_BODY[inst.slug] || 'var(--surface-2)';
    const bodyStroke = bodyFill[0] === '#' ? (bodyTextColor(bodyFill) === '#1A1D22' ? 'rgba(0,0,0,.38)' : 'rgba(255,255,255,.45)') : 'var(--stroke-strong)';
    const bodyRx = Math.max(3, Math.min(8, Math.min(def.w, def.h) * 0.05));
    const body = (beh === 'breadboard' || beh === 'ne555') ? '' : `<rect class="body-rect" x="0" y="0" width="${def.w}" height="${def.h}" rx="${bodyRx.toFixed(1)}" fill="${bodyFill}" stroke="${bodyStroke}" stroke-width="1.5"/>`;
    const shadowAttr = (beh === 'breadboard' || st.instances.length > 25) ? '' : ' filter="url(#part-shadow)"';
    let inner = '';
    if (beh === 'led') {
      const lcRaw = inst.params.colorHex || c.colorHex || '#ff453a';
      const lc = /^#[0-9a-fA-F]{6}$/.test(lcRaw) ? lcRaw : '#ff453a'; // BW P0-2: never interpolate raw params into SVG
      const grad = lc === '#30d158' ? 'glowGreen' : lc === '#0a84ff' ? 'glowBlue' : lc === '#ff9f0a' || lc === '#ffd60a' ? 'glowAmber' : lc === '#bf5af2' ? 'glowPurple' : lc === '#f5f6f8' ? 'glowWhite' : 'glowRed';
      const b = inst.state.brightness || 0;
      inner = `<circle fill="url(#${grad})" cx="${def.w / 2}" cy="${def.h / 2 - 6}" r="36" opacity="${(b * 0.95).toFixed(2)}"/>` +
        `<circle cx="${def.w / 2}" cy="${def.h / 2 - 6}" r="15" fill="${lc}" opacity="${(0.25 + 0.75 * b).toFixed(2)}"/>` +
        `<text x="${def.w / 2}" y="${def.h - 6}" text-anchor="middle" fill="var(--text-3)" font-size="10">${b > 0.05 ? 'ON' : 'LED'}</text>`;
    } else if (beh === 'servo') {
      const ang = inst.state.angle != null ? inst.state.angle : (inst.params.targetDeg || 90);
      inner = `<circle cx="${def.w / 2}" cy="${def.h / 2}" r="11" fill="#D8DEE8"/><g transform="rotate(${(ang - 90).toFixed(1)} ${def.w / 2} ${def.h / 2})"><rect x="${def.w / 2 - 5}" y="${def.h / 2 - 34}" width="10" height="38" rx="4" fill="#F2F4F8"/></g>` +
        `<text x="${def.w / 2}" y="${def.h - 6}" text-anchor="middle" fill="var(--text-2)" font-size="10">${Math.round(ang)}°</text>`;
    } else if (beh === 'oled') {
      const lines = inst.state.lines || ['—', '—'];
      inner = `<rect x="10" y="10" width="${def.w - 20}" height="${def.h - 34}" rx="5" fill="#05080F"/>` +
        `<text x="16" y="30" fill="#7DD3FF" font-family="monospace" font-size="11">${esc(lines[0])}</text><text x="16" y="48" fill="#7DD3FF" font-family="monospace" font-size="10" opacity="0.8">${esc(lines[1] || '')}</text>` +
        `<text x="${def.w / 2}" y="${def.h - 6}" text-anchor="middle" fill="var(--text-3)" font-size="10">SSD1306 · 0x3C</text>`;
    } else if (beh === 'lcd') {
      inner = `<rect x="10" y="12" width="${def.w - 20}" height="${def.h - 36}" rx="5" fill="#9BC53D"/><text x="16" y="38" fill="#1A2A05" font-family="monospace" font-size="12">${esc(inst.params.line1 || 'Schemarick')}</text><text x="16" y="56" fill="#1A2A05" font-family="monospace" font-size="12">16×2 · 0x27</text>`;
    } else if (beh === 'resistor') {
      const bands = L.resistorColorBands(inst.params.ohms || 220, inst.params.tolPct || 5);
      inner = `<rect x="14" y="${def.h / 2 - 11}" width="${def.w - 28}" height="22" rx="11" fill="#C9A227"/>`;
      if (bands) bands.slice(0, 5).forEach((b, i) => { inner += `<rect x="${34 + i * (def.w - 80) / 4}" y="${def.h / 2 - 11}" width="9" height="22" fill="${b.hex}"/>`; });
      inner += `<text x="${def.w / 2}" y="${def.h - 8}" text-anchor="middle" fill="var(--text-2)" font-size="11">${L.fmtOhms(inst.params.ohms || 220)}</text>`;
    } else if (beh === 'potentiometer') {
      const rot = -90 + (inst.params.wiper || 50) / 100 * 270;
      inner = `<circle cx="${def.w / 2}" cy="${def.h / 2 - 4}" r="24" fill="none" stroke="var(--surface-3)" stroke-width="7"/><g transform="rotate(${rot} ${def.w / 2} ${def.h / 2 - 4})"><line x1="${def.w / 2}" y1="${def.h / 2 - 4}" x2="${def.w / 2}" y2="${def.h / 2 - 24}" stroke="#FF9F0A" stroke-width="5" stroke-linecap="round"/></g>` +
        `<text x="${def.w / 2}" y="${def.h - 6}" text-anchor="middle" fill="var(--text-2)" font-size="10">POT ${Math.round(inst.params.wiper || 50)}%</text>`;
    } else if (beh === 'sensor-env') {
      const humTxt = inst.params.humidity != null ? ' ' + Math.round(inst.params.humidity) + '%' : '';
      if (inst.slug === 'dht22' || inst.slug === 'dht11') {
        const slotFill = inst.slug === 'dht22' ? '#4A463C' : '#163B78';
        const grille = Array.from({ length: 5 }, (_, i) => `<rect x="${34 + i * 12}" y="16" width="6" height="34" rx="3" fill="${slotFill}" opacity=".8"/>`).join('');
        inner = grille +
          `<text x="${def.w / 2}" y="${def.h - 31}" text-anchor="middle" fill="${inst.slug === 'dht22' ? '#6B6656' : '#EAF2FA'}" font-size="11" font-weight="bold">${inst.slug.toUpperCase()}</text>` +
          `<rect x="14" y="${def.h - 24}" width="${def.w - 28}" height="18" rx="4" fill="#10151B" opacity=".9"/><text x="${def.w / 2}" y="${def.h - 11}" text-anchor="middle" fill="#7DD3FF" font-family="monospace" font-size="11">${(+inst.params.tempC).toFixed(1)}°C${humTxt}</text>`;
      } else {
        inner = `<rect x="14" y="${def.h / 2 - 14}" width="${def.w - 28}" height="24" rx="5" fill="#10151B" opacity=".88"/><text x="${def.w / 2}" y="${def.h / 2 + 2}" text-anchor="middle" fill="#7DD3FF" font-family="monospace" font-size="12" font-weight="bold">${(+inst.params.tempC).toFixed(1)}°C${humTxt}</text><text x="${def.w / 2}" y="${def.h - 8}" text-anchor="middle" fill="var(--text-2)" font-size="10">${esc(c.name.split(' ')[0])}</text>`;
      }
    } else if (beh === 'sensor-distance') {
      const cm = inst.state.cm != null ? inst.state.cm : inst.params.distanceCm;
      const c1x = def.w * 0.25, c2x = def.w * 0.75, cyy = def.h * 0.38, rr = Math.min(def.w, def.h) * 0.27;
      const can = (ccx) => `<circle cx="${ccx}" cy="${cyy}" r="${rr}" fill="url(#s-canTop)" stroke="#7D8590"/><circle cx="${ccx}" cy="${cyy}" r="${rr * 0.78}" fill="none" stroke="#9AA3B2"/><circle cx="${ccx}" cy="${cyy}" r="${rr * 0.55}" fill="none" stroke="#565E68" stroke-dasharray="2 3"/><circle cx="${ccx}" cy="${cyy}" r="${rr * 0.34}" fill="#6F7784"/><circle cx="${ccx}" cy="${cyy}" r="${rr * 0.16}" fill="#3C424C"/>`;
      inner = can(c1x) + can(c2x) +
        `<rect x="${def.w / 2 - 34}" y="${def.h - 22}" width="68" height="17" rx="4" fill="#10151B" opacity=".88"/><text x="${def.w / 2}" y="${def.h - 10}" text-anchor="middle" fill="#fff" font-size="11" font-weight="bold">${cm == null ? 'no echo' : Math.round(cm) + ' cm'}</text>`;
    } else if (beh === 'buzzer') {
      const on = inst.state.on;
      inner = `<circle cx="${def.w / 2}" cy="${def.h / 2}" r="17" fill="#26262B" stroke="#3A3A42"/><circle cx="${def.w / 2}" cy="${def.h / 2}" r="9" fill="${on ? '#FFD60A' : '#3A3A42'}"/>` +
        (on ? `<circle cx="${def.w / 2}" cy="${def.h / 2}" r="24" fill="none" stroke="#FFD60A" stroke-width="2" opacity="0.5"/>` : '') +
        `<text x="${def.w / 2}" y="${def.h - 8}" text-anchor="middle" fill="var(--text-3)" font-size="10">${on ? '♪ ON' : 'BUZZER'}</text>`;
    } else if (beh === 'relay') {
      inner = `<rect x="16" y="22" width="64" height="56" rx="5" fill="#2B6CB0" stroke="#17457E"/><rect x="16" y="22" width="64" height="10" rx="5" fill="#fff" opacity=".18"/><rect x="24" y="36" width="48" height="4" rx="2" fill="#17457E"/>` +
        `<text x="48" y="56" text-anchor="middle" fill="#fff" font-size="10" font-weight="bold">SRD-05V</text><text x="48" y="68" text-anchor="middle" fill="#fff" font-size="8">DC-SL-C</text>` +
        [18, 40, 62].map((yy) => `<rect x="${def.w - 44}" y="${yy}" width="34" height="18" rx="3" fill="#2FA84F" stroke="#1E7A38"/><circle cx="${def.w - 27}" cy="${yy + 9}" r="4" fill="url(#s-metal)" stroke="#7D8590"/>`).join('') +
        `<circle cx="${def.w - 16}" cy="16" r="5" fill="${inst.state.on ? '#30D158' : '#3A3A42'}"/><text x="${def.w / 2}" y="${def.h - 8}" text-anchor="middle" fill="var(--text-3)" font-size="10">${inst.state.on ? 'NO closed' : 'RELAY'}</text>`;
    } else if (beh === 'motor-load') {
      inner = `<circle cx="${def.w / 2}" cy="${def.h / 2}" r="20" fill="#3A3A42"/><g transform="rotate(${(inst.state.rot || 0).toFixed(0)} ${def.w / 2} ${def.h / 2})"><line x1="${def.w / 2 - 16}" y1="${def.h / 2}" x2="${def.w / 2 + 16}" y2="${def.h / 2}" stroke="#C7CDD6" stroke-width="4"/><line x1="${def.w / 2}" y1="${def.h / 2 - 16}" x2="${def.w / 2}" y2="${def.h / 2 + 16}" stroke="#8A8F98" stroke-width="4"/></g>`;
    } else if (beh === 'ws2812') {
      const hue = L.clamp(+inst.params.hue || 200, 0, 360), br = (inst.params.brightness || 80) / 100;
      inner = `<circle cx="${def.w / 2}" cy="${def.h / 2}" r="20" fill="hsl(${hue},100%,${35 + br * 25}%)" opacity="${0.4 + br * 0.6}"/><text x="${def.w / 2}" y="${def.h - 8}" text-anchor="middle" fill="var(--text-3)" font-size="10">WS2812B</text>`;
    } else if (beh === 'ne555') {
      inner = `<path class="body-rect" d="M12 10 H72 a10 10 0 0 0 20 0 H${def.w - 12} V${def.h - 10} H12 Z" fill="#26262B" stroke="#45454F" stroke-width="1.5"/><circle cx="24" cy="22" r="3" fill="#8A8F98"/>${[25, 55, 85, 115].map((yy) => `<rect x="0" y="${yy - 3}" width="12" height="6" fill="url(#s-metal)"/><rect x="${def.w - 12}" y="${yy - 3}" width="12" height="6" fill="url(#s-metal)"/>`).join('')}<text x="${def.w / 2}" y="68" text-anchor="middle" fill="#E8EAF0" font-size="15" font-weight="bold">NE555</text><text x="${def.w / 2}" y="${def.h / 2 + 15}" text-anchor="middle" fill="var(--accent-bright)" font-size="11" font-family="monospace">${inst.state.freq ? inst.state.freq.toFixed(2) + ' Hz' : '—'}</text>`;
    } else if (beh === 'stepper') {
      inner = `<circle cx="${def.w / 2}" cy="${def.h / 2}" r="22" fill="#2E6FD8"/><g transform="rotate(${(inst.state.rot || 0).toFixed(0)} ${def.w / 2} ${def.h / 2})"><line x1="${def.w / 2}" y1="${def.h / 2}" x2="${def.w / 2}" y2="${def.h / 2 - 18}" stroke="#F2F4F8" stroke-width="5" stroke-linecap="round"/></g><text x="${def.w / 2}" y="${def.h - 8}" text-anchor="middle" fill="var(--text-3)" font-size="10">STEPPER</text>`;
    } else if (beh === 'controller') {
      const padsF = (fill) => def.pins.map((p) => { const [x, y] = pinLocal(def, p.id); if (x === 0) return `<rect x="0" y="${y - 5}" width="13" height="10" fill="${fill}"/>`; if (x === def.w) return `<rect x="${def.w - 13}" y="${y - 5}" width="13" height="10" fill="${fill}"/>`; return `<rect x="${x - 6}" y="${y - 5}" width="12" height="10" fill="${fill}"/>`; }).join('');
      const cx2 = def.w / 2, cy2 = def.h / 2;
      const chipLabel = inst.slug === 'esp32-devkit' ? 'ESP32' : inst.slug === 'pi-pico' ? 'RP2040' : inst.slug === 'nodemcu-esp8266' ? 'ESP-12E' : inst.slug === 'stm32-bluepill' ? 'STM32' : inst.slug === 'arduino-nano' ? '328P' : 'ATmega328P';
      const padFill = inst.slug === 'pi-pico' ? '#D9A441' : '#15171A';
      inner = padsF(padFill) +
        `<rect x="${cx2 - 27}" y="-2" width="54" height="22" rx="3" fill="url(#s-metal)" stroke="#7D8590"/>` +
        `<rect x="${cx2 - 30}" y="${cy2 - 36}" width="60" height="72" rx="4" fill="url(#s-can)" stroke="#7D8590"/>` +
        `<circle cx="${cx2 - 20}" cy="${cy2 - 26}" r="3" fill="#555"/>` +
        `<text x="${cx2}" y="${cy2 + 2}" text-anchor="middle" fill="#22262B" font-size="10" font-weight="bold">${chipLabel}</text>` +
        `<circle cx="14" cy="14" r="3.5" fill="#30D158"/>` +
        `<rect x="${cx2 - 40}" y="${def.h - 24}" width="80" height="17" rx="4" fill="#10151B" opacity=".88"/><text x="${cx2}" y="${def.h - 12}" text-anchor="middle" fill="#fff" font-family="monospace" font-size="10">mode: ${esc(inst.params.mode || 'blink')}</text>`;
    } else if (beh === 'capacitor') {
      const pkgC = String(inst.params.pkg || ((c.specs.find((s) => s[0] === 'Package') || [])[1] || ''));
      const valTxt = inst.params.farad ? L.fmtFarad(inst.params.farad) : '';
      if (inst.slug.startsWith('tantalum')) {
        inner = `<rect x="38" y="30" width="54" height="30" rx="9" fill="#D97B29"/><rect x="38" y="30" width="10" height="30" fill="#F2C078"/><text x="43" y="50" text-anchor="middle" fill="#3A2410" font-size="12" font-weight="bold">+</text><text x="70" y="50" text-anchor="middle" fill="#fff" font-size="10" font-weight="bold">${esc(valTxt)}</text>`;
      } else if (pkgC.includes('SMD V')) {
        inner = `<rect x="30" y="58" width="70" height="10" fill="#C7CDD6"/><rect x="48" y="22" width="34" height="38" rx="5" fill="#22262B"/><ellipse cx="65" cy="22" rx="17" ry="5" fill="url(#s-metal)"/><text x="65" y="46" text-anchor="middle" fill="#fff" font-size="9">${esc(valTxt)}</text>`;
      } else if (pkgC.includes('0805') || pkgC.includes('1206')) {
        inner = `<rect x="30" y="32" width="70" height="28" rx="7" fill="#C99A5B"/><rect x="30" y="32" width="18" height="28" fill="url(#s-metal)"/><rect x="82" y="32" width="18" height="28" fill="url(#s-metal)"/><text x="65" y="50" text-anchor="middle" fill="#4A3418" font-size="10" font-weight="bold">${esc(valTxt)}</text>`;
      } else if (inst.slug.startsWith('film')) {
        inner = `<rect x="28" y="24" width="74" height="44" rx="4" fill="#C23B22"/><text x="65" y="44" text-anchor="middle" fill="#fff" font-size="10" font-weight="bold">FILM</text><text x="65" y="59" text-anchor="middle" fill="#fff" font-size="9">${esc(valTxt)}</text>`;
      } else if (inst.slug.startsWith('electrolytic')) {
        inner = `<rect x="42" y="14" width="46" height="52" rx="6" fill="#1F2440"/><ellipse cx="65" cy="14" rx="23" ry="7" fill="url(#s-metal)"/><rect x="80" y="18" width="8" height="44" fill="#D8DEE8"/><text x="84" y="40" text-anchor="middle" fill="#333" font-size="8">−</text><text x="60" y="44" text-anchor="middle" fill="#fff" font-size="9" transform="rotate(-90 60 40)">${esc(valTxt)}</text><path d="M52 66 L46 80 M78 66 L84 80" stroke="#C7CDD6" stroke-width="3"/>`;
      } else {
        inner = `<circle cx="65" cy="42" r="27" fill="#D9B380" stroke="#A87F4F"/><circle cx="65" cy="42" r="20" fill="none" stroke="#A87F4F" opacity=".5"/><path d="M55 66 V80 M75 66 V80" stroke="#C7CDD6" stroke-width="4"/><text x="65" y="47" text-anchor="middle" fill="#6E4F26" font-size="11" font-weight="bold">${esc(inst.params.farad ? L.ceramicCode(inst.params.farad).split(' ')[0] : 'CAP')}</text>`;
      }
    } else if (beh === 'sensor-motion' && inst.slug === 'pir-hc-sr501') {
      const mot = (inst.params.motion || 0) > 0.5;
      const domeR = Math.min(def.w, def.h) * 0.3;
      inner = `<circle cx="${def.w * 0.58}" cy="${def.h * 0.4}" r="${domeR}" fill="${mot ? '#F5C16C' : '#EDE6D4'}" stroke="#C9BFA5"/>` +
        `<circle cx="${def.w * 0.58}" cy="${def.h * 0.4}" r="${domeR * 0.7}" fill="none" stroke="#C9BFA5"/>` +
        `<circle cx="${def.w * 0.58}" cy="${def.h * 0.4}" r="${domeR * 0.4}" fill="none" stroke="#C9BFA5"/>` +
        `<rect x="${def.w - 30}" y="${def.h - 22}" width="13" height="14" fill="#D8DEE8" stroke="#9AA3B2"/><rect x="${def.w - 14}" y="${def.h - 22}" width="13" height="14" fill="#D8DEE8" stroke="#9AA3B2"/>` +
        `<rect x="18" y="${def.h - 20}" width="52" height="15" rx="4" fill="#10151B" opacity=".88"/><text x="44" y="${def.h - 9}" text-anchor="middle" fill="#fff" font-size="9" font-weight="bold">${mot ? 'MOTION' : 'PIR'}</text>`;
    } else if (beh === 'gps') {
      inner = `<rect x="14" y="10" width="72" height="60" rx="4" fill="url(#s-gpsPatch)" stroke="#A8A294"/><path d="M14 40 H86 M50 10 V70" stroke="#B9B4A8"/><circle cx="50" cy="40" r="4" fill="#C99700"/>` +
        `<rect x="96" y="14" width="30" height="26" rx="2" fill="#101215"/><text x="111" y="31" text-anchor="middle" fill="#CFD3DA" font-size="8">NEO</text>` +
        `<circle cx="112" cy="60" r="13" fill="url(#s-metal)" stroke="#7D8590"/>` +
        `<rect x="10" y="${def.h - 20}" width="110" height="16" rx="4" fill="#10151B" opacity=".88"/><text x="65" y="${def.h - 8}" text-anchor="middle" fill="#fff" font-size="10">${Math.round(inst.params.sats || 0)} sats${(inst.params.sats || 0) > 0 ? ' · fix' : ''}</text>`;
    } else if (beh === 'breadboard') {
      inner = `<rect class="body-rect" x="2" y="2" width="860" height="260" rx="14" fill="none"/><use href="#bb102-static" width="864" height="264"/>`;
    } else if (beh === 'opamp') {
      const f2 = (v) => v == null ? '—' : v.toFixed(2) + 'V';
      inner = `<text x="${def.w / 2}" y="${def.h / 2 - 14}" text-anchor="middle" fill="var(--text-1)" font-size="12" font-weight="bold">LM358</text>` +
        `<text x="${def.w / 2}" y="${def.h / 2 + 2}" text-anchor="middle" fill="var(--accent-bright)" font-family="monospace" font-size="11">A ${f2(inst.state.out1)}${inst.state.sat1 === 'hi' ? ' SAT↑' : inst.state.sat1 === 'lo' ? ' SAT↓' : ''}</text>` +
        `<text x="${def.w / 2}" y="${def.h / 2 + 18}" text-anchor="middle" fill="var(--accent-bright)" font-family="monospace" font-size="11">B ${f2(inst.state.out2)}${inst.state.sat2 === 'hi' ? ' SAT↑' : inst.state.sat2 === 'lo' ? ' SAT↓' : ''}</text>`;
    } else if (beh === 'comparator') {
      const line = (on, v, tag) => `${tag}: ${on ? '▼ sink' : 'float'}${v != null ? ' ' + v.toFixed(1) + 'V' : ''}`;
      inner = `<text x="${def.w / 2}" y="${def.h / 2 - 14}" text-anchor="middle" fill="var(--text-1)" font-size="12" font-weight="bold">LM393</text>` +
        `<text x="${def.w / 2}" y="${def.h / 2 + 2}" text-anchor="middle" fill="var(--accent-bright)" font-family="monospace" font-size="11">${line(inst.state.on1, inst.state.out1V, 'OUT1')}</text>` +
        `<text x="${def.w / 2}" y="${def.h / 2 + 18}" text-anchor="middle" fill="var(--accent-bright)" font-family="monospace" font-size="11">${line(inst.state.on2, inst.state.out2V, 'OUT2')}</text>`;
    } else if (beh === 'shunt-regulator') {
      inner = `<text x="${def.w / 2}" y="${def.h / 2 - 10}" text-anchor="middle" fill="var(--text-1)" font-size="12" font-weight="bold">TL431</text>` +
        `<text x="${def.w / 2}" y="${def.h / 2 + 8}" text-anchor="middle" fill="var(--accent-bright)" font-family="monospace" font-size="11">K ${inst.state.vk == null ? 'float' : inst.state.vk.toFixed(2) + 'V'} → ${inst.state.target == null ? '—' : inst.state.target.toFixed(2) + 'V'}</text>`;
    } else {
      let sub = inst.state.label || '';
      if (beh === 'battery') sub = (inst.params.chargePct || 80) + '% · ' + (3.0 + (inst.params.chargePct || 80) / 100 * 1.2).toFixed(1) + 'V';
      else if (inst.slug === 'lm7805') sub = inst.state.outV == null ? 'floating in' : 'out ' + inst.state.outV.toFixed(1) + 'V';
      else if (beh === 'sensor-motion') sub = (inst.params.motion || 0) > 0.5 ? 'MOTION' : 'PIR';
      else if (beh === 'thermistor') { const tk2 = (inst.params.tempC || 25) + 273.15; sub = (inst.params.tempC || 25) + '°C · ' + L.fmtOhms(Math.round((inst.params.r0 || 10000) * Math.exp((inst.params.beta || 3950) * (1 / tk2 - 1 / 298.15)))); }
      else if (beh === 'controller') sub = 'mode: ' + (inst.params.mode || 'blink');
      inner = `<text x="${def.w / 2}" y="${def.h / 2 - 2}" text-anchor="middle" fill="var(--text-1)" font-size="12" font-weight="bold">${esc(c.name.slice(0, 22))}</text>` +
        (sub ? `<text x="${def.w / 2}" y="${def.h / 2 + 15}" text-anchor="middle" fill="var(--text-3)" font-size="10">${esc(sub)}</text>` : '');
    }
    const pinLabelColor = bodyTextColor(bodyFill);
    const pinHalo = bodyFill[0] === '#' ? bodyFill : 'var(--surface-2)';
    const pinsHtml = beh === 'breadboard' ? '' : def.pins.map((p) => {
      const xy = pinLocal(def, p.id);
      const pend = st.pendingPin && st.pendingPin.inst === inst.id && st.pendingPin.pin === p.id ? ' pending' : '';
      const edgeL = xy[0] === 0, edgeR = xy[0] === def.w;
      const lx = edgeL ? 11 : edgeR ? def.w - 11 : xy[0];
      const anchor = edgeL ? 'start' : edgeR ? 'end' : 'middle';
      const pinFill = /^GND/i.test(p.id) ? PIN_COLORS.gnd : ((L.pinTagOf && L.PIN_TAG_COLORS[L.pinTagOf(p)[0]]) || PIN_COLORS[p.type] || '#888'); // PA5: poster tag colors, GND≠power
      return `<g class="pin${pend}" data-pin-inst="${inst.id}" data-pin-id="${esc(p.id)}" tabindex="0" role="button" aria-pressed="${pend ? 'true' : 'false'}" aria-label="Pin ${esc(p.id)} ${esc(p.name)} on ${esc(inst.k)}. Press Enter to start or finish a wire."><title>${esc(p.id)} · ${esc(p.name)}${p.desc ? ' — ' + esc(p.desc) : ''}</title><circle cx="${xy[0]}" cy="${xy[1]}" r="10" fill="transparent" pointer-events="all"/><circle cx="${xy[0]}" cy="${xy[1]}" r="6" fill="${pinFill}" stroke="#0b0d10" stroke-width="1.5"/><text x="${lx}" y="${xy[1] + 3}" text-anchor="${anchor}" fill="${pinLabelColor}" paint-order="stroke" stroke="${pinHalo}" stroke-width="2.5" stroke-linejoin="round" font-size="10" font-weight="bold">${esc(p.id)}</text></g>`;
    }).join('');
    return `<g class="comp-body${sel}" data-inst="${inst.id}" transform="${compTransform(inst)}" tabindex="0" role="group" aria-roledescription="part" aria-label="${esc(c.name)}, reference ${esc(inst.k)}${sel ? ', selected' : ''}"${shadowAttr}>${body}${inner}${pinsHtml}</g>`;
  }
  function paintDynamic() {
    const svg = svgRef.current; if (!svg) return;
    const st = S.current;
    const comps = svg.querySelector('#comps-layer');
    const ae0 = document.activeElement;
    let focusPin = null, focusComp = null, focusWire = null;
    if (ae0 && svg.contains(ae0) && ae0.dataset) {
      if (ae0.dataset.pinInst) focusPin = { inst: ae0.dataset.pinInst, pin: ae0.dataset.pinId };
      else if (ae0.dataset.inst) focusComp = ae0.dataset.inst;
      else if (ae0.dataset.wire != null) focusWire = +ae0.dataset.wire;
    }
    // BS D5: selected part paints last (on top) so drags never slide under neighbours.
    if (comps) comps.innerHTML = st.instances.slice().sort((a2, b2) => (a2.id === st.selected ? 1 : 0) - (b2.id === st.selected ? 1 : 0)).map(compVisual).join('');
    svg.dataset.wiring = (st.pendingPin || st.holeMode) ? '1' : '';
    paintWires();
    if (focusPin && comps) { const el = Array.from(comps.querySelectorAll('.pin')).find((n) => n.getAttribute('data-pin-inst') === focusPin.inst && n.getAttribute('data-pin-id') === focusPin.pin); if (el) el.focus({ preventScroll: true }); }
    else if (focusComp && comps) { const el = comps.querySelector('.comp-body[data-inst="' + focusComp + '"]'); if (el) el.focus({ preventScroll: true }); }
    else if (focusWire != null) { const el = Array.from(svg.querySelectorAll('.wire-hit')).find((n) => +n.getAttribute('data-wire') === focusWire); if (el) el.focus({ preventScroll: true }); }
    paintMinimap();
    if (warnRef.current) {
      if (st.warnings && st.warnings.length) { warnRef.current.textContent = st.warnings.join(' '); warnRef.current.classList.add('show'); }
      else warnRef.current.classList.remove('show');
    }
    paintInspectorPins();
    if (clockRef.current) clockRef.current.textContent = 't = ' + (st.simMs / 1000).toFixed(1) + ' s' + (st.short ? ' · SHORT!' : '');
    if (plotRef.current && dockTabRef.current === 'plot') drawPlot(plotRef.current);
    if (st.instances.length) scheduleAutosave(false);
  }
  const dockTabRef = useRef('serial');
  useEffect(() => { dockTabRef.current = dockTab; if (dockTab === 'plot' && plotRef.current) drawPlot(plotRef.current); if (dockTab === 'serial' && serialRef.current) { serialRef.current.textContent = S.current.serial.join('\n') || '— waiting for output —\nPress ▶ Run. Sensor and controller events stream here.'; } }, [dockTab]);
  function paintInspectorPins() {
    const el = pinsRef.current; if (!el) return;
    const st = S.current;
    const inst = instById(st.selected);
    if (!inst || !st.nets) { el.innerHTML = ''; return; }
    const def = compDef(inst.slug);
    if (inst.slug === 'breadboard-830') {
      const seen = [], rows = [];
      S.current.wires.forEach((w) => { [w.a, w.b].forEach((ep) => { if (ep.inst === inst.id && L.bbParseHole(ep.pin) && !seen.includes(ep.pin)) { seen.push(ep.pin); rows.push(ep.pin); } }); });
      el.innerHTML = rows.length ? rows.map((h) => { const ni = S.current.nets.netOf(inst.id, h); const v = ni >= 0 ? S.current.nets.list[ni].volts : null; return `<div class="insp-pin"><span><b>${esc(h)}</b> strip ${esc(L.bbStripKey(h))}</span><span class="mono" style="color:${wireColor(v, false)}">${v == null ? 'float' : v.toFixed(2) + ' V'}</span></div>`; }).join('') : '<p class="small muted">No holes wired yet — click a hole, then a pin (or use hole wiring below).</p>';
      return;
    }
    el.innerHTML = def.pins.map((p) => {
      const ni = st.nets.netOf(inst.id, p.id);
      const v = ni >= 0 ? st.nets.list[ni].volts : null;
      return `<div class="insp-pin"><span><b>${esc(p.id)}</b> ${esc(p.name)}</span><span class="mono" style="color:${wireColor(v, false)}">${v == null ? 'float' : v.toFixed(2) + ' V'}</span></div>`;
    }).join('');
  }
  function drawPlot(pc) {
    const ctx = pc.getContext('2d'); const W = pc.width, H = pc.height;
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(128,128,128,.25)'; ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(0, H * i / 5); ctx.lineTo(W, H * i / 5); ctx.stroke(); }
    if (!S.current.plot.length) { ctx.fillStyle = '#888'; ctx.font = '12px sans-serif'; ctx.fillText('No signal yet — run a circuit with an analog input (A0).', 12, 26); return; }
    ctx.strokeStyle = '#30D158'; ctx.lineWidth = 2; ctx.beginPath();
    S.current.plot.forEach((v, i) => {
      const x = i / 139 * W, y = H - 8 - (Math.max(0, v) / 5.2) * (H - 20);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.fillStyle = '#7DD3FF'; ctx.font = '12px monospace';
    ctx.fillText('A0 = ' + S.current.plot[S.current.plot.length - 1].toFixed(2) + ' V', 10, 16);
  }

  /* ---------- run controls ---------- */
  function stopSim() {
    const st = S.current;
    st.running = false;
    if (st.timer) { clearInterval(st.timer); st.timer = null; }
    setRunningUi(false);
    scheduleAutosave(true);
  }
  function startSim() {
    const st = S.current;
    if (st.running) return;
    st.running = true; setRunningUi(true);
    if (!st.serial.length) logSerial('Schemarick sim boot · 100 ms tick · nodal solver on');
    st.timer = setInterval(() => { try { tick(true); } catch (e) { stopSim(); logSerial('⚠ Simulation error: ' + (e && e.message ? e.message : e)); onToast('Simulation error — see Serial monitor.'); } }, 100);
  }
  function selectInstance(id) {
    S.current.selected = id;
    setSelectedId(id);
    paintDynamic();
  }

  /* ---------- camera (viewBox-based: pan/zoom need zero repaint) ---------- */
  function applyCam() {
    const cam = S.current.cam; const svg = svgRef.current; if (!svg) return;
    cam.k = L.clamp(cam.k, K_MIN, K_MAX);
    const vw = VIEW_W / cam.k, vh = VIEW_H / cam.k;
    cam.x = L.clamp(cam.x, -vw + 120, VIEW_W - 120);
    cam.y = L.clamp(cam.y, -vh + 120, VIEW_H - 120);
    svg.setAttribute('viewBox', `${cam.x} ${cam.y} ${vw} ${vh}`);
    const vp = minimapRef.current && minimapRef.current.querySelector('#mm-viewport');
    if (vp) { vp.setAttribute('x', cam.x); vp.setAttribute('y', cam.y); vp.setAttribute('width', vw); vp.setAttribute('height', vh); }
    if (zoomLabelRef.current) zoomLabelRef.current.textContent = Math.round(cam.k * 100) + '%';
  }
  function zoomAtWorld(wx, wy, factor) {
    const cam = S.current.cam, k2 = L.clamp(cam.k * factor, K_MIN, K_MAX), r = cam.k / k2;
    cam.x = wx - (wx - cam.x) * r; cam.y = wy - (wy - cam.y) * r; cam.k = k2; applyCam();
  }
  function pointToWorld(cx, cy, el) {
    const target = el || svgRef.current; if (!target) return [0, 0];
    try { const m = target.getScreenCTM(); if (m) { const p = new DOMPoint(cx, cy).matrixTransform(m.inverse()); return [p.x, p.y]; } } catch (e) {}
    const r = target.getBoundingClientRect(), cam = S.current.cam;
    const vw = VIEW_W / cam.k, vh = VIEW_H / cam.k;
    const s = Math.min(r.width / vw, r.height / vh);
    return [cam.x + (cx - r.left - (r.width - vw * s) / 2) / s, cam.y + (cy - r.top - (r.height - vh * s) / 2) / s];
  }
  function zoomAtClient(cx, cy, f) { const [wx, wy] = pointToWorld(cx, cy); zoomAtWorld(wx, wy, f); }
  function worldPerPx() {
    const el = svgRef.current; if (!el) return 1;
    const r = el.getBoundingClientRect(), cam = S.current.cam;
    return Math.min(r.width / (VIEW_W / cam.k), r.height / (VIEW_H / cam.k)) || 1;
  }
  function toggleSnap() { S.current.snap = !S.current.snap; setSnapUi(S.current.snap); onToast('Grid snap ' + (S.current.snap ? 'on (5 units)' : 'off')); }
  function onMmDown(e) {
    const [wx, wy] = pointToWorld(e.clientX, e.clientY, minimapRef.current);
    centreCamAt(wx, wy);
    mmDragRef.current = e.pointerId;
    try { minimapRef.current.setPointerCapture(e.pointerId); } catch (err) {}
  }
  function onMmMove(e) {
    if (mmDragRef.current !== e.pointerId) return;
    const [wx, wy] = pointToWorld(e.clientX, e.clientY, minimapRef.current);
    centreCamAt(wx, wy);
  }
  function endMm(e) { if (mmDragRef.current === e.pointerId) mmDragRef.current = null; }
  function zoomCentre(f) { const cam = S.current.cam; zoomAtWorld(cam.x + VIEW_W / cam.k / 2, cam.y + VIEW_H / cam.k / 2, f); }
  function resetCam() { S.current.cam = { x: 0, y: 0, k: 1 }; applyCam(); }
  function reset100Centre() { const cam = S.current.cam; zoomAtWorld(cam.x + VIEW_W / cam.k / 2, cam.y + VIEW_H / cam.k / 2, 1 / cam.k); }
  function fitView(pad = 40) {
    const insts = S.current.instances;
    if (!insts.length) { resetCam(); return; }
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    insts.forEach((i) => { const d = effDims(i); minX = Math.min(minX, i.x); minY = Math.min(minY, i.y); maxX = Math.max(maxX, i.x + d.w); maxY = Math.max(maxY, i.y + d.h); });
    const bw = Math.max(50, maxX - minX), bh = Math.max(50, maxY - minY);
    const k = L.clamp(Math.min(VIEW_W / (bw + 2 * pad), VIEW_H / (bh + 2 * pad)), K_MIN, K_MAX);
    S.current.cam = { k, x: (minX + maxX) / 2 - VIEW_W / k / 2, y: (minY + maxY) / 2 - VIEW_H / k / 2 };
    applyCam();
  }
  function paintMinimap() {
    const mm = minimapRef.current; if (!mm) return;
    const st2 = S.current;
    // BS H1: frame the minimap on content ∪ current viewport so low zoom stays usable.
    try {
      const cam = st2.cam;
      let x0 = cam.x, y0 = cam.y, x1 = cam.x + VIEW_W / cam.k, y1 = cam.y + VIEW_H / cam.k;
      st2.instances.forEach((i) => { const d = effDims(i); x0 = Math.min(x0, i.x); y0 = Math.min(y0, i.y); x1 = Math.max(x1, i.x + d.w); y1 = Math.max(y1, i.y + d.h); });
      const padX = (x1 - x0) * 0.08 + 20, padY = (y1 - y0) * 0.08 + 20;
      if (!mmDragRef.current) mm.setAttribute('viewBox', `${(x0 - padX).toFixed(1)} ${(y0 - padY).toFixed(1)} ${(x1 - x0 + padX * 2).toFixed(1)} ${(y1 - y0 + padY * 2).toFixed(1)}`); // PB4: freeze frame during minimap drag
    } catch (e) {}
    const comps = mm.querySelector('#mm-comps'); const wires = mm.querySelector('#mm-wires');
    if (comps) comps.innerHTML = st2.instances.map((i) => { const d = effDims(i); const sel = st2.selected === i.id; const fill = PCB_BODY[i.slug] || 'var(--surface-2)'; return `<rect x="${i.x}" y="${i.y}" width="${d.w}" height="${d.h}" rx="18" fill="${fill}" stroke="${sel ? '#fff' : 'rgba(128,128,128,.5)'}" stroke-width="1.5" vector-effect="non-scaling-stroke" opacity="0.9" pointer-events="none"/>`; }).join('');
    if (wires) wires.innerHTML = st2.wires.map((w) => { const a = instById(w.a.inst), b = instById(w.b.inst); if (!a || !b) return ''; const pa = pinPosOf(a, w.a.pin), pb = pinPosOf(b, w.b.pin); const ni = st2.nets ? st2.nets.netOf(w.a.inst, w.a.pin) : -1; const vv = ni >= 0 && st2.nets.list[ni] ? st2.nets.list[ni].volts : null; return `<line x1="${pa[0]}" y1="${pa[1]}" x2="${pb[0]}" y2="${pb[1]}" stroke="${wireColor(vv, st2.short)}" stroke-width="1.25" vector-effect="non-scaling-stroke" opacity="0.75" pointer-events="none"/>`; }).join('');
  }
  function centreCamAt(wx, wy) { const cam = S.current.cam; cam.x = wx - VIEW_W / cam.k / 2; cam.y = wy - VIEW_H / cam.k / 2; applyCam(); }

  /* ---------- init ---------- */
  useEffect(() => {
    mountedRef.current = true;
    const st = S.current;
    let ok = false;
    if (shareState) {
      try {
        const json = decodeURIComponent(escape(atob(shareState.replace(/-/g, '+').replace(/_/g, '/'))));
        ok = loadCircuitData(JSON.parse(json), 'shared link');
        if (ok) onToast('Shared circuit loaded.');
      } catch (e) { onToast('Could not decode shared circuit link.'); }
    }
    if (!ok && presetId) {
      const p = D.PRESETS.find((x) => x.id === presetId);
      if (p) { loadPreset(p); ok = true; }
    }
    if (!ok && addSlug && bySlug.has(addSlug)) {
      loadPreset(D.PRESETS[0]); ok = true;
      const inst = newInstance(addSlug, 620, 300, {});
      if (inst) { selectInstance(inst.id); onToast('Added ' + bySlug.get(addSlug).name + ' — click a pin, then another pin to wire.'); }
    }
    if (!ok && !addSlug && !presetId) {
      try {
        const raw = localStorage.getItem('schemarick:autosave');
        if (raw) {
          const saved = JSON.parse(raw);
          if (saved && Array.isArray(saved.instances) && saved.instances.length) {
            ok = loadCircuitData(saved, 'autosaved circuit');
            if (ok) onToast('Restored your last circuit — Reset for a starter preset.');
          }
        }
      } catch (e) {}
    }
    if (!ok) loadPreset(D.PRESETS[0]);
    tick(false);
    applyCam();
    let autoTimer = null;
    if (presetId && !tutor && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) { // CJ: tutor waits for the learner to press Run
      autoTimer = setTimeout(() => { if (mountedRef.current) startSim(); }, 350);
    }
    return () => { mountedRef.current = false; if (autoTimer) clearTimeout(autoTimer); stopSim(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* wheel zoom (native non-passive so the page doesn't zoom) */
  useEffect(() => {
    const svg = svgRef.current; if (!svg) return;
    const h = (e) => { e.preventDefault(); const normF = e.deltaMode === 1 ? 0.05 : e.deltaMode === 2 ? 0.5 : 0.0015; zoomAtClient(e.clientX, e.clientY, Math.exp(-e.deltaY * normF)); };
    svg.addEventListener('wheel', h, { passive: false });
    return () => svg.removeEventListener('wheel', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* delete key + camera keys (component-mounted only) */
  useEffect(() => {
    const onKey = (e) => {
      const ae = document.activeElement; const tag = (ae && ae.tagName) || '';
      const typing = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || (ae && ae.isContentEditable);
      if (e.key === 'Escape' && S.current.pendingPin) { S.current.pendingPin = null; paintDynamic(); setBump((b) => b + 1); onToast('Wiring cancelled.'); return; }
      if (e.code === 'Space' && !typing && tag !== 'BUTTON' && !(ae && ae.classList && ae.classList.contains && (ae.classList.contains('pin') || ae.classList.contains('comp-body')))) {
        if (!e.repeat) { spaceRef.current = true; e.preventDefault(); }
        return;
      }
      if (typing) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
      if (e.key === 'r' || e.key === 'R') { if (S.current.selected) rotateInstance(S.current.selected, e.shiftKey ? -1 : 1); return; }
      if (e.key === 'g' || e.key === 'G') { toggleSnap(); return; }
      if (e.key === '+' || e.key === '=') { zoomCentre(1.25); return; }
      if (e.key === '-' || e.key === '_') { zoomCentre(1 / 1.25); return; }
      if (e.key === '0') { reset100Centre(); return; }
      if (e.key === 'f' || e.key === 'F') { fitView(); return; }
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      const st = S.current;
      if (st.selWire != null && st.wires[st.selWire]) { pushUndo(); st.wires.splice(st.selWire, 1); st.selWire = null; tick(false); onToast('Wire deleted — Ctrl+Z to undo.'); }
      else if (st.selected) {
        const id = st.selected;
        pushUndo();
        st.instances = st.instances.filter((i) => i.id !== id);
        st.wires = st.wires.filter((w) => w.a.inst !== id && w.b.inst !== id);
        st.selected = null; setSelectedId(null);
        tick(false); onToast('Part deleted — Ctrl+Z to undo.');
      }
    };
    const onKeyUp = (e) => { if (e.code === 'Space') spaceRef.current = false; };
    const onBlur = () => { spaceRef.current = false; pointersRef.current.clear(); pinchRef.current = null; panRef.current = null; dragRef.current = null; };
    const onWinPointerEnd = (e) => { pointersRef.current.delete(e.pointerId); if (mmDragRef.current === e.pointerId) mmDragRef.current = null; }; // PB4 P0: prune leaked pointers even when up lands outside the SVG
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('pointerup', onWinPointerEnd);
    window.addEventListener('pointercancel', onWinPointerEnd);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKeyUp); window.removeEventListener('blur', onBlur); window.removeEventListener('pointerup', onWinPointerEnd); window.removeEventListener('pointercancel', onWinPointerEnd); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- pointer interaction ---------- */
  function svgPoint(e) { return pointToWorld(e.clientX, e.clientY); }
  // BU P2-2: one validator for every wiring entry point. Returns a reason string, or null on success.
  function tryAddWire(A, B) {
    const st = S.current;
    if (A.inst === B.inst && A.pin === B.pin) return 'Pick two different pins.';
    const ia = instById(A.inst), ib = instById(B.inst);
    if (ia && ib && ia.id === ib.id && ia.slug === 'breadboard-830') {
      const sa = L.bbStripKey(A.pin), sb = L.bbStripKey(B.pin);
      if (sa && sa === sb) return 'Those holes are already the same strip — no wire needed.';
    }
    const dup = st.wires.some((w) => (w.a.inst === A.inst && w.a.pin === A.pin && w.b.inst === B.inst && w.b.pin === B.pin) || (w.b.inst === A.inst && w.b.pin === A.pin && w.a.inst === B.inst && w.a.pin === B.pin));
    if (dup) return 'Those two are already wired.';
    pushUndo();
    st.wires.push({ a: A, b: B });
    try { evaluateTutor(); } catch (e) {}
    return null;
  }
  function togglePin(instId, pinId) {
    const st = S.current;
    if (!st.pendingPin) {
      st.pendingPin = { inst: instId, pin: pinId };
      const inst = instById(instId);
      onToast('Wiring from ' + (inst ? inst.k : instId) + ':' + pinId + ' — click a target pin (Esc cancels)');
    } else {
      if (!(st.pendingPin.inst === instId && st.pendingPin.pin === pinId)) {
        const reason = tryAddWire(st.pendingPin, { inst: instId, pin: pinId });
        if (reason) onToast(reason);
      }
      st.pendingPin = null;
      tick(false);
    }
    paintDynamic();
    setBump((b) => b + 1);
  }
  function onSvgPointerDown(e) {
    const st = S.current;
    if (e.pointerType === 'mouse' && e.button > 1 && e.button !== 1) return; // PB4: right-click never starts gestures
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { svgRef.current.setPointerCapture(e.pointerId); } catch (err) {} // PB4 P0: capture EVERY pointer (pin/wire/hole branches leak → phantom pinch)
    const pts = [...pointersRef.current.values()];
    if (pts.length === 2) {
      if (dragRef.current && dragRef.current.moved && dragRef.current.snapshot) pushUndo(dragRef.current.snapshot); // PB4: drag→pinch commits its undo
      dragRef.current = null; panRef.current = null;
      pinchRef.current = { prevD: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1, prevMidX: (pts[0].x + pts[1].x) / 2, prevMidY: (pts[0].y + pts[1].y) / 2 };
      try { svgRef.current.setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }
    if (pts.length > 2) return;
    if (spaceRef.current || e.button === 1) {
      panRef.current = { pointerId: e.pointerId, lastX: e.clientX, lastY: e.clientY, sx: e.clientX, sy: e.clientY, moved: true, bg: false };
      try { svgRef.current.setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }
    const pinEl = e.target.closest('.pin');
    if (pinEl) { togglePin(pinEl.getAttribute('data-pin-inst'), pinEl.getAttribute('data-pin-id')); return; }
    const wireEl = e.target.closest('.wire-hit, .wire');
    if (wireEl) { st.selWire = +wireEl.getAttribute('data-wire'); st.selected = null; setSelectedId(null); paintDynamic(); return; }
    const compEl = e.target.closest('.comp-body');
    if (compEl) {
      const id = compEl.getAttribute('data-inst'); const inst = instById(id);
      if (inst.slug === 'breadboard-830' && !inst.rot) {
        const pt0 = svgPoint(e);
        const hole = L.bbNearestHole(pt0[0] - inst.x, pt0[1] - inst.y, Math.max(8, 12 / worldPerPx())); // BU P1-2: ~12px screen tolerance at any zoom
        // Hole wiring is explicit: hole mode, a pending wire, or Alt-click. Normal drag selects/moves.
        if (hole && (holeMode || st.pendingPin || e.altKey)) { selectInstance(id); togglePin(id, hole); return; }
      }
      selectInstance(id);
      const pt = svgPoint(e);
      dragRef.current = { id, dx: pt[0] - inst.x, dy: pt[1] - inst.y, pointerId: e.pointerId, moved: false, startX: pt[0], startY: pt[1], snapshot: snapshotCircuit() };
      try { svgRef.current.setPointerCapture(e.pointerId); } catch (err) {}
      return;
    }
    // background: pan candidate — deselect deferred to pointerup if it was really a click
    panRef.current = { pointerId: e.pointerId, lastX: e.clientX, lastY: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, bg: true };
    try { svgRef.current.setPointerCapture(e.pointerId); } catch (err) {}
  }
  function onSvgPointerMove(e) {
    const st = S.current;
    if (pointersRef.current.has(e.pointerId)) pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pinch = pinchRef.current;
    if (pinch && pointersRef.current.size >= 2) {
      const pts = [...pointersRef.current.values()];
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const midX = (pts[0].x + pts[1].x) / 2, midY = (pts[0].y + pts[1].y) / 2;
      const wpp = worldPerPx();
      st.cam.x -= (midX - pinch.prevMidX) / wpp; st.cam.y -= (midY - pinch.prevMidY) / wpp;
      zoomAtClient(midX, midY, d / pinch.prevD);
      pinch.prevD = d; pinch.prevMidX = midX; pinch.prevMidY = midY;
      return;
    }
    st.mouseXY = svgPoint(e);
    const pan = panRef.current;
    if (pan && e.pointerId === pan.pointerId) {
      const wpp = worldPerPx();
      st.cam.x -= (e.clientX - pan.lastX) / wpp; st.cam.y -= (e.clientY - pan.lastY) / wpp;
      if (Math.hypot(e.clientX - (pan.sx != null ? pan.sx : pan.lastX), e.clientY - (pan.sy != null ? pan.sy : pan.lastY)) > 3) pan.moved = true; // PB4: cumulative, not per-event
      pan.lastX = e.clientX; pan.lastY = e.clientY; applyCam();
      if (st.pendingPin) paintWires();
      return;
    }
    const drag = dragRef.current;
    if (drag && e.pointerId === drag.pointerId) {
      const inst = instById(drag.id); if (!inst) return;
      if (!drag.moved && Math.hypot(st.mouseXY[0] - drag.startX, st.mouseXY[1] - drag.startY) > 2) drag.moved = true;
      const snapF = st.snap ? (v) => Math.round(v / 5) * 5 : (v) => Math.round(v);
      const ed = effDims(inst);
      inst.x = L.clamp(snapF(st.mouseXY[0] - drag.dx), -60, 980 - ed.w);
      inst.y = L.clamp(snapF(st.mouseXY[1] - drag.dy), -30, 620 - ed.h);
      const g = svgRef.current.querySelector(`[data-inst="${drag.id}"]`);
      if (g) g.setAttribute('transform', compTransform(inst));
      paintWires();
    } else if (st.pendingPin) paintWires();
  }
  function endDrag(e) {
    const st = S.current;
    if (e && e.pointerId != null) pointersRef.current.delete(e.pointerId);
    if (pinchRef.current && pointersRef.current.size < 2) {
      pinchRef.current = null; dragRef.current = null;
      // PB4: surviving finger continues as a pan instead of going dead.
      const survivor = [...pointersRef.current.entries()][0];
      panRef.current = survivor ? { pointerId: survivor[0], lastX: survivor[1].x, lastY: survivor[1].y, sx: survivor[1].x, sy: survivor[1].y, moved: true, bg: false } : null;
      paintWires(); return;
    }
    const pan = panRef.current;
    if (pan && (!e || e.pointerId == null || e.pointerId === pan.pointerId)) {
      if (pan.bg && !pan.moved) { st.selected = null; st.selWire = null; setSelectedId(null); paintDynamic(); }
      panRef.current = null; return;
    }
    if (dragRef.current && (!e || e.pointerId == null || e.pointerId === dragRef.current.pointerId)) {
      const drag = dragRef.current;
      if (drag.moved && drag.snapshot) pushUndo(drag.snapshot);
      dragRef.current = null; tick(false);
    }
  }
  function onSvgKeyDown(e) {
    const cam = S.current.cam;
    const pinEl = e.target.closest && e.target.closest('.pin');
    const wireEl = e.target.closest && e.target.closest('.wire-hit');
    const compEl = e.target.closest && e.target.closest('.comp-body');
    if (e.key === 'Enter' || e.key === ' ') {
      if (pinEl) { togglePin(pinEl.getAttribute('data-pin-inst'), pinEl.getAttribute('data-pin-id')); e.preventDefault(); return; }
      if (wireEl) { S.current.selWire = +wireEl.getAttribute('data-wire'); S.current.selected = null; setSelectedId(null); paintWires(); e.preventDefault(); return; }
      if (compEl) { selectInstance(compEl.getAttribute('data-inst')); e.preventDefault(); return; }
    }
    // Arrows nudge the focused/selected part; pan camera only when the SVG itself has focus.
    const partId = pinEl ? pinEl.getAttribute('data-pin-inst') : compEl ? compEl.getAttribute('data-inst') : null;
    if (partId && e.key.indexOf('Arrow') === 0) {
      const inst = instById(S.current.selected || partId); if (!inst) return;
      const stepN = e.shiftKey ? 1 : (S.current.snap ? 5 : 1);
      if (e.key === 'ArrowLeft') inst.x -= stepN;
      else if (e.key === 'ArrowRight') inst.x += stepN;
      else if (e.key === 'ArrowUp') inst.y -= stepN;
      else if (e.key === 'ArrowDown') inst.y += stepN;
      const g = svgRef.current.querySelector('.comp-body[data-inst="' + inst.id + '"]');
      if (g) g.setAttribute('transform', compTransform(inst));
      paintWires(); scheduleAutosave(false); e.preventDefault();
      return;
    }
    const step = VIEW_W / cam.k * 0.1 * (e.shiftKey ? 5 : 1);
    if (e.key === 'ArrowLeft') { cam.x -= step; applyCam(); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { cam.x += step; applyCam(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { cam.y -= step; applyCam(); e.preventDefault(); }
    else if (e.key === 'ArrowDown') { cam.y += step; applyCam(); e.preventDefault(); }
  }

  /* ---------- inspector ---------- */
  const st = S.current;
  const selInst = selectedId ? instById(selectedId) : null;
  const selWireObj = st.selWire != null ? st.wires[st.selWire] : null;
  const selWireA = selWireObj ? instById(selWireObj.a.inst) : null;
  const selWireB = selWireObj ? instById(selWireObj.b.inst) : null;
  const selWireNet = selWireObj && st.nets ? st.nets.netOf(selWireObj.a.inst, selWireObj.a.pin) : -1;
  const selWireV = selWireNet >= 0 && st.nets.list[selWireNet] ? st.nets.list[selWireNet].volts : null;
  const pinOpts = [];
  st.instances.forEach((i2) => compDef(i2.slug).pins.forEach((p) => pinOpts.push({ inst: i2, pin: p })));
  // Keyboard-accessible breadboard holes: only the selected board, to keep the menus small.
  st.instances.forEach((i2) => {
    if (i2.slug === 'breadboard-830' && i2.id === selectedId)
      L.bbAllHoles().forEach((h) => pinOpts.push({ inst: i2, pin: { id: h, name: 'hole · ' + L.bbStripKey(h), type: 'signal' } }));
  });
  void bump;
  const inspector = (
    <>
      {selWireObj ? (<>
        <h3 style={{ margin: '0 0 2px', fontSize: 15 }}>Wire</h3>
        <p className="small muted" style={{ margin: '0 0 8px' }}><span className="mono">{selWireA ? selWireA.k : '?'}:{selWireObj.a.pin}</span> → <span className="mono">{selWireB ? selWireB.k : '?'}:{selWireObj.b.pin}</span></p>
        <div className="insp-pin"><span>Net voltage</span><span className="mono" style={{ color: wireColor(selWireV, st.short) }}>{selWireV == null ? 'floating' : selWireV.toFixed(2) + ' V'}</span></div>
        <div style={{ display: 'flex', gap: 7, margin: '10px 0' }}>
          <button className="btn btn-sm btn-danger" onClick={() => {
            pushUndo();
            S.current.wires.splice(st.selWire, 1); st.selWire = null;
            tick(false); setBump((b) => b + 1); onToast('Wire deleted — Ctrl+Z to undo.');
          }}>Delete wire</button>
        </div>
        <p className="small muted">Click a part to inspect it, or press Esc to clear this selection.</p>
      </>) : selInst ? (<>
        <h3 style={{ margin: '0 0 2px', fontSize: 15 }}>{compDef(selInst.slug).c.name}</h3>
        <p className="small muted" style={{ margin: '0 0 8px' }}>ref <span className="mono">{selInst.k}</span> · <a href={BASE_NOSLASH + '/c/' + selInst.slug}>article ↗</a></p>
        {compDef(selInst.slug).c.sim.behavior === 'controller' && (
          <div className="ctl-row"><label>Sketch mode</label>
            <select value={selInst.params.mode || 'blink'} onChange={(e) => {
              selInst.params.mode = e.target.value;
              S.current.sketchStopped = false;
              // BQ P1-9: single lifecycle reset — used by both Run and mode switch.
              S.current._runner = null; S.current._runnerSrc = undefined; S.current._serBuf = ''; S.current._sketchT0 = S.current.simMs;
              selInst._pinModes = {};
              if (e.target.value === 'sketch') selInst.params.sketchSource = S.current.code || code;
              const nc = CODE_BY_MODE[e.target.value] || code;
              S.current.code = nc; S.current.codeTitle = 'main.ino — ' + e.target.value;
              setCode(nc); setCodeTitle(S.current.codeTitle);
              tick(false); setBump((b) => b + 1);
              onToast('Sketch mode: ' + e.target.options[e.target.selectedIndex].text);
            }}>
              {[['sketch', 'My sketch (code editor)'], ['blink', 'Blink LED (D9/D13)'], ['traffic', 'Traffic light (D9/D10/D11)'], ['servoFollow', 'Servo from A0'], ['sensorLog', 'Env sensor → Serial + OLED'], ['ultrasonic', 'Ultrasonic zones (D5/D6/D7)'], ['ldrDimmer', 'LDR → PWM dimmer'], ['burglar', 'PIR alarm (D2 in)'], ['analogLog', 'Analog logger (A0)']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select></div>)}
        {((compDef(selInst.slug).c.sim.controls) || []).map((ctl) => {
          const val = selInst.params[ctl.id];
          const onParam = (e) => {
            if (ctl.kind === 'toggle') selInst.params[ctl.id] = e.target.checked ? 1 : 0;
            else if (ctl.kind === 'text') selInst.params[ctl.id] = e.target.value;
            else if (ctl.kind === 'logselect') selInst.params[ctl.id] = ctl.min * Math.pow(ctl.max / ctl.min, parseFloat(e.target.value) / 1000);
            else selInst.params[ctl.id] = parseFloat(e.target.value);
            tick(false); setBump((b) => b + 1);
          };
          if (ctl.kind === 'toggle') return <div className="ctl-row" key={ctl.id}><label><input type="checkbox" checked={(val || 0) > 0.5} onChange={onParam} /> {ctl.label}</label></div>;
          if (ctl.kind === 'text') return <div className="ctl-row" key={ctl.id}><label>{ctl.label}</label><input className="txt-in" type="text" aria-label={ctl.label} value={val || ''} onChange={onParam} /></div>;
          if (ctl.kind === 'logselect') {
            const idx = Math.round(Math.log(Math.max(val || ctl.def, ctl.min) / ctl.min) / Math.log(ctl.max / ctl.min) * 1000);
            return <div className="ctl-row" key={ctl.id}><label>{ctl.label}</label><input type="range" aria-label={ctl.label} min="0" max="1000" step="1" value={idx} style={{ '--fill': (idx / 10) + '%' }} onChange={onParam} /><output aria-live="polite">{fmtCtlValue(ctl, val)}</output></div>;
          }
          return <div className="ctl-row" key={ctl.id}><label>{ctl.label}</label><input type="range" aria-label={ctl.label} min={ctl.min} max={ctl.max} step={ctl.step || (ctl.max - ctl.min) / 100} value={val} style={{ '--fill': ((val - ctl.min) / (ctl.max - ctl.min) * 100) + '%' }} onChange={onParam} /><output aria-live="polite">{fmtCtlValue(ctl, val)}</output></div>;
        })}
        <div style={{ display: 'flex', gap: 7, margin: '10px 0' }}>
          <button className="btn btn-sm" onClick={() => {
            pushUndo();
            const copy = newInstance(selInst.slug, selInst.x + 40, selInst.y + 40, JSON.parse(JSON.stringify(selInst.params)), selInst.k + '_' + S.current.counter, selInst.rot || 0);
            if (copy) { selectInstance(copy.id); tick(false); onToast('Duplicated — Ctrl+Z to undo.'); }
          }}>Duplicate</button>
          <button className="btn btn-sm btn-danger" onClick={() => {
            const id = selInst.id;
            pushUndo();
            S.current.instances = S.current.instances.filter((i) => i.id !== id);
            S.current.wires = S.current.wires.filter((w) => w.a.inst !== id && w.b.inst !== id);
            S.current.selected = null; setSelectedId(null);
            tick(false); onToast('Part deleted — Ctrl+Z to undo.');
          }}>Delete</button>
        </div>
        {selInst.slug === 'breadboard-830' && (<>
          <h4 style={{ margin: '12px 0 4px' }}>Wire holes</h4>
          <div style={{ display: 'grid', gap: 7 }}>
            <input className="txt-in mono" list="bb-hole-list" aria-label="Hole A" placeholder="a17" value={holeFrom} onChange={(e) => setHoleFrom(e.target.value.trim().toLowerCase())} />
            <input className="txt-in mono" list="bb-hole-list" aria-label="Hole B" placeholder="e17" value={holeTo} onChange={(e) => setHoleTo(e.target.value.trim().toLowerCase())} />
            <button className="btn btn-sm btn-primary" onClick={() => {
              if (!L.bbParseHole(holeFrom) || !L.bbParseHole(holeTo)) { onToast('Hole names look like a17, e17, tpa1 (rail).'); return; }
              const reason = tryAddWire({ inst: selInst.id, pin: holeFrom }, { inst: selInst.id, pin: holeTo });
              if (reason) { onToast(reason); return; }
              tick(false); setBump((b) => b + 1); onToast('Hole ' + holeFrom + ' → ' + holeTo + ' wired.');
            }}>Connect holes</button>
          </div>
          <p className="small muted" style={{ margin: '5px 0 0' }}>a–e are one strip, f–j another; rails run <span className="mono">tpa1…tpa25</span>. Click a hole, then a pin, to wire off-board.</p>
        </>)}
        <h4 style={{ margin: '12px 0 4px' }}>Pin voltages</h4><div ref={pinsRef} />
      </>) : <p className="small muted" style={{ marginTop: 4 }}>Nothing selected. Click a part to edit its sliders (sensor values, servo target, resistances…).</p>}
      <h4 style={{ margin: '16px 0 6px' }}>Connect pins (keyboard)</h4>
      <div style={{ display: 'grid', gap: 7 }}>
        <select aria-label="From pin" value={wireFrom} onChange={(e) => setWireFrom(e.target.value)}>
          <option value="">From pin…</option>
          {pinOpts.map((o) => { const key = o.inst.id + '::' + o.pin.id; return <option key={key} value={key}>{o.inst.k} · {o.pin.id} ({o.pin.name})</option>; })}
        </select>
        <select aria-label="To pin" value={wireTo} onChange={(e) => setWireTo(e.target.value)}>
          <option value="">To pin…</option>
          {pinOpts.map((o) => { const key = o.inst.id + '::' + o.pin.id; return <option key={key} value={key}>{o.inst.k} · {o.pin.id} ({o.pin.name})</option>; })}
        </select>
        <button className="btn btn-sm btn-primary" onClick={() => {
          const a = pinOpts.find((o) => o.inst.id + '::' + o.pin.id === wireFrom);
          const b = pinOpts.find((o) => o.inst.id + '::' + o.pin.id === wireTo);
          if (!a || !b) { onToast('Pick two different pins.'); return; }
          const reason = tryAddWire({ inst: a.inst.id, pin: a.pin.id }, { inst: b.inst.id, pin: b.pin.id });
          if (reason) { onToast(reason); return; }
          tick(false); onToast('Wired ' + a.inst.k + ':' + a.pin.id + ' → ' + b.inst.k + ':' + b.pin.id);
        }}>Connect</button>
      </div>
      <p className="small muted">Or click two pins on the canvas. Mouse users: drag parts by their body.</p>
    </>
  );

  const paletteItems = D.CATEGORIES.map((cat) => {
    const items = D.CORE.filter((c) => c.cat === cat && (!palFilter || norm(c.name + ' ' + c.slug).indexOf(norm(palFilter)) !== -1));
    const ic = catIcon(cat);
    return (
      <div key={cat}>
        {items.length > 0 && <div className="nav-sec" style={{ margin: '10px 4px 4px' }}>{cat}</div>}
        {items.map((c) => (
          <button key={c.slug} className="pal-item" onClick={() => {
            const n2 = S.current.instances.length;
            pushUndo();
            const inst = c.slug === 'breadboard-830'
              ? newInstance(c.slug, 30, 330, {})
              : newInstance(c.slug, 70 + (n2 * 37) % 560, 60 + (n2 * 53) % 380, {});
            if (inst) { selectInstance(inst.id); tick(false); onToast('Added ' + c.name + ' — click a pin, then a target pin.'); }
          }}>
            <span className="dot" style={{ background: ic[1] }} />{c.name}<small>{(c.pins || []).length}p</small>
          </button>))}
      </div>);
  });

  return (
    <div className="view-wide">
      <datalist id="bb-hole-list">{L.bbAllHoles().map((h) => <option key={h} value={h} />)}</datalist>
      <div className="studio-head">
        <h2>Circuit Studio</h2><span className="muted small">Click pin → click pin to wire · drag parts · Esc cancels</span>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <select id="preset-sel" aria-label="Starter circuit" value={st.presetId || D.PRESETS[0].id} onChange={(e) => {
            const p = D.PRESETS.find((x) => x.id === e.target.value);
            if (!p) return;
            if (S.current.instances.length && !window.confirm('Load “' + p.title + '”? This replaces the current circuit — Ctrl+Z undoes it.')) { e.target.value = S.current.presetId || D.PRESETS[0].id; return; }
            pushUndo(); stopSim(); loadPreset(p); tick(false); markLoaded(); onToast(p.title + ' loaded — press ▶ Run sim');
          }}>
            {D.PRESETS.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
          <button className="btn btn-sm" title="Reset to the starter preset (undo with Ctrl+Z)" onClick={() => { if (!window.confirm('Reset to the starter circuit? Current wiring is replaced — Ctrl+Z undoes it.')) return; pushUndo(); const p = D.PRESETS.find((x) => x.id === S.current.presetId) || D.PRESETS[0]; stopSim(); loadPreset(p); tick(false); onToast('Starter circuit loaded — Ctrl+Z to undo.'); }}>↺ Reset</button>
          <button className={'btn btn-sm ' + (runningUi ? '' : 'btn-green')} onClick={() => {
            if (runningUi) { stopSim(); onToast('Simulation paused at t=' + (S.current.simMs / 1000).toFixed(1) + 's'); }
            else { startSim(); onToast('Running — drag sensor sliders in the Inspector while it runs.'); }
          }}>{runningUi ? '❚❚ Pause sim' : '▶ Run sim'}</button>
          <button className="btn btn-sm" onClick={() => { tick(true); setBump((b) => b + 1); }}>Step</button>
          <span className="mono small" id="sim-clock" ref={clockRef}>t = 0.0 s</span>
        </span>
      </div>
      {tutor && LEARN && (() => {
        const tc = (concept && LEARN.byId(concept)) || LEARN.forPreset(presetId);
        if (!tc) return null;
        const steps = tc.steps && tc.steps.length ? tc.steps : [tc.blurb];
        const curStep = Math.min(tutorStep, steps.length - 1);
        const stepDone = tutorRef.current.done.has(tc.id + ':' + curStep);
        const curChecks = tutorCheckList(tc, curStep);
        return (
          <div className="wire-hint" role="status" style={{ background: 'rgba(191,90,242,.13)', color: 'var(--purple)', borderBottomColor: 'rgba(191,90,242,.35)' }}>
            <span>🎓 <b>{tc.title}</b> — step {curStep + 1}/{steps.length}{stepDone ? ' ✓' : ''}: {steps[curStep]}{curChecks.length > 0 && !stepDone ? ' (auto-advances when done)' : ''}</span>
            <span style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
              <button className="btn btn-sm" disabled={tutorStep === 0} onClick={() => gotoTutorStep(tutorRef.current.step - 1)}>← Prev</button>
              <button className="btn btn-sm btn-green" onClick={() => { startSim(); }}>▶ Run</button>
              {tutorStep < steps.length - 1
                ? <button className="btn btn-sm btn-primary" onClick={() => gotoTutorStep(tutorRef.current.step + 1)}>Next →</button>
                : <><a className="btn btn-sm btn-primary" href={BASE_NOSLASH + '/quiz?concept=' + tc.id}>Take the quiz</a><button className="btn btn-sm" onClick={() => { try { const p = JSON.parse(localStorage.getItem('schemarick:learn:v1') || '{}'); p.done = p.done || {}; p.done[tc.id] = true; localStorage.setItem('schemarick:learn:v1', JSON.stringify(p)); } catch (e) {} onToast('Concept marked done — see Learn.'); }}>Mark done ✓</button></>}
              <a className="btn btn-sm" href={BASE_NOSLASH + '/concepts/' + tc.id}>Lesson</a>
            </span>
          </div>
        );
      })()}
      <div className="warn-bar" ref={warnRef} role="alert" />
      {st.pendingPin ? (() => {
        const pi = instById(st.pendingPin.inst);
        return (
          <div className="wire-hint" role="status">
            <span>⏚ Wiring from <b className="mono">{pi ? pi.k : st.pendingPin.inst}:{st.pendingPin.pin}</b> — click a target pin or breadboard hole</span>
            <button className="btn btn-sm" onClick={() => { S.current.pendingPin = null; paintDynamic(); setBump((b) => b + 1); }}>Cancel (Esc)</button>
          </div>
        );
      })() : <div className="wire-hint wire-hint-empty" aria-hidden="true"><span>&nbsp;</span></div>}
      <div className="studio-grid">
        <aside className="panel" aria-label="Component palette">
          <div className="panel-head">Parts <span className="muted" style={{ textTransform: 'none', letterSpacing: 0 }}>(click to add)</span></div>
          <div style={{ padding: '8px 10px 0' }}><label className="search-field" style={{ flex: 'none', display: 'flex' }}><span>⌕</span><input type="search" placeholder="Filter parts…" aria-label="Filter palette" value={palFilter} onChange={(e) => setPalFilter(e.target.value)} /></label></div>
          <div className="panel-body">{paletteItems}</div>
        </aside>
        <section className="panel studio-canvas-panel" aria-label="Canvas">
          <div className="toolbar-row">
            <button className="btn btn-sm" disabled={!undoRef.current.length} title="Undo (Ctrl+Z)" onClick={undo}>↶ Undo</button>
            <button className="btn btn-sm" disabled={!redoRef.current.length} title="Redo (Ctrl+Shift+Z)" onClick={redo}>↷ Redo</button>
            <button className={'btn btn-sm' + (holeMode ? ' btn-primary' : '')} aria-pressed={holeMode} title="When on, clicking a breadboard hole starts/finishes a wire. When off, drag the board normally." onClick={() => {
              const v = !holeMode; setHoleMode(v); S.current.holeMode = v; setBump((b) => b + 1);
              onToast(v ? 'Hole wiring on — click a hole, then another hole or a pin.' : 'Hole wiring off — the breadboard can be selected and dragged.');
            }}>⚡ Hole wiring</button>
            <button className="btn btn-sm" onClick={() => {
              const st0 = S.current;
              if (!st0.wires.length) { onToast('No wires to clear.'); return; }
              if (!window.confirm('Clear all ' + st0.wires.length + ' wires? You can undo with Ctrl+Z.')) return;
              pushUndo();
              st0.wires = []; st0.selWire = null; st0.pendingPin = null;
              tick(false); setBump((b) => b + 1); onToast('Wires cleared — Ctrl+Z to undo.');
            }}>Clear wires</button>
            <button className="btn btn-sm" onClick={() => { const payload = serializeCircuit(); download('schemarick-circuit.json', JSON.stringify(payload, null, 2), 'application/json'); onToast('Circuit JSON exported (' + payload.instances.length + ' parts, ' + payload.wires.length + ' wires)'); }}>⬇ Export JSON</button>
            <label className="btn btn-sm" style={{ cursor: 'pointer' }}>⬆ Import<input type="file" accept=".json" hidden onChange={(e) => {
              const f = e.target.files[0]; if (!f) return;
              f.text().then((txt) => { try { const data = JSON.parse(txt); if (!window.confirm('Replace the current circuit with this file? Undo is available with Ctrl+Z.')) return; pushUndo(); if (loadCircuitData(data, 'imported file')) { stopSim(); tick(false); setBump((b) => b + 1); } } catch (err) { onToast('Import failed: not a Schemarick circuit JSON.'); } });
              e.target.value = '';
            }} /></label>
            <button className="btn btn-sm" onClick={() => {
              const payload = serializeCircuit();
              const json = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
              const enc = json.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
              const url = location.origin + BASE_NOSLASH + '/studio?s=' + enc;
              const navFallback = () => { try { history.pushState(null, '', BASE_NOSLASH + '/studio?s=' + enc); window.dispatchEvent(new PopStateEvent('popstate')); } catch (e) { location.hash = '/studio?s=' + enc; } };
              if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => onToast('Share link copied (' + Math.round(url.length / 1024 * 10) / 10 + ' KB)'), navFallback);
              else navFallback();
            }}>Copy share link</button>
            <button className="btn btn-sm" onClick={() => {
              const rows = [['Ref', 'Type', 'Value', 'Family'].join(',')];
              S.current.instances.forEach((i) => {
                const c = bySlug.get(i.slug);
                let val = '';
                if (i.params.ohms) val = L.fmtOhms(Math.round(i.params.ohms));
                else if (i.params.cFarad) val = L.fmtFarad(i.params.cFarad);
                rows.push([i.k, c.name, val, c.cat].map(csvCell).join(','));
              });
              download('bom.csv', rows.join('\n'), 'text/csv');
              onToast('BOM downloaded (' + S.current.instances.length + ' parts)');
            }}>BOM ↓</button>
            <span role="group" aria-label="Canvas zoom" style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
              <button className="btn btn-sm" aria-label="Zoom out" onClick={() => zoomCentre(1 / 1.25)}>−</button>
              <button ref={zoomLabelRef} className="btn btn-sm mono" aria-label="Reset zoom to 100%" onClick={() => reset100Centre()}>100%</button>
              <button className="btn btn-sm" aria-label="Zoom in" onClick={() => zoomCentre(1.25)}>+</button>
              <button className="btn btn-sm" onClick={() => fitView()}>Fit</button>
              <button className="btn btn-sm" aria-pressed={snapUi} onClick={() => toggleSnap()}>Snap {snapUi ? 'on' : 'off'}</button>
              <button className="btn btn-sm" disabled={!selInst} onClick={() => selInst && rotateInstance(selInst.id, 1)}>Rotate ⟳</button>
            </span>
            <span className="kbd-hint">Space-drag pan · wheel zoom · R rotate · G snap · F fit · Del removes · ⌘K searches all {CATALOG.length.toLocaleString()}</span>
          </div>
          <div className="canvas-wrap">
            <svg id="studio-svg" ref={svgRef} viewBox="0 0 980 620" tabIndex={0} role="group" aria-label="Circuit canvas — drag parts, click pins to wire, space-drag to pan, wheel to zoom"
              dangerouslySetInnerHTML={{ __html: SVG_DEFS }}
              onPointerDown={onSvgPointerDown} onPointerMove={onSvgPointerMove}
              onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag} onKeyDown={onSvgKeyDown} onContextMenu={(e) => e.preventDefault()} />
            <svg ref={minimapRef} className="minimap" viewBox="-160 -100 1360 860" role="img" tabIndex={0} aria-label="Minimap — click or drag to centre the view; arrow keys pan"
              onPointerDown={onMmDown} onPointerMove={onMmMove} onPointerUp={endMm} onPointerCancel={endMm} onLostPointerCapture={endMm}
              onKeyDown={(e) => {
                const cam = S.current.cam;
                const step = VIEW_W / cam.k * 0.15;
                if (e.key === 'ArrowLeft') { cam.x -= step; applyCam(); e.preventDefault(); }
                else if (e.key === 'ArrowRight') { cam.x += step; applyCam(); e.preventDefault(); }
                else if (e.key === 'ArrowUp') { cam.y -= step; applyCam(); e.preventDefault(); }
                else if (e.key === 'ArrowDown') { cam.y += step; applyCam(); e.preventDefault(); }
              }}>
              <g id="mm-wires" /><g id="mm-comps" /><rect id="mm-viewport" fill="rgba(10,132,255,.14)" stroke="#0a84ff" stroke-width="1.5" vector-effect="non-scaling-stroke" pointer-events="none" />
            </svg>
            {st.instances.length === 0 && <div className="canvas-empty" aria-live="polite">Canvas is empty — click a part in the palette (left) to add it, then click two pins to wire.</div>}
          </div>
          <div className="dock">
            <div className="dock-tabs">
              <div className="segmented" role="tablist" aria-label="Bottom dock">
                {[['code', 'Code'], ['serial', 'Serial'], ['plot', 'Plotter']].map(([t, l]) => (
                  <button key={t} role="tab" data-dock={t} aria-selected={dockTab === t} className={dockTab === t ? 'active' : ''} onClick={() => setDockTab(t)}>{l}</button>))}
              </div>
              <span style={{ marginLeft: 'auto', display: 'flex', gap: 7, alignItems: 'center' }}>
                {dockTab === 'code' && <><button className="btn btn-sm" onClick={() => { if (navigator.clipboard) navigator.clipboard.writeText(S.current.code || code).then(() => onToast('Copied sketch')); }}>Copy .ino</button><button className="btn btn-sm" onClick={() => download('main.ino', S.current.code || code, 'text/plain')}>Download .ino</button></>}
                {dockTab === 'serial' && <><label className="small muted"><input type="checkbox" checked={st.autoscroll !== false} onChange={(e) => { S.current.autoscroll = e.target.checked; }} /> autoscroll</label><button className="btn btn-sm" onClick={() => { S.current.serial = []; if (serialRef.current) serialRef.current.textContent = '— cleared —'; }}>Clear</button><span className="small muted">9600 baud · sim only</span></>}
                {dockTab === 'plot' && <span className="small muted">First controller A0 · 0–5 V window</span>}
              </span>
            </div>
            <div className={'dock-body' + (dockTab === 'code' ? ' dock-body-code' : '')}>
              {dockTab === 'code' && (<>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 6 }}>
                  <select aria-label="Sketch template" value="" onChange={(e) => { const t = SKETCH_TEMPLATES.find((x) => x.id === e.target.value); if (t) { setCode(t.code); S.current.code = t.code; resetCodeHist(); setSketchErr(''); onToast('Template loaded: ' + t.name + ' — press ⌘↵ or ▶ Run sketch'); } }}>
                    <option value="" disabled>Templates…</option>
                    {SKETCH_TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                  <button className="btn btn-sm btn-green" onClick={compileAndRunSketch}>▶ Run sketch</button>
                  <button className="btn btn-sm" onClick={stopSketch}>Stop</button>
                  <label className="btn btn-sm" style={{ cursor: 'pointer' }}>Open .ino<input type="file" accept=".ino,.cpp,.txt" hidden onChange={(e) => { const f = e.target.files[0]; if (!f) return; f.text().then((txt) => { setCode(txt); S.current.code = txt; resetCodeHist(); setSketchErr(''); onToast('Loaded ' + f.name + ' — press ▶ Run sketch'); }, () => onToast('Could not read that file.')); e.target.value = ''; }} /></label>
                  <span className="small muted">Tab indent · Shift+Tab outdent · Esc exit · ⌘↵ run</span>
                </div>
                {sketchErr && <div className="warn-bar show" style={{ borderRadius: 8, marginBottom: 6 }} role="alert">⚠ {sketchErr}</div>}
                <div className="sketch-editor">
                  <div className="sk-nums" aria-hidden="true"><div className="sk-nums-inner" ref={numsInnerRef}>{Array.from({ length: codeLineCount }, (_, i) => <div key={i}>{i + 1}</div>)}</div></div>
                  <div className="sk-wrap">
                    <pre ref={hlRef} className="sk-hl" aria-hidden="true"><code ref={hlCodeRef} dangerouslySetInnerHTML={{ __html: hlHTML }} /></pre>
                    <textarea ref={taRef} className="sk-input" value={code} spellCheck={false} aria-label="Sketch editor — write Arduino code. Control Enter runs the sketch, Tab indents, Shift Tab outdents, Escape leaves the editor"
                      onCompositionStart={() => { composingRef.current = true; }}
                      onCompositionEnd={() => { composingRef.current = false; }}
                      onChange={(e) => {
                        const h = codeHistRef.current;
                        h.redo = [];
                        if (Date.now() - h.last > 800) { h.undo.push({ v: S.current.code, s: e.target.selectionStart, e: e.target.selectionEnd }); if (h.undo.length > 100) h.undo.shift(); h.last = Date.now(); }
                        setCode(e.target.value); S.current.code = e.target.value;
                      }}
                      onScroll={(e) => { const t = e.currentTarget; if (hlCodeRef.current) hlCodeRef.current.style.transform = 'translate(' + (-t.scrollLeft) + 'px,' + (-t.scrollTop) + 'px)'; if (numsInnerRef.current) numsInnerRef.current.style.transform = 'translateY(' + (-t.scrollTop) + 'px)'; }}
                      onKeyDown={(e) => {
                        if (e.nativeEvent.isComposing || e.keyCode === 229 || composingRef.current) return; // BY #3: IME candidate confirm must pass through
                        const t = e.currentTarget, v = t.value, s = t.selectionStart, en = t.selectionEnd;
                        const mod = e.metaKey || e.ctrlKey;
                        if (mod && !e.altKey && e.key.toLowerCase() === 'z') {
                          e.preventDefault();
                          const h = codeHistRef.current;
                          if (e.shiftKey) { const nx = h.redo.pop(); if (nx) { h.undo.push({ v: S.current.code, s, e: en }); applyCodeHist(nx); } }
                          else { const pv = h.undo.pop(); if (pv) { h.redo.push({ v: S.current.code, s, e: en }); applyCodeHist(pv); } }
                          return;
                        }
                        if (mod && !e.altKey && e.key.toLowerCase() === 'y') {
                          e.preventDefault();
                          const h = codeHistRef.current;
                          const nx = h.redo.pop(); if (nx) { h.undo.push({ v: S.current.code, s, e: en }); applyCodeHist(nx); }
                          return;
                        }
                        if (mod && e.key === 'Enter') { e.preventDefault(); compileAndRunSketch(); }
                        else if (e.key === 'Escape') { e.stopPropagation(); t.blur(); }
                        else if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          const before = v.slice(0, s);
                          const ls = before.lastIndexOf('\n') + 1;
                          const indent = (before.slice(ls).match(/^\s*/) || [''])[0];
                          const after = v.slice(s);
                          let ins, caretOff;
                          if (before.trimEnd().endsWith('{') && after.trimStart().startsWith('}')) { ins = '\n' + indent + '  \n' + indent; caretOff = ins.length - indent.length; }
                          else if (after.trimStart().startsWith('}')) { const ded = indent.endsWith('\t') ? indent.slice(0, -1) : indent.replace(/ {1,2}$/, ''); ins = '\n' + ded; caretOff = ins.length; }
                          else { const extra = before.trimEnd().endsWith('{') ? '  ' : ''; ins = '\n' + indent + extra; caretOff = ins.length; }
                          commitCode(v.slice(0, s) + ins + v.slice(en), s + caretOff, s + caretOff);
                        }
                        else if (e.key === '}' && !mod && s === en) {
                          const ls2 = v.lastIndexOf('\n', s - 1) + 1;
                          const pre = v.slice(ls2, s);
                          if (/^[ \t]+$/.test(pre)) {
                            e.preventDefault();
                            const cut = pre.endsWith('\t') ? 1 : Math.min(2, pre.length);
                            commitCode(v.slice(0, s - cut) + '}' + v.slice(s), s - cut + 1, s - cut + 1);
                          }
                        }
                        else if (e.key === 'Tab') {
                          e.preventDefault();
                          const ls3 = v.lastIndexOf('\n', s - 1) + 1;
                          const aEnd = (en > s && v[en - 1] === '\n') ? en - 1 : en;
                          const nlIdx = v.indexOf('\n', aEnd); const segEnd = nlIdx < 0 ? v.length : nlIdx;
                          const lines = v.slice(ls3, segEnd).split('\n');
                          if (e.shiftKey) {
                            const removed = lines.map((l) => (l.match(/^\t|^ {1,2}/) || [''])[0].length);
                            const newLines = lines.map((l, li) => l.slice(removed[li]));
                            const removedBefore = (pos2) => {
                              const upto = v.slice(ls3, pos2).split('\n');
                              let acc = 0;
                              for (let li = 0; li < upto.length - 1; li++) acc += removed[li] || 0;
                              acc += Math.min(removed[upto.length - 1] || 0, upto[upto.length - 1].length);
                              return acc;
                            };
                            const ns = Math.max(ls3, s - removedBefore(s));
                            const ne2 = Math.max(ns, en - removedBefore(en));
                            commitCode(v.slice(0, ls3) + newLines.join('\n') + v.slice(segEnd), ns, ne2);
                          } else if (s === en) {
                            commitCode(v.slice(0, s) + '  ' + v.slice(en), s + 2, s + 2);
                          } else {
                            const newLines2 = lines.map((l) => '  ' + l);
                            const ns2 = s === ls3 ? ls3 : s + 2;
                            commitCode(v.slice(0, ls3) + newLines2.join('\n') + v.slice(segEnd), ns2, en + 2 * lines.length);
                          }
                        }
                      }} />
                  </div>
                </div>
                <div className="small muted" style={{ marginTop: 4 }}>{codeTitle} · editable — runs live on the selected controller. Pins: 0–13 = D0–D13, 14–19 = A0–A5. Serial output goes to the Serial tab.</div>
              </>)}
              {dockTab === 'serial' && <pre className="serial-view" ref={serialRef} role="log" aria-live="polite" aria-label="Serial monitor output" tabIndex={0} style={{ maxHeight: '100%', overflow: 'auto', margin: 0 }}>— waiting for output —</pre>}
              {dockTab === 'plot' && <canvas ref={plotRef} width="900" height="150" style={{ width: '100%', height: 150 }} role="img" aria-label="Analog input plot" />}
            </div>
          </div>
        </section>
        <aside className="panel inspector" aria-label="Inspector"><div className="panel-head">Inspector</div><div className="panel-body">{inspector}</div></aside>
      </div>
    </div>
  );
}
