#!/usr/bin/env node
/**
 * Creates (or recreates) the demo board used for the first impression.
 * The content is authored as the human, so the agent's analysis has something
 * to look at.
 */
const BASE = process.env.INKBOARD_URL || `http://127.0.0.1:${process.env.PORT || 4780}`;

async function api(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

const elements = [
  {
    id: 'demo-rect', type: 'rect', author: 'user', x: 120, y: 160, w: 250, h: 150,
    color: 'ink', width: 2, fill: 'none', created: new Date().toISOString(),
  },
  {
    id: 'demo-text-a', type: 'text', author: 'user', x: 152, y: 192, w: 190, h: 80,
    text: '**Session**\nMensch + Agent', size: 18, color: 'ink', created: new Date().toISOString(),
  },
  {
    id: 'demo-arrow', type: 'arrow', author: 'user', x: 370, y: 235, x2: 515, y2: 235,
    color: 'ink', width: 2, created: new Date().toISOString(),
  },
  {
    id: 'demo-text-b', type: 'text', author: 'user', x: 535, y: 208, w: 200, h: 80,
    text: '**Blatt**\nMarkdown + Tinte', size: 18, color: 'ink', created: new Date().toISOString(),
  },
  {
    id: 'demo-scribble', type: 'stroke', author: 'user',
    points: [[706, 226], [742, 178], [779, 236], [817, 176], [855, 238], [894, 184]],
    color: 'ink', width: 2.6, created: new Date().toISOString(),
  },
  {
    id: 'demo-todo', type: 'note', author: 'user', x: 704, y: 228, w: 240, h: 120,
    text: '**TODO**\nTitel für die Skizze finden', fill: 'lilac', created: new Date().toISOString(),
  },
  {
    id: 'demo-sticker', type: 'sticker', author: 'user', x: 946, y: 132,
    emoji: '✨', size: 46, rot: -6, created: new Date().toISOString(),
  },
];

async function main() {
  const created = await api('POST', '/api/boards', {
    title: 'Willkommen',
    theme: 'light',
    owner: 'user',
    tools: ['select', 'pen', 'note', 'text', 'rect', 'ellipse', 'arrow', 'sticker', 'eraser'],
  });
  const doc = created.doc;
  await api('PUT', `/api/boards/${doc.id}`, { doc: { ...doc, elements }, clientId: 'seed' });
  console.log(`Demo board: ${doc.id}`);
  console.log(`Open: ${BASE}/#/b/${doc.id}`);
}

main().catch((error) => {
  console.error('✕', error.message);
  process.exit(1);
});
