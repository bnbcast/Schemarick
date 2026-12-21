'use strict';
import LEARN from '../src/core/learn.ts';
import type { SmokeContext } from './smoke-context.ts';
export default function runLearnTests({ t, assert, D, cat }: SmokeContext) {
/* --- Learn layer (learn.js) --- */

t('learn: 12 concepts partition 3 tracks exactly once', () => {
  assert.equal(LEARN.CONCEPTS.length, 12);
  assert.equal(LEARN.TRACKS.length, 3);
  const seen = [];
  LEARN.TRACKS.forEach((tr) => tr.conceptIds.forEach((cid) => seen.push(cid)));
  assert.equal(new Set(seen).size, 12);
  LEARN.CONCEPTS.forEach((c) => assert.ok(seen.includes(c.id), c.id));
});
t('learn: concept slugs and presets resolve in catalog', () => {
  const slugs = new Set(cat.map((c) => c.slug));
  const presetIds = new Set(D.PRESETS.map((p) => p.id));
  LEARN.CONCEPTS.forEach((c) => {
    c.slugs.forEach((s) => assert.ok(slugs.has(s), c.id + ' slug ' + s));
    if (c.preset) assert.ok(presetIds.has(c.preset), c.id + ' preset ' + c.preset);
    assert.ok(c.body && c.body.length >= 1 && c.steps && c.steps.length >= 1, c.id + ' content');
  });
});
t('learn quiz: deterministic per seed, seed-sensitive', () => {
  const a = LEARN.generateQuiz({ seed: 'demo', n: 5 });
  const b = LEARN.generateQuiz({ seed: 'demo', n: 5 });
  assert.deepEqual(a, b);
  const c = LEARN.generateQuiz({ seed: 'demo-2', n: 5 });
  assert.notDeepEqual(a.questions.map((q) => q.prompt), c.questions.map((q) => q.prompt));
});
t('learn tutor checks: aligned with steps, endpoints resolve in preset', () => {
  const catBySlug = new Map(cat.map((c) => [c.slug, c]));
  LEARN.CONCEPTS.forEach((c) => {
    assert.ok(Array.isArray(c.checks), c.id + ' checks array');
    assert.equal(c.checks.length, c.steps.length, c.id + ' checks/steps aligned');
    const preset = D.PRESETS.find((p) => p.id === c.preset);
    assert.ok(preset, c.id + ' preset exists');
    const buildByK = {};
    preset.build.forEach((b) => { buildByK[b.k] = b; });
    const flat = [];
    c.checks.forEach((ch) => { (Array.isArray(ch) ? ch : (ch ? [ch] : [])).forEach((x) => flat.push(x)); });
    flat.forEach((x) => {
      if (x.type === 'wire') {
        [x.a, x.b].forEach((ep) => {
          const ix = ep.indexOf(':'); const k = ep.slice(0, ix), pin = ep.slice(ix + 1);
          assert.ok(buildByK[k], c.id + ' wire part ' + k + ' in preset ' + c.preset);
          const def = catBySlug.get(buildByK[k].slug);
          assert.ok((def.pins || []).some((p) => p.id === pin), c.id + ' pin ' + ep + ' exists on ' + buildByK[k].slug);
        });
      } else if (x.type === 'param') {
        assert.ok(buildByK[x.part], c.id + ' param part ' + x.part);
        const def = catBySlug.get(buildByK[x.part].slug);
        const ctlIds = (def.sim.controls || []).map((cc) => cc.id);
        assert.ok(ctlIds.includes(x.id), c.id + ' param ' + x.part + '.' + x.id + ' is a control of ' + def.slug);
      } else {
        assert.equal(x.type, 'running', c.id + ' unknown check type ' + x.type);
      }
    });
  });
});
t('learn quiz: every question has 4 unique choices and a valid answer', () => {
  ['voltage-current', 'ohms-law', 'voltage-divider', 'led-current-limiting', 'resistor-bands', 'rc-time-constant', 'capacitor-energy', 'timer-555', 'analog-adc', 'ldr-thermistor-sensing', 'pwm-actuation', 'ultrasonic-timing'].forEach((cid) => {
    const quiz = LEARN.generateQuiz({ seed: 'schemarick-1', conceptId: cid, n: 3 });
    assert.equal(quiz.questions.length, 3, cid);
    quiz.questions.forEach((q) => {
      assert.equal(q.choices.length, 4, cid + ' choices');
      assert.equal(new Set(q.choices).size, 4, cid + ' unique: ' + q.choices.join('|'));
      assert.ok(q.answerIndex >= 0 && q.answerIndex < 4, cid + ' answerIndex');
      assert.ok(q.prompt.length > 0 && q.explain.length > 0, cid + ' text');
    });
  });
  const trackQuiz = LEARN.generateQuiz({ seed: 't1', trackId: 'foundations', n: 12 });
  assert.equal(trackQuiz.questions.length, 12);
  trackQuiz.questions.forEach((q) => assert.ok(LEARN.byId(q.conceptId).track === 'foundations'));
});

};
