/* Project collaboration, comments, rubrics, undo tree, shortcuts & accessibility helpers (strict TS, zero deps). */

export interface CanvasComment {
  id: string;
  targetId: string;
  author: string;
  text: string;
  createdAt: string;
  resolved: boolean;
}

/** Store inline comment threads attached to pins or component IDs on the canvas. */
export class CommentThreadStore {
  private items: CanvasComment[] = [];

  add(targetId: string, author: string, text: string): CanvasComment {
    const item: CanvasComment = {
      id: `cmt_${this.items.length + 1}`,
      targetId,
      author,
      text,
      createdAt: new Date().toISOString(),
      resolved: false
    };
    this.items.push(item);
    return item;
  }

  resolve(id: string): void {
    const found = this.items.find((c) => c.id === id);
    if (found) found.resolved = true;
  }

  forTarget(targetId: string): CanvasComment[] {
    return this.items.filter((c) => c.targetId === targetId);
  }
}

export interface RubricCriterion {
  id: string;
  label: string;
  maxPoints: number;
  passed: boolean;
}

/** Score a classroom circuit assignment against a weighted rubric. */
export function gradeRubric(criteria: RubricCriterion[]): { score: number; maxScore: number; percent: number } {
  const maxScore = criteria.reduce((acc, c) => acc + c.maxPoints, 0);
  const score = criteria.reduce((acc, c) => acc + (c.passed ? c.maxPoints : 0), 0);
  const percent = maxScore > 0 ? Math.round((score / maxScore) * 1000) / 10 : 0;
  return { score, maxScore, percent };
}

/** Manage project README / Markdown lab notes alongside a circuit. */
export class ProjectReadmeStore {
  public markdown = '# Project Notes\n';

  set(md: string): void {
    this.markdown = md;
  }

  append(line: string): void {
    this.markdown += (this.markdown.endsWith('\n') ? '' : '\n') + line + '\n';
  }
}

export interface ProjectMetadata {
  title: string;
  author: string;
  license: 'MIT' | 'CC-BY-4.0' | 'CC-BY-SA-4.0' | 'CERN-OHL' | 'Proprietary';
  tags: string[];
}

/** Create normalized project metadata with tags, license, and attribution. */
export function createProjectMetadata(input: Partial<ProjectMetadata> & { title: string }): ProjectMetadata {
  return {
    title: input.title.trim(),
    author: input.author?.trim() || 'Anonymous',
    license: input.license ?? 'MIT',
    tags: Array.from(new Set((input.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean)))
  };
}

/** Format browser storage quota usage in human-readable MB and percentage. */
export function formatStorageQuota(usedBytes: number, quotaBytes: number): { usedMb: number; quotaMb: number; percent: number } {
  const usedMb = Math.round((usedBytes / (1024 * 1024)) * 100) / 100;
  const quotaMb = Math.round((quotaBytes / (1024 * 1024)) * 100) / 100;
  const percent = quotaBytes > 0 ? Math.round((usedBytes / quotaBytes) * 1000) / 10 : 0;
  return { usedMb, quotaMb, percent };
}

export type ProjectRole = 'viewer' | 'commenter' | 'editor' | 'owner';
export type ProjectAction = 'read' | 'comment' | 'edit' | 'manage_roles';

const ROLE_RANK: Record<ProjectRole, number> = { viewer: 0, commenter: 1, editor: 2, owner: 3 };
const ACTION_REQ: Record<ProjectAction, number> = { read: 0, comment: 1, edit: 2, manage_roles: 3 };

/** Check whether a collaborator role is allowed to perform an action. */
export function hasRolePermission(role: ProjectRole, action: ProjectAction): boolean {
  return ROLE_RANK[role] >= ACTION_REQ[action];
}

interface UndoNode<T> {
  id: number;
  parent: number | null;
  state: T;
  children: number[];
}

/** Branching undo/redo history tree preserving alternate edit branches. */
export class UndoTree<T> {
  private nodes: UndoNode<T>[] = [];
  private cursor = 0;

  constructor(initial: T) {
    this.nodes.push({ id: 0, parent: null, state: initial, children: [] });
  }

  push(state: T): number {
    const id = this.nodes.length;
    this.nodes.push({ id, parent: this.cursor, state, children: [] });
    this.nodes[this.cursor].children.push(id);
    this.cursor = id;
    return id;
  }

  undo(): T {
    const parent = this.nodes[this.cursor].parent;
    if (parent !== null) this.cursor = parent;
    return this.nodes[this.cursor].state;
  }

  redo(branchIndex = 0): T {
    const kids = this.nodes[this.cursor].children;
    if (kids.length > 0) this.cursor = kids[Math.min(branchIndex, kids.length - 1)];
    return this.nodes[this.cursor].state;
  }

  current(): T {
    return this.nodes[this.cursor].state;
  }

  size(): number {
    return this.nodes.length;
  }
}

/** Keyboard shortcut remapper supporting default, VS Code, and KiCad presets. */
export class ShortcutRemapper {
  private bindings: Record<string, string>;

  constructor(preset: 'default' | 'vscode' | 'kicad' = 'default') {
    this.bindings = preset === 'kicad'
      ? { wire: 'W', move: 'M', rotate: 'R', delete: 'Delete', find: 'Ctrl+F' }
      : preset === 'vscode'
      ? { wire: 'Ctrl+W', move: 'M', rotate: 'R', delete: 'Delete', find: 'Ctrl+Shift+F' }
      : { wire: 'W', move: 'V', rotate: 'R', delete: 'Backspace', find: 'Ctrl+K' };
  }

  rebind(action: string, shortcut: string): void {
    this.bindings[action] = shortcut;
  }

  get(action: string): string | undefined {
    return this.bindings[action];
  }
}

export interface WorkspaceLayout {
  name: string;
  showCode: boolean;
  showInspector: boolean;
  showTerminal: boolean;
  splitRatio: number;
}

/** Store and recall named Studio workspace panel arrangements. */
export class WorkspaceLayoutStore {
  private layouts = new Map<string, WorkspaceLayout>();

  save(layout: WorkspaceLayout): void {
    this.layouts.set(layout.name, { ...layout });
  }

  load(name: string): WorkspaceLayout | null {
    const l = this.layouts.get(name);
    return l ? { ...l } : null;
  }

  list(): string[] {
    return Array.from(this.layouts.keys());
  }
}

/** Produce a clear screen-reader text summary of nets and connected pins. */
export function describeNetlistForScreenReader(nets: Record<string, string[]>): string {
  const entries = Object.entries(nets);
  if (entries.length === 0) return 'Empty circuit with no electrical nets.';
  return entries
    .map(([net, pins]) => `Net ${net} connects ${pins.length} pins: ${pins.join(', ')}.`)
    .join(' ');
}
