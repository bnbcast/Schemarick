/* Typed, globally unique entity ids (hardening 0018/0019).
 *
 * Entity ids are ULIDs (48-bit millisecond timestamp + 80 random bits, Crockford
 * base32) prefixed by the entity kind: `cmp_01J...`, `net_01J...`, `via_01J...`.
 * ULIDs sort by creation time, are collision-resistant, and the monotonic
 * factory guarantees strict uniqueness even when many ids are minted in the
 * same millisecond. Everything here is dependency-free and deterministic when
 * the clock/random source is injected, so Node tests cover the exact behaviour.
 */

export type EntityKind = 'component' | 'net' | 'wire' | 'trace' | 'via' | 'pad' | 'pin' | 'sheet';

export const ENTITY_KINDS: readonly EntityKind[] = Object.freeze([
  'component', 'net', 'wire', 'trace', 'via', 'pad', 'pin', 'sheet'
]);

export const ENTITY_KIND_PREFIX: Readonly<Record<EntityKind, string>> = Object.freeze({
  component: 'cmp',
  net: 'net',
  wire: 'wir',
  trace: 'trc',
  via: 'via',
  pad: 'pad',
  pin: 'pin',
  sheet: 'sht'
});

declare const ENTITY_ID_BRAND: unique symbol;

/** A string id branded with its entity kind (compile-time only). */
export type EntityId<K extends EntityKind = EntityKind> = string & { readonly [ENTITY_ID_BRAND]?: K };

/* Named aliases (hardening 0058) so APIs read `PinId` instead of `EntityId<'pin'>`. */
export type ComponentId = EntityId<'component'>;
export type NetId = EntityId<'net'>;
export type PinId = EntityId<'pin'>;
export type SheetId = EntityId<'sheet'>;
export type TraceId = EntityId<'trace'>;
export type ViaId = EntityId<'via'>;
export type WireId = EntityId<'wire'>;
export type PadId = EntityId<'pad'>;

const PREFIX_KIND: ReadonlyMap<string, EntityKind> = new Map(
  ENTITY_KINDS.map((kind) => [ENTITY_KIND_PREFIX[kind], kind] as const)
);

/* ------------------------------------------------------------------ */
/* ULID                                                                */
/* ------------------------------------------------------------------ */

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const ULID_LENGTH = 26;
const ULID_TIME_LENGTH = 10;
const ULID_RANDOM_LENGTH = 16;

function charAt(index: number): string {
  return CROCKFORD[index] ?? '0';
}

function encodeTime(ms: number): string {
  let remaining = Math.max(0, Math.floor(ms));
  let out = '';
  for (let i = 0; i < ULID_TIME_LENGTH; i++) {
    out = charAt(remaining % 32) + out;
    remaining = Math.floor(remaining / 32);
  }
  return out;
}

function decodeTime(text: string): number | null {
  let value = 0;
  for (const ch of text) {
    const digit = CROCKFORD.indexOf(ch);
    if (digit < 0) return null;
    value = value * 32 + digit;
  }
  return Number.isSafeInteger(value) ? value : null;
}

function randomChars(random: () => number): string[] {
  const out: string[] = [];
  for (let i = 0; i < ULID_RANDOM_LENGTH; i++) {
    const raw = random();
    const unit = Number.isFinite(raw) ? Math.min(0.999999, Math.max(0, raw)) : 0;
    out.push(charAt(Math.floor(unit * 32)));
  }
  return out;
}

/** Increment a base32 random tail in place; returns false on overflow. */
function incrementRandom(chars: string[]): boolean {
  for (let i = chars.length - 1; i >= 0; i--) {
    const digit = CROCKFORD.indexOf(chars[i] ?? '0');
    if (digit < 31) {
      chars[i] = charAt(digit + 1);
      return true;
    }
    chars[i] = charAt(0);
  }
  return false;
}

export function isValidUlid(value: unknown): value is string {
  if (typeof value !== 'string' || value.length !== ULID_LENGTH) return false;
  for (const ch of value) if (CROCKFORD.indexOf(ch) < 0) return false;
  // 10 base32 chars hold 50 bits, but a ULID timestamp is 48 bits: first char <= 7.
  const time = decodeTime(value.slice(0, ULID_TIME_LENGTH));
  return time !== null && time <= 2 ** 48 - 1;
}

/** Millisecond timestamp encoded in a ULID, or null when malformed. */
export function ulidTimestamp(value: string): number | null {
  return isValidUlid(value) ? decodeTime(value.slice(0, ULID_TIME_LENGTH)) : null;
}

export interface UlidFactoryOptions {
  /** Injectable clock (defaults to Date.now). */
  now?: () => number;
  /** Injectable random source in [0, 1) (defaults to Math.random). */
  random?: () => number;
}

/** Monotonic ULID factory: ids minted in the same millisecond still strictly increase. */
export class UlidFactory {
  private readonly now: () => number;
  private readonly random: () => number;
  private lastTime = -1;
  private lastRandom: string[] = [];

  constructor(options: UlidFactoryOptions = {}) {
    this.now = options.now ?? (() => Date.now());
    this.random = options.random ?? (() => Math.random());
  }

  next(): string {
    let time = Math.floor(this.now());
    if (!Number.isFinite(time) || time < 0) time = 0;
    if (time > this.lastTime) {
      this.lastTime = time;
      this.lastRandom = randomChars(this.random);
    } else {
      // Same (or backwards) clock: keep the last timestamp and bump the tail.
      time = this.lastTime;
      if (!incrementRandom(this.lastRandom)) {
        this.lastTime += 1;
        time = this.lastTime;
        this.lastRandom = randomChars(this.random);
      }
    }
    return encodeTime(time) + this.lastRandom.join('');
  }
}

/** Mint one ULID with default (or injected) clock/randomness. */
export function generateUlid(options: UlidFactoryOptions = {}): string {
  return new UlidFactory(options).next();
}

/* ------------------------------------------------------------------ */
/* Entity ids                                                          */
/* ------------------------------------------------------------------ */

export function makeEntityId<K extends EntityKind>(kind: K, ulid: string): EntityId<K> {
  if (!isValidUlid(ulid)) throw new Error(`Invalid ULID for ${kind}: ${String(ulid).slice(0, 40)}`);
  return `${ENTITY_KIND_PREFIX[kind]}_${ulid}` as EntityId<K>;
}

export interface ParsedEntityId {
  kind: EntityKind;
  ulid: string;
}

export function parseEntityId(value: unknown): ParsedEntityId | null {
  if (typeof value !== 'string') return null;
  const underscore = value.indexOf('_');
  if (underscore <= 0) return null;
  const kind = PREFIX_KIND.get(value.slice(0, underscore));
  const ulid = value.slice(underscore + 1);
  if (!kind || !isValidUlid(ulid)) return null;
  return { kind, ulid };
}

export function isEntityId(value: unknown, kind?: EntityKind): value is EntityId {
  const parsed = parseEntityId(value);
  return parsed !== null && (kind === undefined || parsed.kind === kind);
}

/** Factory + registry: mints per-kind ids and rejects collisions on registration. */
export class EntityIdFactory {
  private readonly ulids: UlidFactory;
  private readonly registered = new Set<string>();

  constructor(options: UlidFactoryOptions = {}) {
    this.ulids = new UlidFactory(options);
  }

  create<K extends EntityKind>(kind: K): EntityId<K> {
    for (;;) {
      const id = makeEntityId(kind, this.ulids.next());
      if (!this.registered.has(id)) {
        this.registered.add(id);
        return id;
      }
    }
  }

  /** Register an externally produced id; throws on malformed or duplicate ids. */
  register(value: string): EntityId {
    const parsed = parseEntityId(value);
    if (!parsed) throw new Error(`Malformed entity id: ${String(value).slice(0, 60)}`);
    if (this.registered.has(value)) throw new Error(`Duplicate entity id: ${value}`);
    this.registered.add(value);
    return value as EntityId;
  }

  has(value: string): boolean {
    return this.registered.has(value);
  }

  get size(): number {
    return this.registered.size;
  }
}

/** Duplicate ids in first-seen order (each reported once). */
export function detectDuplicateIds(ids: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const id of ids) {
    if (seen.has(id)) {
      if (!duplicates.includes(id)) duplicates.push(id);
    } else {
      seen.add(id);
    }
  }
  return duplicates;
}

export function assertUniqueIds(ids: readonly string[], label = 'entity ids'): void {
  const duplicates = detectDuplicateIds(ids);
  if (duplicates.length > 0) {
    throw new Error(`Duplicate ${label}: ${duplicates.slice(0, 8).join(', ')}${duplicates.length > 8 ? ` (+${duplicates.length - 8})` : ''}`);
  }
}

/* ------------------------------------------------------------------ */
/* Deterministic collision remapping (0019)                            */
/* ------------------------------------------------------------------ */

export type IdAssignmentReason = 'kept' | 'duplicate' | 'reserved';

export interface IdAssignment {
  index: number;
  oldId: string;
  newId: string;
  reason: IdAssignmentReason;
}

export interface IdRemapPlan {
  assignments: IdAssignment[];
  /** old id -> id of its first assignment (used to rewrite references). */
  referenceMap: ReadonlyMap<string, string>;
  duplicateCount: number;
  reservedCount: number;
}

/** FNV-1a 32-bit hash used to make remapped ids reproducible across runs. */
function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function deterministicChars(seed: string): string[] {
  const out: string[] = [];
  let state = fnv1a(seed) || 1;
  for (let i = 0; i < ULID_RANDOM_LENGTH; i++) {
    state ^= state << 13; state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5; state >>>= 0;
    out.push(charAt(state % 32));
  }
  return out;
}

function deterministicReplacement(oldId: string, index: number, attempt: number, seed: string, kindHint?: EntityKind): string {
  const parsed = parseEntityId(oldId);
  const kind = parsed?.kind ?? kindHint ?? 'component';
  const time = parsed ? (ulidTimestamp(parsed.ulid) ?? 0) : 0;
  const tail = deterministicChars(`${seed}|${oldId}|${index}|${attempt}`).join('');
  return makeEntityId(kind, encodeTime(time) + tail);
}

export interface IdRemapOptions {
  /** Ids already used elsewhere (existing project, other clipboard item). */
  reserved?: Iterable<string>;
  /** Salt so two independent remaps never produce the same ids. */
  seed?: string;
  /** Kind hint for ids that are not already prefixed (`N1` -> net ULID). */
  kindOf?: (oldId: string) => EntityKind | undefined;
}

/**
 * Plan deterministic id assignments for a list of ids:
 * - the first occurrence of an unused id is kept,
 * - every later occurrence and every reserved id gets a new ULID derived
 *   from the old id, its position and the seed (same input => same output).
 */
export function planIdRemap(ids: readonly string[], options: IdRemapOptions = {}): IdRemapPlan {
  const reserved = new Set(options.reserved ?? []);
  const seed = options.seed ?? 'schemarick';
  const used = new Set<string>(reserved);
  const firstByOldId = new Map<string, string>();
  const assignments: IdAssignment[] = [];
  let duplicateCount = 0;
  let reservedCount = 0;

  ids.forEach((oldId, index) => {
    let reason: IdAssignmentReason | null = null;
    if (used.has(oldId)) reason = reserved.has(oldId) && !firstByOldId.has(oldId) ? 'reserved' : 'duplicate';
    if (reason === null) {
      used.add(oldId);
      firstByOldId.set(oldId, oldId);
      assignments.push({ index, oldId, newId: oldId, reason: 'kept' });
      return;
    }
    const kindHint = options.kindOf?.(oldId);
    let attempt = 0;
    let newId = deterministicReplacement(oldId, index, attempt, seed, kindHint);
    while (used.has(newId)) {
      attempt += 1;
      newId = deterministicReplacement(oldId, index, attempt, seed, kindHint);
    }
    used.add(newId);
    if (reason === 'reserved') reservedCount += 1;
    else duplicateCount += 1;
    if (!firstByOldId.has(oldId)) firstByOldId.set(oldId, newId);
    assignments.push({ index, oldId, newId, reason });
  });

  return {
    assignments,
    referenceMap: new Map(firstByOldId),
    duplicateCount,
    reservedCount
  };
}

/** Apply a remap plan to records, optionally rewriting references first. */
export function applyIdRemap<T>(
  items: readonly T[],
  plan: IdRemapPlan,
  getId: (item: T) => string,
  withId: (item: T, id: string) => T
): T[] {
  const byIndex = new Map(plan.assignments.map((a) => [a.index, a] as const));
  return items.map((item, index) => {
    const assignment = byIndex.get(index);
    return assignment ? withId(item, assignment.newId) : item;
  });
}

/**
 * Rewrite references that point at remapped ids. Handles exact ids and common
 * composite forms (`inst:pin`, `inst.pin`, `sheet/ref`) by longest prefix.
 */
export function remapReferenceString(value: string, map: ReadonlyMap<string, string>): string {
  if (map.size === 0) return value;
  const direct = map.get(value);
  if (direct !== undefined) return direct;
  const keys = [...map.keys()].sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (!value.startsWith(key)) continue;
    const rest = value.slice(key.length);
    if (rest.length === 0) return map.get(key) ?? value;
    if (':./#@'.includes(rest[0] ?? '')) return (map.get(key) ?? key) + rest;
  }
  return value;
}

/** Deep-clone a JSON-like value, rewriting reference-like strings. */
export function remapReferencesDeep<T>(value: T, map: ReadonlyMap<string, string>): T {
  const walk = (node: unknown): unknown => {
    if (typeof node === 'string') return remapReferenceString(node, map);
    if (Array.isArray(node)) return node.map(walk);
    if (node && typeof node === 'object') {
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(node as Record<string, unknown>)) {
        out[key] = walk((node as Record<string, unknown>)[key]);
      }
      return out;
    }
    return node;
  };
  return walk(value) as T;
}
