/* Unified, Synchronized Workspace Start Page shared identically across Board, Schematic, and PCB.
 * Displays live synchronized workspace metrics, 1-click document switches (.brd, .sch, .pcb, firmware),
 * global Git branch & recent commits summary, starter circuits (loadable from any view), and saved projects.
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

/* 0779: first-run onboarding is a dismissible inline checklist. It never blocks
 * the workspace, and each step performs the real action it describes. */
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
  } catch (caught) { reportCaughtError('studio-WorkspaceStartPage', caught); /* private mode: the guide simply reappears next session */ }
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
  /* 0775: numbers and dates follow the user's locale; EDA files never do. */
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

  // 0532: the saved-projects list is searchable, sortable and paginated so 500+ projects stay fast.
  const projectListing = useMemo(() => {
    const entries = savedProjects.map((p) => ({ ...p, ts: p.ts ?? 0, updatedAt: p.updatedAt ?? p.ts ?? 0 }));
    return buildProjectListing(entries, { query: projectQuery, sort: projectSort, page: projectPage, pageSize: 5 });
  }, [savedProjects, projectQuery, projectSort, projectPage]);

  // 0540: warn Safari users whose last backup is missing or older than the 7-day ITP window.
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
    padding: '13px 14px',
    borderRadius: 8,
    border: isCurrent ? '1px solid #2563eb' : '1px solid #e2e8f0',
    background: isCurrent ? '#f4f8ff' : '#ffffff',
    color: '#0f172a',
    cursor: 'pointer',
    textAlign: 'left',
    transition: 'border-color 140ms ease, background 140ms ease'
  });

  const secTitleStyle: CSSProperties = {
    fontSize: 13,
    fontWeight: 600,
    color: '#0f172a',
    letterSpacing: '-0.01em'
  };

  const guideBtnStyle: CSSProperties = {
    height: 26,
    padding: '0 9px',
    borderRadius: 6,
    border: '1px solid #93c5fd',
    background: '#ffffff',
    color: '#1d4ed8',
    fontSize: 12,
    cursor: 'pointer'
  };

  return (
    <div
      data-testid={testId || 'workspace-start-page'}
      style={{
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        background: '#f8f9fb',
        color: '#0f172a',
        colorScheme: 'light'
      }}
    >
      <div style={{ maxWidth: 1120, margin: '0 auto', padding: '24px 28px 36px', display: 'flex', flexDirection: 'column', gap: 22 }}>
        {/* Synchronized Workspace Hero Header */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: 16,
            paddingBottom: 18,
            borderBottom: '1px solid #e2e8f0'
          }}
        >
          <div style={{ minWidth: 240, flex: '1 1 360px' }}>
            <div style={{ fontSize: 12, color: '#64748b', marginBottom: 4 }}>
              Schemarick Synchronized Workspace
              <span aria-hidden="true"> · </span>
              <span>{activeView === 'board' ? 'Board' : activeView === 'schematic' ? 'Schematic' : 'PCB'} Editor</span>
            </div>
            <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', margin: 0, color: '#0f172a' }}>
              {projectTitle}
            </h1>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 8,
                marginTop: 6,
                fontSize: 12.5,
                color: '#475569',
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
                  color: gitDirtyCount > 0 ? '#b45309' : '#15803d',
                  fontWeight: 500,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4
                }}
              >
                <span style={{ fontFamily: 'monospace' }}>{gitBranch}</span>
                <span>{gitDirtyCount > 0 ? `(${gitDirtyCount} uncommitted)` : '(synced)'}</span>
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              data-testid="start-resume-btn"
              onClick={onResumeActive}
              style={{
                height: 36,
                padding: '0 16px',
                borderRadius: 6,
                border: 'none',
                background: '#2563eb',
                color: '#ffffff',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
            >
              {resumeLabel}
            </button>
            <button
              type="button"
              onClick={onNewBlank}
              style={{
                height: 36,
                padding: '0 14px',
                borderRadius: 6,
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#0f172a',
                fontSize: 13,
                fontWeight: 500,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                whiteSpace: 'nowrap'
              }}
            >
              <Icon name="plus" size={13} />
              <span>New Blank</span>
            </button>
            {onImportJson && (
              <button
                type="button"
                onClick={onImportJson}
                style={{
                  height: 36,
                  padding: '0 14px',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#0f172a',
                  fontSize: 13,
                  fontWeight: 500,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap'
                }}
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
              padding: '10px 14px',
              borderRadius: 8,
              border: '1px solid #fcd34d',
              background: '#fffbeb',
              color: '#78350f',
              fontSize: 12.5
            }}
          >
            <span style={{ minWidth: 240, flex: '1 1 360px' }}>
              <strong>Safari may delete local data after 7 days without use.</strong>{' '}
              {itp.daysSinceBackup == null ? 'No backup has been exported from this browser yet.' : `Last backup: ${itp.daysSinceBackup} day(s) ago.`}{' '}
              Export a backup to keep your projects.
            </span>
            <span style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                onClick={handleItpBackup}
                aria-label="Export workspace backup now"
                style={{ height: 30, padding: '0 12px', borderRadius: 6, border: '1px solid #b45309', background: '#b45309', color: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
              >
                Export backup now
              </button>
              <button
                type="button"
                onClick={() => setItpDismissed(true)}
                aria-label="Dismiss Safari storage warning"
                style={{ height: 30, padding: '0 10px', borderRadius: 6, border: '1px solid #fcd34d', background: 'transparent', color: '#78350f', fontSize: 12, cursor: 'pointer' }}
              >
                Dismiss
              </button>
            </span>
          </div>
        )}

        {/* 0779: dismissible first-run guide, inline so it never blocks the workspace */}
        {!onboarding.dismissed && (
          <section aria-label="Getting started" style={{ border: '1px solid #bfdbfe', background: '#eff6ff', borderRadius: 10, padding: '12px 14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
              <h2 style={{ ...secTitleStyle, margin: 0 }}>Getting started</h2>
              <button type="button" onClick={dismissOnboarding} aria-label="Dismiss getting started guide" style={{ border: 'none', background: 'transparent', color: '#475569', fontSize: 12, cursor: 'pointer', padding: 4 }}>
                Dismiss
              </button>
            </div>
            <p style={{ margin: '0 0 8px', fontSize: 12, color: '#475569' }}>
              Three quick steps. Power users can dismiss this and never see it again.
            </p>
            <ol style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 8, fontSize: 12.5, color: '#334155' }}>
              <li>
                <span>{onboarding.done.includes('documents') ? '✓ ' : ''}Open a workspace document</span>
                <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                  {([['Board', onOpenBoard], ['Schematic', onOpenSchematic], ['PCB', onOpenPcb]] as const).map(([label, action]) => (
                    <button key={label} type="button" onClick={() => { action(); completeOnboardingStep('documents'); }} style={guideBtnStyle}>{label}</button>
                  ))}
                </div>
              </li>
              <li>
                <span>{onboarding.done.includes('sample') ? '✓ ' : ''}Load a safe sample circuit</span>
                <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                  <button
                    type="button"
                    disabled={!presets.length}
                    onClick={() => {
                      const first = presets[0];
                      if (!first) return;
                      onLoadPreset(first.id);
                      completeOnboardingStep('sample');
                    }}
                    style={{ ...guideBtnStyle, opacity: presets.length ? 1 : 0.55, cursor: presets.length ? 'pointer' : 'default' }}
                  >
                    {presets[0] ? `Load “${presets[0].title}”` : 'No samples available'}
                  </button>
                </div>
              </li>
              <li>
                <span>{onboarding.done.includes('workspace') ? '✓ ' : ''}Review your workspace</span>
                <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                  <button type="button" onClick={() => { onManageProjects?.(); completeOnboardingStep('workspace'); }} style={guideBtnStyle}>Manage projects</button>
                  <button type="button" onClick={() => { onOpenGit?.(); completeOnboardingStep('workspace'); }} style={guideBtnStyle}>Open Git</button>
                </div>
              </li>
            </ol>
          </section>
        )}

        {/* Synchronized Workspace Documents Strip (Board, Schematic, PCB, Firmware) */}
        <section aria-label="Synchronized workspace documents">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <h2 style={{ ...secTitleStyle, margin: 0 }}>Synchronized Workspace Documents</h2>
            <span style={{ fontSize: 12, color: '#64748b' }}>Edits stay live-synced across every view</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
            <button type="button" onClick={onOpenBoard} style={docCardStyle(activeView === 'board')}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <span style={{ color: '#f59e0b' }} aria-hidden="true">▣</span>
                  <span>Board Canvas</span>
                </span>
                {activeView === 'board' && <span style={{ fontSize: 11, color: '#2563eb', fontWeight: 600 }}>Current</span>}
              </div>
              <div style={{ fontSize: 12, color: '#334155', fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {boardFileName}
              </div>
              <div style={{ fontSize: 11.5, color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>
                {formatUiNumber(locale, partsCount)} parts · {formatUiNumber(locale, wiresCount)} wires
              </div>
            </button>

            <button type="button" onClick={onOpenSchematic} style={docCardStyle(activeView === 'schematic')}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <span style={{ color: '#3b82f6' }} aria-hidden="true">▣</span>
                  <span>Schematic Sheet</span>
                </span>
                {activeView === 'schematic' && <span style={{ fontSize: 11, color: '#2563eb', fontWeight: 600 }}>Current</span>}
              </div>
              <div style={{ fontSize: 12, color: '#334155', fontFamily: 'monospace' }}>*Schematic_1.sch</div>
              <div style={{ fontSize: 11.5, color: ercFindingsCount > 0 ? '#b45309' : '#64748b', fontVariantNumeric: 'tabular-nums' }}>
                {formatUiNumber(locale, netsCount)} nets · {ercFindingsCount > 0 ? `${formatUiNumber(locale, ercFindingsCount)} ERC alerts` : 'ERC clean'}
              </div>
            </button>

            <button type="button" onClick={onOpenPcb} style={docCardStyle(activeView === 'pcb')}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <span style={{ color: '#22c55e' }} aria-hidden="true">▣</span>
                  <span>PCB Layout</span>
                </span>
                {activeView === 'pcb' && <span style={{ fontSize: 11, color: '#2563eb', fontWeight: 600 }}>Current</span>}
              </div>
              <div style={{ fontSize: 12, color: '#334155', fontFamily: 'monospace' }}>*2.4G_Telecontrol.pcb</div>
              <div style={{ fontSize: 11.5, color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>
                2-Layer · 1.6 mm · DRC clean
              </div>
            </button>

            <button type="button" onClick={onOpenCode} style={docCardStyle(false)}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <Icon name="code" size={13} />
                  <span>Firmware Source</span>
                </span>
                <span style={{ fontSize: 11, color: '#64748b' }}>Code →</span>
              </div>
              <div style={{ fontSize: 12, color: '#334155', fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {codeTitle || 'main.ino'}
              </div>
              <div style={{ fontSize: 11.5, color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>
                {formatUiNumber(locale, codeFileCount)} {codeFileCount === 1 ? 'source file' : 'source files'} tracked in Git
              </div>
            </button>
          </div>
        </section>

        {/* Balanced 2-Column Workspace Body: Starter Circuits (left) + Saved Projects & Git History (right) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 22, alignItems: 'start' }}>
          {/* Left: Starter Circuits */}
          <section aria-label="Starter circuits" style={{ gridColumn: 'span 1' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
              <h2 style={{ ...secTitleStyle, margin: 0 }}>Starter Circuits ({formatUiNumber(locale, filteredPresets.length)})</h2>
              <input
                type="search"
                aria-label="Filter starter circuits"
                placeholder="Filter circuits…"
                value={presetQuery}
                onChange={(e: { target: { value: string } }) => setPresetQuery(e.target.value)}
                style={{
                  width: 170,
                  height: 28,
                  padding: '0 9px',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#0f172a',
                  fontSize: 12
                }}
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
                      padding: '11px 13px',
                      borderRadius: 8,
                      border: isActive ? '1px solid #2563eb' : '1px solid #e2e8f0',
                      background: isActive ? '#eff6ff' : '#ffffff',
                      color: '#0f172a',
                      cursor: 'pointer',
                      textAlign: 'left'
                    }}
                  >
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: isActive ? '#1d4ed8' : '#0f172a', lineHeight: 1.35 }}>
                      {p.title}
                    </span>
                    <span style={{ fontSize: 11.5, color: '#64748b', fontVariantNumeric: 'tabular-nums' }}>
                      {p.partsCount != null ? `${formatUiNumber(locale, p.partsCount)} parts` : 'Circuit preset'}
                      {p.wiresCount != null ? ` · ${formatUiNumber(locale, p.wiresCount)} wires` : ''}
                      {isActive ? ' · Loaded' : ''}
                    </span>
                  </button>
                );
              })}
              {filteredPresets.length === 0 && (
                <div style={{ fontSize: 12.5, color: '#64748b', padding: '12px 4px' }}>
                  No starter circuits match “{presetQuery}”.
                </div>
              )}
            </div>
          </section>

          {/* Right: Saved Projects + Recent Git History */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <section aria-label="Saved projects">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <h2 style={{ ...secTitleStyle, margin: 0 }}>Saved Projects ({formatUiNumber(locale, savedProjects.length)})</h2>
                <button
                  type="button"
                  onClick={onManageProjects}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#2563eb',
                    fontSize: 12,
                    fontWeight: 500,
                    cursor: 'pointer',
                    padding: 0
                  }}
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
                  style={{ flex: 1, minWidth: 0, height: 30, padding: '0 9px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#ffffff', color: '#0f172a', fontSize: 12 }}
                />
                <select
                  aria-label="Sort saved projects"
                  value={projectSort}
                  onChange={(e: { target: { value: string } }) => { setProjectSort(e.target.value as ProjectSort); setProjectPage(1); }}
                  style={{ height: 30, padding: '0 6px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#ffffff', color: '#0f172a', fontSize: 12 }}
                >
                  <option value="updated">Recently updated</option>
                  <option value="name">Name A–Z</option>
                  <option value="parts">Most parts</option>
                </select>
              </div>
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  overflow: 'hidden'
                }}
              >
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
                        padding: '9px 13px',
                        border: 'none',
                        borderTop: idx > 0 ? '1px solid #f1f5f9' : 'none',
                        background: '#ffffff',
                        color: '#0f172a',
                        cursor: 'pointer',
                        textAlign: 'left',
                        fontSize: 12.5
                      }}
                    >
                      <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pr.name}</span>
                      <span style={{ fontSize: 11.5, color: '#64748b', fontFamily: 'monospace', flexShrink: 0 }}>{formatUiNumber(locale, pr.count)} parts</span>
                    </button>
                  ))
                ) : savedProjects.length > 0 ? (
                  <div style={{ padding: '14px', fontSize: 12.5, color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <span>No projects match “{projectQuery}”.</span>
                    <button type="button" onClick={() => { setProjectQuery(''); setProjectPage(1); }} style={{ height: 28, padding: '0 10px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#ffffff', color: '#0f172a', fontSize: 12, cursor: 'pointer' }}>
                      Clear search
                    </button>
                  </div>
                ) : (
                  <div style={{ padding: '14px 14px', fontSize: 12.5, color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <span>No saved local projects yet.</span>
                    <button
                      type="button"
                      onClick={onManageProjects}
                      style={{
                        height: 28,
                        padding: '0 10px',
                        borderRadius: 6,
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: '#0f172a',
                        fontSize: 12,
                        cursor: 'pointer'
                      }}
                    >
                      Save Current
                    </button>
                  </div>
                )}
                {projectListing.pageCount > 1 && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '6px 10px', borderTop: '1px solid #f1f5f9', fontSize: 11.5, color: '#64748b' }}>
                    <button
                      type="button"
                      aria-label="Previous projects page"
                      disabled={!projectListing.hasPrev}
                      onClick={() => setProjectPage((p) => Math.max(1, p - 1))}
                      style={{ height: 24, padding: '0 8px', borderRadius: 5, border: '1px solid #cbd5e1', background: '#ffffff', color: projectListing.hasPrev ? '#0f172a' : '#94a3b8', cursor: projectListing.hasPrev ? 'pointer' : 'default' }}
                    >
                      ‹ Prev
                    </button>
                    <span aria-live="polite" style={{ fontVariantNumeric: 'tabular-nums' }}>Page {formatUiNumber(locale, projectListing.page)} / {formatUiNumber(locale, projectListing.pageCount)} · {formatUiNumber(locale, projectListing.total)} total</span>
                    <button
                      type="button"
                      aria-label="Next projects page"
                      disabled={!projectListing.hasNext}
                      onClick={() => setProjectPage((p) => p + 1)}
                      style={{ height: 24, padding: '0 8px', borderRadius: 5, border: '1px solid #cbd5e1', background: '#ffffff', color: projectListing.hasNext ? '#0f172a' : '#94a3b8', cursor: projectListing.hasNext ? 'pointer' : 'default' }}
                    >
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
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#2563eb',
                    fontSize: 12,
                    fontWeight: 500,
                    cursor: 'pointer',
                    padding: 0
                  }}
                >
                  Open Git VCS →
                </button>
              </div>
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  overflow: 'hidden'
                }}
              >
                {recentCommits.slice(0, 4).map((c, idx) => (
                  <div
                    key={c.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '8px 13px',
                      borderTop: idx > 0 ? '1px solid #f1f5f9' : 'none',
                      fontSize: 12
                    }}
                  >
                    <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <code style={{ fontSize: 11, color: '#2563eb', fontFamily: 'monospace', flexShrink: 0 }}>{c.id}</code>
                      <span style={{ color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.message}</span>
                    </div>
                    <span style={{ fontSize: 11, color: '#64748b', flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                      {formatRelTime(c.timestamp, locale)}
                    </span>
                  </div>
                ))}
                {recentCommits.length === 0 && (
                  <div style={{ padding: '12px 14px', fontSize: 12, color: '#64748b' }}>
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
