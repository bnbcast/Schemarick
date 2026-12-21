/* Unified Project Sidebar Panel shared across Board, Schematic, and PCB views.
 * Displays the active Workspace Files (.brd, .sch, .pcb, main.ino), Saved Projects list,
 * and quick + New / Manage actions with consistent structure and styling across every mode.
 * Includes one-click workspace backup/restore (0522) with confirmation and status feedback.
 */
import { useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Icon } from '../icons.tsx';
import { buildWorkspaceBackup, restoreWorkspaceBackup } from './persistence-backup.ts';
import { saveBytesWithFallback } from './persistence-files.ts';
import { recordBackupExported, safeLocalStorage } from './persistence-storage.ts';
import { SAVE_STATUS_LABELS, type SaveStatusState } from './persistence-recovery.ts';
import { downloadBytes } from './zip.ts';
import { filterValidProjects, saveProjectsIndex, type SavedProject } from './projects.ts';

export interface SavedProjectSummary {
  id: string;
  name: string;
  count: number;
  json?: string;
  ts?: number;
  updatedAt?: number;
  pinned?: boolean;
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
  onOpenCode?: (() => void) | undefined;
  onOpenSavedProject?: ((project: SavedProjectSummary) => void) | undefined;
  onNewBlank?: (() => void) | undefined;
  onManageProjects?: (() => void) | undefined;
  /** Called after a workspace backup is restored into the project index (0522). */
  onProjectsRestored?: (projects: SavedProject[]) => void;
  gitBranch?: string;
  gitDirtyCount?: number;
  onOpenGit?: (() => void) | undefined;
  /** Live autosave state so the panel can show Saved/Saving/Unsaved/Error (0524). */
  saveStatus?: SaveStatusState;
  testId?: string;
}

type TransferStatus = { kind: 'idle' | 'working' | 'ok' | 'error'; message: string };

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
  onProjectsRestored,
  gitBranch,
  gitDirtyCount = 0,
  onOpenGit,
  saveStatus,
  testId
}: WorkspaceProjectPanelProps) {
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [transfer, setTransfer] = useState<TransferStatus>({ kind: 'idle', message: '' });
  const [pendingRestore, setPendingRestore] = useState<{ projects: SavedProject[]; warnings: string[]; truncated: boolean } | null>(null);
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

  const backupProjects = savedProjects.map((p) => ({
    id: p.id,
    name: p.name,
    ts: p.ts ?? Date.now(),
    count: p.count,
    json: p.json ?? '{}'
  }));

  const handleExportBackup = async (): Promise<void> => {
    setTransfer({ kind: 'working', message: 'Saving…' });
    const built = buildWorkspaceBackup({ projects: backupProjects, createdAt: new Date().toISOString() });
    if (!built.zip) {
      setTransfer({ kind: 'error', message: built.errors[0] || 'Could not build the workspace backup.' });
      return;
    }
    const picker = (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker;
    const result = await saveBytesWithFallback({
      fileName: `schemarick-workspace-${new Date().toISOString().slice(0, 10)}.zip`,
      bytes: built.zip,
      showSaveFilePicker: typeof picker === 'function' ? (picker as Parameters<typeof saveBytesWithFallback>[0]['showSaveFilePicker']) : null,
      download: downloadBytes
    });
    if (result.method === 'none') {
      setTransfer({ kind: result.cancelled ? 'idle' : 'error', message: result.error ?? 'Backup cancelled.' });
      return;
    }
    recordBackupExported(safeLocalStorage());
    setTransfer({ kind: 'ok', message: result.method === 'fs-access' ? 'Saved locally' : 'Downloaded backup' });
  };

  const handleRestoreFile = async (file: File): Promise<void> => {
    setTransfer({ kind: 'working', message: 'Reading backup…' });
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const restored = restoreWorkspaceBackup(bytes);
      if (restored.errors.length) {
        setTransfer({ kind: 'error', message: restored.errors[0] ?? 'Unknown backup error' });
        return;
      }
      const projects = filterValidProjects(restored.projects);
      if (!projects.length) {
        setTransfer({ kind: 'error', message: 'Backup contains no valid projects.' });
        return;
      }
      setPendingRestore({ projects, warnings: restored.warnings, truncated: projects.length < restored.projects.length });
      setTransfer({ kind: 'idle', message: '' });
    } catch (err) {
      setTransfer({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  };

  const confirmRestore = (): void => {
    if (!pendingRestore) return;
    const restored = pendingRestore.projects;
    const saved = saveProjectsIndex(restored, () => setTransfer({ kind: 'error', message: 'Save failed - Retry after freeing storage.' }));
    if (!saved) return;
    setPendingRestore(null);
    setTransfer({ kind: 'ok', message: `Saved locally · restored ${restored.length} project${restored.length === 1 ? '' : 's'}` });
    if (onProjectsRestored) onProjectsRestored(restored);
    else onManageProjects?.();
  };

  const statusColor = transfer.kind === 'error' ? '#dc2626' : transfer.kind === 'ok' ? '#16a34a' : txtMuted;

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

      <div style={{ marginTop: 12, paddingTop: 10, borderTop: `1px solid ${borderCol}` }} aria-label="Workspace backup and restore">
        <div style={{ fontSize: 10.5, fontWeight: 700, color: txtMuted, textTransform: 'uppercase', letterSpacing: '0.04em', padding: '0 6px 6px' }}>
          Backup &amp; Restore
        </div>
        <div style={{ display: 'flex', gap: 6, padding: '0 4px' }}>
          <button type="button" aria-label="Export all projects backup as ZIP" onClick={() => void handleExportBackup()} style={actionBtnStyle}>
            <Icon name="download" size={12} />
            <span>Backup (.zip)</span>
          </button>
          <button type="button" aria-label="Restore workspace backup from ZIP" onClick={() => restoreInputRef.current?.click()} style={actionBtnStyle}>
            <Icon name="upload" size={12} />
            <span>Restore</span>
          </button>
          <input
            ref={restoreInputRef}
            type="file"
            accept=".zip,application/zip"
            hidden
            aria-label="Choose workspace backup file"
            onChange={(e: { target: { files: FileList | null; value: string } }) => {
              const file = e.target.files?.[0];
              if (file) void handleRestoreFile(file);
              e.target.value = '';
            }}
          />
        </div>
        {transfer.kind !== 'idle' && (
          <div role="status" aria-live="polite" style={{ padding: '6px 6px 0', fontSize: 11, color: statusColor }}>
            {transfer.message}
          </div>
        )}
        {pendingRestore && (
          <div style={{ margin: '8px 4px 0', padding: 8, borderRadius: 6, border: `1px solid ${btnBorder}`, background: btnBg }} aria-label="Confirm workspace restore">
            <div style={{ fontSize: 11.5, fontWeight: 600 }}>Replace the current project list with {pendingRestore.projects.length} restored project(s)?</div>
            {pendingRestore.truncated && <div style={{ fontSize: 11, color: '#b45309', marginTop: 4 }}>Only the first {pendingRestore.projects.length} projects fit the local limit; export the rest first.</div>}
            {pendingRestore.warnings.slice(0, 2).map((w) => <div key={w} style={{ fontSize: 11, color: txtMuted, marginTop: 4 }}>{w}</div>)}
            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
              <button type="button" onClick={confirmRestore} style={{ ...actionBtnStyle, background: '#16a34a', borderColor: '#16a34a', color: '#fff' }}>Confirm restore</button>
              <button type="button" onClick={() => setPendingRestore(null)} style={actionBtnStyle}>Cancel</button>
            </div>
          </div>
        )}
      </div>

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
      {saveStatus && (
        <div
          role="status"
          aria-live="polite"
          title={saveStatus.error || undefined}
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '2px 2px 4px', fontSize: 11, color: saveStatus.status === 'error' ? '#dc2626' : saveStatus.status === 'saved' ? '#16a34a' : txtMuted }}
        >
          <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: '50%', flexShrink: 0, background: saveStatus.status === 'error' ? '#dc2626' : saveStatus.status === 'saved' ? '#16a34a' : saveStatus.status === 'saving' ? '#2563eb' : '#d97706' }} />
          {SAVE_STATUS_LABELS[saveStatus.status]}
          {saveStatus.status === 'error' && saveStatus.error ? ` (${saveStatus.error.slice(0, 60)})` : ''}
        </div>
      )}
    </div>
  );
}
