/* Starter examples catalog, filtering, search, recents & favorites (strict TypeScript, zero deps). */

export type ExampleCategory = 'Basics' | 'Analog' | 'Comm' | 'Display' | 'Motion';
export type ExampleDifficulty = 'beginner' | 'intermediate' | 'advanced';

export interface StarterExample {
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
  return STARTER_EXAMPLES[Math.floor(Math.random() * STARTER_EXAMPLES.length)];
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
    try { localStorage.setItem(key, JSON.stringify(items.slice(0, maxItems))); } catch { /* ignore */ }
  };
  return {
    list: read,
    push: (id: string) => { const next = [id, ...read().filter((x) => x !== id)]; write(next); return next; },
    toggle: (id: string) => { const cur = read(); const next = cur.includes(id) ? cur.filter((x) => x !== id) : [id, ...cur]; write(next); return next; }
  };
}

export const recentSketches = makeStringListStore('schemarick:recent-sketches', 12);
export const pinnedExamples = makeStringListStore('schemarick:pinned-examples', 24);
