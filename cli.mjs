#!/usr/bin/env node
/**
 * inkboard CLI — the agent's hand on the board.
 *
 * Every mutating command is expressed as a small animation script, so the
 * human sees the agent cursor travel and draw instead of elements popping in.
 */
const BASE = process.env.INKBOARD_URL || `http://127.0.0.1:${process.env.PORT || 4780}`;
const INVITE = process.env.INKBOARD_INVITE || '';

function parseArgs(argv) {
  const pos = [];
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[key] = next;
        i += 1;
      } else {
        flags[key] = true;
      }
    } else {
      pos.push(arg);
    }
  }
  return { pos, flags };
}

function fail(message) {
  console.error(`✕ ${message}`);
  process.exit(1);
}

async function api(method, path, body, { agent = false } = {}) {
  let response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(agent ? { 'x-agent': '1' } : {}),
        ...(INVITE ? { 'x-invite': INVITE } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    fail(`Kein Server unter ${BASE}. Starte ihn mit "npm start" im Ordner inkboard/.`);
  }
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
  if (!response.ok) fail(data?.error || `HTTP ${response.status}`);
  return data;
}

async function listBoards() {
  const data = await api('GET', '/api/boards');
  return data.boards || [];
}

async function resolveBoard(id) {
  if (!id) fail('Board-ID fehlt. "node cli.mjs list" zeigt alle Boards.');
  const boards = await listBoards();
  if (boards.some((b) => b.id === id)) return id;
  const matches = boards.filter((b) => b.id.startsWith(id) || b.title.toLowerCase().includes(id.toLowerCase()));
  if (matches.length === 1) return matches[0].id;
  if (!matches.length) fail(`Board "${id}" nicht gefunden.`);
  fail(`"${id}" ist mehrdeutig: ${matches.map((m) => m.id).join(', ')}`);
  return null;
}

async function sendSteps(id, steps) {
  if (!INVITE) {
    return api('POST', `/api/boards/${id}/agent`, { steps });
  }
  // A guest cannot drive the built-in agent. Apply the same script directly to
  // the document and show the guest cursor through the presence endpoint.
  const doc = await api('GET', `/api/boards/${id}`);
  const added = [];
  for (const step of steps) {
    if (step.op === 'move') {
      await api('POST', `/api/boards/${id}/presence`, { x: step.x, y: step.y }).catch(() => {});
    } else if (step.op === 'add' && step.element) {
      const element = {
        ...step.element,
        id: step.element.id || `g${Date.now().toString(36)}${added.length}`,
        author: 'user',
        created: new Date().toISOString(),
      };
      doc.elements.push(element);
      added.push(element.id);
    } else if (step.op === 'erase') {
      doc.elements = doc.elements.filter((element) => element.id !== step.id);
    } else if (step.op === 'clear') {
      doc.elements = step.scope === 'all'
        ? []
        : doc.elements.filter((element) => element.author !== 'agent');
    }
  }
  await api('PUT', `/api/boards/${id}`, { doc, clientId: 'cli-guest' });
  return { ok: true, added };
}

function fmtBox(box) {
  if (!box) return '—';
  return `${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.w)}×${Math.round(box.h)}`;
}

function num(value, name) {
  const n = Number(value);
  if (!Number.isFinite(n)) fail(`${name} muss eine Zahl sein (war: ${value})`);
  return n;
}

function pointsFrom(text) {
  if (!text) fail('Punkte fehlen, z. B. "10,10 60,40 120,30".');
  const points = text
    .split(/[\s;]+/)
    .filter(Boolean)
    .map((pair) => pair.split(',').map(Number))
    .filter((pair) => pair.length === 2 && pair.every(Number.isFinite));
  if (points.length < 2) fail('Mindestens zwei Punkte im Format x,y angeben.');
  return points;
}

async function main() {
  const [, , command, ...rest] = process.argv;
  const { pos, flags } = parseArgs(rest);

  if (!command || command === 'help' || command === '--help') {
    console.log(`inkboard CLI

  list                                  Boards auflisten
  show <board> [--json]                 Zustand + Elemente lesen
  comments <board>                      Kommentare lesen
  comment <board> <text>                Kommentar schreiben
  move <board> <x> <y>                  Cursor bewegen
  say  <board> <text> [--at x,y]        Sprechblase zeigen
  note <board> <x> <y> <text>           Haftnotiz setzen
  text <board> <x> <y> <text>           Markdown-Text setzen
  stroke <board> "x,y x,y …"            Freihandlinie zeichnen
  rect <board> <x> <y> <w> <h>          Rechteck zeichnen
  ellipse <board> <x> <y> <w> <h>       Kreis zeichnen
  arrow <board> <x1> <y1> <x2> <y2>     Pfeil zeichnen
  frame <board> <x> <y> <w> <h>         Bereich zeichnen (--title "Ideen")
  sticker <board> <x> <y> <emoji>       Sticker setzen
  pulse <board> <x> <y> <w> <h>         Bereich kurz hervorheben
  erase <board> <elementId>             Element löschen
  clear <board> [--all]                 Agent-Spuren (oder alles) löschen
  analyze <board>                       Modell fragen und Vorschlag übernehmen
  settings <board> [--title …] [--theme light|dark]
                   [--tools pen,note,…]
                   [--owner user|agent]
  play <board> <file.json>              Steps aus Datei abspielen

Server: ${BASE}
Gast:   INKBOARD_INVITE=<token> node cli.mjs …`);
    return;
  }

  if (command === 'list') {
    const boards = await listBoards();
    if (!boards.length) {
      console.log('Noch keine Boards. Im Browser unter ' + BASE + ' eines anlegen.');
      return;
    }
    for (const b of boards) {
      console.log(`${b.id.padEnd(28)} ${String(b.count).padStart(3)} el  ${b.owner.padEnd(5)}  ${b.theme.padEnd(5)}  ${b.title}${b.workspaceName ? `  [${b.workspaceName}]` : ''}`);
    }
    return;
  }

  if (command === 'show') {
    const id = await resolveBoard(pos[0]);
    const doc = await api('GET', `/api/boards/${id}`);
    if (flags.json) {
      console.log(JSON.stringify(doc, null, 2));
      return;
    }
    console.log(`Board   ${doc.title}  (${doc.id})`);
    console.log(`Inhaber ${doc.owner === 'agent' ? 'Agent' : 'Mensch'}   Theme ${doc.theme}   Rev ${doc.rev}`);
    if (doc.workspace) console.log(`Mappe   ${doc.workspace}`);
    console.log(`Tools   ${doc.tools.join(', ')}`);
    console.log(`Elemente ${doc.elements.length}   Kommentare ${(doc.comments || []).filter((c) => !c.resolved).length} offen`);
    if (!doc.elements.length) return;
    console.log('');
    for (const el of doc.elements) {
      const box = fmtBox(bboxOf(el));
      let detail = '';
      if (el.type === 'note' || el.type === 'text') {
        detail = JSON.stringify(String(el.text || '').replace(/\s+/g, ' ').slice(0, 60));
      } else if (el.type === 'stroke') {
        detail = `${el.points.length} Punkte`;
      } else if (el.type === 'sticker') {
        detail = el.emoji;
      }
      console.log(`${el.id.padEnd(11)} ${el.type.padEnd(7)} ${el.author === 'agent' ? 'agent' : 'user '}  ${box.padEnd(22)} ${detail}`);
    }
    const bounds = doc.elements.map(bboxOf).filter(Boolean);
    if (bounds.length) {
      const minX = Math.min(...bounds.map((b) => b.x));
      const minY = Math.min(...bounds.map((b) => b.y));
      const maxX = Math.max(...bounds.map((b) => b.x + b.w));
      const maxY = Math.max(...bounds.map((b) => b.y + b.h));
      console.log(`\nBereich ${Math.round(minX)},${Math.round(minY)} → ${Math.round(maxX)},${Math.round(maxY)}`);
    }
    return;
  }

  if (command === 'comments') {
    const id = await resolveBoard(pos[0]);
    const doc = await api('GET', `/api/boards/${id}`);
    const comments = doc.comments || [];
    if (!comments.length) {
      console.log('Noch keine Kommentare.');
      return;
    }
    for (const comment of comments) {
      console.log(`${comment.resolved ? '✓' : '•'} ${comment.by} · ${comment.created.slice(0, 16).replace('T', ' ')}`);
      console.log(`  ${comment.text.replace(/\n/g, '\n  ')}`);
    }
    return;
  }

  if (command === 'comment') {
    const id = await resolveBoard(pos[0]);
    const message = pos.slice(1).join(' ');
    if (!message) fail('Kommentartext fehlt.');
    const result = await api('POST', `/api/boards/${id}/comments`, { text: message });
    console.log(`✓ Kommentar von ${result.comment.by}`);
    return;
  }

  if (command === 'play') {
    const id = await resolveBoard(pos[0]);
    if (!pos[1]) fail('JSON-Datei mit Steps fehlt.');
    const fs = await import('node:fs');
    const parsed = JSON.parse(fs.readFileSync(pos[1], 'utf8'));
    const steps = Array.isArray(parsed) ? parsed : parsed.steps;
    if (!Array.isArray(steps)) fail('Die Datei enthält kein Steps-Array.');
    const result = await sendSteps(id, steps);
    console.log(`✓ ${steps.length} Schritte abgespielt${result.added?.length ? `, ${result.added.length} Element(e)` : ''}`);
    return;
  }

  if (command === 'analyze') {
    const id = await resolveBoard(pos[0]);
    const prompt = 'Lies das Blatt aufmerksam. Beschreibe in drei bis fünf Sätzen, was du siehst, was fehlt und welchen nächsten Schritt du vorschlägst. Wenn es sinnvoll ist, markiere die wichtigste Stelle oder ergänze eine kurze Notiz.';
    const result = await api('POST', `/api/boards/${id}/assistant`, { prompt });
    console.log(result.message.replace(/\*\*/g, ''));
    const applied = await api('POST', `/api/boards/${id}/assistant/apply`, { runId: result.runId });
    const count = applied.added ? applied.added.length : 0;
    console.log(`\n→ ${count} Aktion${count === 1 ? '' : 'en'} aufs Blatt gezeichnet.`);
    return;
  }

  // Every remaining command needs a board.
  const id = await resolveBoard(pos[0]);
  const args = pos.slice(1);

  if (command === 'settings') {
    const body = {};
    if (flags.title !== undefined) body.title = String(flags.title);
    if (flags.theme !== undefined) body.theme = String(flags.theme);
    if (flags.tools !== undefined) body.tools = String(flags.tools).split(',').map((s) => s.trim());
    if (flags.owner !== undefined) body.owner = String(flags.owner);
    const result = await api('PATCH', `/api/boards/${id}/settings`, body, { agent: true });
    console.log(`✓ Einstellungen gespeichert · Inhaber ${result.doc.owner} · Theme ${result.doc.theme} · ${result.doc.tools.join(', ')}`);
    return;
  }

  if (command === 'move') {
    await sendSteps(id, [{ op: 'move', x: num(args[0], 'x'), y: num(args[1], 'y'), ms: Number(flags.ms) || undefined }]);
    console.log(`✓ Cursor → ${args[0]},${args[1]}`);
    return;
  }

  if (command === 'say') {
    const message = args.join(' ');
    if (!message) fail('Text fehlt.');
    const at = flags.at ? String(flags.at).split(',').map(Number) : null;
    await sendSteps(id, [{
      op: 'say',
      text: message,
      ms: Number(flags.ms) || undefined,
      ...(at && at.length === 2 && at.every(Number.isFinite) ? { x: at[0], y: at[1] } : {}),
    }]);
    console.log('✓ Sprechblase');
    return;
  }

  if (command === 'note' || command === 'text') {
    const x = num(args[0], 'x');
    const y = num(args[1], 'y');
    const message = args.slice(2).join(' ');
    if (!message) fail('Text fehlt.');
    const element = command === 'note'
      ? { type: 'note', x, y, w: Number(flags.w) || 240, h: 150, text: message, fill: flags.fill || 'yellow' }
      : { type: 'text', x, y, w: Number(flags.w) || 320, text: message, size: Number(flags.size) || 18 };
    const result = await sendSteps(id, [{ op: 'add', element }]);
    console.log(`✓ ${command} ${result.added?.[0] || ''}`);
    return;
  }

  if (command === 'stroke') {
    const points = pointsFrom(args.join(' '));
    const result = await sendSteps(id, [{
      op: 'add',
      element: {
        type: 'stroke',
        points,
        color: flags.color || 'ink',
        width: Number(flags.width) || 2.4,
      },
    }]);
    console.log(`✓ stroke ${result.added?.[0] || ''} (${points.length} Punkte)`);
    return;
  }

  if (command === 'rect' || command === 'ellipse') {
    const [x, y, w, h] = args.slice(0, 4).map((v, i) => num(v, ['x', 'y', 'w', 'h'][i]));
    const result = await sendSteps(id, [{
      op: 'add',
      element: {
        type: command,
        x, y, w, h,
        color: flags.color || 'ink',
        width: Number(flags.width) || 2,
        fill: flags.fill || 'none',
      },
    }]);
    console.log(`✓ ${command} ${result.added?.[0] || ''}`);
    return;
  }

  if (command === 'frame') {
    const [x, y, w, h] = args.slice(0, 4).map((v, i) => num(v, ['x', 'y', 'w', 'h'][i]));
    const result = await sendSteps(id, [{
      op: 'add',
      element: {
        type: 'frame',
        x, y, w, h,
        title: flags.title || 'Bereich',
        color: flags.color || 'ink',
      },
    }]);
    console.log(`✓ frame ${result.added?.[0] || ''}`);
    return;
  }

  if (command === 'arrow') {
    const [x1, y1, x2, y2] = args.slice(0, 4).map((v, i) => num(v, ['x1', 'y1', 'x2', 'y2'][i]));
    const result = await sendSteps(id, [{
      op: 'add',
      element: { type: 'arrow', x: x1, y: y1, x2, y2, color: flags.color || 'ink', width: Number(flags.width) || 2 },
    }]);
    console.log(`✓ arrow ${result.added?.[0] || ''}`);
    return;
  }

  if (command === 'sticker') {
    const x = num(args[0], 'x');
    const y = num(args[1], 'y');
    const emoji = args[2] || '✨';
    const result = await sendSteps(id, [{
      op: 'add',
      element: { type: 'sticker', x, y, emoji, size: Number(flags.size) || 46 },
    }]);
    console.log(`✓ sticker ${result.added?.[0] || ''}`);
    return;
  }

  if (command === 'pulse') {
    const [x, y, w, h] = args.slice(0, 4).map((v, i) => num(v, ['x', 'y', 'w', 'h'][i]));
    await sendSteps(id, [{ op: 'pulse', x, y, w, h, ms: Number(flags.ms) || 1600 }]);
    console.log('✓ Hervorhebung');
    return;
  }

  if (command === 'erase') {
    if (!args[0]) fail('Element-ID fehlt.');
    await sendSteps(id, [{ op: 'erase', id: args[0] }]);
    console.log(`✓ ${args[0]} gelöscht`);
    return;
  }

  if (command === 'clear') {
    await sendSteps(id, [{ op: 'clear', scope: flags.all ? 'all' : 'agent' }]);
    console.log(flags.all ? '✓ Board geleert' : '✓ Agent-Spuren entfernt');
    return;
  }

  fail(`Unbekannter Befehl "${command}". "node cli.mjs help" zeigt alle Befehle.`);
}

function bboxOf(el) {
  if (el.type === 'stroke') {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of el.points) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }
  if (el.type === 'arrow') {
    return { x: Math.min(el.x, el.x2), y: Math.min(el.y, el.y2), w: Math.abs(el.x2 - el.x), h: Math.abs(el.y2 - el.y) };
  }
  if (el.type === 'sticker') {
    return { x: el.x - el.size / 2, y: el.y - el.size / 2, w: el.size, h: el.size };
  }
  return { x: el.x, y: el.y, w: el.w, h: el.h };
}

main().catch((error) => fail(error.stack || error.message));
