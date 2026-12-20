/* Schemarick Learn layer: 12 concepts in 3 tracks + deterministic seeded quiz generator.
   UMD (window.SCHEMARICK_LEARN / module.exports) like logic.js/data.js so Node tests can drive it.
   Determinism contract: generateQuiz is a pure function of (seed, conceptId|trackId, n) —
   answers always recomputed with logic.js, never hardcoded. No Math.random / Date.now here. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SCHEMARICK_LEARN = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  var L = root.SchemarickLogic;
  if (!L && typeof module !== 'undefined' && module.exports) { try { L = require('./logic.js'); } catch (e) {} } // root-first: never evaluates require() in browsers (bundlers may rewrite typeof module)

  var TRACKS = [
    { id: 'foundations', title: 'Foundations', blurb: 'Voltage, current and the resistor arithmetic underneath everything else.', conceptIds: ['voltage-current', 'ohms-law', 'voltage-divider', 'led-current-limiting'] },
    { id: 'components-timing', title: 'Components & timing', blurb: 'What the colour bands mean, how capacitors store energy, and the 555 timer.', conceptIds: ['resistor-bands', 'rc-time-constant', 'capacitor-energy', 'timer-555'] },
    { id: 'sensing-systems', title: 'Sensing & systems', blurb: 'Analog inputs, light sensors, PWM outputs and ultrasonic timing.', conceptIds: ['analog-adc', 'ldr-thermistor-sensing', 'pwm-actuation', 'ultrasonic-timing'] }
  ];

  var CONCEPTS = [
    { id: 'voltage-current', title: 'Voltage & current', track: 'foundations', blurb: 'Potential vs flow — the two quantities every circuit trades in.',
      body: ['**Voltage** is electrical pressure: the potential difference between two points, measured in volts (V). **Current** is the flow of charge past a point, measured in amperes (A) — think litres per second through a pipe.',
        'A component drops voltage in proportion to the current through it, and the same current (in a series loop) flows through every part. That single rule explains dividers, LED resistors and why a short circuit draws destructive current.'],
      formula: 'V = I · R', slugs: ['resistor', 'led-5mm'], preset: 'blink', explain: 'Current through a resistor is voltage divided by resistance: I = V/R.',
      steps: ['Wire Uno D9 → resistor r1 pin 1 (click pin, then pin).', 'Complete the loop: r1 pin 2 → LED anode, LED cathode → Uno GND.', 'Press ▶ Run and watch the LED for a second.', 'Take the quiz to predict current for other resistor values.'],
      checks: [{ type: 'wire', a: 'uno:D9', b: 'r1:1' }, [{ type: 'wire', a: 'r1:2', b: 'led1:A' }, { type: 'wire', a: 'led1:K', b: 'uno:GND' }], { type: 'running', minMs: 1000 }, null] },
    { id: 'ohms-law', title: "Ohm's law", track: 'foundations', blurb: 'V = I·R and P = V·I — the only equation you truly need.',
      body: ["**Ohm's law** links voltage, current and resistance: `V = I·R`. Rearranged: `I = V/R` and `R = V/I`. Power follows as `P = V·I`.",
        'Every calculator in the Tools tab is this law (or its divider cousin) in disguise. When a number looks surprising, reduce it to V, I, R, P before reaching for a bigger part.'],
      formula: 'V = I × R · P = V × I', slugs: ['resistor'], preset: 'blink', explain: 'Multiply current by resistance to get the voltage dropped across the part.',
      steps: ['Wire resistor r1 pin 2 → LED anode.', 'Drag r1\'s Resistance away from 220 Ω — predict the new current I = V/R first.', 'Press ▶ Run and check the LED brightness changed.', 'Take the quiz: predict V from I and R.'],
      checks: [{ type: 'wire', a: 'r1:2', b: 'led1:A' }, { type: 'param', part: 'r1', id: 'ohms', changed: true }, { type: 'running' }, null] },
    { id: 'voltage-divider', title: 'Voltage divider', track: 'foundations', blurb: 'Two resistors split a voltage in proportion to their values.',
      body: ['Two resistors in series across a supply make a **voltage divider**: the midpoint voltage is `Vin · R2/(R1+R2)`. Equal resistors halve the voltage; a much larger R2 takes almost all of it.',
        'Dividers feed analog pins from higher voltages and bias transistor bases. The catch: the load connected to the midpoint changes the ratio — a divider must be stiff compared with what it drives.'],
      formula: 'Vout = Vin · R2 / (R1 + R2)', slugs: ['resistor', 'ldr'], preset: 'ldr-dimmer', explain: 'The lower resistor takes the share R2/(R1+R2) of the supply.',
      steps: ['Wire the divider midpoint: LDR pin 2 → rdiv pin 1.', 'Press ▶ Run.', 'Drag the LDR lux slider and watch A0 follow the divider ratio.', 'Quiz yourself: compute Vout for equal and 10:1 resistor pairs.'],
      checks: [{ type: 'wire', a: 'ldr:2', b: 'rdiv:1' }, { type: 'running' }, { type: 'param', part: 'ldr', id: 'lux', changed: true }, null] },
    { id: 'led-current-limiting', title: 'LED current limiting', track: 'foundations', blurb: 'Why every LED needs its resistor, sized from Vf and supply.',
      body: ['An LED is not a resistor: once forward voltage `Vf` is reached, current rises steeply with tiny extra volts. Left alone on 5 V it overheats and burns out in seconds.',
        'A series resistor absorbs the leftover voltage: `R = (Vsupply − Vf)/I`. For a 2.2 V LED, 5 V supply and 20 mA that is 140 Ω — nearest E24 value 150 Ω is what you actually solder.'],
      formula: 'R = (Vsupply − Vf) / I', slugs: ['led-5mm', 'resistor'], preset: 'blink', explain: 'The resistor drops (supply − Vf) at the target current; then pick the nearest E24 value.',
      steps: ['Wire resistor r1 pin 2 → LED anode.', 'Compute (5 − Vf)/0.015 with Vf ≈ 2 V (≈200 Ω), then drag r1 Resistance toward your answer.', 'Press ▶ Run — is the LED alive but not blinding?', 'Quiz: size the resistor for a different Vf and current.'],
      checks: [{ type: 'wire', a: 'r1:2', b: 'led1:A' }, { type: 'param', part: 'r1', id: 'ohms', changed: true }, { type: 'running' }, null] },
    { id: 'resistor-bands', title: 'Resistor colour bands', track: 'components-timing', blurb: 'Reading 4-band codes: digits, multiplier, tolerance.',
      body: ['Four-band resistors print two digit bands, a multiplier band and a tolerance band. **Brown = 1, black = 0, red = ×100, gold = ±5%**: brown-black-red-gold is 1.0 kΩ ±5%.',
        '**Mnemonic:** Black Boys Race Our Young Girls But Violet Goes Without — black 0 through white 9. E24 mantissas (10, 11, 12 … 91) tell you which standard values exist at all.'],
      formula: 'digits × multiplier ± tolerance', slugs: ['resistor'], preset: 'blink', explain: 'First two bands are digits, third is the power-of-ten multiplier, fourth is tolerance.',
      steps: ['Wire Uno D9 → resistor r1 pin 1.', 'Drag r1 Resistance and read the colour bands against the value label.', 'Quiz: decode bands into ohms without looking.'],
      checks: [{ type: 'wire', a: 'uno:D9', b: 'r1:1' }, { type: 'param', part: 'r1', id: 'ohms', changed: true }, null] },
    { id: 'rc-time-constant', title: 'RC time constant', track: 'components-timing', blurb: 'τ = R·C: how long a capacitor takes to charge.',
      body: ['A resistor feeding a capacitor charges it exponentially with time constant **τ = R·C** (seconds, with R in Ω and C in farads). After 1τ the capacitor reaches ~63% of the supply; after 5τ it is effectively full.',
        'RC pairs set filter cutoffs, debounce buttons, and — with the 555 — blink timers. Doubling either R or C doubles the wait.'],
      formula: 'τ = R · C', slugs: ['capacitor', 'resistor'], preset: 'rc555', explain: 'τ is resistance times capacitance; 63% charged after one τ.',
      steps: ['Wire ic pin 6 → cap + (the timing node).', 'Change ic\'s Capacitance (cFarad) in the Inspector — estimate τ = (RA+RB)·C first.', 'Press ▶ Run and watch the LED blink rate follow.', 'Quiz: compute τ from R and C.'],
      checks: [{ type: 'wire', a: 'ic:6', b: 'cap:+' }, { type: 'param', part: 'ic', id: 'cFarad', changed: true }, { type: 'running', minMs: 1000 }, null] },
    { id: 'capacitor-energy', title: 'Capacitor energy', track: 'components-timing', blurb: 'E = ½CV² — why voltage squared dominates storage.',
      body: ['A charged capacitor stores energy `E = ½·C·V²` joules. Voltage is squared, so doubling the charge voltage quadruples stored energy — why high-voltage banks are compact and dangerous.',
        'Supercapacitors trade voltage for enormous capacitance (farads instead of microfarads) to store joules at logic-safe voltages.'],
      formula: 'E = ½ · C · V²', slugs: ['capacitor'], preset: 'rc555', explain: 'Energy scales with capacitance and with the square of voltage.',
      steps: ['Pick a charge voltage for the cap part (chargeV) and compute ½CV² for a 100 µF cap by hand.', 'Change ic\'s Capacitance (cFarad, the 555 timing cap) — stored energy scales with C; the physical cap part itself only sets chargeV.', 'Press ▶ Run and watch the 555 LED.', 'Notice: 10× voltage = 100× energy — then take the quiz.'],
      checks: [{ type: 'param', part: 'cap', id: 'chargeV', changed: true }, { type: 'param', part: 'ic', id: 'cFarad', changed: true }, { type: 'running' }, null] },
    { id: 'timer-555', title: 'The 555 timer', track: 'components-timing', blurb: 'Astable math: f = 1.44/((RA+2RB)·C).',
      body: ['The NE555 astable circuit blinks with no code at all: frequency `f = 1.44/((RA+2RB)·C)`, duty cycle `(RA+RB)/(RA+2RB)`. RB sets both halves of the cycle, RA only the high phase.',
        'In the rc555 preset the output pin pulses the LED through a resistor. Drag RA/RB/C in the Inspector and watch the decoded frequency change in the part label.'],
      formula: 'f = 1.44 / ((RA + 2·RB) · C)', slugs: ['ne555'], preset: 'rc555', explain: 'The 555\'s thresholds at ⅓ and ⅔ of supply produce the 1.44 constant.',
      steps: ['Wire ic pin 3 (OUT) → rled pin 1.', 'Change ic\'s RB (rbOhms) in the Inspector — compute f = 1.44/((RA+2RB)·C) first.', 'Press ▶ Run — the LED blinks with no MCU at ~1.5 Hz.', 'Quiz: predict frequency for new component values.'],
      checks: [{ type: 'wire', a: 'ic:3', b: 'rled:1' }, { type: 'param', part: 'ic', id: 'rbOhms', changed: true }, { type: 'running', minMs: 1000 }, null] },
    { id: 'analog-adc', title: 'Analog inputs & ADC', track: 'sensing-systems', blurb: 'Counts = round(V/Vref · (2^bits − 1)): reading the analog world.',
      body: ['An ADC turns voltage into a count: `counts = round(V/Vref · (2^bits − 1))`. A 10-bit ADC on a 5 V reference yields 0–1023, so 2.5 V reads ~512 and each count is ~4.9 mV.',
        'Resolution is not accuracy: pick Vref near your signal swing, average noisy readings, and remember Uno-class ADCs are 10-bit while ESP32-class parts are 12-bit.'],
      formula: 'counts = V / Vref · (2^bits − 1)', slugs: ['arduino-uno', 'esp32-devkit'], preset: 'servo-pot', explain: 'Divide by the reference, scale by the full count range, round.',
      steps: ['Wire pot wiper (pin 2) → Uno A0.', 'Press ▶ Run and watch Serial: A0 volts and servo degrees follow the wiper.', 'Drag pot Wiper to mid — A0 ≈ 2.5 V (≈512 counts) → servo ≈90°.', 'Quiz: convert volts to counts the other way too.'],
      checks: [{ type: 'wire', a: 'pot:2', b: 'uno:A0' }, { type: 'running' }, { type: 'param', part: 'pot', id: 'wiper', changed: true }, null] },
    { id: 'ldr-thermistor-sensing', title: 'Light sensing (LDR divider)', track: 'sensing-systems', blurb: 'Resistive sensors in dividers: lux → resistance → volts.',
      body: ['An **LDR** resistance falls as light rises (roughly `R ∝ lux^-0.7`); an **NTC thermistor** follows Steinhart–Hart/Beta equations. Neither outputs volts directly — both become voltage through a divider.',
        'In the Light dimmer preset the LDR + 10 kΩ divider feeds A0: darkness raises LDR resistance, A0 falls, and the sketch brightens the LED. Swap the divider resistor to move the switching point.'],
      formula: 'Vout = Vin · Rfixed / (Rsensor + Rfixed)', slugs: ['ldr', 'thermistor-ntc'], preset: 'ldr-dimmer', explain: 'Sensor resistance sets the divider ratio; darker/raising R pulls Vout down (this topology).',
      steps: ['Wire the divider midpoint: LDR pin 2 → rdiv pin 1.', 'Drag the LDR lux slider — watch A0 rise as lux rises (brighter → lower LDR resistance → higher divider output). Why?', 'Press ▶ Run and confirm the LED follows.', 'Quiz: predict A0 volts from lux.'],
      checks: [{ type: 'wire', a: 'ldr:2', b: 'rdiv:1' }, { type: 'param', part: 'ldr', id: 'lux', changed: true }, { type: 'running' }, null] },
    { id: 'pwm-actuation', title: 'PWM actuation', track: 'sensing-systems', blurb: 'Duty cycle as a dimmer, a servo commander, a motor throttle.',
      body: ['**PWM** switches a pin between 0 and rail at fixed frequency; the average is `duty × rail`. `analogWrite(pin, 0–255)` on Arduino sets duty directly: 255 is fully on.',
        'Servos decode pulse width (1–2 ms per 20 ms frame ≈ 0–180°), LEDs average duty into brightness, motors average duty into torque. One mechanism, three actuators.'],
      formula: 'Vavg = duty · Vrail', slugs: ['sg90-servo', 'led-5mm'], preset: 'ldr-dimmer', explain: 'LED/motor average scales with duty; servo angle is pulse width (1–2 ms per 20 ms frame), not duty.',
      steps: ['Press ▶ Run — LED brightness follows the LDR-driven analogWrite duty.', 'Drag LDR lux — duty follows inversely via analogRead. Why?', 'Servos differ: angle is a 1–2 ms pulse width, not duty — compare with the Servo-pot preset (Servo.write).', 'Quiz: convert servo pulse widths to angles.'],
      checks: [{ type: 'running' }, { type: 'param', part: 'ldr', id: 'lux', changed: true }, null, null] },
    { id: 'ultrasonic-timing', title: 'Ultrasonic timing', track: 'sensing-systems', blurb: 'Echo microseconds → centimetres: d = t·343/2.',
      body: ['An HC-SR04 pings 40 kHz and times the echo: `distance = echoTime · 343 m/s / 2` (divide by 2 for the round trip). In convenient units, `cm ≈ µs · 0.0343 / 2`.',
        'Specular reflection is the enemy: angled or soft targets scatter the echo and the reading freezes or jumps. The parking-sensor preset maps distance to green/yellow/red zones with escalating beeps.'],
      formula: 'cm = µs · 0.0343 / 2', slugs: ['hc-sr04'], preset: 'ultrasonic', explain: 'Sound travels ~343 m/s; halve the round-trip time for one-way distance.',
      steps: ['Wire Uno D5 → rg pin 1 (green-zone LED path).', 'Press ▶ Run.', 'Drag sonar distance below 50 cm — red zone, fast beep.', 'Drag distance above 100 cm — green zone.', 'Quiz: convert echo µs to cm.'],
      checks: [{ type: 'wire', a: 'uno:D5', b: 'rg:1' }, { type: 'running' }, { type: 'param', part: 'sonar', id: 'distanceCm', lt: 50 }, { type: 'param', part: 'sonar', id: 'distanceCm', gt: 100 }, null] }
  ];

  function byId(id) { for (var i = 0; i < CONCEPTS.length; i++) if (CONCEPTS[i].id === id) return CONCEPTS[i]; return null; }
  function forPreset(presetId) { for (var i = 0; i < CONCEPTS.length; i++) if (CONCEPTS[i].preset === presetId) return CONCEPTS[i]; return null; }

  /* ---- seeded PRNG: xmur3-style string hash → mulberry32 ---- */
  function hashSeed(str) {
    var h = 1779033703 ^ String(str).length;
    var s = String(str);
    for (var i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
    h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16;
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function pick(rng, arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; }
  function shuffle(rng, arr) {
    for (var i = arr.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)); var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    return arr;
  }
  function trimNum(v, dec) {
    var s = (+v).toFixed(dec);
    if (s.indexOf('.') !== -1) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s;
  }

  /* Each template: rng → {prompt, correct, distractors:[numbers], fmt}
   * 4 choices must format to 4 unique strings; makeQuestion retries multipliers until they do. */
  var TEMPLATES = {
    'voltage-current': function (rng) {
      var V = pick(rng, [5, 9, 12, 3.3]), R = pick(rng, [220, 470, 1000, 3300]);
      var I = L.ohmLaw({ v: V, r: R }).i;
      return { prompt: 'A ' + L.fmtOhms(R) + ' resistor sits across ' + V + ' V. How much current flows?', correct: I, extra: [V * R / (R * 10), I * 10], fmt: function (v) { return trimNum(v * 1000, 1) + ' mA'; }, explain: 'I = V/R = ' + V + '/' + R + ' ≈ ' + trimNum(I * 1000, 1) + ' mA.' };
    },
    'ohms-law': function (rng) {
      var I = pick(rng, [0.02, 0.05, 0.1, 0.25]), R = pick(rng, I >= 0.25 ? [220, 470, 1000] : [220, 470, 1000, 10000]);
      var V = L.ohmLaw({ i: I, r: R }).v;
      return { prompt: I + ' A flows through a ' + L.fmtOhms(R) + ' resistor. What voltage drops across it?', correct: V, extra: [I * R * 10], fmt: function (v) { return trimNum(v, 2) + ' V'; }, explain: 'V = I·R = ' + I + ' × ' + R + ' = ' + trimNum(V, 2) + ' V.' };
    },
    'voltage-divider': function (rng) {
      var vin = pick(rng, [5, 12]), r1 = pick(rng, [1000, 2200, 4700, 10000]), r2 = pick(rng, [1000, 2200, 4700, 10000]);
      if (r1 === r2) { r2 = r2 === 10000 ? 1000 : r2 * 2.2; }
      var vout = L.voltageDivider(vin, r1, r2), swapped = L.voltageDivider(vin, r2, r1);
      return { prompt: vin + ' V feeds a divider: R1 = ' + L.fmtOhms(r1) + ' (top), R2 = ' + L.fmtOhms(r2) + ' (bottom). What is Vout at the midpoint?', correct: vout, extra: [swapped], maxv: vin, fmt: function (v) { return trimNum(v, 2) + ' V'; }, explain: 'Vout = ' + vin + ' · ' + r2 + '/(' + r1 + '+' + r2 + ') = ' + trimNum(vout, 2) + ' V.' };
    },
    'led-current-limiting': function (rng) {
      var vf = pick(rng, [1.8, 2.0, 2.1, 2.2, 2.6, 3.0, 3.2, 3.3]), ima = pick(rng, [5, 8, 10, 12, 15, 18, 20, 25]); // 64 combos: single-concept quizzes at n=12 stay duplicate-free
      var res = L.ledResistor(5, vf, ima);
      return { prompt: 'Size the series resistor for a ' + vf + ' V LED on a 5 V supply at ' + ima + ' mA (use the nearest E24 value).', correct: res.nearestE24, extra: [res.ohms * 10, res.ohms / 10], fmt: function (v) { return L.fmtOhms(v); }, explain: 'R = (5 − ' + vf + ')/' + (ima / 1000) + ' ≈ ' + L.fmtOhms(Math.round(res.ohms)) + ' → nearest E24 ' + L.fmtOhms(res.nearestE24) + '.' };
    },
    'resistor-bands': function (rng) {
      var ohms = pick(rng, [100, 150, 220, 330, 470, 680, 1000, 1500, 2200, 3300, 4700, 6800, 10000, 18000, 47000]);
      var tol = pick(rng, [1, 2, 5, 10]);
      var bands = L.resistorColorBands(ohms, tol);
      var names = bands ? bands.map(function (b, bi) { return bi === 2 ? b.name.replace(/\s*\(.*\)$/, '') : b.name; }).join(', ') : '';
      return { prompt: 'A resistor\'s colour bands read: ' + names + '. What is its resistance?', correct: ohms, extra: [ohms * 10, ohms / 10], fmt: function (v) { return L.fmtOhms(v); }, explain: 'Digit bands give the mantissa, the multiplier band scales it, the last band is tolerance (gold = ±5%).' };
    },
    'rc-time-constant': function (rng) {
      var R = pick(rng, [1000, 4700, 10000, 2200]), C = pick(rng, [1e-5, 1e-4, 4.7e-6, 1e-6]);
      var tau = L.rcTau(R, C);
      var fmt = function (v) { return v < 1 ? trimNum(v * 1000, 1) + ' ms' : trimNum(v, 2) + ' s'; };
      return { prompt: 'R = ' + L.fmtOhms(R) + ', C = ' + L.fmtFarad(C) + '. What is the RC time constant τ?', correct: tau, extra: [], fmt: fmt, explain: 'τ = R·C = ' + R + ' × ' + C + ' = ' + fmt(tau) + ' (63% charged after 1τ).' };
    },
    'capacitor-energy': function (rng) {
      var C = pick(rng, [1e-5, 1e-4, 4.7e-4, 1e-6]), V = pick(rng, [3.3, 5, 9, 12]);
      var E = L.capEnergy(C, V);
      var fmt = function (v) { return v < 1e-3 ? trimNum(v * 1e6, 1) + ' µJ' : v < 1 ? trimNum(v * 1000, 1) + ' mJ' : trimNum(v, 2) + ' J'; };
      return { prompt: 'A ' + L.fmtFarad(C) + ' capacitor charged to ' + V + ' V stores how much energy?', correct: E, extra: [C * V * V], fmt: fmt, explain: 'E = ½CV² shows the missing ½ is the classic trap.' };
    },
    'timer-555': function (rng) {
      var ra = pick(rng, [1000, 4700, 10000]), rb = pick(rng, [47000, 10000, 22000]), C = pick(rng, [1e-5, 1e-6, 1e-4]);
      var f = L.ic555Astable(ra, rb, C).fHz;
      return { prompt: '555 astable: RA = ' + L.fmtOhms(ra) + ', RB = ' + L.fmtOhms(rb) + ', C = ' + L.fmtFarad(C) + '. Output frequency?', correct: f, extra: [1.44 / ((ra + rb) * C)], fmt: function (v) { return trimNum(v, 2) + ' Hz'; }, explain: 'f = 1.44/((RA+2RB)·C). Forgetting the 2×RB is the classic error.' };
    },
    'analog-adc': function (rng) {
      var v = Math.round((0.2 + rng() * 4.6) * 20) / 20; // seeded 0.05V steps: ~93 distinct prompts (was a 5-value pick — single-concept quizzes duped)
      var counts = L.voltageToAdc(v, 10, 5);
      return { prompt: 'A 10-bit ADC with a 5 V reference reads ' + trimNum(v, 2) + ' V. What count does it report?', correct: counts, extra: [counts + 128, Math.max(0, counts - 128)], maxv: 1023, fmt: function (x) { return String(Math.round(x)); }, explain: 'counts = round(' + trimNum(v, 2) + '/5 × 1023) = ' + counts + ' (each count ≈ 4.9 mV).' };
    },
    'ldr-thermistor-sensing': function (rng) {
      var lux = pick(rng, [5, 10, 15, 25, 50, 75, 100, 200, 300, 500, 800, 1000, 1500, 2000, 3000, 5000]);
      var rLdr = L.ldrOhms(lux);
      var vout = L.voltageDivider(5, rLdr, 10000); // LDR top, fixed 10k to GND
      return { prompt: 'LDR (top) + 10 kΩ (bottom) divider from 5 V. At ' + lux + ' lux the LDR is ' + L.fmtOhms(Math.round(rLdr)) + '. A0 voltage?', correct: vout, extra: [L.voltageDivider(5, 10000, rLdr)], maxv: 5, fmt: function (v) { return trimNum(v, 3) + ' V'; }, explain: 'Vout (across the fixed 10 kΩ) = 5 × 10k/(RLDR + 10k). Brighter light lowers RLDR, so Vout rises.' };
    },
    'pwm-actuation': function (rng) {
      var deg = pick(rng, [0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180]); // 13 angles: n=12 single-concept quizzes can stay distinct
      var pulse = 1 + deg / 180; // ms: Servo.write encodes angle as 1–2 ms pulse in a 20 ms frame (NOT analogWrite duty)
      return { prompt: 'A hobby servo receives a ' + trimNum(pulse, 2) + ' ms pulse every 20 ms frame (Servo.write). What angle does it take?', correct: deg, extra: [Math.max(0, deg - 45), Math.min(180, deg + 45)], minv: 0, maxv: 180, fmt: function (v) { return trimNum(v, 0) + '°'; }, explain: 'Servo angle is pulse width: 1.0 ms = 0°, 1.5 ms = 90°, 2.0 ms = 180° — not analogWrite duty.' };
    },
    'ultrasonic-timing': function (rng) {
      var cm = pick(rng, [10, 25, 40, 50, 75, 85, 100, 125, 150, 175, 200, 250, 300, 350]);
      var us = L.ultrasonicUs(cm);
      return { prompt: 'HC-SR04 echo pulse measures ' + Math.round(us) + ' µs. Distance?', correct: L.ultrasonicCm(us), extra: [L.ultrasonicCm(us) * 2], maxv: 400, fmt: function (v) { return trimNum(v, 1) + ' cm'; }, explain: 'cm = µs × 0.0343 / 2 — the /2 is the round trip.' };
    }
  };

  function buildQuestion(rng, concept, idx) {
    var tmpl = TEMPLATES[concept.id];
    if (!tmpl) return null;
    for (var attempt = 0; attempt < 12; attempt++) {
      var t = tmpl(rng);
      var cand = [t.correct].concat(t.extra || []);
      var mults = shuffle(rng, [10, 0.1, 1.25, 0.8, 2, 0.5, 1.6, 0.625].slice());
      for (var m = 0; m < mults.length && cand.length < 4; m++) cand.push(t.correct * mults[m] * (attempt ? Math.pow(1.35, attempt) : 1));
      // Additive distractors: multipliers collapse when correct===0 (every product is 0) and when fmt
      // rounding collides nearby values — offsets scaled to the template's physical domain always
      // yield fresh candidates inside [minv,maxv] for the uniqueness filter below.
      var base = (t.maxv != null && t.minv != null) ? (t.maxv - t.minv) : (t.maxv != null ? t.maxv : (t.minv != null ? -t.minv : Math.abs(t.correct) || 1));
      var offs = [0.18, -0.18, 0.34, -0.34, 0.52, -0.52, 0.09, -0.09];
      for (var o2 = 0; o2 < offs.length; o2++) cand.push(t.correct + offs[o2] * base * (attempt ? Math.pow(1.31, attempt) : 1));
      var seen = {}, uniq = [];
      cand.forEach(function (v) {
        if (!isFinite(v)) return;
        if (t.maxv != null && v > t.maxv) return; // keep distractors inside the physical domain
        if (t.minv != null && v < t.minv) return;
        var s = t.fmt(v);
        if (!seen[s]) { seen[s] = 1; uniq.push({ v: v, s: s }); }
      });
      if (uniq.length < 4) continue;
      var choices = uniq.slice(0, 4);
      var answerIndex = -1;
      choices.forEach(function (ch, i) { if (ch.s === t.fmt(t.correct)) answerIndex = i; });
      if (answerIndex < 0) continue;
      shuffle(rng, choices);
      choices.forEach(function (ch, i) { if (ch.s === t.fmt(t.correct)) answerIndex = i; });
      return {
        id: concept.id + '-' + idx,
        conceptId: concept.id,
        conceptTitle: concept.title,
        prompt: t.prompt,
        choices: choices.map(function (ch) { return ch.s; }),
        answerIndex: answerIndex,
        explain: t.explain
      };
    }
    return null;
  }

  function generateQuiz(opts) {
    opts = opts || {};
    var seed = opts.seed != null ? String(opts.seed) : 'schemarick-1';
    var pool;
    if (opts.conceptId) { var c1 = byId(opts.conceptId); pool = c1 ? [c1] : CONCEPTS.slice(); }
    else if (opts.trackId) {
      var tr = null;
      TRACKS.forEach(function (x) { if (x.id === opts.trackId) tr = x; });
      pool = tr ? tr.conceptIds.map(byId).filter(Boolean) : CONCEPTS.slice();
    } else pool = CONCEPTS.slice();
    var n = Math.max(1, Math.min(12, Math.round(+opts.n || 5)));
    var scope = opts.conceptId || opts.trackId || 'all';
    var rng = mulberry32(hashSeed(seed + '|' + scope));
    var order = shuffle(rng, pool.slice()); // seeded shuffle: every concept reachable at any n
    var questions = [], seenPrompts = {};
    for (var i = 0; i < n; i++) {
      var q = null;
      for (var tries = 0; tries < Math.max(48, pool.length * 6) && !q; tries++) {
        var candQ = buildQuestion(rng, order[(i + tries) % order.length], i);
        if (candQ && !seenPrompts[candQ.prompt]) q = candQ;
      }
      if (!q) q = buildQuestion(rng, order[i % order.length], i); // universe exhausted: accept a repeat (unreachable with expanded param spaces; kept as termination guard)
      if (q) { seenPrompts[q.prompt] = 1; questions.push(q); }
    }
    return { seed: seed, scope: scope, questions: questions };
  }

  return { TRACKS: TRACKS, CONCEPTS: CONCEPTS, byId: byId, forPreset: forPreset, generateQuiz: generateQuiz, hashSeed: hashSeed };
});
