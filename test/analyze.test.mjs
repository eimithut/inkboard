import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../lib/analyze.mjs';
import { defaultMeta } from '../lib/doc.mjs';

function doc(elements) {
  return { ...defaultMeta('Test'), elements };
}

const stroke = (id, x, y) => ({
  id,
  type: 'stroke',
  author: 'user',
  points: [[x, y], [x + 120, y + 90], [x + 230, y + 40], [x + 300, y + 140]],
  color: 'ink',
  width: 2.4,
});

test('empty board reports empty and asks for input', () => {
  const result = analyze(doc([]));
  assert.equal(result.empty, true);
  assert.equal(result.findings.length, 0);
  assert.match(result.summary, /leer/i);
});

test('a sketch without a label becomes an unlabelled finding', () => {
  const result = analyze(doc([stroke('s1', 100, 100)]));
  assert.equal(result.empty, false);
  assert.equal(result.stats.strokes, 1);
  const titles = result.findings.map((f) => f.kind);
  assert.ok(titles.includes('ink'));
  assert.ok(titles.includes('unlabelled'));
});

test('a note overlapping a sketch is the highest priority finding', () => {
  const result = analyze(doc([
    stroke('s1', 100, 100),
    { id: 'n1', type: 'note', author: 'user', x: 130, y: 100, w: 200, h: 120, text: 'Was fehlt?' },
  ]));
  assert.equal(result.findings[0].kind, 'overlap');
  assert.ok(result.findings.some((f) => f.kind === 'open-point'));
  assert.match(result.findings[0].say, /Notiz/i);
});

test('agent annotations are ignored by the analysis', () => {
  const result = analyze(doc([
    stroke('s1', 100, 100),
    { id: 'a1', type: 'note', author: 'agent', x: 700, y: 700, w: 240, h: 120, text: 'Kurzbefund' },
  ]));
  assert.equal(result.stats.notes, 0);
  assert.ok(!result.findings.some((f) => /Kurzbefund/.test(f.body)));
});
