'use strict';
import type { SmokeContext } from './smoke-context.ts';
export default function runCatalogTests({ t, assert, D }: SmokeContext) {
/* --- Catalog scale & integrity (objective: >= 10000 components, unique slugs) --- */
const cat = D.generateCatalog();
t('catalog >= 10000 entries', () => assert.ok(cat.length >= 10000, 'got ' + cat.length));
t('all slugs unique', () => assert.equal(new Set(cat.map(c => c.slug)).size, cat.length));
t('all slugs well-formed', () => cat.forEach(c => assert.match(c.slug, /^[a-z0-9]+(-[a-z0-9]+)*$/, c.slug)));
t('deterministic regeneration', () => assert.deepEqual(D.generateCatalog().map(c => c.slug), cat.map(c => c.slug)));
t('every entry has name/cat/pins/datasheet', () => cat.forEach(c => {
  assert.ok(c.name && c.cat, c.slug);
  assert.ok(Array.isArray(c.pins) && c.pins.length >= 2, c.slug + ' pins');
  assert.ok(c.datasheet && /^https:\/\//.test(c.datasheet.url), c.slug + ' datasheet');
}));
t('core articles >= 40 with deep fields', () => {
  assert.ok(D.CORE.length >= 40, 'core=' + D.CORE.length);
  D.CORE.forEach(c => {
    assert.ok(c.lead && c.how, c.slug + ' lead/how');
    assert.ok(c.specs.length >= 3, c.slug + ' specs');
    assert.ok(c.sim && c.sim.behavior, c.slug + ' sim behavior');
  });
});
t('family counts per category sane', () => {
  const counts = {};
  cat.forEach(c => counts[c.cat] = (counts[c.cat] || 0) + 1);
  D.CATEGORIES.forEach(k => assert.ok(counts[k] > 0, k));
  console.log('      counts:', counts);
});

  return cat;
};
