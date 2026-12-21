import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDatasheetCardModel } from '../src/app/datasheet-card-model.ts';
import { setCaughtErrorSink } from '../src/studio/error-reporting.ts';

test('0825: missing datasheet URL falls back to lookup while keeping cached specs', () => {
  const model = resolveDatasheetCardModel({
    href: 'https://www.alldatasheet.com/view.jsp?Searchword=LM7805',
    status: 'none',
    specs: [['Package', 'TO-220'], ['Vout', '5 V']]
  });
  assert.equal(model.host, 'alldatasheet.com');
  assert.equal(model.isSearch, true);
  assert.equal(model.statusLabel, 'Datasheet Lookup');
  assert.equal(model.statusColor, 'var(--orange)');
  assert.equal(model.isOffline, true);
  assert.equal(model.showUnavailable, true);
  assert.equal(model.showBlocked, false);
  assert.equal(model.showPreviewToggle, false);
  assert.equal(model.cachedSpecCount, 2);
  assert.equal(model.hasCachedSpecs, true);
  assert.equal(model.offlineReason, 'No datasheet link is available');
});

test('0825: dead stored PDF link is reported as offline instead of a broken preview', () => {
  const model = resolveDatasheetCardModel({
    href: 'https://vendor.example/old.pdf',
    previewUrl: 'https://vendor.example/old.pdf',
    status: 'dead',
    ds: { url: 'https://vendor.example/old.pdf', label: 'Vendor PDF' },
    specs: [['Pins', '8']]
  });
  assert.equal(model.host, 'vendor.example');
  assert.equal(model.isSearch, false);
  assert.equal(model.statusLabel, 'Link Unreachable');
  assert.equal(model.isOffline, true);
  assert.equal(model.showUnavailable, true);
  assert.equal(model.hasCachedSpecs, true);
  assert.equal(model.offlineReason, 'The stored PDF link is unreachable');
});

test('0825: direct PDF keeps preview + verified label; blocked publishers get the right label', () => {
  const pdf = resolveDatasheetCardModel({
    href: 'https://vendor.example/ds.pdf',
    previewUrl: 'https://vendor.example/ds.pdf',
    status: 'pdf',
    ds: { url: 'https://vendor.example/ds.pdf', verified: '2026-01-02' }
  });
  assert.equal(pdf.statusLabel, 'Direct PDF');
  assert.equal(pdf.statusColor, 'var(--green)');
  assert.equal(pdf.verifiedTxt, 'Verified 2026-01-02');
  assert.equal(pdf.showPreviewToggle, true);
  assert.equal(pdf.isOffline, false);

  const pdfNoUrl = resolveDatasheetCardModel({ href: 'https://vendor.example/ds.pdf', status: 'pdf' });
  assert.equal(pdfNoUrl.showPreviewToggle, false);
  assert.equal(pdfNoUrl.isOffline, true);
  assert.equal(pdfNoUrl.offlineReason, 'No datasheet URL is stored for this part');

  const blocked = resolveDatasheetCardModel({ href: 'https://vendor.example/page', status: 'blocked' });
  assert.equal(blocked.statusLabel, 'Publisher Page');
  assert.equal(blocked.showBlocked, true);
  assert.equal(blocked.isOffline, false);
  const blockedSearch = resolveDatasheetCardModel({ href: 'https://octopart.com/search?q=x', status: 'blocked' });
  assert.equal(blockedSearch.statusLabel, 'Datasheet Directory');
});

test('0825: an unparseable href degrades to an empty host without throwing', () => {
  const seen: string[] = [];
  setCaughtErrorSink((scope) => { seen.push(scope); });
  try {
    const model = resolveDatasheetCardModel({ href: 'not a url', status: 'none' });
    assert.equal(model.host, '');
    assert.equal(model.isSearch, false);
  } finally {
    setCaughtErrorSink(null);
  }
  assert.deepEqual(seen, ['app-datasheet-card']);
});
