import test from 'node:test';
import assert from 'node:assert/strict';
import { defineMessages, interpolateMessage, createTranslator, STUDIO_MESSAGES } from '../src/studio/i18n-messages.ts';
import {
  formatUiNumber,
  formatUiDateTime,
  formatUiRelativeTime,
  formatEdaNumber,
  parseEdaNumber,
  parseLocalizedNumber,
  localeDecimalSeparator,
  localeDirection,
  isRtlLocale,
  bidiIsolate
} from '../src/studio/i18n-format.ts';

test('message catalog keeps literal keys and interpolates variables', () => {
  const catalog = defineMessages({ greeting: 'Hello {name}', plain: 'Plain' });
  assert.equal(interpolateMessage(catalog.greeting, { name: 'Ada' }), 'Hello Ada');
  assert.equal(interpolateMessage(catalog.greeting, { name: 42 }), 'Hello 42');
  /* Missing variables stay visible instead of rendering "undefined". */
  assert.equal(interpolateMessage(catalog.greeting, {}), 'Hello {name}');
  assert.equal(interpolateMessage(catalog.plain), 'Plain');
  assert.equal(STUDIO_MESSAGES['common.copied'], 'Copied to clipboard');
});

test('translator falls back to English and reports missing keys', () => {
  const missing: string[] = [];
  const translator = createTranslator(defineMessages({ hello: 'Hello', bye: 'Bye' }), {
    locale: 'de',
    fallback: { welcome: 'Welcome' },
    onMissing: (key) => missing.push(key)
  });
  assert.equal(translator.t('hello'), 'Hello');
  assert.equal(translator.t('welcome' as 'hello'), 'Welcome');
  assert.equal(translator.t('nope' as 'hello'), 'nope');
  assert.deepEqual(missing, ['nope']);
  assert.equal(translator.has('hello'), true);
  assert.equal(translator.has('nope'), false);
});

test('plural lookup selects locale categories', () => {
  const catalog = defineMessages({
    'items.one': '{count} item',
    'items.other': '{count} items',
    'files.zero': 'no files',
    'files.one': 'one file',
    'files.two': 'two files',
    'files.few': '{count} files',
    'files.many': '{count} files',
    'files.other': '{count} files'
  });
  const en = createTranslator(catalog, { locale: 'en' });
  assert.equal(en.tn('items', 1), '1 item');
  assert.equal(en.tn('items', 3), '3 items');
  const ar = createTranslator(catalog, { locale: 'ar' });
  assert.equal(ar.tn('files', 0), 'no files');
  assert.equal(ar.tn('files', 2), 'two files');
  assert.equal(ar.tn('files', 5), '5 files');
  /* No plural key: the base key is returned rather than throwing. */
  const bare = createTranslator(defineMessages({ title: 'Title' }), { locale: 'en' });
  assert.equal(bare.tn('title', 2), 'Title');
});

test('UI numbers and dates are locale-aware', () => {
  assert.equal(formatUiNumber('de-DE', 1234.5), '1.234,5');
  assert.equal(formatUiNumber('en-US', 1234.5), '1,234.5');
  assert.equal(formatUiNumber('en-US', Number.NaN), '—');
  assert.equal(
    formatUiDateTime('en-US', Date.UTC(2026, 0, 15), { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }),
    '01/15/2026'
  );
  assert.equal(formatUiDateTime('en-US', Number.NaN), '—');
  assert.equal(formatUiRelativeTime('en', -3, 'minute'), '3 minutes ago');
});

test('EDA file numbers stay ASCII with a dot decimal, never localized', () => {
  assert.equal(formatEdaNumber(1234.5), '1234.5');
  assert.equal(formatEdaNumber(1e-7), '0.0000001');
  assert.equal(formatEdaNumber(1e21), '1000000000000000000000');
  assert.equal(formatEdaNumber(-0), '0');
  assert.equal(formatEdaNumber(Number.POSITIVE_INFINITY), '0');
  assert.equal(formatEdaNumber(1.25, { precision: 1 }), '1.3');
  assert.equal(formatEdaNumber(1.2, { precision: 2, trimZeros: false }), '1.20');
  for (const locale of ['de-DE', 'ar-EG', 'fr-FR']) {
    const text = formatEdaNumber(1234.5);
    assert.equal(text, '1234.5', locale);
    assert.equal(parseEdaNumber(text), 1234.5, locale);
  }
});

test('strict EDA parsing rejects localized or malformed numbers', () => {
  assert.equal(parseEdaNumber('1.5'), 1.5);
  assert.equal(parseEdaNumber('-2e-3'), -0.002);
  assert.equal(parseEdaNumber(' 42 '), 42);
  assert.equal(parseEdaNumber('1,5'), null);
  assert.equal(parseEdaNumber('1 000'), null);
  assert.equal(parseEdaNumber('1.2.3'), null);
  assert.equal(parseEdaNumber('Infinity'), null);
  assert.equal(parseEdaNumber(''), null);
});

test('localized fields parse back to numbers while EDA stays strict', () => {
  assert.equal(parseLocalizedNumber('de-DE', '1.234,5'), 1234.5);
  assert.equal(parseLocalizedNumber('en-US', '1,234.5'), 1234.5);
  assert.equal(parseLocalizedNumber('de-DE', '-5,25'), -5.25);
  assert.equal(parseLocalizedNumber('de-DE', 'abc'), null);
  assert.equal(localeDecimalSeparator('de-DE'), ',');
  assert.equal(localeDecimalSeparator('en-US'), '.');
});

test('RTL readiness and bidi isolation for mixed-direction names', () => {
  assert.equal(localeDirection('en-US'), 'ltr');
  assert.equal(localeDirection('de'), 'ltr');
  assert.equal(localeDirection('ar'), 'rtl');
  assert.equal(localeDirection('he-IL'), 'rtl');
  assert.equal(localeDirection('fa-IR'), 'rtl');
  assert.equal(localeDirection('ur-PK'), 'rtl');
  assert.equal(localeDirection('ckb'), 'rtl');
  assert.equal(localeDirection('ja-JP'), 'ltr');
  assert.equal(isRtlLocale('ar-EG'), true);
  assert.equal(isRtlLocale('en-GB'), false);
  const auto = bidiIsolate('R4 10kΩ');
  assert.ok(auto.startsWith('\u2068') && auto.endsWith('\u2069'));
  assert.ok(bidiIsolate('abc', 'ltr').startsWith('\u2066'));
  assert.ok(bidiIsolate('abc', 'rtl').startsWith('\u2067'));
});
