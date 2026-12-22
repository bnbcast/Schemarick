/* Simple, macOS-native Version History & Save Checkpoint Sheet across Board, Schematic, PCB, and Code.
 * Defaults to plain-English visual change cards (parts added/updated/wired) with an optional Raw Diff toggle,
 * 1-click Save Version, 1-click Restore Version timeline, and friendly Branch switcher.
 */
import { useMemo, useRef, useState } from 'react';
import { useDialogA11y, useModalScrollLock } from './dialog-a11y.ts';
import { GitBranchesTab } from './GitBranchesTab.tsx';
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
import {
  buildSimpleChangeCards,
  friendlyAreaName,
  type SimpleChangeCard
} from './git-diff-cards.ts';

const HISTORY_ROW_HEIGHT = 76;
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
  const [diffMode, setDiffMode] = useState<'simple' | 'raw'>('simple');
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

  const simpleCards = useMemo(() => (activeDiff ? buildSimpleChangeCards(activeDiff) : []), [activeDiff]);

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
      setErrorMsg('Write a short note first (for example: "Added LED resistor").');
      return;
    }
    const conflicts = analyzeSnapshotConflicts(currentSnapshot);
    if (conflicts.blocked) {
      const first = conflicts.markers[0];
      setErrorMsg(
        `Please resolve conflicting edits first: ${first ? `${first.path}:${first.line}` : conflicts.structural[0] ?? 'conflicting files'}`
      );
      return;
    }
    if (commitGuardRef.current.shouldBlock(`commit:${headCommit?.id ?? 'root'}:${trimmed}`)) {
      setErrorMsg('Saving version… wait a moment before saving again.');
      return;
    }
    setErrorMsg('');
    onCommit(trimmed);
    setCommitMsg('');
  };

  const handleCreateBranch = () => {
    if (!newBranchName.trim()) {
      setErrorMsg('Enter a short name for your new branch (for example: sensor-v2).');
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

  const badgeStyle = (tone: SimpleChangeCard['tone']) =>
    tone === 'green'
      ? { background: 'var(--mac-diff-add-bg)', color: 'var(--mac-diff-add-fg)' }
      : tone === 'red'
        ? { background: 'var(--mac-diff-del-bg)', color: 'var(--mac-diff-del-fg)' }
        : { background: 'var(--mac-sel-bg)', color: 'var(--accent-bright)' };

  const activeArea = activeDiff ? friendlyAreaName(activeDiff) : null;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1400,
        background: 'rgba(0, 0, 0, 0.46)',
        backdropFilter: 'blur(5px)',
        WebkitBackdropFilter: 'blur(5px)',
        display: 'grid',
        placeItems: 'center',
        padding: 16
      }}
    >
      <div
        ref={cardRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Version History"
        data-testid="git-vcs-modal"
        onClick={(e: { stopPropagation: () => void }) => e.stopPropagation()}
        style={{
          width: 920,
          maxWidth: '96vw',
          height: 610,
          maxHeight: '90vh',
          background: 'var(--mac-sheet-bg)',
          color: 'var(--text-1)',
          backdropFilter: 'saturate(185%) blur(28px)',
          WebkitBackdropFilter: 'saturate(185%) blur(28px)',
          borderRadius: 13,
          border: '1px solid var(--mac-hairline-strong)',
          boxShadow: 'var(--shadow-pop)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden'
        }}
      >
        {/* Top macOS Titlebar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '13px 16px',
            background: 'var(--mac-bar-bg)',
            borderBottom: '1px solid var(--mac-hairline)',
            flexShrink: 0
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
            <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="var(--accent-bright)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="10" cy="10" r="7.2" />
              <path d="M10 6v4.2l2.8 1.8" />
            </svg>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14.5, fontWeight: 650, fontFamily: 'var(--font-display)', color: 'var(--text-1)', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>Version History</span>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--accent-bright)', background: 'var(--mac-sel-bg)', padding: '1px 7px', borderRadius: 5 }}>
                  {repo.detachedHeadId ? `preview` : repo.currentBranch}
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 1 }}>
                Save checkpoints of your board, schematic, PCB, and code so you can go back anytime.
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <button
              type="button"
              className="sw-btn subtle"
              onClick={() => onDownloadBundle(`schemarick-backup-${repo.currentBranch}.json`, formatGitBundleJson(repo))}
            >
              Download Backup
            </button>
            <button
              type="button"
              className="mac-float-icon-btn"
              aria-label="Close Version History"
              onClick={onClose}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Simple 3-Tab Segmented Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '8px 16px',
            borderBottom: '1px solid var(--mac-hairline)',
            background: 'var(--mac-subbar-bg)',
            flexShrink: 0
          }}
        >
          <div className="sw-mode-switcher" role="tablist" aria-label="Version history sections">
            <button type="button" role="tab" aria-selected={tab === 'changes'} className={`sw-mode-tab${tab === 'changes' ? ' active' : ''}`} onClick={() => setTab('changes')}>
              Unsaved ({workingDiffs.length})
            </button>
            <button type="button" role="tab" aria-selected={tab === 'history'} className={`sw-mode-tab${tab === 'history' ? ' active' : ''}`} onClick={() => setTab('history')}>
              Saved ({allCommits.length})
            </button>
            <button type="button" role="tab" aria-selected={tab === 'branches'} className={`sw-mode-tab${tab === 'branches' ? ' active' : ''}`} onClick={() => setTab('branches')}>
              Branches ({branchNames.length})
            </button>
          </div>

          <div style={{ fontSize: 12, color: 'var(--text-3)', fontVariantNumeric: 'tabular-nums' }}>
            {currentSnapshot.instancesCount} parts · {currentSnapshot.wiresCount} wires · {Object.keys(currentSnapshot.codeFiles).length} code {Object.keys(currentSnapshot.codeFiles).length === 1 ? 'file' : 'files'}
          </div>
        </div>

        {errorMsg && (
          <div role="alert" style={{ padding: '8px 16px', background: 'var(--mac-diff-del-bg)', color: 'var(--mac-diff-del-fg)', borderBottom: '1px solid var(--mac-hairline)', fontSize: 12 }}>
            {errorMsg}
          </div>
        )}

        {/* TAB 1: UNSAVED CHANGES */}
        {tab === 'changes' && (
          <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '310px minmax(0, 1fr)' }}>
            {/* Left Save Card + Changed Areas */}
            <div style={{ borderRight: '1px solid var(--mac-hairline)', display: 'flex', flexDirection: 'column', minHeight: 0, background: 'var(--mac-sidebar-bg)' }}>
              <div style={{ padding: 14, borderBottom: '1px solid var(--mac-hairline)', display: 'flex', flexDirection: 'column', gap: 9 }}>
                <label htmlFor="git-commit-input" style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-1)' }}>
                  Save a checkpoint
                </label>
                <input
                  id="git-commit-input"
                  data-testid="git-commit-message"
                  type="text"
                  value={commitMsg}
                  onChange={(e: { target: { value: string } }) => setCommitMsg(e.target.value)}
                  onKeyDown={(e: { key: string }) => { if (e.key === 'Enter') handleCommit(); }}
                  placeholder="What changed? e.g. Fixed LED resistor"
                  style={{
                    height: 33,
                    padding: '0 10px',
                    borderRadius: 7,
                    border: '1px solid var(--mac-hairline-strong)',
                    background: 'var(--mac-field-bg)',
                    color: 'var(--text-1)',
                    fontSize: 12.5
                  }}
                />
                <div style={{ display: 'flex', gap: 7 }}>
                  <button
                    type="button"
                    data-testid="git-commit-submit"
                    className="sw-btn primary"
                    style={{ flex: 1, height: 31 }}
                    onClick={handleCommit}
                  >
                    Save Version
                  </button>
                  {workingDiffs.length > 0 && (
                    <button
                      type="button"
                      className="sw-btn subtle"
                      style={{ height: 31 }}
                      title="Revert all unsaved edits back to your last saved version"
                      onClick={onDiscardChanges}
                    >
                      Undo All
                    </button>
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '9px 14px', borderBottom: '1px solid var(--mac-hairline)', fontSize: 11.5, color: 'var(--text-2)' }}>
                <span style={{ fontWeight: 600 }}>What Changed ({workingDiffs.length})</span>
                {workingDiffs.length > 0 && diffMode === 'raw' && (
                  <button
                    type="button"
                    onClick={() => (repo.stagedFiles.length > 0 ? onUnstageAll() : onStageAll(workingDiffs))}
                    style={{ border: 'none', background: 'transparent', color: 'var(--accent-bright)', cursor: 'pointer', fontSize: 11, padding: 0 }}
                  >
                    {repo.stagedFiles.length > 0 ? 'Unselect all' : 'Select all'}
                  </button>
                )}
              </div>

              <div style={{ flex: 1, overflowY: 'auto', padding: 8 }}>
                {workingDiffs.length === 0 ? (
                  <div style={{ padding: '28px 14px', textAlign: 'center', fontSize: 12.5, color: 'var(--text-2)' }}>
                    <div style={{ fontWeight: 600, color: 'var(--green)', marginBottom: 4 }}>Everything is saved</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-3)' }}>
                      Edit your board, schematic, PCB, or code to see changes here.
                    </div>
                  </div>
                ) : (
                  workingDiffs.map((d) => {
                    const isSel = activeDiff?.path === d.path;
                    const area = friendlyAreaName(d);
                    const isStaged = stagedSet.has(d.path);
                    return (
                      <div
                        key={d.path}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '8px 10px',
                          borderRadius: 8,
                          background: isSel ? 'var(--mac-sel-bg)' : 'transparent',
                          marginBottom: 3
                        }}
                      >
                        {diffMode === 'raw' && (
                          <input
                            type="checkbox"
                            aria-label={`Include ${area.title}`}
                            checked={isStaged}
                            onChange={() => onToggleStage(d.path)}
                            style={{ cursor: 'pointer', flexShrink: 0, accentColor: 'var(--accent)' }}
                          />
                        )}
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
                          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: area.color, flexShrink: 0 }} aria-hidden="true" />
                            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {area.title}
                            </span>
                          </div>
                          <span style={{ fontSize: 11.5, color: 'var(--text-3)', paddingLeft: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {area.subtitle}
                          </span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Right Column: Plain-English Change Cards (default) or Raw Diff */}
            <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, background: 'transparent' }}>
              <div style={{ padding: '8px 14px', borderBottom: '1px solid var(--mac-hairline)', background: 'var(--mac-bar-bg)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  {activeArea && <span style={{ width: 8, height: 8, borderRadius: '50%', background: activeArea.color, flexShrink: 0 }} aria-hidden="true" />}
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {activeArea ? activeArea.title : 'No unsaved changes'}
                  </span>
                </div>
                {activeDiff && (
                  <div className="sw-mode-switcher" role="group" aria-label="Change view format">
                    <button
                      type="button"
                      className={`sw-mode-tab${diffMode === 'simple' ? ' active' : ''}`}
                      onClick={() => setDiffMode('simple')}
                    >
                      Simple
                    </button>
                    <button
                      type="button"
                      className={`sw-mode-tab${diffMode === 'raw' ? ' active' : ''}`}
                      onClick={() => setDiffMode('raw')}
                    >
                      Code Diff
                    </button>
                  </div>
                )}
              </div>

              <div style={{ flex: 1, overflow: 'auto', padding: diffMode === 'simple' ? 14 : '8px 0' }}>
                {!activeDiff ? (
                  <div style={{ padding: 20, color: 'var(--text-3)', fontSize: 12.5 }}>
                    No unsaved edits right now. Move a part, connect a wire, or edit firmware code to preview changes here.
                  </div>
                ) : diffMode === 'simple' && activeDiff.domain !== 'code' ? (
                  simpleCards.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {simpleCards.map((card) => (
                        <div
                          key={card.key}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 11,
                            padding: '10px 12px',
                            borderRadius: 9,
                            border: '1px solid var(--mac-hairline)',
                            background: 'var(--surface-1)'
                          }}
                        >
                          <span
                            style={{
                              ...badgeStyle(card.tone),
                              fontSize: 11,
                              fontWeight: 650,
                              padding: '3px 8px',
                              borderRadius: 6,
                              minWidth: 64,
                              textAlign: 'center',
                              flexShrink: 0
                            }}
                          >
                            {card.badge}
                          </span>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-1)' }}>{card.title}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 1 }}>{card.detail}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div style={{ padding: 14, borderRadius: 9, border: '1px solid var(--mac-hairline)', background: 'var(--surface-1)', fontSize: 12.5, color: 'var(--text-2)' }}>
                      {activeDiff.summary}
                    </div>
                  )
                ) : (
                  <div style={{ fontFamily: 'var(--mono)', fontSize: 12, lineHeight: 1.55 }}>
                    {activeDiff.lines.map((line) => (
                      <div
                        key={`${line.kind}:${line.oldLine ?? ''}:${line.newLine ?? ''}`}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '38px 18px minmax(0, 1fr)',
                          padding: '1px 12px',
                          background: line.kind === 'add' ? 'var(--mac-diff-add-bg)' : line.kind === 'del' ? 'var(--mac-diff-del-bg)' : 'transparent',
                          color: line.kind === 'add' ? 'var(--mac-diff-add-fg)' : line.kind === 'del' ? 'var(--mac-diff-del-fg)' : 'var(--text-2)',
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-word'
                        }}
                      >
                        <span style={{ color: 'var(--text-3)', userSelect: 'none', textAlign: 'right', paddingRight: 8 }}>{line.newLine ?? line.oldLine ?? ''}</span>
                        <span style={{ userSelect: 'none', fontWeight: 700 }}>{line.kind === 'add' ? '+' : line.kind === 'del' ? '−' : ' '}</span>
                        <span>{line.text}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: SAVED VERSIONS */}
        {tab === 'history' && (
          <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '320px minmax(0, 1fr)' }}>
            <div
              data-testid="git-history-list"
              onScroll={(e: { currentTarget: { scrollTop: number } }) => setHistoryScrollTop(e.currentTarget.scrollTop)}
              style={{ borderRight: '1px solid var(--mac-hairline)', overflowY: 'auto', background: 'var(--mac-sidebar-bg)', position: 'relative' }}
            >
              <div style={{ height: historyWindow.totalHeight, position: 'relative' }}>
                <div style={{ position: 'absolute', top: historyWindow.offsetY, left: 0, right: 0 }}>
                  {allCommits.slice(historyWindow.startIndex, historyWindow.endIndex).map((c) => {
                    const isCurrent = headCommit?.id === c.id;
                    const isSel = inspectedCommit?.id === c.id;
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
                          borderBottom: '1px solid var(--mac-hairline)',
                          background: isSel ? 'var(--mac-sel-bg)' : 'transparent',
                          textAlign: 'left',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {c.message}
                          </span>
                          {isCurrent && (
                            <span style={{ fontSize: 10.5, fontWeight: 650, color: 'var(--green)', flexShrink: 0 }}>Current</span>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-3)' }}>
                          <span>{c.snapshot.instancesCount} parts · {c.snapshot.wiresCount} wires</span>
                          <span>{fmtDate(c.timestamp)}</span>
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
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, paddingBottom: 12, borderBottom: '1px solid var(--mac-hairline)' }}>
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 650, fontFamily: 'var(--font-display)', color: 'var(--text-1)' }}>{inspectedCommit.message}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 3 }}>
                        Saved {fmtDate(inspectedCommit.timestamp)} on <strong style={{ color: 'var(--text-2)' }}>{inspectedCommit.branch}</strong>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="sw-btn primary"
                      onClick={() => onCheckoutCommit(inspectedCommit.id)}
                    >
                      Restore This Version
                    </button>
                  </div>

                  {inspectedSemanticDiff && (
                    <div data-testid="git-semantic-diff">
                      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 6 }}>Summary</div>
                      <div style={{ padding: '10px 12px', borderRadius: 9, border: '1px solid var(--mac-hairline)', background: 'var(--surface-1)', fontSize: 12.5, color: 'var(--text-1)' }}>
                        {inspectedSemanticDiff.summary}
                      </div>
                    </div>
                  )}

                  <div>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-2)', marginBottom: 6 }}>
                      Changed Areas ({inspectedCommitDiffs.length})
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {inspectedCommitDiffs.map((d) => {
                        const area = friendlyAreaName(d);
                        return (
                          <div key={d.path} style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid var(--mac-hairline)', background: 'var(--surface-1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 600, color: 'var(--text-1)' }}>
                              <span style={{ width: 8, height: 8, borderRadius: '50%', background: area.color }} aria-hidden="true" />
                              {area.title}
                            </span>
                            <span style={{ color: 'var(--text-3)', fontSize: 11.5 }}>{area.subtitle}</span>
                          </div>
                        );
                      })}
                      {inspectedCommitDiffs.length === 0 && (
                        <div style={{ fontSize: 12, color: 'var(--text-3)' }}>Saved checkpoint (same as previous version).</div>
                      )}
                    </div>
                  </div>

                  {mergeConflicts.length > 0 && (
                    <div data-testid="git-conflict-resolution">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-2)' }}>Choose which edit to keep</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-3)' }}>
                          {conflictResolution.resolved} resolved · {conflictResolution.unresolved.length} left
                        </div>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {mergeConflicts.map((conflict) => (
                          <div key={conflict.key} style={{ border: '1px solid var(--mac-hairline)', borderRadius: 8, padding: '8px 10px', background: 'var(--surface-1)' }}>
                            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-1)' }}>
                              {conflict.kind} {conflict.id} · {conflict.field}
                            </div>
                            <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                              {(['ours', 'theirs'] as const).map((choice) => (
                                <button
                                  key={choice}
                                  type="button"
                                  className={`sw-btn ${conflictChoices[conflict.key] === choice ? 'active' : 'subtle'}`}
                                  onClick={() => setConflictChoices((prev) => ({ ...prev, [conflict.key]: choice }))}
                                >
                                  Keep {choice === 'ours' ? 'Current' : 'Incoming'}
                                </button>
                              ))}
                              <button
                                type="button"
                                className="sw-btn subtle"
                                onClick={() => setInspectingConflict((prev) => (prev === conflict.key ? null : conflict.key))}
                              >
                                Details
                              </button>
                            </div>
                            {inspectingConflict === conflict.key && (
                              <pre style={{ margin: '6px 0 0', padding: 8, background: 'var(--bg-canvas)', color: 'var(--text-1)', border: '1px solid var(--mac-hairline)', borderRadius: 6, fontSize: 11, overflowX: 'auto' }}>
{`current:  ${String(conflict.ours === undefined ? 'none' : conflict.ours)}
incoming: ${String(conflict.theirs === undefined ? 'none' : conflict.theirs)}`}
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
          <GitBranchesTab
            repo={repo}
            branchNames={branchNames}
            newBranchName={newBranchName}
            onNewBranchNameChange={setNewBranchName}
            onCreateBranch={handleCreateBranch}
            onSwitchBranch={onSwitchBranch}
            onMergeBranch={onMergeBranch}
            onDeleteBranch={onDeleteBranch}
            formatDate={fmtDate}
          />
        )}
      </div>
    </div>
  );
}
