/* Extracted dialog modals for Studio: Projects, New File, and Library Source Viewer. */
import { useRef } from 'react';
import { codeHTML } from './helpers.ts';
import { useDialogA11y } from './dialog-a11y.ts';

export interface SavedProjectSummary {
  id: string;
  name: string;
  ts: number;
  count: number;
}

export interface ProjectsModalProps {
  onClose: () => void;
  projName: string;
  setProjName: (v: string) => void;
  projects: SavedProjectSummary[];
  projRename: string | null;
  setProjRename: (id: string | null) => void;
  projRenameText: string;
  setProjRenameText: (v: string) => void;
  projArmDelete: string | null;
  shareCodeText: string;
  setShareCodeText: (v: string) => void;
  saveNamedProject: (name: string) => boolean;
  renameProject: (id: string, name: string) => void;
  openProject: (pr: SavedProjectSummary) => void;
  duplicateProject: (pr: SavedProjectSummary) => void;
  exportProject: (pr: SavedProjectSummary) => void;
  copyProjectCode: (pr: SavedProjectSummary) => void;
  deleteProject: (pr: SavedProjectSummary) => void;
  copyShareCodeCurrent: () => void;
  importShareCode: () => void;
  onExportAllZip?: () => void;
  onImportZipFile?: (file: File) => void;
  onExportGitText?: () => void;
}

export function ProjectsModal({
  onClose, projName, setProjName, projects, projRename, setProjRename,
  projRenameText, setProjRenameText, projArmDelete,
  shareCodeText, setShareCodeText,
  saveNamedProject, renameProject, openProject, duplicateProject,
  exportProject, copyProjectCode, deleteProject,
  copyShareCodeCurrent, importShareCode, onExportAllZip, onImportZipFile, onExportGitText
}: ProjectsModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  useDialogA11y(cardRef, onClose);
  return (
    <div className="lib-view-overlay" onClick={onClose}>
      <div ref={cardRef} tabIndex={-1} className="nf-card proj-card" role="dialog" aria-modal="true" aria-label="Saved projects" onClick={(e: any) => e.stopPropagation()}>
        <div className="lib-view-head">
          <div>
            <div className="lib-view-title">Projects (this browser)</div>
            <div className="lib-view-sub">Saved locally — no account, no server. Export JSON or copy a share code to send a circuit anywhere; anyone can load it from the link/code.</div>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>Close</button>
        </div>
        <div className="nf-body">
          <label htmlFor="proj-name">Save current circuit</label>
          <div className="proj-save-row">
            <input id="proj-name" className="txt-in nf-input" type="text" placeholder="e.g. Blink + DHT22 logger" value={projName} maxLength={60}
              onChange={(e: any) => setProjName(e.target.value)}
              onKeyDown={(e: any) => { if (e.key === 'Enter') { e.preventDefault(); if (saveNamedProject(projName)) setProjName(''); } }} />
            <button type="button" className="btn btn-sm btn-primary" onClick={() => { if (saveNamedProject(projName)) setProjName(''); }}>Save</button>
          </div>
          {projects.length === 0 && <div className="small muted">No saved projects yet — your work also autosaves locally as you edit.</div>}
          <div className="proj-list">
            {projects.map((pr) => (
              <div key={pr.id} className="proj-row">
                {projRename === pr.id ? (
                  <span className="proj-rename">
                    <input className="txt-in nf-input" value={projRenameText} maxLength={60} autoFocus onChange={(e: any) => setProjRenameText(e.target.value)} onKeyDown={(e: any) => { if (e.key === 'Enter') renameProject(pr.id, projRenameText); if (e.key === 'Escape') setProjRename(null); }} />
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => renameProject(pr.id, projRenameText)}>Save</button>
                    <button type="button" className="btn btn-sm" onClick={() => setProjRename(null)}>Cancel</button>
                  </span>
                ) : (
                  <>
                    <span className="proj-name" title={pr.name}>{pr.name}<span className="small muted"> · {new Date(pr.ts).toLocaleDateString()} · {pr.count} parts</span></span>
                    <span className="proj-actions">
                      <button type="button" className="btn btn-sm" onClick={() => openProject(pr)}>Open</button>
                      <button type="button" className="btn btn-sm" onClick={() => { setProjRename(pr.id); setProjRenameText(pr.name); }}>Rename</button>
                      <button type="button" className="btn btn-sm" onClick={() => duplicateProject(pr)}>Duplicate</button>
                      <button type="button" className="btn btn-sm" onClick={() => exportProject(pr)}>JSON</button>
                      <button type="button" className="btn btn-sm" onClick={() => copyProjectCode(pr)}>Code</button>
                      <button type="button" className={'btn btn-sm' + (projArmDelete === pr.id ? ' btn-danger' : '')} onClick={() => deleteProject(pr)}>{projArmDelete === pr.id ? 'Confirm?' : 'Delete'}</button>
                    </span>
                  </>
                )}
              </div>
            ))}
          </div>
          <label htmlFor="proj-code">Import from share code</label>
          <textarea id="proj-code" className="txt-in mono proj-code-in" rows={3} placeholder="Paste an S1.… share code here" value={shareCodeText} onChange={(e: any) => setShareCodeText(e.target.value)} spellCheck={false} />
          <div className="nf-foot" style={{ padding: '2px 0 8px' }}>
            <button type="button" className="btn btn-sm" onClick={() => copyShareCodeCurrent()}>Copy current share code</button>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => importShareCode()}>Load code</button>
          </div>
          {(onExportAllZip || onImportZipFile || onExportGitText) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, borderTop: '1px solid var(--stroke)', paddingTop: 10, marginTop: 4 }}
              onDragOver={(e: any) => { e.preventDefault(); }}
              onDrop={(e: any) => {
                e.preventDefault();
                const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
                if (f && onImportZipFile) onImportZipFile(f);
              }}>
              {onExportAllZip && (
                <button type="button" className="btn btn-sm" onClick={onExportAllZip}>Backup All (.zip)</button>
              )}
              {onImportZipFile && (
                <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
                  Import Archive (.zip)
                  <input type="file" accept=".zip" hidden onChange={(e: any) => {
                    const f = e.target.files && e.target.files[0];
                    if (f) onImportZipFile(f);
                    e.target.value = '';
                  }} />
                </label>
              )}
              {onExportGitText && (
                <button type="button" className="btn btn-sm" onClick={onExportGitText}>Git Text (.txt)</button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export interface NewFileModalProps {
  newFileName: string;
  setNewFileName: (v: string) => void;
  newFileErr: string;
  setNewFileErr: (v: string) => void;
  onCreate: () => void;
  onClose: () => void;
}

export function NewFileModal({ newFileName, setNewFileName, newFileErr, setNewFileErr, onCreate, onClose }: NewFileModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  useDialogA11y(cardRef, onClose);
  return (
    <div className="lib-view-overlay" onClick={onClose}>
      <div ref={cardRef} tabIndex={-1} className="nf-card" role="dialog" aria-modal="true" aria-label="New project file" onClick={(e: any) => e.stopPropagation()}>
        <div className="lib-view-head">
          <div>
            <div className="lib-view-title">New project file</div>
            <div className="lib-view-sub">Added to this sketch project — reference it from main.ino with <span className="mono">#include "{newFileName.trim().replace(/[^A-Za-z0-9_.-]/g, '') || 'pins.h'}"</span></div>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>Close</button>
        </div>
        <div className="nf-body">
          <label htmlFor="nf-name">File name</label>
          <input id="nf-name" className="txt-in mono nf-input" type="text" value={newFileName} autoFocus spellCheck={false}
            onChange={(e: any) => { setNewFileName(e.target.value); if (newFileErr) setNewFileErr(''); }}
            onKeyDown={(e: any) => { if (e.key === 'Enter') { e.preventDefault(); onCreate(); } else if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }} />
          <div className="nf-chips" role="group" aria-label="File type">
            {([['.h', 'Header'], ['.cpp', 'Source'], ['.ino', 'Sketch'], ['.txt', 'Text']] as Array<[string, string]>).map(([ext, lbl]) => (
              <button type="button" key={ext} className="nf-chip mono" title={lbl + ' file'} onClick={() => {
                const base = newFileName.trim().replace(/\.[A-Za-z0-9]+$/, '') || 'pins';
                setNewFileName(base + ext);
                setNewFileErr('');
              }}>{ext}</button>
            ))}
          </div>
          {newFileErr && <div className="nf-err" role="alert">{newFileErr}</div>}
          <p className="small muted" style={{ margin: '2px 0 0' }}>Headers (.h) start with <span className="mono">#pragma once</span>. Existing file names open that file instead of duplicating it.</p>
        </div>
        <div className="nf-foot">
          <button type="button" className="btn btn-sm" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-sm btn-primary" onClick={onCreate}>Create file</button>
        </div>
      </div>
    </div>
  );
}

export interface LibraryViewInfo {
  name: string;
  header: string;
  kind?: string;
  desc?: string;
  methods: string[];
  source: string;
}

export interface LibraryViewModalProps {
  libView: LibraryViewInfo;
  setLibView: (v: LibraryViewInfo | null) => void;
  libQuery: string;
  setLibQuery: (v: string) => void;
  SK: { LIBRARY_NAMES?: string[]; librarySource?: (name: string) => LibraryViewInfo | null };
  projectFiles: () => Record<string, string>;
  mainFile?: string;
  switchActiveFile: (fn: string) => void;
  onInsertInclude: (header: string) => void;
  onToast: (msg: string) => void;
}

export function LibraryViewModal({
  libView, setLibView, libQuery, setLibQuery, SK,
  projectFiles, mainFile, switchActiveFile, onInsertInclude, onToast
}: LibraryViewModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  useDialogA11y(cardRef, () => setLibView(null));
  return (
    <div className="lib-view-overlay" onClick={() => setLibView(null)}>
      <div ref={cardRef} tabIndex={-1} className="lib-view-card lib-view-card-vs" role="dialog" aria-modal="true" aria-label={libView.name + ' library source'} onClick={(e: any) => e.stopPropagation()}>
        <div className="lib-view-head">
          <div>
            <div className="lib-view-title mono">{libView.header}</div>
            <div className="lib-view-sub mono">{libView.name} · {libView.kind === 'global' ? 'core global' : 'library'} · in-app simulator source</div>
          </div>
          <button className="btn btn-sm" onClick={() => setLibView(null)}>Close</button>
        </div>
        <div className="lib-view-vs">
          <div className="lib-tree" role="tree" aria-label="Library files">
            <div className="lib-tree-title mono">LIBRARIES</div>
            <input type="text" className="txt-in mono lib-tree-filter" placeholder="Filter libraries…" aria-label="Filter libraries" value={libQuery} onChange={(e: any) => setLibQuery(e.target.value)} />
            {(SK.LIBRARY_NAMES || []).filter((n) => !libQuery.trim() || n.toLowerCase().indexOf(libQuery.trim().toLowerCase()) !== -1).map((n) => {
              const info = SK.librarySource ? SK.librarySource(n) : null;
              const hdr = info ? info.header : (n + '.h');
              return (
                <button type="button" key={n} role="treeitem" aria-selected={libView.name === n} className={'lib-tree-item mono' + (libView.name === n ? ' on' : '')} title={hdr}
                  onClick={() => { const nx = SK.librarySource && SK.librarySource(n); if (nx) setLibView(nx); }}>
                  <span aria-hidden="true">▸</span> {hdr}
                </button>
              );
            })}
            <div className="lib-tree-title mono" style={{ marginTop: 8 }}>PROJECT</div>
            {Object.keys(projectFiles()).sort().map((fn) => (
              <button type="button" key={fn} className="lib-tree-item mono" title={'Open ' + fn + ' in the editor'}
                onClick={() => { switchActiveFile(fn); setLibView(null); }}>
                <span aria-hidden="true">▸</span> {fn}{fn === (mainFile || 'main.ino') ? ' (main)' : ''}
              </button>
            ))}
          </div>
          <div className="lib-view-main">
            {libView.desc && <p className="lib-view-desc">{libView.desc}</p>}
            {libView.methods.length > 0 && <div className="lib-view-methods mono">{libView.methods.map((mth) => <span key={mth} className="lib-view-method">{mth}</span>)}</div>}
            <div className="lib-view-sourcewrap">
              <div className="lib-nums mono" aria-hidden="true">{Array.from({ length: Math.min(6000, libView.source.split('\n').length) }, (_, i) => <div key={i}>{i + 1}</div>)}</div>
              <pre className="lib-view-source mono"><code dangerouslySetInnerHTML={{ __html: codeHTML(libView.source) + '\n' }} /></pre>
            </div>
            <div className="lib-view-foot">
              <span>This is the exact implementation executing your sketch calls in Circuit Studio.</span>
              <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-sm" onClick={() => { if (navigator.clipboard) navigator.clipboard.writeText(libView.source).then(() => onToast('Library source copied.'), () => onToast('Copy failed.')); }}>Copy source</button>
                <button type="button" className="btn btn-sm btn-primary" title={'Insert #include <' + libView.header + '> at the top of the active file'} onClick={() => onInsertInclude(libView.header)}>Insert #include</button>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
