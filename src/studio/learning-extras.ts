/* Code tours, challenge tests, progressive hints, millis refactor & workshop handouts (strict TS, zero deps). */

interface CodeTourStep {
  line: number;
  title: string;
  explanation: string;
}

/** Step-by-step annotated code tour navigator. */
export class AnnotatedTour {
  public index = 0;

  constructor(public readonly steps: CodeTourStep[]) {}

  current(): CodeTourStep | null {
    return this.steps[this.index] ?? null;
  }

  next(): CodeTourStep | null {
    if (this.index < this.steps.length - 1) this.index++;
    return this.current();
  }

  prev(): CodeTourStep | null {
    if (this.index > 0) this.index--;
    return this.current();
  }
}

const BUILTIN_DOCS: Record<string, string> = {
  pinMode: 'pinMode(pin, mode) — Configures a digital pin as INPUT, OUTPUT, or INPUT_PULLUP.',
  digitalWrite: 'digitalWrite(pin, value) — Drives an OUTPUT pin HIGH (VCC) or LOW (GND).',
  digitalRead: 'digitalRead(pin) — Reads HIGH or LOW from a digital input pin.',
  analogRead: 'analogRead(pin) — Samples analog voltage (0..1023 on 10-bit AVR, 0..4095 on ESP32).',
  analogWrite: 'analogWrite(pin, duty) — Outputs a PWM square wave with duty cycle 0..255.',
  millis: 'millis() — Returns milliseconds elapsed since board reset without blocking.',
  delay: 'delay(ms) — Pauses execution for ms milliseconds (blocks other tasks).',
  map: 'map(val, inMin, inMax, outMin, outMax) — Linearly re-maps a number from one range to another.'
};

/** Look up concise inline explanation text for an Arduino or Processing built-in function. */
export function explainBuiltinFunction(name: string): string | null {
  return BUILTIN_DOCS[name.trim()] ?? null;
}

interface ChallengeCase<I, O> {
  label: string;
  input: I;
  expected: O;
}

/** Execute deterministic unit-test cases against a learner's challenge function. */
export function runCodingChallengeTests<I, O>(
  fn: (input: I) => O,
  cases: Array<ChallengeCase<I, O>>
): { passed: number; total: number; results: Array<{ label: string; ok: boolean; actual: O; expected: O }> } {
  const results = cases.map((c) => {
    const actual = fn(c.input);
    const ok = Object.is(actual, c.expected);
    return { label: c.label, ok, actual, expected: c.expected };
  });
  return { passed: results.filter((r) => r.ok).length, total: results.length, results };
}

/** Compare learner sketch metrics (lines, blocking `delay()` calls) against a reference solution. */
export function compareSolutionMetrics(userCode: string, refCode: string): {
  userLines: number;
  refLines: number;
  userDelays: number;
  refDelays: number;
} {
  const countLines = (s: string) => s.split(/\r?\n/).filter((l) => l.trim().length > 0).length;
  const countDelays = (s: string) => (s.match(/\bdelay\s*\(/g) ?? []).length;
  return {
    userLines: countLines(userCode),
    refLines: countLines(refCode),
    userDelays: countDelays(userCode),
    refDelays: countDelays(refCode)
  };
}

/** Progressive hint ladder revealing hints one tier at a time. */
export class HintLadder {
  private revealed = 0;

  constructor(private readonly hints: string[]) {}

  revealNext(): string | null {
    if (this.revealed >= this.hints.length) return this.hints[this.hints.length - 1] ?? null;
    return this.hints[this.revealed++] ?? null;
  }

  revealedCount(): number {
    return this.revealed;
  }
}

/** Generate a non-blocking `millis()` refactor suggestion if code contains `delay(...)`. */
export function suggestNonBlockingMillis(code: string): string | null {
  const m = /\bdelay\s*\(\s*(\d+)\s*\)/.exec(code);
  if (!m) return null;
  const ms = m[1];
  return `unsigned long prevMs = 0;\nconst unsigned long intervalMs = ${ms};\n// Inside loop():\nif (millis() - prevMs >= intervalMs) {\n  prevMs = millis();\n  // Run periodic task here\n}`;
}

/** Format a memory address & variable diagram rows for pointer lessons. */
export function formatPointerDiagram(
  entries: Array<{ name: string; address: number; value: string; pointsTo?: string }>
): Array<{ name: string; hexAddr: string; value: string; target: string }> {
  return entries.map((e) => ({
    name: e.name,
    hexAddr: `0x${(e.address >>> 0).toString(16).toUpperCase().padStart(4, '0')}`,
    value: e.value,
    target: e.pointsTo ?? ''
  }));
}

/** Build a printable Markdown workshop handout for an example sketch. */
export function buildHandoutMarkdown(title: string, parts: string[], code: string): string {
  const partList = parts.map((p) => `- ${p}`).join('\n');
  return `# ${title}\n\n## Parts Needed\n${partList}\n\n## Sketch\n\`\`\`cpp\n${code.trim()}\n\`\`\`\n`;
}

export const DAILY_PROMPTS: ReadonlyArray<{ id: string; title: string; tag: string }> = [
  { id: 'd1', title: 'Build a breathing PWM LED without using delay()', tag: 'arduino' },
  { id: 'd2', title: 'Draw a radial kaleidoscope pattern with 8-fold symmetry', tag: 'generative' },
  { id: 'd3', title: 'Design a 3.3 V voltage divider safe for an ESP32 ADC pin', tag: 'esp32' },
  { id: 'd4', title: 'Route a 2-layer LED breakout board with mounting holes', tag: 'pcb' },
  { id: 'd5', title: 'Debounce a tactile button using millis() state tracking', tag: 'arduino' }
];

/** Select a deterministic daily coding prompt based on a `YYYY-MM-DD` date string. */
export function getDailyPrompt(dateIso = new Date().toISOString().slice(0, 10)): { id: string; title: string; tag: string } {
  let hash = 0;
  for (let i = 0; i < dateIso.length; i++) hash = (hash * 31 + dateIso.charCodeAt(i)) >>> 0;
  return DAILY_PROMPTS[hash % DAILY_PROMPTS.length] ?? { id: 'none', title: 'No prompt available', tag: 'none' };
}

/** Filter community showcase items by tag (`generative`, `arduino`, `esp32`, `pcb`). */
export function filterShowcaseByTag<T extends { tags: string[] }>(items: T[], tag: string): T[] {
  const t = tag.trim().toLowerCase();
  if (!t || t === 'all') return items.slice();
  return items.filter((item) => item.tags.some((x) => x.toLowerCase() === t));
}
