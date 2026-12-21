/* Structural-key memoization for expensive derived selectors (hardening 0030).
 *
 * Netlist/BOM/ratsnest/DRC-summary selectors are pure but expensive, and their
 * inputs are plain objects rebuilt on every render. Reference equality (React
 * `useMemo`) therefore misses almost every time. `structuralKey` canonicalizes
 * an arbitrary JSON-like value (sorted object keys, tagged primitives, sorted
 * Map/Set entries) so structurally equal inputs hit the same LRU entry.
 */

export interface MemoStats {
  hits: number;
  misses: number;
  evictions: number;
  size: number;
}

const identityIds = new WeakMap<object, number>();
const symbolIds = new Map<symbol, number>();
let nextIdentity = 1;

function identityOf(value: object): number {
  const existing = identityIds.get(value);
  if (existing !== undefined) return existing;
  const id = nextIdentity++;
  identityIds.set(value, id);
  return id;
}

function symbolIdentity(value: symbol): number {
  const existing = symbolIds.get(value);
  if (existing !== undefined) return existing;
  const id = nextIdentity++;
  symbolIds.set(value, id);
  return id;
}

function numberKey(value: number): string {
  if (Number.isNaN(value)) return 'NaN';
  if (value === Infinity) return 'Inf';
  if (value === -Infinity) return '-Inf';
  if (Object.is(value, -0)) return '-0';
  return String(value);
}

/**
 * Canonical string for a value. Equal structures produce equal keys regardless
 * of property insertion order. Throws on circular structures (a cache key must
 * never silently alias).
 */
export function structuralKey(value: unknown): string {
  const seen = new WeakSet<object>();
  const walk = (node: unknown): string => {
    if (node === null) return 'null';
    const type = typeof node;
    switch (type) {
      case 'undefined': return 'undef';
      case 'boolean': return node ? 'true' : 'false';
      case 'number': return `num:${numberKey(node as number)}`;
      case 'bigint': return `big:${String(node)}`;
      case 'string': return `str:${JSON.stringify(node)}`;
      case 'symbol': return `sym:${symbolIdentity(node as symbol)}`;
      case 'function': return `fn:${identityOf(node as object)}`;
      default: break;
    }
    const object = node as object;
    if (seen.has(object)) throw new TypeError('structuralKey cannot serialize circular structures');
    seen.add(object);
    let out: string;
    if (Array.isArray(object)) {
      out = `arr:[${object.map(walk).join(',')}]`;
    } else if (object instanceof Date) {
      out = `date:${Number.isNaN(object.getTime()) ? 'invalid' : object.toISOString()}`;
    } else if (object instanceof Map) {
      const entries = [...object.entries()].map(([k, v]) => `${walk(k)}=>${walk(v)}`).sort();
      out = `map:{${entries.join(',')}}`;
    } else if (object instanceof Set) {
      const entries = [...object.values()].map(walk).sort();
      out = `set:{${entries.join(',')}}`;
    } else if (ArrayBuffer.isView(object)) {
      const view = object as unknown as { length?: number; [index: number]: unknown };
      const length = view.length ?? 0;
      const parts: string[] = [];
      for (let i = 0; i < length; i++) parts.push(String(view[i]));
      out = `view:${object.constructor.name}:[${parts.join(',')}]`;
    } else {
      const record = object as Record<string, unknown>;
      const keys = Object.keys(record).sort();
      out = `obj:{${keys.map((key) => `${JSON.stringify(key)}:${walk(record[key])}`).join(',')}}`;
    }
    seen.delete(object);
    return out;
  };
  return walk(value);
}

/** Small LRU cache keyed by any structural key. */
export class SelectorCache<K, V> {
  private readonly maxEntries: number;
  private readonly entries = new Map<K, V>();
  private hitCount = 0;
  private missCount = 0;
  private evictionCount = 0;

  constructor(maxEntries = 128) {
    this.maxEntries = Math.max(1, Math.floor(maxEntries));
  }

  get(key: K, compute: () => V): V {
    if (this.entries.has(key)) {
      const value = this.entries.get(key) as V;
      this.entries.delete(key);
      this.entries.set(key, value);
      this.hitCount += 1;
      return value;
    }
    this.missCount += 1;
    const value = compute();
    this.entries.set(key, value);
    if (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next();
      if (!oldest.done) {
        this.entries.delete(oldest.value);
        this.evictionCount += 1;
      }
    }
    return value;
  }

  has(key: K): boolean {
    return this.entries.has(key);
  }

  delete(key: K): boolean {
    return this.entries.delete(key);
  }

  clear(): void {
    this.entries.clear();
  }

  get size(): number {
    return this.entries.size;
  }

  stats(): MemoStats {
    return {
      hits: this.hitCount,
      misses: this.missCount,
      evictions: this.evictionCount,
      size: this.entries.size
    };
  }

  resetStats(): void {
    this.hitCount = 0;
    this.missCount = 0;
    this.evictionCount = 0;
  }
}

export interface MemoizeOptions<Args extends readonly unknown[]> {
  maxEntries?: number;
  /** Custom key; defaults to the structural key of the argument list. */
  key?: (...args: Args) => string;
}

export interface MemoizedSelector<Args extends readonly unknown[], R> {
  (...args: Args): R;
  stats(): MemoStats;
  invalidate(...args: Args): boolean;
  clear(): void;
  resetStats(): void;
}

/**
 * Memoize a pure function by structural arguments with LRU eviction.
 * `selector.stats()` exposes hit/miss/eviction counters for tests and the
 * performance panel.
 */
export function memoizeByStructuralKey<Args extends readonly unknown[], R>(
  fn: (...args: Args) => R,
  options: MemoizeOptions<Args> = {}
): MemoizedSelector<Args, R> {
  const cache = new SelectorCache<string, R>(options.maxEntries ?? 128);
  const keyOf = options.key ?? ((...args: Args) => structuralKey(args));
  const selector = ((...args: Args): R => cache.get(keyOf(...args), () => fn(...args))) as MemoizedSelector<Args, R>;
  selector.stats = () => cache.stats();
  selector.invalidate = (...args: Args) => cache.delete(keyOf(...args));
  selector.clear = () => cache.clear();
  selector.resetStats = () => cache.resetStats();
  return selector;
}
