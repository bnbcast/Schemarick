/* One canonical JSON serializer for diffs, checksums and CRDT snapshots.
 *
 * The repository grew four near-identical "stable stringify" implementations
 * (helpers, git-vcs, collab-crdt, pcb-specctra). They all sort object keys but
 * disagreed on BigInt, prototype-polluting keys and indentation. This module is
 * the single implementation; callers pass the options that preserve their
 * previous behaviour.
 */

export interface CanonicalJsonOptions {
  /** Pretty-print objects with this many spaces per depth (arrays stay compact). */
  indent?: number;
  /** Keys dropped from objects (prototype-pollution defence). */
  forbiddenKeys?: ReadonlySet<string>;
  /** BigInt handling: throw (JSON.stringify parity), serialize as null, or as a decimal string. */
  bigint?: 'throw' | 'null' | 'string';
}

/**
 * Deterministic JSON: object keys sorted recursively, `undefined`/function/
 * symbol values dropped from objects (and nulled inside arrays, like JSON),
 * non-finite numbers as `null`. Throws on circular structures and (by default)
 * BigInt, exactly like `JSON.stringify`.
 */
export function canonicalJson(value: unknown, options: CanonicalJsonOptions = {}): string {
  const indent = Math.max(0, Math.floor(options.indent ?? 0));
  const forbidden = options.forbiddenKeys;
  const bigintMode = options.bigint ?? 'throw';
  const seen = new Set<object>();

  const walk = (node: unknown, depth: number): string => {
    if (node === null) return 'null';
    switch (typeof node) {
      case 'number': return Number.isFinite(node) ? String(node) : 'null';
      case 'boolean': return node ? 'true' : 'false';
      case 'string': return JSON.stringify(node);
      case 'bigint':
        if (bigintMode === 'throw') throw new TypeError('canonicalJson does not support BigInt');
        return bigintMode === 'string' ? JSON.stringify(String(node)) : 'null';
      case 'undefined':
      case 'function':
      case 'symbol':
        return 'null';
      default:
        break;
    }
    if (Array.isArray(node)) {
      return `[${node.map((item) => walk(item, depth + 1)).join(',')}]`;
    }
    const object = node as Record<string, unknown>;
    if (seen.has(object)) throw new Error('Converting circular structure to JSON');
    seen.add(object);
    try {
      const keys = Object.keys(object)
        .filter((key) => (!forbidden || !forbidden.has(key)) && object[key] !== undefined)
        .sort();
      if (keys.length === 0) return '{}';
      const pad = indent > 0 ? '\n' + ' '.repeat(indent * (depth + 1)) : '';
      const closePad = indent > 0 ? '\n' + ' '.repeat(indent * depth) : '';
      const body = keys
        .map((key) => `${JSON.stringify(key)}:${indent > 0 ? ' ' : ''}${walk(object[key], depth + 1)}`)
        .join(',');
      return `{${pad}${body}${closePad}}`;
    } finally {
      seen.delete(object);
    }
  };

  return walk(value, 0);
}
