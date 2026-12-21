/* Extracted dialog modals for Studio: Projects, New File, and Library Source Viewer. */
import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent, KeyboardEvent, MouseEvent } from 'react';
import { codeHTML, copyTextToClipboard } from './helpers.ts';
import { CodeMarkup } from './SafeMarkup.tsx';
import { useDialogA11y, useModalScrollLock } from './dialog-a11y.ts';
import { EmptyState } from './EmptyState.tsx';
import { emptyStateFor } from './ux-resilience.ts';
import { filterLibraries, searchLibraries, favoriteLibraries, BUILTIN_LIBRARY_INDEX } from './library-tools.ts';
import { pairSplitEditorLines } from './ide-polish.ts';
import { saveStrings } from './sketch-data.ts';
import { LIBRARY_QUALITY_BADGES } from './ide-platform-extras.ts';
import { filterSavedProjects, StarredCircuitsStore } from './collab-extras.ts';

const PROTOCOL_OPTIONS = Array.from(new Set(BUILTIN_LIBRARY_INDEX.flatMap((l) => l.protocols))).sort();

import {
  STARTER_EXAMPLES, filterExamples, searchExamples, randomExample, recentSketches,
  pinnedExamples, completedExamples, remixExample, CURATED_LEARNING_PATHS,
  STARTER_GALLERY, getExampleMetaSummary
} from './examples-catalog.ts';

interface SavedProjectSummary {
  id: string;
  name: string;
  ts: number;
  count: number;
}

interface ProjectsModalProps {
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
  onExportReadme?: (pr: SavedProjectSummary) => void;
}

export function ProjectsModal({
  onClose, projName, setProjName, projects, projRename, setProjRename,
  projRenameText, setProjRenameText, projArmDelete,
  shareCodeText, setShareCodeText,
  saveNamedProject, renameProject, openProject, duplicateProject,
  exportProject, copyProjectCode, deleteProject,
  copyShareCodeCurrent, importShareCode, onExportAllZip, onImportZipFile, onExportGitText, onExportReadme
}: ProjectsModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  useDialogA11y(cardRef, onClose);
  useModalScrollLock(true);
  const [projQ, setProjQ] = useState('');
  const [starred, setStarred] = useState<string[]>([]);
  const starredRef = useRef(new StarredCircuitsStore());
  const visibleProjects = filterSavedProjects(projects.map((pr) => ({ ...pr, title: pr.name })), projQ);
  return (
    <div className="lib-view-overlay" onClick={onClose}>
      <div ref={cardRef} tabIndex={-1} className="nf-card proj-card" role="dialog" aria-modal="true" aria-label="Saved projects" onClick={(e: MouseEvent<HTMLDivElement>) => e.stopPropagation()}>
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
              onChange={(e: ChangeEvent<HTMLInputElement>) => setProjName(e.target.value)}
              onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') { e.preventDefault(); if (saveNamedProject(projName)) setProjName(''); } }} />
            <button type="button" className="btn btn-sm btn-primary" onClick={() => { if (saveNamedProject(projName)) setProjName(''); }}>Save</button>
          </div>
          {projects.length === 0 && (() => { const empty = emptyStateFor('projects'); return <EmptyState title={empty.title} hint={empty.hint} />; })()}
          {projects.length > 0 && (
            <input className="txt-in nf-input" type="text" placeholder="Filter projects…" aria-label="Filter saved projects" value={projQ} onChange={(e: ChangeEvent<HTMLInputElement>) => setProjQ(e.target.value)} />
          )}
          {projects.length > 0 && visibleProjects.length === 0 && (() => { const empty = emptyStateFor('search'); return <EmptyState title={empty.title} hint={empty.hint} actionLabel="Clear filter" onAction={() => setProjQ('')} />; })()}
          <div className="proj-list">
            {visibleProjects.map((pr) => (
              <div key={pr.id} className="proj-row">
                {projRename === pr.id ? (
                  <span className="proj-rename">
                    <input className="txt-in nf-input" value={projRenameText} maxLength={60} autoFocus onChange={(e: ChangeEvent<HTMLInputElement>) => setProjRenameText(e.target.value)} onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') renameProject(pr.id, projRenameText); if (e.key === 'Escape') setProjRename(null); }} />
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => renameProject(pr.id, projRenameText)}>Save</button>
                    <button type="button" className="btn btn-sm" onClick={() => setProjRename(null)}>Cancel</button>
                  </span>
                ) : (
                  <>
                    <span className="proj-name truncate-with-tooltip" title={pr.name}>{pr.name}<span className="small muted"> · {new Date(pr.ts).toLocaleDateString()} · {pr.count} parts</span></span>
                    <span className="proj-actions">
                      <button type="button" className="btn btn-sm" title={starred.includes(pr.id) ? 'Unstar project' : 'Star project'} onClick={() => { starredRef.current.toggle(pr.id); setStarred(starredRef.current.list()); }}>{starred.includes(pr.id) ? '★' : '☆'}</button>
                      <button type="button" className="btn btn-sm" onClick={() => openProject(pr)}>Open</button>
                      <button type="button" className="btn btn-sm" onClick={() => { setProjRename(pr.id); setProjRenameText(pr.name); }}>Rename</button>
                      <button type="button" className="btn btn-sm" onClick={() => duplicateProject(pr)}>Duplicate</button>
                      <button type="button" className="btn btn-sm" onClick={() => exportProject(pr)}>JSON</button>
                      {onExportReadme && <button type="button" className="btn btn-sm" onClick={() => onExportReadme(pr)}>README</button>}
                      <button type="button" className="btn btn-sm" onClick={() => copyProjectCode(pr)}>Code</button>
                      <button type="button" className={'btn btn-sm' + (projArmDelete === pr.id ? ' btn-danger' : '')} onClick={() => deleteProject(pr)}>{projArmDelete === pr.id ? 'Confirm?' : 'Delete'}</button>
                    </span>
                  </>
                )}
              </div>
            ))}
          </div>
          <label htmlFor="proj-code">Import from share code</label>
          <textarea id="proj-code" className="txt-in mono proj-code-in" rows={3} placeholder="Paste an S1.… share code here" value={shareCodeText} onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setShareCodeText(e.target.value)} spellCheck={false} />
          <div className="nf-foot" style={{ padding: '2px 0 8px' }}>
            <button type="button" className="btn btn-sm" onClick={() => copyShareCodeCurrent()}>Copy current share code</button>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => importShareCode()}>Load code</button>
          </div>
          {(onExportAllZip || onImportZipFile || onExportGitText) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, borderTop: '1px solid var(--stroke)', paddingTop: 10, marginTop: 4 }}
              onDragOver={(e: DragEvent<HTMLDivElement>) => { e.preventDefault(); }}
              onDrop={(e: DragEvent<HTMLDivElement>) => {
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
                  <input type="file" accept=".zip" hidden onChange={(e: ChangeEvent<HTMLInputElement>) => {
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

interface NewFileModalProps {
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
  useModalScrollLock(true);
  return (
    <div className="lib-view-overlay" onClick={onClose}>
      <div ref={cardRef} tabIndex={-1} className="nf-card" role="dialog" aria-modal="true" aria-label="New project file" onClick={(e: MouseEvent<HTMLDivElement>) => e.stopPropagation()}>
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
            onChange={(e: ChangeEvent<HTMLInputElement>) => { setNewFileName(e.target.value); if (newFileErr) setNewFileErr(''); }}
            onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => { if (e.key === 'Enter') { e.preventDefault(); onCreate(); } else if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }} />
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

interface LibraryViewInfo {
  name: string;
  header: string;
  kind?: string;
  desc?: string;
  methods: string[];
  source: string;
}

interface LibraryViewModalProps {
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
  useModalScrollLock(true);
  const [proto, setProto] = useState('');
  const [favs, setFavs] = useState<string[]>(() => favoriteLibraries.list());
  const libMeta = useMemo(() => new Map(searchLibraries('').map((l) => [l.name, l])), []);
  const protoHeaders = useMemo(
    () => (proto ? new Set(filterLibraries({ protocol: proto as 'I2C' | 'SPI' | 'UART' | '1-Wire' | 'BLE' | 'GPIO' }).map((l) => l.header)) : null),
    [proto]
  );
  const visibleLibs = (SK.LIBRARY_NAMES || []).filter((n) => {
    if (libQuery.trim() && n.toLowerCase().indexOf(libQuery.trim().toLowerCase()) === -1) return false;
    if (!protoHeaders) return true;
    const meta = libMeta.get(n);
    return protoHeaders.has(meta ? meta.header : n + '.h');
  });
  return (
    <div className="lib-view-overlay" onClick={() => setLibView(null)}>
      <div ref={cardRef} tabIndex={-1} className="lib-view-card lib-view-card-vs" role="dialog" aria-modal="true" aria-label={libView.name + ' library source'} onClick={(e: MouseEvent<HTMLDivElement>) => e.stopPropagation()}>
        <div className="lib-view-head">
          <div>
            <div className="lib-view-title mono">{libView.header}</div>
            <div className="lib-view-sub mono">{libView.name} · {libView.kind === 'global' ? 'core global' : 'library'} · in-app simulator source</div>
          </div>
          <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span className="lib-quality-badge" style={{ color: LIBRARY_QUALITY_BADGES['pure-js'], borderColor: LIBRARY_QUALITY_BADGES['pure-js'] + '66' }} title="The in-app simulator source is plain JavaScript">pure JS</span>
            <button type="button" className="btn btn-sm" title="Pin this library as a favorite" onClick={() => setFavs(favoriteLibraries.toggle(libView.name))}>
              {favs.includes(libView.name) ? '★' : '☆'} Favorite
            </button>
            <button className="btn btn-sm" onClick={() => setLibView(null)}>Close</button>
          </span>
        </div>
        <div className="lib-view-vs">
          <div className="lib-tree" role="tree" aria-label="Library files">
            <div className="lib-tree-title mono">LIBRARIES</div>
            <input type="text" className="txt-in mono lib-tree-filter" placeholder="Filter libraries…" aria-label="Filter libraries" value={libQuery} onChange={(e: ChangeEvent<HTMLInputElement>) => setLibQuery(e.target.value)} />
            <select className="txt-in mono lib-tree-filter" aria-label="Filter by bus protocol" value={proto} onChange={(e: ChangeEvent<HTMLSelectElement>) => setProto(e.target.value)}>
              <option value="">All protocols</option>
              {PROTOCOL_OPTIONS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            {visibleLibs.map((n) => {
              const info = SK.librarySource ? SK.librarySource(n) : null;
              const hdr = info ? info.header : (n + '.h');
              const meta = libMeta.get(n);
              return (
                <button type="button" key={n} role="treeitem" aria-selected={libView.name === n} className={'lib-tree-item mono' + (libView.name === n ? ' on' : '')} title={hdr + (meta ? ' · ' + meta.protocols.join('/') : '')}
                  onClick={() => { const nx = SK.librarySource && SK.librarySource(n); if (nx) setLibView(nx); }}>
                  <span aria-hidden="true">▸</span> {hdr}
                  {meta && <span className="lib-tree-proto mono">{meta.protocols.join('/')}</span>}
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
              <pre className="lib-view-source mono"><CodeMarkup html={codeHTML(libView.source) + '\n'} /></pre>
            </div>
            <div className="lib-view-foot">
              <span>This is the exact implementation executing your sketch calls in Circuit Studio.</span>
              <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-sm" onClick={() => {
                  void copyTextToClipboard(libView.source).then((result) =>
                    onToast(result === 'failed' ? 'Copy failed - select the source and press Ctrl+C.' : 'Library source copied.')
                  );
                }}>Copy source</button>
                <button type="button" className="btn btn-sm btn-primary" title={'Insert #include <' + libView.header + '> at the top of the active file'} onClick={() => onInsertInclude(libView.header)}>Insert #include</button>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Examples browser ---------------- */
type Example = (typeof STARTER_EXAMPLES)[number];
const EXAMPLE_CATS = ['Basics', 'Analog', 'Comm', 'Display', 'Motion'] as const;

interface ExamplesModalProps {
  onClose: () => void;
  onLoad: (ex: Example) => void;
  onInsert: (code: string) => void;
  onExport: (ex: Example) => void;
  onExportBundle: () => void;
  onToast: (msg: string) => void;
}

export function ExamplesModal({ onClose, onLoad, onInsert, onExport, onExportBundle, onToast }: ExamplesModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  useDialogA11y(cardRef, onClose);
  useModalScrollLock(true);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [tab, setTab] = useState<'all' | 'recent' | 'pinned' | 'snippets'>('all');
  const [pathId, setPathId] = useState('');
  const [pins, setPins] = useState<string[]>(() => pinnedExamples.list());
  const [recents] = useState<string[]>(() => recentSketches.list());
  const [done] = useState<string[]>(() => completedExamples.list());

  const snippetEntries = useMemo(() => {
    const query = q.trim().toLowerCase();
    const all = Object.entries(STARTER_GALLERY);
    if (!query) return all;
    return all.filter(([, g]) => g.title.toLowerCase().includes(query) || g.code.toLowerCase().includes(query));
  }, [q]);

  const list = useMemo(() => {
    const byId = (ids: string[]) => ids.map((id) => STARTER_EXAMPLES.find((e) => e.id === id)).filter((e): e is Example => Boolean(e));
    if (tab === 'recent') return byId(recents);
    if (tab === 'pinned') return byId(pins);
    if (tab === 'snippets') return [];
    const path = CURATED_LEARNING_PATHS.find((p) => p.id === pathId);
    let base: Example[] = path ? byId(path.exampleIds) : (cat ? filterExamples({ category: cat as 'Basics' | 'Analog' | 'Comm' | 'Display' | 'Motion' }) : STARTER_EXAMPLES.slice());
    const query = q.trim();
    if (query) {
      const hits = new Set(searchExamples(query).map((e) => e.id));
      base = base.filter((e) => hits.has(e.id));
    }
    return base;
  }, [q, cat, tab, pathId, pins, recents]);

  return (
    <div className="lib-view-overlay" onClick={onClose}>
      <div
        ref={cardRef}
        tabIndex={-1}
        className="nf-card proj-card ex-card"
        data-testid="examples-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Example sketches"
        onClick={(e: MouseEvent<HTMLDivElement>) => e.stopPropagation()}
      >
        <div className="lib-view-head ex-head">
          <div style={{ minWidth: 0 }}>
            <div className="lib-view-title">Example Sketches</div>
            <div className="lib-view-sub">Load a starter sketch or insert a reusable snippet into your editor.</div>
          </div>
          <div className="ex-head-actions">
            <button type="button" className="btn btn-sm ex-ghost-btn" title="Open a random example sketch" onClick={() => onLoad(randomExample())}>
              Random
            </button>
            <button type="button" className="btn btn-sm ex-ghost-btn" title="Download the examples bundle as JSON" onClick={onExportBundle}>
              Export JSON
            </button>
            <button type="button" className="btn btn-sm" onClick={onClose}>Close</button>
          </div>
        </div>

        <div className="nf-body ex-body">
          <div className="ex-controls-bar">
            <div className="ex-seg-tabs" role="tablist" aria-label="Example source">
              {([
                ['all', `Sketches (${STARTER_EXAMPLES.length})`],
                ['recent', 'Recent'],
                ['pinned', pins.length ? `Pinned (${pins.length})` : 'Pinned'],
                ['snippets', `Snippets (${Object.keys(STARTER_GALLERY).length})`]
              ] as const).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  role="tab"
                  aria-selected={tab === k}
                  className={tab === k ? 'on' : ''}
                  onClick={() => setTab(k)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="ex-filter-bar">
            <input
              className="txt-in ex-search"
              type="text"
              placeholder={tab === 'snippets' ? 'Search code snippets…' : 'Search title, pin, library, or tag…'}
              aria-label="Search examples"
              value={q}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setQ(e.target.value)}
            />
            {tab === 'all' && (
              <>
                <select
                  className="ex-select"
                  aria-label="Category filter"
                  value={cat}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) => { setCat(e.target.value); if (e.target.value) setPathId(''); }}
                >
                  <option value="">All categories</option>
                  {EXAMPLE_CATS.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <select
                  className="ex-select"
                  aria-label="Learning path"
                  value={pathId}
                  onChange={(e: ChangeEvent<HTMLSelectElement>) => { setPathId(e.target.value); if (e.target.value) setCat(''); }}
                >
                  <option value="">All paths</option>
                  {CURATED_LEARNING_PATHS.map((p) => <option key={p.id} value={p.id}>{p.title} ({p.exampleIds.length})</option>)}
                </select>
              </>
            )}
          </div>

          {tab === 'snippets' ? (
            <div className="ex-snippets-grid" data-testid="examples-snippets-grid">
              {snippetEntries.map(([k, g]) => {
                const preview = g.code.split('\n').find((line) => line.trim() && !line.trim().startsWith('//')) || g.code.split('\n')[0] || '';
                return (
                  <div key={k} className="ex-snippet-item">
                    <div className="ex-snippet-info">
                      <b>{g.title}</b>
                      <code className="ex-snippet-code">{preview.trim().slice(0, 64)}</code>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm ex-insert-btn"
                      onClick={() => { onInsert(g.code); onToast('Inserted “' + g.title + '” at the caret.'); }}
                    >
                      Insert
                    </button>
                  </div>
                );
              })}
              {!snippetEntries.length && <div className="ex-empty">No snippets match “{q}”.</div>}
            </div>
          ) : (
            <div className="ex-list" data-testid="examples-sketch-list">
              {list.map((ex) => {
                const isPinned = pins.includes(ex.id);
                const isDone = done.includes(ex.id);
                return (
                  <div key={ex.id} className="ex-row">
                    <div className="ex-main">
                      <div className="ex-title-line">
                        <b>{ex.title}</b>
                        {isDone && <span className="ex-done-mark" title="Completed">✓</span>}
                      </div>
                      <span className="ex-meta">{getExampleMetaSummary(ex)}</span>
                    </div>
                    <div className="ex-actions">
                      <button
                        type="button"
                        className={'ex-row-ghost' + (isPinned ? ' pinned' : '')}
                        title={isPinned ? 'Unpin example' : 'Pin example'}
                        aria-label={isPinned ? `Unpin ${ex.title}` : `Pin ${ex.title}`}
                        onClick={() => setPins(pinnedExamples.toggle(ex.id))}
                      >
                        {isPinned ? '★' : '☆'}
                      </button>
                      <button type="button" className="ex-row-ghost" title="Fork as a remix" onClick={() => onLoad(remixExample(ex))}>
                        Remix
                      </button>
                      <button type="button" className="ex-row-ghost" title="Download .ino + project.json as zip" onClick={() => onExport(ex)}>
                        Zip
                      </button>
                      <button type="button" className="btn btn-sm btn-primary ex-load-btn" onClick={() => onLoad(ex)}>
                        Load
                      </button>
                    </div>
                  </div>
                );
              })}
              {!list.length && (
                <div className="ex-empty">
                  {tab === 'pinned' ? 'No pinned sketches yet. Click ☆ on any sketch to pin it.' : tab === 'recent' ? 'No recently opened sketches yet.' : 'No example sketches match this filter.'}
                </div>
              )}
            </div>
          )}

          <div className="ex-footer-note">
            {tab === 'snippets'
              ? `${snippetEntries.length} reusable snippet${snippetEntries.length === 1 ? '' : 's'} · Inserts at your current cursor position`
              : `Showing ${list.length} sketch${list.length === 1 ? '' : 'es'} · Loading replaces the active editor sketch`}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Split diff viewer ---------------- */
interface DiffModalProps {
  left: string;
  right: string;
  leftLabel?: string;
  rightLabel?: string;
  onClose: () => void;
}

export function DiffModal({ left, right, leftLabel = 'Before', rightLabel = 'After', onClose }: DiffModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  useDialogA11y(cardRef, onClose);
  useModalScrollLock(true);
  const changed = pairSplitEditorLines(left, right).filter((r) => r.changed);
  return (
    <div className="lib-view-overlay" onClick={onClose}>
      <div ref={cardRef} tabIndex={-1} className="nf-card diff-card" role="dialog" aria-modal="true" aria-label="Editor changes since last run" onClick={(e: MouseEvent<HTMLDivElement>) => e.stopPropagation()}>
        <div className="lib-view-head">
          <div>
            <div className="lib-view-title">Changes since last run</div>
            <div className="lib-view-sub">{changed.length} changed line{changed.length === 1 ? '' : 's'} · {leftLabel} ↔ {rightLabel}</div>
          </div>
          <span style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn btn-sm" disabled={!changed.length} title="Download the changed lines as a .diff text file"
              onClick={() => saveStrings('schemarick-changes.diff', changed.map((r) => '@@ line ' + r.line + ' @@\n- ' + r.left + '\n+ ' + r.right))}>Export diff</button>
            <button type="button" className="btn btn-sm" onClick={onClose}>Close</button>
          </span>
        </div>
        <div className="nf-body diff-body mono">
          {!changed.length && <div className="small muted">No changes since the last compiled run.</div>}
          {changed.map((r) => (
            <div key={r.line} className="diff-row">
              <span className="diff-ln">{r.line}</span>
              <span className="diff-left" title={leftLabel}>{r.left || ' '}</span>
              <span className="diff-right" title={rightLabel}>{r.right || ' '}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
