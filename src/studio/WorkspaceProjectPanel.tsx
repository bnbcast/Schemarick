/* Unified Project Sidebar Panel shared across Board, Schematic, and PCB views.
 * Displays the active Workspace Files (.brd, .sch, .pcb, main.ino), Saved Projects list,
 * and quick + New / Manage actions with consistent structure and styling across every mode.
 */
import type { CSSProperties } from 'react';
import { Icon } from '../icons.tsx';

export interface SavedProjectSummary {
  id: string;
  name: string;
  count: number;
  json?: string;
}

export interface WorkspaceProjectPanelProps {
  activeFile: 'board' | 'schematic' | 'pcb';
  boardFileName: string;
  codeTitle?: string;
  savedProjects?: ReadonlyArray<SavedProjectSummary>;
  lightSurface?: boolean;
  onOpenBoard: () => void;
  onOpenSchematic: () => void;
  onOpenPcb: () => void;
  onOpenCode?: () => void;
  onOpenSavedProject?: (project: SavedProjectSummary) => void;
  onNewBlank?: () => void;
  onManageProjects?: () => void;
  gitBranch?: string;
  gitDirtyCount?: number;
  onOpenGit?: () => void;
  testId?: string;
}

export default function WorkspaceProjectPanel({
  activeFile,
  boardFileName,
  codeTitle,
  savedProjects = [],
  lightSurface = false,
  onOpenBoard,
  onOpenSchematic,
  onOpenPcb,
  onOpenCode,
  onOpenSavedProject,
  onNewBlank,
  onManageProjects,
  gitBranch,
  gitDirtyCount = 0,
  onOpenGit,
  testId
}: WorkspaceProjectPanelProps) {
  const txtPrimary = lightSurface ? '#1f2329' : 'var(--text-1)';
  const txtMuted = lightSurface ? '#6b7280' : 'var(--text-3, #6b7280)';
  const borderCol = lightSurface ? '#e5e7eb' : 'var(--stroke)';
  const activeBg = lightSurface ? '#e8f0fe' : 'var(--accent-soft, rgba(37,99,235,0.14))';
  const activeColor = lightSurface ? '#1d4ed8' : 'var(--accent, #2563eb)';
  const btnBg = lightSurface ? '#ffffff' : 'var(--surface-2)';
  const btnBorder = lightSurface ? '#d1d5db' : 'var(--stroke-strong, var(--stroke))';

  const rowStyle = (isActive: boolean): CSSProperties => ({
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    padding: '6px 9px',
    border: 'none',
    borderRadius: 6,
    cursor: 'pointer',
    fontSize: 12,
    textAlign: 'left',
    background: isActive ? activeBg : 'transparent',
    color: isActive ? activeColor : txtPrimary,
    fontWeight: isActive ? 600 : 500
  });

  const actionBtnStyle: CSSProperties = {
    flex: 1,
    height: 30,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 7,
    border: `1px solid ${btnBorder}`,
    background: btnBg,
    color: txtPrimary,
    cursor: 'pointer',
    fontSize: 12,
    fontWeight: 500
  };

  return (
    <div
      data-testid={testId || 'workspace-project-panel'}
      style={{
        flex: 1,
        minHeight: 0,
        overflowY: 'auto',
        padding: '10px 8px',
        fontSize: 12,
        color: txtPrimary,
        colorScheme: lightSurface ? 'light' : undefined
      }}
    >
      <div
        style={{
          fontSize: 10.5,
          fontWeight: 700,
          color: txtMuted,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          padding: '0 6px 6px'
        }}
      >
        Workspace Files
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginBottom: 12 }}>
        <button type="button" onClick={onOpenBoard} style={rowStyle(activeFile === 'board')}>
          <span style={{ color: '#f59e0b', fontSize: 11, flexShrink: 0 }} aria-hidden="true">▣</span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{boardFileName}</span>
        </button>

        <button type="button" onClick={onOpenSchematic} style={rowStyle(activeFile === 'schematic')}>
          <span style={{ color: '#3b82f6', fontSize: 11, flexShrink: 0 }} aria-hidden="true">▣</span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>*Schematic_1.sch</span>
        </button>

        <button type="button" onClick={onOpenPcb} style={rowStyle(activeFile === 'pcb')}>
          <span style={{ color: '#22c55e', fontSize: 11, flexShrink: 0 }} aria-hidden="true">▣</span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>*2.4G_Telecontrol.pcb</span>
        </button>

        {onOpenCode && (
          <button type="button" onClick={onOpenCode} style={rowStyle(false)}>
            <Icon name="code" size={12} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {codeTitle || 'main.ino'}
            </span>
          </button>
        )}
      </div>

      <div
        style={{
          fontSize: 10.5,
          fontWeight: 700,
          color: txtMuted,
          textTransform: 'uppercase',
          letterSpacing: '0.04em',
          padding: '10px 6px 6px',
          borderTop: `1px solid ${borderCol}`
        }}
      >
        Saved Projects ({savedProjects.length})
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginBottom: 12 }}>
        {savedProjects.slice(0, 8).map((pr) => (
          <button
            key={pr.id}
            type="button"
            onClick={() => onOpenSavedProject && onOpenSavedProject(pr)}
            style={{
              width: '100%',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '5px 8px',
              border: 'none',
              borderRadius: 6,
              cursor: 'pointer',
              background: 'transparent',
              color: txtPrimary,
              fontSize: 11.5,
              textAlign: 'left'
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pr.name}</span>
            <span className="mono" style={{ color: txtMuted, fontSize: 10.5, flexShrink: 0 }}>{pr.count}p</span>
          </button>
        ))}
        {!savedProjects.length && (
          <div style={{ padding: '4px 8px', color: txtMuted, fontSize: 11.5 }}>No saved projects yet.</div>
        )}
      </div>

      {(onNewBlank || onManageProjects) && (
        <div style={{ display: 'flex', gap: 6, padding: '2px 4px 0' }}>
          {onNewBlank && (
            <button type="button" onClick={onNewBlank} style={actionBtnStyle}>
              <Icon name="plus" size={12} />
              <span>New</span>
            </button>
          )}
          {onManageProjects && (
            <button type="button" onClick={onManageProjects} style={actionBtnStyle}>
              <Icon name="file" size={12} />
              <span>Manage</span>
            </button>
          )}
        </div>
      )}

      {onOpenGit && (
        <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${borderCol}` }}>
          <div
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              color: txtMuted,
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              padding: '0 6px 6px'
            }}
          >
            Source Control
          </div>
          <button
            type="button"
            onClick={onOpenGit}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              padding: '6px 9px',
              borderRadius: 6,
              border: `1px solid ${btnBorder}`,
              background: btnBg,
              color: txtPrimary,
              cursor: 'pointer',
              fontSize: 12,
              textAlign: 'left'
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
              <svg width="13" height="13" viewBox="0 0 20 20" fill="none" stroke={activeColor} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}>
                <circle cx="6" cy="5" r="2.2" />
                <circle cx="6" cy="15" r="2.2" />
                <circle cx="14.5" cy="8.5" r="2.2" />
                <path d="M6 7.2v5.6M6 7.5c0 2.5 2 3.5 6.3 1.5" />
              </svg>
              <span style={{ fontFamily: 'monospace', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {gitBranch || 'main'}
              </span>
            </span>
            <span style={{ fontSize: 11, color: gitDirtyCount > 0 ? '#d97706' : '#16a34a', fontWeight: 600, flexShrink: 0 }}>
              {gitDirtyCount > 0 ? `${gitDirtyCount} chg` : 'Synced'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
