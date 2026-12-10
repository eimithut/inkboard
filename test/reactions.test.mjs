import test from 'node:test';
import assert from 'node:assert/strict';
import { applyReaction, reactionCounts } from '../lib/reactions.mjs';

const base = { elementId: 'n1', by: 'Ada', author: 'user' };

test('setzt eine Stimme, schaltet sie wieder aus und wechselt die Seite', () => {
  const one = applyReaction([], { ...base, value: 'yes' });
  assert.equal(one.length, 1);
  assert.equal(reactionCounts(one, 'n1').yes, 1);

  const off = applyReaction(one, { ...base, value: 'yes' });
  assert.equal(off.length, 0);

  const switched = applyReaction(one, { ...base, value: 'no' });
  assert.equal(switched.length, 1);
  assert.equal(switched[0].value, 'no');
});

test('lässt Stimmen anderer Personen stehen', () => {
  const one = applyReaction([], { ...base, value: 'yes' });
  const two = applyReaction(one, { ...base, by: 'Bo', value: 'no' });
  assert.equal(two.length, 2);
  const counts = reactionCounts(two, 'n1');
  assert.equal(counts.yes, 1);
  assert.equal(counts.no, 1);
  assert.deepEqual(counts.noBy, ['Bo']);
});

test('ignoriert ungültige Reaktionen', () => {
  assert.equal(applyReaction([], { elementId: '', value: 'yes' }).length, 0);
  assert.equal(applyReaction([], { elementId: 'n1', value: 'maybe' }).length, 0);
});
