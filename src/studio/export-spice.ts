/* SPICE netlist hardening (0424): node-name quoting/sanitizing, verbatim model
 * cards and engineering-unit preservation. Strict TS, zero deps.
 */

export interface SpiceModelCard {
  /** Model name as referenced by element `model` fields. */
  name: string;
  /** Full `.model` body, e.g. `D(IS=1e-14 N=1.8)`; preserved verbatim. */
  body: string;
}

export interface SpiceElement {
  /** Refdes, e.g. `R1`, `XU1`. */
  name: string;
  nodes: readonly string[];
  value: string | number;
  model?: string;
  params?: Readonly<Record<string, string | number>>;
}

export interface SpiceNetlistInput {
  title?: string;
  elements?: readonly SpiceElement[];
  models?: readonly SpiceModelCard[];
  directives?: readonly string[];
}

const SAFE_NODE = /^[A-Za-z0-9_+#.-]+$/;
const SAFE_IDENT = /^[A-Za-z_][A-Za-z0-9_.-]*$/;
/** Engineering suffixes understood by SPICE (m = milli, meg = mega). */
const VALUE_RE = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?(?:meg|m|u|n|p|k|g|t)?(?:[A-Za-z]{1,3})?$/i;

/** Sanitize one SPICE node token, quoting when it contains SPICE-hostile characters. */
export function quoteSpiceNode(raw: string): string {
  const name = String(raw ?? '').trim();
  if (!name) return '0';
  if (SAFE_NODE.test(name)) return name;
  const cleaned = name.replace(/["\r\n\t]/g, '_').replace(/\s+/g, '_');
  if (SAFE_NODE.test(cleaned)) return cleaned;
  return `"${cleaned.replace(/["\\]/g, '_')}"`;
}

/** Sanitize a SPICE identifier (element/model name) without ever emitting an empty token. */
export function sanitizeSpiceIdentifier(raw: string, fallback = 'X'): string {
  const name = String(raw ?? '').trim();
  if (SAFE_IDENT.test(name)) return name;
  const cleaned = name.replace(/[^A-Za-z0-9_.-]/g, '_').replace(/^[^A-Za-z_]+/, '');
  return cleaned || fallback;
}

/**
 * Preserve engineering units (`10k`, `100nF`, `4.7uH`, `2.2meg`) and reject values
 * that would break a netlist line (whitespace, newlines, comments).
 */
export function formatSpiceValue(value: string | number): string {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error(`SPICE value is not finite: ${String(value)}`);
    return String(value);
  }
  const v = value.trim();
  if (!v) throw new Error('SPICE value is empty.');
  if (/[\s\r\n]/.test(v)) throw new Error(`SPICE value "${v}" contains whitespace.`);
  if (!VALUE_RE.test(v)) throw new Error(`SPICE value "${v}" is not a valid number with engineering suffix.`);
  return v;
}

/** Validate and preserve a `.model` card body verbatim. */
export function formatModelCard(model: SpiceModelCard): string {
  const name = sanitizeSpiceIdentifier(model.name, 'MODEL');
  const body = String(model.body ?? '').trim();
  if (!body) throw new Error(`Model card "${model.name}" is empty.`);
  if (/[\r\n]/.test(body)) throw new Error(`Model card "${model.name}" must be a single line.`);
  const opens = (body.match(/\(/g) ?? []).length;
  const closes = (body.match(/\)/g) ?? []).length;
  if (opens !== closes) throw new Error(`Model card "${model.name}" has unbalanced parentheses.`);
  return `.model ${name} ${body}`;
}

/** Build a deterministic, quoted SPICE netlist preserving model cards and units. */
export function buildSpiceNetlist(input: SpiceNetlistInput): string {
  const lines: string[] = [`* ${String(input.title ?? 'Schemarick SPICE netlist').replace(/[\r\n]/g, ' ')}`, ''];
  const modelNames = new Set((input.models ?? []).map((m) => sanitizeSpiceIdentifier(m.name, 'MODEL')));
  for (const el of input.elements ?? []) {
    const name = sanitizeSpiceIdentifier(el.name, 'X');
    if (el.nodes.length === 0) throw new Error(`SPICE element "${name}" has no nodes.`);
    const nodes = el.nodes.map(quoteSpiceNode);
    let value: string;
    try {
      value = formatSpiceValue(el.value);
    } catch (err) {
      // Subcircuit calls (X...) take a subckt name instead of a numeric value.
      if (name.toUpperCase().startsWith('X') && typeof el.value === 'string') value = sanitizeSpiceIdentifier(el.value, 'SUBCKT');
      else throw err;
    }
    let line = `${name} ${nodes.join(' ')} ${value}`;
    if (el.model) {
      const model = sanitizeSpiceIdentifier(el.model, 'MODEL');
      if (!modelNames.has(model)) throw new Error(`SPICE element "${name}" references undefined model "${model}".`);
      line += ` ${model}`;
    }
    for (const [key, param] of Object.entries(el.params ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
      line += ` ${sanitizeSpiceIdentifier(key, 'param')}=${formatSpiceValue(param)}`;
    }
    lines.push(line);
  }
  if (input.models && input.models.length) {
    lines.push('');
    for (const model of input.models) lines.push(formatModelCard(model));
  }
  for (const directive of input.directives ?? []) {
    const d = String(directive).trim();
    if (!d) continue;
    if (/[\r\n]/.test(d)) throw new Error('SPICE directives must be single lines.');
    lines.push(d.startsWith('.') ? d : `.${d}`);
  }
  lines.push('', '.end', '');
  return lines.join('\n');
}
