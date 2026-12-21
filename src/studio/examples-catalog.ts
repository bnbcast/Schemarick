import { reportCaughtError } from './error-reporting.ts';
/* Starter examples catalog, filtering, search, recents & favorites (strict TypeScript, zero deps). */

type ExampleCategory = 'Basics' | 'Analog' | 'Comm' | 'Display' | 'Motion';
type ExampleDifficulty = 'beginner' | 'intermediate' | 'advanced';

interface StarterExample {
  id: string;
  title: string;
  category: ExampleCategory;
  difficulty: ExampleDifficulty;
  minutes: number;
  pins: string[];
  libraries: string[];
  tags: string[];
  code: string;
}

export const STARTER_EXAMPLES: StarterExample[] = [
  {
    id: 'blink-millis',
    title: 'Non-Blocking Blink',
    category: 'Basics',
    difficulty: 'beginner',
    minutes: 5,
    pins: ['D13'],
    libraries: [],
    tags: ['led', 'millis', 'timing'],
    code: 'const int LED = 13;\nunsigned long last = 0;\nbool on = false;\nvoid setup() { pinMode(LED, OUTPUT); }\nvoid loop() { if (millis() - last >= 500) { last = millis(); on = !on; digitalWrite(LED, on); } }'
  },
  {
    id: 'pot-pwm-dimmer',
    title: 'Potentiometer LED Dimmer',
    category: 'Analog',
    difficulty: 'beginner',
    minutes: 10,
    pins: ['A0', 'D9'],
    libraries: [],
    tags: ['adc', 'pwm', 'dimmer'],
    code: 'void setup() { pinMode(9, OUTPUT); }\nvoid loop() { analogWrite(9, analogRead(A0) / 4); }'
  },
  {
    id: 'i2c-scanner',
    title: 'I2C Address Scanner',
    category: 'Comm',
    difficulty: 'intermediate',
    minutes: 10,
    pins: ['SDA', 'SCL'],
    libraries: ['Wire.h'],
    tags: ['i2c', 'scanner', 'debug'],
    code: '#include <Wire.h>\nvoid setup() { Wire.begin(); Serial.begin(9600); }\nvoid loop() { for (byte a = 1; a < 127; a++) { Wire.beginTransmission(a); if (Wire.endTransmission() == 0) Serial.println(a, HEX); } delay(5000); }'
  },
  {
    id: 'ssd1306-hello',
    title: 'OLED Hello World',
    category: 'Display',
    difficulty: 'intermediate',
    minutes: 15,
    pins: ['SDA', 'SCL'],
    libraries: ['Wire.h', 'Adafruit_SSD1306.h'],
    tags: ['oled', 'display', 'i2c'],
    code: '#include <Wire.h>\n#include <Adafruit_SSD1306.h>\nAdafruit_SSD1306 display(128, 64, &Wire, -1);\nvoid setup() { display.begin(SSD1306_SWITCHCAPVCC, 0x3C); display.println("Schemarick"); display.display(); }\nvoid loop() {}'
  },
  {
    id: 'servo-sweep',
    title: 'Servo Sweep',
    category: 'Motion',
    difficulty: 'beginner',
    minutes: 10,
    pins: ['D9'],
    libraries: ['Servo.h'],
    tags: ['servo', 'pwm', 'motor'],
    code: '#include <Servo.h>\nServo s;\nvoid setup() { s.attach(9); }\nvoid loop() { s.write(0); delay(600); s.write(180); delay(600); }'
  }
];

export function filterExamples(opts: {
  category?: ExampleCategory;
  difficulty?: ExampleDifficulty;
  maxMinutes?: number;
} = {}): StarterExample[] {
  return STARTER_EXAMPLES.filter((e) => {
    if (opts.category && e.category !== opts.category) return false;
    if (opts.difficulty && e.difficulty !== opts.difficulty) return false;
    if (opts.maxMinutes != null && e.minutes > opts.maxMinutes) return false;
    return true;
  });
}

export function searchExamples(query: string): StarterExample[] {
  const q = query.trim().toLowerCase();
  if (!q) return STARTER_EXAMPLES.slice();
  return STARTER_EXAMPLES.filter((e) =>
    e.title.toLowerCase().includes(q) ||
    e.pins.some((p) => p.toLowerCase().includes(q)) ||
    e.libraries.some((l) => l.toLowerCase().includes(q)) ||
    e.tags.some((t) => t.toLowerCase().includes(q))
  );
}

export function randomExample(): StarterExample {
  const example = STARTER_EXAMPLES[Math.floor(Math.random() * STARTER_EXAMPLES.length)];
  if (!example) throw new Error('No starter examples available.');
  return example;
}

function makeStringListStore(key: string, maxItems = 20) {
  const read = (): string[] => {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch { return []; }
  };
  const write = (items: string[]) => {
    try { localStorage.setItem(key, JSON.stringify(items.slice(0, maxItems))); } catch (caught) { reportCaughtError('studio-examples-catalog', caught); /* ignore */ }
  };
  return {
    list: read,
    push: (id: string) => { const next = [id, ...read().filter((x) => x !== id)]; write(next); return next; },
    toggle: (id: string) => { const cur = read(); const next = cur.includes(id) ? cur.filter((x) => x !== id) : [id, ...cur]; write(next); return next; }
  };
}

export const recentSketches = makeStringListStore('schemarick:recent-sketches', 12);
export const pinnedExamples = makeStringListStore('schemarick:pinned-examples', 24);
export const completedExamples = makeStringListStore('schemarick:completed-examples', 200);

/** Fork a starter example into a fresh editable sketch copy. */
export function remixExample(example: StarterExample): StarterExample {
  return {
    ...example,
    id: `${example.id}-remix-${Date.now().toString(36)}`,
    title: `${example.title} (Remix)`,
    pins: example.pins.slice(),
    libraries: example.libraries.slice(),
    tags: example.tags.slice()
  };
}

/* ------------------------------------------------------------------------- *
 * 0538 - Read-only catalog vs. mutable user copies                          *
 * ------------------------------------------------------------------------- */

function cloneSuffix(): string {
  try {
    const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
    if (c && typeof c.randomUUID === 'function') return c.randomUUID().slice(0, 8);
  } catch (caught) { reportCaughtError('studio-examples-catalog', caught); /* fall through */ }
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 0xffff).toString(36)}`;
}

/**
 * Editing a catalog example always starts from this deep-copied clone with a
 * fresh id, so the shipped catalog can never be mutated by user edits.
 */
export function cloneExampleForEdit(example: StarterExample): StarterExample {
  return {
    ...example,
    id: `edit-${example.id}-${cloneSuffix()}`,
    pins: example.pins.slice(),
    libraries: example.libraries.slice(),
    tags: example.tags.slice()
  };
}

export function isCatalogExample(id: string): boolean {
  return STARTER_EXAMPLES.some((e) => e.id === id);
}

export function isEditableClone(id: string): boolean {
  return !isCatalogExample(id);
}

// Freeze the catalog (entries and list fields) so accidental mutation fails loudly in strict mode.
for (const example of STARTER_EXAMPLES) {
  Object.freeze(example.pins);
  Object.freeze(example.libraries);
  Object.freeze(example.tags);
  Object.freeze(example);
}
Object.freeze(STARTER_EXAMPLES);

interface LearningPath {
  id: string;
  title: string;
  exampleIds: string[];
}

export const CURATED_LEARNING_PATHS: LearningPath[] = [
  { id: 'zero-to-blink', title: 'Zero to Blink', exampleIds: ['blink-millis', 'pot-pwm-dimmer'] },
  { id: 'sensors', title: 'Sensors & I2C', exampleIds: ['i2c-scanner', 'ssd1306-hello'] },
  { id: 'robotics', title: 'Robotics & Motion', exampleIds: ['servo-sweep', 'pot-pwm-dimmer'] },
  { id: 'display', title: 'Displays & UI', exampleIds: ['ssd1306-hello'] }
];

export const KEYBOARD_SHORTCUTS: Array<{ keys: string; action: string; scope: string }> = [
  { keys: 'Ctrl+Z', action: 'Undo last layout move', scope: 'Schematic / PCB' },
  { keys: '+ / - / 0', action: 'Zoom in / out / reset', scope: 'Schematic / PCB' },
  { keys: 'G', action: 'Cycle snap grid (4 / 10 / 20 px)', scope: 'Schematic / PCB' },
  { keys: 'Esc', action: 'Close menu / exit measure / clear net', scope: 'Schematic / PCB' },
  { keys: 'Shift+Alt+F', action: 'Format code', scope: 'Editor' },
  { keys: 'Ctrl+/', action: 'Toggle line comment', scope: 'Editor' }
];

/** Curated creative-coding, physics, IoT, robotics & DSP starter snippets. */
export const STARTER_GALLERY: Record<
  'generative' | 'physics' | 'iot' | 'roboticsPid' | 'dspFilter' | 'algorithmBfs' | 'gamePong' | 'sequencer' | 'clockNtp' | 'i2cScan',
  { title: string; code: string }
> = {
  generative: {
    title: 'Phyllotaxis Spiral',
    code: 'for (let i = 0; i < 300; i++) {\n  const a = i * 2.399963;\n  const r = Math.sqrt(i) * 8;\n  p.circle(p.width / 2 + Math.cos(a) * r, p.height / 2 + Math.sin(a) * r, 6, "#38bdf8");\n}'
  },
  physics: {
    title: 'Damped Spring Pendulum',
    code: 'let x = 120, v = 0;\nconst k = 0.08, damping = 0.96;\nfunction step() { const f = -k * x; v = (v + f) * damping; x += v; return x; }'
  },
  iot: {
    title: 'JSON Telemetry Payload',
    code: 'void loop() {\n  float temp = 24.5;\n  Serial.print("{\\"temp\\":");\n  Serial.print(temp);\n  Serial.println("}");\n  delay(1000);\n}'
  },
  roboticsPid: {
    title: 'PID Line Follower',
    code: 'float err = target - sensor;\nintegral += err;\nfloat deriv = err - prevErr;\nprevErr = err;\nfloat out = Kp * err + Ki * integral + Kd * deriv;'
  },
  dspFilter: {
    title: 'First-Order IIR Low-Pass Filter',
    code: 'float alpha = 0.15;\nfloat filtered = 0;\nfloat updateFilter(float sample) { filtered += alpha * (sample - filtered); return filtered; }'
  },
  algorithmBfs: {
    title: 'Grid BFS Traversal',
    code: 'const q = [[0, 0]]; const seen = new Set(["0,0"]);\nwhile (q.length) { const [x, y] = q.shift()!; /* visit (x,y) */ }'
  },
  gamePong: {
    title: 'OLED Pong Tick',
    code: 'bx += vx; by += vy;\nif (by <= 0 || by >= 63) vy = -vy;\nif (bx <= 0 || bx >= 127) vx = -vx;'
  },
  sequencer: {
    title: '8-Step Drum Sequencer',
    code: 'const kick = [1, 0, 0, 0, 1, 0, 0, 0];\nconst step = (idx: number) => kick[idx % 8] === 1;'
  },
  clockNtp: {
    title: 'NTP Digital Clock Formatter',
    code: 'const fmtClock = (h: number, m: number, s: number) => [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");'
  },
  i2cScan: {
    title: 'I2C Address Scanner',
    code: '#include <Wire.h>\nvoid scanI2C() { for (byte a = 1; a < 127; a++) { Wire.beginTransmission(a); if (!Wire.endTransmission()) Serial.println(a, HEX); } }'
  }
};

/** Package a starter example as downloadable `.ino` + `project.json` files. */
export function exportExampleBundle(ex: StarterExample): Array<{ name: string; content: string }> {
  return [
    { name: `${ex.id}/${ex.id}.ino`, content: ex.code },
    { name: `${ex.id}/project.json`, content: JSON.stringify({ id: ex.id, title: ex.title, pins: ex.pins, libraries: ex.libraries }, null, 2) }
  ];
}

/** Format estimated time & required parts/libraries summary for a lesson card. */
export function getExampleMetaSummary(ex: StarterExample): string {
  const parts = [`~${ex.minutes} min`, ex.difficulty];
  if (ex.pins.length) parts.push(`pins: ${ex.pins.join(', ')}`);
  if (ex.libraries.length) parts.push(`libs: ${ex.libraries.join(', ')}`);
  return parts.join(' · ');
}
