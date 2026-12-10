import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync('public/editor-text.js', 'utf8'), sandbox);
const { normalizeEditorText } = sandbox.window.InkText;

test('normalisiert Windows-Zeilenenden und geschützte Leerzeichen', () => {
  assert.equal(normalizeEditorText('Zeile 1\r\nZeile 2'), 'Zeile 1\nZeile 2');
  assert.equal(normalizeEditorText('A\u00a0B'), 'A B');
});

test('behält einzelne und doppelte Umbrüche, entfernt Randleerzeilen', () => {
  assert.equal(normalizeEditorText('\n\nA\nB\n\nC\n\n\n'), 'A\nB\n\nC');
});
