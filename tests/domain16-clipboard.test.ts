/* 0795: clipboard helper degrades gracefully when the Clipboard API is restricted. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyTextToClipboard } from '../src/shared.ts';

interface FakeTextarea {
  value: string;
  style: Record<string, string>;
  removed: boolean;
  selected: boolean;
  setAttribute(name: string, value: string): void;
  select(): void;
  focus(): void;
  setSelectionRange(start: number, end: number): void;
  remove(): void;
}

function fakeDoc(execResult: boolean | Error): { doc: Document; lastTextarea: () => FakeTextarea } {
  let last: FakeTextarea | null = null;
  const doc = {
    body: { appendChild: () => undefined },
    createElement: () => {
      const ta: FakeTextarea = {
        value: '', style: {}, removed: false, selected: false,
        setAttribute: () => undefined,
        select: () => { ta.selected = true; },
        focus: () => undefined,
        setSelectionRange: () => undefined,
        remove: () => { ta.removed = true; }
      };
      last = ta;
      return ta;
    },
    execCommand: (cmd: string) => {
      assert.equal(cmd, 'copy');
      if (execResult instanceof Error) throw execResult;
      return execResult;
    }
  };
  return { doc: doc as unknown as Document, lastTextarea: () => last as FakeTextarea };
}

function fakeNav(writeText: ((text: string) => Promise<void>) | null): Navigator {
  return (writeText ? { clipboard: { writeText } } : {}) as unknown as Navigator;
}

test('0795: uses the async Clipboard API when available', async () => {
  const writes: string[] = [];
  const result = await copyTextToClipboard('pin U1:VCC', { nav: fakeNav(async (text) => { writes.push(text); }), doc: null });
  assert.deepEqual(result, { ok: true, method: 'clipboard', text: 'pin U1:VCC' });
  assert.deepEqual(writes, ['pin U1:VCC']);
});

test('0795: falls back to execCommand when the Clipboard API rejects', async () => {
  const { doc, lastTextarea } = fakeDoc(true);
  const result = await copyTextToClipboard('R4 10k', { nav: fakeNav(async () => { throw new Error('NotAllowedError'); }), doc });
  assert.equal(result.ok, true);
  assert.equal(result.method, 'execCommand');
  assert.equal(lastTextarea().value, 'R4 10k');
  assert.equal(lastTextarea().removed, true);
});

test('0795: a throwing execCommand degrades to a manual copy', async () => {
  const { doc, lastTextarea } = fakeDoc(new Error('denied'));
  const result = await copyTextToClipboard('https://example.test/studio?s=abc', { nav: fakeNav(async () => { throw new Error('blocked'); }), doc });
  assert.equal(result.ok, false);
  assert.equal(result.method, 'manual');
  assert.equal(result.text, 'https://example.test/studio?s=abc');
  assert.equal(lastTextarea().selected, true, 'text stays selected for the user to copy');
});

test('0795: works without any clipboard surface at all', async () => {
  const result = await copyTextToClipboard('C3', { nav: fakeNav(null), doc: null });
  assert.deepEqual(result, { ok: false, method: 'manual', text: 'C3' });
});

test('0795: nullish text is copied as an empty string', async () => {
  const result = await copyTextToClipboard(null as unknown as string, { nav: fakeNav(null), doc: null });
  assert.equal(result.text, '');
});
