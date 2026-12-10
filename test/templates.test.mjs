import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTemplate, TEMPLATES } from '../lib/templates.mjs';
import { normalizeComment, normalizeChatMessage, parseBoard, serializeBoard, defaultMeta } from '../lib/doc.mjs';

test('every template builds a set of valid, authored elements', () => {
  for (const template of TEMPLATES) {
    const elements = buildTemplate(template.id, 'user');
    assert.ok(Array.isArray(elements));
    for (const element of elements) {
      assert.ok(element.id, `${template.id}: id missing`);
      assert.equal(element.author, 'user');
      assert.ok(['note', 'text', 'rect', 'arrow', 'ellipse', 'frame', 'sticker', 'stroke'].includes(element.type));
    }
    const agentElements = buildTemplate(template.id, 'agent');
    for (const element of agentElements) assert.equal(element.author, 'agent');
  }
});

test('the project template contains the three planning columns', () => {
  const notes = buildTemplate('plan', 'user').filter((element) => element.type === 'note');
  assert.equal(notes.length, 3);
  assert.match(notes.map((note) => note.text).join('\n'), /Jetzt/);
  assert.match(notes.map((note) => note.text).join('\n'), /Als Nächstes/);
  assert.match(notes.map((note) => note.text).join('\n'), /Später/);
});

test('die Ideensammlung hat drei beschriftete Bereiche', () => {
  const elements = buildTemplate('ideas', 'user');
  const frames = elements.filter((element) => element.type === 'frame');
  assert.equal(frames.length, 3);
  assert.deepEqual(frames.map((element) => element.title), ['Ideen', 'Favoriten', 'Später']);
});

test('comments and workspace survive the board roundtrip', () => {
  const doc = {
    ...defaultMeta('Kommentare', 'user'),
    id: 'kommentare-0001',
    workspace: 'w-test',
    elements: [],
    comments: [
      {
        id: 'c1', text: 'Bitte prüfen.', by: 'Agent Alpha', color: '#7c95ff',
        author: 'user', created: '2026-12-09T10:00:00.000Z', resolved: false,
      },
    ],
  };
  const text = serializeBoard(doc);
  assert.match(text, /workspace: "w-test"/);
  const parsed = parseBoard(text, doc.id);
  assert.equal(parsed.workspace, 'w-test');
  assert.equal(parsed.comments.length, 1);
  assert.equal(parsed.comments[0].by, 'Agent Alpha');
  assert.equal(parsed.comments[0].resolved, false);
});

test('normalizeComment rejects empty text and clamps fields', () => {
  assert.equal(normalizeComment({ text: '   ' }), null);
  const comment = normalizeComment({ text: '  Hallo  ', by: 'x'.repeat(80), color: '#abc', resolved: true });
  assert.equal(comment.text, 'Hallo');
  assert.equal(comment.by.length, 40);
  assert.equal(comment.resolved, true);

  const anchored = normalizeComment({ text: 'An der Notiz', elementId: 'n1' });
  assert.equal(anchored.elementId, 'n1');
  assert.equal(normalizeComment({ text: 'An der Notiz', elementId: 'kein gültiger Wert' }).elementId, undefined);
});

test('agent chat messages survive the board roundtrip', () => {
  const doc = {
    ...defaultMeta('Chat', 'user'),
    id: 'chat-0001',
    elements: [],
    comments: [],
    chat: [
      normalizeChatMessage({ role: 'user', text: 'Lies das Blatt.' }),
      normalizeChatMessage({ role: 'agent', text: 'Der Plan steht.' }),
    ],
  };
  const parsed = parseBoard(serializeBoard(doc), doc.id);
  assert.equal(parsed.chat.length, 2);
  assert.equal(parsed.chat[0].role, 'user');
  assert.equal(parsed.chat[1].role, 'agent');
  assert.equal(parsed.chat[1].text, 'Der Plan steht.');
});
