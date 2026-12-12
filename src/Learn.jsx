import React, { useMemo, useState } from 'react';
import '../learn.js';

const BASE_NOSLASH = (import.meta.env.BASE_URL || '/').replace(/\/$/, '');
const LEARN = (typeof window !== 'undefined' && window.SCHEMARICK_LEARN) || null;

function mdLite(text) {
  return String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <b key={i}>{part.slice(2, -2)}</b>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>;
    return <span key={i}>{part}</span>;
  });
}

function loadProgress() {
  try { const p = JSON.parse(window.localStorage.getItem('schemarick:learn:v1') || '{}'); return p && p.done ? p.done : {}; }
  catch (e) { return {}; }
}
function markDone(conceptId) {
  try {
    const p = JSON.parse(window.localStorage.getItem('schemarick:learn:v1') || '{}');
    p.done = p.done || {};
    p.done[conceptId] = true;
    window.localStorage.setItem('schemarick:learn:v1', JSON.stringify(p));
  } catch (e) {}
}

function ConceptCard({ c, done }) {
  return (
    <a className="glass" href={BASE_NOSLASH + '/concepts/' + c.id} style={{ display: 'block', padding: 16, textDecoration: 'none' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
        <b style={{ fontSize: 16 }}>{c.title}</b>
        {done && <span className="chip green" aria-label="completed">✓ done</span>}
      </div>
      <p className="small muted" style={{ margin: '6px 0 0' }}>{c.blurb}</p>
    </a>
  );
}

function LearnHome() {
  const done = loadProgress();
  return (
    <div className="view">
      <div className="sec-head" style={{ marginTop: 0 }}><h2>Learn electronics</h2><span className="sub">12 concepts · 3 tracks · quizzes computed from the real formulas</span></div>
      <p className="muted" style={{ maxWidth: 720 }}>Short, honest lessons mapped to the simulators and calculators already in Schemarick. Each concept ends with hands-on steps in the Circuit Studio and a deterministic quiz — same seed, same questions, anywhere.</p>
      {LEARN.TRACKS.map((tr) => (
        <section key={tr.id} style={{ marginTop: 22 }}>
          <h3 style={{ margin: '0 0 2px' }}>{tr.title}</h3>
          <p className="small muted" style={{ marginTop: 0 }}>{tr.blurb}</p>
          <div className="card-grid">
            {tr.conceptIds.map((cid) => { const c = LEARN.byId(cid); return c ? <ConceptCard key={cid} c={c} done={!!done[cid]} /> : null; })}
          </div>
          <p style={{ marginTop: 10 }}><a className="btn btn-sm" href={BASE_NOSLASH + '/quiz?track=' + tr.id}>Quiz this track</a></p>
        </section>
      ))}
    </div>
  );
}

function ConceptsIndex() {
  const [track, setTrack] = useState('');
  const done = loadProgress();
  const list = LEARN.CONCEPTS.filter((c) => !track || c.track === track);
  return (
    <div className="view">
      <div className="sec-head" style={{ marginTop: 0 }}><h2>Concepts</h2><span className="sub">all 12, flat</span></div>
      <div className="segmented" role="group" aria-label="Filter by track" style={{ marginBottom: 14, display: 'inline-flex' }}>
        <button aria-pressed={track === ''} className={track === '' ? 'active' : ''} onClick={() => setTrack('')}>All tracks</button>
        {LEARN.TRACKS.map((tr) => <button key={tr.id} aria-pressed={track === tr.id} className={track === tr.id ? 'active' : ''} onClick={() => setTrack(tr.id)}>{tr.title}</button>)}
      </div>
      <div className="card-grid">
        {list.map((c) => <ConceptCard key={c.id} c={c} done={!!done[c.id]} />)}
      </div>
    </div>
  );
}

function ConceptDetail({ id }) {
  const c = LEARN.byId(id);
  if (!c) return <div className="view"><h2>Concept not found</h2><p className="muted">“{id}” isn’t one of the 12 lessons.</p><a className="btn" href={BASE_NOSLASH + '/learn'}>Back to Learn</a></div>;
  const track = LEARN.TRACKS.find((t) => t.id === c.track);
  const siblings = track ? track.conceptIds.map((x) => LEARN.byId(x)).filter(Boolean) : [];
  const ix = siblings.findIndex((x) => x.id === c.id);
  const prev = ix > 0 ? siblings[ix - 1] : null;
  const next = ix >= 0 && ix < siblings.length - 1 ? siblings[ix + 1] : null;
  return (
    <div className="view">
      <p className="small muted" style={{ marginTop: 0 }}><a href={BASE_NOSLASH + '/learn'}>Learn</a> · {track ? track.title : ''}</p>
      <h2 style={{ marginTop: 0 }}>{c.title}</h2>
      <p className="muted" style={{ maxWidth: 720 }}>{c.blurb}</p>
      <div style={{ maxWidth: 720 }}>
        {c.body.map((para, i) => <p key={i}>{mdLite(para)}</p>)}
      </div>
      <div className="glass calc" style={{ maxWidth: 720 }}>
        <div className="formula">{c.formula}</div>
      </div>
      {c.steps && c.steps.length > 0 && (
        <section style={{ maxWidth: 720 }}>
          <h3>Try it in the Studio</h3>
          <ol>{c.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
        </section>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
        {c.preset && <a className="btn btn-primary" href={BASE_NOSLASH + '/studio?preset=' + c.preset + '&tutor=1&concept=' + c.id}>Open in Studio with tutor →</a>}
        {!c.preset && <a className="btn btn-primary" href={BASE_NOSLASH + '/studio?tutor=1&concept=' + c.id}>Open Studio with tutor →</a>}
        <a className="btn" href={BASE_NOSLASH + '/quiz?concept=' + c.id}>Quiz this concept</a>
        <a className="btn" href={BASE_NOSLASH + '/tools'}>Open calculators</a>
      </div>
      <p style={{ marginTop: 10 }}>
        {c.slugs.map((slug) => <a key={slug} className="chip blue" href={BASE_NOSLASH + '/c/' + slug} style={{ marginRight: 6 }}>{slug}</a>)}
      </p>
      <nav aria-label="Concept navigation" style={{ display: 'flex', gap: 8, marginTop: 18 }}>
        {prev && <a className="btn btn-sm" href={BASE_NOSLASH + '/concepts/' + prev.id}>← {prev.title}</a>}
        {next && <a className="btn btn-sm" href={BASE_NOSLASH + '/concepts/' + next.id}>{next.title} →</a>}
      </nav>
    </div>
  );
}

function QuizView({ params }) {
  const baseSeed = params.seed || 'schemarick-1';
  const n = Math.max(1, Math.min(12, parseInt(params.n || '5', 10) || 5));
  const [attempt, setAttempt] = useState(0);
  const [answers, setAnswers] = useState({});
  const seed = attempt === 0 ? baseSeed : baseSeed + '-' + attempt;
  const quiz = useMemo(() => LEARN.generateQuiz({ seed, conceptId: params.concept || '', trackId: params.track || '', n }), [seed, params.concept, params.track, n]);
  const qs = quiz.questions;
  const answeredCount = Object.keys(answers).length;
  const score = qs.reduce((acc, q, i) => acc + (answers[i] === q.answerIndex ? 1 : 0), 0);
  const complete = qs.length > 0 && answeredCount >= qs.length;
  if (complete) {
    const seen = {};
    qs.forEach((q) => { if (!seen[q.conceptId]) { seen[q.conceptId] = true; markDone(q.conceptId); } });
  }
  return (
    <div className="view">
      <div className="sec-head" style={{ marginTop: 0 }}>
        <h2>Quiz</h2>
        <span className="sub">seed “{seed}” · {qs.length} questions · {answeredCount > 0 ? score + ' correct so far' : 'pick an answer to check it'}</span>
      </div>
      <p className="muted" style={{ maxWidth: 720 }}>Every answer is recomputed with the same formulas as the Tools calculators. The seed makes the quiz shareable: anyone opening this link gets identical questions.</p>
      {qs.map((q, qi) => (
        <section key={q.id} className="glass" style={{ padding: 16, marginBottom: 12, maxWidth: 760 }} aria-label={'Question ' + (qi + 1)}>
          <p className="small muted" style={{ marginTop: 0 }}>Q{qi + 1} · {q.conceptTitle} · <a href={BASE_NOSLASH + '/concepts/' + q.conceptId}>review the concept</a></p>
          <p style={{ fontWeight: 600 }}>{q.prompt}</p>
          <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))' }}>
            {q.choices.map((choice, ci) => {
              const picked = answers[qi] === ci;
              const isAnswer = ci === q.answerIndex;
              const revealed = answers[qi] != null;
              const style = revealed && isAnswer ? { borderColor: 'var(--green)', background: 'rgba(48,209,88,.14)' } : revealed && picked ? { borderColor: 'var(--red)', background: 'rgba(255,69,58,.12)' } : undefined;
              return (
                <button key={ci} className="btn" style={style} disabled={revealed} aria-pressed={picked} aria-label={choice + (revealed && isAnswer ? ' (correct answer)' : revealed && picked ? ' (your answer)' : '')} onClick={() => setAnswers((a) => Object.assign({}, a, { [qi]: ci }))}>
                  {choice}{revealed && isAnswer ? ' ✓' : ''}
                </button>
              );
            })}
          </div>
          <p className="small" style={{ marginBottom: 0 }} aria-live="polite">{answers[qi] != null ? (answers[qi] === q.answerIndex ? '✓ Correct. ' : '✗ Not quite — correct is ' + q.choices[q.answerIndex] + '. ') + q.explain : ''}</p>
        </section>
      ))}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button className="btn btn-primary" onClick={() => { setAttempt((a) => a + 1); setAnswers({}); }}>New quiz (next seed)</button>
        <a className="btn" href={BASE_NOSLASH + '/learn'}>Back to Learn</a>
        {complete && <span aria-live="polite"><b>{score}/{qs.length}</b> — {score === qs.length ? 'perfect. The concepts are marked done on the Learn page.' : 'review the misses above, then try the next seed.'}</span>}
      </div>
    </div>
  );
}

export default function Learn({ parts, params }) {
  if (!LEARN) return <div className="view"><h2>Learn is unavailable</h2><p className="muted">The lesson data failed to load.</p></div>;
  if (parts[0] === 'quiz') return <QuizView params={params} />;
  if (parts[1]) return <ConceptDetail id={parts[1]} />;
  if (parts[0] === 'concepts') return <ConceptsIndex />;
  return <LearnHome />;
}
