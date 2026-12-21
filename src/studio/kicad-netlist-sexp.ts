// SPDX-License-Identifier: MIT
/* S-expression parser and KiCad netlist parser/diff extracted from eda-format-tools.ts (0091). */

type SexpNode = string | SexpNode[];

function tokenizeSexp(text: string): Array<{ value: string; quoted: boolean }> {
  const tokens: Array<{ value: string; quoted: boolean }> = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i] ?? '';
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '(' || ch === ')') { tokens.push({ value: ch, quoted: false }); i++; continue; }
    if (ch === '"') {
      i++;
      let out = '';
      while (i < text.length) {
        const c = text[i] ?? '';
        if (c === '\\' && i + 1 < text.length) {
          const n = text[i + 1] ?? '';
          out += n === 'n' ? '\n' : n === 't' ? '\t' : n;
          i += 2;
          continue;
        }
        if (c === '"') { i++; break; }
        out += c;
        i++;
      }
      tokens.push({ value: out, quoted: true });
      continue;
    }
    let j = i;
    while (j < text.length && !/[\s()]/.test(text[j] ?? '')) j++;
    tokens.push({ value: text.slice(i, j), quoted: false });
    i = j;
  }
  return tokens;
}

function parseSexpNode(tokens: Array<{ value: string; quoted: boolean }>, state: { index: number }): SexpNode | null {
  if (state.index >= tokens.length) return null;
  const token = tokens[state.index++];
  if (token === undefined) return null;
  if (!token.quoted && token.value === '(') {
    const list: SexpNode[] = [];
    while (state.index < tokens.length) {
      const peek = tokens[state.index];
      if (peek === undefined) break;
      if (!peek.quoted && peek.value === ')') { state.index++; return list; }
      const node = parseSexpNode(tokens, state);
      if (node === null) break;
      list.push(node);
    }
    return list;
  }
  if (!token.quoted && token.value === ')') return null;
  return token.value;
}

/** Parse an S-expression document into nested string arrays. */
export function parseSexpDocument(text: string): SexpNode[] {
  const tokens = tokenizeSexp(String(text ?? ''));
  const state = { index: 0 };
  const out: SexpNode[] = [];
  while (state.index < tokens.length) {
    const node = parseSexpNode(tokens, state);
    if (node === null) break;
    out.push(node);
  }
  return out;
}

function sexpChildren(node: SexpNode, name: string): SexpNode[][] {
  if (!Array.isArray(node)) return [];
  return node.filter((child): child is SexpNode[] => Array.isArray(child) && child[0] === name);
}

function sexpPair(node: SexpNode[], name: string): string | null {
  for (const child of node) {
    if (Array.isArray(child) && child[0] === name) return String(child[1] ?? '');
  }
  return null;
}

export interface ParsedKicadNetlist {
  version: string | null;
  components: Array<{ ref: string; value: string; footprint?: string }>;
  nets: Record<string, Array<{ ref: string; pin: string }>>;
}

/** Parse a KiCad S-expression netlist back into a canonical component/net model. */
export function parseKicadNetlistSExpr(text: string): ParsedKicadNetlist {
  const out: ParsedKicadNetlist = { version: null, components: [], nets: {} };
  const root = parseSexpDocument(text).find((node) => Array.isArray(node) && node[0] === 'export');
  if (!Array.isArray(root)) return out;
  out.version = sexpPair(root, 'version');
  const components = sexpChildren(root, 'components')[0];
  if (components) {
    for (const comp of components.slice(1)) {
      if (!Array.isArray(comp) || comp[0] !== 'comp') continue;
      const ref = sexpPair(comp, 'ref');
      if (!ref) continue;
      const value = sexpPair(comp, 'value') ?? '';
      const footprint = sexpPair(comp, 'footprint');
      out.components.push(footprint ? { ref, value, footprint } : { ref, value });
    }
  }
  const nets = sexpChildren(root, 'nets')[0];
  if (nets) {
    for (const net of nets.slice(1)) {
      if (!Array.isArray(net) || net[0] !== 'net') continue;
      const name = sexpPair(net, 'name') ?? sexpPair(net, 'code');
      if (!name) continue;
      const list = out.nets[name] ?? [];
      for (const node of net.slice(1)) {
        if (!Array.isArray(node) || node[0] !== 'node') continue;
        const ref = sexpPair(node, 'ref');
        const pin = sexpPair(node, 'pin');
        if (ref && pin) list.push({ ref, pin });
      }
      out.nets[name] = list;
    }
  }
  return out;
}

/** Diff two parsed netlists; an empty difference list means electrical equivalence. */
export function diffKicadNetlists(
  a: ParsedKicadNetlist,
  b: ParsedKicadNetlist
): { equal: boolean; differences: string[] } {
  const differences: string[] = [];
  const compA = new Map(a.components.map((c) => [c.ref, c]));
  const compB = new Map(b.components.map((c) => [c.ref, c]));
  for (const ref of [...new Set([...compA.keys(), ...compB.keys()])].sort()) {
    const ca = compA.get(ref);
    const cb = compB.get(ref);
    if (!ca) { differences.push(`Component ${ref} only exists in B.`); continue; }
    if (!cb) { differences.push(`Component ${ref} only exists in A.`); continue; }
    if (ca.value !== cb.value) differences.push(`Component ${ref} value differs: "${ca.value}" vs "${cb.value}".`);
    if ((ca.footprint ?? '') !== (cb.footprint ?? '')) differences.push(`Component ${ref} footprint differs: "${ca.footprint ?? ''}" vs "${cb.footprint ?? ''}".`);
  }
  const pinNet = (netlist: ParsedKicadNetlist): Map<string, string> => {
    const map = new Map<string, string>();
    for (const net of Object.keys(netlist.nets).sort()) {
      for (const node of netlist.nets[net] ?? []) map.set(`${node.ref}.${node.pin}`, net);
    }
    return map;
  };
  const pinsA = pinNet(a);
  const pinsB = pinNet(b);
  for (const key of [...new Set([...pinsA.keys(), ...pinsB.keys()])].sort()) {
    const na = pinsA.get(key);
    const nb = pinsB.get(key);
    if (na !== nb) differences.push(`Pin ${key} moved: ${na ?? '(none)'} -> ${nb ?? '(none)'}.`);
  }
  return { equal: differences.length === 0, differences };
}
