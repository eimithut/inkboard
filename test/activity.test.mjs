import test from 'node:test';
import assert from 'node:assert/strict';
import { diffElements, elementName } from '../lib/activity.mjs';

const note = (id, overrides = {}) => ({
  id, type: 'note', author: 'user', x: 10, y: 20, w: 220, h: 140,
  text: '**Plan**\n\n- Eins', fill: 'yellow', ...overrides,
});

test('beschreibt neue, entfernte und bearbeitete Elemente', () => {
  const before = [note('a')];
  const after = [note('a', { text: '**Plan**\n\n- Zwei' }), note('b', { x: 300 })];
  const entries = diffElements(before, after, { by: 'Ada' });
  assert.ok(entries.some((item) => item.action === 'edit' && /bearbeitet/.test(item.detail)));
  assert.ok(entries.some((item) => item.action === 'add' && /hinzugefügt/.test(item.detail)));
});

test('fasst mehrere Bewegungen zu einem Eintrag zusammen', () => {
  const before = [note('a'), note('b', { x: 300 })];
  const after = [note('a', { x: 40 }), note('b', { x: 340 })];
  const moves = diffElements(before, after, { by: 'Ada' }).filter((item) => item.action === 'move');
  assert.equal(moves.length, 1);
  assert.match(moves[0].detail, /2 Elemente verschoben/);
});

test('erkennt Bereichsnamen und liefert lesbare Labels', () => {
  assert.equal(elementName(note('a')), 'Notiz „Plan“');
  assert.equal(elementName({ type: 'frame', title: 'Ideen' }), 'Bereich „Ideen“');
  const entries = diffElements(
    [{ id: 'f', type: 'frame', title: 'Alt', x: 0, y: 0, w: 100, h: 100 }],
    [{ id: 'f', type: 'frame', title: 'Neu', x: 0, y: 0, w: 100, h: 100 }],
    { by: 'Ada' },
  );
  assert.match(entries[0].detail, /Neu/);
});
