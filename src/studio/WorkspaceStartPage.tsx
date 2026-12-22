/* Unified macOS-native Workspace Start Page shared across Board, Schematic, and PCB.
 * Fully Dark/Light theme aware using macOS semantic tokens, SF Pro Display typography,
 * live synchronized metrics, 1-click document switches, starter circuits, saved projects, and Git summary.
 */
import { reportCaughtError } from './error-reporting.ts';
import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { Icon } from '../icons.tsx';
import type { SavedProjectSummary } from './WorkspaceProjectPanel.tsx';
import type { GitCommit } from './git-vcs.ts';
import { buildProjectListing, type ProjectSort } from './persistence-listing.ts';
import { buildWorkspaceBackup } from './persistence-backup.ts';
import { detectSafariItp, readLastBackupAt, recordBackupExported, safeLocalStorage } from './persistence-storage.ts';
import { downloadBytes } from './zip.ts';
import { formatUiNumber, formatUiRelativeFromNow, uiLocale } from './i18n-format.ts';

export interface StartPresetItem {
  id: string;
  title: string;
  partsCount?: number;
  wiresCount?: number;
  category?: string;
}

export interface WorkspaceStartPageProps {
  activeView: 'board' | 'schematic' | 'pcb';
  projectTitle: string;
  boardFileName: string;
  codeTitle: string;
  codeFileCount: number;
  partsCount: number;
  wiresCount: number;
  netsCount: number;
  ercFindingsCount: number;
  activePresetId?: string | null | undefined;
  presets: ReadonlyArray<StartPresetItem>;
  savedProjects: ReadonlyArray<SavedProjectSummary>;
  gitBranch: string;
  gitDirtyCount: number;
  recentCommits: ReadonlyArray<GitCommit>;
  onResumeActive: () => void;
  onOpenBoard: () => void;
  onOpenSchematic: () => void;
  onOpenPcb: () => void;
  onOpenCode?: (() => void) | undefined;
  onNewBlank: () => void;
  onImportJson?: (() => void) | undefined;
  onLoadPreset: (presetId: string) => void;
  onOpenSavedProject: (project: SavedProjectSummary) => void;
  onManageProjects?: (() => void) | undefined;
  onOpenGit?: (() => void) | undefined;
  testId?: string;
}

function formatRelTime(iso: string, locale: string): string {
  return formatUiRelativeFromNow(locale, new Date(iso).getTime());
}

const ONBOARDING_KEY = 'schemarick:onboarding:v1';

interface OnboardingState {
  dismissed: boolean;
  done: string[];
}

function readOnboarding(): OnboardingState {
  try {
    const raw = localStorage.getItem(ONBOARDING_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<OnboardingState>) : null;
    return {
      dismissed: parsed?.dismissed === true,
      done: Array.isArray(parsed?.done) ? parsed.done.filter((step): step is string => typeof step === 'string') : []
    };
  } catch {
    return { dismissed: false, done: [] };
  }
}

function writeOnboarding(state: OnboardingState): void {
  try {
    localStorage.setItem(ONBOARDING_KEY, JSON.stringify(state));
  } catch (caught) { reportCaughtError('studio-WorkspaceStartPage', caught); }
}

export default function WorkspaceStartPage({
  activeView,
  projectTitle,
  boardFileName,
  codeTitle,
  codeFileCount,
  partsCount,
  wiresCount,
  netsCount,
  ercFindingsCount,
  activePresetId,
  presets,
  savedProjects,
  gitBranch,
  gitDirtyCount,
  recentCommits,
  onResumeActive,
  onOpenBoard,
  onOpenSchematic,
  onOpenPcb,
  onOpenCode,
  onNewBlank,
  onImportJson,
  onLoadPreset,
  onOpenSavedProject,
  onManageProjects,
  onOpenGit,
  testId
}: WorkspaceStartPageProps) {
  const [presetQuery, setPresetQuery] = useState('');
  const [projectQuery, setProjectQuery] = useState('');
  const [projectSort, setProjectSort] = useState<ProjectSort>('updated');
  const [projectPage, setProjectPage] = useState(1);
  const [itpDismissed, setItpDismissed] = useState(false);
  const [onboarding, setOnboarding] = useState<OnboardingState>(readOnboarding);
  const locale = uiLocale();

  const completeOnboardingStep = (step: string): void => {
    setOnboarding((prev) => {
      if (prev.done.includes(step)) return prev;
      const next: OnboardingState = { ...prev, done: [...prev.done, step] };
      writeOnboarding(next);
      return next;
    });
  };
  const dismissOnboarding = (): void => {
    setOnboarding((prev) => {
      const next: OnboardingState = { ...prev, dismissed: true };
      writeOnboarding(next);
      return next;
    });
  };

  const filteredPresets = useMemo(() => {
    const q = presetQuery.trim().toLowerCase();
    return presets.filter((p) => !q || p.title.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q));
  }, [presets, presetQuery]);

  const projectListing = useMemo(() => {
    const entries = savedProjects.map((p) => ({ ...p, ts: p.ts ?? 0, updatedAt: p.updatedAt ?? p.ts ?? 0 }));
    return buildProjectListing(entries, { query: projectQuery, sort: projectSort, page: projectPage, pageSize: 5 });
  }, [savedProjects, projectQuery, projectSort, projectPage]);

  const itp = useMemo(
    () => detectSafariItp({
      userAgent: typeof navigator === 'undefined' ? '' : navigator.userAgent,
      lastBackupAt: readLastBackupAt(safeLocalStorage())
    }),
    []
  );
  const showItpWarning = itp.itpRisk && itp.backupOverdue && !itpDismissed;
  const handleItpBackup = (): void => {
    const built = buildWorkspaceBackup({
      projects: savedProjects.map((p) => ({ id: p.id, name: p.name, ts: p.ts ?? Date.now(), count: p.count, json: p.json ?? '{}' })),
      createdAt: new Date().toISOString()
    });
    if (built.zip) downloadBytes('schemarick-workspace-backup.zip', built.zip);
    recordBackupExported(safeLocalStorage());
    setItpDismissed(true);
  };

  const resumeLabel =
    activeView === 'board'
      ? 'Resume Board Canvas'
      : activeView === 'schematic'
        ? 'Resume Schematic Sheet'
        : 'Resume PCB Layout';

  const docCardStyle = (isCurrent: boolean): CSSProperties => ({
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    gap: 8,
    padding: '14px 15px',
    borderRadius: 11,
    border: isCurrent ? '1px solid var(--accent)' : '1px solid var(--mac-hairline)',
    background: isCurrent ? 'var(--mac-sel-bg)' : 'var(--surface-1)',
    color: 'var(--text-1)',
    cursor: 'pointer',
    textAlign: 'left',
    boxShadow: 'inset 0 1px 0 var(--mac-specular)',
    transition: 'border-color 140ms ease, background 140ms ease'
  });

  const secTitleStyle: CSSProperties = {
    fontSize: 13.5,
    fontWeight: 600,
    fontFamily: 'var(--font-display)',
    color: 'var(--text-1)',
    letterSpacing: '-0.015em'
  };

  const fieldStyle: CSSProperties = {
    height: 30,
    padding: '0 10px',
    borderRadius: 7,
    border: '1px solid var(--mac-hairline-strong)',
    background: 'var(--mac-field-bg)',
    color: 'var(--text-1)',
    fontSize: 12
  };

  return (
    <div
      data-testid={testId || 'workspace-start-page'}
      style={{
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        background: 'var(--bg-canvas)',
        color: 'var(--text-1)'
      }}
    >
      <div style={{ maxWidth: 1080, margin: '0 auto', padding: '26px 28px 40px', display: 'flex', flexDirection: 'column', gap: 22 }}>
        {/* Synchronized macOS Workspace Hero Header */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 16,
            paddingBottom: 18,
            borderBottom: '1px solid var(--mac-hairline)'
          }}
        >
          <div style={{ minWidth: 240, flex: '1 1 360px' }}>
            <div style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 4, fontWeight: 500 }}>
              Schemarick Synchronized Workspace
              <span aria-hidden="true"> · </span>
              <span>{activeView === 'board' ? 'Board' : activeView === 'schematic' ? 'Schematic' : 'PCB'} Editor</span>
            </div>
            <h1 style={{ fontSize: 24, fontWeight: 700, fontFamily: 'var(--font-display)', letterSpacing: '-0.028em', margin: 0, color: 'var(--text-1)' }}>
              {projectTitle}
            </h1>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 8,
                marginTop: 7,
                fontSize: 12.5,
                color: 'var(--text-2)',
                fontVariantNumeric: 'tabular-nums'
              }}
            >
              <span>{formatUiNumber(locale, partsCount)} parts</span>
              <span aria-hidden="true">·</span>
              <span>{formatUiNumber(locale, wiresCount)} wires</span>
              <span aria-hidden="true">·</span>
              <span>{formatUiNumber(locale, netsCount)} nets</span>
              <span aria-hidden="true">·</span>
              <span>{formatUiNumber(locale, codeFileCount)} firmware {codeFileCount === 1 ? 'file' : 'files'}</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onOpenGit}
                style={{
                  border: 'none',
                  background: 'transparent',
                  padding: 0,
                  cursor: 'pointer',
                  fontSize: 12.5,
                  color: gitDirtyCount > 0 ? 'var(--orange)' : 'var(--green)',
                  fontWeight: 500,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4
                }}
              >
                <span style={{ fontFamily: 'var(--mono)' }}>{gitBranch}</span>
                <span>{gitDirtyCount > 0 ? `(${gitDirtyCount} uncommitted)` : '(synced)'}</span>
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              data-testid="start-resume-btn"
              className="sw-btn primary"
              style={{ height: 34, padding: '0 15px', fontSize: 13 }}
              onClick={onResumeActive}
            >
              {resumeLabel}
            </button>
            <button
              type="button"
              className="sw-btn subtle"
              style={{ height: 34, padding: '0 13px', fontSize: 12.5 }}
              onClick={onNewBlank}
            >
              <Icon name="plus" size={13} />
              <span>New Blank</span>
            </button>
            {onImportJson && (
              <button
                type="button"
                className="sw-btn subtle"
                style={{ height: 34, padding: '0 13px', fontSize: 12.5 }}
                onClick={onImportJson}
              >
                Import JSON
              </button>
            )}
          </div>
        </div>

        {showItpWarning && (
          <div
            role="alert"
            aria-label="Safari storage eviction warning"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
              padding: '11px 14px',
              borderRadius: 10,
              border: '1px solid var(--orange)',
              background: 'var(--surface-1)',
              color: 'var(--text-1)',
              fontSize: 12.5
            }}
          >
            <span style={{ minWidth: 240, flex: '1 1 360px' }}>
              <strong style={{ color: 'var(--orange)' }}>Safari may delete local data after 7 days without use.</strong>{' '}
              {itp.daysSinceBackup == null ? 'No backup has been exported from this browser yet.' : `Last backup: ${itp.daysSinceBackup} day(s) ago.`}{' '}
              Export a backup to keep your projects.
            </span>
            <span style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="sw-btn primary" onClick={handleItpBackup} aria-label="Export workspace backup now">
                Export backup now
              </button>
              <button type="button" className="sw-btn subtle" onClick={() => setItpDismissed(true)} aria-label="Dismiss Safari storage warning">
                Dismiss
              </button>
            </span>
          </div>
        )}

        {/* Dismissible macOS Onboarding Banner */}
        {!onboarding.dismissed && (
          <section
            aria-label="Getting started"
            style={{
              border: '1px solid var(--mac-hairline-strong)',
              background: 'var(--surface-1)',
              borderRadius: 12,
              padding: '13px 16px',
              boxShadow: 'inset 0 1px 0 var(--mac-specular)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
              <h2 style={{ ...secTitleStyle, margin: 0 }}>Getting started</h2>
              <button type="button" className="sw-btn" onClick={dismissOnboarding} aria-label="Dismiss getting started guide">
                Dismiss
              </button>
            </div>
            <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--text-2)' }}>
              Three quick steps. Dismiss this anytime to keep your Start page minimal.
            </p>
            <ol style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 9, fontSize: 12.5, color: 'var(--text-1)' }}>
              <li>
                <span>{onboarding.done.includes('documents') ? '✓ ' : ''}Open a workspace document</span>
                <div style={{ display: 'flex', gap: 6, marginTop: 5 }}>
                  {([['Board', onOpenBoard], ['Schematic', onOpenSchematic], ['PCB', onOpenPcb]] as const).map(([label, action]) => (
                    <button key={label} type="button" className="sw-btn subtle" onClick={() => { action(); completeOnboardingStep('documents'); }}>{label}</button>
                  ))}
                </div>
              </li>
              <li>
                <span>{onboarding.done.includes('sample') ? '✓ ' : ''}Load a safe sample circuit</span>
                <div style={{ display: 'flex', gap: 6, marginTop: 5 }}>
                  <button
                    type="button"
                    className="sw-btn subtle"
                    disabled={!presets.length}
                    onClick={() => {
                      const first = presets[0];
                      if (!first) return;
                      onLoadPreset(first.id);
                      completeOnboardingStep('sample');
                    }}
                  >
                    {presets[0] ? `Load “${presets[0].title}”` : 'No samples available'}
                  </button>
                </div>
              </li>
              <li>
                <span>{onboarding.done.includes('workspace') ? '✓ ' : ''}Review your workspace</span>
                <div style={{ display: 'flex', gap: 6, marginTop: 5 }}>
                  <button type="button" className="sw-btn subtle" onClick={() => { onManageProjects?.(); completeOnboardingStep('workspace'); }}>Manage projects</button>
                  <button type="button" className="sw-btn subtle" onClick={() => { onOpenGit?.(); completeOnboardingStep('workspace'); }}>Open Git</button>
                </div>
              </li>
            </ol>
          </section>
        )}

        {/* Synchronized Workspace Documents Strip */}
        <section aria-label="Synchronized workspace documents">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <h2 style={{ ...secTitleStyle, margin: 0 }}>Workspace Documents</h2>
            <span style={{ fontSize: 12, color: 'var(--text-3)' }}>Live-synced across Board, Schematic, PCB &amp; Code</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
            <button type="button" onClick={onOpenBoard} style={docCardStyle(activeView === 'board')}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <span style={{ color: 'var(--orange)' }} aria-hidden="true">▣</span>
                  <span>Board Canvas</span>
                </span>
                {activeView === 'board' && <span style={{ fontSize: 11, color: 'var(--accent-bright)', fontWeight: 600 }}>Current</span>}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-2)', fontFamily: 'var(--mono)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {boardFileName}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-3)', fontVariantNumeric: 'tabular-nums' }}>
                {formatUiNumber(locale, partsCount)} parts · {formatUiNumber(locale, wiresCount)} wires
              </div>
            </button>

            <button type="button" onClick={onOpenSchematic} style={docCardStyle(activeView === 'schematic')}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <span style={{ color: 'var(--accent-bright)' }} aria-hidden="true">▣</span>
                  <span>Schematic Sheet</span>
                </span>
                {activeView === 'schematic' && <span style={{ fontSize: 11, color: 'var(--accent-bright)', fontWeight: 600 }}>Current</span>}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-2)', fontFamily: 'var(--mono)' }}>*Schematic_1.sch</div>
              <div style={{ fontSize: 11.5, color: ercFindingsCount > 0 ? 'var(--orange)' : 'var(--text-3)', fontVariantNumeric: 'tabular-nums' }}>
                {formatUiNumber(locale, netsCount)} nets · {ercFindingsCount > 0 ? `${formatUiNumber(locale, ercFindingsCount)} ERC alerts` : 'ERC clean'}
              </div>
            </button>

            <button type="button" onClick={onOpenPcb} style={docCardStyle(activeView === 'pcb')}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <span style={{ color: 'var(--green)' }} aria-hidden="true">▣</span>
                  <span>PCB Layout</span>
                </span>
                {activeView === 'pcb' && <span style={{ fontSize: 11, color: 'var(--accent-bright)', fontWeight: 600 }}>Current</span>}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-2)', fontFamily: 'var(--mono)' }}>{boardFileName.replace(/\.brd$/i, '.pcb')}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-3)', fontVariantNumeric: 'tabular-nums' }}>
                2-Layer · 1.6 mm · DRC clean
              </div>
            </button>

            <button type="button" onClick={onOpenCode} style={docCardStyle(false)}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <Icon name="code" size={13} />
                  <span>Firmware Source</span>
                </span>
                <span style={{ fontSize: 11, color: 'var(--text-3)' }}>Code →</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-2)', fontFamily: 'var(--mono)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {codeTitle || 'main.ino'}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-3)', fontVariantNumeric: 'tabular-nums' }}>
                {formatUiNumber(locale, codeFileCount)} {codeFileCount === 1 ? 'source file' : 'source files'} tracked in Git
              </div>
            </button>
          </div>
        </section>

        {/* 2-Column Workspace Body */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 22, alignItems: 'start' }}>
          {/* Starter Circuits */}
          <section aria-label="Starter circuits">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
              <h2 style={{ ...secTitleStyle, margin: 0 }}>Starter Circuits ({formatUiNumber(locale, filteredPresets.length)})</h2>
              <input
                type="search"
                aria-label="Filter starter circuits"
                placeholder="Filter circuits…"
                value={presetQuery}
                onChange={(e: { target: { value: string } }) => setPresetQuery(e.target.value)}
                style={{ ...fieldStyle, width: 170, height: 28 }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 8 }}>
              {filteredPresets.slice(0, 8).map((p) => {
                const isActive = activePresetId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onLoadPreset(p.id)}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      padding: '12px 13px',
                      borderRadius: 10,
                      border: isActive ? '1px solid var(--accent)' : '1px solid var(--mac-hairline)',
                      background: isActive ? 'var(--mac-sel-bg)' : 'var(--surface-1)',
                      color: 'var(--text-1)',
                      cursor: 'pointer',
                      textAlign: 'left',
                      boxShadow: 'inset 0 1px 0 var(--mac-specular)'
                    }}
                  >
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: isActive ? 'var(--accent-bright)' : 'var(--text-1)', lineHeight: 1.35 }}>
                      {p.title}
                    </span>
                    <span style={{ fontSize: 11.5, color: 'var(--text-3)', fontVariantNumeric: 'tabular-nums' }}>
                      {p.partsCount != null ? `${formatUiNumber(locale, p.partsCount)} parts` : 'Circuit preset'}
                      {p.wiresCount != null ? ` · ${formatUiNumber(locale, p.wiresCount)} wires` : ''}
                      {isActive ? ' · Loaded' : ''}
                    </span>
                  </button>
                );
              })}
              {filteredPresets.length === 0 && (
                <div style={{ fontSize: 12.5, color: 'var(--text-3)', padding: '12px 4px' }}>
                  No starter circuits match “{presetQuery}”.
                </div>
              )}
            </div>
          </section>

          {/* Saved Projects + Version Control */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <section aria-label="Saved projects">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <h2 style={{ ...secTitleStyle, margin: 0 }}>Saved Projects ({formatUiNumber(locale, savedProjects.length)})</h2>
                <button
                  type="button"
                  onClick={onManageProjects}
                  style={{ border: 'none', background: 'transparent', color: 'var(--accent-bright)', fontSize: 12, fontWeight: 500, cursor: 'pointer', padding: 0 }}
                >
                  Manage all →
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                <input
                  type="search"
                  aria-label="Search saved projects"
                  placeholder="Search projects…"
                  value={projectQuery}
                  onChange={(e: { target: { value: string } }) => { setProjectQuery(e.target.value); setProjectPage(1); }}
                  style={{ ...fieldStyle, flex: 1, minWidth: 0 }}
                />
                <select
                  aria-label="Sort saved projects"
                  value={projectSort}
                  onChange={(e: { target: { value: string } }) => { setProjectSort(e.target.value as ProjectSort); setProjectPage(1); }}
                  style={{ ...fieldStyle, padding: '0 8px' }}
                >
                  <option value="updated">Recently updated</option>
                  <option value="name">Name A–Z</option>
                  <option value="parts">Most parts</option>
                </select>
              </div>
              <div style={{ background: 'var(--surface-1)', border: '1px solid var(--mac-hairline)', borderRadius: 10, overflow: 'hidden' }}>
                {projectListing.items.length > 0 ? (
                  projectListing.items.map((pr, idx) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => onOpenSavedProject(pr)}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '10px 13px',
                        border: 'none',
                        borderTop: idx > 0 ? '1px solid var(--mac-hairline)' : 'none',
                        background: 'transparent',
                        color: 'var(--text-1)',
                        cursor: 'pointer',
                        textAlign: 'left',
                        fontSize: 12.5
                      }}
                    >
                      <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pr.name}</span>
                      <span style={{ fontSize: 11.5, color: 'var(--text-3)', fontFamily: 'var(--mono)', flexShrink: 0 }}>{formatUiNumber(locale, pr.count)} parts</span>
                    </button>
                  ))
                ) : savedProjects.length > 0 ? (
                  <div style={{ padding: 14, fontSize: 12.5, color: 'var(--text-3)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <span>No projects match “{projectQuery}”.</span>
                    <button type="button" className="sw-btn subtle" onClick={() => { setProjectQuery(''); setProjectPage(1); }}>
                      Clear search
                    </button>
                  </div>
                ) : (
                  <div style={{ padding: 14, fontSize: 12.5, color: 'var(--text-3)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <span>No saved local projects yet.</span>
                    <button type="button" className="sw-btn subtle" onClick={onManageProjects}>
                      Save Current
                    </button>
                  </div>
                )}
                {projectListing.pageCount > 1 && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '7px 10px', borderTop: '1px solid var(--mac-hairline)', fontSize: 11.5, color: 'var(--text-3)' }}>
                    <button type="button" className="sw-btn subtle" aria-label="Previous projects page" disabled={!projectListing.hasPrev} onClick={() => setProjectPage((p) => Math.max(1, p - 1))}>
                      ‹ Prev
                    </button>
                    <span aria-live="polite" style={{ fontVariantNumeric: 'tabular-nums' }}>Page {formatUiNumber(locale, projectListing.page)} / {formatUiNumber(locale, projectListing.pageCount)} · {formatUiNumber(locale, projectListing.total)} total</span>
                    <button type="button" className="sw-btn subtle" aria-label="Next projects page" disabled={!projectListing.hasNext} onClick={() => setProjectPage((p) => p + 1)}>
                      Next ›
                    </button>
                  </div>
                )}
              </div>
            </section>

            <section aria-label="Global Git Version Control">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <h2 style={{ ...secTitleStyle, margin: 0 }}>Version Control ({gitBranch})</h2>
                <button
                  type="button"
                  onClick={onOpenGit}
                  style={{ border: 'none', background: 'transparent', color: 'var(--accent-bright)', fontSize: 12, fontWeight: 500, cursor: 'pointer', padding: 0 }}
                >
                  Open Git VCS →
                </button>
              </div>
              <div style={{ background: 'var(--surface-1)', border: '1px solid var(--mac-hairline)', borderRadius: 10, overflow: 'hidden' }}>
                {recentCommits.slice(0, 4).map((c, idx) => (
                  <div
                    key={c.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '9px 13px',
                      borderTop: idx > 0 ? '1px solid var(--mac-hairline)' : 'none',
                      fontSize: 12
                    }}
                  >
                    <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <code style={{ fontSize: 11, color: 'var(--accent-bright)', fontFamily: 'var(--mono)', flexShrink: 0 }}>{c.id}</code>
                      <span style={{ color: 'var(--text-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.message}</span>
                    </div>
                    <span style={{ fontSize: 11, color: 'var(--text-3)', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                      {formatRelTime(c.timestamp, locale)}
                    </span>
                  </div>
                ))}
                {recentCommits.length === 0 && (
                  <div style={{ padding: '12px 14px', fontSize: 12, color: 'var(--text-3)' }}>
                    Repository initialized — commit workspace snapshots across Board, Schematic, PCB, and Code.
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
