import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync('public/md.js', 'utf8'), sandbox);
const { render } = sandbox.window.InkMD;

test('einzelne Zeilenumbrüche bleiben in der Ansicht erhalten', () => {
  assert.match(render('Zeile 1\nZeile 2'), /Zeile 1<br>Zeile 2/);
});

test('Leerzeilen trennen Absätze', () => {
  assert.match(render('Absatz 1\n\nAbsatz 2'), /<p>Absatz 1<\/p>\s*<p>Absatz 2<\/p>/);
});
