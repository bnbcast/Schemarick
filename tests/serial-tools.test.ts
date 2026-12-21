import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeTerminalText } from '../src/studio/serial-tools.ts';

test('sanitizeTerminalText strips ANSI color, cursor and OSC sequences', () => {
  assert.equal(sanitizeTerminalText('\u001b[31mred\u001b[0m plain'), 'red plain');
  assert.equal(sanitizeTerminalText('a\u001b[2Kb\u001b[1;1Hc'), 'abc');
  assert.equal(sanitizeTerminalText('\u001b]0;title\u0007after'), 'after');
  assert.equal(sanitizeTerminalText('\u001b]8;;https://evil\u001b\\link\u001b]8;;\u001b\\'), 'link');
  assert.equal(sanitizeTerminalText('\u009b32mgreen'), 'green');
});

test('sanitizeTerminalText removes control characters but keeps tabs and newlines', () => {
  assert.equal(sanitizeTerminalText('ok\u0000\u0007bad\u007f'), 'okbad');
  assert.equal(sanitizeTerminalText('a\tb\r\nc'), 'a\tb\nc');
  assert.equal(sanitizeTerminalText('x\u0008y'), 'xy');
});

test('sanitizeTerminalText caps runaway output and tolerates non-string input', () => {
  assert.equal(sanitizeTerminalText('abcdef', 3), 'abc… [truncated]');
  assert.equal(sanitizeTerminalText(null), '');
  assert.equal(sanitizeTerminalText(42), '42');
  assert.equal(sanitizeTerminalText('abc', -1), 'abc');
});
