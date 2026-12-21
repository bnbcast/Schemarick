/* Global Git Version Control Modal synchronized across Board, Schematic, PCB, and Firmware Code.
 * Provides Staging/Changes + Live Line Diff, Commit History (Checkout/Inspect), Branch Management
 * (Create, Switch, Merge, Delete), Discard Working Changes, and Git Bundle JSON Export.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { useDialogA11y } from './dialog-a11y.ts';
import { sharedBodyScrollLock } from './a11y-dialog.ts';
import {
  analyzeSnapshotConflicts,
  computeWorkspaceDiff,
  DuplicateActionGuard,
  formatGitBundleJson,
  getAllCommitsNewestFirst,
  getHeadCommit,
  type GitCommit,
  type GitRepoState,
  type WorkspaceFileDiff,
  type WorkspaceSnapshot
} from './git-vcs.ts';
import {
  applyHardwareConflictChoices,
  buildHardwareConflicts,
  computeSemanticHardwareDiff,
  computeVirtualWindow,
  type ConflictChoice
} from './git-hardening.ts';

const HISTORY_ROW_HEIGHT = 80;
const HISTORY_VIEWPORT_HEIGHT = 460;

export interface GitVcsModalProps {
  open: boolean;
  repo: GitRepoState;
  currentSnapshot: WorkspaceSnapshot;
  onClose: () => void;
  onToggleStage: (filePath: string) => void;
  onStageAll: (diffs: WorkspaceFileDiff[]) => void;
  onUnstageAll: () => void;
  onCommit: (message: string) => void;
  onCreateBranch: (name: string) => void;
  onSwitchBranch: (name: string) => void;
  onMergeBranch: (sourceBranch: string) => void;
  onDeleteBranch: (name: string) => void;
  onCheckoutCommit: (commitId: string) => void;
  onDiscardChanges: () => void;
  onDownloadBundle: (filename: string, content: string) => void;
}

function fmtDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso;
  }
}

/** Hold the shared body scroll lock while a modal is open (0792). */
function useModalScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const lock = sharedBodyScrollLock();
    if (!lock) return;
    return lock.lock();
  }, [active]);
}

export default function GitVcsModal({
  open,
  repo,
  currentSnapshot,
  onClose,
  onToggleStage,
  onStageAll,
  onUnstageAll,
  onCommit,
  onCreateBranch,
  onSwitchBranch,
  onMergeBranch,
  onDeleteBranch,
  onCheckoutCommit,
  onDiscardChanges,
  onDownloadBundle
}: GitVcsModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  useDialogA11y(cardRef, open ? onClose : () => {});
  useModalScrollLock(open);

  const [tab, setTab] = useState<'changes' | 'history' | 'branches'>('changes');
  const [commitMsg, setCommitMsg] = useState('');
  const [newBranchName, setNewBranchName] = useState('');
  const [selectedDiffPath, setSelectedDiffPath] = useState<string | null>(null);
  const [selectedCommitId, setSelectedCommitId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [historyScrollTop, setHistoryScrollTop] = useState(0);
  const [conflictChoices, setConflictChoices] = useState<Record<string, ConflictChoice>>({});
  const [inspectingConflict, setInspectingConflict] = useState<string | null>(null);
  const commitGuardRef = useRef(new DuplicateActionGuard(750));

  const headCommit = useMemo(() => getHeadCommit(repo), [repo]);
  const workingDiffs = useMemo(
    () => computeWorkspaceDiff(headCommit?.snapshot ?? null, currentSnapshot),
    [headCommit, currentSnapshot]
  );
  const allCommits = useMemo(() => getAllCommitsNewestFirst(repo), [repo]);
  const branchNames = useMemo(() => Object.keys(repo.branches).sort((a, b) => (a === 'main' ? -1 : b === 'main' ? 1 : a.localeCompare(b))), [repo.branches]);

  const activeDiff: WorkspaceFileDiff | null = useMemo(() => {
    if (!workingDiffs.length) return null;
    return workingDiffs.find((d) => d.path === selectedDiffPath) ?? workingDiffs[0] ?? null;
  }, [workingDiffs, selectedDiffPath]);

  const inspectedCommit: GitCommit | null = useMemo(() => {
    if (!allCommits.length) return null;
    return (selectedCommitId ? repo.commits[selectedCommitId] : null) ?? headCommit ?? allCommits[0] ?? null;
  }, [allCommits, selectedCommitId, repo.commits, headCommit]);

  const inspectedCommitDiffs = useMemo(() => {
    if (!inspectedCommit) return [];
    const parent = inspectedCommit.parentId ? repo.commits[inspectedCommit.parentId] : null;
    return computeWorkspaceDiff(parent?.snapshot ?? null, inspectedCommit.snapshot);
  }, [inspectedCommit, repo.commits]);

  const inspectedSemanticDiff = useMemo(() => {
    if (!inspectedCommit) return null;
    const parent = inspectedCommit.parentId ? repo.commits[inspectedCommit.parentId] : null;
    return computeSemanticHardwareDiff(parent?.snapshot ?? null, inspectedCommit.snapshot);
  }, [inspectedCommit, repo.commits]);

  const mergeConflicts = useMemo(() => {
    if (!inspectedCommit?.mergeParentId) return [];
    const parent = inspectedCommit.parentId ? repo.commits[inspectedCommit.parentId] : null;
    const mergeParent = repo.commits[inspectedCommit.mergeParentId];
    if (!mergeParent) return [];
    return buildHardwareConflicts(parent?.snapshot ?? null, inspectedCommit.snapshot, mergeParent.snapshot);
  }, [inspectedCommit, repo.commits]);

  const conflictResolution = useMemo(
    () => applyHardwareConflictChoices(mergeConflicts, conflictChoices),
    [mergeConflicts, conflictChoices]
  );

  const historyWindow = useMemo(
    () =>
      computeVirtualWindow({
        total: allCommits.length,
        scrollTop: historyScrollTop,
        viewportHeight: HISTORY_VIEWPORT_HEIGHT,
        rowHeight: HISTORY_ROW_HEIGHT,
        overscan: 4
      }),
    [allCommits.length, historyScrollTop]
  );

  if (!open) return null;

  const stagedSet = new Set(repo.stagedFiles);

  const handleCommit = () => {
    const trimmed = commitMsg.trim();
    if (!trimmed) {
      setErrorMsg('Enter a commit message describing your Board, Schematic, PCB, or firmware changes.');
      return;
    }
    const conflicts = analyzeSnapshotConflicts(currentSnapshot);
    if (conflicts.blocked) {
      const first = conflicts.markers[0];
      setErrorMsg(
        `Resolve merge conflicts before committing: ${first ? `${first.path}:${first.line}` : conflicts.structural[0] ?? 'conflicting files'}`
      );
      return;
    }
    if (commitGuardRef.current.shouldBlock(`commit:${headCommit?.id ?? 'root'}:${trimmed}`)) {
      setErrorMsg('This commit is already being created. Wait a moment before committing again.');
      return;
    }
    setErrorMsg('');
    onCommit(trimmed);
    setCommitMsg('');
  };

  const handleCreateBranch = () => {
    if (!newBranchName.trim()) {
      setErrorMsg('Enter a branch name (e.g. feature/sensor-v2).');
      return;
    }
    setErrorMsg('');
    try {
      onCreateBranch(newBranchName);
      setNewBranchName('');
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : 'Could not create branch.');
    }
  };

  const tabBtnStyle = (active: boolean): CSSProperties => ({
    height: 30,
    padding: '0 12px',
    borderRadius: 6,
    border: 'none',
    background: active ? '#ffffff' : 'transparent',
    color: active ? '#0f172a' : '#475569',
    fontSize: 12.5,
    fontWeight: active ? 600 : 500,
    cursor: 'pointer',
    boxShadow: active ? '0 1px 2px rgba(15,23,42,0.08)' : 'none',
    whiteSpace: 'nowrap'
  });

  const domainTagColor = (domain: WorkspaceFileDiff['domain']) =>
    domain === 'board' ? '#d97706' : domain === 'schematic' ? '#2563eb' : domain === 'pcb' ? '#16a34a' : '#7c3aed';

  const statusChar = (kind: WorkspaceFileDiff['kind']) =>
    kind === 'added' ? 'A' : kind === 'deleted' ? 'D' : 'M';

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1400,
        background: 'rgba(15, 23, 42, 0.48)',
        display: 'grid',
        placeItems: 'center',
        padding: 16,
        colorScheme: 'light'
      }}
    >
      <div
        ref={cardRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Global Git Version Control"
        data-testid="git-vcs-modal"
        onClick={(e: { stopPropagation: () => void }) => e.stopPropagation()}
        style={{
          width: 960,
          maxWidth: '96vw',
          height: 620,
          maxHeight: '90vh',
          background: '#ffffff',
          color: '#0f172a',
          borderRadius: 10,
          border: '1px solid #cbd5e1',
          boxShadow: '0 22px 54px rgba(15, 23, 42, 0.28)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        }}
      >
        {/* Top Modal Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '12px 16px',
            background: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            flexShrink: 0
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="#2563eb" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="6" cy="5" r="2.2" />
              <circle cx="6" cy="15" r="2.2" />
              <circle cx="14.5" cy="8.5" r="2.2" />
              <path d="M6 7.2v5.6M6 7.5c0 2.5 2 3.5 6.3 1.5" />
            </svg>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>Global Git Version Control</span>
                <span style={{ fontSize: 12, fontWeight: 500, fontFamily: 'monospace', color: '#2563eb' }}>
                  {repo.detachedHeadId ? `detached@${repo.detachedHeadId}` : repo.currentBranch}
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: '#64748b' }}>
                Tracks Board (.brd), Schematic (.sch), PCB (.pcb), and Firmware Code in one synchronized history.
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => onDownloadBundle(`schemarick-git-${repo.currentBranch}.json`, formatGitBundleJson(repo))}
              style={{
                height: 30,
                padding: '0 11px',
                borderRadius: 6,
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#0f172a',
                fontSize: 12,
                fontWeight: 500,
                cursor: 'pointer'
              }}
            >
              Export Git Bundle
            </button>
            <button
              type="button"
              aria-label="Close Git Version Control"
              onClick={onClose}
              style={{
                height: 30,
                padding: '0 11px',
                borderRadius: 6,
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#334155',
                fontSize: 12,
                fontWeight: 500,
                cursor: 'pointer'
              }}
            >
              Close
            </button>
          </div>
        </div>

        {/* Navigation Sub-bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '8px 16px',
            borderBottom: '1px solid #e2e8f0',
            background: '#ffffff',
            flexShrink: 0
          }}
        >
          <div style={{ display: 'inline-flex', gap: 3, padding: 3, background: '#f1f5f9', borderRadius: 8 }} role="tablist" aria-label="Git sections">
            <button type="button" role="tab" aria-selected={tab === 'changes'} onClick={() => setTab('changes')} style={tabBtnStyle(tab === 'changes')}>
              Changes ({workingDiffs.length})
            </button>
            <button type="button" role="tab" aria-selected={tab === 'history'} onClick={() => setTab('history')} style={tabBtnStyle(tab === 'history')}>
              History ({allCommits.length})
            </button>
            <button type="button" role="tab" aria-selected={tab === 'branches'} onClick={() => setTab('branches')} style={tabBtnStyle(tab === 'branches')}>
              Branches ({branchNames.length})
            </button>
          </div>

          <div style={{ fontSize: 12, color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>
            HEAD <code style={{ fontFamily: 'monospace', color: '#0f172a', fontWeight: 600 }}>{headCommit?.id ?? 'none'}</code>
            <span aria-hidden="true"> · </span>
            <span>{currentSnapshot.instancesCount} parts · {currentSnapshot.wiresCount} wires · {Object.keys(currentSnapshot.codeFiles).length} code files</span>
          </div>
        </div>

        {errorMsg && (
          <div role="alert" style={{ padding: '7px 16px', background: '#fef2f2', color: '#b91c1c', borderBottom: '1px solid #fecaca', fontSize: 12 }}>
            {errorMsg}
          </div>
        )}

        {/* TAB 1: WORKING CHANGES + COMMIT + DIFF VIEWER */}
        {tab === 'changes' && (
          <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '320px minmax(0, 1fr)' }}>
            {/* Left Column: Commit composer & changed file list */}
            <div style={{ borderRight: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', minHeight: 0, background: '#fcfcfd' }}>
              <div style={{ padding: 12, borderBottom: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label htmlFor="git-commit-input" style={{ fontSize: 11.5, fontWeight: 600, color: '#334155' }}>
                  Commit synchronized workspace
                </label>
                <input
                  id="git-commit-input"
                  data-testid="git-commit-message"
                  type="text"
                  value={commitMsg}
                  onChange={(e: { target: { value: string } }) => setCommitMsg(e.target.value)}
                  onKeyDown={(e: { key: string }) => { if (e.key === 'Enter') handleCommit(); }}
                  placeholder="Describe circuit, layout, or code change…"
                  style={{
                    height: 32,
                    padding: '0 10px',
                    borderRadius: 6,
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#0f172a',
                    fontSize: 12.5
                  }}
                />
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    data-testid="git-commit-submit"
                    onClick={handleCommit}
                    style={{
                      flex: 1,
                      height: 32,
                      borderRadius: 6,
                      border: 'none',
                      background: '#2563eb',
                      color: '#ffffff',
                      fontSize: 12.5,
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Commit to {repo.currentBranch}
                  </button>
                  {workingDiffs.length > 0 && (
                    <button
                      type="button"
                      title="Restore working tree to HEAD"
                      onClick={onDiscardChanges}
                      style={{
                        height: 32,
                        padding: '0 10px',
                        borderRadius: 6,
                        border: '1px solid #fecaca',
                        background: '#fff5f5',
                        color: '#b91c1c',
                        fontSize: 12,
                        fontWeight: 500,
                        cursor: 'pointer'
                      }}
                    >
                      Discard
                    </button>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', borderBottom: '1px solid #f1f5f9', fontSize: 11.5, color: '#475569' }}>
                <span style={{ fontWeight: 600 }}>Changed Files ({workingDiffs.length})</span>
                {workingDiffs.length > 0 && (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" onClick={() => onStageAll(workingDiffs)} style={{ border: 'none', background: 'transparent', color: '#2563eb', cursor: 'pointer', fontSize: 11.5, padding: 0 }}>
                      Stage all
                    </button>
                    {repo.stagedFiles.length > 0 && (
                      <button type="button" onClick={onUnstageAll} style={{ border: 'none', background: 'transparent', color: '#64748b', cursor: 'pointer', fontSize: 11.5, padding: 0 }}>
                        Unstage
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div style={{ flex: 1, overflowY: 'auto', padding: 6 }}>
                {workingDiffs.length === 0 ? (
                  <div style={{ padding: '24px 12px', textAlign: 'center', fontSize: 12.5, color: '#64748b' }}>
                    Working tree is clean and synchronized with <code style={{ fontFamily: 'monospace', color: '#0f172a' }}>{headCommit?.id}</code>.
                    <div style={{ fontSize: 11.5, marginTop: 6 }}>
                      You can still create a checkpoint commit above anytime.
                    </div>
                  </div>
                ) : (
                  workingDiffs.map((d) => {
                    const isSel = activeDiff?.path === d.path;
                    const isStaged = stagedSet.has(d.path);
                    return (
                      <div
                        key={d.path}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '7px 8px',
                          borderRadius: 6,
                          background: isSel ? '#eff6ff' : 'transparent',
                          marginBottom: 2
                        }}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Stage ${d.path}`}
                          checked={isStaged}
                          onChange={() => onToggleStage(d.path)}
                          style={{ cursor: 'pointer', flexShrink: 0 }}
                        />
                        <button
                          type="button"
                          onClick={() => setSelectedDiffPath(d.path)}
                          style={{
                            flex: 1,
                            minWidth: 0,
                            border: 'none',
                            background: 'transparent',
                            textAlign: 'left',
                            cursor: 'pointer',
                            padding: 0,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 2
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                            <span style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {d.path}
                            </span>
                            <span style={{ fontSize: 11, fontWeight: 700, fontFamily: 'monospace', color: domainTagColor(d.domain), flexShrink: 0 }}>
                              {statusChar(d.kind)}
                            </span>
                          </div>
                          <span style={{ fontSize: 11, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {d.summary}
                          </span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Column: Live Unified Diff Viewer */}
            <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, background: '#ffffff' }}>
              <div style={{ padding: '9px 14px', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#0f172a' }}>
                  {activeDiff ? activeDiff.path : 'No uncommitted diff'}
                </span>
                {activeDiff && (
                  <span style={{ fontFamily: 'monospace', fontSize: 11.5 }}>
                    <span style={{ color: '#16a34a', marginRight: 8 }}>+{activeDiff.additions}</span>
                    <span style={{ color: '#dc2626' }}>-{activeDiff.deletions}</span>
                  </span>
                )}
              </div>
              <div style={{ flex: 1, overflow: 'auto', fontFamily: 'monospace', fontSize: 12, lineHeight: 1.55, padding: '8px 0' }}>
                {activeDiff && activeDiff.lines.length > 0 ? (
                  activeDiff.lines.map((line, i) => (
                    <div
                      key={i}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '42px 42px 18px minmax(0, 1fr)',
                        padding: '0 12px',
                        background: line.kind === 'add' ? '#ecfdf5' : line.kind === 'del' ? '#fef2f2' : 'transparent',
                        color: line.kind === 'add' ? '#14532d' : line.kind === 'del' ? '#991b1b' : '#334155',
                        whiteSpace: 'pre'
                      }}
                    >
                      <span style={{ color: '#94a3b8', userSelect: 'none', textAlign: 'right', paddingRight: 8 }}>{line.oldLine ?? ''}</span>
                      <span style={{ color: '#94a3b8', userSelect: 'none', textAlign: 'right', paddingRight: 8 }}>{line.newLine ?? ''}</span>
                      <span style={{ userSelect: 'none', fontWeight: 700 }}>{line.kind === 'add' ? '+' : line.kind === 'del' ? '-' : ' '}</span>
                      <span style={{ overflowX: 'visible' }}>{line.text}</span>
                    </div>
                  ))
                ) : (
                  <div style={{ padding: 24, color: '#64748b', fontFamily: 'inherit', fontSize: 12.5 }}>
                    Modify parts on the Board, move components in Schematic/PCB, or edit firmware code to inspect live line-by-line diffs here.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: COMMIT HISTORY */}
        {tab === 'history' && (
          <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '360px minmax(0, 1fr)' }}>
            <div
              data-testid="git-history-list"
              onScroll={(e: { currentTarget: { scrollTop: number } }) => setHistoryScrollTop(e.currentTarget.scrollTop)}
              style={{ borderRight: '1px solid #e2e8f0', overflowY: 'auto', background: '#fcfcfd', position: 'relative' }}
            >
              <div style={{ height: historyWindow.totalHeight, position: 'relative' }}>
                <div style={{ position: 'absolute', top: historyWindow.offsetY, left: 0, right: 0 }}>
                  {allCommits.slice(historyWindow.startIndex, historyWindow.endIndex).map((c) => {
                    const isHead = headCommit?.id === c.id;
                    const isSel = inspectedCommit?.id === c.id;
                    const branchLabels = Object.entries(repo.branches)
                      .filter(([, id]) => id === c.id)
                      .map(([name]) => name);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCommitId(c.id)}
                        style={{
                          width: '100%',
                          minHeight: HISTORY_ROW_HEIGHT,
                          boxSizing: 'border-box',
                          padding: '10px 14px',
                          border: 'none',
                          borderBottom: '1px solid #f1f5f9',
                          background: isSel ? '#eff6ff' : '#ffffff',
                          textAlign: 'left',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                            <code style={{ fontFamily: 'monospace', fontSize: 11.5, fontWeight: 700, color: '#2563eb' }}>{c.id}</code>
                            {isHead && <span style={{ fontSize: 11, fontWeight: 600, color: '#15803d' }}>HEAD</span>}
                            {branchLabels.map((b) => (
                              <span key={b} style={{ fontSize: 11, fontFamily: 'monospace', color: '#475569' }}>[{b}]</span>
                            ))}
                          </div>
                          <span style={{ fontSize: 11, color: '#64748b', flexShrink: 0 }}>{fmtDate(c.timestamp)}</span>
                        </div>
                        <div style={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {c.message}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>
                          {c.snapshot.instancesCount} parts · {c.snapshot.wiresCount} wires · {Object.keys(c.snapshot.codeFiles).length} code files
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, overflowY: 'auto', padding: 16, gap: 14 }}>
              {inspectedCommit ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, paddingBottom: 12, borderBottom: '1px solid #e2e8f0' }}>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>{inspectedCommit.message}</div>
                      <div style={{ fontSize: 12, color: '#64748b', marginTop: 4, fontFamily: 'monospace' }}>
                        {inspectedCommit.id} · branch {inspectedCommit.branch} · {fmtDate(inspectedCommit.timestamp)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onCheckoutCommit(inspectedCommit.id)}
                      style={{
                        height: 32,
                        padding: '0 14px',
                        borderRadius: 6,
                        border: 'none',
                        background: '#2563eb',
                        color: '#ffffff',
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      Restore Snapshot
                    </button>
                  </div>

                  <div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 8 }}>
                      Synchronized Snapshot Contents ({inspectedCommitDiffs.length} changed files)
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {inspectedCommitDiffs.map((d) => (
                        <div key={d.path} style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                          <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#0f172a' }}>{d.path}</span>
                          <span style={{ color: '#64748b', fontSize: 11.5 }}>{d.summary}</span>
                        </div>
                      ))}
                      {inspectedCommitDiffs.length === 0 && (
                        <div style={{ fontSize: 12, color: '#64748b' }}>Checkpoint snapshot (identical tree to parent commit).</div>
                      )}
                    </div>
                  </div>

                  {inspectedSemanticDiff && (
                    <div data-testid="git-semantic-diff">
                      <div style={{ fontSize: 12, fontWeight: 600, color: '#334155', marginBottom: 8 }}>Semantic hardware diff</div>
                      <div style={{ padding: '8px 10px', borderRadius: 6, border: '1px solid #e2e8f0', background: '#f8fafc', fontSize: 12, color: '#334155' }}>
                        {inspectedSemanticDiff.summary}
                      </div>
                      {[
                        ['Added parts', inspectedSemanticDiff.partsAdded],
                        ['Removed parts', inspectedSemanticDiff.partsRemoved],
                        ['Moved parts', inspectedSemanticDiff.partsMoved.map((m) => `${m.id} (${m.from.x},${m.from.y}) → (${m.to.x},${m.to.y})`)],
                        ['Changed values', inspectedSemanticDiff.valuesChanged.map((v) => `${v.id}: ${v.from} → ${v.to}`)],
                        ['Net changes', inspectedSemanticDiff.netsChanged.map((n) => `${n.id}: ${n.from || '∅'} → ${n.to || '∅'}`)],
                        ['Bendpoints', inspectedSemanticDiff.bendpointsChanged],
                        ['New DRC issues', inspectedSemanticDiff.drcDelta.added],
                        ['Resolved DRC issues', inspectedSemanticDiff.drcDelta.resolved]
                      ]
                        .filter(([, values]) => (values as string[]).length > 0)
                        .map(([label, values]) => (
                          <div key={label as string} style={{ marginTop: 6, fontSize: 11.5, color: '#475569' }}>
                            <strong>{label as string}:</strong> {(values as string[]).join(', ')}
                          </div>
                        ))}
                    </div>
                  )}

                  {mergeConflicts.length > 0 && (
                    <div data-testid="git-conflict-resolution">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: '#334155' }}>Merge conflict resolution</div>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>
                          {conflictResolution.resolved} resolved · {conflictResolution.unresolved.length} unresolved
                        </div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {mergeConflicts.map((conflict) => (
                          <div key={conflict.key} style={{ border: '1px solid #e2e8f0', borderRadius: 6, padding: '8px 10px', background: '#ffffff' }}>
                            <div style={{ fontSize: 12, fontWeight: 600, color: '#0f172a', fontFamily: 'monospace' }}>
                              {conflict.kind} {conflict.id} · {conflict.field}
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginTop: 6, fontSize: 11.5, fontFamily: 'monospace' }}>
                              <span style={{ color: '#15803d', background: '#f0fdf4', padding: '3px 6px', borderRadius: 4 }}>{conflict.oursLine}</span>
                              <span style={{ color: '#1d4ed8', background: '#eff6ff', padding: '3px 6px', borderRadius: 4 }}>{conflict.theirsLine}</span>
                            </div>
                            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                              {(['ours', 'theirs'] as const).map((choice) => (
                                <button
                                  key={choice}
                                  type="button"
                                  onClick={() => setConflictChoices((prev) => ({ ...prev, [conflict.key]: choice }))}
                                  style={{
                                    height: 26,
                                    padding: '0 9px',
                                    borderRadius: 5,
                                    border: `1px solid ${conflictChoices[conflict.key] === choice ? '#2563eb' : '#cbd5e1'}`,
                                    background: conflictChoices[conflict.key] === choice ? '#eff6ff' : '#ffffff',
                                    color: '#0f172a',
                                    fontSize: 11.5,
                                    cursor: 'pointer'
                                  }}
                                >
                                  Keep {choice === 'ours' ? 'Ours' : 'Theirs'}
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => setInspectingConflict((prev) => (prev === conflict.key ? null : conflict.key))}
                                style={{ height: 26, padding: '0 9px', borderRadius: 5, border: '1px solid #cbd5e1', background: '#ffffff', color: '#0f172a', fontSize: 11.5, cursor: 'pointer' }}
                              >
                                Inspect Diff
                              </button>
                              {conflictChoices[conflict.key] && (
                                <span style={{ alignSelf: 'center', fontSize: 11.5, color: '#15803d' }}>
                                  resolved → {String(conflictChoices[conflict.key])}
                                </span>
                              )}
                            </div>
                            {inspectingConflict === conflict.key && (
                              <pre style={{ margin: '6px 0 0', padding: 8, background: '#0f172a', color: '#e2e8f0', borderRadius: 5, fontSize: 11, overflowX: 'auto' }}>
{`base:   ${String(conflict.base === undefined ? '∅' : conflict.base)}
ours:   ${String(conflict.ours === undefined ? '∅' : conflict.ours)}
theirs: ${String(conflict.theirs === undefined ? '∅' : conflict.theirs)}`}
                              </pre>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : null}
            </div>
          </div>
        )}

        {/* TAB 3: BRANCHES */}
        {tab === 'branches' && (
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', maxWidth: 520 }}>
              <input
                type="text"
                data-testid="git-new-branch-input"
                aria-label="New branch name"
                value={newBranchName}
                onChange={(e: { target: { value: string } }) => setNewBranchName(e.target.value)}
                onKeyDown={(e: { key: string }) => { if (e.key === 'Enter') handleCreateBranch(); }}
                placeholder="New branch name (e.g. feature/pcb-rev2)"
                style={{
                  flex: 1,
                  height: 34,
                  padding: '0 10px',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#0f172a',
                  fontSize: 12.5
                }}
              />
              <button
                type="button"
                data-testid="git-create-branch-btn"
                onClick={handleCreateBranch}
                style={{
                  height: 34,
                  padding: '0 14px',
                  borderRadius: 6,
                  border: 'none',
                  background: '#2563eb',
                  color: '#ffffff',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap'
                }}
              >
                Create &amp; Switch
              </button>
            </div>

            <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
              {branchNames.map((name, idx) => {
                const isCurrent = name === repo.currentBranch && !repo.detachedHeadId;
                const branchHead = repo.branches[name];
                const commit = branchHead !== undefined ? repo.commits[branchHead] : undefined;
                return (
                  <div
                    key={name}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '11px 14px',
                      borderTop: idx > 0 ? '1px solid #f1f5f9' : 'none',
                      background: isCurrent ? '#f4f8ff' : '#ffffff'
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <code style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 700, color: isCurrent ? '#1d4ed8' : '#0f172a' }}>{name}</code>
                        {isCurrent && <span style={{ fontSize: 11.5, fontWeight: 600, color: '#15803d' }}>Current branch</span>}
                      </div>
                      {commit && (
                        <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                          <code>{commit.id}</code> · {commit.message} · {fmtDate(commit.timestamp)}
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      {!isCurrent && (
                        <>
                          <button
                            type="button"
                            onClick={() => onSwitchBranch(name)}
                            style={{
                              height: 28,
                              padding: '0 10px',
                              borderRadius: 6,
                              border: '1px solid #cbd5e1',
                              background: '#ffffff',
                              color: '#0f172a',
                              fontSize: 12,
                              fontWeight: 500,
                              cursor: 'pointer'
                            }}
                          >
                            Checkout
                          </button>
                          <button
                            type="button"
                            onClick={() => onMergeBranch(name)}
                            style={{
                              height: 28,
                              padding: '0 10px',
                              borderRadius: 6,
                              border: '1px solid #bfdbfe',
                              background: '#eff6ff',
                              color: '#1d4ed8',
                              fontSize: 12,
                              fontWeight: 500,
                              cursor: 'pointer'
                            }}
                          >
                            Merge into {repo.currentBranch}
                          </button>
                          {name !== 'main' && (
                            <button
                              type="button"
                              onClick={() => onDeleteBranch(name)}
                              style={{
                                height: 28,
                                padding: '0 9px',
                                borderRadius: 6,
                                border: '1px solid #fecaca',
                                background: '#fff5f5',
                                color: '#b91c1c',
                                fontSize: 12,
                                cursor: 'pointer'
                              }}
                            >
                              Delete
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
