import crypto from 'node:crypto';

export const ALL_TOOLS = [
  'select', 'pen', 'note', 'text', 'rect', 'ellipse', 'arrow', 'frame', 'sticker', 'eraser',
];

export const TOOL_LABELS = {
  select: 'Auswählen',
  pen: 'Stift',
  note: 'Notiz',
  text: 'Text',
  rect: 'Rechteck',
  ellipse: 'Kreis',
  arrow: 'Pfeil',
  frame: 'Bereich',
  sticker: 'Sticker',
  eraser: 'Radierer',
};

export const DEFAULT_TOOLS = [...ALL_TOOLS];
export const THEMES = ['light', 'dark'];

const ELEMENT_TYPES = new Set(['stroke', 'note', 'text', 'rect', 'ellipse', 'arrow', 'frame', 'sticker']);

export function newId(prefix = 'e') {
  return prefix + crypto.randomBytes(4).toString('hex');
}

export function slugify(input) {
  const base = String(input || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || 'board';
}

export function defaultMeta(title = 'Unbenannt', owner = 'user', theme = 'light') {
  const now = new Date().toISOString();
  return {
    title: String(title || 'Unbenannt').slice(0, 80),
    owner: owner === 'agent' ? 'agent' : 'user',
    theme: THEMES.includes(theme) ? theme : 'light',
    workspace: '',
    tools: [...DEFAULT_TOOLS],
    created: now,
    updated: now,
    rev: 0,
  };
}

function parseValue(raw) {
  const value = raw.trim();
  if (!value) return '';
  if (value.startsWith('"') || value.startsWith('[') || value.startsWith('{')) {
    try { return JSON.parse(value); } catch { /* fall through */ }
  }
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  return value;
}

function applyFrontmatter(doc, block) {
  for (const line of block.split(/\r?\n/)) {
    const match = /^([a-zA-Z_]+):\s*(.*)$/.exec(line);
    if (!match) continue;
    const [, key, raw] = match;
    const value = parseValue(raw);
    switch (key) {
      case 'title':
        if (typeof value === 'string' && value.trim()) doc.title = value.trim().slice(0, 80);
        break;
      case 'owner':
        doc.owner = value === 'agent' ? 'agent' : 'user';
        break;
      case 'workspace':
        if (typeof value === 'string') doc.workspace = value.slice(0, 60);
        break;
      case 'theme':
        doc.theme = THEMES.includes(value) ? value : doc.theme;
        break;
      case 'tools':
        if (Array.isArray(value)) doc.tools = sanitizeTools(value);
        else if (typeof value === 'string') doc.tools = sanitizeTools(value.split(','));
        break;
      case 'created':
        if (typeof value === 'string') doc.created = value;
        break;
      case 'updated':
        if (typeof value === 'string') doc.updated = value;
        break;
      case 'rev':
        if (Number.isFinite(value)) doc.rev = value;
        break;
    }
  }
}

export function sanitizeTools(list) {
  const wanted = new Set(
    (Array.isArray(list) ? list : []).map((t) => String(t).trim().toLowerCase()),
  );
  const kept = ALL_TOOLS.filter((tool) => wanted.has(tool));
  return kept.length ? kept : [...DEFAULT_TOOLS];
}

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const num = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);

function normalizePoints(points) {
  if (!Array.isArray(points)) return [];
  const out = [];
  for (const point of points) {
    if (!Array.isArray(point) || point.length < 2) continue;
    out.push([Math.round(num(point[0])), Math.round(num(point[1]))]);
    if (out.length >= 6000) break;
  }
  return out;
}

export function normalizeElement(input) {
  if (!input || typeof input !== 'object') return null;
  const type = ELEMENT_TYPES.has(input.type) ? input.type : null;
  if (!type) return null;

  const el = {
    id: typeof input.id === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(input.id) ? input.id : newId(),
    type,
    author: input.author === 'agent' ? 'agent' : 'user',
    created: typeof input.created === 'string' ? input.created : new Date().toISOString(),
  };

  if (type === 'stroke') {
    el.points = normalizePoints(input.points);
    if (el.points.length < 2) return null;
    el.color = typeof input.color === 'string' ? input.color.slice(0, 32) : '#1a1c22';
    el.width = clamp(num(input.width, 2.4), 0.5, 40);
    el.opacity = clamp(num(input.opacity, 1), 0.05, 1);
    return el;
  }

  if (type === 'sticker') {
    const emoji = typeof input.emoji === 'string' ? input.emoji.slice(0, 12) : '✨';
    el.x = num(input.x);
    el.y = num(input.y);
    el.size = clamp(num(input.size, 44), 12, 200);
    el.rot = clamp(num(input.rot, 0), -45, 45);
    el.emoji = emoji;
    return el;
  }

  el.x = num(input.x);
  el.y = num(input.y);

  if (type === 'frame') {
    let width = num(input.w, 320);
    let height = num(input.h, 220);
    if (width < 0) { el.x += width; width = -width; }
    if (height < 0) { el.y += height; height = -height; }
    el.w = clamp(width, 120, 4000);
    el.h = clamp(height, 80, 4000);
    el.title = String(input.title || 'Bereich').trim().slice(0, 80) || 'Bereich';
    el.color = typeof input.color === 'string' ? input.color.slice(0, 32) : 'ink';
    return el;
  }

  if (type === 'arrow') {
    el.x2 = num(input.x2, el.x + 120);
    el.y2 = num(input.y2, el.y + 60);
    el.color = typeof input.color === 'string' ? input.color.slice(0, 32) : '#1a1c22';
    el.width = clamp(num(input.width, 2), 0.5, 24);
    return el;
  }

  let width = num(input.w, type === 'note' ? 220 : 320);
  let height = num(input.h, type === 'note' ? 140 : 60);
  if (width < 0) { el.x += width; width = -width; }
  if (height < 0) { el.y += height; height = -height; }
  el.w = clamp(width, 8, 4000);
  el.h = clamp(height, 8, 4000);
  el.color = typeof input.color === 'string' ? input.color.slice(0, 32) : '#1a1c22';

  if (type === 'note' || type === 'text') {
    el.text = typeof input.text === 'string' ? input.text.slice(0, 20000) : '';
    if (type === 'note') {
      el.fill = typeof input.fill === 'string' ? input.fill.slice(0, 32) : 'yellow';
      el.w = clamp(width, 120, 640);
      el.h = clamp(height, 60, 1200);
    } else {
      el.size = clamp(num(input.size, 18), 10, 64);
      el.w = clamp(width, 120, 1000);
    }
    return el;
  }

  // rect / ellipse
  el.fill = typeof input.fill === 'string' ? input.fill.slice(0, 32) : 'none';
  el.width = clamp(num(input.width, 2), 0.5, 24);
  return el;
}

export function normalizeComment(input) {
  if (!input || typeof input !== 'object') return null;
  const text = String(input.text || '').replace(/\r\n?/g, '\n').trim().slice(0, 2000);
  if (!text) return null;
  const elementId = typeof input.elementId === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(input.elementId)
    ? input.elementId
    : '';
  return {
    id: typeof input.id === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(input.id) ? input.id : newId('c'),
    text,
    by: String(input.by || 'Du').slice(0, 40),
    color: typeof input.color === 'string' ? input.color.slice(0, 32) : '#b8472f',
    author: input.author === 'agent' ? 'agent' : 'user',
    created: typeof input.created === 'string' ? input.created : new Date().toISOString(),
    resolved: input.resolved === true,
    ...(elementId ? { elementId } : {}),
  };
}

export function normalizeChatMessage(input) {
  if (!input || typeof input !== 'object') return null;
  const text = String(input.text || '').replace(/\r\n?/g, '\n').trim().slice(0, 4000);
  if (!text) return null;
  return {
    id: typeof input.id === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(input.id) ? input.id : newId('m'),
    role: input.role === 'agent' ? 'agent' : 'user',
    text,
    created: typeof input.created === 'string' ? input.created : new Date().toISOString(),
  };
}

export function normalizeReaction(input) {
  if (!input || typeof input !== 'object') return null;
  const elementId = typeof input.elementId === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(input.elementId)
    ? input.elementId
    : '';
  const value = input.value === 'yes' ? 'yes' : input.value === 'no' ? 'no' : '';
  if (!elementId || !value) return null;
  return {
    id: typeof input.id === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(input.id) ? input.id : newId('r'),
    elementId,
    value,
    by: String(input.by || 'Du').slice(0, 40),
    author: input.author === 'agent' ? 'agent' : 'user',
    created: typeof input.created === 'string' ? input.created : new Date().toISOString(),
  };
}

export function normalizeActivity(input) {
  if (!input || typeof input !== 'object') return null;
  const detail = String(input.detail || '').replace(/\r\n?/g, '\n').trim().slice(0, 300);
  const action = String(input.action || '').trim().slice(0, 24);
  if (!detail || !action) return null;
  return {
    id: typeof input.id === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(input.id) ? input.id : newId('a'),
    at: typeof input.at === 'string' ? input.at : new Date().toISOString(),
    by: String(input.by || 'Du').slice(0, 40),
    author: input.author === 'agent' ? 'agent' : 'user',
    action,
    detail,
    ...(typeof input.targetId === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(input.targetId)
      ? { targetId: input.targetId }
      : {}),
  };
}

const STORED_ACTION_TYPES = new Set(['note', 'text', 'rect', 'ellipse', 'arrow', 'sticker', 'highlight']);
const RUN_STATUS = new Set(['pending', 'accepted', 'discarded', 'undone']);

export function normalizeAgentRun(input) {
  if (!input || typeof input !== 'object') return null;
  const prompt = String(input.prompt || '').replace(/\r\n?/g, '\n').trim().slice(0, 2000);
  const message = String(input.message || '').replace(/\r\n?/g, '\n').trim().slice(0, 4000);
  if (!prompt && !message) return null;
  const actions = Array.isArray(input.actions)
    ? input.actions
      .filter((action) => action && typeof action === 'object' && STORED_ACTION_TYPES.has(String(action.type || '').toLowerCase()))
      .slice(0, 10)
    : [];
  const elementIds = Array.isArray(input.elementIds)
    ? [...new Set(input.elementIds.filter((id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(id)))].slice(0, 20)
    : [];
  return {
    id: typeof input.id === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(input.id) ? input.id : newId('run'),
    prompt,
    message,
    speech: String(input.speech || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 180),
    actions,
    model: String(input.model || '').slice(0, 120),
    createdAt: typeof input.createdAt === 'string' ? input.createdAt : new Date().toISOString(),
    status: RUN_STATUS.has(input.status) ? input.status : 'pending',
    ...(typeof input.acceptedAt === 'string' ? { acceptedAt: input.acceptedAt } : {}),
    ...(typeof input.undoneAt === 'string' ? { undoneAt: input.undoneAt } : {}),
    elementIds,
  };
}

export function bboxOf(el) {
  if (!el) return null;
  if (el.type === 'stroke') {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of el.points) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    if (!Number.isFinite(minX)) return null;
    const pad = el.width / 2;
    return { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
  }
  if (el.type === 'arrow') {
    return {
      x: Math.min(el.x, el.x2),
      y: Math.min(el.y, el.y2),
      w: Math.abs(el.x2 - el.x),
      h: Math.abs(el.y2 - el.y),
    };
  }
  if (el.type === 'sticker') {
    return { x: el.x - el.size / 2, y: el.y - el.size / 2, w: el.size, h: el.size };
  }
  return { x: el.x, y: el.y, w: el.w || 0, h: el.h || 0 };
}

export function unionBox(boxes) {
  const valid = boxes.filter(Boolean);
  if (!valid.length) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const b of valid) {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.w);
    maxY = Math.max(maxY, b.y + b.h);
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function parseBoard(text, id = 'board') {
  const doc = { id, elements: [], comments: [], chat: [], reactions: [], activity: [], agentRuns: [], ...defaultMeta() };
  let body = String(text || '');
  const front = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(body);
  if (front) {
    applyFrontmatter(doc, front[1]);
    body = body.slice(front[0].length);
  }
  const fence = /```board[^\n]*\n([\s\S]*?)```/.exec(body);
  if (fence) {
    try {
      const data = JSON.parse(fence[1]);
      const list = Array.isArray(data) ? data : data.elements;
      if (Array.isArray(list)) {
        doc.elements = list.map(normalizeElement).filter(Boolean);
      }
      if (!Array.isArray(data) && Array.isArray(data.comments)) {
        doc.comments = data.comments.map(normalizeComment).filter(Boolean);
      }
      if (!Array.isArray(data) && Array.isArray(data.chat)) {
        doc.chat = data.chat.map(normalizeChatMessage).filter(Boolean);
      }
      if (!Array.isArray(data) && Array.isArray(data.reactions)) {
        doc.reactions = data.reactions.map(normalizeReaction).filter(Boolean);
      }
      if (!Array.isArray(data) && Array.isArray(data.activity)) {
        doc.activity = data.activity.map(normalizeActivity).filter(Boolean);
      }
      if (!Array.isArray(data) && Array.isArray(data.agentRuns)) {
        doc.agentRuns = data.agentRuns.map(normalizeAgentRun).filter(Boolean);
      }
    } catch {
      // A broken JSON block must not take the board down; the UI keeps the last good state.
    }
  }
  return doc;
}

export function serializeBoard(doc) {
  const meta = [
    '---',
    `title: ${JSON.stringify(String(doc.title || 'Unbenannt'))}`,
    `owner: ${JSON.stringify(doc.owner === 'agent' ? 'agent' : 'user')}`,
    `theme: ${JSON.stringify(THEMES.includes(doc.theme) ? doc.theme : 'light')}`,
    `workspace: ${JSON.stringify(String(doc.workspace || ''))}`,
    `tools: ${JSON.stringify(sanitizeTools(doc.tools))}`,
    `created: ${JSON.stringify(doc.created || new Date().toISOString())}`,
    `updated: ${JSON.stringify(doc.updated || new Date().toISOString())}`,
    `rev: ${Number.isFinite(doc.rev) ? doc.rev : 0}`,
    '---',
    '',
  ].join('\n');

  const json = JSON.stringify({
    version: 1,
    elements: doc.elements || [],
    comments: doc.comments || [],
    chat: doc.chat || [],
    reactions: doc.reactions || [],
    activity: doc.activity || [],
    agentRuns: doc.agentRuns || [],
  }, null, 1);
  const body = [
    `# ${String(doc.title || 'Unbenannt').replace(/\s+/g, ' ').trim()}`,
    '',
    'Gemeinsames Blatt von Mensch und Agent. Der Block unten ist die Zeichenfläche;',
    'er lässt sich mit jedem Texteditor oder Agenten direkt bearbeiten.',
    '',
    '```board',
    json,
    '```',
    '',
  ].join('\n');

  return meta + body;
}
