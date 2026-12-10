import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAgentReply, normalizeActions, strokePath } from '../lib/brain.mjs';

test('parses a fenced model reply and keeps the plan', () => {
  const raw = 'Hier ist mein Vorschlag:\n```json\n{"message":"Der Plan steht.","speech":"Ich habe einen Plan.","actions":[{"type":"note","x":100,"y":120,"w":250,"text":"– Schritt 1\\n– Schritt 2"},{"type":"arrow","x":350,"y":200,"to":[500,200]}]}\n```';
  const reply = parseAgentReply(raw);
  assert.equal(reply.message, 'Der Plan steht.');
  const actions = normalizeActions(reply.actions);
  assert.equal(actions.length, 2);
  assert.equal(actions[0].type, 'note');
  assert.ok(actions[0].text.includes('- Schritt 1'));
  assert.equal(actions[1].type, 'arrow');
  assert.equal(actions[1].x2, 500);
});

test('rejects an answer without JSON', () => {
  assert.throws(() => parseAgentReply('nur ein Satz'));
});

test('filters invalid and excessive actions', () => {
  const actions = normalizeActions([
    { type: 'note', x: 10, y: 20, text: 'Hallo' },
    { type: 'rect', x: 10, y: 10, w: 2, h: 2 },
    { type: 'arrow', x: 0, y: 0, to: [100, 100] },
    { type: 'unknown', x: 1, y: 1 },
    ...Array.from({ length: 30 }, (_, index) => ({
      type: 'sticker', x: index * 10, y: 0, emoji: '✨',
    })),
  ]);
  assert.equal(actions.length, 8); // 10 raw entries are read, two are invalid
  assert.equal(actions[0].type, 'note');
  assert.equal(actions[0].w, 250);
  assert.equal(actions[1].type, 'arrow');
});


test('verdichtet einen Skizzenpfad und behält Anfang und Ende', () => {
  const points = Array.from({ length: 100 }, (_, index) => [index, index * 2]);
  const path = strokePath(points, 10);
  assert.ok(path.length <= 11);
  assert.deepEqual(path[0], [0, 0]);
  assert.deepEqual(path[path.length - 1], [99, 198]);
});
