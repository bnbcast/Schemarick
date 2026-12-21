import { reportCaughtError } from './studio/error-reporting.ts';
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import './core/logic.ts';
import './core/learn.ts';
import { renderHardwareSvg } from './hardware-art.ts';
import { HtmlMarkup } from './studio/SafeMarkup.tsx';
import { Icon, catMeta } from './icons.tsx';

function requireLearn(): NonNullable<typeof LEARN> {
  if (!LEARN) throw new Error('Learn data failed to load.');
  return LEARN;
}

interface ConceptDef {
  id: string;
  title: string;
  track: string;
  blurb: string;
  formula: string;
  explain?: string;
  body: string[];
  steps?: string[];
  slugs: string[];
  preset?: string;
}

interface TrackDef {
  id: string;
  title: string;
  blurb: string;
  conceptIds: string[];
}

interface QuizQuestion {
  id: string;
  conceptId: string;
  conceptTitle: string;
  prompt: string;
  choices: string[];
  answerIndex: number;
  explain: string;
}

interface LearnGlobal {
  CONCEPTS: ConceptDef[];
  TRACKS: TrackDef[];
  byId: (id: string) => ConceptDef | undefined;
  generateQuiz: (opts: { seed: string; conceptId: string; trackId: string; n: number }) => { questions: QuizQuestion[] };
}

interface DataLearnLike {
  bySlugCore?: ((slug: string) => { slug: string; name: string; cat: string } | undefined) | Record<string, { slug: string; name: string; cat: string }>;
}

const BASE_NOSLASH = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
const LEARN = (typeof window !== 'undefined' && (window as unknown as { SCHEMARICK_LEARN?: LearnGlobal }).SCHEMARICK_LEARN) || null;
const DATA = (typeof window !== 'undefined' && (window as unknown as { SCHEMARICK_DATA?: DataLearnLike }).SCHEMARICK_DATA) || null;

const TRACK_META: Record<string, { icon: string; color: string; label: string }> = {
  foundations: { icon: 'power', color: '#0A84FF', label: 'Track 01' },
  'components-timing': { icon: 'clock', color: '#FF9F0A', label: 'Track 02' },
  'sensing-systems': { icon: 'sensor', color: '#30D158', label: 'Track 03' }
};

const _learnThumbCache = new Map<string, string>();
function hwThumb(slug: string): { c: { slug: string; name: string; cat: string }; svg: string } | null {
  if (!DATA || !DATA.bySlugCore) return null;
  const c = typeof DATA.bySlugCore === 'function' ? DATA.bySlugCore(slug) : DATA.bySlugCore[slug];
  if (!c) return null;
  const hit = _learnThumbCache.get(slug);
  if (hit) return { c, svg: hit };
  const svg: string = renderHardwareSvg(c, { width: 76, height: 44, pad: 3 }) || '';
  _learnThumbCache.set(slug, svg);
  return { c, svg };
}

function mdLite(text: unknown): ReactNode[] {
  return String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <b key={i}>{part.slice(2, -2)}</b>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>;
    return <span key={i}>{part}</span>;
  });
}

function loadProgress(): Record<string, boolean> {
  try {
    const p = JSON.parse(window.localStorage.getItem('schemarick:learn:v1') || '{}');
    return p && p.done ? (p.done as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function saveProgress(doneMap: Record<string, boolean>): void {
  try {
    const p = JSON.parse(window.localStorage.getItem('schemarick:learn:v1') || '{}');
    p.done = doneMap;
    window.localStorage.setItem('schemarick:learn:v1', JSON.stringify(p));
  } catch (caught) { reportCaughtError('Learn', caught); /* ignore */ }
}

function markDone(conceptId: string): void {
  const cur = loadProgress();
  if (cur[conceptId]) return;
  cur[conceptId] = true;
  saveProgress(cur);
}

function ProgressRing({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  const r = 30;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct / 100);
  return (
    <div className="learn-ring-wrap" aria-label={`${done} of ${total} lessons completed (${pct}%)`}>
      <svg width="74" height="74" viewBox="0 0 74 74">
        <circle cx="37" cy="37" r={r} fill="none" stroke="var(--surface-3)" strokeWidth="6" />
        <circle cx="37" cy="37" r={r} fill="none" stroke="var(--accent-bright)" strokeWidth="6"
          strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={offset}
          transform="rotate(-90 37 37)" style={{ transition: 'stroke-dashoffset .35s ease' }} />
      </svg>
      <div className="learn-ring-txt mono">
        <b>{pct}%</b>
        <span>{done}/{total}</span>
      </div>
    </div>
  );
}

function ConceptCard({
  c, done, index, accent, onToggleDone
}: {
  c: ConceptDef;
  done: boolean;
  index?: number;
  accent?: string | undefined;
  onToggleDone?: (id: string) => void;
}) {
  const stepCnt = (c.steps && c.steps.length) || 0;
  return (
    <article className={'glass learn-card' + (done ? ' done' : '')} style={{ '--trk-col': accent || 'var(--accent-bright)' }}>
      <div className="learn-card-top">
        <span className="learn-step-num mono">{index != null ? String(index + 1).padStart(2, '0') : 'L'}</span>
        {onToggleDone ? (
          <button type="button" className={'learn-done-toggle' + (done ? ' on' : '')} aria-pressed={done}
            title={done ? 'Completed — click to undo' : 'Mark concept complete'}
            onClick={(e: any) => { e.preventDefault(); e.stopPropagation(); onToggleDone(c.id); }}>
            <Icon name="check" size={11} /> {done ? 'Mastered' : 'Mark done'}
          </button>
        ) : done ? (
          <span className="learn-done-toggle on" aria-label="completed"><Icon name="check" size={11} /> Mastered</span>
        ) : null}
      </div>
      <a className="learn-card-link" href={BASE_NOSLASH + '/concepts/' + c.id}>
        <h4>{c.title}</h4>
        <div className="learn-formula-pill mono">{c.formula}</div>
        <p className="learn-card-blurb">{c.blurb}</p>
        <div className="learn-card-foot">
          <span className="learn-card-meta">
            <Icon name="studio" size={12} /> {stepCnt} lab step{stepCnt === 1 ? '' : 's'}
          </span>
          <span className="learn-card-go">Read lesson <Icon name="arrowRight" size={12} /></span>
        </div>
      </a>
    </article>
  );
}

function LearnHome() {
  const learn = requireLearn();
  const [done, setDone] = useState<Record<string, boolean>>(() => loadProgress());
  const [activeTrack, setActiveTrack] = useState('all');
  const [q, setQ] = useState('');

  const toggleDone = (id: string) => {
    setDone((prev) => {
      const next = Object.assign({}, prev, { [id]: !prev[id] });
      saveProgress(next);
      return next;
    });
  };

  const total = learn.CONCEPTS.length;
  const doneCount = learn.CONCEPTS.filter((c) => done[c.id]).length;
  const nextConcept = learn.CONCEPTS.find((c) => !done[c.id]) ?? learn.CONCEPTS[0] ?? null;
  const nq = q.trim().toLowerCase();

  const visibleTracks = useMemo(() => {
    return learn.TRACKS
      .filter((tr) => activeTrack === 'all' || tr.id === activeTrack)
      .map((tr) => {
        const concepts = tr.conceptIds
          .map((cid, idx) => ({ c: learn.byId(cid), idx }))
          .filter((x): x is { c: ConceptDef; idx: number } => {
            if (!x.c) return false;
            if (!nq) return true;
            return (x.c.title + ' ' + x.c.blurb + ' ' + x.c.formula + ' ' + x.c.slugs.join(' ')).toLowerCase().includes(nq);
          });
        return { tr, concepts };
      })
      .filter((x) => x.concepts.length > 0);
  }, [learn, activeTrack, nq]);

  return (
    <div className="view learn-view">
      <section className="learn-hero glass">
        <div className="learn-hero-main">
          <div className="calc-kicker"><Icon name="learn" size={13} /> Electronics Curriculum</div>
          <h1>Learn Electronics</h1>
          <p className="calc-sub">12 concise engineering lessons across 3 structured tracks — every concept connects straight to interactive Circuit Studio labs, live calculators, and deterministic formula-driven quizzes.</p>
          <div className="learn-hero-actions">
            {doneCount < total && nextConcept ? (
              <a className="btn btn-primary" href={BASE_NOSLASH + '/concepts/' + nextConcept.id}>
                <Icon name="play" size={12} /> {doneCount === 0 ? 'Start: ' : 'Continue: '}{nextConcept.title}
              </a>
            ) : (
              <a className="btn btn-primary" href={BASE_NOSLASH + '/quiz?n=12'}>
                <Icon name="spark" size={13} /> Take 12-Question Mastery Quiz
              </a>
            )}
            <a className="btn" href={BASE_NOSLASH + '/quiz'}><Icon name="learn" size={14} /> Quick 5-Q Quiz</a>
            <a className="btn" href={BASE_NOSLASH + '/concepts'}><Icon name="layers" size={14} /> All Concepts</a>
          </div>
        </div>
        <div className="learn-hero-prog">
          <ProgressRing done={doneCount} total={total} />
          <div className="learn-hero-stats">
            <div><b className="mono">{learn.TRACKS.length}</b><span>Tracks</span></div>
            <div><b className="mono">{total}</b><span>Lessons</span></div>
            <div><b className="mono">{doneCount}</b><span>Mastered</span></div>
          </div>
        </div>
      </section>

      <div className="proj-toolbar">
        <label className="search-field proj-search">
          <Icon name="search" size={14} />
          <input type="search" placeholder="Search concepts, Ohm’s law, 555, ADC, PWM…" aria-label="Search lessons" value={q} onChange={(e: any) => setQ(e.target.value)} />
          {q && <button type="button" className="exp-clear-x" aria-label="Clear search" onClick={() => setQ('')}><Icon name="x" size={12} /></button>}
        </label>
        <div className="calc-filter-bar proj-seg" role="tablist" aria-label="Filter by learning track">
          <button type="button" role="tab" aria-selected={activeTrack === 'all'} className={activeTrack === 'all' ? 'on' : ''} onClick={() => setActiveTrack('all')}>All Tracks</button>
          {learn.TRACKS.map((tr) => (
            <button key={tr.id} type="button" role="tab" aria-selected={activeTrack === tr.id} className={activeTrack === tr.id ? 'on' : ''} onClick={() => setActiveTrack(tr.id)}>
              {tr.title}
            </button>
          ))}
        </div>
      </div>

      {visibleTracks.length === 0 ? (
        <div className="glass exp-empty">
          <h3>No matching concepts</h3>
          <p className="muted small">Try clearing the search query or viewing all tracks.</p>
          <button type="button" className="btn btn-sm" style={{ marginTop: 10 }} onClick={() => { setQ(''); setActiveTrack('all'); }}>Reset</button>
        </div>
      ) : (
        visibleTracks.map(({ tr, concepts }) => {
          const tm = TRACK_META[tr.id] || { icon: 'learn', color: '#0A84FF', label: 'Track' };
          const trDone = tr.conceptIds.filter((cid) => done[cid]).length;
          const trTotal = tr.conceptIds.length;
          const trPct = Math.round((trDone / Math.max(1, trTotal)) * 100);
          return (
            <section key={tr.id} className="learn-track">
              <div className="learn-track-head">
                <div className="learn-track-title">
                  <div className="learn-track-ic" style={{ color: tm.color, borderColor: tm.color + '44', background: tm.color + '16' }}>
                    <Icon name={tm.icon} size={17} />
                  </div>
                  <div>
                    <div className="learn-track-kicker mono" style={{ color: tm.color }}>{tm.label} · {trDone}/{trTotal} done</div>
                    <h2>{tr.title}</h2>
                    <p>{tr.blurb}</p>
                  </div>
                </div>
                <div className="learn-track-right">
                  <div className="learn-track-bar" aria-hidden="true">
                    <div style={{ width: trPct + '%', background: tm.color }} />
                  </div>
                  <a className="btn btn-sm" href={BASE_NOSLASH + '/quiz?track=' + tr.id}>
                    <Icon name="learn" size={13} /> Quiz Track
                  </a>
                </div>
              </div>
              <div className="learn-grid">
                {concepts.map(({ c, idx }) => (
                  <ConceptCard key={c.id} c={c} done={!!done[c.id]} index={idx} accent={tm.color} onToggleDone={toggleDone} />
                ))}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}

function ConceptsIndex() {
  const learn = requireLearn();
  const [track, setTrack] = useState('');
  const [status, setStatus] = useState('all');
  const [q, setQ] = useState('');
  const [done, setDone] = useState<Record<string, boolean>>(() => loadProgress());

  const toggleDone = (id: string) => {
    setDone((prev) => {
      const next = Object.assign({}, prev, { [id]: !prev[id] });
      saveProgress(next);
      return next;
    });
  };

  const nq = q.trim().toLowerCase();
  const list = learn.CONCEPTS.filter((c) => {
    if (track && c.track !== track) return false;
    if (status === 'todo' && done[c.id]) return false;
    if (status === 'done' && !done[c.id]) return false;
    if (nq && !(c.title + ' ' + c.blurb + ' ' + c.formula).toLowerCase().includes(nq)) return false;
    return true;
  });

  return (
    <div className="view learn-view">
      <div className="learn-subhead">
        <div>
          <nav className="prod-crumb small muted" aria-label="Breadcrumb">
            <a href={BASE_NOSLASH + '/learn'}>Learn</a>
            <Icon name="chevronRight" size={12} />
            <span className="crumb-cur">All Concepts</span>
          </nav>
          <h1 style={{ margin: '4px 0 4px', fontSize: 'clamp(22px,2.8vw,30px)', letterSpacing: '-.6px' }}>All 12 Concepts</h1>
          <p className="muted small" style={{ margin: 0 }}>Filter by track or completion state, or jump straight into any lesson’s Studio lab.</p>
        </div>
        <a className="btn btn-sm btn-primary" href={BASE_NOSLASH + '/quiz'}><Icon name="learn" size={13} /> Take Quiz</a>
      </div>

      <div className="proj-toolbar">
        <label className="search-field proj-search">
          <Icon name="search" size={14} />
          <input type="search" placeholder="Search concepts or formulas…" aria-label="Search concepts" value={q} onChange={(e: any) => setQ(e.target.value)} />
        </label>
        <div className="calc-filter-bar proj-seg" role="group" aria-label="Filter by track">
          <button type="button" aria-pressed={track === ''} className={track === '' ? 'on' : ''} onClick={() => setTrack('')}>All tracks</button>
          {learn.TRACKS.map((tr) => (
            <button key={tr.id} type="button" aria-pressed={track === tr.id} className={track === tr.id ? 'on' : ''} onClick={() => setTrack(tr.id)}>{tr.title}</button>
          ))}
        </div>
        <div className="calc-filter-bar proj-seg" role="group" aria-label="Filter by completion">
          {([['all', 'All'], ['todo', 'To learn'], ['done', 'Mastered']] as Array<[string, string]>).map(([id, lbl]) => (
            <button key={id} type="button" className={status === id ? 'on' : ''} onClick={() => setStatus(id)}>{lbl}</button>
          ))}
        </div>
      </div>

      <div className="learn-grid">
        {list.map((c) => (
          <ConceptCard key={c.id} c={c} done={!!done[c.id]} index={learn.CONCEPTS.findIndex((x) => x.id === c.id)} accent={(TRACK_META[c.track] || {}).color} onToggleDone={toggleDone} />
        ))}
      </div>
      {!list.length && <p className="muted small" style={{ marginTop: 18 }}>No concepts match these filters.</p>}
    </div>
  );
}

function ConceptDetail({ id }: { id: string }) {
  const learn = requireLearn();
  const c = learn.byId(id);
  const [doneMap, setDoneMap] = useState<Record<string, boolean>>(() => loadProgress());

  if (!c) {
    return (
      <div className="view learn-view">
        <h2>Concept not found</h2>
        <p className="muted">“{id}” isn’t one of the 12 lessons.</p>
        <a className="btn" href={BASE_NOSLASH + '/learn'}>Back to Learn</a>
      </div>
    );
  }

  const isDone = !!doneMap[c.id];
  const toggleCurrentDone = () => {
    setDoneMap((prev) => {
      const next = Object.assign({}, prev, { [c.id]: !prev[c.id] });
      saveProgress(next);
      return next;
    });
  };

  const track = learn.TRACKS.find((t) => t.id === c.track);
  const tm = TRACK_META[c.track] || { icon: 'learn', color: '#0A84FF', label: 'Track' };
  const siblings = track ? track.conceptIds.map((x) => learn.byId(x)).filter((x): x is ConceptDef => Boolean(x)) : [];
  const ix = siblings.findIndex((x) => x.id === c.id);
  const prev = ix > 0 ? siblings[ix - 1] : null;
  const next = ix >= 0 && ix < siblings.length - 1 ? siblings[ix + 1] : null;
  const hwItems = (c.slugs || []).map(hwThumb).filter((x): x is { c: { slug: string; name: string; cat: string }; svg: string } => Boolean(x));
  const studioHref = c.preset
    ? BASE_NOSLASH + '/studio?preset=' + c.preset + '&tutor=1&concept=' + c.id
    : BASE_NOSLASH + '/studio?tutor=1&concept=' + c.id;

  return (
    <div className="view learn-view">
      <nav className="prod-crumb small muted" aria-label="Breadcrumb">
        <a href={BASE_NOSLASH + '/learn'}>Learn</a>
        <Icon name="chevronRight" size={12} />
        <span>{track ? track.title : 'Curriculum'}</span>
        <Icon name="chevronRight" size={12} />
        <span className="crumb-cur">{c.title}</span>
      </nav>

      <div className="concept-layout">
        <article className="concept-main">
          <div className="concept-head glass">
            <div className="concept-head-top">
              <span className="learn-track-kicker mono" style={{ color: tm.color }}>
                <Icon name={tm.icon} size={13} /> {track ? track.title : 'Lesson'} · Lesson {ix >= 0 ? ix + 1 : 1} of {siblings.length || 1}
              </span>
              <button type="button" className={'learn-done-toggle' + (isDone ? ' on' : '')} aria-pressed={isDone} onClick={toggleCurrentDone}>
                <Icon name="check" size={12} /> {isDone ? 'Mastered' : 'Mark as done'}
              </button>
            </div>
            <h1>{c.title}</h1>
            <p className="concept-lead">{c.blurb}</p>
            <div className="concept-formula-box">
              <div className="concept-formula-lbl">Core Equation</div>
              <div className="concept-formula-eq mono">{c.formula}</div>
              {c.explain && <p className="concept-formula-note">{c.explain}</p>}
            </div>
          </div>

          <section className="glass concept-article">
            <h3>How It Works</h3>
            {c.body.map((para, i) => <p key={i}>{mdLite(para)}</p>)}
          </section>

          {c.steps && c.steps.length > 0 && (
            <section className="glass concept-lab">
              <div className="concept-lab-head">
                <div>
                  <h3>Try It in Circuit Studio</h3>
                  <p className="small muted">The interactive tutor checks each wiring and parameter step live as you experiment.</p>
                </div>
                <a className="btn btn-primary btn-sm" href={studioHref}>
                  <Icon name="play" size={11} /> Launch Tutor Lab
                </a>
              </div>
              <ol className="concept-steps">
                {c.steps.map((s, i) => (
                  <li key={i}>
                    <span className="concept-step-badge mono">{i + 1}</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <nav className="concept-pager" aria-label="Concept navigation">
            {prev ? (
              <a className="glass concept-page-card" href={BASE_NOSLASH + '/concepts/' + prev.id}>
                <span className="small muted"><Icon name="arrowLeft" size={12} /> Previous</span>
                <b>{prev.title}</b>
              </a>
            ) : <div />}
            {next ? (
              <a className="glass concept-page-card right" href={BASE_NOSLASH + '/concepts/' + next.id}>
                <span className="small muted">Next lesson <Icon name="arrowRight" size={12} /></span>
                <b>{next.title}</b>
              </a>
            ) : (
              <a className="glass concept-page-card right" href={BASE_NOSLASH + '/quiz?track=' + c.track}>
                <span className="small muted">Track complete <Icon name="arrowRight" size={12} /></span>
                <b>Quiz {track ? track.title : 'this track'}</b>
              </a>
            )}
          </nav>
        </article>

        <aside className="concept-rail" aria-label="Lesson tools and roadmap">
          <div className="glass concept-rail-card">
            <h4>Practice &amp; Tools</h4>
            <div className="concept-rail-actions">
              <a className="btn btn-primary" href={studioHref}><Icon name="play" size={12} /> Open Studio Tutor</a>
              <a className="btn" href={BASE_NOSLASH + '/quiz?concept=' + c.id}><Icon name="learn" size={14} /> Quiz This Concept</a>
              <a className="btn" href={BASE_NOSLASH + '/tools'}><Icon name="calc" size={14} /> Open Calculators</a>
            </div>
          </div>

          {hwItems.length > 0 && (
            <div className="glass concept-rail-card">
              <h4>Hardware in This Lesson</h4>
              <div className="concept-hw-list">
                {hwItems.map(({ c: part, svg }) => (
                  <a key={part.slug} className="concept-hw-row" href={BASE_NOSLASH + '/c/' + part.slug}>
                    <HtmlMarkup className="concept-hw-thumb" html={svg} />
                    <div className="concept-hw-info">
                      <b>{part.name}</b>
                      <span><i style={{ background: catMeta(part.cat).color }} />{part.cat}</span>
                    </div>
                    <Icon name="chevronRight" size={13} />
                  </a>
                ))}
              </div>
            </div>
          )}

          {siblings.length > 0 && (
            <div className="glass concept-rail-card">
              <h4>{track ? track.title : 'Track'} Roadmap</h4>
              <div className="concept-roadmap">
                {siblings.map((sib, i) => {
                  const cur = sib.id === c.id;
                  const sDone = !!doneMap[sib.id];
                  return (
                    <a key={sib.id} href={BASE_NOSLASH + '/concepts/' + sib.id} className={'concept-road-item' + (cur ? ' active' : '') + (sDone ? ' done' : '')}>
                      <span className="road-dot mono">{sDone ? <Icon name="check" size={11} /> : i + 1}</span>
                      <span>{sib.title}</span>
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function QuizView({ params }: { params: Record<string, string | undefined> }) {
  const learn = requireLearn();
  const baseSeed = params.seed || 'schemarick-1';
  const initN = Math.max(1, Math.min(12, parseInt(params.n || '5', 10) || 5));
  const [qCount, setQCount] = useState(initN);
  const [attempt, setAttempt] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [copied, setCopied] = useState(false);

  const seed = attempt === 0 ? baseSeed : baseSeed + '-' + attempt;
  const quiz = useMemo(
    () => learn.generateQuiz({ seed, conceptId: params.concept || '', trackId: params.track || '', n: qCount }),
    [learn, seed, params.concept, params.track, qCount]
  );
  const qs = quiz.questions;
  const answeredCount = Object.keys(answers).length;
  const score = qs.reduce((acc, q, i) => acc + (answers[i] === q.answerIndex ? 1 : 0), 0);
  const complete = qs.length > 0 && answeredCount >= qs.length;

  useEffect(() => { setAnswers({}); }, [params.concept, params.track, qCount]);
  useEffect(() => {
    if (!complete) return;
    const byConcept: Record<string, boolean> = {};
    qs.forEach((q, qi) => { byConcept[q.conceptId] = byConcept[q.conceptId] !== false && answers[qi] === q.answerIndex; });
    Object.keys(byConcept).forEach((id) => { if (byConcept[id]) markDone(id); });
  }, [complete, qs, answers]);

  const scopeConcept = params.concept ? learn.byId(params.concept) : null;
  const scopeTrack = params.track ? learn.TRACKS.find((t) => t.id === params.track) : null;
  const scopeTitle = scopeConcept ? scopeConcept.title : scopeTrack ? scopeTrack.title + ' Track' : 'Full Electronics Curriculum';

  const copyShareUrl = () => {
    const sp = new URLSearchParams();
    sp.set('seed', seed);
    sp.set('n', String(qCount));
    if (params.concept) sp.set('concept', params.concept);
    if (params.track) sp.set('track', params.track);
    const url = window.location.origin + BASE_NOSLASH + '/quiz?' + sp.toString();
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }, () => {});
    }
  };

  return (
    <div className="view learn-view quiz-view">
      <nav className="prod-crumb small muted" aria-label="Breadcrumb">
        <a href={BASE_NOSLASH + '/learn'}>Learn</a>
        <Icon name="chevronRight" size={12} />
        <span className="crumb-cur">Quiz · {scopeTitle}</span>
      </nav>

      <section className="glass quiz-hero">
        <div className="quiz-hero-top">
          <div>
            <div className="calc-kicker"><Icon name="learn" size={13} /> Formula-Computed Quiz</div>
            <h1>{scopeTitle}</h1>
            <p className="small muted" style={{ margin: '4px 0 0' }}>
              Deterministic seed <code className="mono">{seed}</code> — answers are computed live with the real electronics formulas.
            </p>
          </div>
          <div className="quiz-hero-controls">
            <div className="calc-filter-bar" role="group" aria-label="Number of questions" style={{ margin: 0 }}>
              {[3, 5, 8, 12].map((num) => (
                <button key={num} type="button" className={qCount === num ? 'on' : ''} onClick={() => { setQCount(num); setAnswers({}); }}>{num} Q</button>
              ))}
            </div>
            <button type="button" className="btn btn-sm" onClick={copyShareUrl}>
              <Icon name={copied ? 'check' : 'share'} size={12} /> {copied ? 'Link Copied' : 'Share Seed'}
            </button>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => { setAttempt((a) => a + 1); setAnswers({}); }}>
              <Icon name="reset" size={12} /> New Seed
            </button>
          </div>
        </div>

        <div className="quiz-progress-row">
          <div className="quiz-segs" aria-label="Quiz progress">
            {qs.map((q, qi) => {
              const ans = answers[qi];
              const cls = ans == null ? '' : ans === q.answerIndex ? 'ok' : 'bad';
              return <span key={q.id} className={'quiz-seg ' + cls} />;
            })}
          </div>
          <span className="quiz-score-lbl mono">
            {answeredCount}/{qs.length} answered · <b>{score}</b> correct
          </span>
        </div>
      </section>

      <div className="quiz-list">
        {qs.map((q, qi) => {
          const pickedIdx = answers[qi];
          const revealed = pickedIdx != null;
          const isRight = pickedIdx === q.answerIndex;
          return (
            <section key={q.id} className={'glass quiz-card' + (revealed ? (isRight ? ' ok' : ' bad') : '')} aria-label={'Question ' + (qi + 1)}>
              <div className="quiz-card-head">
                <span className="quiz-q-badge mono">Q{qi + 1} / {qs.length}</span>
                <span className="quiz-q-concept">{q.conceptTitle}</span>
                <a className="quiz-q-review small" href={BASE_NOSLASH + '/concepts/' + q.conceptId}>Review lesson <Icon name="arrowRight" size={11} /></a>
              </div>
              <p className="quiz-prompt">{q.prompt}</p>
              <div className="quiz-choices">
                {q.choices.map((choice, ci) => {
                  const picked = pickedIdx === ci;
                  const isAnswer = ci === q.answerIndex;
                  let cls = 'quiz-choice';
                  if (revealed && isAnswer) cls += ' correct';
                  else if (revealed && picked) cls += ' wrong';
                  return (
                    <button key={ci} type="button" className={cls} disabled={revealed} aria-pressed={picked}
                      aria-label={choice + (revealed && isAnswer ? ' (correct answer)' : revealed && picked ? ' (your answer)' : '')}
                      onClick={() => setAnswers((a) => Object.assign({}, a, { [qi]: ci }))}>
                      <span className="quiz-letter mono">{String.fromCharCode(65 + ci)}</span>
                      <span className="quiz-choice-txt mono">{choice}</span>
                      {revealed && isAnswer && <Icon name="check" size={14} className="quiz-mark" />}
                      {revealed && picked && !isAnswer && <Icon name="x" size={14} className="quiz-mark" />}
                    </button>
                  );
                })}
              </div>
              {revealed && (
                <div className={'quiz-explain ' + (isRight ? 'ok' : 'bad')} aria-live="polite">
                  <Icon name={isRight ? 'check' : 'alert'} size={14} />
                  <div>
                    <b>{isRight ? 'Correct.' : 'Not quite — answer is ' + q.choices[q.answerIndex] + '.'}</b> {q.explain}
                  </div>
                </div>
              )}
            </section>
          );
        })}
      </div>

      {complete && (
        <section className="glass quiz-summary" aria-live="polite">
          <ProgressRing done={score} total={qs.length} />
          <div className="quiz-summary-body">
            <h3>{score === qs.length ? 'Perfect Score!' : score >= Math.ceil(qs.length * 0.7) ? 'Strong Work!' : 'Good Practice Run'}</h3>
            <p className="small muted">
              You scored <b>{score} / {qs.length}</b> ({Math.round((score / qs.length) * 100)}%). Concepts you answered fully correctly have been marked Mastered on your Learn dashboard.
            </p>
          </div>
          <div className="quiz-summary-actions">
            <button type="button" className="btn btn-primary" onClick={() => { setAttempt((a) => a + 1); setAnswers({}); }}>
              <Icon name="reset" size={13} /> Try Next Seed
            </button>
            <a className="btn" href={BASE_NOSLASH + '/learn'}>Back to Learn</a>
          </div>
        </section>
      )}
    </div>
  );
}

export default function Learn({ parts, params }: { parts: string[]; params: Record<string, string | undefined> }) {
  if (!LEARN) return <div className="view"><h2>Learn is unavailable</h2><p className="muted">The lesson data failed to load.</p></div>;
  if (parts[0] === 'quiz') return <QuizView params={params} />;
  if (parts[1]) return <ConceptDetail id={parts[1]} />;
  if (parts[0] === 'concepts') return <ConceptsIndex />;
  return <LearnHome />;
}
