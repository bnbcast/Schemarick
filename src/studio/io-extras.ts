/* Canvas sticky notes, keypad matrix, SPICE subcircuits & library docs/scaffold (strict TS, zero deps). */

interface StickyNote {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
}

/** Store floating sticky note annotations on a circuit canvas. */
export class StickyNoteStore {
  private notes: StickyNote[] = [];

  add(x: number, y: number, text: string, color = '#fef08a'): StickyNote {
    const note: StickyNote = { id: `note_${this.notes.length + 1}`, x, y, text, color };
    this.notes.push(note);
    return note;
  }

  remove(id: string): void {
    this.notes = this.notes.filter((n) => n.id !== id);
  }

  list(): StickyNote[] {
    return this.notes.slice();
  }
}

/** Format a concise shrink-wrap heat-shrink label tag for a physical wire. */
export function formatWireLabelTag(net: string, gaugeAwg = 22): string {
  return `[${net.trim().toUpperCase()} · ${gaugeAwg}AWG]`;
}

/** Interactive 4x4 membrane keypad matrix state model. */
export class KeypadMatrix4x4 {
  private static readonly KEYS = [
    ['1', '2', '3', 'A'],
    ['4', '5', '6', 'B'],
    ['7', '8', '9', 'C'],
    ['*', '0', '#', 'D']
  ];
  public pressed: string | null = null;

  press(row: number, col: number): string | null {
    const key = KeypadMatrix4x4.KEYS[row]?.[col] ?? null;
    this.pressed = key;
    return key;
  }

  release(): void {
    this.pressed = null;
  }
}

/** Store custom SPICE `.subckt` / `.model` text per part slug. */
export class SpiceSubcircuitStore {
  private models = new Map<string, string>();

  set(slug: string, spiceText: string): void {
    this.models.set(slug, spiceText.trim());
  }

  get(slug: string): string | null {
    return this.models.get(slug) ?? null;
  }
}

/** Extract pin number + name rows from pasted datasheet plain text. */
export function extractPinsFromText(text: string): Array<{ num: number; name: string }> {
  const out: Array<{ num: number; name: string }> = [];
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*(\d{1,3})\s+([A-Za-z0-9_/+~-]+)\b/.exec(raw);
    if (!m) continue;
    const numRaw = m[1];
    const name = m[2];
    if (numRaw === undefined || name === undefined) continue;
    out.push({ num: parseInt(numRaw, 10), name });
  }
  return out;
}

export const LIBRARY_EXAMPLE_INDEX: Readonly<Record<string, string[]>> = {
  Servo: ['Sweep.ino', 'Knob.ino'],
  Wire: ['I2C_Scanner.ino', 'Master_Writer.ino'],
  SPI: ['DigitalPotControl.ino', 'BarometricPressure.ino'],
  Adafruit_SSD1306: ['ssd1306_128x64_i2c.ino']
};

const MIGRATION_HINTS: Record<string, string> = {
  'ArduinoJson@5': 'Use StaticJsonDocument/JsonDocument instead of DynamicJsonBuffer in v6/v7.',
  'ESP8266WiFi': 'On ESP32 replace #include <ESP8266WiFi.h> with #include <WiFi.h>.'
};

export function getLibraryMigrationHint(libSpec: string): string | null {
  return MIGRATION_HINTS[libSpec] ?? null;
}

/** Scaffold minimal Arduino library files (`library.properties`, header, source). */
export function scaffoldLibraryFiles(name: string, author = 'Schemarick User', version = '1.0.0'): Record<string, string> {
  const clean = name.replace(/[^A-Za-z0-9_]/g, '');
  const guard = `${clean.toUpperCase()}_H`;
  return {
    'library.properties': `name=${name}\nversion=${version}\nauthor=${author}\narchitectures=*\n`,
    [`src/${clean}.h`]: `#ifndef ${guard}\n#define ${guard}\nclass ${clean} {\npublic:\n  void begin();\n};\n#endif\n`,
    [`src/${clean}.cpp`]: `#include "${clean}.h"\nvoid ${clean}::begin() {}\n`
  };
}

/** Generate a clean Markdown README snippet for a library record. */
export function generateLibraryMarkdownDocs(meta: { name: string; version: string; description: string; methods: string[] }): string {
  const api = meta.methods.map((m) => `- \`${m}\``).join('\n');
  return `# ${meta.name} (v${meta.version})\n\n${meta.description}\n\n## API\n${api}\n`;
}

/** Search offline library documentation entries by keyword. */
export function searchLibraryDocs<T extends { name: string; summary: string }>(docs: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return docs.slice();
  return docs.filter((d) => d.name.toLowerCase().includes(q) || d.summary.toLowerCase().includes(q));
}
