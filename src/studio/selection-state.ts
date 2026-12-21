import { reportCaughtError } from './error-reporting.ts';
/* Single source of truth for selection / hover / highlight / lock (hardening 0022).
 *
 * Breadboard, Schematic, PCB and 3D views used to keep their own ad-hoc flags,
 * which drifted apart after deletes or tab switches. This store owns the whole
 * interaction state for every entity id and publishes immutable snapshots, so
 * views are pure consumers:
 *   select  - what is selected (multi-select aware, activeId = most recent)
 *   hover   - transient pointer target (never persisted)
 *   highlight - search / DRC / net highlight, independent of selection
 *   locked  - editing guard, independent of selection
 */
export interface SelectionSnapshot {
  readonly selected: ReadonlySet<string>;
  readonly hovered: string | null;
  readonly highlighted: ReadonlySet<string>;
  readonly locked: ReadonlySet<string>;
  readonly activeId: string | null;
}

export type SelectionListener = (snapshot: SelectionSnapshot, previous: SelectionSnapshot) => void;

export interface SelectOptions {
  /** Add/remove instead of replacing the selection. */
  additive?: boolean;
  /** Additive variant that flips membership. */
  toggle?: boolean;
}

function immutableSet(values: Iterable<string>): ReadonlySet<string> {
  return new Set(values);
}

function emptySnapshot(): SelectionSnapshot {
  return {
    selected: immutableSet([]),
    hovered: null,
    highlighted: immutableSet([]),
    locked: immutableSet([]),
    activeId: null
  };
}

function snapshotEquals(a: SelectionSnapshot, b: SelectionSnapshot): boolean {
  if (a.hovered !== b.hovered || a.activeId !== b.activeId) return false;
  if (a.selected.size !== b.selected.size || a.highlighted.size !== b.highlighted.size || a.locked.size !== b.locked.size) return false;
  for (const id of a.selected) if (!b.selected.has(id)) return false;
  for (const id of a.highlighted) if (!b.highlighted.has(id)) return false;
  for (const id of a.locked) if (!b.locked.has(id)) return false;
  return true;
}

export class SelectionStore {
  private snapshot: SelectionSnapshot;
  private readonly listeners = new Set<SelectionListener>();

  constructor(initial?: Partial<SelectionSnapshot>) {
    this.snapshot = {
      ...emptySnapshot(),
      ...initial,
      selected: immutableSet(initial?.selected ?? []),
      highlighted: immutableSet(initial?.highlighted ?? []),
      locked: immutableSet(initial?.locked ?? [])
    };
  }

  get(): SelectionSnapshot {
    return this.snapshot;
  }

  subscribe(listener: SelectionListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  select(id: string, options: SelectOptions = {}): SelectionSnapshot {
    const selected = new Set(options.additive || options.toggle ? this.snapshot.selected : []);
    if (options.toggle && selected.has(id)) selected.delete(id);
    else if (id) selected.add(id);
    return this.update({ selected: immutableSet(selected), activeId: selected.has(id) ? id : this.lastOf(selected) });
  }

  selectMany(ids: Iterable<string>, options: SelectOptions = {}): SelectionSnapshot {
    const selected = new Set(options.additive || options.toggle ? this.snapshot.selected : []);
    let activeId = this.snapshot.activeId;
    for (const id of ids) {
      if (!id) continue;
      if (options.toggle && selected.has(id)) selected.delete(id);
      else {
        selected.add(id);
        activeId = id;
      }
    }
    if (!selected.has(activeId ?? '')) activeId = this.lastOf(selected);
    return this.update({ selected: immutableSet(selected), activeId });
  }

  deselect(id: string): SelectionSnapshot {
    if (!this.snapshot.selected.has(id)) return this.snapshot;
    const selected = new Set(this.snapshot.selected);
    selected.delete(id);
    return this.update({ selected: immutableSet(selected), activeId: this.snapshot.activeId === id ? this.lastOf(selected) : this.snapshot.activeId });
  }

  clearSelection(): SelectionSnapshot {
    return this.update({ selected: immutableSet([]), activeId: null });
  }

  hover(id: string | null): SelectionSnapshot {
    return this.snapshot.hovered === id ? this.snapshot : this.update({ hovered: id });
  }

  setHighlighted(ids: Iterable<string>): SelectionSnapshot {
    return this.update({ highlighted: immutableSet(ids) });
  }

  highlight(id: string, on = true): SelectionSnapshot {
    const highlighted = new Set(this.snapshot.highlighted);
    if (on) highlighted.add(id);
    else highlighted.delete(id);
    return this.update({ highlighted: immutableSet(highlighted) });
  }

  clearHighlights(): SelectionSnapshot {
    return this.update({ highlighted: immutableSet([]) });
  }

  lock(id: string, locked = true): SelectionSnapshot {
    const next = new Set(this.snapshot.locked);
    if (locked) next.add(id);
    else next.delete(id);
    return this.update({ locked: immutableSet(next) });
  }

  unlock(id: string): SelectionSnapshot {
    return this.lock(id, false);
  }

  isSelected(id: string): boolean {
    return this.snapshot.selected.has(id);
  }

  isHovered(id: string): boolean {
    return this.snapshot.hovered === id;
  }

  isHighlighted(id: string): boolean {
    return this.snapshot.highlighted.has(id);
  }

  isLocked(id: string): boolean {
    return this.snapshot.locked.has(id);
  }

  /** Drop ids that no longer exist (after delete/undo/project switch). Returns removed count. */
  prune(existingIds: Iterable<string>): number {
    const existing = new Set(existingIds);
    const before = this.snapshot;
    const selected = [...before.selected].filter((id) => existing.has(id));
    const highlighted = [...before.highlighted].filter((id) => existing.has(id));
    const locked = [...before.locked].filter((id) => existing.has(id));
    const hovered = before.hovered && existing.has(before.hovered) ? before.hovered : null;
    const activeId = before.activeId && existing.has(before.activeId) ? before.activeId : selected[selected.length - 1] ?? null;
    const removed =
      before.selected.size - selected.length +
      before.highlighted.size - highlighted.length +
      before.locked.size - locked.length +
      (before.hovered && hovered === null ? 1 : 0);
    if (removed > 0) {
      this.update({
        selected: immutableSet(selected),
        highlighted: immutableSet(highlighted),
        locked: immutableSet(locked),
        hovered,
        activeId
      });
    }
    return removed;
  }

  /** Replace the whole snapshot (project load / undo restore). */
  replace(next: Partial<SelectionSnapshot>): SelectionSnapshot {
    return this.update({
      ...(next.selected !== undefined ? { selected: immutableSet(next.selected) } : {}),
      ...(next.highlighted !== undefined ? { highlighted: immutableSet(next.highlighted) } : {}),
      ...(next.locked !== undefined ? { locked: immutableSet(next.locked) } : {}),
      ...(next.hovered !== undefined ? { hovered: next.hovered } : {}),
      ...(next.activeId !== undefined ? { activeId: next.activeId } : {})
    });
  }

  validate(): string[] {
    const problems: string[] = [];
    const { activeId, selected } = this.snapshot;
    if (activeId !== null && !selected.has(activeId)) problems.push('activeId is not part of the selection');
    return problems;
  }

  private lastOf(ids: ReadonlySet<string>): string | null {
    let last: string | null = null;
    for (const id of ids) last = id;
    return last;
  }

  private update(patch: Partial<SelectionSnapshot>): SelectionSnapshot {
    const next: SelectionSnapshot = { ...this.snapshot, ...patch };
    if (snapshotEquals(this.snapshot, next)) return this.snapshot;
    const previous = this.snapshot;
    this.snapshot = next;
    for (const listener of [...this.listeners]) {
      try {
        listener(next, previous);
      } catch (caught) { reportCaughtError('studio-selection-state', caught); /* view listener errors must not corrupt the store */ }
    }
    return next;
  }
}
