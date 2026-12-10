#!/usr/bin/env node
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  ALL_TOOLS,
  THEMES,
  bboxOf,
  newId,
  normalizeComment,
  normalizeChatMessage,
  normalizeElement,
  normalizeActivity,
  normalizeAgentRun,
  parseBoard,
  sanitizeTools,
  serializeBoard,
  slugify,
} from './lib/doc.mjs';
import { buildTemplate } from './lib/templates.mjs';
import { brainInfo, askAgent } from './lib/brain.mjs';
import { applyReaction } from './lib/reactions.mjs';
import { diffElements, elementName } from './lib/activity.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const BOARD_DIR = path.join(__dirname, 'boards');
const WORKSPACES_FILE = path.join(__dirname, 'workspaces.json');
const INVITES_FILE = path.join(__dirname, 'invites.json');
const PORT = Number(process.env.PORT || 4780);
const HOST = process.env.HOST || '0.0.0.0';
const VERSION = '0.3.0';

const boards = new Map();
let workspaces = [];
let invites = [];
const PERMISSION_RANK = { read: 1, comment: 2, write: 3 };

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function json(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(body);
}

function text(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'content-type': type });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 6 * 1024 * 1024) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function boardFile(id) {
  return path.join(BOARD_DIR, `${id}.board.md`);
}

function loadBoards() {
  fs.mkdirSync(BOARD_DIR, { recursive: true });
  for (const file of fs.readdirSync(BOARD_DIR)) {
    if (!file.endsWith('.board.md')) continue;
    const id = file.slice(0, -'.board.md'.length);
    if (!/^[a-z0-9-]+$/.test(id)) continue;
    const full = path.join(BOARD_DIR, file);
    const source = fs.readFileSync(full, 'utf8');
    const doc = parseBoard(source, id);
    boards.set(id, {
      id,
      file: full,
      doc,
      text: source,
      clients: new Set(),
      cursor: { x: 160, y: 120 },
      agentBusy: false,
      brainBusy: false,
    });
  }
}

function saveBoard(board) {
  board.doc.updated = new Date().toISOString();
  board.doc.rev = (Number(board.doc.rev) || 0) + 1;
  const source = serializeBoard(board.doc);
  fs.writeFileSync(board.file, source, 'utf8');
  board.text = source;
}

function send(board, payload) {
  const data = `data: ${JSON.stringify(payload)}\n\n`;
  for (const client of board.clients) {
    try {
      client.res.write(data);
    } catch {
      board.clients.delete(client);
    }
  }
}

function emitDoc(board, origin, pending = []) {
  send(board, { type: 'doc', doc: board.doc, origin, pending });
}

function previewOf(doc) {
  return (doc.elements || []).slice(0, 240).map((el) => {
    if (el.type === 'stroke') {
      const step = Math.max(1, Math.ceil(el.points.length / 160));
      return {
        type: 'stroke',
        points: el.points.filter((_, i) => i % step === 0 || i === el.points.length - 1),
        color: el.color,
        width: el.width,
      };
    }
    if (el.type === 'sticker') {
      return { type: 'sticker', x: el.x, y: el.y, size: el.size, emoji: el.emoji };
    }
    const box = bboxOf(el) || { x: 0, y: 0, w: 0, h: 0 };
    return { type: el.type, x: box.x, y: box.y, w: box.w, h: box.h, fill: el.fill, color: el.color };
  });
}

function summaryOf(board) {
  return {
    id: board.id,
    title: board.doc.title,
    owner: board.doc.owner,
    theme: board.doc.theme,
    workspace: board.doc.workspace || '',
    workspaceName: workspaceName(board.doc.workspace),
    tools: board.doc.tools,
    created: board.doc.created,
    updated: board.doc.updated,
    count: (board.doc.elements || []).length,
    comments: (board.doc.comments || []).length,
    preview: previewOf(board.doc),
  };
}

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function loadStores() {
  const ws = readJson(WORKSPACES_FILE, { workspaces: [] });
  workspaces = Array.isArray(ws.workspaces) ? ws.workspaces : [];
  const inv = readJson(INVITES_FILE, { invites: [] });
  invites = Array.isArray(inv.invites) ? inv.invites : [];
}

function saveWorkspaces() {
  fs.writeFileSync(WORKSPACES_FILE, JSON.stringify({ workspaces }, null, 2), 'utf8');
}

function saveInvites() {
  fs.writeFileSync(INVITES_FILE, JSON.stringify({ invites }, null, 2), 'utf8');
  try { fs.chmodSync(INVITES_FILE, 0o600); } catch { /* ignore */ }
}

function workspaceOf(id) {
  return workspaces.find((w) => w.id === id) || null;
}

function workspaceName(id) {
  if (!id) return '';
  return workspaceOf(id)?.name || '';
}

function isLoopback(req) {
  const address = req.socket.remoteAddress || '';
  return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

function tokenOf(req, url) {
  return String(req.headers['x-invite'] || url.searchParams.get('invite') || '');
}

function findInvite(token) {
  if (!token) return null;
  return invites.find((invite) => invite.token === token && !invite.revoked) || null;
}

function inviteProblem(invite) {
  if (!invite) return 'Einladung nicht gefunden.';
  if (invite.expiresAt && Date.parse(invite.expiresAt) < Date.now()) return 'Diese Einladung ist abgelaufen.';
  return null;
}

function allowsBoard(invite, board, need = 'read') {
  if (!invite) return false;
  if ((PERMISSION_RANK[invite.permission] || 0) < (PERMISSION_RANK[need] || 0)) return false;
  if (invite.scopeType === 'board') return invite.scopeId === board.id;
  if (invite.scopeType === 'workspace') return (board.doc.workspace || '') === invite.scopeId;
  return false;
}

function access(req, url, board, need = 'read') {
  const token = tokenOf(req, url);
  if (!token) return { invite: null };
  const invite = findInvite(token);
  const problem = inviteProblem(invite);
  if (problem) return { error: problem, status: 401 };
  if (!allowsBoard(invite, board, need)) {
    return { error: 'Diese Einladung gilt nicht für dieses Blatt.', status: 403 };
  }
  return { invite };
}

function actorOf(req, invite) {
  if (invite) return { by: invite.name, author: 'user' };
  if (req.headers['x-agent'] === '1') return { by: 'Agent', author: 'agent' };
  return { by: 'Du', author: 'user' };
}

function logActivity(board, entry) {
  const item = normalizeActivity(entry);
  if (!item) return;
  board.doc.activity = [item, ...(board.doc.activity || [])].slice(0, 200);
}

function sanitizeCommentAnchors(comments, elements) {
  const ids = new Set((elements || []).map((element) => element.id));
  return (comments || []).map((comment) => {
    if (!comment.elementId || ids.has(comment.elementId)) return comment;
    const { elementId, ...rest } = comment;
    return rest;
  });
}

function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const entry of list || []) {
      if (entry.family === 'IPv4' && !entry.internal) return entry.address;
    }
  }
  return null;
}

function inviteUrls(token, req) {
  const host = req.headers.host || `localhost:${PORT}`;
  const hostname = host.split(':')[0];
  const ip = lanAddress();
  const local = `http://${host}/j/${token}`;
  const lan = ip ? `http://${ip}:${PORT}/j/${token}` : local;
  return { url: hostname === 'localhost' || hostname === '127.0.0.1' ? lan : local, localUrl: local, lanUrl: lan };
}

function guestsOf(board) {
  const map = new Map();
  for (const client of board.clients) {
    if (!client.invite) continue;
    map.set(client.invite.id, {
      id: client.invite.id,
      name: client.invite.name,
      color: client.invite.color,
      permission: client.invite.permission,
    });
  }
  return [...map.values()];
}

function broadcastPresence(board) {
  send(board, { type: 'presence', guests: guestsOf(board) });
}

function inviteInfo(invite) {
  const scoped = [...boards.values()]
    .filter((board) => allowsBoard(invite, board, 'read'))
    .sort((a, b) => String(b.doc.updated).localeCompare(String(a.doc.updated)));
  const scopeName = invite.scopeType === 'board'
    ? (boards.get(invite.scopeId)?.doc.title || 'Blatt')
    : (workspaceOf(invite.scopeId)?.name || 'Mappe');
  return {
    invite: {
      id: invite.id,
      name: invite.name,
      color: invite.color,
      permission: invite.permission,
      scopeType: invite.scopeType,
      scopeId: invite.scopeId,
      expiresAt: invite.expiresAt,
    },
    scopeName,
    boards: scoped.map(summaryOf),
    workspace: invite.scopeType === 'workspace' ? workspaceOf(invite.scopeId) : null,
  };
}

function makeId(title) {
  for (let i = 0; i < 20; i += 1) {
    const id = `${slugify(title)}-${newId('').slice(0, 4)}`;
    if (!boards.has(id)) return id;
  }
  return `board-${Date.now().toString(36)}`;
}

function cleanStep(step) {
  if (!step || typeof step !== 'object') return null;
  const op = step.op;
  const ms = Number.isFinite(Number(step.ms)) ? Math.max(0, Math.min(20000, Number(step.ms))) : undefined;
  const x = Number(step.x);
  const y = Number(step.y);

  if (op === 'move') {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { op, x, y, ms };
  }
  if (op === 'say') {
    const message = String(step.text || '').slice(0, 300);
    if (!message.trim()) return null;
    return { op, text: message, ms, ...(Number.isFinite(x) && Number.isFinite(y) ? { x, y } : {}) };
  }
  if (op === 'pulse') {
    const w = Number(step.w);
    const h = Number(step.h);
    if (![x, y, w, h].every(Number.isFinite)) return null;
    return { op, x, y, w, h, ms };
  }
  if (op === 'add') {
    const element = normalizeElement({ ...step.element, author: 'agent', id: newId() });
    if (!element) return null;
    return { op, element, ms };
  }
  if (op === 'erase') {
    const id = String(step.id || '');
    if (!id) return null;
    return { op, id, ms };
  }
  if (op === 'clear') {
    return { op, scope: step.scope === 'all' ? 'all' : 'agent', ms };
  }
  return null;
}

function cursorForElement(el) {
  if (el.type === 'stroke') return { x: el.points[0][0], y: el.points[0][1] };
  if (el.type === 'arrow') return { x: el.x, y: el.y };
  if (el.type === 'sticker') return { x: el.x, y: el.y };
  return { x: el.x + 16, y: el.y + 16 };
}

async function performAgent(board, rawSteps) {
  if (board.agentBusy) {
    const error = new Error('Agent is already working on this board');
    error.status = 409;
    throw error;
  }
  board.agentBusy = true;
  const added = [];
  try {
    for (const raw of rawSteps) {
      const step = cleanStep(raw);
      if (!step) continue;

      if (step.op === 'move') {
        board.cursor = { x: step.x, y: step.y };
        send(board, { type: 'agent', step });
        continue;
      }

      if (step.op === 'say') {
        if (Number.isFinite(step.x) && Number.isFinite(step.y)) {
          board.cursor = { x: step.x, y: step.y };
          send(board, { type: 'agent', step: { op: 'move', x: step.x, y: step.y, ms: 500 } });
        }
        send(board, { type: 'agent', step });
        continue;
      }

      if (step.op === 'pulse') {
        send(board, { type: 'agent', step });
        continue;
      }

      if (step.op === 'add') {
        const element = step.element;
        board.doc.elements.push(element);
        saveBoard(board);
        board.cursor = cursorForElement(element);
        added.push(element.id);
        emitDoc(board, 'agent', [element.id]);
        send(board, { type: 'agent', step: { ...step, element } });
        continue;
      }

      if (step.op === 'erase') {
        const before = board.doc.elements.length;
        board.doc.elements = board.doc.elements.filter((el) => el.id !== step.id);
        if (board.doc.elements.length !== before) {
          saveBoard(board);
          emitDoc(board, 'agent');
        }
        send(board, { type: 'agent', step });
        continue;
      }

      if (step.op === 'clear') {
        board.doc.elements = step.scope === 'all'
          ? []
          : board.doc.elements.filter((el) => el.author !== 'agent');
        saveBoard(board);
        emitDoc(board, 'agent');
        send(board, { type: 'agent', step });
      }
    }
  } finally {
    board.agentBusy = false;
  }
  return { ok: true, added };
}

function focusForAssistant(board, actions) {
  const first = actions[0];
  if (first) {
    if (first.type === 'highlight' || first.type === 'rect' || first.type === 'ellipse') {
      return { x: first.x + (first.w || 0) / 2, y: first.y + (first.h || 0) / 2 };
    }
    if (first.type === 'arrow') {
      return { x: (first.x + first.x2) / 2, y: (first.y + first.y2) / 2 };
    }
    return { x: first.x + 40, y: first.y + 30 };
  }
  const boxes = (board.doc.elements || []).map(bboxOf).filter(Boolean);
  if (boxes.length) return { x: boxes[0].x + boxes[0].w / 2, y: boxes[0].y + boxes[0].h / 2 };
  return { x: 300, y: 220 };
}

function assistantSteps(board, run) {
  const actions = Array.isArray(run.actions) ? run.actions : [];
  const focus = focusForAssistant(board, actions);
  const steps = [{ op: 'move', x: Math.round(focus.x), y: Math.round(focus.y), ms: 800 }];
  if (run.speech) {
    steps.push({
      op: 'say',
      text: run.speech,
      ms: Math.min(5000, Math.max(2000, run.speech.length * 55)),
    });
  }
  for (const action of actions) {
    if (action.type === 'highlight') {
      steps.push({ op: 'pulse', x: action.x, y: action.y, w: action.w, h: action.h, ms: 1600 });
    } else {
      steps.push({ op: 'add', element: action, ms: 750 });
    }
  }
  return steps;
}

async function applyAgentRun(board, run) {
  if (!run || run.status !== 'pending') {
    const error = new Error('Dieser Vorschlag ist nicht mehr offen.');
    error.status = 409;
    throw error;
  }
  const result = await performAgent(board, assistantSteps(board, run));
  run.status = 'accepted';
  run.acceptedAt = new Date().toISOString();
  run.elementIds = result.added || [];
  logActivity(board, {
    by: 'Agent',
    author: 'agent',
    action: 'agent',
    detail: `Vorschlag übernommen (${run.elementIds.length} ${run.elementIds.length === 1 ? 'Element' : 'Elemente'})`,
  });
  saveBoard(board);
  emitDoc(board, 'assistant');
  return { ...result, runId: run.id, status: run.status };
}

async function handleApi(req, res, url) {
  const pathname = url.pathname;
  const inviteToken = tokenOf(req, url);
  const invite = findInvite(inviteToken);
  const isInviteInfo = /^\/api\/invite\/[A-Za-z0-9_-]+$/.test(pathname) && req.method === 'GET';

  if (pathname === '/api/health') {
    return json(res, 200, {
      ok: true, version: VERSION, boards: boards.size, workspaces: workspaces.length, brain: brainInfo(),
    });
  }

  if (!isLoopback(req) && !inviteToken && !isInviteInfo) {
    return json(res, 401, { error: 'Für dieses Gerät braucht es einen Einladungslink.' });
  }
  if (inviteToken && !invite && !isInviteInfo) {
    return json(res, 401, { error: 'Einladung nicht gefunden oder abgelaufen.' });
  }

  if (pathname === '/api/workspaces' && req.method === 'GET') {
    const list = workspaces.map((workspace) => ({
      ...workspace,
      count: [...boards.values()].filter((board) => board.doc.workspace === workspace.id).length,
    }));
    return json(res, 200, { workspaces: list });
  }

  if (pathname === '/api/workspaces' && req.method === 'POST') {
    if (inviteToken) return json(res, 403, { error: 'Gäste können keine Mappen anlegen.' });
    const body = await readBody(req);
    const name = String(body.name || '').trim().slice(0, 50);
    if (!name) return json(res, 400, { error: 'Name fehlt.' });
    const workspace = {
      id: newId('w'),
      name,
      color: typeof body.color === 'string' ? body.color.slice(0, 20) : 'coral',
      created: new Date().toISOString(),
    };
    workspaces.push(workspace);
    saveWorkspaces();
    return json(res, 201, { workspace });
  }

  if (pathname === '/api/boards' && req.method === 'GET') {
    let list = [...boards.values()];
    if (invite) list = list.filter((board) => allowsBoard(invite, board, 'read'));
    return json(res, 200, {
      boards: list.map(summaryOf).sort((a, b) => String(b.updated).localeCompare(String(a.updated))),
    });
  }

  if (pathname === '/api/boards' && req.method === 'POST') {
    if (inviteToken) return json(res, 403, { error: 'Gäste können keine Blätter anlegen.' });
    const body = await readBody(req);
    const title = String(body.title || 'Unbenannt').trim().slice(0, 80) || 'Unbenannt';
    const owner = body.owner === 'agent' ? 'agent' : 'user';
    const theme = THEMES.includes(body.theme) ? body.theme : 'light';
    const tools = sanitizeTools(body.tools);
    const workspaceId = body.workspace && workspaceOf(String(body.workspace)) ? String(body.workspace) : '';
    const id = makeId(title);
    const now = new Date().toISOString();
    const doc = {
      id,
      title,
      owner,
      theme,
      workspace: workspaceId,
      tools,
      created: now,
      updated: now,
      rev: 0,
      elements: buildTemplate(String(body.template || 'starter'), owner),
      comments: [],
      chat: [],
      reactions: [],
      activity: [],
      agentRuns: [],
    };
    const board = {
      id,
      file: boardFile(id),
      doc,
      text: '',
      clients: new Set(),
      cursor: { x: 160, y: 120 },
      agentBusy: false,
      brainBusy: false,
    };
    logActivity(board, { by: 'Du', author: owner, action: 'create', detail: 'Blatt angelegt' });
    saveBoard(board);
    boards.set(id, board);
    return json(res, 201, { doc });
  }

  // ---- invites (owner only) ------------------------------------------------

  if (pathname === '/api/invites' && req.method === 'GET') {
    if (inviteToken) return json(res, 403, { error: 'Nur der Inhaber sieht Einladungen.' });
    const scopeType = url.searchParams.get('scopeType');
    const scopeId = url.searchParams.get('scopeId');
    const list = invites
      .filter((item) => !item.revoked)
      .filter((item) => (!scopeType || item.scopeType === scopeType) && (!scopeId || item.scopeId === scopeId))
      .map((item) => ({
        id: item.id,
        name: item.name,
        color: item.color,
        permission: item.permission,
        scopeType: item.scopeType,
        scopeId: item.scopeId,
        created: item.created,
        expiresAt: item.expiresAt,
        usedAt: item.usedAt || null,
        ...inviteUrls(item.token, req),
      }));
    return json(res, 200, { invites: list });
  }

  if (pathname === '/api/invites' && req.method === 'POST') {
    if (inviteToken) return json(res, 403, { error: 'Nur der Inhaber erstellt Einladungen.' });
    const body = await readBody(req);
    const scopeType = body.scopeType === 'workspace' ? 'workspace' : 'board';
    const scopeId = String(body.scopeId || '');
    if (scopeType === 'board' && !boards.has(scopeId)) return json(res, 400, { error: 'Blatt nicht gefunden.' });
    if (scopeType === 'workspace' && !workspaceOf(scopeId)) return json(res, 400, { error: 'Mappe nicht gefunden.' });
    const permission = ['read', 'comment', 'write'].includes(body.permission) ? body.permission : 'write';
    const name = String(body.name || 'Agent').trim().slice(0, 40) || 'Agent';
    const color = /^#[0-9a-f]{6}$/i.test(String(body.color || '')) ? String(body.color) : '#b8472f';
    const hours = Number(body.expiresInHours);
    const expiresAt = Number.isFinite(hours) && hours > 0
      ? new Date(Date.now() + hours * 3600 * 1000).toISOString()
      : null;
    const token = crypto.randomBytes(18).toString('base64url');
    const item = {
      id: newId('i'),
      token,
      name,
      color,
      permission,
      scopeType,
      scopeId,
      created: new Date().toISOString(),
      expiresAt,
      revoked: false,
      usedAt: null,
    };
    invites.push(item);
    saveInvites();
    return json(res, 201, {
      invite: {
        id: item.id, name, color, permission, scopeType, scopeId, expiresAt,
        ...inviteUrls(token, req),
      },
    });
  }

  const inviteMatch = /^\/api\/invites\/([a-z0-9-]+)$/.exec(pathname);
  if (inviteMatch && req.method === 'DELETE') {
    if (inviteToken) return json(res, 403, { error: 'Nur der Inhaber verwaltet Einladungen.' });
    const found = invites.find((item) => item.id === inviteMatch[1]);
    if (!found) return json(res, 404, { error: 'Einladung nicht gefunden.' });
    found.revoked = true;
    saveInvites();
    for (const board of boards.values()) {
      for (const client of board.clients) {
        if (client.invite && client.invite.id === found.id) {
          try { client.res.end(); } catch { /* ignore */ }
        }
      }
    }
    return json(res, 200, { ok: true });
  }

  const infoMatch = /^\/api\/invite\/([A-Za-z0-9_-]+)$/.exec(pathname);
  if (infoMatch && req.method === 'GET') {
    const found = findInvite(infoMatch[1]);
    const problem = inviteProblem(found);
    if (problem) return json(res, 401, { error: problem });
    found.usedAt = new Date().toISOString();
    saveInvites();
    return json(res, 200, inviteInfo(found));
  }

  const match = /^\/api\/boards\/([a-z0-9-]+)(\/.*)?$/.exec(pathname);
  if (!match) return json(res, 404, { error: 'Not found' });
  const [, id, rest] = match;
  const sub = rest || '';
  const board = boards.get(id);
  if (!board) return json(res, 404, { error: 'Board not found' });

  if (!sub && req.method === 'GET') {
    const granted = access(req, url, board, 'read');
    if (granted.error) return json(res, granted.status, { error: granted.error });
    return json(res, 200, board.doc);
  }

  if (!sub && req.method === 'PUT') {
    const granted = access(req, url, board, 'write');
    if (granted.error) return json(res, granted.status, { error: granted.error });
    const body = await readBody(req);
    const incoming = body.doc;
    if (!incoming || !Array.isArray(incoming.elements)) {
      return json(res, 400, { error: 'doc.elements missing' });
    }
    const before = JSON.parse(JSON.stringify(board.doc.elements || []));
    const elements = incoming.elements.slice(0, 5000).map(normalizeElement).filter(Boolean);
    board.doc.elements = elements;
    if (Array.isArray(incoming.comments)) {
      board.doc.comments = sanitizeCommentAnchors(
        incoming.comments.slice(0, 500).map(normalizeComment).filter(Boolean),
        elements,
      );
    } else {
      board.doc.comments = sanitizeCommentAnchors(board.doc.comments, elements);
    }
    for (const entry of diffElements(before, elements, actorOf(req, invite))) logActivity(board, entry);
    saveBoard(board);
    emitDoc(board, String(body.clientId || 'ui'));
    return json(res, 200, { ok: true, rev: board.doc.rev, updated: board.doc.updated });
  }

  if (!sub && req.method === 'DELETE') {
    if (inviteToken) return json(res, 403, { error: 'Gäste können das Blatt nicht löschen.' });
    if (board.doc.owner === 'agent' && req.headers['x-agent'] !== '1') {
      return json(res, 403, { error: 'Nur der Agent ist Inhaber dieses Blatts.' });
    }
    for (const client of board.clients) {
      try { client.res.end(); } catch { /* ignore */ }
    }
    boards.delete(id);
    try { fs.unlinkSync(board.file); } catch { /* ignore */ }
    return json(res, 200, { ok: true });
  }

  if (sub === '/events' && req.method === 'GET') {
    const granted = access(req, url, board, 'read');
    if (granted.error) return json(res, granted.status, { error: granted.error });
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    });
    res.write(': inkboard\n\n');
    const client = {
      id: url.searchParams.get('client') || 'anon',
      res,
      invite: granted.invite || null,
    };
    board.clients.add(client);
    res.write(`data: ${JSON.stringify({
      type: 'hello',
      doc: board.doc,
      cursor: board.cursor,
      guests: guestsOf(board),
    })}\n\n`);
    broadcastPresence(board);
    const ping = setInterval(() => {
      try { res.write(': ping\n\n'); } catch { /* ignore */ }
    }, 25000);
    req.on('close', () => {
      clearInterval(ping);
      board.clients.delete(client);
      broadcastPresence(board);
    });
    return undefined;
  }

  if (sub === '/presence' && req.method === 'POST') {
    const granted = access(req, url, board, 'read');
    if (granted.error) return json(res, granted.status, { error: granted.error });
    if (!granted.invite) return json(res, 200, { ok: true });
    const body = await readBody(req);
    const x = Number(body.x);
    const y = Number(body.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return json(res, 400, { error: 'x/y fehlen.' });
    send(board, {
      type: 'guest-cursor',
      guest: { id: granted.invite.id, name: granted.invite.name, color: granted.invite.color },
      x,
      y,
      at: Date.now(),
    });
    return json(res, 200, { ok: true });
  }

  if (sub === '/comments' && req.method === 'POST') {
    const granted = access(req, url, board, 'comment');
    if (granted.error) return json(res, granted.status, { error: granted.error });
    const body = await readBody(req);
    const actor = actorOf(req, granted.invite);
    const target = body.elementId
      ? board.doc.elements.find((element) => element.id === body.elementId)
      : null;
    if (body.elementId && !target) return json(res, 400, { error: 'Diese Notiz gibt es nicht mehr.' });
    const comment = normalizeComment({
      text: body.text,
      by: actor.by,
      color: granted.invite ? granted.invite.color : '#b8472f',
      author: actor.author,
      ...(target ? { elementId: target.id } : {}),
    });
    if (!comment) return json(res, 400, { error: 'Kommentar ist leer.' });
    board.doc.comments = [...board.doc.comments, comment].slice(-500);
    logActivity(board, {
      ...actor,
      action: 'comment',
      detail: target ? `Kommentar zu ${elementName(target)}` : 'Kommentar geschrieben',
      ...(target ? { targetId: target.id } : {}),
    });
    saveBoard(board);
    emitDoc(board, 'comment');
    return json(res, 201, { comment });
  }

  const commentMatch = /^\/comments\/([a-z0-9-]+)$/.exec(sub);
  if (commentMatch && req.method === 'PATCH') {
    const granted = access(req, url, board, 'write');
    if (granted.error) return json(res, granted.status, { error: granted.error });
    const comment = board.doc.comments.find((item) => item.id === commentMatch[1]);
    if (!comment) return json(res, 404, { error: 'Kommentar nicht gefunden.' });
    const body = await readBody(req);
    if (body.resolved !== undefined) comment.resolved = body.resolved !== false;
    logActivity(board, {
      ...actorOf(req, granted.invite),
      action: 'comment',
      detail: comment.resolved ? 'Kommentar erledigt' : 'Kommentar wieder geöffnet',
      ...(comment.elementId ? { targetId: comment.elementId } : {}),
    });
    saveBoard(board);
    emitDoc(board, 'comment');
    return json(res, 200, { comment });
  }

  if (sub === '/reactions' && req.method === 'POST') {
    const granted = access(req, url, board, 'comment');
    if (granted.error) return json(res, granted.status, { error: granted.error });
    const body = await readBody(req);
    const target = board.doc.elements.find((element) => element.id === body.elementId);
    if (!target) return json(res, 404, { error: 'Diese Notiz gibt es nicht mehr.' });
    const value = body.value === 'yes' ? 'yes' : body.value === 'no' ? 'no' : '';
    if (!value) return json(res, 400, { error: 'Unbekannte Reaktion.' });
    const actor = actorOf(req, granted.invite);
    const before = board.doc.reactions || [];
    const next = applyReaction(before, {
      elementId: target.id,
      value,
      by: actor.by,
      author: actor.author,
    });
    const removed = next.length < before.length;
    board.doc.reactions = next;
    logActivity(board, {
      ...actor,
      action: 'reaction',
      detail: removed
        ? `Reaktion zu ${elementName(target)} entfernt`
        : `${value === 'yes' ? 'Ja' : 'Nein'} zu ${elementName(target)}`,
      targetId: target.id,
    });
    saveBoard(board);
    emitDoc(board, 'reaction');
    return json(res, 200, { reactions: board.doc.reactions });
  }

  if (sub === '/settings' && req.method === 'PATCH') {
    if (inviteToken) return json(res, 403, { error: 'Gäste ändern keine Einstellungen.' });
    const body = await readBody(req);
    const actor = req.headers['x-agent'] === '1' ? 'agent' : 'user';
    if (board.doc.owner !== actor) {
      return json(res, 403, {
        error: `Nur der Inhaber (${board.doc.owner === 'agent' ? 'Agent' : 'Mensch'}) darf die Einstellungen ändern.`,
      });
    }
    const changes = [];
    if (body.title !== undefined) {
      const title = String(body.title).trim().slice(0, 80);
      if (title && title !== board.doc.title) {
        board.doc.title = title;
        changes.push(`Blatt in „${title}“ umbenannt`);
      }
    }
    if (body.theme !== undefined && THEMES.includes(body.theme) && body.theme !== board.doc.theme) {
      board.doc.theme = body.theme;
      changes.push(`Blattfarbe auf ${body.theme === 'dark' ? 'Dunkel' : 'Hell'} gestellt`);
    }
    if (body.tools !== undefined) {
      if (!Array.isArray(body.tools) || body.tools.length === 0) {
        return json(res, 400, { error: 'Mindestens ein Werkzeug muss aktiv bleiben.' });
      }
      const tools = sanitizeTools(body.tools);
      if (tools.join(',') !== board.doc.tools.join(',')) {
        board.doc.tools = tools;
        changes.push('Werkzeuge geändert');
      }
    }
    if (body.owner !== undefined) {
      const owner = body.owner === 'agent' ? 'agent' : 'user';
      if (owner !== board.doc.owner) {
        board.doc.owner = owner;
        changes.push(owner === 'agent' ? 'Blatt an den Agenten übergeben' : 'Blatt zurückgeholt');
      }
    }
    for (const detail of changes) {
      logActivity(board, { ...actorOf(req, invite), action: 'settings', detail });
    }
    saveBoard(board);
    emitDoc(board, String(body.clientId || 'ui'));
    return json(res, 200, { doc: board.doc });
  }

  if (sub === '/agent' && req.method === 'POST') {
    if (inviteToken) return json(res, 403, { error: 'Gäste steuern den eingebauten Agenten nicht.' });
    const body = await readBody(req);
    const steps = Array.isArray(body.steps) ? body.steps.slice(0, 120) : [];
    const result = await performAgent(board, steps);
    return json(res, 200, result);
  }

  if (sub === '/assistant' && req.method === 'POST') {
    if (inviteToken) return json(res, 403, { error: 'Der eingebaute Agent gehört dem Inhaber.' });
    if (board.brainBusy) return json(res, 409, { error: 'Der Agent denkt noch. Bitte einen Moment.' });
    const body = await readBody(req);
    const prompt = String(body.prompt || '').trim().slice(0, 2000);
    if (!prompt) return json(res, 400, { error: 'Die Anfrage ist leer.' });
    board.brainBusy = true;
    try {
      const related = board.doc.workspace
        ? [...boards.values()].filter((item) => item.id !== id && item.doc.workspace === board.doc.workspace)
        : [];
      const workspace = related.slice(0, 6).map((item) => ({
        title: item.doc.title,
        notes: (item.doc.elements || [])
          .filter((element) => element.type === 'note' || element.type === 'text')
          .map((element) => String(element.text || ''))
          .filter(Boolean)
          .slice(0, 5)
          .map((value) => value.slice(0, 600)),
      }));
      const reply = await askAgent({ doc: board.doc, workspace, prompt });
      const userMessage = normalizeChatMessage({ role: 'user', text: prompt });
      const agentMessage = normalizeChatMessage({ role: 'agent', text: reply.message });
      board.doc.chat = [...(board.doc.chat || []), userMessage, agentMessage].filter(Boolean).slice(-80);
      for (const item of board.doc.agentRuns || []) {
        if (item.status === 'pending') item.status = 'discarded';
      }
      const run = normalizeAgentRun({
        prompt,
        message: reply.message,
        speech: reply.speech,
        actions: reply.actions,
        model: reply.model,
        status: 'pending',
      });
      board.doc.agentRuns = [run, ...(board.doc.agentRuns || [])].slice(0, 30);
      logActivity(board, {
        by: 'Agent',
        author: 'agent',
        action: 'agent',
        detail: `Agent gefragt: ${prompt.replace(/\s+/g, ' ').slice(0, 70)}`,
      });
      saveBoard(board);
      emitDoc(board, 'assistant');

      let applied = null;
      if (body.autoApply === true) applied = await applyAgentRun(board, run);
      return json(res, 200, {
        runId: run.id,
        message: reply.message,
        speech: reply.speech,
        actions: run.actions,
        model: reply.model,
        userMessage,
        agentMessage,
        ...(applied ? { added: applied.added } : {}),
      });
    } catch (error) {
      return json(res, error.status || 502, { error: error.message || 'Der Agent konnte nicht antworten.' });
    } finally {
      board.brainBusy = false;
    }
  }

  if (sub === '/assistant/apply' && req.method === 'POST') {
    if (inviteToken) return json(res, 403, { error: 'Der eingebaute Agent gehört dem Inhaber.' });
    const body = await readBody(req);
    const run = (board.doc.agentRuns || []).find((item) => item.id === body.runId);
    if (!run) return json(res, 404, { error: 'Diesen Vorschlag gibt es nicht mehr.' });
    try {
      const result = await applyAgentRun(board, run);
      return json(res, 200, result);
    } catch (error) {
      return json(res, error.status || 500, { error: error.message });
    }
  }

  if (sub === '/assistant/discard' && req.method === 'POST') {
    if (inviteToken) return json(res, 403, { error: 'Der eingebaute Agent gehört dem Inhaber.' });
    const body = await readBody(req);
    const run = (board.doc.agentRuns || []).find((item) => item.id === body.runId);
    if (!run) return json(res, 404, { error: 'Diesen Vorschlag gibt es nicht mehr.' });
    if (run.status !== 'pending') return json(res, 409, { error: 'Dieser Vorschlag ist nicht mehr offen.' });
    run.status = 'discarded';
    logActivity(board, { by: 'Agent', author: 'agent', action: 'agent', detail: 'Vorschlag verworfen' });
    saveBoard(board);
    emitDoc(board, 'assistant');
    return json(res, 200, { ok: true, runId: run.id, status: run.status });
  }

  if (sub === '/assistant/undo' && req.method === 'POST') {
    if (inviteToken) return json(res, 403, { error: 'Der eingebaute Agent gehört dem Inhaber.' });
    const body = await readBody(req);
    const run = (board.doc.agentRuns || []).find((item) => item.id === body.runId);
    if (!run) return json(res, 404, { error: 'Diesen Lauf gibt es nicht mehr.' });
    if (run.status !== 'accepted') return json(res, 409, { error: 'Dieser Lauf lässt sich nicht zurücknehmen.' });
    const ids = new Set(run.elementIds || []);
    const before = (board.doc.elements || []).length;
    board.doc.elements = (board.doc.elements || []).filter((element) => !ids.has(element.id));
    board.doc.comments = sanitizeCommentAnchors(board.doc.comments, board.doc.elements);
    board.doc.reactions = (board.doc.reactions || []).filter((reaction) => !ids.has(reaction.elementId));
    run.status = 'undone';
    run.undoneAt = new Date().toISOString();
    logActivity(board, {
      by: 'Agent',
      author: 'agent',
      action: 'agent',
      detail: `Agentenrunde rückgängig gemacht (${before - board.doc.elements.length} ${before - board.doc.elements.length === 1 ? 'Element' : 'Elemente'})`,
    });
    saveBoard(board);
    emitDoc(board, 'assistant');
    return json(res, 200, { ok: true, runId: run.id, removed: before - board.doc.elements.length });
  }

  return json(res, 404, { error: 'Not found' });
}

async function serveStatic(pathname, res) {
  let rel = pathname === '/' ? '/index.html' : pathname;
  try { rel = decodeURIComponent(rel); } catch { /* ignore */ }
  const file = path.join(PUBLIC_DIR, path.normalize(rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) {
    return text(res, 403, 'Forbidden');
  }
  try {
    const data = await fs.promises.readFile(file);
    const type = MIME[path.extname(file)] || 'application/octet-stream';
    res.writeHead(200, {
      'content-type': type,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    });
    res.end(data);
  } catch {
    text(res, 404, 'Not found');
  }
}

function watchBoards() {
  try {
    fs.watch(BOARD_DIR, (event, filename) => {
      if (!filename || !filename.endsWith('.board.md')) return;
      const id = filename.slice(0, -'.board.md'.length);
      const board = boards.get(id);
      if (!board) return;
      clearTimeout(board.watchTimer);
      board.watchTimer = setTimeout(() => {
        try {
          const source = fs.readFileSync(board.file, 'utf8');
          if (source === board.text) return;
          const doc = parseBoard(source, id);
          board.doc = doc;
          board.text = source;
          emitDoc(board, 'file');
        } catch {
          // File may be mid-write; the next event or reload will catch up.
        }
      }, 120);
    });
  } catch (error) {
    console.warn('Board watch failed:', error.message);
  }
}

async function main() {
  loadStores();
  loadBoards();
  watchBoards();

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    try {
      if (url.pathname.startsWith('/j/')) {
        await serveStatic('/index.html', res);
      } else if (url.pathname.startsWith('/api/')) {
        await handleApi(req, res, url);
      } else {
        await serveStatic(url.pathname, res);
      }
    } catch (error) {
      if (!res.headersSent) {
        json(res, error.status || 500, { error: error.message || 'Server error' });
      } else {
        try { res.end(); } catch { /* ignore */ }
      }
    }
  });

  server.listen(PORT, HOST, () => {
    const lan = lanAddress();
    console.log(`inkboard ${VERSION} → http://localhost:${PORT}`);
    if (lan) console.log(`LAN → http://${lan}:${PORT}`);
    console.log(`boards: ${boards.size} · workspaces: ${workspaces.length} · folder: ${BOARD_DIR}`);
  });
}

main();
