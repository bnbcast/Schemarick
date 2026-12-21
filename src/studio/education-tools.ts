/* Electronics education, KVL, phasors, resistor bands, FSM codegen & certificates (strict TS, zero deps). */

/** Map Ohm's Law values to a hydraulic analogy (pressure, flow rate, pipe restriction). */
export function ohmsLawHydraulicAnalogy(voltageV: number, resistanceOhm: number): {
  currentA: number;
  pressurePsi: number;
  flowLpm: number;
  pipeNarrowingPct: number;
} {
  const r = Math.max(0.1, resistanceOhm);
  const currentA = voltageV / r;
  return {
    currentA: Math.round(currentA * 10000) / 10000,
    pressurePsi: Math.round(voltageV * 2.5 * 10) / 10,
    flowLpm: Math.round(currentA * 10 * 100) / 100,
    pipeNarrowingPct: Math.min(99, Math.round((r / (r + 100)) * 100))
  };
}

/** Verify Kirchhoff's Voltage Law around a closed loop (`sum(drops) ≈ 0`). */
export function verifyKirchhoffVoltageLoop(voltageDeltas: number[], toleranceV = 0.01): {
  sumV: number;
  balanced: boolean;
} {
  const sumV = Math.round(voltageDeltas.reduce((a, b) => a + b, 0) * 10000) / 10000;
  return { sumV, balanced: Math.abs(sumV) <= toleranceV };
}

/** Compute RC step response voltage and instantaneous tangent slope (`dV/dt`) at time `tSec`. */
export function rcTransientWithTangent(vSupply: number, rOhm: number, cFarad: number, tSec: number): {
  voltageV: number;
  slopeVPerSec: number;
  tauSec: number;
} {
  const tauSec = Math.max(1e-12, rOhm * cFarad);
  const t = Math.max(0, tSec);
  const e = Math.exp(-t / tauSec);
  return {
    voltageV: Math.round(vSupply * (1 - e) * 10000) / 10000,
    slopeVPerSec: Math.round(((vSupply / tauSec) * e) * 1000) / 1000,
    tauSec
  };
}

/** Compute series RLC AC impedance magnitude (Ohm) and phase angle (degrees) phasor. */
export function acImpedancePhasor(rOhm: number, lHenry: number, cFarad: number, freqHz: number): {
  zMagOhm: number;
  phaseDeg: number;
  reactanceOhm: number;
} {
  const w = 2 * Math.PI * Math.max(1e-6, freqHz);
  const xl = w * lHenry;
  const xc = cFarad > 0 ? 1 / (w * cFarad) : 0;
  const x = xl - xc;
  const zMagOhm = Math.hypot(rOhm, x);
  const phaseDeg = (Math.atan2(x, rOhm) * 180) / Math.PI;
  return {
    zMagOhm: Math.round(zMagOhm * 100) / 100,
    phaseDeg: Math.round(phaseDeg * 100) / 100,
    reactanceOhm: Math.round(x * 100) / 100
  };
}

const BAND_COLORS = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'] as const;

/** Encode a nominal resistance (Ohms) into a 4-band IEC color-band sequence. */
export function resistorBandsFromOhms(ohms: number, toleranceColor: 'gold' | 'silver' | 'brown' = 'gold'): string[] {
  if (!Number.isFinite(ohms) || ohms < 1) return ['black', 'black', 'black', toleranceColor];
  const exp = Math.floor(Math.log10(ohms)) - 1;
  const sig = Math.round(ohms / Math.pow(10, exp));
  const d1 = Math.max(0, Math.min(9, Math.floor(sig / 10)));
  const d2 = Math.max(0, Math.min(9, sig % 10));
  const multIdx = Math.max(0, Math.min(9, exp));
  return [BAND_COLORS[d1] ?? 'black', BAND_COLORS[d2] ?? 'black', BAND_COLORS[multIdx] ?? 'black', toleranceColor];
}

/** Recommend standard decoupling capacitors for each IC power pin count (capped at 1024). */
export function recommendDecouplingCaps(powerPinCount: number, highSpeed = false): string[] {
  const count = Number.isFinite(powerPinCount) ? Math.min(1024, Math.max(1, Math.floor(powerPinCount))) : 1;
  const caps = Array.from({ length: count }, () => '100nF ceramic (X7R, <= 3mm from pin)');
  if (highSpeed) caps.push('10uF bulk electrolytic/ceramic near power entry');
  return caps;
}

/** Simplify a 2-variable Boolean function from its 4 truth-table outputs `[m0,m1,m2,m3]`. */
export function simplifyKarnaugh2Var(m0: 0 | 1, m1: 0 | 1, m2: 0 | 1, m3: 0 | 1): string {
  const sum = m0 + m1 + m2 + m3;
  if (sum === 0) return '0';
  if (sum === 4) return '1';
  const terms: string[] = [];
  if (m0 && m1) terms.push('!A');
  else if (m2 && m3) terms.push('A');
  if (m0 && m2) terms.push('!B');
  else if (m1 && m3) terms.push('B');
  if (terms.length > 0 && ((m0 ? 1 : 0) + (m1 ? 1 : 0) + (m2 ? 1 : 0) + (m3 ? 1 : 0) === 2)) return terms[0] ?? '';
  if (terms.length === 0) {
    if (m0) terms.push('!A & !B');
    if (m1) terms.push('!A & B');
    if (m2) terms.push('A & !B');
    if (m3) terms.push('A & B');
  }
  return Array.from(new Set(terms)).join(' | ');
}

interface FsmTransition {
  from: string;
  event: string;
  to: string;
}

/** Compile a declarative finite state machine into clean Arduino `enum` + `switch/case` C++ code. */
export function compileFsmToArduino(states: string[], transitions: FsmTransition[]): string {
  const enumVals = states.join(', ');
  const cases = states
    .map((st) => {
      const outgoing = transitions
        .filter((t) => t.from === st)
        .map((t) => `      if (${t.event}) state = ${t.to};`)
        .join('\n');
      return `    case ${st}:\n${outgoing || '      break;'}\n      break;`;
    })
    .join('\n');
  return `enum State { ${enumVals} };\nState state = ${states[0] ?? 'IDLE'};\n\nvoid stepFsm() {\n  switch (state) {\n${cases}\n  }\n}`;
}

/** Software `millis()` debounce helper returning whether a new raw reading is accepted. */
export function softwareDebounceCheck(
  rawState: boolean,
  stableState: boolean,
  lastChangeMs: number,
  nowMs: number,
  debounceMs = 25
): { stableState: boolean; changed: boolean } {
  if (rawState !== stableState && nowMs - lastChangeMs >= debounceMs) {
    return { stableState: rawState, changed: true };
  }
  return { stableState, changed: false };
}

/** Generate a printable SVG completion certificate for the Learn curriculum. */
export function buildLearnCertificateSvg(learnerName: string, trackTitle: string, dateIso = new Date().toISOString().slice(0, 10)): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="520" viewBox="0 0 800 520">` +
    `<rect width="800" height="520" fill="#0f172a"/>` +
    `<rect x="24" y="24" width="752" height="472" rx="12" fill="none" stroke="#38bdf8" stroke-width="3"/>` +
    `<text x="400" y="130" text-anchor="middle" font-family="serif" font-size="38" fill="#f8fafc">Certificate of Completion</text>` +
    `<text x="400" y="230" text-anchor="middle" font-family="sans-serif" font-size="30" font-weight="700" fill="#38bdf8">${esc(learnerName)}</text>` +
    `<text x="400" y="290" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#cbd5e1">Completed ${esc(trackTitle)} on Schemarick</text>` +
    `<text x="400" y="420" text-anchor="middle" font-family="monospace" font-size="14" fill="#94a3b8">${esc(dateIso)}</text>` +
    `</svg>`
  );
}

