import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseBoard,
  serializeBoard,
  normalizeElement,
  sanitizeTools,
  bboxOf,
  defaultMeta,
  ALL_TOOLS,
} from '../lib/doc.mjs';

test('serialize and parse roundtrip preserves the board', () => {
  const doc = {
    ...defaultMeta('Mein Plan', 'agent', 'dark'),
    id: 'mein-plan-abcd',
    elements: [
      { id: 's1', type: 'stroke', author: 'user', points: [[10, 10], [40, 30], [80, 20]], color: 'ink', width: 2.4 },
      { id: 'n1', type: 'note', author: 'agent', x: 120, y: 40, w: 220, h: 150, text: '**Hallo**\n\n- eins', fill: 'coral' },
    ],
  };
  const text = serializeBoard(doc);
  assert.match(text, /^---/);
  assert.match(text, /```board/);

  const parsed = parseBoard(text, doc.id);
  assert.equal(parsed.title, 'Mein Plan');
  assert.equal(parsed.owner, 'agent');
  assert.equal(parsed.theme, 'dark');
  assert.deepEqual(parsed.elements.map((e) => e.id), ['s1', 'n1']);
  assert.equal(parsed.elements[1].text, '**Hallo**\n\n- eins');
  assert.deepEqual(parsed.tools, ALL_TOOLS);
});

test('broken board JSON keeps the metadata and yields an empty canvas', () => {
  const doc = { ...defaultMeta('Kaputt'), id: 'kaputt-0001', elements: [] };
  const text = serializeBoard(doc).replace('"elements": []', '"elements": [');
  const parsed = parseBoard(text, 'kaputt-0001');
  assert.equal(parsed.title, 'Kaputt');
  assert.deepEqual(parsed.elements, []);
});

test('sanitizeTools keeps order, drops unknown, never returns empty', () => {
  assert.deepEqual(sanitizeTools(['note', 'pen', 'nope']), ['pen', 'note']);
  assert.deepEqual(sanitizeTools([]), ALL_TOOLS);
  assert.deepEqual(sanitizeTools(['select']), ['select']);
});

test('normalizeElement rejects unknown types and fixes stroke points', () => {
  assert.equal(normalizeElement({ type: 'video' }), null);
  assert.equal(normalizeElement({ type: 'stroke', points: [[1, 2]] }), null);

  const stroke = normalizeElement({ type: 'stroke', points: [[0.4, 10.6], [30.2, 40]] });
  assert.deepEqual(stroke.points, [[0, 11], [30, 40]]);

  const note = normalizeElement({ type: 'note', x: 10, y: 20, text: 'hi', fill: 'mint' });
  assert.equal(note.author, 'user');
  assert.equal(note.w, 220);
  assert.equal(note.fill, 'mint');

  const agent = normalizeElement({ type: 'rect', x: 10, y: 20, w: -30, h: 40, author: 'agent' });
  assert.equal(agent.author, 'agent');
  assert.deepEqual(bboxOf(agent), { x: -20, y: 20, w: 30, h: 40 });

  const frame = normalizeElement({ type: 'frame', x: 10, y: 20, w: -300, h: 200, title: '  Ideen  ' });
  assert.equal(frame.type, 'frame');
  assert.equal(frame.title, 'Ideen');
  assert.deepEqual(bboxOf(frame), { x: -290, y: 20, w: 300, h: 200 });
});

test('frame, comment anchor, reactions, activity and agent runs survive the roundtrip', () => {
  const doc = {
    ...defaultMeta('Neuigkeiten', 'user'),
    id: 'neuigkeiten-0001',
    elements: [
      normalizeElement({ id: 'f1', type: 'frame', x: 10, y: 20, w: 300, h: 200, title: 'Ideen' }),
    ],
    comments: [
      { id: 'c1', text: 'Bitte prüfen.', by: 'Ada', elementId: 'f1', resolved: false },
    ],
    reactions: [
      { id: 'r1', elementId: 'f1', value: 'yes', by: 'Ada', author: 'user' },
    ],
    activity: [
      { id: 'a1', at: '2026-12-10T10:00:00.000Z', by: 'Ada', action: 'add', detail: 'Bereich angelegt' },
    ],
    agentRuns: [
      {
        id: 'run1', prompt: 'Plan', message: 'Der Plan steht.', speech: 'Ich habe einen Plan.',
        actions: [{ type: 'note', x: 10, y: 10, text: 'Hallo' }], model: 'test',
        createdAt: '2026-12-10T10:00:00.000Z', status: 'pending', elementIds: [],
      },
    ],
  };
  const parsed = parseBoard(serializeBoard(doc), doc.id);
  assert.equal(parsed.elements[0].type, 'frame');
  assert.equal(parsed.elements[0].title, 'Ideen');
  assert.equal(parsed.comments[0].elementId, 'f1');
  assert.equal(parsed.reactions[0].value, 'yes');
  assert.equal(parsed.activity[0].detail, 'Bereich angelegt');
  assert.equal(parsed.agentRuns[0].status, 'pending');
  assert.equal(parsed.agentRuns[0].actions.length, 1);
});
