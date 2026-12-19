/* Snapshot timeline, branches, crash recovery, presentation, laser trail & tutorial recorder (strict TS, zero deps). */

/** Named snapshot commit history timeline. */
export class SnapshotTimeline<T> {
  private commits: Array<{ id: string; message: string; savedAt: string; data: T }> = [];

  commit(message: string, data: T): string {
    const id = `snap_${this.commits.length + 1}`;
    this.commits.push({ id, message, savedAt: new Date().toISOString(), data });
    return id;
  }

  get(id: string): T | null {
    return this.commits.find((c) => c.id === id)?.data ?? null;
  }

  list(): Array<{ id: string; message: string; savedAt: string }> {
    return this.commits.map(({ id, message, savedAt }) => ({ id, message, savedAt }));
  }
}

/** Named branching store for experimental circuit design branches. */
export class BranchingCircuitStore<T> {
  private branches = new Map<string, T>();
  public active = 'main';

  constructor(initial: T) {
    this.branches.set('main', initial);
  }

  fork(name: string): void {
    this.branches.set(name, this.branches.get(this.active) as T);
    this.active = name;
  }

  switchTo(name: string): T | null {
    if (!this.branches.has(name)) return null;
    this.active = name;
    return this.branches.get(name) as T;
  }

  list(): string[] {
    return Array.from(this.branches.keys());
  }
}

/** Crash-recovery buffer holding the latest unsaved snapshot. */
export class CrashRecoveryBuffer<T> {
  private latest: T | null = null;
  write(data: T): void { this.latest = data; }
  hasPending(): boolean { return this.latest !== null; }
  recover(): T | null { return this.latest; }
  clear(): void { this.latest = null; }
}

/** Build a clean Markdown embed link for Notion, Obsidian, or GitHub READMEs. */
export function buildEmbedMarkdownSnippet(title: string, url: string): string {
  return `[▶ Open **${title}** in Schemarick](${url})`;
}

/** Presentation mode state hiding editing toolbars for clean demos. */
export class PresentationModeState {
  public active = false;
  toggle(): boolean { this.active = !this.active; return this.active; }
}

/** Bounded laser-pointer trail for live teaching & demos. */
export class LaserPointerTrail {
  private pts: Array<{ x: number; y: number; ts: number }> = [];
  constructor(private readonly maxPoints = 20) {}

  add(x: number, y: number, ts = Date.now()): void {
    this.pts.push({ x, y, ts });
    if (this.pts.length > this.maxPoints) this.pts.shift();
  }

  getPoints(): Array<{ x: number; y: number; ts: number }> {
    return this.pts.slice();
  }

  clear(): void { this.pts = []; }
}

/** Record guided step-by-step build tutorial instructions. */
export class TutorialRecorder {
  private steps: Array<{ order: number; action: string; detail: string }> = [];
  record(action: string, detail: string): void {
    this.steps.push({ order: this.steps.length + 1, action, detail });
  }
  list(): Array<{ order: number; action: string; detail: string }> {
    return this.steps.slice();
  }
}

/** Check which required wiring pairs `(a, b)` are satisfied by the current wire list. */
export function verifyWiringChecklist(
  required: Array<{ a: string; b: string; label: string }>,
  actualWires: Array<{ from: string; to: string }>
): Array<{ label: string; done: boolean }> {
  const hasEdge = (a: string, b: string) =>
    actualWires.some((w) => (w.from === a && w.to === b) || (w.from === b && w.to === a));
  return required.map((r) => ({ label: r.label, done: hasEdge(r.a, r.b) }));
}

/** Serialize an undo history stack to JSON for persistence across reloads. */
export function serializeUndoHistory<T>(stack: T[], maxItems = 50): string {
  return JSON.stringify(stack.slice(-maxItems));
}

/** Build a prefilled GitHub Issue URL for user feedback or feature voting. */
export function buildFeatureVoteIssueUrl(repo: string, title: string, details = ''): string {
  return `https://github.com/${repo}/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(details)}`;
}
