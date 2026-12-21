/* Hardened S-expression parsing/serialization + KiCad 6/7/8 document interop
 * (schematic, PCB, symbol library, footprint). Recursion/token limits, exact
 * UUID/layer/net/property preservation and structured import summaries.
 * Strict TS, zero deps.
 */

export type SexpNode = string | SexpNode[];

export interface SexpLimits {
  maxInputChars: number;
  maxTokens: number;
  maxDepth: number;
  maxNodes: number;
}

/** Conservative defaults sized for a 50 MB KiCad PCB while stopping DoS bombs. */
export const DEFAULT_SEXP_LIMITS: Readonly<SexpLimits> = Object.freeze({
  maxInputChars: 64 * 1024 * 1024,
  maxTokens: 4_000_000,
  maxDepth: 128,
  maxNodes: 2_000_000
});

export interface SexpParseResult {
  roots: SexpNode[];
  errors: string[];
  warnings: string[];
  truncated: boolean;
  stats: { inputChars: number; tokens: number; nodes: number; maxDepth: number };
}

interface SexpToken { value: string; quoted: boolean }

function resolveLimits(partial?: Partial<SexpLimits>): SexpLimits {
  const out = { ...DEFAULT_SEXP_LIMITS };
  if (!partial) return out;
  for (const key of Object.keys(out) as Array<keyof SexpLimits>) {
    const v = partial[key];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[key] = Math.floor(v);
  }
  return out;
}

/** Parse an S-expression document with hard recursion, token and node budgets. */
export function parseSexp(text: string, limits?: Partial<SexpLimits>): SexpParseResult {
  const lim = resolveLimits(limits);
  const input = String(text ?? '');
  const errors: string[] = [];
  const warnings: string[] = [];
  const stats = { inputChars: input.length, tokens: 0, nodes: 0, maxDepth: 0 };
  if (input.length > lim.maxInputChars) {
    return {
      roots: [],
      errors: [`S-expression input is ${input.length} characters, exceeding the ${lim.maxInputChars}-character limit.`],
      warnings,
      truncated: true,
      stats
    };
  }
  const tokens: SexpToken[] = [];
  let truncated = false;
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (ch === undefined) break;
    if (/\s/.test(ch)) { i++; continue; }
    if (tokens.length >= lim.maxTokens) {
      errors.push(`Token limit (${lim.maxTokens}) exceeded; document truncated.`);
      truncated = true;
      break;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ value: ch, quoted: false });
      i++;
      continue;
    }
    if (ch === '"') {
      i++;
      let out = '';
      let closed = false;
      while (i < input.length) {
        const c = input[i];
        if (c === '\\' && i + 1 < input.length) {
          const n = input[i + 1];
          out += n === 'n' ? '\n' : n === 't' ? '\t' : n === 'r' ? '\r' : n;
          i += 2;
          continue;
        }
        if (c === '"') { i++; closed = true; break; }
        out += c;
        i++;
      }
      if (!closed) warnings.push('Unterminated quoted string at end of document.');
      tokens.push({ value: out, quoted: true });
      continue;
    }
    let j = i;
    while (j < input.length) {
      const cj = input[j];
      if (cj === undefined || /[\s()]/.test(cj)) break;
      j++;
    }
    tokens.push({ value: input.slice(i, j), quoted: false });
    i = j;
  }
  stats.tokens = tokens.length;

  const state = { index: 0, nodes: 0, maxDepth: 0 };
  const parseNode = (depth: number): SexpNode | null => {
    if (state.index >= tokens.length) return null;
    if (depth > lim.maxDepth) {
      errors.push(`Recursion depth limit (${lim.maxDepth}) exceeded; subtree skipped.`);
      truncated = true;
      let balance = 0;
      while (state.index < tokens.length) {
        const t = tokens[state.index++];
        if (!t) break;
        if (t.quoted) continue;
        if (t.value === '(') balance++;
        else if (t.value === ')') {
          if (balance === 0) break;
          balance--;
        }
      }
      return null;
    }
    if (state.nodes >= lim.maxNodes) {
      errors.push(`Node limit (${lim.maxNodes}) exceeded; document truncated.`);
      truncated = true;
      state.index = tokens.length;
      return null;
    }
    const token = tokens[state.index++];
    state.nodes++;
    if (depth > state.maxDepth) state.maxDepth = depth;
    if (!token) return null;
    if (!token.quoted && token.value === '(') {
      const list: SexpNode[] = [];
      while (state.index < tokens.length) {
        const peek = tokens[state.index];
        if (!peek) break;
        if (!peek.quoted && peek.value === ')') { state.index++; return list; }
        const node = parseNode(depth + 1);
        if (node === null) break;
        list.push(node);
      }
      errors.push('Unbalanced parentheses: list not closed.');
      return list;
    }
    if (!token.quoted && token.value === ')') {
      errors.push('Unexpected closing parenthesis.');
      return null;
    }
    return token.value;
  };

  const roots: SexpNode[] = [];
  while (state.index < tokens.length) {
    const node = parseNode(1);
    if (node === null) break;
    roots.push(node);
  }
  stats.nodes = state.nodes;
  stats.maxDepth = state.maxDepth;
  return { roots, errors, warnings, truncated, stats };
}

/** Escape a string for emission inside an S-expression quoted atom. */
export function escapeSexpString(value: string): string {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

function atomNeedsQuotes(value: string): boolean {
  return value.length === 0 || /[\s()"\\]/.test(value);
}

/** Serialize a parsed tree back to valid S-expression text (round-trip safe). */
export function serializeSexp(node: SexpNode, indent = 0): string {
  const pad = '  '.repeat(indent);
  if (typeof node === 'string') return atomNeedsQuotes(node) ? `"${escapeSexpString(node)}"` : node;
  if (node.length === 0) return '()';
  const allAtoms = node.every((child) => typeof child === 'string');
  const simple = allAtoms && node.reduce((n, child) => n + String(child).length + 1, 0) <= 72;
  if (simple) {
    return `(${node.map((child) => serializeSexp(child, 0)).join(' ')})`;
  }
  const parts = node.map((child) => serializeSexp(child, indent + 1));
  return `(${parts.join(`\n${pad}  `)})`;
}

/** Serialize a full document. */
export function serializeSexpDocument(roots: readonly SexpNode[]): string {
  return roots.map((root) => serializeSexp(root)).join('\n') + '\n';
}

/** Name atom of a list node (`(footprint ...)` -> `footprint`). */
export function sexpName(node: SexpNode): string | null {
  return Array.isArray(node) && typeof node[0] === 'string' ? node[0] : null;
}

/** Direct child lists with the given head name. */
export function sexpChildren(node: SexpNode, name: string): SexpNode[][] {
  if (!Array.isArray(node)) return [];
  return node.filter((child): child is SexpNode[] => Array.isArray(child) && child[0] === name);
}

/** First direct child list with the given head name. */
export function sexpFirst(node: SexpNode, name: string): SexpNode[] | null {
  return sexpChildren(node, name)[0] ?? null;
}

/** First atom argument of a direct child `(name atom)`. */
export function sexpPair(node: SexpNode, name: string): string | null {
  const child = sexpFirst(node, name);
  if (!child) return null;
  const value = child[1];
  return typeof value === 'string' ? value : null;
}

/** Atom at `index` of a list node. */
export function sexpAtom(node: SexpNode, index: number): string | null {
  if (!Array.isArray(node)) return null;
  const value = node[index];
  return typeof value === 'string' ? value : null;
}

/* ------------------------------------------------------------------------- *
 * KiCad 6/7/8 document model                                                *
 * ------------------------------------------------------------------------- */

export type KicadFileKind = 'schematic' | 'pcb' | 'symbol-library' | 'footprint' | 'unknown';

export const KICAD_KNOWN_VERSION_MAX = 20260101;

export interface KicadLayerInfo {
  original: string;
  canonical: string;
  kind: 'copper' | 'silkscreen' | 'courtyard' | 'fab' | 'mechanical' | 'edge' | 'mask' | 'paste' | 'adhesive' | 'user' | 'other';
  side: 'front' | 'back' | 'both' | null;
  ordinal: number | null;
  mapped: boolean;
}

const KICAD_FIXED_LAYERS: Readonly<Record<string, Omit<KicadLayerInfo, 'original' | 'mapped'>>> = {
  'F.Cu': { canonical: 'top-copper', kind: 'copper', side: 'front', ordinal: 0 },
  'B.Cu': { canonical: 'bottom-copper', kind: 'copper', side: 'back', ordinal: 31 },
  'F.SilkS': { canonical: 'top-silkscreen', kind: 'silkscreen', side: 'front', ordinal: null },
  'B.SilkS': { canonical: 'bottom-silkscreen', kind: 'silkscreen', side: 'back', ordinal: null },
  'F.CrtYd': { canonical: 'top-courtyard', kind: 'courtyard', side: 'front', ordinal: null },
  'B.CrtYd': { canonical: 'bottom-courtyard', kind: 'courtyard', side: 'back', ordinal: null },
  'F.Fab': { canonical: 'top-fab', kind: 'fab', side: 'front', ordinal: null },
  'B.Fab': { canonical: 'bottom-fab', kind: 'fab', side: 'back', ordinal: null },
  'F.Mask': { canonical: 'top-mask', kind: 'mask', side: 'front', ordinal: null },
  'B.Mask': { canonical: 'bottom-mask', kind: 'mask', side: 'back', ordinal: null },
  'F.Paste': { canonical: 'top-paste', kind: 'paste', side: 'front', ordinal: null },
  'B.Paste': { canonical: 'bottom-paste', kind: 'paste', side: 'back', ordinal: null },
  'F.Adhes': { canonical: 'top-adhesive', kind: 'adhesive', side: 'front', ordinal: null },
  'B.Adhes': { canonical: 'bottom-adhesive', kind: 'adhesive', side: 'back', ordinal: null },
  'Edge.Cuts': { canonical: 'board-outline', kind: 'edge', side: 'both', ordinal: null },
  'Margin': { canonical: 'board-margin', kind: 'mechanical', side: 'both', ordinal: null },
  'Eco1.User': { canonical: 'user-eco1', kind: 'user', side: 'both', ordinal: null },
  'Eco2.User': { canonical: 'user-eco2', kind: 'user', side: 'both', ordinal: null },
  'Cmts.User': { canonical: 'user-comments', kind: 'user', side: 'both', ordinal: null },
  'Dwgs.User': { canonical: 'user-drawings', kind: 'user', side: 'both', ordinal: null },
  'User.Drawings': { canonical: 'user-drawings', kind: 'user', side: 'both', ordinal: null },
  'User.Comments': { canonical: 'user-comments', kind: 'user', side: 'both', ordinal: null },
  'User.Eco1': { canonical: 'user-eco1', kind: 'user', side: 'both', ordinal: null },
  'User.Eco2': { canonical: 'user-eco2', kind: 'user', side: 'both', ordinal: null }
};

/**
 * Map a KiCad layer name (including user layers) to a canonical app layer.
 * The original name is always retained by callers for lossless round-trips.
 */
export function mapKicadLayer(name: string, ordinal?: number | null): KicadLayerInfo {
  const original = String(name ?? '').trim();
  const fixed = KICAD_FIXED_LAYERS[original];
  if (fixed) return { original, ...fixed, ordinal: ordinal ?? fixed.ordinal, mapped: true };
  const inner = /^In(\d+)\.Cu$/.exec(original);
  if (inner && inner[1] !== undefined) {
    return { original, canonical: `inner-copper-${inner[1]}`, kind: 'copper', side: null, ordinal: ordinal ?? Number.parseInt(inner[1], 10), mapped: true };
  }
  const userN = /^User\.(\d+)$/.exec(original);
  if (userN) return { original, canonical: `user-${userN[1]}`, kind: 'user', side: 'both', ordinal: ordinal ?? null, mapped: true };
  if (/^User\./.test(original)) {
    return { original, canonical: `user-${original.slice(5).toLowerCase()}`, kind: 'user', side: 'both', ordinal: ordinal ?? null, mapped: true };
  }
  if (/\.Cu$/.test(original)) return { original, canonical: original.toLowerCase().replace('.', '-'), kind: 'copper', side: null, ordinal: ordinal ?? null, mapped: true };
  if (/\.SilkS$/.test(original)) return { original, canonical: original.toLowerCase().replace('.', '-'), kind: 'silkscreen', side: original.startsWith('F') ? 'front' : 'back', ordinal: ordinal ?? null, mapped: true };
  if (/\.CrtYd$/.test(original)) return { original, canonical: original.toLowerCase().replace('.', '-'), kind: 'courtyard', side: original.startsWith('F') ? 'front' : 'back', ordinal: ordinal ?? null, mapped: true };
  if (/\.Fab$/.test(original)) return { original, canonical: original.toLowerCase().replace('.', '-'), kind: 'fab', side: original.startsWith('F') ? 'front' : 'back', ordinal: ordinal ?? null, mapped: true };
  return { original, canonical: `other-${original.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, kind: 'other', side: null, ordinal: ordinal ?? null, mapped: false };
}

export interface KicadTextBlock {
  kind: string;
  text: string;
  layer: string | null;
  fontSizeMm: { height: number; width: number } | null;
  justify: string[];
  uuid: string | null;
  multiline: boolean;
}

export interface KicadImportSummary {
  totalEntities: number;
  mapped: Record<string, number>;
  approximated: Record<string, number>;
  unsupported: Record<string, number>;
  notes: string[];
}

export interface KicadDocument {
  kind: KicadFileKind;
  version: number | null;
  versionRaw: string | null;
  generator: string | null;
  generatorVersion: string | null;
  futureVersion: boolean;
  roots: SexpNode[];
  uuids: string[];
  layers: KicadLayerInfo[];
  netCodes: Array<{ code: number; name: string }>;
  properties: Record<string, string[]>;
  textBlocks: KicadTextBlock[];
  summary: KicadImportSummary;
  vendorExt: Record<string, SexpNode[]>;
  errors: string[];
  warnings: string[];
  stats: SexpParseResult['stats'];
}

const KIND_ROOTS: Readonly<Record<Exclude<KicadFileKind, 'unknown'>, readonly string[]>> = {
  schematic: ['kicad_sch'],
  pcb: ['kicad_pcb'],
  'symbol-library': ['kicad_symbol_lib'],
  footprint: ['footprint', 'module']
};

export function detectKicadKind(roots: readonly SexpNode[], nameHint?: string): KicadFileKind {
  for (const root of roots) {
    const head = sexpName(root);
    if (!head) continue;
    for (const kind of Object.keys(KIND_ROOTS) as Array<Exclude<KicadFileKind, 'unknown'>>) {
      if (KIND_ROOTS[kind].includes(head)) return kind;
    }
  }
  const hint = String(nameHint ?? '').toLowerCase();
  if (hint.endsWith('.kicad_sch')) return 'schematic';
  if (hint.endsWith('.kicad_pcb')) return 'pcb';
  if (hint.endsWith('.kicad_sym')) return 'symbol-library';
  if (hint.endsWith('.kicad_mod')) return 'footprint';
  return 'unknown';
}

const MAPPED_ENTITIES = new Set([
  'kicad_sch', 'kicad_pcb', 'kicad_symbol_lib', 'footprint', 'module', 'version', 'generator', 'generator_version',
  'uuid', 'tstamp', 'paper', 'title_block', 'layers', 'setup', 'net', 'property', 'lib_symbols', 'symbol',
  'symbol_instances', 'sheet_instances', 'sheet', 'wire', 'bus', 'junction', 'no_connect', 'label',
  'global_label', 'hierarchical_label', 'text', 'text_box', 'gr_text', 'gr_text_box', 'polyline', 'rectangle', 'circle', 'arc', 'bezier',
  'image', 'bus_entry', 'pin', 'pad', 'segment', 'via', 'zone', 'group', 'gr_line', 'gr_arc', 'gr_circle',
  'gr_rect', 'gr_poly', 'gr_curve', 'fp_line', 'fp_arc', 'fp_circle', 'fp_rect', 'fp_poly', 'fp_text',
  'fp_text_box', 'dimension', 'target', 'model', 'at', 'effects', 'font', 'size', 'justify', 'stroke', 'fill',
  'pts', 'xy', 'width', 'type', 'thickness', 'drill', 'offset', 'options', 'primitives', 'anchor', 'angle',
  'start', 'end', 'mid', 'center', 'radius', 'length', 'locked', 'hide', 'fields_autoplaced', 'in_bom', 'on_board',
  'dnp', 'attr', 'path', 'page', 'id', 'ref', 'value', 'name', 'number', 'unit', 'convert', 'extends', 'power',
  'pin_numbers', 'pin_names', 'inverting', 'mirror', 'exclude_from_sim', 'embedded_fonts'
]);

const APPROXIMATED_ENTITIES = new Set([
  'zone', 'dimension', 'target', 'image', 'text_box', 'fp_text_box', 'group', 'gr_curve', 'bezier',
  'model', 'embedded_fonts', 'primitives', 'custom'
]);

function classifyEntity(name: string): 'mapped' | 'approximated' | 'unsupported' {
  if (MAPPED_ENTITIES.has(name)) return 'mapped';
  if (APPROXIMATED_ENTITIES.has(name)) return 'approximated';
  return 'unsupported';
}

function walkLists(node: SexpNode, visitor: (list: SexpNode[]) => void): void {
  if (!Array.isArray(node)) return;
  visitor(node);
  for (const child of node) {
    if (Array.isArray(child)) walkLists(child, visitor);
  }
}

/**
 * Parse a KiCad 6/7/8 document (`.kicad_sch`, `.kicad_pcb`, `.kicad_sym`, `.kicad_mod`)
 * with hardened limits, preserving UUIDs, layers, net codes, properties and unknown
 * vendor nodes for lossless re-serialization.
 */
export function parseKicadDocument(text: string, kindHint?: KicadFileKind, limits?: Partial<SexpLimits>): KicadDocument {
  const parsed = parseSexp(text, limits);
  const kind = detectKicadKind(parsed.roots, kindHint && kindHint !== 'unknown' ? kindHint : undefined);
  const root = parsed.roots.find((node) => Array.isArray(node) && sexpName(node) !== null) ?? null;
  const errors = [...parsed.errors];
  const warnings = [...parsed.warnings];
  if (!root) errors.push('No S-expression root found.');
  if (kind === 'unknown') warnings.push('Unrecognized KiCad document root; parsing generically.');

  let version: number | null = null;
  let versionRaw: string | null = null;
  let generator: string | null = null;
  let generatorVersion: string | null = null;
  if (root) {
    const v = sexpPair(root, 'version');
    if (v !== null) {
      versionRaw = v;
      const n = Number.parseInt(v, 10);
      version = Number.isFinite(n) ? n : null;
      if (version === null) warnings.push(`Non-numeric KiCad version header "${v}".`);
    }
    generator = sexpPair(root, 'generator');
    generatorVersion = sexpPair(root, 'generator_version');
  }
  const futureVersion = version !== null && version > KICAD_KNOWN_VERSION_MAX;
  if (futureVersion) {
    warnings.push(`KiCad file version ${version} is newer than the newest known version ${KICAD_KNOWN_VERSION_MAX}; parsing best-effort.`);
  }

  const uuids: string[] = [];
  const layerNames = new Map<string, number | null>();
  const netCodes: Array<{ code: number; name: string }> = [];
  const properties: Record<string, string[]> = {};
  const textBlocks: KicadTextBlock[] = [];
  const summary: KicadImportSummary = { totalEntities: 0, mapped: {}, approximated: {}, unsupported: {}, notes: [] };

  if (root) {
    // Layer table: (layers (0 "F.Cu" signal) ...)
    const layerTable = sexpFirst(root, 'layers');
    if (layerTable) {
      for (const entry of layerTable.slice(1)) {
        if (!Array.isArray(entry)) continue;
        const ordinal = Number.parseInt(String(entry[0] ?? ''), 10);
        const layerName = typeof entry[1] === 'string' ? entry[1] : null;
        if (layerName) layerNames.set(layerName, Number.isFinite(ordinal) ? ordinal : null);
      }
    }
    if (kind === 'pcb') {
      for (const net of sexpChildren(root, 'net')) {
        const code = Number.parseInt(String(net[1] ?? ''), 10);
        const name = typeof net[2] === 'string' ? net[2] : '';
        if (Number.isFinite(code)) netCodes.push({ code, name });
      }
    }
    walkLists(root, (list) => {
      const head = sexpName(list);
      if (!head) return;
      if (head === 'uuid' && typeof list[1] === 'string') uuids.push(list[1]);
      if (head === 'tstamp' && typeof list[1] === 'string') uuids.push(list[1]);
      if (head === 'layer' && typeof list[1] === 'string') {
        if (!layerNames.has(list[1])) layerNames.set(list[1], null);
      }
      if (head === 'layers') {
        for (const entry of list.slice(1)) {
          if (Array.isArray(entry) && typeof entry[1] === 'string' && !layerNames.has(entry[1])) layerNames.set(entry[1], null);
        }
      }
      if (head === 'property' && typeof list[1] === 'string' && typeof list[2] === 'string') {
        (properties[list[1]] ??= []).push(list[2]);
      }
      if (head === 'net' && kind === 'pcb' && list !== root) {
        const code = Number.parseInt(String(list[1] ?? ''), 10);
        const name = typeof list[2] === 'string' ? list[2] : null;
        if (Number.isFinite(code) && name !== null && !netCodes.some((n) => n.code === code)) netCodes.push({ code, name });
      }
    });

    // Structured entity summarization (top-level entities + containers).
    const containers = new Set(['footprint', 'module', 'symbol', 'sheet', 'group', 'zone']);
    const countList = (list: SexpNode[]): void => {
      const head = sexpName(list);
      if (!head) return;
      const cls = classifyEntity(head);
      summary.totalEntities++;
      summary[cls][head] = (summary[cls][head] ?? 0) + 1;
    };
    for (const entity of root.slice(1)) {
      if (!Array.isArray(entity)) continue;
      countList(entity);
      const head = sexpName(entity);
      if (head && containers.has(head)) {
        for (const child of entity.slice(1)) {
          if (!Array.isArray(child)) continue;
          const childHead = sexpName(child);
          if (!childHead || childHead === 'property' || childHead === 'at' || childHead === 'effects') continue;
          countList(child);
        }
      }
    }
    if (Object.keys(summary.unsupported).length) {
      summary.notes.push(`Unsupported entity types preserved in vendorExt: ${Object.keys(summary.unsupported).sort().join(', ')}.`);
    }
    if (Object.keys(summary.approximated).length) {
      summary.notes.push(`Approximated entity types: ${Object.keys(summary.approximated).sort().join(', ')}.`);
    }
  }

  // Unknown nodes anywhere in the tree are preserved verbatim in the vendor extension bag.
  const vendorExt: Record<string, SexpNode[]> = {};
  if (root) {
    walkLists(root, (list) => {
      const head = sexpName(list);
      if (!head || classifyEntity(head) !== 'unsupported') return;
      (vendorExt[head] ??= []).push(list);
    });
  }

  // Multi-line text / font size / justification preservation.
  if (root) {
    walkLists(root, (list) => {
      const head = sexpName(list);
      if (!head || !/^(text|text_box|gr_text|gr_text_box|fp_text|fp_text_box|label|global_label|hierarchical_label|property)$/.test(head)) return;
      const textValue = typeof list[1] === 'string' ? list[1] : '';
      if (!textValue) return;
      const effects = sexpFirst(list, 'effects');
      const font = effects ? sexpFirst(effects, 'font') : null;
      const size = font ? sexpFirst(font, 'size') : null;
      const justify = effects ? sexpFirst(effects, 'justify') : null;
      textBlocks.push({
        kind: head,
        text: textValue,
        layer: sexpPair(list, 'layer'),
        fontSizeMm: size
          ? { height: Number.parseFloat(String(size[1] ?? '0')) || 0, width: Number.parseFloat(String(size[2] ?? size[1] ?? '0')) || 0 }
          : null,
        justify: justify ? justify.slice(1).filter((v): v is string => typeof v === 'string') : [],
        uuid: sexpPair(list, 'uuid'),
        multiline: textValue.includes('\n')
      });
    });
  }

  const layers = [...layerNames.entries()]
    .map(([name, ordinal]) => mapKicadLayer(name, ordinal))
    .sort((a, b) => a.original.localeCompare(b.original));

  return {
    kind,
    version,
    versionRaw,
    generator,
    generatorVersion,
    futureVersion,
    roots: parsed.roots,
    uuids,
    layers,
    netCodes,
    properties,
    textBlocks,
    summary,
    vendorExt,
    errors,
    warnings,
    stats: parsed.stats
  };
}

/** Re-serialize a parsed KiCad document without dropping any preserved node. */
export function serializeKicadDocument(doc: KicadDocument): string {
  return serializeSexpDocument(doc.roots);
}

/** Compare two parsed trees for structural equality (used by round-trip tests). */
export function sexpTreesEqual(a: SexpNode, b: SexpNode): boolean {
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const left = a[i];
    const right = b[i];
    if (left === undefined || right === undefined) return false;
    if (!sexpTreesEqual(left, right)) return false;
  }
  return true;
}
