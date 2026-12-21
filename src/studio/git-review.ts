/* Design review & release governance helpers (strict TS, zero deps):
 * review comments anchored to component/net/coordinate/revision ids, thread
 * lifecycle with audit timestamps, released-revision edit warnings, an audit
 * trail export, and a minimal valid PDF "Design Review Pack" generator.
 */
import { stableStringify } from './git-vcs.ts';

/* ========================================================================== */
/* 0679 / 0680. Design review comments anchored to ids, coordinates, revisions*/
/* ========================================================================== */

export type ReviewAnchor =
  | { kind: 'component'; componentId: string }
  | { kind: 'net'; netId: string }
  | { kind: 'coordinate'; sheetId: string; x: number; y: number };

export type ReviewThreadAction = 'created' | 'replied' | 'resolved' | 'reopened';

export interface ReviewAuditEvent {
  atIso: string;
  action: ReviewThreadAction;
  actor: string;
}

export interface ReviewComment {
  id: string;
  threadId: string;
  revisionId: string;
  anchor: ReviewAnchor;
  author: string;
  text: string;
  createdAtIso: string;
  resolvedAtIso: string | null;
  reopenedAtIso: string | null;
  audit: ReviewAuditEvent[];
}

export interface ReviewFilter {
  revisionId?: string;
  anchorKind?: ReviewAnchor['kind'];
  resolved?: boolean;
  author?: string;
  text?: string;
}

function assertAnchor(anchor: ReviewAnchor): void {
  if (!anchor || typeof anchor !== 'object') throw new Error('Review anchor is required.');
  if (anchor.kind === 'component' && !String(anchor.componentId ?? '').trim()) throw new Error('Component anchor needs a component id.');
  if (anchor.kind === 'net' && !String(anchor.netId ?? '').trim()) throw new Error('Net anchor needs a net id.');
  if (anchor.kind === 'coordinate') {
    if (!String(anchor.sheetId ?? '').trim()) throw new Error('Coordinate anchor needs a sheet id.');
    if (!Number.isFinite(anchor.x) || !Number.isFinite(anchor.y)) throw new Error('Coordinate anchor needs finite x/y.');
  }
  if (!['component', 'net', 'coordinate'].includes(anchor.kind)) throw new Error('Unknown review anchor kind.');
}

function anchorLabel(anchor: ReviewAnchor): string {
  if (anchor.kind === 'component') return `component:${anchor.componentId}`;
  if (anchor.kind === 'net') return `net:${anchor.netId}`;
  return `sheet:${anchor.sheetId}@(${Math.round(anchor.x)},${Math.round(anchor.y)})`;
}

/** Threaded review comments tied to a revision plus component/net/coordinate anchors. */
export class DesignReviewStore {
  private threads = new Map<string, ReviewComment[]>();
  private counter = 0;
  private readonly now: () => string;

  constructor(now: () => string = () => new Date().toISOString()) {
    this.now = now;
  }

  addThread(input: { revisionId: string; anchor: ReviewAnchor; author: string; text: string }): ReviewComment {
    if (!String(input.revisionId ?? '').trim()) throw new Error('Review comments need a revision id.');
    if (!String(input.author ?? '').trim()) throw new Error('Review comments need an author.');
    if (!String(input.text ?? '').trim()) throw new Error('Review comment text cannot be empty.');
    assertAnchor(input.anchor);
    const atIso = this.now();
    const threadId = `thread_${++this.counter}`;
    const comment: ReviewComment = {
      id: `${threadId}_c1`,
      threadId,
      revisionId: input.revisionId,
      anchor: { ...input.anchor },
      author: input.author.trim(),
      text: input.text.trim(),
      createdAtIso: atIso,
      resolvedAtIso: null,
      reopenedAtIso: null,
      audit: [{ atIso, action: 'created', actor: input.author.trim() }]
    };
    this.threads.set(threadId, [comment]);
    return this.clone(comment);
  }

  reply(threadId: string, author: string, text: string): ReviewComment {
    const thread = this.threads.get(threadId);
    if (!thread) throw new Error(`Review thread "${threadId}" not found.`);
    if (!String(text ?? '').trim()) throw new Error('Reply text cannot be empty.');
    const head = thread[thread.length - 1];
    if (!head) throw new Error(`Review thread "${threadId}" is empty.`);
    const atIso = this.now();
    const comment: ReviewComment = {
      id: `${threadId}_c${thread.length + 1}`,
      threadId,
      revisionId: head.revisionId,
      anchor: { ...head.anchor },
      author: String(author ?? '').trim() || 'Anonymous',
      text: text.trim(),
      createdAtIso: atIso,
      resolvedAtIso: head.resolvedAtIso,
      reopenedAtIso: head.reopenedAtIso,
      audit: [...head.audit, { atIso, action: 'replied', actor: String(author ?? '').trim() || 'Anonymous' }]
    };
    thread.push(comment);
    return this.clone(comment);
  }

  resolve(threadId: string, actor: string): boolean {
    const thread = this.threads.get(threadId);
    if (!thread) return false;
    const head = thread[0];
    if (!head || head.resolvedAtIso) return false;
    const atIso = this.now();
    for (const comment of thread) {
      comment.resolvedAtIso = atIso;
      comment.audit.push({ atIso, action: 'resolved', actor });
    }
    return true;
  }

  reopen(threadId: string, actor: string): boolean {
    const thread = this.threads.get(threadId);
    if (!thread || !thread[0]?.resolvedAtIso) return false;
    const atIso = this.now();
    for (const comment of thread) {
      comment.reopenedAtIso = atIso;
      comment.resolvedAtIso = null;
      comment.audit.push({ atIso, action: 'reopened', actor });
    }
    return true;
  }

  isOpen(threadId: string): boolean {
    const thread = this.threads.get(threadId);
    return Boolean(thread && !thread[0]?.resolvedAtIso);
  }

  filter(query: ReviewFilter = {}): ReviewComment[] {
    const out: ReviewComment[] = [];
    for (const thread of this.threads.values()) {
      const head = thread[0];
      if (!head) continue;
      if (query.revisionId && head.revisionId !== query.revisionId) continue;
      if (query.anchorKind && head.anchor.kind !== query.anchorKind) continue;
      if (query.resolved !== undefined && Boolean(head.resolvedAtIso) !== query.resolved) continue;
      if (query.author && !thread.some((c) => c.author === query.author)) continue;
      const queryText = query.text;
      if (queryText && !thread.some((c) => c.text.toLowerCase().includes(queryText.toLowerCase()))) continue;
      out.push(...thread.map((c) => this.clone(c)));
    }
    return out;
  }

  exportAudit(): Array<{ threadId: string; commentId: string; atIso: string; action: ReviewThreadAction; actor: string }> {
    const out: Array<{ threadId: string; commentId: string; atIso: string; action: ReviewThreadAction; actor: string }> = [];
    for (const thread of this.threads.values()) {
      for (const comment of thread) {
        for (const event of comment.audit) out.push({ threadId: comment.threadId, commentId: comment.id, ...event });
      }
    }
    return out.sort((a, b) => (a.atIso === b.atIso ? (a.commentId < b.commentId ? -1 : 1) : a.atIso < b.atIso ? -1 : 1));
  }

  private clone(comment: ReviewComment): ReviewComment {
    return { ...comment, anchor: { ...comment.anchor }, audit: comment.audit.map((e) => ({ ...e })) };
  }
}

/* ========================================================================== */
/* 0681. Released / In Fabrication revision edit warnings                     */
/* ========================================================================== */

export type RevisionStatus = 'Draft' | 'In Review' | 'Released' | 'In Fabrication' | 'Archived';

export interface RevisionEditPolicy {
  allowed: boolean;
  severity: 'none' | 'warning' | 'critical';
  warning: string;
  suggestedAction: 'none' | 'create-revision-branch';
}

/** Warns before editing a revision that was released or sent to fabrication. */
export function revisionEditPolicy(status: RevisionStatus, operation: 'edit' | 'move' | 'delete' | 'edit-rule' = 'edit'): RevisionEditPolicy {
  if (status === 'Released' || status === 'In Fabrication') {
    return {
      allowed: true,
      severity: 'critical',
      warning: `Revision is ${status}: ${operation} will change a frozen artifact. Create a new revision branch and keep this one immutable.`,
      suggestedAction: 'create-revision-branch'
    };
  }
  if (status === 'Archived') {
    return { allowed: true, severity: 'warning', warning: 'Revision is archived; changes are unlikely to be picked up.', suggestedAction: 'none' };
  }
  return { allowed: true, severity: 'none', warning: '', suggestedAction: 'none' };
}

/* ========================================================================== */
/* 0691. Audit trail export                                                   */
/* ========================================================================== */

export type AuditTargetKind = 'component' | 'rule' | 'release-gate' | 'branch' | 'revision' | 'comment';

export interface AuditEntry {
  id: string;
  atIso: string;
  actor: string;
  action: string;
  targetKind: AuditTargetKind;
  targetId: string;
  detail?: string | undefined;
}

function csvField(value: string): string {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Who changed which component/rule/release gate, when, exported as JSON or CSV. */
export class AuditTrail {
  private entries: AuditEntry[] = [];
  private counter = 0;
  private readonly now: () => string;

  constructor(now: () => string = () => new Date().toISOString()) {
    this.now = now;
  }

  record(input: { actor: string; action: string; targetKind: AuditTargetKind; targetId: string; detail?: string }): AuditEntry {
    const entry: AuditEntry = {
      id: `audit_${++this.counter}`,
      atIso: this.now(),
      actor: String(input.actor ?? '').trim() || 'Anonymous',
      action: String(input.action ?? '').trim() || 'changed',
      targetKind: input.targetKind,
      targetId: input.targetId,
      detail: input.detail
    };
    this.entries.push(entry);
    return { ...entry };
  }

  filter(query: { actor?: string; targetKind?: AuditTargetKind; targetId?: string; sinceIso?: string } = {}): AuditEntry[] {
    return this.entries
      .filter((e) => !query.actor || e.actor === query.actor)
      .filter((e) => !query.targetKind || e.targetKind === query.targetKind)
      .filter((e) => !query.targetId || e.targetId === query.targetId)
      .filter((e) => !query.sinceIso || e.atIso >= query.sinceIso)
      .map((e) => ({ ...e }));
  }

  exportJson(): string {
    return stableStringify(this.entries, 2);
  }

  exportCsv(): string {
    const header = 'id,at,actor,action,targetKind,targetId,detail';
    const rows = this.entries.map((e) =>
      [e.id, e.atIso, e.actor, e.action, e.targetKind, e.targetId, e.detail ?? ''].map(csvField).join(',')
    );
    return [header, ...rows].join('\n');
  }

  size(): number {
    return this.entries.length;
  }
}

/* ========================================================================== */
/* 0699. Design Review Pack PDF                                               */
/* ========================================================================== */

export interface DesignReviewPackInput {
  title: string;
  revisionId: string;
  generatedAtIso: string;
  diffSummary: string;
  drcStatus: string;
  openComments: Array<{ id: string; anchor: string; author: string; text: string }>;
  maxCommentLines?: number;
}

function asciiSafe(text: string): string {
  return String(text ?? '').replace(/[^\x20-\x7e]/g, '?');
}

function pdfEscape(text: string): string {
  return asciiSafe(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapLine(text: string, width: number): string[] {
  const safe = asciiSafe(text);
  if (safe.length <= width) return [safe];
  const out: string[] = [];
  let rest = safe;
  while (rest.length > width) {
    let cut = rest.lastIndexOf(' ', width);
    if (cut <= 0) cut = width;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).trimStart();
  }
  if (rest) out.push(rest);
  return out;
}

/** Builds a minimal, valid single-page PDF (Helvetica text) for design review. */
export function buildDesignReviewPackPdf(input: DesignReviewPackInput): string {
  const lines: string[] = [];
  lines.push(input.title || 'Design Review Pack');
  lines.push(`Revision: ${input.revisionId}`);
  lines.push(`Generated: ${input.generatedAtIso}`);
  lines.push('');
  lines.push('DIFF SUMMARY');
  lines.push(input.diffSummary || 'No changes.');
  lines.push('');
  lines.push('DRC STATUS');
  lines.push(input.drcStatus || 'Unknown');
  lines.push('');
  lines.push(`OPEN COMMENTS (${input.openComments.length})`);
  const maxComments = Math.max(0, input.maxCommentLines ?? 40);
  for (const comment of input.openComments.slice(0, maxComments)) {
    lines.push(`- [${comment.id}] ${comment.anchor} (${comment.author})`);
    lines.push(`  ${comment.text.replace(/\s+/g, ' ').trim()}`);
  }
  if (input.openComments.length > maxComments) lines.push(`... ${input.openComments.length - maxComments} more comment(s) truncated`);

  const wrapped: string[] = [];
  for (const line of lines) wrapped.push(...wrapLine(line, 92));
  const pageLines = wrapped.slice(0, 50);
  const content = pageLines
    .map((line, index) => `BT /F1 10 Tf 48 ${760 - index * 14} Td (${pdfEscape(line)}) Tj ET`)
    .join('\n');

  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return pdf;
}
