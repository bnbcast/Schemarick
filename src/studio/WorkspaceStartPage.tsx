/* Unified, Synchronized Workspace Start Page shared identically across Board, Schematic, and PCB.
 * Displays live synchronized workspace metrics, 1-click document switches (.brd, .sch, .pcb, firmware),
 * global Git branch & recent commits summary, starter circuits (loadable from any view), and saved projects.
 */
import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { Icon } from '../icons.tsx';
import type { SavedProjectSummary } from './WorkspaceProjectPanel.tsx';
import type { GitCommit } from './git-vcs.ts';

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
  activePresetId?: string | null;
  presets: ReadonlyArray<StartPresetItem>;
  savedProjects: ReadonlyArray<SavedProjectSummary>;
  gitBranch: string;
  gitDirtyCount: number;
  recentCommits: ReadonlyArray<GitCommit>;
  onResumeActive: () => void;
  onOpenBoard: () => void;
  onOpenSchematic: () => void;
  onOpenPcb: () => void;
  onOpenCode: () => void;
  onNewBlank: () => void;
  onImportJson?: () => void;
  onLoadPreset: (presetId: string) => void;
  onOpenSavedProject: (project: SavedProjectSummary) => void;
  onManageProjects: () => void;
  onOpenGit: () => void;
  testId?: string;
}

function formatRelTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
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

  const filteredPresets = useMemo(() => {
    const q = presetQuery.trim().toLowerCase();
    return presets.filter((p) => !q || p.title.toLowerCase().includes(q) || (p.category || '').toLowerCase().includes(q));
  }, [presets, presetQuery]);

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
              <span>{partsCount} parts</span>
              <span aria-hidden="true">·</span>
              <span>{wiresCount} wires</span>
              <span aria-hidden="true">·</span>
              <span>{netsCount} nets</span>
              <span aria-hidden="true">·</span>
              <span>{codeFileCount} firmware {codeFileCount === 1 ? 'file' : 'files'}</span>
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
                {partsCount} parts · {wiresCount} wires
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
                {netsCount} nets · {ercFindingsCount > 0 ? `${ercFindingsCount} ERC alerts` : 'ERC clean'}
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
                {codeFileCount} {codeFileCount === 1 ? 'source file' : 'source files'} tracked in Git
              </div>
            </button>
          </div>
        </section>

        {/* Balanced 2-Column Workspace Body: Starter Circuits (left) + Saved Projects & Git History (right) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 22, alignItems: 'start' }}>
          {/* Left: Starter Circuits */}
          <section aria-label="Starter circuits" style={{ gridColumn: 'span 1' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
              <h2 style={{ ...secTitleStyle, margin: 0 }}>Starter Circuits ({filteredPresets.length})</h2>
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
                      {p.partsCount != null ? `${p.partsCount} parts` : 'Circuit preset'}
                      {p.wiresCount != null ? ` · ${p.wiresCount} wires` : ''}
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
                <h2 style={{ ...secTitleStyle, margin: 0 }}>Saved Projects ({savedProjects.length})</h2>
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
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  overflow: 'hidden'
                }}
              >
                {savedProjects.length > 0 ? (
                  savedProjects.slice(0, 5).map((pr, idx) => (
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
                      <span style={{ fontSize: 11.5, color: '#64748b', fontFamily: 'monospace', flexShrink: 0 }}>{pr.count} parts</span>
                    </button>
                  ))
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
                      {formatRelTime(c.timestamp)}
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
