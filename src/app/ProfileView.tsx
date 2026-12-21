/* Local Maker Profile page: showcase saved/pinned circuits, achievements, attached CSV captures, build photos, and backup/restore. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../icons.tsx';
import { BASE_NOSLASH } from './routing.ts';
import { loadStudio } from './lazy.ts';
import { loadProjectsIndex, saveProjectsIndex } from '../studio/projects.ts';
import { download } from '../studio/helpers.ts';
import { buildZip, downloadBytes } from '../studio/zip.ts';
import { closeIdbConnection, idbEstimateBytes } from '../studio/idb-store.ts';
import {
  DEFAULT_WORKSPACE_SETTINGS,
  exportWorkspaceSettings,
  importWorkspaceSettings,
  loadWorkspaceSettings,
  saveSettingsWithCredentialGuard,
  type WorkspaceSettings
} from '../studio/persistence-settings.ts';
import { FACTORY_RESET_PHRASE, factoryReset, verifyTypedConfirmation } from '../studio/persistence-safety.ts';
import { PRIVACY_GUARANTEE_META, RECOMMENDED_CSP_HEADER } from '../studio/ide-polish.ts';
import { buildOpenGraphSvg } from '../studio/perf-utils.ts';
import { saveJSON } from '../studio/sketch-data.ts';
import { formatStorageQuota } from '../studio/collab-tools.ts';
import {
  AVATAR_COLORS,
  computeProfileBadges,
  initialsOf,
  loadBuildPhotos,
  loadPinnedProjects,
  loadProfile,
  loadScopeCaptures,
  saveBuildPhotos,
  savePinnedProjects,
  saveProfile,
  saveScopeCaptures,
  type BuildPhotoRecord,
  type MakerProfile,
  type ScopeCaptureRecord
} from '../studio/profile-store.ts';
import { encodeShareCode } from '../studio/share.ts';
import { safeExternalUrl, safeImageSrc } from '../studio/part-generators.ts';

interface ProfileViewProps {
  onToast: (msg: string) => void;
}

const D = (window as unknown as { SCHEMARICK_DATA?: { PROJECTS?: Array<{ t: string }> } }).SCHEMARICK_DATA;

function safeLocalStorage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function Sparkline({ data }: { data: number[] }) {
  if (!data.length) return <div className="muted small">No waveform preview</div>;
  const W = 220;
  const H = 44;
  const mn = Math.min(...data);
  const mx = Math.max(...data);
  const span = Math.max(0.25, mx - mn);
  const pts = data.map((v, i) => {
    const x = (i / Math.max(1, data.length - 1)) * (W - 4) + 2;
    const y = H - 4 - ((v - mn) / span) * (H - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return (
    <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{ display: 'block', borderRadius: 6, background: 'rgba(11,15,20,.65)', border: '1px solid var(--stroke)' }}>
      <polyline points={pts} fill="none" stroke="#30D158" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export default function ProfileView({ onToast }: ProfileViewProps) {
  const [profile, setProfile] = useState<MakerProfile>(() => loadProfile());
  // Render-time allowlist even though the store sanitizes on save (defense in depth, 0559).
  const safeWebsite = safeExternalUrl(profile.website, { allowHttp: true });
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<MakerProfile>(() => loadProfile());
  const [savedProjects, setSavedProjects] = useState(() => loadProjectsIndex());
  const [pinned, setPinned] = useState<Record<string, boolean>>(() => loadPinnedProjects());
  const [captures, setCaptures] = useState<ScopeCaptureRecord[]>(() => loadScopeCaptures());
  const [photos, setPhotos] = useState<BuildPhotoRecord[]>(() => loadBuildPhotos());
  const [photoCaption, setPhotoCaption] = useState('');
  const [photoProject, setPhotoProject] = useState('Blink LED');
  const [tab, setTab] = useState<'circuits' | 'captures' | 'photos' | 'badges'>('circuits');
  const [storage, setStorage] = useState<{ used: number; quota: number }>({ used: 0, quota: 0 });
  const [workspaceSettings, setWorkspaceSettings] = useState<WorkspaceSettings>(() => loadWorkspaceSettings(safeLocalStorage()));
  const [settingsMsg, setSettingsMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [resetPhrase, setResetPhrase] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const settingsInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const fallback = () => idbEstimateBytes().then((b) => setStorage({ used: b, quota: 0 }));
    if (navigator.storage && navigator.storage.estimate) {
      void navigator.storage.estimate()
        .then((est) => setStorage({ used: est.usage || 0, quota: est.quota || 0 }))
        .catch(fallback);
    } else fallback();
  }, [savedProjects.length, captures.length, photos.length]);

  const buildsDone = useMemo(() => {
    try {
      const done = JSON.parse(localStorage.getItem('schemarick:projects:done') || '{}') || {};
      return (D?.PROJECTS || []).filter((p) => done[p.t]).length;
    } catch {
      return 0;
    }
  }, []);
  const totalCurriculum = D?.PROJECTS?.length || 12;

  const badges = useMemo(() => computeProfileBadges({
    buildsDone,
    savedProjects: savedProjects.length,
    capturesCount: captures.length,
    photosCount: photos.length
  }), [buildsDone, savedProjects.length, captures.length, photos.length]);

  const earnedCount = badges.filter((b) => b.earned).length;

  const sortedProjects = useMemo(() => {
    return [...savedProjects].sort((a, b) => {
      const pa = pinned[a.id] ? 1 : 0;
      const pb = pinned[b.id] ? 1 : 0;
      if (pa !== pb) return pb - pa;
      return (b.ts || 0) - (a.ts || 0);
    });
  }, [savedProjects, pinned]);

  const handleSaveProfile = () => {
    const clean = saveProfile(draft);
    setProfile(clean);
    setDraft(clean);
    setEditing(false);
    onToast('Profile saved locally.');
  };

  const togglePin = (id: string) => {
    const next = { ...pinned, [id]: !pinned[id] };
    setPinned(next);
    savePinnedProjects(next);
  };

  const openCircuitInStudio = async (json: string) => {
    try {
      const payload = JSON.parse(json);
      const code = await encodeShareCode(payload);
      window.location.href = `${BASE_NOSLASH}/studio?s=${encodeURIComponent(code)}`;
    } catch {
      onToast('Could not open project in Studio.');
    }
  };

  const handleBackupAllZip = () => {
    const entries = savedProjects.map((pr, idx) => ({
      name: `${String(pr.name || 'circuit-' + (idx + 1)).replace(/[^A-Za-z0-9-_]+/g, '-').toLowerCase()}.json`,
      content: pr.json || '{}'
    }));
    entries.push({
      name: 'maker-profile.json',
      content: JSON.stringify({ profile, pinned, captures, photos }, null, 2)
    });
    downloadBytes('schemarick-profile-backup.zip', buildZip(entries));
    onToast(`Exported backup ZIP (${entries.length} files).`);
  };

  const handleExportProfileJson = () => {
    saveJSON(`${profile.handle || 'maker'}-schemarick-profile.json`, { version: 1, profile, pinned, captures, photos, savedProjects });
    onToast('Exported profile JSON backup.');
  };

  const handleRestoreProfile = (file: File) => {
    void file.text().then((txt) => {
      try {
        const data = JSON.parse(txt);
        if (data.profile) {
          const clean = saveProfile(data.profile);
          setProfile(clean);
          setDraft(clean);
        }
        if (data.pinned && typeof data.pinned === 'object') {
          setPinned(data.pinned);
          savePinnedProjects(data.pinned);
        }
        if (Array.isArray(data.captures)) {
          saveScopeCaptures(data.captures);
          setCaptures(loadScopeCaptures());
        }
        if (Array.isArray(data.photos)) {
          saveBuildPhotos(data.photos);
          setPhotos(loadBuildPhotos());
        }
        if (Array.isArray(data.savedProjects)) {
          saveProjectsIndex(data.savedProjects);
          setSavedProjects(loadProjectsIndex());
        }
        onToast('Profile restored from JSON backup.');
      } catch {
        onToast('Invalid profile backup JSON.');
      }
    }).catch(() => onToast('Failed to read backup file.'));
  };

  const handleAddPhoto = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const rec: BuildPhotoRecord = {
        id: 'ph_' + Date.now(),
        caption: photoCaption.trim() || file.name.replace(/\.[^.]+$/, ''),
        projectTitle: photoProject,
        createdAt: Date.now(),
        dataUrl: reader.result
      };
      const next = [rec, ...photos].slice(0, 12);
      if (saveBuildPhotos(next)) {
        setPhotos(next);
        setPhotoCaption('');
        onToast('Reference build photo saved.');
      } else {
        onToast('Storage full — remove an older photo first.');
      }
    };
    reader.readAsDataURL(file);
  };

  /* 0530 - workspace settings export/import (credentials are refused). */
  const handleSaveWorkspaceSettings = (): void => {
    const storageRef = safeLocalStorage();
    if (!storageRef) {
      setSettingsMsg({ kind: 'error', text: 'Browser storage is unavailable; settings cannot be saved.' });
      return;
    }
    const result = saveSettingsWithCredentialGuard(storageRef, workspaceSettings);
    setSettingsMsg(result.ok ? { kind: 'ok', text: 'Workspace settings saved locally.' } : { kind: 'error', text: result.error ?? 'Could not save settings.' });
  };

  const handleExportWorkspaceSettings = (): void => {
    try {
      download('schemarick-workspace-settings.json', exportWorkspaceSettings(workspaceSettings), 'application/json');
      setSettingsMsg({ kind: 'ok', text: 'Exported workspace settings JSON.' });
    } catch (err) {
      setSettingsMsg({ kind: 'error', text: err instanceof Error ? err.message : String(err) });
    }
  };

  const handleImportWorkspaceSettings = (file: File): void => {
    void file.text()
      .then((txt) => {
        const result = importWorkspaceSettings(txt);
        if (!result.ok || !result.settings) {
          setSettingsMsg({ kind: 'error', text: result.errors[0] ?? 'Invalid settings file.' });
          return;
        }
        setWorkspaceSettings(result.settings);
        const storageRef = safeLocalStorage();
        if (storageRef) saveSettingsWithCredentialGuard(storageRef, result.settings);
        setSettingsMsg({ kind: 'ok', text: result.warnings[0] ?? 'Workspace settings imported.' });
      })
      .catch(() => setSettingsMsg({ kind: 'error', text: 'Failed to read settings file.' }));
  };

  /* 0535 - factory reset only after the exact typed phrase. */
  const handleFactoryReset = async (): Promise<void> => {
    if (!verifyTypedConfirmation(resetPhrase)) {
      setResetError(`Type "${FACTORY_RESET_PHRASE}" exactly to confirm.`);
      return;
    }
    setResetting(true);
    setResetError(null);
    const result = await factoryReset(resetPhrase, {
      indexedDb: typeof window !== 'undefined' && window.indexedDB ? window.indexedDB : null,
      databaseNames: ['schemarick-local-db'],
      localStorage: safeLocalStorage(),
      cacheStorage: typeof caches !== 'undefined' ? caches : null,
      beforeDelete: closeIdbConnection
    });
    setResetting(false);
    if (!result.ok) {
      setResetError(result.error ?? 'Factory reset failed.');
      return;
    }
    window.location.reload();
  };

  return (
    <div className="view proj-view">
      <section className="glass" style={{ padding: 24, borderRadius: 16, display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 }}>
        <div style={{ display: 'flex', gap: 18, alignItems: 'center', flex: '1 1 360px', minWidth: 0 }}>
          <div style={{
            width: 72, height: 72, borderRadius: '50%', flexShrink: 0,
            background: profile.avatarColor, color: '#fff',
            display: 'grid', placeItems: 'center', fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em',
            boxShadow: `0 0 0 3px rgba(255,255,255,.12)`
          }}>
            {initialsOf(profile.name)}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: 24 }}>{profile.name}</h1>
              <span className="mono muted" style={{ fontSize: 13 }}>@{profile.handle}</span>
              {profile.location && <span className="muted" style={{ fontSize: 12.5 }}>· {profile.location}</span>}
            </div>
            <p className="muted" style={{ margin: '6px 0 8px', maxWidth: 560, fontSize: 13.5 }}>{profile.bio || 'No bio added yet.'}</p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => { setDraft(profile); setEditing((v) => !v); }}>
                {editing ? 'Cancel Edit' : 'Edit Profile'}
              </button>
              <a className="btn btn-sm" href={BASE_NOSLASH + '/studio'} onPointerEnter={loadStudio}><Icon name="studio" size={12} /> Open Studio</a>
              <button type="button" className="btn btn-sm" onClick={handleBackupAllZip}><Icon name="download" size={12} /> Backup ZIP</button>
              <button type="button" className="btn btn-sm" onClick={handleExportProfileJson}>Export JSON</button>
              <button type="button" className="btn btn-sm" title="Download a 1200×630 OpenGraph share card (SVG)" onClick={() => {
                const svg = buildOpenGraphSvg(profile.name || 'Maker Profile', '@' + (profile.handle || 'maker') + ' · Schemarick profile', 'MAKER PROFILE');
                const blob = new Blob([svg], { type: 'image/svg+xml' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = 'schemarick-share-card.svg';
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 1000);
              }}><Icon name="share" size={12} /> Share Card</button>
              <button type="button" className="btn btn-sm" onClick={() => restoreInputRef.current?.click()}><Icon name="upload" size={12} /> Restore</button>
              <input ref={restoreInputRef} type="file" accept=".json" hidden onChange={(e: any) => {
                const f = e.target.files?.[0];
                if (f) handleRestoreProfile(f);
                e.target.value = '';
              }} />
              {safeWebsite && (
                <a className="btn btn-sm" href={safeWebsite} target="_blank" rel="noopener noreferrer"><Icon name="external" size={12} /> Link</a>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(68px, 1fr))', gap: 8, minWidth: 280 }}>
          {[
            ['Builds', `${buildsDone}/${totalCurriculum}`, '#30D158'],
            ['Circuits', String(savedProjects.length), '#0A84FF'],
            ['Captures', String(captures.length), '#FF9F0A'],
            ['Badges', `${earnedCount}/${badges.length}`, '#BF5AF2']
          ].map(([lbl, val, col]) => (
            <div key={lbl} style={{ background: 'var(--surface-2)', border: '1px solid var(--stroke)', borderRadius: 10, padding: '10px 8px', textAlign: 'center' }}>
              <div className="mono" style={{ fontSize: 18, fontWeight: 700, color: col }}>{val}</div>
              <div className="muted" style={{ fontSize: 11 }}>{lbl}</div>
            </div>
          ))}
        </div>
      </section>

      {editing && (
        <section className="glass" style={{ padding: 18, borderRadius: 14, marginBottom: 18 }} aria-label="Edit maker profile">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5 }}>
              <span className="muted">Display name</span>
              <input className="txt-in" value={draft.name} maxLength={48} onChange={(e: any) => setDraft({ ...draft, name: e.target.value })} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5 }}>
              <span className="muted">Handle</span>
              <input className="txt-in mono" value={draft.handle} maxLength={24} onChange={(e: any) => setDraft({ ...draft, handle: e.target.value })} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5 }}>
              <span className="muted">Location / Lab</span>
              <input className="txt-in" value={draft.location} maxLength={48} onChange={(e: any) => setDraft({ ...draft, location: e.target.value })} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5 }}>
              <span className="muted">Website (https://...)</span>
              <input className="txt-in" value={draft.website} placeholder="https://..." onChange={(e: any) => setDraft({ ...draft, website: e.target.value })} />
            </label>
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5, marginTop: 12 }}>
            <span className="muted">Bio</span>
            <textarea className="txt-in" rows={2} maxLength={240} value={draft.bio} onChange={(e: any) => setDraft({ ...draft, bio: e.target.value })} />
          </label>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="muted small">Avatar color</span>
              {AVATAR_COLORS.map((hex) => (
                <button key={hex} type="button" aria-label={'Set avatar color ' + hex} onClick={() => setDraft({ ...draft, avatarColor: hex })}
                  style={{ width: 22, height: 22, borderRadius: '50%', background: hex, border: draft.avatarColor === hex ? '2px solid #fff' : '2px solid transparent', cursor: 'pointer' }} />
              ))}
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveProfile}><Icon name="check" size={12} /> Save Profile</button>
          </div>
        </section>
      )}

      <div className="proj-toolbar" style={{ marginBottom: 14, justifyContent: 'space-between' }}>
        <div className="calc-filter-bar proj-seg" role="tablist" aria-label="Profile sections">
          {([
            ['circuits', `Circuits (${savedProjects.length})`],
            ['captures', `Scope CSVs (${captures.length})`],
            ['photos', `Build Photos (${photos.length})`],
            ['badges', `Badges (${earnedCount}/${badges.length})`]
          ] as Array<[typeof tab, string]>).map(([id, lbl]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{lbl}</button>
          ))}
        </div>
        <span className="muted mono small">Local + IndexedDB · {(() => { if (!storage.used) return 'offline ready'; const sq = formatStorageQuota(storage.used, storage.quota || storage.used); return sq.usedMb + ' MB' + (storage.quota ? ' / ' + sq.quotaMb + ' MB (' + sq.percent + '%)' : ' used'); })()}</span>
      </div>

      {tab === 'circuits' && (
        sortedProjects.length === 0 ? (
          <div className="glass exp-empty">
            <h3>No saved circuits yet</h3>
            <p className="muted small">Save a circuit inside Circuit Studio (File → Projects…) and it will appear in your showcase here.</p>
            <a className="btn btn-primary btn-sm" style={{ marginTop: 10 }} href={BASE_NOSLASH + '/studio?preset=blink'} onPointerEnter={loadStudio}>Open Circuit Studio</a>
          </div>
        ) : (
          <div className="proj-grid">
            {sortedProjects.map((pr) => (
              <article key={pr.id} className="glass proj-card" style={{ padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <h3 style={{ margin: 0, fontSize: 16 }}>{pr.name}</h3>
                  <button type="button" className={'btn btn-sm' + (pinned[pr.id] ? ' btn-active-soft' : '')} onClick={() => togglePin(pr.id)} title={pinned[pr.id] ? 'Unpin from showcase' : 'Pin to top'}>
                    <Icon name="star" size={12} /> {pinned[pr.id] ? 'Pinned' : 'Pin'}
                  </button>
                </div>
                <p className="muted small mono" style={{ margin: '6px 0 12px' }}>
                  {pr.count} parts · saved {new Date(pr.ts || Date.now()).toLocaleDateString()}
                </p>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => openCircuitInStudio(pr.json)}>Open in Studio</button>
                  <button type="button" className="btn btn-sm" onClick={() => {
                    download(pr.name.replace(/[^A-Za-z0-9-_]+/g, '-') + '.schemarick.json', pr.json, 'application/json');
                  }}>JSON</button>
                </div>
              </article>
            ))}
          </div>
        )
      )}

      {tab === 'captures' && (
        captures.length === 0 ? (
          <div className="glass exp-empty">
            <h3>No oscilloscope CSV captures attached</h3>
            <p className="muted small">Inside Studio → Plot → Scope, click <b>Attach</b> to save live waveform CSV captures directly to your profile.</p>
          </div>
        ) : (
          <div className="proj-grid">
            {captures.map((cap) => (
              <article key={cap.id} className="glass proj-card" style={{ padding: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <h3 style={{ margin: 0, fontSize: 15 }}>{cap.label}</h3>
                  <span className="muted mono small">{cap.samples} pts</span>
                </div>
                <Sparkline data={cap.preview} />
                <div className="muted small mono" style={{ margin: '8px 0 10px' }}>
                  {cap.channels.join(', ')} · {new Date(cap.createdAt).toLocaleString()}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => download(`${cap.label.replace(/[^A-Za-z0-9-_]+/g, '-')}.csv`, cap.csv, 'text/csv')}>
                    <Icon name="download" size={12} /> CSV
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => {
                    const next = captures.filter((c) => c.id !== cap.id);
                    saveScopeCaptures(next);
                    setCaptures(next);
                  }}><Icon name="trash" size={12} /> Delete</button>
                </div>
              </article>
            ))}
          </div>
        )
      )}

      {tab === 'photos' && (
        <div>
          <div className="glass" style={{ padding: 14, borderRadius: 12, marginBottom: 14, display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <input className="txt-in" style={{ flex: '1 1 200px' }} placeholder="Photo caption (e.g. Soldered sensor shield)" value={photoCaption} onChange={(e: any) => setPhotoCaption(e.target.value)} />
            <select className="txt-in" value={photoProject} onChange={(e: any) => setPhotoProject(e.target.value)} aria-label="Link photo to project">
              {(D?.PROJECTS || [{ t: 'Blink LED' }]).map((p) => <option key={p.t} value={p.t}>{p.t}</option>)}
            </select>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => photoInputRef.current?.click()}>
              <Icon name="plus" size={12} /> Upload Build Photo
            </button>
            <input ref={photoInputRef} type="file" accept="image/*" hidden onChange={(e: any) => {
              const f = e.target.files?.[0];
              if (f) handleAddPhoto(f);
              e.target.value = '';
            }} />
          </div>
          {photos.length === 0 ? (
            <div className="glass exp-empty">
              <h3>No reference build photos yet</h3>
              <p className="muted small">Attach photos of your real breadboard or PCB builds to keep a local hardware log.</p>
            </div>
          ) : (
            <div className="proj-grid">
              {photos.map((ph) => {
                const safeDataUrl = safeImageSrc(ph.dataUrl);
                return (
                <article key={ph.id} className="glass proj-card" style={{ overflow: 'hidden' }}>
                  {safeDataUrl && <img src={safeDataUrl} alt={ph.caption} style={{ width: '100%', height: 180, objectFit: 'cover', display: 'block', background: '#0b0f14' }} />}
                  <div style={{ padding: 12 }}>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{ph.caption}</div>
                    <div className="muted small mono" style={{ margin: '4px 0 8px' }}>{ph.projectTitle} · {new Date(ph.createdAt).toLocaleDateString()}</div>
                    <button type="button" className="btn btn-sm" onClick={() => {
                      const next = photos.filter((x) => x.id !== ph.id);
                      saveBuildPhotos(next);
                      setPhotos(next);
                    }}><Icon name="trash" size={12} /> Remove</button>
                  </div>
                </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'badges' && (
        <div className="proj-grid">
          {badges.map((b) => (
            <article key={b.id} className="glass proj-card" style={{ padding: 16, opacity: b.earned ? 1 : 0.62 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{
                  width: 34, height: 34, borderRadius: 10, display: 'grid', placeItems: 'center',
                  background: b.earned ? b.color + '28' : 'var(--surface-2)', color: b.earned ? b.color : 'var(--text-3)'
                }}>
                  <Icon name={b.earned ? 'check' : 'star'} size={16} />
                </span>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{b.title}</div>
                  <div className="muted small">{b.desc}</div>
                </div>
              </div>
              <div className="mono small" style={{ marginTop: 10, color: b.earned ? b.color : 'var(--text-3)' }}>
                {b.earned ? 'UNLOCKED' : 'LOCKED'}
              </div>
            </article>
          ))}
        </div>
      )}

      <section className="glass" style={{ padding: 18, borderRadius: 14, marginBottom: 18 }} aria-label="Workspace settings">
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 4 }}>
          <Icon name="check" size={16} />
          <h3 style={{ margin: 0, fontSize: 15 }}>Workspace settings</h3>
        </div>
        <p className="muted small" style={{ margin: '4px 0 12px', lineHeight: 1.5 }}>
          Editor preferences are stored separately from project data, so clearing the workspace cache never loses them. Import/export the JSON to move settings between devices.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5 }}>
            <span className="muted">Theme</span>
            <select className="txt-in" value={workspaceSettings.theme} onChange={(e: any) => setWorkspaceSettings({ ...workspaceSettings, theme: e.target.value })}>
              <option value="dark">Dark</option>
              <option value="light">Light</option>
              <option value="system">System</option>
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5 }}>
            <span className="muted">Editor font size</span>
            <input className="txt-in" type="number" min={8} max={32} value={workspaceSettings.editorFontSize} onChange={(e: any) => setWorkspaceSettings({ ...workspaceSettings, editorFontSize: Number(e.target.value) })} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5 }}>
            <span className="muted">Autosave interval (ms)</span>
            <input className="txt-in" type="number" min={500} max={60000} step={100} value={workspaceSettings.autosaveMs} onChange={(e: any) => setWorkspaceSettings({ ...workspaceSettings, autosaveMs: Number(e.target.value) })} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5 }}>
            <span className="muted">Snap grid (px)</span>
            <select className="txt-in" value={workspaceSettings.snapGrid} onChange={(e: any) => setWorkspaceSettings({ ...workspaceSettings, snapGrid: Number(e.target.value) as WorkspaceSettings['snapGrid'] })}>
              <option value={4}>4</option>
              <option value={10}>10</option>
              <option value={20}>20</option>
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12.5 }}>
            <span className="muted">Language tag</span>
            <input className="txt-in mono" value={workspaceSettings.language} placeholder="en" onChange={(e: any) => setWorkspaceSettings({ ...workspaceSettings, language: e.target.value })} />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, alignSelf: 'end', height: 32 }}>
            <input type="checkbox" checked={workspaceSettings.showGrid} onChange={(e: any) => setWorkspaceSettings({ ...workspaceSettings, showGrid: !!e.target.checked })} />
            <span>Show canvas grid</span>
          </label>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleSaveWorkspaceSettings}><Icon name="check" size={12} /> Save settings</button>
          <button type="button" className="btn btn-sm" onClick={handleExportWorkspaceSettings} aria-label="Export workspace settings JSON"><Icon name="download" size={12} /> Export JSON</button>
          <button type="button" className="btn btn-sm" onClick={() => settingsInputRef.current?.click()} aria-label="Import workspace settings JSON"><Icon name="upload" size={12} /> Import JSON</button>
          <button type="button" className="btn btn-sm" onClick={() => setWorkspaceSettings({ ...DEFAULT_WORKSPACE_SETTINGS })}>Reset to defaults</button>
          <input
            ref={settingsInputRef}
            type="file"
            accept=".json,application/json"
            hidden
            aria-label="Choose workspace settings JSON file"
            onChange={(e: any) => {
              const file = e.target.files?.[0];
              if (file) handleImportWorkspaceSettings(file);
              e.target.value = '';
            }}
          />
        </div>
        {settingsMsg && (
          <p role="status" aria-live="polite" className="small" style={{ margin: '8px 0 0', color: settingsMsg.kind === 'error' ? '#dc2626' : '#16a34a' }}>
            {settingsMsg.text}
          </p>
        )}

        <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--stroke)' }} aria-label="Factory reset">
          <h4 style={{ margin: 0, fontSize: 14, color: '#dc2626' }}>Factory reset</h4>
          <p className="muted small" style={{ margin: '4px 0 8px', lineHeight: 1.5 }}>
            Permanently deletes every saved project, setting, cache and IndexedDB record in this browser. Type <code className="mono">{FACTORY_RESET_PHRASE}</code> to confirm.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <input
              className="txt-in mono"
              style={{ flex: '1 1 220px', maxWidth: 320 }}
              aria-label={`Type ${FACTORY_RESET_PHRASE} to confirm factory reset`}
              placeholder={FACTORY_RESET_PHRASE}
              value={resetPhrase}
              onChange={(e: any) => setResetPhrase(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-sm"
              disabled={!verifyTypedConfirmation(resetPhrase) || resetting}
              onClick={() => void handleFactoryReset()}
              aria-label="Permanently erase all local Schemarick data"
              style={{ color: '#dc2626', borderColor: '#dc2626', opacity: !verifyTypedConfirmation(resetPhrase) || resetting ? 0.5 : 1 }}
            >
              <Icon name="trash" size={12} /> {resetting ? 'Resetting…' : 'Erase everything'}
            </button>
          </div>
          {resetError && <p role="alert" className="small" style={{ margin: '8px 0 0', color: '#dc2626' }}>{resetError}</p>}
        </div>
      </section>

      <section className="glass" style={{ padding: 18, borderRadius: 14 }} aria-label="Privacy and security">
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginBottom: 4 }}>
          <Icon name="check" size={16} />
          <h3 style={{ margin: 0, fontSize: 15 }}>Privacy &amp; offline</h3>
        </div>
        <p className="muted small" style={{ margin: '4px 0 10px', lineHeight: 1.5 }}>
          {PRIVACY_GUARANTEE_META.offlineByDefault ? 'Works offline by default. ' : ''}
          {PRIVACY_GUARANTEE_META.tracking || PRIVACY_GUARANTEE_META.analytics ? '' : 'No tracking, no analytics. '}
          Everything you save stays in this browser ({PRIVACY_GUARANTEE_META.storage}).
        </p>
        <details>
          <summary className="small muted" style={{ cursor: 'pointer' }}>Recommended Content-Security-Policy</summary>
          <pre className="mono small" style={{ whiteSpace: 'pre-wrap', background: 'var(--surface-2)', padding: 10, borderRadius: 8, marginTop: 8 }}>{RECOMMENDED_CSP_HEADER}</pre>
        </details>
      </section>
    </div>
  );
}
