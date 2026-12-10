/* inkboard: shared canvas for a human and an agent. */
(function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const TOOLS = [
    { id: 'select', label: 'Auswählen', key: 'V', icon: 'i-select', hint: 'Klicken wählt · Ziehen verschiebt · Doppelklick bearbeitet' },
    { id: 'pen', label: 'Stift', key: 'P', icon: 'i-pen', hint: 'Ziehen zum Zeichnen' },
    { id: 'note', label: 'Notiz', key: 'N', icon: 'i-note', hint: 'Klicken setzt eine Haftnotiz · Markdown wird unterstützt' },
    { id: 'text', label: 'Text', key: 'T', icon: 'i-text', hint: 'Klicken setzt einen Textblock · Markdown wird unterstützt' },
    { id: 'rect', label: 'Rechteck', key: 'R', icon: 'i-rect', hint: 'Ziehen für ein Rechteck' },
    { id: 'ellipse', label: 'Kreis', key: 'O', icon: 'i-ellipse', hint: 'Ziehen für einen Kreis' },
    { id: 'arrow', label: 'Pfeil', key: 'A', icon: 'i-arrow', hint: 'Ziehen für einen Pfeil' },
    { id: 'frame', label: 'Bereich', key: 'F', icon: 'i-frame', hint: 'Ziehen für einen Rahmen · Doppelklick benennt ihn' },
    { id: 'sticker', label: 'Sticker', key: 'S', icon: 'i-sticker', hint: 'Klicken setzt den gewählten Sticker' },
    { id: 'eraser', label: 'Radierer', key: 'X', icon: 'i-eraser', hint: 'Klicken oder ziehen zum Löschen' },
  ];
  const TOOL_BY_ID = new Map(TOOLS.map((t) => [t.id, t]));
  const SHORTCUTS = { v: 'select', p: 'pen', n: 'note', t: 'text', r: 'rect', o: 'ellipse', a: 'arrow', f: 'frame', s: 'sticker', x: 'eraser' };
  const NOTE_FILLS = {
    yellow: '#f0dfb4', coral: '#eed3ca', mint: '#d8e4d2', lilac: '#e2dbe8', blue: '#d4e0e8',
  };
  const NOTE_CYCLE = ['yellow', 'mint', 'lilac', 'blue'];
  const ICON_PAPER = new Image();
  ICON_PAPER.src = '/images/icons/icon-paper.png';
  const PALETTES = {
    light: { paper: '#f4f0e6', ink: '#1c1c1e', dot: 'rgba(28,28,30,0.13)' },
    dark: { paper: '#141516', ink: '#ece6d8', dot: 'rgba(236,230,216,0.13)' },
  };
  const INK_CHOICES = [
    { id: 'ink', label: 'Tinte' },
    { id: 'coral', label: 'Koralle', light: '#b8472f', dark: '#d3694d' },
    { id: 'blue', label: 'Indigo', light: '#2f4a6b', dark: '#8ba6c4' },
    { id: 'green', label: 'Salbei', light: '#4f6b4a', dark: '#9dbb96' },
    { id: 'amber', label: 'Ocker', light: '#9a6a2f', dark: '#d6a45f' },
  ];
  const EMOJIS = ['✨', '🔥', '💡', '👀', '✅', '❓', '🧠', '🚀', '🍋', '🫠', '🪄', '📌'];
  const TEMPLATES = [
    { id: 'starter', name: 'Willkommen', description: 'Ein kurzer Einstieg mit Tipps.' },
    { id: 'blank', name: 'Leeres Blatt', description: 'Ganz ohne Struktur.' },
    { id: 'plan', name: 'Projektplan', description: 'Jetzt, als Nächstes, später.' },
    { id: 'retro', name: 'Retrospektive', description: 'Gut, schlecht, Ideen.' },
    { id: 'ideas', name: 'Ideensammlung', description: 'Ideen, Favoriten, Später in drei Bereichen.' },
    { id: 'debug', name: 'Debugging', description: 'Symptom, Hypothese, Test.' },
    { id: 'architektur', name: 'Architektur', description: 'Client, Server, Daten.' },
  ];
  const GUEST_COLORS = ['#b8472f', '#2f4a6b', '#4f6b4a', '#9a6a2f', '#6b5578'];
  const GUEST_COLOR_NAMES = ['Koralle', 'Indigo', 'Salbei', 'Ocker', 'Pflaume'];

  const state = {
    clientId: 'c_' + Math.random().toString(36).slice(2, 10),
    boards: [],
    workspaces: [],
    doc: null,
    guest: null,
    guests: [],
    guestCursors: new Map(),
    canWrite: true,
    canComment: true,
    readOnly: false,
    tool: 'select',
    inkColor: 'ink',
    emoji: '✨',
    view: { x: 120, y: 100, s: 1 },
    selection: null,
    editingId: null,
    editOriginal: '',
    nodes: new Map(),
    history: [],
    future: [],
    pending: new Set(),
    pendingTimers: new Map(),
    cursor: { x: 160, y: 120, vis: false, idle: false },
    queue: [],
    playing: false,
    queueEpoch: 0,
    assistantBusy: false,
    assistantPending: '',
    assistantError: '',
    brain: null,
    commentFilter: null,
    commentTarget: null,
    collabTab: 'comments',
    agentStatus: '',
    statusTimer: null,
    ghostShapes: [],
    ghostSuppressedRun: null,
    ghostShownFor: null,
    assistantHelp: false,
    interaction: null,
    draft: null,
    livePath: null,
    pulse: null,
    dirty: false,
    saveTimer: null,
    es: null,
    opened: false,
    fitPending: false,
    spaceDown: false,
    swallowPointer: false,
    bubbleTimer: null,
    idleTimer: null,
    suppressHash: false,
  };

  const dom = {};

  /* ------------------------------------------------------------------ utils */

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const uid = () => 'e' + Math.random().toString(36).slice(2, 9);

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function icon(name, cls) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'icon' + (cls ? ' ' + cls : ''));
    const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#' + name);
    svg.appendChild(use);
    return svg;
  }

  async function api(method, path, body) {
    const headers = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (state.guest) headers['x-invite'] = state.guest.token;
    const res = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      let message = 'Fehler ' + res.status;
      try { message = (await res.json()).error || message; } catch { /* ignore */ }
      throw new Error(message);
    }
    if (res.status === 204) return null;
    return res.json();
  }

  function relTime(iso) {
    const then = new Date(iso).getTime();
    if (!Number.isFinite(then)) return '';
    const minutes = Math.round((Date.now() - then) / 60000);
    if (minutes < 1) return 'gerade eben';
    if (minutes < 60) return `vor ${minutes} Min.`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `vor ${hours} Std.`;
    const days = Math.round(hours / 24);
    if (days < 30) return `vor ${days} Tg.`;
    return new Date(iso).toLocaleDateString('de-DE');
  }

  function toast(message) {
    const node = el('div', 'toast', message);
    dom.toastRoot.appendChild(node);
    setTimeout(() => {
      node.classList.add('out');
      setTimeout(() => node.remove(), 260);
    }, 2600);
  }

  function resolveColor(value, theme) {
    if (!value) return PALETTES[theme].ink;
    if (value === 'ink') return PALETTES[theme].ink;
    if (value === 'agent' || value === 'accent') return theme === 'dark' ? '#d3694d' : '#b8472f';
    const choice = INK_CHOICES.find((c) => c.id === value);
    if (choice) return choice[theme === 'dark' ? 'dark' : 'light'] || PALETTES[theme].ink;
    return value;
  }

  function themeNow() {
    return state.doc ? state.doc.theme : 'light';
  }

  /* ----------------------------------------------------------------- lobby */

  async function refreshBoards() {
    try {
      const data = await api('GET', '/api/boards');
      state.boards = data.boards || [];
      if (!state.guest) {
        try {
          const ws = await api('GET', '/api/workspaces');
          state.workspaces = ws.workspaces || [];
        } catch {
          state.workspaces = [];
        }
      }
      renderBoardGrid();
      const health = await api('GET', '/api/health');
      state.brain = health.brain || null;
      dom.lobbyHealth.textContent = `online · v${health.version}`;
    } catch (error) {
      dom.lobbyHealth.textContent = error.message || 'Server nicht erreichbar';
    }
  }

  function boardCard(board) {
    const card = el('button', 'board-card');
    card.type = 'button';
    const canvas = document.createElement('canvas');
    canvas.className = 'board-preview' + (board.theme === 'dark' ? ' dark' : '');
    canvas.width = 520;
    canvas.height = 310;
    card.appendChild(canvas);

    const meta = el('div', 'board-meta');
    meta.appendChild(el('div', 'board-title', board.title));
    const sub = el('div', 'board-sub');
    if (board.owner === 'agent') sub.appendChild(el('span', 'agent-dot'));
    if (state.guest && board.workspaceName) {
      sub.appendChild(el('span', 'board-workspace', board.workspaceName));
      sub.appendChild(el('span', 'dot'));
    }
    sub.appendChild(el('span', '', `${board.count} ${board.count === 1 ? 'Element' : 'Elemente'}`));
    if (board.comments) {
      sub.appendChild(el('span', 'dot'));
      sub.appendChild(el('span', '', `${board.comments} ${board.comments === 1 ? 'Kommentar' : 'Kommentare'}`));
    }
    sub.appendChild(el('span', 'dot'));
    sub.appendChild(el('span', '', relTime(board.updated)));
    meta.appendChild(sub);
    card.appendChild(meta);

    card.addEventListener('click', () => openBoard(board.id));
    paintPreview(canvas, board);
    return card;
  }

  function newBoardCard() {
    const newCard = el('button', 'new-card');
    newCard.type = 'button';
    const art = document.createElement('img');
    art.className = 'new-card-art';
    art.src = '/images/icons/icon-paper.png';
    art.alt = '';
    newCard.appendChild(art);
    newCard.appendChild(el('span', 'new-card-label', 'Neues Blatt'));
    newCard.addEventListener('click', openCreate);
    return newCard;
  }

  function renderBoardGrid() {
    const grid = dom.boardGrid;
    grid.innerHTML = '';
    dom.boardTotal.textContent = state.boards.length ? `(${state.boards.length})` : '';
    if (dom.heroMeta) {
      if (state.guest) {
        dom.heroMeta.textContent = 'Gastzugang';
      } else {
        const boards = state.boards.length;
        const workspaces = state.workspaces.length;
        dom.heroMeta.textContent = `${boards} ${boards === 1 ? 'Blatt' : 'Blätter'} · ${workspaces} ${workspaces === 1 ? 'Mappe' : 'Mappen'} · lokal`;
      }
    }
    const isGuest = !!state.guest;
    dom.newBoardBtn.classList.toggle('hidden', isGuest);
    dom.newWorkspaceBtn.classList.toggle('hidden', isGuest);
    dom.heroActions?.classList.toggle('hidden', isGuest);

    if (isGuest) {
      const kind = state.guest.invite.scopeType === 'workspace' ? 'Mappe' : 'Blatt';
      dom.lobbyContext.textContent = `${kind} · ${state.guest.scopeName} · Gast: ${state.guest.invite.name}`;
      dom.lobbyContext.classList.remove('hidden');
    } else {
      dom.lobbyContext.classList.add('hidden');
    }

    if (!state.boards.length) {
      if (!isGuest) grid.appendChild(newBoardCard());
      return;
    }

    if (!isGuest && state.workspaces.length) {
      grid.classList.add('grouped');
      const groups = new Map();
      for (const workspace of state.workspaces) {
        groups.set(workspace.id, { name: workspace.name, color: workspace.color, boards: [] });
      }
      groups.set('', { name: 'Ohne Mappe', color: 'muted', boards: [] });
      for (const board of state.boards) {
        const group = groups.get(board.workspace) || groups.get('');
        group.boards.push(board);
      }

      for (const [id, group] of groups) {
        if (!group.boards.length) continue;
        const section = el('section', 'ws-section');
        const head = el('div', 'ws-head');
        const dot = el('span', 'ws-dot');
        dot.dataset.color = group.color || 'muted';
        if (group.color === 'muted') dot.style.opacity = '0.3';
        head.appendChild(dot);
        head.appendChild(el('span', '', group.name));
        head.appendChild(el('span', 'muted', `${group.boards.length}`));
        section.appendChild(head);
        const inner = el('div', 'board-grid');
        for (const board of group.boards) inner.appendChild(boardCard(board));
        if (id === '') inner.appendChild(newBoardCard());
        section.appendChild(inner);
        grid.appendChild(section);
      }

      if (!grid.querySelector('.new-card')) {
        const last = grid.querySelector('.ws-section:last-child .board-grid');
        if (last) last.appendChild(newBoardCard());
        else grid.appendChild(newBoardCard());
      }
    } else {
      grid.classList.remove('grouped');
      for (const board of state.boards) grid.appendChild(boardCard(board));
      if (!isGuest) grid.appendChild(newBoardCard());
    }
  }

  function paintPreview(canvas, board) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const theme = board.theme === 'dark' ? 'dark' : 'light';
    const pal = PALETTES[theme];
    ctx.fillStyle = pal.paper;
    ctx.fillRect(0, 0, w, h);

    const elements = board.preview || [];
    if (!elements.length) {
      if (ICON_PAPER.complete && ICON_PAPER.naturalWidth) {
        const size = Math.min(62, w * 0.14);
        ctx.save();
        ctx.globalAlpha = 0.9;
        ctx.drawImage(ICON_PAPER, (w - size) / 2, h / 2 - size - 4, size, size);
        ctx.restore();
      }
      ctx.fillStyle = theme === 'dark' ? 'rgba(236,232,223,.55)' : 'rgba(25,27,33,.5)';
      ctx.font = '500 18px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('Noch leer', w / 2, h / 2 + 28);
      return;
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const element of elements) {
      const box = previewBox(element);
      minX = Math.min(minX, box.x);
      minY = Math.min(minY, box.y);
      maxX = Math.max(maxX, box.x + box.w);
      maxY = Math.max(maxY, box.y + box.h);
    }
    const bw = Math.max(1, maxX - minX);
    const bh = Math.max(1, maxY - minY);
    const scale = Math.min((w - 70) / bw, (h - 60) / bh, 1.1);
    ctx.save();
    ctx.translate((w - bw * scale) / 2 - minX * scale, (h - bh * scale) / 2 - minY * scale);
    ctx.scale(scale, scale);

    for (const element of elements) {
      const color = resolveColor(element.color, theme);
      if (element.type === 'stroke' && element.points && element.points.length > 1) {
        ctx.strokeStyle = color;
        ctx.lineWidth = (element.width || 2) / Math.max(scale, 0.01) * 0.9;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(element.points[0][0], element.points[0][1]);
        for (let i = 1; i < element.points.length; i += 1) {
          ctx.lineTo(element.points[i][0], element.points[i][1]);
        }
        ctx.stroke();
        continue;
      }
      if (element.type === 'sticker') {
        ctx.font = `${element.size || 40}px "Noto Color Emoji", "Apple Color Emoji", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(element.emoji || '✨', element.x, element.y);
        continue;
      }
      if (element.type === 'rect' || element.type === 'ellipse') {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2 / Math.max(scale, 0.01);
        ctx.beginPath();
        if (element.type === 'rect') ctx.roundRect(element.x, element.y, element.w, element.h, 4);
        else ctx.ellipse(element.x + element.w / 2, element.y + element.h / 2, element.w / 2, element.h / 2, 0, 0, Math.PI * 2);
        ctx.stroke();
        continue;
      }
      if (element.type === 'arrow') {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2 / Math.max(scale, 0.01);
        ctx.beginPath();
        ctx.moveTo(element.x, element.y);
        const x2 = element.x + element.w;
        const y2 = element.y + element.h;
        ctx.lineTo(x2, y2);
        ctx.stroke();
        continue;
      }
      if (element.type === 'note' || element.type === 'text') {
        if (element.type === 'note') {
          ctx.fillStyle = NOTE_FILLS[element.fill] || NOTE_FILLS.yellow;
          ctx.beginPath();
          ctx.roundRect(element.x, element.y, element.w, element.h, 7);
          ctx.fill();
          ctx.fillStyle = 'rgba(27,29,35,.35)';
          const lines = clamp(Math.floor(element.h / 26), 1, 4);
          for (let i = 0; i < lines; i += 1) {
            ctx.fillRect(element.x + 14, element.y + 18 + i * 16, Math.max(30, element.w * (0.68 - i * 0.1)), 4);
          }
        } else {
          ctx.fillStyle = 'rgba(127,127,127,.28)';
          for (let i = 0; i < 3; i += 1) {
            ctx.fillRect(element.x, element.y + i * 14, Math.max(40, element.w * (0.8 - i * 0.15)), 4);
          }
        }
      }
    }
    ctx.restore();
  }

  function previewBox(element) {
    if (element.type === 'stroke') {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [x, y] of element.points) {
        minX = Math.min(minX, x); minY = Math.min(minY, y);
        maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      }
      return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    }
    if (element.type === 'sticker') {
      const size = element.size || 40;
      return { x: element.x - size / 2, y: element.y - size / 2, w: size, h: size };
    }
    if (element.type === 'text' && element.h === undefined) {
      return { x: element.x, y: element.y, w: element.w || 200, h: 60 };
    }
    return { x: element.x, y: element.y, w: element.w || 40, h: element.h || 40 };
  }

  /* ------------------------------------------------------------- create modal */

  function mountModal(backdrop) {
    dom.modalRoot.appendChild(backdrop);
    const modal = backdrop.querySelector('.modal');
    if (modal) {
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.tabIndex = -1;
      modal.focus();
    }
    for (const screen of [dom.lobby, dom.studio]) {
      if (!screen) continue;
      screen.inert = true;
      screen.setAttribute('aria-hidden', 'true');
    }
  }

  function closeModal() {
    dom.modalRoot.innerHTML = '';
    for (const screen of [dom.lobby, dom.studio]) {
      if (!screen) continue;
      screen.inert = false;
      screen.removeAttribute('aria-hidden');
    }
  }

  function openCreate() {
    if (state.guest) return;
    const root = dom.modalRoot;
    root.innerHTML = '';
    const backdrop = el('div', 'modal-backdrop');
    const modal = el('div', 'modal');
    backdrop.appendChild(modal);

    const chosen = { theme: 'light', owner: 'user', tools: new Set(TOOLS.map((t) => t.id)), workspace: '', template: 'starter' };

    modal.innerHTML = `
      <div class="modal-head">
        <div>
          <h2 class="modal-title"><img class="modal-title-icon" src="/images/icons/icon-pencil.png" alt="">Neues Blatt</h2>
          <p>Du bestimmst Farbe, Inhaber und Werkzeuge.</p>
        </div>
        <button class="icon-btn small" data-close aria-label="Schließen"><svg class="icon"><use href="#i-close"/></svg></button>
      </div>
      <div class="modal-body">
        <div class="field">
          <label for="create-title">Name</label>
          <input id="create-title" class="title-input" maxlength="80" placeholder="Skizze, Plan, Idee" autocomplete="off">
        </div>
        <div class="field">
          <label>Blattfarbe</label>
          <div class="theme-pick">
            <button type="button" class="theme-tile active" data-theme="light">
              <div class="sheet" style="background:#f6f2e9"></div>
              <div class="label"><span>Hell</span><span class="tick">✓</span></div>
            </button>
            <button type="button" class="theme-tile" data-theme="dark">
              <div class="sheet" style="background:#131418"></div>
              <div class="label"><span>Dunkel</span><span class="tick">✓</span></div>
            </button>
          </div>
        </div>
        <div class="field">
          <label>Inhaber</label>
          <div class="owner-pick">
            <button type="button" class="owner-tile active" data-owner="user">
              <strong>Du</strong>
              <span>Du bestimmst Farbe, Name und Werkzeuge.</span>
            </button>
            <button type="button" class="owner-tile" data-owner="agent">
              <strong>Der Agent</strong>
              <span>Er richtet das Blatt ein und verwaltet die Werkzeuge.</span>
            </button>
          </div>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="create-workspace">Mappe</label>
            <select id="create-workspace" class="select-input"></select>
          </div>
          <div class="field">
            <label for="create-template">Vorlage</label>
            <select id="create-template" class="select-input"></select>
            <p class="hint" id="create-template-hint"></p>
          </div>
        </div>
        <div class="field">
          <label>Werkzeuge <span id="create-tools-count" class="muted"></span></label>
          <div class="tool-grid" id="create-tools"></div>
        </div>
      </div>
      <div class="modal-foot">
        <span class="note" id="create-note">Mindestens ein Werkzeug.</span>
        <button class="btn" data-close>Abbrechen</button>
        <button class="btn primary" id="create-go">Blatt öffnen</button>
      </div>
    `;

    const toolsWrap = $('#create-tools', modal);
    for (const tool of TOOLS) {
      const chip = el('button', 'tool-chip on');
      chip.type = 'button';
      chip.dataset.tool = tool.id;
      chip.appendChild(icon(tool.icon));
      chip.appendChild(el('span', '', tool.label));
      const tick = el('span', 'tick', '✓');
      chip.appendChild(tick);
      chip.addEventListener('click', () => {
        if (chosen.tools.has(tool.id)) {
          if (chosen.tools.size === 1) {
            toast('Mindestens ein Werkzeug muss aktiv bleiben.');
            return;
          }
          chosen.tools.delete(tool.id);
          chip.classList.remove('on');
        } else {
          chosen.tools.add(tool.id);
          chip.classList.add('on');
        }
        updateCount();
      });
      toolsWrap.appendChild(chip);
    }

    const input = $('#create-title', modal);
    const go = $('#create-go', modal);
    const note = $('#create-note', modal);

    const wsSelect = $('#create-workspace', modal);
    wsSelect.innerHTML = '<option value="">Keine Mappe</option>' + state.workspaces
      .map((workspace) => `<option value="${workspace.id}">${window.InkMD.escapeHtml(workspace.name)}</option>`)
      .join('');
    wsSelect.addEventListener('change', () => { chosen.workspace = wsSelect.value; });

    const tplSelect = $('#create-template', modal);
    const tplHint = $('#create-template-hint', modal);
    tplSelect.innerHTML = TEMPLATES
      .map((template) => `<option value="${template.id}">${template.name}</option>`)
      .join('');
    const applyTemplate = () => {
      chosen.template = tplSelect.value;
      const template = TEMPLATES.find((item) => item.id === chosen.template);
      tplHint.textContent = template ? template.description : '';
    };
    tplSelect.addEventListener('change', applyTemplate);
    applyTemplate();

    function updateCount() {
      const count = chosen.tools.size;
      $('#create-tools-count', modal).textContent = `(${count}/${TOOLS.length})`;
      note.textContent = count === 0 ? 'Mindestens ein Werkzeug.' : `${count} aktiv`;
      go.disabled = count === 0 || !input.value.trim();
    }

    input.addEventListener('input', updateCount);

    $$('.theme-tile', modal).forEach((tile) => {
      tile.addEventListener('click', () => {
        $$('.theme-tile', modal).forEach((t) => t.classList.remove('active'));
        tile.classList.add('active');
        chosen.theme = tile.dataset.theme;
      });
    });

    $$('.owner-tile', modal).forEach((tile) => {
      tile.addEventListener('click', () => {
        $$('.owner-tile', modal).forEach((t) => t.classList.remove('active'));
        tile.classList.add('active');
        chosen.owner = tile.dataset.owner;
      });
    });

    const close = () => {
      closeModal();
      document.removeEventListener('keydown', onKey);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);

    $$('[data-close]', modal).forEach((button) => button.addEventListener('click', close));
    backdrop.addEventListener('pointerdown', (event) => {
      if (event.target === backdrop) close();
    });

    go.addEventListener('click', async () => {
      const title = input.value.trim();
      if (!title || chosen.tools.size === 0) return;
      go.disabled = true;
      try {
        const result = await api('POST', '/api/boards', {
          title,
          theme: chosen.theme,
          owner: chosen.owner,
          tools: [...chosen.tools],
          workspace: chosen.workspace,
          template: chosen.template,
        });
        close();
        toast(chosen.owner === 'agent' ? 'Der Agent ist Inhaber dieses Blatts.' : 'Blatt erstellt.');
        openBoard(result.doc.id);
      } catch (error) {
        toast(error.message);
        go.disabled = false;
      }
    });

    mountModal(backdrop);
    setTimeout(() => input.focus(), 30);
    updateCount();
  }

  function openWorkspaceCreate() {
    closeModal();
    const backdrop = el('div', 'modal-backdrop');
    const modal = el('div', 'modal');
    modal.style.width = 'min(430px, 100%)';
    modal.innerHTML = `
      <div class="modal-head">
        <div>
          <h2>Neue Mappe</h2>
          <p>Mehrere Blätter, die zusammengehören.</p>
        </div>
        <button class="icon-btn small" data-close aria-label="Schließen"><svg class="icon"><use href="#i-close"/></svg></button>
      </div>
      <div class="modal-body">
        <div class="field">
          <label for="ws-name">Name</label>
          <input id="ws-name" class="title-input" maxlength="50" placeholder="Produkt, Recherche, Kunde" autocomplete="off">
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn" data-close>Abbrechen</button>
        <button class="btn primary" id="ws-go">Mappe anlegen</button>
      </div>
    `;
    backdrop.appendChild(modal);
    mountModal(backdrop);

    const input = $('#ws-name', modal);
    const go = $('#ws-go', modal);
    const close = () => closeModal();
    const submit = async () => {
      const name = input.value.trim();
      if (!name) return;
      go.disabled = true;
      try {
        await api('POST', '/api/workspaces', { name });
        close();
        toast(`Mappe „${name}“ angelegt.`);
        await refreshBoards();
      } catch (error) {
        toast(error.message);
        go.disabled = false;
      }
    };
    go.addEventListener('click', submit);
    input.addEventListener('keydown', (event) => { if (event.key === 'Enter') submit(); });
    $$('[data-close]', modal).forEach((button) => button.addEventListener('click', close));
    backdrop.addEventListener('pointerdown', (event) => { if (event.target === backdrop) close(); });
    setTimeout(() => input.focus(), 30);
  }

  /* ---------------------------------------------------------------- studio */

  async function openBoard(id) {
    if (state.opened && state.doc && state.doc.id === id) return;
    closeModal();
    let doc;
    try {
      doc = await api('GET', `/api/boards/${id}`);
    } catch (error) {
      toast(error.message);
      showLobby();
      return;
    }

    disconnect();
    resetStudio();
    state.doc = doc;
    if (!state.guest && !state.workspaces.length) {
      try {
        const ws = await api('GET', '/api/workspaces');
        state.workspaces = ws.workspaces || [];
      } catch { /* ignore */ }
    }
    state.opened = true;
    state.fitPending = true;
    document.documentElement.dataset.theme = doc.theme;
    dom.lobby.classList.add('hidden');
    dom.studio.classList.remove('hidden');
    if (state.guest) {
      dom.shareBtn.classList.add('hidden');
      dom.settingsBtn.classList.add('hidden');
      dom.analyze.classList.add('hidden');
      dom.emptyAnalyze.classList.add('hidden');
      dom.commentsBtn.classList.remove('hidden');
      dom.rail.classList.toggle('hidden', !state.canWrite);
      dom.back.classList.toggle('hidden', state.guest.invite.scopeType === 'board');
      setDrawerOpen(dom.settings, false);
      setDrawerOpen(dom.comments, false);
      setDrawerOpen(dom.assistant, false);
    } else {
      dom.shareBtn.classList.remove('hidden');
      dom.settingsBtn.classList.remove('hidden');
      dom.analyze.classList.remove('hidden');
      dom.emptyAnalyze.classList.remove('hidden');
      dom.commentsBtn.classList.remove('hidden');
      dom.rail.classList.remove('hidden');
      dom.back.classList.remove('hidden');
    }
    state.suppressHash = true;
    location.hash = `#/b/${doc.id}`;
    state.suppressHash = false;

    updateTopbar();
    buildRail();
    applyView();
    resizeCanvases();
    renderWorld();
    renderGhosts();
    requestPaint();
    dom.world.dataset.tool = state.tool;
    updateEmpty();
    updateHint();
    requestAnimationFrame(() => {
      fitToContent(false);
      connect();
    });
  }

  function showLobby() {
    if (state.guest && state.guest.invite.scopeType === 'board') return;
    if (state.editingId) finishEdit(false);
    if (state.doc && state.dirty) saveNow();
    closeModal();
    disconnect();
    state.opened = false;
    state.doc = null;
    state.selection = null;
    state.editingId = null;
    state.queue = [];
    state.playing = false;
    state.queueEpoch += 1;
    state.pending.clear();
    state.nodes.clear();
    dom.world.innerHTML = '';
    dom.studio.classList.add('hidden');
    dom.lobby.classList.remove('hidden');
    document.documentElement.dataset.theme = 'light';
    state.suppressHash = true;
    location.hash = '';
    state.suppressHash = false;
    closeSettings();
    closeComments();
    closeAssistant();
    clearAgentStatus();
    renderGhosts();
    dom.formatBar.classList.add('hidden');
    refreshBoards();
  }

  function resetStudio() {
    state.selection = null;
    state.editingId = null;
    state.editOriginal = '';
    state.history = [];
    state.future = [];
    state.pending.clear();
    state.queue = [];
    state.queueEpoch += 1;
    state.playing = false;
    state.interaction = null;
    state.draft = null;
    state.livePath = null;
    state.pulse = null;
    state.cursor.vis = false;
    state.nodes.clear();
    state.ghostShapes = [];
    state.assistantBusy = false;
    state.assistantPending = '';
    state.assistantError = '';
    state.assistantHelp = false;
    state.agentStatus = '';
    state.ghostShownFor = null;
    state.ghostSuppressedRun = null;
    clearAgentStatus();
    dom.world.innerHTML = '';
    dom.formatBar.classList.add('hidden');
    setDrawerOpen(dom.assistant, false);
    dom.cursor.classList.add('hidden');
    dom.bubble.classList.add('hidden');
    clearAgentStatus();
    renderGhosts();
    clearTimeout(state.pendingTimers.values().next().value);
    for (const timer of state.pendingTimers.values()) clearTimeout(timer);
    state.pendingTimers.clear();
  }

  function updateTopbar() {
    if (!state.doc) return;
    dom.boardTitle.textContent = state.doc.title;
    const unresolved = (state.doc.comments || []).filter((comment) => !comment.resolved).length;
    dom.commentCount.textContent = `(${unresolved})`;
    dom.commentCount.classList.toggle('hidden', unresolved === 0);

    if (state.guest) {
      const permission = state.canWrite ? 'schreiben' : (state.canComment ? 'kommentieren' : 'nur lesen');
      dom.ownerChip.textContent = '';
      dom.ownerChip.appendChild(el('span', 'chip-main', `Gast · ${state.guest.invite.name}`));
      dom.ownerChip.appendChild(el('span', 'chip-extra', permission));
      dom.ownerChip.classList.remove('agent');
      dom.ownerChip.style.color = state.guest.invite.color;
      dom.ownerChip.style.borderColor = '';
      dom.ownerChip.style.background = '';
    } else {
      dom.ownerChip.textContent = state.doc.owner === 'agent' ? 'Blatt des Agenten' : 'Dein Blatt';
      dom.ownerChip.classList.toggle('agent', state.doc.owner === 'agent');
      dom.ownerChip.style.color = '';
      dom.ownerChip.style.borderColor = '';
      dom.ownerChip.style.background = '';
    }

    const count = state.doc.elements.length;
    dom.boardCount.textContent = `${count} ${count === 1 ? 'Element' : 'Elemente'}`;
    dom.world.dataset.canwrite = state.canWrite ? '1' : '0';
    dom.world.dataset.cancomment = state.canComment ? '1' : '0';
    dom.cursorTag.textContent = state.doc.owner === 'agent' ? 'Agent · Inhaber' : 'Agent';
    renderPresence();
    if (dom.settings.classList.contains('open')) renderSettings();
  }

  function setLive() {
    // The connection indicator was removed from the topbar; SSE reconnects on its own.
  }

  function connect() {
    if (!state.doc) return;
    disconnect();
    const source = new EventSource(`/api/boards/${state.doc.id}/events?client=${encodeURIComponent(state.clientId)}${state.guest ? `&invite=${encodeURIComponent(state.guest.token)}` : ''}`);
    state.es = source;
    source.onopen = () => setLive(true);
    source.onerror = () => setLive(false);
    source.onmessage = (event) => {
      let data;
      try { data = JSON.parse(event.data); } catch { return; }
      handleServerEvent(data);
    };
  }

  function disconnect() {
    if (state.es) {
      state.es.close();
      state.es = null;
    }
    setLive(false);
  }

  function handleServerEvent(event) {
    if (event.type === 'hello') {
      state.cursor.x = Number(event.cursor?.x) || state.cursor.x;
      state.cursor.y = Number(event.cursor?.y) || state.cursor.y;
      // A reconnect means the old animation script may no longer match the
      // document; drop it and show the authoritative state instead.
      state.queueEpoch += 1;
      state.queue = [];
      state.playing = false;
      state.livePath = null;
      state.pulse = null;
      for (const timer of state.pendingTimers.values()) clearTimeout(timer);
      state.pendingTimers.clear();
      state.pending.clear();
      state.guests = event.guests || [];
      state.guestCursors.clear();
      applyDoc(event.doc, []);
      renderPresence();
      renderGuestCursors();
      if (state.fitPending) {
        state.fitPending = false;
        requestAnimationFrame(() => fitToContent(false));
      }
      return;
    }

    if (event.type === 'presence') {
      state.guests = event.guests || [];
      renderPresence();
      return;
    }

    if (event.type === 'guest-cursor' && event.guest) {
      state.guestCursors.set(event.guest.id, {
        x: Number(event.x) || 0,
        y: Number(event.y) || 0,
        at: Date.now(),
        name: event.guest.name,
        color: event.guest.color,
      });
      renderGuestCursors();
      return;
    }

    if (event.type === 'doc') {
      if (event.origin === state.clientId) {
        if (state.doc) state.doc.rev = event.doc.rev;
        return;
      }
      applyDoc(event.doc, event.pending || []);
      return;
    }

    if (event.type === 'agent' && event.step) {
      enqueueAgentStep(event.step);
    }
  }

  function applyDoc(doc, pending) {
    if (!doc) return;
    const themeChanged = !state.doc || state.doc.theme !== doc.theme;
    if (!state.doc || state.doc.id !== doc.id) {
      state.doc = doc;
    } else if (state.dirty) {
      // Keep local unsaved edits and graft in anything the agent added meanwhile.
      const known = new Set(state.doc.elements.map((item) => item.id));
      for (const element of doc.elements) {
        if (!known.has(element.id)) state.doc.elements.push(element);
      }
      state.doc.rev = doc.rev;
      for (const key of ['chat', 'comments', 'reactions', 'activity', 'agentRuns']) {
        if (Array.isArray(doc[key])) state.doc[key] = doc[key];
      }
    } else {
      state.doc = doc;
    }

    for (const id of pending) addPending(id);
    if (themeChanged) {
      document.documentElement.dataset.theme = state.doc.theme;
      applyView();
    }
    if (state.selection && !findEl(state.selection)) state.selection = null;
    updateTopbar();
    buildRail();
    renderWorld();
    requestPaint();
    updateEmpty();
    if (dom.comments.classList.contains('open')) renderCollab();
    if (dom.assistant.classList.contains('open')) renderAssistant();
    renderGhosts();
  }

  function addPending(id) {
    state.pending.add(id);
    clearTimeout(state.pendingTimers.get(id));
    state.pendingTimers.set(id, setTimeout(() => {
      state.pending.delete(id);
      state.pendingTimers.delete(id);
      renderWorld();
      requestPaint();
    }, 12000));
  }

  function reveal(id) {
    state.pending.delete(id);
    clearTimeout(state.pendingTimers.get(id));
    state.pendingTimers.delete(id);
    renderWorld();
    requestPaint();
  }

  /* ------------------------------------------------------------------ rail */

  function buildRail() {
    if (!state.doc) return;
    if (state.guest && !state.canWrite) {
      dom.rail.classList.add('hidden');
      dom.rail.innerHTML = '';
      return;
    }
    dom.rail.classList.remove('hidden');
    const rail = dom.rail;
    rail.innerHTML = '';
    const enabled = TOOLS.filter((tool) => state.doc.tools.includes(tool.id));
    for (const tool of enabled) {
      const button = el('button', 'tool');
      button.type = 'button';
      button.dataset.tool = tool.id;
      button.title = `${tool.label} · ${tool.key}`;
      button.setAttribute('aria-label', tool.label);
      button.appendChild(icon(tool.icon));
      if (tool.id === state.tool) button.classList.add('active');
      button.addEventListener('click', () => setTool(tool.id));
      rail.appendChild(button);
    }

    if (!state.doc.tools.includes(state.tool)) {
      state.tool = state.doc.tools[0] || 'select';
      dom.world.dataset.tool = state.tool;
      updateHint();
    }

    const inkTools = ['pen', 'rect', 'ellipse', 'arrow'].some((id) => state.doc.tools.includes(id));
    if (inkTools) {
      rail.appendChild(el('div', 'rail-sep'));
      const colors = el('div', 'ink-colors');
      for (const choice of INK_CHOICES) {
        const button = el('button', 'swatch-btn' + (choice.id === state.inkColor ? ' active' : ''));
        button.type = 'button';
        button.title = choice.label;
        button.setAttribute('aria-label', choice.label);
        const dot = el('i');
        dot.style.setProperty('--sw', resolveColor(choice.id, themeNow()));
        button.appendChild(dot);
        button.addEventListener('click', () => {
          state.inkColor = choice.id;
          if (state.selection) {
            const selected = findEl(state.selection);
            if (selected && ['stroke', 'rect', 'ellipse', 'arrow'].includes(selected.type)) {
              pushHistory();
              selected.color = choice.id;
              saveSoon();
              requestPaint();
            }
          }
          buildRail();
        });
        colors.appendChild(button);
      }
      rail.appendChild(colors);
    }
  }

  function setTool(id) {
    if (!state.doc || !state.doc.tools.includes(id)) return;
    if (!state.canWrite && id !== 'select') return;
    if (state.editingId) finishEdit(false);
    state.tool = id;
    dom.world.dataset.tool = id;
    $$('.tool', dom.rail).forEach((button) => button.classList.toggle('active', button.dataset.tool === id));
    if (id !== 'select') select(null);
    if (id === 'sticker') pickEmoji();
    updateHint();
    dom.stage.style.cursor = id === 'select' ? 'default' : id === 'eraser' ? 'cell' : 'crosshair';
  }

  function updateHint() {
    if (state.guest && !state.canWrite) {
      dom.hintbar.textContent = state.canComment ? 'Nur Lesen · Kommentare erlaubt' : 'Nur Lesen';
      return;
    }
    const tool = TOOL_BY_ID.get(state.tool) || TOOL_BY_ID.get('select');
    let hint = tool.hint;
    if (state.tool === 'select') hint += ' · ⌫ löscht';
    dom.hintbar.textContent = hint;
  }

  function pickEmoji() {
    const existing = document.getElementById('emoji-pop');
    if (existing) { existing.remove(); return; }
    const pop = el('div', 'emoji-pop');
    pop.id = 'emoji-pop';
    for (const emoji of EMOJIS) {
      const button = el('button', 'emoji-choice', emoji);
      button.type = 'button';
      button.addEventListener('click', () => {
        state.emoji = emoji;
        pop.remove();
        toast(`Sticker: ${emoji}`);
      });
      pop.appendChild(button);
    }
    document.body.appendChild(pop);
    const anchor = $('.tool[data-tool="sticker"]', dom.rail);
    const rect = anchor ? anchor.getBoundingClientRect() : { right: 60, top: 120 };
    pop.style.left = `${rect.right + 10}px`;
    pop.style.top = `${Math.min(rect.top, window.innerHeight - 220)}px`;
    setTimeout(() => {
      const close = (event) => {
        if (!pop.contains(event.target)) {
          pop.remove();
          document.removeEventListener('pointerdown', close);
        }
      };
      document.addEventListener('pointerdown', close);
    }, 0);
  }

  function updateEmpty() {
    if (!state.doc) return;
    dom.empty.classList.toggle('hidden', state.doc.elements.length > 0);
  }

  /* ------------------------------------------------------------------ view */

  function resizeCanvases() {
    const rect = dom.stage.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    for (const canvas of [dom.ink, dom.ui]) {
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
    }
    state.dpr = dpr;
    requestPaint();
    placeCursor();
  }

  function worldToScreen(x, y) {
    return { x: state.view.x + x * state.view.s, y: state.view.y + y * state.view.s };
  }

  function screenToWorld(clientX, clientY) {
    const rect = dom.stage.getBoundingClientRect();
    return {
      x: (clientX - rect.left - state.view.x) / state.view.s,
      y: (clientY - rect.top - state.view.y) / state.view.s,
    };
  }

  function applyView() {
    const v = state.view;
    dom.world.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.s})`;
    dom.zoomLabel.textContent = `${Math.round(v.s * 100)} %`;
    placeCursor();
    renderGuestCursors();
    requestPaint();
  }

  function animateView(to, ms) {
    return new Promise((resolve) => {
      const from = { ...state.view };
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / Math.max(1, ms));
        const e = 1 - Math.pow(1 - t, 3);
        state.view.x = from.x + (to.x - from.x) * e;
        state.view.y = from.y + (to.y - from.y) * e;
        state.view.s = from.s + (to.s - from.s) * e;
        applyView();
        if (t < 1) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
  }

  function fitToContent(animate) {
    if (!state.doc) return;
    const boxes = state.doc.elements
      .filter((element) => !state.pending.has(element.id))
      .map(bboxFor)
      .filter(Boolean);
    const width = dom.stage.clientWidth;
    const height = dom.stage.clientHeight;

    if (!boxes.length) {
      const to = { x: Math.max(90, width * 0.1), y: Math.max(90, height * 0.12), s: 1 };
      if (animate) animateView(to, 240); else { state.view = to; applyView(); }
      return;
    }

    const minX = Math.min(...boxes.map((b) => b.x));
    const minY = Math.min(...boxes.map((b) => b.y));
    const maxX = Math.max(...boxes.map((b) => b.x + b.w));
    const maxY = Math.max(...boxes.map((b) => b.y + b.h));
    const bw = Math.max(80, maxX - minX);
    const bh = Math.max(80, maxY - minY);
    const s = clamp(Math.min((width - 200) / bw, (height - 180) / bh), 0.2, 1.6);
    const to = {
      x: (width - bw * s) / 2 - minX * s,
      y: (height - bh * s) / 2 - minY * s,
      s,
    };
    if (animate) animateView(to, 320); else { state.view = to; applyView(); }
  }

  function zoomAt(clientX, clientY, factor) {
    const rect = dom.stage.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const next = clamp(state.view.s * factor, 0.15, 5);
    const ratio = next / state.view.s;
    state.view.x = px - (px - state.view.x) * ratio;
    state.view.y = py - (py - state.view.y) * ratio;
    state.view.s = next;
    applyView();
  }

  function zoomCentered(factor) {
    const rect = dom.stage.getBoundingClientRect();
    zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
  }

  /* ----------------------------------------------------------------- paint */

  let rafPending = false;
  function requestPaint() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      paint();
    });
  }

  function paint() {
    if (!state.doc) return;
    const theme = state.doc.theme === 'dark' ? 'dark' : 'light';
    const pal = PALETTES[theme];
    const ink = dom.ink.getContext('2d');
    const ui = dom.ui.getContext('2d');
    const dpr = state.dpr || 1;
    const width = dom.ink.width / dpr;
    const height = dom.ink.height / dpr;

    ink.setTransform(dpr, 0, 0, dpr, 0, 0);
    ink.clearRect(0, 0, width, height);
    ink.fillStyle = pal.paper;
    ink.fillRect(0, 0, width, height);

    const step = 26 * state.view.s;
    if (step > 9) {
      ink.fillStyle = pal.dot;
      const ox = ((state.view.x % step) + step) % step;
      const oy = ((state.view.y % step) + step) % step;
      for (let x = ox; x < width; x += step) {
        for (let y = oy; y < height; y += step) ink.fillRect(x, y, 1.1, 1.1);
      }
    }

    ink.save();
    ink.translate(state.view.x, state.view.y);
    ink.scale(state.view.s, state.view.s);

    for (const element of state.doc.elements) {
      if (state.pending.has(element.id)) continue;
      drawInk(ink, element, theme);
    }

    if (state.livePath) {
      ink.strokeStyle = resolveColor(state.livePath.color, theme);
      ink.lineWidth = state.livePath.width || 2.4;
      ink.lineCap = 'round';
      ink.lineJoin = 'round';
      drawPolyline(ink, state.livePath.points);
      ink.stroke();
    }

    if (state.draft && state.draft.kind === 'pen' && state.draft.points.length > 1) {
      ink.strokeStyle = resolveColor(state.inkColor, theme);
      ink.lineWidth = 2.4;
      ink.lineCap = 'round';
      ink.lineJoin = 'round';
      drawPolyline(ink, state.draft.points);
      ink.stroke();
    }

    if (state.draft && state.draft.kind === 'shape') {
      const { start, current, tool } = state.draft;
      drawShapePreview(ink, tool, start, current, resolveColor(state.inkColor, theme));
    }

    ink.restore();

    ui.setTransform(dpr, 0, 0, dpr, 0, 0);
    ui.clearRect(0, 0, width, height);
    ui.save();
    ui.translate(state.view.x, state.view.y);
    ui.scale(state.view.s, state.view.s);

    if (state.selection) {
      const selected = findEl(state.selection);
      if (selected) {
        const box = bboxFor(selected);
        if (box && ['stroke', 'rect', 'ellipse', 'arrow'].includes(selected.type)) {
          ui.save();
          ui.strokeStyle = theme === 'dark' ? '#7c95ff' : '#3b63f6';
          ui.lineWidth = 1.5 / state.view.s;
          ui.setLineDash([6 / state.view.s, 4 / state.view.s]);
          ui.strokeRect(box.x - 5, box.y - 5, box.w + 10, box.h + 10);
          ui.restore();
        }
      }
    }

    if (state.pulse) {
      const t = clamp((performance.now() - state.pulse.start) / state.pulse.dur, 0, 1);
      const grow = 8 + t * 22;
      const alpha = (1 - t) * 0.85;
      ui.save();
      ui.strokeStyle = `rgba(255,90,54,${alpha})`;
      ui.lineWidth = 2 / state.view.s;
      ui.setLineDash([9 / state.view.s, 7 / state.view.s]);
      ui.beginPath();
      ui.roundRect(
        state.pulse.x - grow,
        state.pulse.y - grow,
        state.pulse.w + grow * 2,
        state.pulse.h + grow * 2,
        12,
      );
      ui.stroke();
      ui.restore();
    }

    for (const ghost of state.ghostShapes) drawGhostShape(ui, ghost);

    ui.restore();
  }

  function drawGhostShape(ctx, action) {
    if (!action || !['highlight', 'rect', 'ellipse', 'arrow'].includes(action.type)) return;
    const accent = state.doc?.theme === 'dark' ? '#d3694d' : '#b8472f';
    ctx.save();
    ctx.globalAlpha = 0.62;
    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    ctx.lineWidth = 2 / state.view.s;
    ctx.setLineDash([8 / state.view.s, 6 / state.view.s]);
    if (action.type === 'arrow') {
      const angle = Math.atan2(action.y2 - action.y, action.x2 - action.x);
      const size = 9;
      ctx.beginPath();
      ctx.moveTo(action.x, action.y);
      ctx.lineTo(action.x2, action.y2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(action.x2, action.y2);
      ctx.lineTo(action.x2 - size * Math.cos(angle - 0.42), action.y2 - size * Math.sin(angle - 0.42));
      ctx.lineTo(action.x2 - size * Math.cos(angle + 0.42), action.y2 - size * Math.sin(angle + 0.42));
      ctx.closePath();
      ctx.fill();
    } else {
      const x = Math.min(action.x, action.x + action.w);
      const y = Math.min(action.y, action.y + action.h);
      const w = Math.abs(action.w);
      const h = Math.abs(action.h);
      ctx.beginPath();
      if (action.type === 'ellipse') ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      else ctx.roundRect(x, y, w, h, 12);
      if (action.type === 'highlight') {
        ctx.globalAlpha = 0.08;
        ctx.fill();
        ctx.globalAlpha = 0.62;
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawInk(ctx, element, theme) {
    const color = resolveColor(element.color, theme);
    if (element.type === 'stroke') {
      if (!element.points || element.points.length < 2) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = element.width || 2.4;
      ctx.globalAlpha = element.opacity == null ? 1 : element.opacity;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      drawPolyline(ctx, element.points);
      ctx.stroke();
      ctx.globalAlpha = 1;
      return;
    }
    if (element.type === 'rect' || element.type === 'ellipse') {
      ctx.strokeStyle = color;
      ctx.lineWidth = element.width || 2;
      if (element.fill && element.fill !== 'none') {
        ctx.fillStyle = resolveColor(element.fill, theme);
        ctx.globalAlpha = 0.18;
        ctx.beginPath();
        if (element.type === 'rect') ctx.roundRect(element.x, element.y, element.w, element.h, 6);
        else ctx.ellipse(element.x + element.w / 2, element.y + element.h / 2, Math.abs(element.w / 2), Math.abs(element.h / 2), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.beginPath();
      if (element.type === 'rect') ctx.roundRect(element.x, element.y, element.w, element.h, 6);
      else ctx.ellipse(element.x + element.w / 2, element.y + element.h / 2, Math.abs(element.w / 2), Math.abs(element.h / 2), 0, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }
    if (element.type === 'arrow') {
      const angle = Math.atan2(element.y2 - element.y, element.x2 - element.x);
      const size = Math.max(9, (element.width || 2) * 4);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = element.width || 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(element.x, element.y);
      ctx.lineTo(element.x2, element.y2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(element.x2, element.y2);
      ctx.lineTo(element.x2 - size * Math.cos(angle - 0.42), element.y2 - size * Math.sin(angle - 0.42));
      ctx.lineTo(element.x2 - size * Math.cos(angle + 0.42), element.y2 - size * Math.sin(angle + 0.42));
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawPolyline(ctx, points) {
    if (!points || points.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    if (points.length === 2) {
      ctx.lineTo(points[1][0], points[1][1]);
      return;
    }
    for (let i = 1; i < points.length - 1; i += 1) {
      const xc = (points[i][0] + points[i + 1][0]) / 2;
      const yc = (points[i][1] + points[i + 1][1]) / 2;
      ctx.quadraticCurveTo(points[i][0], points[i][1], xc, yc);
    }
    const last = points[points.length - 1];
    ctx.lineTo(last[0], last[1]);
  }

  function drawShapePreview(ctx, tool, start, current, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    if (tool === 'arrow') {
      const angle = Math.atan2(current.y - start.y, current.x - start.x);
      const size = 10;
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(current.x, current.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(current.x, current.y);
      ctx.lineTo(current.x - size * Math.cos(angle - 0.42), current.y - size * Math.sin(angle - 0.42));
      ctx.lineTo(current.x - size * Math.cos(angle + 0.42), current.y - size * Math.sin(angle + 0.42));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      return;
    }
    const x = Math.min(start.x, current.x);
    const y = Math.min(start.y, current.y);
    const w = Math.abs(current.x - start.x);
    const h = Math.abs(current.y - start.y);
    if (tool === 'frame') {
      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
      return;
    }
    ctx.beginPath();
    if (tool === 'rect') ctx.roundRect(x, y, w, h, 6);
    else ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  /* -------------------------------------------------------------- world DOM */

  function renderWorld() {
    if (!state.doc) return;
    const world = dom.world;
    const seen = new Set();
    for (const element of state.doc.elements) {
      if (!['note', 'text', 'sticker', 'frame'].includes(element.type)) continue;
      if (state.pending.has(element.id)) continue;
      seen.add(element.id);
      let node = state.nodes.get(element.id);
      if (!node || node.dataset.kind !== element.type) {
        if (node) node.remove();
        node = createNode(element);
        world.appendChild(node);
        state.nodes.set(element.id, node);
      }
      updateNode(node, element);
    }
    for (const [id, node] of [...state.nodes]) {
      if (!seen.has(id)) {
        node.remove();
        state.nodes.delete(id);
      }
    }
    if (state.selection) {
      const node = state.nodes.get(state.selection);
      if (node) node.classList.add('selected');
    }
  }

  function createNode(element) {
    const node = el('div', `el el-${element.type}`);
    node.dataset.id = element.id;
    node.dataset.kind = element.type;
    if (element.type === 'frame') {
      node.innerHTML = '<div class="frame-label"></div>';
    } else if (element.type === 'note') {
      node.innerHTML = `
        <div class="body"></div>
        <div class="note-tools">
          <button type="button" class="note-tool" data-note-tool="comments" title="Kommentar hinzufügen" aria-label="Kommentar hinzufügen"><svg class="icon"><use href="#i-comment"/></svg><span class="note-tool-count"></span></button>
          <button type="button" class="note-tool" data-note-tool="yes" title="Ja" aria-label="Ja"><svg class="icon"><use href="#i-check"/></svg><span class="note-tool-count"></span></button>
          <button type="button" class="note-tool" data-note-tool="no" title="Nein" aria-label="Nein"><svg class="icon"><use href="#i-x"/></svg><span class="note-tool-count"></span></button>
        </div>
        <div class="handle"></div>`;
    } else if (element.type === 'text') {
      node.innerHTML = '<div class="body"></div><div class="handle"></div>';
    } else {
      node.innerHTML = '<span class="emoji"></span>';
    }
    node.addEventListener('pointerdown', onNodePointerDown);
    node.addEventListener('dblclick', onNodeDoubleClick);
    const handle = node.querySelector('.handle');
    if (handle) handle.addEventListener('pointerdown', onHandleDown);
    return node;
  }

  function updateNode(node, element) {
    if (element.type === 'sticker') {
      const emoji = node.querySelector('.emoji');
      emoji.textContent = element.emoji || '✨';
      emoji.style.fontSize = `${element.size || 44}px`;
      node.style.transform = `translate(${element.x}px, ${element.y}px) translate(-50%, -50%) rotate(${element.rot || 0}deg)`;
      node.classList.toggle('selected', state.selection === element.id);
      return;
    }

    if (element.type === 'frame') {
      node.style.transform = `translate(${element.x}px, ${element.y}px)`;
      node.style.width = `${element.w}px`;
      node.style.height = `${element.h}px`;
      const label = node.querySelector('.frame-label');
      if (label) label.textContent = element.title || 'Bereich';
      node.classList.toggle('selected', state.selection === element.id);
      return;
    }

    node.style.transform = `translate(${element.x}px, ${element.y}px)`;
    node.style.width = `${element.w}px`;
    if (element.type === 'text') node.style.fontSize = `${element.size || 18}px`;
    node.classList.toggle('selected', state.selection === element.id);
    node.classList.toggle('editing', state.editingId === element.id);
    if (element.type === 'note') {
      node.style.backgroundColor = NOTE_FILLS[element.fill] || NOTE_FILLS.yellow;
    }
    const body = node.querySelector('.body');
    if (body && state.editingId !== element.id) {
      body.innerHTML = window.InkMD.render(element.text || '');
    }
    if (element.type === 'note') updateNoteTools(node, element);
  }

  function updateNoteTools(node, element) {
    const tools = node.querySelector('.note-tools');
    if (!tools) return;
    const comments = (state.doc?.comments || []).filter((comment) => comment.elementId === element.id && !comment.resolved);
    const reactions = (state.doc?.reactions || []).filter((reaction) => reaction.elementId === element.id);
    const yes = reactions.filter((reaction) => reaction.value === 'yes');
    const no = reactions.filter((reaction) => reaction.value === 'no');
    const set = (name, list, emptyTitle) => {
      const button = tools.querySelector(`[data-note-tool="${name}"]`);
      if (!button) return;
      const count = button.querySelector('.note-tool-count');
      if (count) count.textContent = list.length ? String(list.length) : '';
      button.classList.toggle('has-count', list.length > 0);
      button.title = list.length ? `${emptyTitle}: ${list.map((item) => item.by).join(', ')}` : emptyTitle;
    };
    set('comments', comments, comments.length ? 'Offene Kommentare' : 'Kommentar hinzufügen');
    set('yes', yes, 'Ja');
    set('no', no, 'Nein');
    if (comments.length) tools.querySelector('[data-note-tool="comments"]').title = `${comments.length} offene ${comments.length === 1 ? 'Kommentar' : 'Kommentare'}`;
    tools.classList.toggle('has-counts', comments.length + yes.length + no.length > 0);
  }

  function toggleTask(id, index) {
    if (!state.canWrite || state.editingId) return;
    const element = findEl(id);
    if (!element || !['note', 'text'].includes(element.type)) return;
    const text = String(element.text || '');
    let cursor = -1;
    let changed = false;
    const next = text.replace(
      /^(\s*[-*+]\s+)\[([ xX])\]|\[([ xX])\]/gm,
      (match, prefix, taskMark, inlineMark) => {
        cursor += 1;
        if (cursor !== index) return match;
        changed = true;
        const mark = taskMark !== undefined ? taskMark : inlineMark;
        const replacement = mark === ' ' ? '[x]' : '[ ]';
        return prefix ? prefix + replacement : replacement;
      },
    );
    if (!changed) return;
    pushHistory();
    element.text = next;
    state.dirty = true;
    saveSoon();
    renderWorld();
    requestPaint();
  }

  function applyFormat(kind) {
    const body = document.querySelector('.el.editing .body');
    if (!body) return;
    body.focus();
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) return;
    if (kind === 'done') {
      finishEdit(false);
      return;
    }
    if (kind === 'h2' || kind === 'bullet' || kind === 'task') {
      selection.collapseToStart();
      try { selection.modify('move', 'backward', 'lineboundary'); } catch { /* ignore */ }
      const prefix = kind === 'h2' ? '## ' : kind === 'bullet' ? '- ' : '- [ ] ';
      document.execCommand('insertText', false, prefix);
      return;
    }
    const markers = kind === 'bold' ? '**' : kind === 'italic' ? '*' : '`';
    const selected = selection.toString();
    if (selected) {
      document.execCommand('insertText', false, markers + selected + markers);
    } else {
      document.execCommand('insertText', false, markers + markers);
      for (let i = 0; i < markers.length; i += 1) {
        try { selection.modify('move', 'backward', 'character'); } catch { /* ignore */ }
      }
    }
  }

  function beginEdit(id) {
    if (!state.canWrite) return;
    const element = findEl(id);
    if (!element || !['note', 'text'].includes(element.type)) return;
    select(id);
    state.editingId = id;
    state.editOriginal = element.text || '';
    const node = state.nodes.get(id);
    if (!node) return;
    const body = node.querySelector('.body');
    body.textContent = element.text || '';
    body.setAttribute('contenteditable', 'plaintext-only');
    node.classList.add('editing');
    dom.formatBar.classList.remove('hidden');
    body.focus();
    const range = document.createRange();
    range.selectNodeContents(body);
    range.collapse(false);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    body.onkeydown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finishEdit(true);
      }
    };
    body.onblur = () => {
      if (state.editingId === id) finishEdit(false);
    };
  }

  function finishEdit(cancel) {
    const id = state.editingId;
    if (!id) return;
    const element = findEl(id);
    const node = state.nodes.get(id);
    state.editingId = null;
    dom.formatBar.classList.add('hidden');
    if (!element || !node) return;
    const body = node.querySelector('.body');
    const rawText = body ? body.innerText : state.editOriginal;
    if (body) body.removeAttribute('contenteditable');
    node.classList.remove('editing');
    const normalize = window.InkText
      ? window.InkText.normalizeEditorText
      : (value) => String(value || '').replace(/\u00a0/g, ' ');
    const text = cancel ? state.editOriginal : normalize(rawText);
    if (!cancel) {
      if (!text.trim()) {
        removeElement(id);
        return;
      }
      if (text !== state.editOriginal) {
        pushHistory();
        element.text = text.slice(0, 20000);
        state.dirty = true;
        saveSoon();
      }
    }
    renderWorld();
    requestPaint();
  }

  /* ------------------------------------------------------------- hit tests */

  function findEl(id) {
    if (!state.doc) return null;
    return state.doc.elements.find((element) => element.id === id) || null;
  }

  function bboxFor(element) {
    if (!element) return null;
    if (element.type === 'stroke') {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [x, y] of element.points || []) {
        minX = Math.min(minX, x); minY = Math.min(minY, y);
        maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
      }
      if (!Number.isFinite(minX)) return null;
      return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    }
    if (element.type === 'arrow') {
      return {
        x: Math.min(element.x, element.x2),
        y: Math.min(element.y, element.y2),
        w: Math.abs(element.x2 - element.x),
        h: Math.abs(element.y2 - element.y),
      };
    }
    if (element.type === 'sticker') {
      const size = element.size || 44;
      return { x: element.x - size / 2, y: element.y - size / 2, w: size, h: size };
    }
    if (element.type === 'note' || element.type === 'text') {
      const node = state.nodes.get(element.id);
      const height = node ? node.offsetHeight : (element.h || 120);
      return { x: element.x, y: element.y, w: element.w, h: height };
    }
    return { x: element.x, y: element.y, w: element.w, h: element.h };
  }

  function hitTest(point) {
    if (!state.doc) return null;
    const tolerance = 8 / state.view.s;
    for (let i = state.doc.elements.length - 1; i >= 0; i -= 1) {
      const element = state.doc.elements[i];
      if (state.pending.has(element.id)) continue;
      const box = bboxFor(element);
      if (!box) continue;
      const inside = point.x >= box.x - tolerance && point.x <= box.x + box.w + tolerance
        && point.y >= box.y - tolerance && point.y <= box.y + box.h + tolerance;
      if (element.type === 'stroke') {
        if (nearPolyline(point, element.points, tolerance + (element.width || 2) / 2)) return element;
      } else if (element.type === 'arrow') {
        if (distanceToSegment(point, { x: element.x, y: element.y }, { x: element.x2, y: element.y2 }) < tolerance + 3) return element;
      } else if (element.type === 'frame') {
        if (!inside) continue;
        const nearBorder = Math.abs(point.x - box.x) < tolerance
          || Math.abs(point.x - box.x - box.w) < tolerance
          || Math.abs(point.y - box.y) < tolerance
          || Math.abs(point.y - box.y - box.h) < tolerance;
        if (nearBorder || point.y <= box.y + 30) return element;
        continue;
      } else if (element.type === 'rect' || element.type === 'ellipse') {
        if (!inside) continue;
        if (element.type === 'rect') {
          const nearBorder = Math.abs(point.x - box.x) < tolerance || Math.abs(point.x - box.x - box.w) < tolerance
            || Math.abs(point.y - box.y) < tolerance || Math.abs(point.y - box.y - box.h) < tolerance;
          if (nearBorder || (element.fill && element.fill !== 'none' && point.x >= box.x && point.x <= box.x + box.w && point.y >= box.y && point.y <= box.y + box.h)) return element;
        } else {
          const cx = box.x + box.w / 2;
          const cy = box.y + box.h / 2;
          const rx = Math.max(1, box.w / 2);
          const ry = Math.max(1, box.h / 2);
          const value = ((point.x - cx) ** 2) / (rx * rx) + ((point.y - cy) ** 2) / (ry * ry);
          if (Math.abs(value - 1) < 0.22) return element;
        }
      } else if (inside) {
        return element;
      }
    }
    return null;
  }

  function elementsInsideFrame(frame) {
    const box = bboxFor(frame);
    if (!box) return [];
    return (state.doc?.elements || []).filter((element) => {
      if (element.id === frame.id || element.type === 'frame') return false;
      const childBox = bboxFor(element);
      if (!childBox) return false;
      const cx = childBox.x + childBox.w / 2;
      const cy = childBox.y + childBox.h / 2;
      return cx >= box.x && cx <= box.x + box.w && cy >= box.y && cy <= box.y + box.h;
    });
  }

  function translateElement(element, snapshot, dx, dy) {
    if (element.type === 'stroke') {
      element.points = snapshot.points.map(([x, y]) => [x + dx, y + dy]);
    } else if (element.type === 'arrow') {
      element.x = snapshot.x + dx;
      element.y = snapshot.y + dy;
      element.x2 = snapshot.x2 + dx;
      element.y2 = snapshot.y2 + dy;
    } else {
      element.x = snapshot.x + dx;
      element.y = snapshot.y + dy;
    }
  }

  function nearPolyline(point, points, tolerance) {
    if (!points || points.length < 2) return false;
    for (let i = 1; i < points.length; i += 1) {
      const a = { x: points[i - 1][0], y: points[i - 1][1] };
      const b = { x: points[i][0], y: points[i][1] };
      if (distanceToSegment(point, a, b) <= tolerance) return true;
    }
    return false;
  }

  function distanceToSegment(p, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lengthSq = dx * dx + dy * dy;
    if (!lengthSq) return Math.hypot(p.x - a.x, p.y - a.y);
    const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq, 0, 1);
    return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
  }

  /* ------------------------------------------------------------- selection */

  function select(id) {
    const previous = state.selection;
    if (state.editingId && state.editingId !== id) finishEdit(false);
    state.selection = id || null;
    if (previous && state.nodes.get(previous)) state.nodes.get(previous).classList.remove('selected');
    if (id && state.nodes.get(id)) state.nodes.get(id).classList.add('selected');
    requestPaint();
  }

  /* ------------------------------------------------------------- mutation */

  function pushHistory() {
    if (!state.doc) return;
    state.history.push(JSON.stringify(state.doc.elements));
    if (state.history.length > 60) state.history.shift();
    state.future.length = 0;
  }

  function undo() {
    if (!state.doc || !state.history.length || !state.canWrite) return;
    state.future.push(JSON.stringify(state.doc.elements));
    state.doc.elements = JSON.parse(state.history.pop());
    state.selection = null;
    state.dirty = true;
    saveSoon();
    updateTopbar();
    renderWorld();
    requestPaint();
    updateEmpty();
  }

  function redo() {
    if (!state.doc || !state.future.length || !state.canWrite) return;
    state.history.push(JSON.stringify(state.doc.elements));
    state.doc.elements = JSON.parse(state.future.pop());
    state.selection = null;
    state.dirty = true;
    saveSoon();
    updateTopbar();
    renderWorld();
    requestPaint();
    updateEmpty();
  }

  function addElement(element) {
    if (!state.canWrite) return null;
    pushHistory();
    const normalized = {
      id: uid(),
      author: 'user',
      created: new Date().toISOString(),
      ...element,
    };
    state.doc.elements.push(normalized);
    state.dirty = true;
    saveSoon();
    updateTopbar();
    renderWorld();
    requestPaint();
    updateEmpty();
    return normalized;
  }

  function removeElement(id, options) {
    if (!state.canWrite) return;
    const element = findEl(id);
    if (!element) return;
    if (!options || !options.skipHistory) pushHistory();
    state.doc.elements = state.doc.elements.filter((item) => item.id !== id);
    if (state.selection === id) state.selection = null;
    if (state.editingId === id) state.editingId = null;
    state.dirty = true;
    saveSoon();
    updateTopbar();
    renderWorld();
    requestPaint();
    updateEmpty();
  }

  function removeSelected() {
    if (!state.selection) return;
    finishEdit(false);
    removeElement(state.selection);
  }

  function saveSoon() {
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(saveNow, 260);
  }

  async function saveNow() {
    if (!state.doc || !state.dirty || !state.canWrite) return;
    state.dirty = false;
    clearTimeout(state.saveTimer);
    try {
      const result = await api('PUT', `/api/boards/${state.doc.id}`, {
        doc: state.doc,
        clientId: state.clientId,
      });
      if (state.doc) state.doc.rev = result.rev;
    } catch (error) {
      state.dirty = true;
      toast('Speichern fehlgeschlagen: ' + error.message);
    }
  }

  /* ---------------------------------------------------------------- pointer */

  function onStagePointerDown(event) {
    if (!state.doc) return;
    if (event.target !== dom.ink) return;
    if (state.swallowPointer) {
      state.swallowPointer = false;
      return;
    }
    if (state.editingId) finishEdit(false);
    if (event.button === 1 || state.spaceDown) {
      event.preventDefault();
      state.interaction = {
        kind: 'pan',
        sx: event.clientX,
        sy: event.clientY,
        vx: state.view.x,
        vy: state.view.y,
      };
      dom.stage.style.cursor = 'grabbing';
      return;
    }
    if (event.button !== 0) return;

    const point = screenToWorld(event.clientX, event.clientY);

    if (state.tool === 'select') {
      const hit = hitTest(point);
      if (!state.canWrite) {
        select(hit ? hit.id : null);
        return;
      }
      if (hit) {
        select(hit.id);
        pushHistory();
        state.interaction = {
          kind: 'drag-el', id: hit.id, sx: event.clientX, sy: event.clientY,
          ox: hit.x, oy: hit.y, points: hit.points ? hit.points.map((p) => [...p]) : null,
          x2: hit.x2, y2: hit.y2, moved: false, element: hit,
        };
      } else {
        select(null);
      }
      return;
    }

    if (!state.canWrite) return;

    if (state.tool === 'pen') {
      state.interaction = { kind: 'pen', points: [[point.x, point.y]] };
      state.draft = { kind: 'pen', points: state.interaction.points };
      requestPaint();
      return;
    }

    if (state.tool === 'eraser') {
      state.interaction = { kind: 'erase', erased: 0 };
      eraseAt(point);
      return;
    }

    if (state.tool === 'note' || state.tool === 'text') {
      const width = state.tool === 'note' ? 220 : 320;
      const element = addElement({
        type: state.tool,
        x: Math.round(point.x - (state.tool === 'note' ? width / 2 : 0)),
        y: Math.round(point.y - (state.tool === 'note' ? 26 : 12)),
        w: width,
        h: state.tool === 'note' ? 140 : 60,
        text: '',
        ...(state.tool === 'note'
          ? { fill: NOTE_CYCLE[state.doc.elements.length % NOTE_CYCLE.length] }
          : { size: 18 }),
      });
      select(element.id);
      requestAnimationFrame(() => beginEdit(element.id));
      return;
    }

    if (state.tool === 'rect' || state.tool === 'ellipse' || state.tool === 'arrow' || state.tool === 'frame') {
      state.interaction = { kind: 'shape', tool: state.tool, start: point };
      state.draft = { kind: 'shape', tool: state.tool, start: point, current: point };
      return;
    }

    if (state.tool === 'sticker') {
      const element = addElement({
        type: 'sticker',
        x: Math.round(point.x),
        y: Math.round(point.y),
        emoji: state.emoji,
        size: 46,
        rot: Math.round((Math.random() * 16 - 8) * 10) / 10,
      });
      select(element.id);
      return;
    }
  }

  function eraseAt(point) {
    const hit = hitTest(point);
    if (!hit) return;
    removeElement(hit.id, { skipHistory: state.interaction && state.interaction.erased > 0 });
    if (state.interaction) state.interaction.erased += 1;
  }

  function onWindowPointerMove(event) {
    if (state.guest) sendGuestCursor(event);
    const interaction = state.interaction;
    if (!interaction) return;

    if (interaction.kind === 'pan') {
      state.view.x = interaction.vx + (event.clientX - interaction.sx);
      state.view.y = interaction.vy + (event.clientY - interaction.sy);
      applyView();
      return;
    }

    const point = screenToWorld(event.clientX, event.clientY);

    if (interaction.kind === 'pen') {
      const last = interaction.points[interaction.points.length - 1];
      const min = 1.4 / state.view.s;
      if (Math.hypot(point.x - last[0], point.y - last[1]) >= min) {
        interaction.points.push([Math.round(point.x * 2) / 2, Math.round(point.y * 2) / 2]);
        state.draft.points = interaction.points;
        requestPaint();
      }
      return;
    }

    if (interaction.kind === 'shape') {
      state.draft.current = point;
      requestPaint();
      return;
    }

    if (interaction.kind === 'drag-el') {
      const dx = (event.clientX - interaction.sx) / state.view.s;
      const dy = (event.clientY - interaction.sy) / state.view.s;
      const element = interaction.element;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) interaction.moved = true;
      if (element.type === 'stroke') {
        element.points = interaction.points.map(([x, y]) => [x + dx, y + dy]);
      } else if (element.type === 'arrow') {
        element.x2 = interaction.x2 + dx;
        element.y2 = interaction.y2 + dy;
        element.x = interaction.ox + dx;
        element.y = interaction.oy + dy;
      } else {
        element.x = interaction.ox + dx;
        element.y = interaction.oy + dy;
      }
      const node = state.nodes.get(element.id);
      if (node) {
        node.style.transform = element.type === 'sticker'
          ? `translate(${element.x}px, ${element.y}px) translate(-50%, -50%) rotate(${element.rot || 0}deg)`
          : `translate(${element.x}px, ${element.y}px)`;
      }
      for (const child of interaction.children || []) {
        translateElement(child.element, child, dx, dy);
        const childNode = state.nodes.get(child.element.id);
        if (childNode) {
          childNode.style.transform = child.element.type === 'sticker'
            ? `translate(${child.element.x}px, ${child.element.y}px) translate(-50%, -50%) rotate(${child.element.rot || 0}deg)`
            : `translate(${child.element.x}px, ${child.element.y}px)`;
        }
      }
      requestPaint();
      return;
    }

    if (interaction.kind === 'resize') {
      const width = clamp(interaction.startW + (event.clientX - interaction.sx) / state.view.s, 130, 700);
      interaction.element.w = Math.round(width);
      const node = state.nodes.get(interaction.element.id);
      if (node) node.style.width = `${interaction.element.w}px`;
      return;
    }

    if (interaction.kind === 'erase') {
      eraseAt(point);
    }
  }

  function onWindowPointerUp(event) {
    const interaction = state.interaction;
    if (!interaction) return;
    state.interaction = null;

    if (interaction.kind === 'pan') {
      dom.stage.style.cursor = state.spaceDown ? 'grab' : 'default';
      return;
    }

    if (interaction.kind === 'pen') {
      state.draft = null;
      const points = simplify(interaction.points, 1.1);
      if (points.length > 1) {
        addElement({
          type: 'stroke',
          points,
          color: state.inkColor,
          width: 2.4,
        });
      }
      requestPaint();
      return;
    }

    if (interaction.kind === 'shape') {
      const end = event && Number.isFinite(event.clientX)
        ? screenToWorld(event.clientX, event.clientY)
        : (state.draft ? state.draft.current : interaction.start);
      state.draft = null;
      commitShape(interaction.tool, interaction.start, end);
      return;
    }

    if (interaction.kind === 'drag-el' || interaction.kind === 'resize') {
      if (interaction.moved || interaction.kind === 'resize') {
        state.dirty = true;
        saveSoon();
      } else if (interaction.kind === 'drag-el') {
        // A plain click should not leave a history entry behind.
        state.history.pop();
      }
      requestPaint();
      return;
    }

    if (interaction.kind === 'erase') {
      state.dirty = true;
      saveSoon();
    }
  }

  function commitShape(tool, start, end) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    if (Math.hypot(dx, dy) < 5) {
      requestPaint();
      return;
    }
    if (tool === 'arrow') {
      addElement({
        type: 'arrow',
        x: Math.round(start.x),
        y: Math.round(start.y),
        x2: Math.round(end.x),
        y2: Math.round(end.y),
        color: state.inkColor,
        width: 2,
      });
    } else if (tool === 'frame') {
      const created = addElement({
        type: 'frame',
        x: Math.round(Math.min(start.x, end.x)),
        y: Math.round(Math.min(start.y, end.y)),
        w: Math.max(140, Math.round(Math.abs(dx))),
        h: Math.max(100, Math.round(Math.abs(dy))),
        title: 'Bereich',
        color: state.inkColor,
      });
      if (created) {
        select(created.id);
        setTool('select');
      }
    } else {
      addElement({
        type: tool,
        x: Math.round(Math.min(start.x, end.x)),
        y: Math.round(Math.min(start.y, end.y)),
        w: Math.max(6, Math.round(Math.abs(dx))),
        h: Math.max(6, Math.round(Math.abs(dy))),
        color: state.inkColor,
        width: 2,
        fill: 'none',
      });
    }
    requestPaint();
  }

  function simplify(points, tolerance) {
    if (!points || points.length < 3) return points || [];
    const sq = tolerance * tolerance;
    const keep = new Uint8Array(points.length);
    keep[0] = 1;
    keep[points.length - 1] = 1;
    const stack = [[0, points.length - 1]];
    while (stack.length) {
      const [first, last] = stack.pop();
      let maxDist = 0;
      let index = -1;
      for (let i = first + 1; i < last; i += 1) {
        const d = segmentDistanceSq(points[i], points[first], points[last]);
        if (d > maxDist) {
          maxDist = d;
          index = i;
        }
      }
      if (maxDist > sq && index > 0) {
        keep[index] = 1;
        stack.push([first, index], [index, last]);
      }
    }
    return points.filter((_, i) => keep[i]);
  }

  function segmentDistanceSq(p, a, b) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const lengthSq = dx * dx + dy * dy;
    if (!lengthSq) return (p[0] - a[0]) ** 2 + (p[1] - a[1]) ** 2;
    let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lengthSq;
    t = clamp(t, 0, 1);
    const x = a[0] + t * dx;
    const y = a[1] + t * dy;
    return (p[0] - x) ** 2 + (p[1] - y) ** 2;
  }

  function onNodePointerDown(event) {
    if (state.tool !== 'select' || event.button !== 0 || !state.canWrite) return;
    if (event.target instanceof Element && event.target.closest('input, textarea, .frame-title-input, .note-tool')) return;
    if (state.editingId === event.currentTarget.dataset.id) return;
    const id = event.currentTarget.dataset.id;
    const element = findEl(id);
    if (!element) return;
    event.stopPropagation();
    event.preventDefault();
    select(id);
    pushHistory();
    state.interaction = {
      kind: 'drag-el',
      id,
      element,
      sx: event.clientX,
      sy: event.clientY,
      ox: element.x,
      oy: element.y,
      points: element.points ? element.points.map((p) => [...p]) : null,
      x2: element.x2,
      y2: element.y2,
      children: element.type === 'frame' ? elementsInsideFrame(element).map((child) => ({
        element: child,
        x: child.x,
        y: child.y,
        points: child.points ? child.points.map((point) => [...point]) : null,
        x2: child.x2,
        y2: child.y2,
      })) : [],
      moved: false,
    };
  }

  function onHandleDown(event) {
    if (!state.canWrite) return;
    event.stopPropagation();
    event.preventDefault();
    const id = event.currentTarget.parentElement.dataset.id;
    const element = findEl(id);
    if (!element) return;
    pushHistory();
    state.interaction = {
      kind: 'resize',
      id,
      element,
      sx: event.clientX,
      startW: element.w,
    };
  }

  function onNodeDoubleClick(event) {
    if (state.tool !== 'select' || !state.canWrite) return;
    if (event.target instanceof Element && event.target.closest('.note-tool')) return;
    const element = findEl(event.currentTarget.dataset.id);
    if (!element) return;
    event.stopPropagation();
    if (element.type === 'frame') beginFrameTitleEdit(element.id);
    else beginEdit(element.id);
  }

  function beginFrameTitleEdit(id) {
    if (!state.canWrite) return;
    const element = findEl(id);
    const node = state.nodes.get(id);
    if (!element || !node) return;
    select(id);
    const label = node.querySelector('.frame-label');
    if (!label || label.querySelector('input')) return;
    const input = document.createElement('input');
    input.className = 'frame-title-input';
    input.value = element.title || 'Bereich';
    input.maxLength = 80;
    input.setAttribute('aria-label', 'Bereich benennen');
    label.textContent = '';
    label.appendChild(input);
    input.focus();
    input.select();
    input.addEventListener('pointerdown', (event) => event.stopPropagation());
    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      const value = save ? input.value.trim().slice(0, 80) : '';
      if (save && value && value !== element.title) {
        pushHistory();
        element.title = value;
        state.dirty = true;
        saveSoon();
      }
      label.textContent = element.title || 'Bereich';
      requestPaint();
    };
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); finish(true); }
      if (event.key === 'Escape') { event.preventDefault(); finish(false); }
    });
    input.addEventListener('blur', () => finish(true));
  }

  /* ------------------------------------------------------------------ wheel */

  function onWheel(event) {
    if (!state.doc) return;
    event.preventDefault();
    if (event.ctrlKey || event.metaKey) {
      const factor = Math.exp(-event.deltaY * 0.0022);
      zoomAt(event.clientX, event.clientY, factor);
    } else {
      state.view.x -= event.deltaX;
      state.view.y -= event.deltaY;
      applyView();
    }
  }

  /* --------------------------------------------------------------- keyboard */

  function onKeyDown(event) {
    const target = event.target;
    if (target instanceof Element && (target.matches('input, textarea, select') || target.isContentEditable)) return;

    if (event.key === 'Escape') {
      if (state.editingId) { finishEdit(true); return; }
      if (dom.settings.classList.contains('open')) { closeSettings(); return; }
      select(null);
      return;
    }

    if (!state.doc) return;

    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      if (event.shiftKey) redo(); else undo();
      return;
    }
    if ((event.metaKey || event.ctrlKey) && event.key === '0') {
      event.preventDefault();
      fitToContent(true);
      return;
    }

    if (!state.canWrite) return;

    if (event.key === ' ') {
      state.spaceDown = true;
      dom.stage.style.cursor = 'grab';
      event.preventDefault();
      return;
    }

    if (event.key === 'Delete' || event.key === 'Backspace') {
      if (state.selection) {
        event.preventDefault();
        removeSelected();
      }
      return;
    }

    const tool = SHORTCUTS[event.key.toLowerCase()];
    if (tool && !event.metaKey && !event.ctrlKey && !event.altKey) {
      if (state.doc.tools.includes(tool)) {
        event.preventDefault();
        setTool(tool);
      }
    }
  }

  function onKeyUp(event) {
    if (event.key === ' ') {
      state.spaceDown = false;
      if (!state.interaction) dom.stage.style.cursor = state.tool === 'select' ? 'default' : 'crosshair';
    }
  }

  /* ----------------------------------------------------------------- agent */

  function enqueueAgentStep(step) {
    state.queue.push(step);
    pumpQueue();
  }

  async function pumpQueue() {
    if (state.playing) return;
    state.playing = true;
    const epoch = state.queueEpoch;
    showCursor();
    try {
      while (state.queue.length && epoch === state.queueEpoch) {
        const step = state.queue.shift();
        try {
          await runAgentStep(step);
        } catch (error) {
          console.error('agent step failed', error, step);
        }
      }
    } finally {
      if (epoch === state.queueEpoch) {
        state.playing = false;
        if (!state.assistantBusy) clearAgentStatus(700);
        scheduleIdle();
      }
    }
  }

  async function runAgentStep(step) {
    if (!step || !step.op) return;
    const doc = state.doc;
    if (!doc) return;

    if (step.op === 'move') {
      setAgentStatus('Fährt zur Stelle …');
      showCursor();
      await Promise.all([
        tweenCursor(step.x, step.y, step.ms),
        ensureVisible(step.x, step.y),
      ]);
      return;
    }

    if (step.op === 'say') {
      setAgentStatus('Spricht …');
      if (Number.isFinite(step.x) && Number.isFinite(step.y)) {
        await tweenCursor(step.x, step.y, 520);
      }
      showCursor();
      await say(step.text, step.ms);
      return;
    }

    if (step.op === 'add' && step.element) {
      const element = step.element;
      setAgentStatus(`Zeichnet ${actionLabel(element.type)} …`);
      if (!findEl(element.id)) {
        state.doc.elements.push(element);
        addPending(element.id);
        renderWorld();
      } else {
        addPending(element.id);
      }
      await ensureVisibleBox(bboxFor(element) || { x: 0, y: 0, w: 0, h: 0 });
      if (element.type === 'stroke' || element.type === 'rect' || element.type === 'ellipse' || element.type === 'arrow') {
        await animatePath(element, step.ms);
      } else {
        const anchor = anchorOf(element);
        await tweenCursor(anchor.x, anchor.y, step.ms || 650);
        pressCursor();
        await sleep(140);
        reveal(element.id);
        const node = state.nodes.get(element.id);
        if (node) {
          node.classList.add('enter');
          setTimeout(() => node.classList.remove('enter'), 420);
        }
        await sleep(320);
        // Step back so the cursor does not sit on top of the fresh card.
        await tweenCursor(anchor.x - 82, anchor.y - 16, 300);
      }
      return;
    }

    if (step.op === 'pulse') {
      setAgentStatus('Markiert Stelle …');
      await pulseArea(step);
      return;
    }

    if (step.op === 'erase') {
      const element = findEl(step.id);
      if (element) {
        const anchor = anchorOf(element);
        await tweenCursor(anchor.x, anchor.y, 420);
      }
      pressCursor();
      await sleep(260);
      return;
    }

    if (step.op === 'clear') {
      await sleep(220);
    }
  }

  function anchorOf(element) {
    if (element.type === 'stroke') return { x: element.points[0][0], y: element.points[0][1] };
    if (element.type === 'arrow') return { x: element.x, y: element.y };
    if (element.type === 'sticker') return { x: element.x, y: element.y };
    return { x: element.x + 18, y: element.y + 18 };
  }

  function showCursor() {
    state.cursor.vis = true;
    clearTimeout(state.idleTimer);
    dom.cursor.classList.remove('hidden', 'idle');
    placeCursor();
  }

  function scheduleIdle() {
    clearTimeout(state.idleTimer);
    state.idleTimer = setTimeout(() => {
      if (!state.playing) dom.cursor.classList.add('idle');
    }, 4200);
  }

  function placeCursor() {
    const p = worldToScreen(state.cursor.x, state.cursor.y);
    dom.cursor.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
    dom.cursor.classList.toggle('hidden', !state.cursor.vis);
    if (!dom.bubble.classList.contains('hidden')) positionBubble();
  }

  function positionBubble() {
    const p = worldToScreen(state.cursor.x, state.cursor.y);
    const width = dom.stage.clientWidth;
    dom.bubble.classList.toggle('flip', p.x > width - 330);
    dom.bubble.classList.toggle('below', p.y < 180);
  }

  function pressCursor() {
    dom.cursor.classList.remove('press');
    void dom.cursor.offsetWidth;
    dom.cursor.classList.add('press');
    setTimeout(() => dom.cursor.classList.remove('press'), 320);
  }

  function tweenCursor(tx, ty, ms) {
    return new Promise((resolve) => {
      const sx = state.cursor.x;
      const sy = state.cursor.y;
      const dx = tx - sx;
      const dy = ty - sy;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.6 || ms === 0) {
        state.cursor.x = tx;
        state.cursor.y = ty;
        placeCursor();
        resolve();
        return;
      }
      const duration = ms || clamp(dist * 1.05, 320, 1100);
      const nx = dist ? -dy / dist : 0;
      const ny = dist ? dx / dist : 0;
      const bend = dist > 70 ? Math.min(64, dist * 0.12) : 0;
      const cx = (sx + tx) / 2 + nx * bend;
      const cy = (sy + ty) / 2 + ny * bend;
      const start = performance.now();
      const tick = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        const u = 1 - e;
        state.cursor.x = u * u * sx + 2 * u * e * cx + e * e * tx;
        state.cursor.y = u * u * sy + 2 * u * e * cy + e * e * ty;
        placeCursor();
        if (t < 1) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
  }

  function overlayWidth() {
    if (dom.assistant?.classList.contains('open')) return 400;
    if (dom.comments?.classList.contains('open')) return 390;
    return 0;
  }

  async function ensureVisible(x, y) {
    const p = worldToScreen(x, y);
    const width = dom.stage.clientWidth;
    const height = dom.stage.clientHeight;
    const marginX = 96;
    const marginRight = 96 + overlayWidth();
    const marginTop = 86;
    const marginBottom = 74;
    let dx = 0;
    let dy = 0;
    if (p.x < marginX) dx = marginX - p.x;
    else if (p.x > width - marginRight) dx = width - marginRight - p.x;
    if (p.y < marginTop) dy = marginTop - p.y;
    else if (p.y > height - marginBottom) dy = height - marginBottom - p.y;
    if (!dx && !dy) return;
    await animateView({ x: state.view.x + dx, y: state.view.y + dy, s: state.view.s }, 420);
  }

  async function ensureVisibleBox(box) {
    const width = dom.stage.clientWidth;
    const height = dom.stage.clientHeight;
    const left = 74;
    const right = Math.max(left + 80, width - 74 - overlayWidth());
    const top = 86;
    const bottom = height - 76;
    const p = worldToScreen(box.x, box.y);
    const q = worldToScreen(box.x + box.w, box.y + box.h);
    let dx = 0;
    let dy = 0;
    if (q.x > right) dx = right - q.x;
    if (p.x + dx < left) dx = left - p.x;
    if (q.y > bottom) dy = bottom - q.y;
    if (p.y + dy < top) dy = top - p.y;
    if (!dx && !dy) return;
    await animateView({ x: state.view.x + dx, y: state.view.y + dy, s: state.view.s }, 420);
  }

  async function say(text, ms) {
    showCursor();
    dom.bubble.classList.remove('hidden');
    dom.bubble.classList.add('typing');
    dom.bubbleText.textContent = '';
    positionBubble();
    const chars = Array.from(String(text || ''));
    const typeDuration = clamp(chars.length * 15, 380, 1700);
    const start = performance.now();
    await new Promise((resolve) => {
      let shown = 0;
      const tick = (now) => {
        const target = Math.min(chars.length, Math.ceil(((now - start) / typeDuration) * chars.length));
        if (target > shown) {
          shown = target;
          dom.bubbleText.textContent = chars.slice(0, shown).join('');
          positionBubble();
        }
        if (shown < chars.length) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    dom.bubble.classList.remove('typing');
    const hold = ms ? clamp(ms - typeDuration, 700, 4600) : clamp(chars.length * 34, 1100, 3600);
    await sleep(hold);
    dom.bubble.classList.add('hidden');
  }

  async function pulseArea(step) {
    showCursor();
    state.pulse = {
      x: step.x, y: step.y, w: step.w, h: step.h,
      start: performance.now(), dur: step.ms || 1600,
    };
    const center = { x: step.x + step.w / 2, y: step.y + step.h / 2 };
    await Promise.all([
      tweenCursor(center.x, center.y, 380),
      ensureVisible(center.x, center.y),
    ]);
    await new Promise((resolve) => {
      const start = state.pulse.start;
      const tick = (now) => {
        if ((now - start) / state.pulse.dur >= 1) {
          state.pulse = null;
          requestPaint();
          resolve();
        } else {
          requestPaint();
          requestAnimationFrame(tick);
        }
      };
      requestAnimationFrame(tick);
    });
  }

  function elementPath(element) {
    if (element.type === 'stroke') return element.points || [];
    if (element.type === 'arrow') return [[element.x, element.y], [element.x2, element.y2]];
    if (element.type === 'rect') {
      return [
        [element.x, element.y],
        [element.x + element.w, element.y],
        [element.x + element.w, element.y + element.h],
        [element.x, element.y + element.h],
        [element.x, element.y],
      ];
    }
    if (element.type === 'ellipse') {
      const points = [];
      const cx = element.x + element.w / 2;
      const cy = element.y + element.h / 2;
      for (let i = 0; i <= 56; i += 1) {
        const angle = (i / 56) * Math.PI * 2;
        points.push([
          cx + Math.cos(angle) * (element.w / 2),
          cy + Math.sin(angle) * (element.h / 2),
        ]);
      }
      return points;
    }
    return [];
  }

  async function animatePath(element, ms) {
    const points = elementPath(element).map(([x, y]) => [x, y]);
    if (points.length < 2) {
      reveal(element.id);
      return;
    }
    const cumulative = [0];
    for (let i = 1; i < points.length; i += 1) {
      cumulative[i] = cumulative[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    }
    const totalLength = cumulative[cumulative.length - 1];
    const duration = ms || clamp(totalLength * 0.8, 480, 2800);
    const color = element.color || 'agent';
    const width = element.width || 2.4;
    const start = performance.now();
    await new Promise((resolve) => {
      const tick = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const target = totalLength * eased;
        let index = 1;
        while (index < cumulative.length - 1 && cumulative[index] < target) index += 1;
        const previous = index - 1;
        const segment = Math.max(0.0001, cumulative[index] - cumulative[previous]);
        const local = clamp((target - cumulative[previous]) / segment, 0, 1);
        const tip = [
          points[previous][0] + (points[index][0] - points[previous][0]) * local,
          points[previous][1] + (points[index][1] - points[previous][1]) * local,
        ];
        const partial = points.slice(0, index).concat([tip]);
        state.livePath = { points: partial, color, width };
        state.cursor.x = tip[0];
        state.cursor.y = tip[1];
        placeCursor();
        requestPaint();
        if (t < 1) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    state.livePath = null;
    pressCursor();
    await sleep(90);
    reveal(element.id);
    await sleep(260);
  }

  /* --------------------------------------------------------------- settings */

  function setDrawerOpen(drawer, open) {
    if (!drawer) return;
    drawer.classList.toggle('open', open);
    drawer.setAttribute('aria-hidden', String(!open));
    drawer.inert = !open;
  }

  function openSettings() {
    if (!state.doc || state.guest) return;
    if (state.editingId) finishEdit(false);
    closeComments();
    closeAssistant();
    renderSettings();
    setDrawerOpen(dom.settings, true);
    setTimeout(() => {
      const target = dom.setTitle.disabled ? $('#close-settings') : dom.setTitle;
      if (target) target.focus();
    }, 80);
  }

  function closeSettings() {
    setDrawerOpen(dom.settings, false);
  }

  function renderSettings() {
    if (!state.doc) return;
    const locked = state.doc.owner !== 'user';
    if (document.activeElement !== dom.setTitle) dom.setTitle.value = state.doc.title;
    dom.setTitle.disabled = locked;

    $$('#set-theme button').forEach((button) => {
      button.classList.toggle('active', button.dataset.theme === state.doc.theme);
      button.disabled = locked;
    });

    dom.setTools.innerHTML = '';
    for (const tool of TOOLS) {
      const on = state.doc.tools.includes(tool.id);
      const chip = el('button', 'tool-chip' + (on ? ' on' : ''));
      chip.type = 'button';
      chip.disabled = locked;
      chip.appendChild(icon(tool.icon));
      chip.appendChild(el('span', '', tool.label));
      chip.appendChild(el('span', 'tick', '✓'));
      chip.addEventListener('click', async () => {
        const next = new Set(state.doc.tools);
        if (next.has(tool.id)) {
          if (next.size === 1) {
            toast('Mindestens ein Werkzeug muss aktiv bleiben.');
            return;
          }
          next.delete(tool.id);
        } else {
          next.add(tool.id);
        }
        await patchSettings({ tools: [...next] });
      });
      dom.setTools.appendChild(chip);
    }
    dom.toolCount.textContent = `(${state.doc.tools.length}/${TOOLS.length})`;

    dom.ownerName.textContent = state.doc.owner === 'agent' ? 'Der Agent' : 'Du';
    dom.ownerBadge.textContent = state.doc.owner === 'agent' ? 'Inhaber: Agent' : 'Inhaber: Du';
    dom.giveOwner.disabled = locked;
    dom.giveOwner.textContent = state.doc.owner === 'agent' ? 'An mich übergeben' : 'An Agent übergeben';
    dom.ownerHint.innerHTML = locked
      ? `Dieses Blatt gehört dem Agenten. Er steuert Farbe und Werkzeuge. Zurückholen: <code>node cli.mjs settings ${state.doc.id} --owner user</code>`
      : 'Der Inhaber bestimmt Farbe, Name und Werkzeuge. Die andere Person darf weiter zeichnen.';
    dom.deleteBoard.disabled = locked;
  }

  async function patchSettings(patch) {
    if (!state.doc) return;
    try {
      const result = await api('PATCH', `/api/boards/${state.doc.id}/settings`, {
        ...patch,
        clientId: state.clientId,
      });
      state.doc = result.doc;
      document.documentElement.dataset.theme = state.doc.theme;
      updateTopbar();
      buildRail();
      renderSettings();
      applyView();
      toast('Gespeichert.');
    } catch (error) {
      toast(error.message);
      renderSettings();
    }
  }

  async function ensureBrainInfo() {
    if (state.brain) return state.brain;
    try {
      const health = await api('GET', '/api/health');
      state.brain = health.brain || null;
    } catch { /* the panel shows the error when sending */ }
    return state.brain;
  }

  function pendingRun() {
    return (state.doc?.agentRuns || []).find((run) => run.status === 'pending') || null;
  }

  function actionLabel(type) {
    if (type === 'note') return 'Notiz';
    if (type === 'text') return 'Text';
    if (type === 'rect') return 'Kasten';
    if (type === 'ellipse') return 'Kreis';
    if (type === 'arrow') return 'Pfeil';
    if (type === 'sticker') return 'Sticker';
    if (type === 'highlight') return 'Markierung';
    return 'Element';
  }

  function describeActions(actions) {
    const counts = new Map();
    for (const action of Array.isArray(actions) ? actions : []) {
      const label = actionLabel(action.type);
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    if (!counts.size) return 'Keine Zeichnung';
    return [...counts].map(([label, count]) => `${count} ${label}${count === 1 ? '' : label === 'Notiz' ? 'en' : label === 'Text' ? 'e' : label === 'Kasten' ? 'ästen' : label === 'Kreis' ? 'e' : label === 'Pfeil' ? 'e' : label === 'Markierung' ? 'en' : ''}`).join(', ');
  }

  function runStatusLabel(status) {
    if (status === 'accepted') return 'Übernommen';
    if (status === 'discarded') return 'Verworfen';
    if (status === 'undone') return 'Rückgängig gemacht';
    return 'Vorschlag';
  }

  function renderRunCard(run) {
    const card = el('div', 'assistant-run ' + (run.status || 'pending'));
    const head = el('div', 'run-head');
    head.appendChild(el('span', 'run-status', runStatusLabel(run.status)));
    head.appendChild(el('span', 'c-time', relTime(run.createdAt)));
    card.appendChild(head);
    const prompt = String(run.prompt || '').replace(/\s+/g, ' ').trim();
    if (prompt) card.appendChild(el('p', 'run-prompt', `„${prompt.slice(0, 74)}${prompt.length > 74 ? '…' : ''}“`));
    card.appendChild(el('p', 'run-meta', describeActions(run.actions)));
    const actions = el('div', 'run-actions');
    if (run.status === 'pending') {
      const apply = el('button', 'btn primary small', 'Übernehmen');
      apply.type = 'button';
      apply.addEventListener('click', () => applyRun(run.id));
      const discard = el('button', 'btn small', 'Verwerfen');
      discard.type = 'button';
      discard.addEventListener('click', () => discardRun(run.id));
      actions.appendChild(apply);
      actions.appendChild(discard);
    } else if (run.status === 'accepted') {
      const undo = el('button', 'btn small', 'Rückgängig');
      undo.type = 'button';
      undo.addEventListener('click', () => undoRun(run.id));
      actions.appendChild(undo);
    }
    if (actions.childElementCount) card.appendChild(actions);
    return card;
  }

  function renderAssistant() {
    if (!dom.assistantLog) return;
    const log = dom.assistantLog;
    log.innerHTML = '';
    const chat = state.doc?.chat || [];
    const runs = state.doc?.agentRuns || [];
    if (!chat.length && !runs.length && !state.assistantPending && !state.assistantBusy && !state.assistantError) {
      const empty = el('div', 'assistant-empty');
      const art = document.createElement('img');
      art.className = 'assistant-empty-art';
      art.src = '/images/icons/icon-spark.png';
      art.alt = '';
      empty.appendChild(art);
      empty.appendChild(el('span', '', 'Der Agent liest das Blatt und kann direkt darauf schreiben. Frag ihn nach einem Plan, einer Analyse oder einer Beschriftung.'));
      log.appendChild(empty);
    }
    for (const message of chat) {
      const node = el('div', 'assistant-msg ' + (message.role === 'agent' ? 'agent' : 'user'));
      if (message.role === 'agent') {
        const body = el('div', 'body');
        body.innerHTML = window.InkMD.render(message.text || '');
        node.appendChild(body);
      } else {
        node.textContent = message.text;
      }
      log.appendChild(node);
    }
    if (state.assistantPending) {
      log.appendChild(el('div', 'assistant-msg user', state.assistantPending));
    }
    if (state.assistantBusy) {
      log.appendChild(el('div', 'assistant-thinking', state.agentStatus || 'Liest Blatt und Mappe …'));
    }
    if (state.assistantError) {
      log.appendChild(el('div', 'assistant-error', state.assistantError));
    }
    if (state.assistantHelp) {
      const help = el('div', 'assistant-help');
      help.appendChild(el('div', 'assistant-runs-head', 'Kurzbefehle'));
      for (const command of window.InkSlash?.commands || []) {
        const row = el('button', 'assistant-help-row');
        row.type = 'button';
        const code = el('code', '', `/${command.command}`);
        row.appendChild(code);
        row.appendChild(el('span', '', command.description));
        row.addEventListener('click', () => {
          state.assistantHelp = false;
          dom.assistantInput.value = `/${command.command} `;
          hideSlashMenu();
          renderAssistant();
          dom.assistantInput.focus();
        });
        help.appendChild(row);
      }
      log.appendChild(help);
    }
    if (runs.length) {
      const section = el('div', 'assistant-runs');
      section.appendChild(el('div', 'assistant-runs-head', 'Aktionen'));
      for (const run of runs.slice(0, 8)) section.appendChild(renderRunCard(run));
      log.appendChild(section);
    }
    if (state.brain) {
      dom.assistantModel.textContent = `${state.brain.provider} · ${state.brain.model}`;
    } else {
      dom.assistantModel.textContent = 'Modell wird geprüft …';
    }
    dom.assistantSend.disabled = state.assistantBusy;
    dom.analyze.classList.toggle('busy', state.assistantBusy);
    log.scrollTop = log.scrollHeight;
  }

  function setAgentStatus(text) {
    state.agentStatus = text || '';
    clearTimeout(state.statusTimer);
    if (dom.agentStatus) {
      dom.agentStatus.textContent = state.agentStatus;
      dom.agentStatus.classList.toggle('hidden', !state.agentStatus);
    }
    const thinking = dom.assistantLog?.querySelector('.assistant-thinking');
    if (thinking) thinking.textContent = state.agentStatus || 'Liest Blatt und Mappe …';
  }

  function clearAgentStatus(delay = 0) {
    clearTimeout(state.statusTimer);
    const hide = () => {
      state.agentStatus = '';
      dom.agentStatus?.classList.add('hidden');
    };
    if (delay > 0) state.statusTimer = setTimeout(hide, delay);
    else hide();
  }

  function clearGhosts() {
    if (dom.world) dom.world.querySelectorAll('.el.ghost').forEach((node) => node.remove());
    state.ghostShapes = [];
  }

  function actionBox(action) {
    if (!action) return null;
    if (action.type === 'note') return { x: action.x, y: action.y, w: action.w || 250, h: 150 };
    if (action.type === 'text') return { x: action.x, y: action.y, w: action.w || 330, h: 70 };
    if (action.type === 'sticker') {
      const size = action.size || 46;
      return { x: action.x - size / 2, y: action.y - size / 2, w: size, h: size };
    }
    if (action.type === 'arrow') {
      return {
        x: Math.min(action.x, action.x2),
        y: Math.min(action.y, action.y2),
        w: Math.abs(action.x2 - action.x),
        h: Math.abs(action.y2 - action.y),
      };
    }
    if (['rect', 'ellipse', 'highlight'].includes(action.type)) {
      return { x: action.x, y: action.y, w: action.w || 0, h: action.h || 0 };
    }
    return null;
  }

  function ghostUnion(run) {
    const boxes = (run.actions || []).map(actionBox).filter(Boolean);
    if (!boxes.length) return null;
    const minX = Math.min(...boxes.map((box) => box.x));
    const minY = Math.min(...boxes.map((box) => box.y));
    const maxX = Math.max(...boxes.map((box) => box.x + box.w));
    const maxY = Math.max(...boxes.map((box) => box.y + box.h));
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }

  function renderGhosts() {
    if (!dom.world) return;
    clearGhosts();
    if (state.guest) {
      dom.ghostBar?.classList.add('hidden');
      requestPaint();
      return;
    }
    const run = pendingRun();
    if (!run || state.ghostSuppressedRun === run.id) {
      state.ghostShownFor = null;
      dom.ghostBar?.classList.add('hidden');
      requestPaint();
      return;
    }
    for (const action of run.actions || []) {
      if (action.type === 'note' || action.type === 'text') {
        const node = el('div', `el el-${action.type} ghost`);
        node.innerHTML = '<div class="body"></div>';
        node.querySelector('.body').innerHTML = window.InkMD.render(action.text || '');
        node.style.transform = `translate(${action.x}px, ${action.y}px)`;
        node.style.width = `${action.w || (action.type === 'note' ? 250 : 330)}px`;
        if (action.type === 'note') node.style.backgroundColor = NOTE_FILLS[action.fill] || NOTE_FILLS.mint;
        dom.world.appendChild(node);
      } else if (action.type === 'sticker') {
        const node = el('div', 'el el-sticker ghost');
        node.innerHTML = '<span class="emoji"></span>';
        const emoji = node.querySelector('.emoji');
        emoji.textContent = action.emoji || '✨';
        emoji.style.fontSize = `${action.size || 46}px`;
        node.style.transform = `translate(${action.x}px, ${action.y}px) translate(-50%, -50%)`;
        dom.world.appendChild(node);
      } else {
        state.ghostShapes.push(action);
      }
    }
    if (dom.ghostBar) {
      dom.ghostText.textContent = `Agent-Vorschlag: ${describeActions(run.actions)}`;
      dom.ghostBar.classList.remove('hidden');
    }
    if (state.ghostShownFor !== run.id) {
      state.ghostShownFor = run.id;
      const box = ghostUnion(run);
      if (box) ensureVisibleBox(box);
    }
    requestPaint();
  }

  async function applyRun(runId) {
    const run = (state.doc?.agentRuns || []).find((item) => item.id === runId);
    if (!run || run.status !== 'pending' || state.assistantBusy) return;
    state.assistantBusy = true;
    state.assistantError = '';
    state.ghostSuppressedRun = run.id;
    setAgentStatus('Setzt Vorschlag um …');
    renderAssistant();
    renderGhosts();
    try {
      await api('POST', `/api/boards/${state.doc.id}/assistant/apply`, { runId });
    } catch (error) {
      state.assistantError = error.message;
    } finally {
      state.assistantBusy = false;
      state.ghostSuppressedRun = null;
      clearAgentStatus(700);
      renderAssistant();
      renderGhosts();
    }
  }

  async function discardRun(runId) {
    const run = (state.doc?.agentRuns || []).find((item) => item.id === runId);
    if (!run || run.status !== 'pending' || state.assistantBusy) return;
    state.assistantBusy = true;
    state.assistantError = '';
    setAgentStatus('Verwerfe Vorschlag …');
    renderAssistant();
    try {
      await api('POST', `/api/boards/${state.doc.id}/assistant/discard`, { runId });
    } catch (error) {
      state.assistantError = error.message;
    } finally {
      state.assistantBusy = false;
      clearAgentStatus(600);
      renderAssistant();
      renderGhosts();
    }
  }

  async function undoRun(runId) {
    const run = (state.doc?.agentRuns || []).find((item) => item.id === runId);
    if (!run || run.status !== 'accepted' || state.assistantBusy) return;
    state.assistantBusy = true;
    state.assistantError = '';
    setAgentStatus('Mache Agentenrunde rückgängig …');
    renderAssistant();
    try {
      await api('POST', `/api/boards/${state.doc.id}/assistant/undo`, { runId });
    } catch (error) {
      state.assistantError = error.message;
    } finally {
      state.assistantBusy = false;
      clearAgentStatus(600);
      renderAssistant();
      renderGhosts();
    }
  }

  function hideSlashMenu() {
    if (!dom.assistantSlash) return;
    dom.assistantSlash.classList.add('hidden');
    dom.assistantSlash.innerHTML = '';
  }

  function renderSlashMenu() {
    if (!dom.assistantSlash || !window.InkSlash) return;
    const text = dom.assistantInput.value;
    const parsed = window.InkSlash.parse(text);
    if (!text.startsWith('/') || (parsed && parsed.rest)) {
      hideSlashMenu();
      return;
    }
    const query = text.slice(1).split(/\s/)[0].toLowerCase();
    const matches = window.InkSlash.commands.filter((command) => command.command.startsWith(query));
    if (!matches.length) {
      hideSlashMenu();
      return;
    }
    dom.assistantSlash.innerHTML = '';
    for (const command of matches) {
      const button = el('button', 'slash-item');
      button.type = 'button';
      button.appendChild(el('code', '', `/${command.command}`));
      button.appendChild(el('span', '', command.description));
      button.addEventListener('mousedown', (event) => event.preventDefault());
      button.addEventListener('click', () => {
        dom.assistantInput.value = `/${command.command} `;
        hideSlashMenu();
        dom.assistantInput.focus();
      });
      dom.assistantSlash.appendChild(button);
    }
    dom.assistantSlash.classList.remove('hidden');
  }

  async function openAssistant() {
    if (!state.doc || state.guest) return;
    if (state.editingId) finishEdit(false);
    closeSettings();
    closeComments();
    setDrawerOpen(dom.assistant, true);
    dom.stage.classList.add('assistant-open');
    hideSlashMenu();
    renderAssistant();
    await ensureBrainInfo();
    renderAssistant();
    setTimeout(() => dom.assistantInput.focus(), 80);
  }

  function closeAssistant() {
    setDrawerOpen(dom.assistant, false);
    dom.stage.classList.remove('assistant-open');
    hideSlashMenu();
  }

  async function sendAssistant(prompt) {
    const text = String(prompt ?? dom.assistantInput.value ?? '').trim();
    if (!text || !state.doc || state.guest || state.assistantBusy) return;
    const boardId = state.doc.id;
    const parsed = window.InkSlash?.parse(text) || null;
    if (parsed?.action === 'export') {
      dom.assistantInput.value = '';
      hideSlashMenu();
      if (typeof openExport === 'function') openExport();
      else toast('Der Export wird gleich ergänzt.');
      return;
    }
    if (parsed?.action === 'help') {
      dom.assistantInput.value = '';
      hideSlashMenu();
      state.assistantHelp = true;
      renderAssistant();
      return;
    }
    const outgoing = parsed?.known
      ? `${parsed.prompt}${parsed.rest ? `\n\nZusatz: ${parsed.rest}` : ''}`
      : text;
    state.assistantHelp = false;
    hideSlashMenu();
    state.assistantBusy = true;
    state.assistantError = '';
    state.assistantPending = text;
    dom.assistantInput.value = '';
    setAgentStatus('Liest Blatt und Mappe …');
    renderAssistant();
    try {
      const result = await api('POST', `/api/boards/${boardId}/assistant`, { prompt: outgoing });
      if (!state.doc || state.doc.id !== boardId) return;
      const chat = state.doc.chat || (state.doc.chat = []);
      for (const message of [result.userMessage, result.agentMessage]) {
        if (message && !chat.some((item) => item.id === message.id)) chat.push(message);
      }
      if (result.model) state.brain = { provider: 'opencode', model: result.model };
      state.assistantPending = '';
    } catch (error) {
      state.assistantError = error.message;
      state.assistantPending = '';
      dom.assistantInput.value = text;
    } finally {
      state.assistantBusy = false;
      clearAgentStatus(600);
      renderAssistant();
      renderGhosts();
    }
  }

  function renderPresence() {
    if (!dom.presence) return;
    dom.presence.innerHTML = '';
    const others = state.guests.filter((guest) => !state.guest || guest.id !== state.guest.invite.id);
    for (const guest of others.slice(0, 4)) {
      const chip = el('span', 'presence-chip', guest.name);
      chip.style.color = guest.color;
      dom.presence.appendChild(chip);
    }
  }

  function renderGuestCursors() {
    if (!dom.guestLayer) return;
    const now = Date.now();
    const seen = new Set();
    for (const [id, cursor] of [...state.guestCursors]) {
      if (now - cursor.at > 9000) {
        state.guestCursors.delete(id);
        continue;
      }
      if (state.guest && state.guest.invite.id === id) continue;
      seen.add(id);
      let node = dom.guestLayer.querySelector(`[data-guest="${id}"]`);
      if (!node) {
        node = el('div', 'guest-cursor');
        node.dataset.guest = id;
        node.innerHTML = '<svg viewBox="0 0 24 24"><path d="M4 2.2l15.6 8-7 1.5-3 6.7z"/></svg><span class="guest-name"></span>';
        dom.guestLayer.appendChild(node);
      }
      node.querySelector('.guest-name').textContent = cursor.name;
      node.style.setProperty('--c', cursor.color);
      const point = worldToScreen(cursor.x, cursor.y);
      node.style.transform = `translate3d(${point.x}px, ${point.y}px, 0)`;
    }
    for (const node of [...dom.guestLayer.children]) {
      if (!seen.has(node.dataset.guest)) node.remove();
    }
  }

  function sendGuestCursor(event) {
    if (!state.guest || !state.doc) return;
    const rect = dom.stage.getBoundingClientRect();
    if (event.clientY < rect.top || event.clientX < rect.left
      || event.clientX > rect.right || event.clientY > rect.bottom) return;
    const now = Date.now();
    if (now - (state.lastCursorSent || 0) < 150) return;
    state.lastCursorSent = now;
    const point = screenToWorld(event.clientX, event.clientY);
    fetch(`/api/boards/${state.doc.id}/presence`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-invite': state.guest.token },
      body: JSON.stringify({ x: Math.round(point.x), y: Math.round(point.y) }),
    }).catch(() => {});
  }

  function noteLabel(element) {
    if (!element) return 'Notiz';
    if (element.type === 'frame') return `Bereich „${String(element.title || 'Bereich').slice(0, 32)}“`;
    const line = String(element.text || '')
      .split('\n')
      .map((value) => value
        .replace(/^#{1,6}\s*/, '')
        .replace(/^[-*+]\s+(?:\[[ xX]\]\s*)?/, '')
        .replace(/[*_`~]/g, '')
        .trim())
      .find(Boolean);
    if (!line) return element.type === 'text' ? 'Text' : 'Notiz';
    return `${element.type === 'text' ? 'Text' : 'Notiz'} „${line.slice(0, 34)}${line.length > 34 ? '…' : ''}“`;
  }

  function renderComments() {
    if (!dom.commentList) return;
    if (state.commentFilter && !findEl(state.commentFilter)) {
      state.commentFilter = null;
      state.commentTarget = null;
    }
    const target = state.commentFilter ? findEl(state.commentFilter) : null;
    const comments = (state.doc?.comments || [])
      .filter((comment) => !target || comment.elementId === target.id)
      .slice()
      .sort((a, b) => String(a.created).localeCompare(String(b.created)));
    dom.commentList.innerHTML = '';
    dom.commentFilter.classList.toggle('hidden', !target);
    if (target) {
      dom.commentFilterLabel.textContent = noteLabel(target);
      dom.commentInput.placeholder = 'Kommentar zu dieser Notiz';
    } else {
      dom.commentInput.placeholder = 'Kommentar schreiben';
    }
    if (!comments.length) {
      const empty = el('div', 'comment-empty');
      const art = document.createElement('img');
      art.className = 'empty-icon';
      art.src = target ? '/images/icons/icon-sticky.png' : '/images/icons/icon-paperclip.png';
      art.alt = '';
      empty.appendChild(art);
      empty.appendChild(el('span', '', target ? 'Noch kein Kommentar zu dieser Notiz.' : 'Noch keine Kommentare. Der erste Faden beginnt hier.'));
      dom.commentList.appendChild(empty);
    }
    for (const comment of comments) {
      const item = el('div', 'comment' + (comment.resolved ? ' resolved' : ''));
      const dot = el('span', 'c-dot');
      dot.style.setProperty('--c', comment.color || '#b8472f');
      item.appendChild(dot);

      const body = el('div');
      const head = el('div', 'comment-head');
      head.appendChild(el('strong', '', comment.by || 'Du'));
      head.appendChild(el('span', 'c-time', relTime(comment.created)));
      body.appendChild(head);
      if (!target && comment.elementId) {
        const anchorTarget = findEl(comment.elementId);
        if (anchorTarget) {
          const anchor = el('button', 'comment-anchor', noteLabel(anchorTarget));
          anchor.type = 'button';
          anchor.addEventListener('click', () => openComments({ elementId: comment.elementId }));
          body.appendChild(anchor);
        }
      }
      body.appendChild(el('div', 'comment-text', comment.text));
      if (state.canWrite) {
        const actions = el('div', 'comment-actions');
        const toggle = el('button', '', comment.resolved ? 'Wieder öffnen' : 'Erledigt');
        toggle.addEventListener('click', () => resolveComment(comment.id, !comment.resolved));
        actions.appendChild(toggle);
        body.appendChild(actions);
      }
      item.appendChild(body);
      dom.commentList.appendChild(item);
    }
    dom.commentIdentity.textContent = state.guest ? state.guest.invite.name : 'Du';
  }

  function renderActivity() {
    if (!dom.activityList) return;
    const activity = (state.doc?.activity || []).slice();
    dom.activityList.innerHTML = '';
    if (!activity.length) {
      const empty = el('div', 'comment-empty');
      const art = document.createElement('img');
      art.className = 'empty-icon';
      art.src = '/images/icons/icon-pencil.png';
      art.alt = '';
      empty.appendChild(art);
      empty.appendChild(el('span', '', 'Noch keine Änderungen.'));
      dom.activityList.appendChild(empty);
      return;
    }
    for (const item of activity) {
      const row = el('div', 'activity-item' + (item.author === 'agent' ? ' is-agent' : ''));
      const dot = el('span', 'activity-dot');
      row.appendChild(dot);
      const body = el('div', 'activity-body');
      const head = el('div', 'activity-head');
      head.appendChild(el('strong', '', item.by || 'Du'));
      head.appendChild(el('span', 'c-time', relTime(item.at)));
      body.appendChild(head);
      body.appendChild(el('div', 'activity-text', item.detail || ''));
      row.appendChild(body);
      dom.activityList.appendChild(row);
    }
  }

  function renderCollab() {
    if (!dom.comments) return;
    const tab = state.collabTab === 'activity' ? 'activity' : 'comments';
    if (dom.collabTabs) {
      for (const button of dom.collabTabs.querySelectorAll('button[data-tab]')) {
        const active = button.dataset.tab === tab;
        button.classList.toggle('active', active);
        button.setAttribute('aria-selected', active ? 'true' : 'false');
      }
    }
    const unresolved = (state.doc?.comments || []).filter((comment) => !comment.resolved).length;
    if (dom.commentTabCount) {
      dom.commentTabCount.textContent = unresolved ? String(unresolved) : '';
      dom.commentTabCount.classList.toggle('hidden', unresolved === 0);
    }
    if (dom.commentList) dom.commentList.classList.toggle('hidden', tab !== 'comments');
    if (dom.commentCompose) dom.commentCompose.classList.toggle('hidden', tab !== 'comments' || !state.canComment);
    if (dom.activityList) dom.activityList.classList.toggle('hidden', tab !== 'activity');
    if (tab === 'activity') {
      dom.commentFilter?.classList.add('hidden');
      renderActivity();
    } else {
      renderComments();
    }
  }

  function openComments(options = {}) {
    if (!state.doc) return;
    closeSettings();
    closeAssistant();
    if (options.elementId !== undefined) {
      state.commentFilter = options.elementId || null;
      state.commentTarget = options.elementId || null;
    } else {
      state.commentFilter = null;
      state.commentTarget = null;
    }
    state.collabTab = 'comments';
    setDrawerOpen(dom.comments, true);
    renderCollab();
    setTimeout(() => {
      const target = state.canComment ? dom.commentInput : $('#close-comments');
      if (target) target.focus();
    }, 80);
  }

  function closeComments() {
    state.commentFilter = null;
    state.commentTarget = null;
    setDrawerOpen(dom.comments, false);
  }

  async function submitComment() {
    if (!state.doc || !state.canComment) return;
    const text = dom.commentInput.value.trim();
    if (!text) return;
    dom.commentSend.disabled = true;
    try {
      await api('POST', `/api/boards/${state.doc.id}/comments`, {
        text,
        ...(state.commentTarget ? { elementId: state.commentTarget } : {}),
      });
      dom.commentInput.value = '';
      renderCollab();
    } catch (error) {
      toast(error.message);
    } finally {
      dom.commentSend.disabled = false;
    }
  }

  async function resolveComment(id, resolved) {
    if (!state.doc) return;
    try {
      await api('PATCH', `/api/boards/${state.doc.id}/comments/${id}`, { resolved });
    } catch (error) {
      toast(error.message);
    }
  }

  async function toggleReaction(elementId, value) {
    if (!state.doc || !state.canComment) return;
    try {
      await api('POST', `/api/boards/${state.doc.id}/reactions`, { elementId, value });
    } catch (error) {
      toast(error.message);
    }
  }

  async function copyText(value) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      return false;
    }
  }

  function permissionLabel(permission) {
    if (permission === 'read') return 'Lesen';
    if (permission === 'comment') return 'Kommentieren';
    return 'Schreiben';
  }

  function expiryLabel(iso) {
    if (!iso) return 'unbegrenzt';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return 'unbegrenzt';
    if (date.getTime() < Date.now()) return 'abgelaufen';
    return `bis ${date.toLocaleDateString('de-DE')}`;
  }

  async function openShare() {
    if (!state.doc || state.guest) return;
    closeSettings();
    const workspace = state.doc.workspace
      ? state.workspaces.find((item) => item.id === state.doc.workspace)
      : null;
    const scopes = [{ value: 'board', label: 'Dieses Blatt' }];
    if (workspace) scopes.push({ value: 'workspace', label: `Ganze Mappe: ${workspace.name}` });

    closeModal();
    const backdrop = el('div', 'modal-backdrop');
    const modal = el('div', 'modal');
    modal.style.width = 'min(540px, 100%)';
    modal.innerHTML = `
      <div class="modal-head">
        <div>
          <h2 class="modal-title"><img class="modal-title-icon" src="/images/icons/icon-paperclip.png" alt="">Teilen</h2>
          <p>Ein Link, der nur diesen Ausschnitt öffnet.</p>
        </div>
        <button class="icon-btn small" data-close aria-label="Schließen"><svg class="icon"><use href="#i-close"/></svg></button>
      </div>
      <div class="modal-body">
        <div class="field">
          <label for="share-name">Wer bekommt den Link?</label>
          <input id="share-name" class="title-input" maxlength="40" value="Agent" autocomplete="off">
        </div>
        <div class="field">
          <label>Farbe im Blatt</label>
          <div class="color-pick">
            <div class="color-dots" id="share-colors">
              ${GUEST_COLORS.map((color, index) => `<button type="button" class="color-dot${index === 0 ? ' active' : ''}" data-color="${color}" data-name="${GUEST_COLOR_NAMES[index]}" style="--c:${color}" title="${GUEST_COLOR_NAMES[index]}"></button>`).join('')}
            </div>
            <span class="color-name" id="share-color-name">${GUEST_COLOR_NAMES[0]}</span>
          </div>
        </div>
        <div class="field-row">
          <div class="field">
            <label for="share-perm">Darf</label>
            <select id="share-perm" class="select-input">
              <option value="read">Nur lesen</option>
              <option value="comment">Kommentieren</option>
              <option value="write" selected>Zeichnen &amp; schreiben</option>
            </select>
          </div>
          <div class="field">
            <label for="share-expiry">Gültig</label>
            <select id="share-expiry" class="select-input">
              <option value="24">1 Tag</option>
              <option value="168" selected>7 Tage</option>
              <option value="720">30 Tage</option>
              <option value="0">Unbegrenzt</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label for="share-scope">Gilt für</label>
          <select id="share-scope" class="select-input">
            ${scopes.map((scope) => `<option value="${scope.value}">${window.InkMD.escapeHtml(scope.label)}</option>`).join('')}
          </select>
        </div>
        <div class="field hidden" id="share-result">
          <label>Link</label>
          <div class="share-link">
            <input readonly id="share-url">
            <button class="btn small" id="share-copy">Kopieren</button>
          </div>
          <p class="hint" id="share-hint"></p>
        </div>
        <div class="field">
          <label>Aktive Einladungen</label>
          <div id="share-list" class="invite-list"></div>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn small outline" id="share-read">Lese-Link</button>
        <button class="btn" data-close>Schließen</button>
        <button class="btn primary" id="share-create">Einladung erzeugen</button>
      </div>
    `;
    backdrop.appendChild(modal);
    mountModal(backdrop);

    let color = GUEST_COLORS[0];
    $$('.color-dot', modal).forEach((button) => {
      button.addEventListener('click', () => {
        $$('.color-dot', modal).forEach((item) => item.classList.remove('active'));
        button.classList.add('active');
        color = button.dataset.color;
        const name = $('#share-color-name', modal);
        if (name) name.textContent = button.dataset.name || '';
      });
    });

    const scopeSelect = $('#share-scope', modal);
    const nameInput = $('#share-name', modal);
    const permSelect = $('#share-perm', modal);
    const expirySelect = $('#share-expiry', modal);
    const resultField = $('#share-result', modal);
    const urlInput = $('#share-url', modal);
    const hint = $('#share-hint', modal);
    const list = $('#share-list', modal);

    const scopeOf = () => {
      const value = scopeSelect.value;
      return value === 'board'
        ? { scopeType: 'board', scopeId: state.doc.id }
        : { scopeType: 'workspace', scopeId: value };
    };

    const loadInvites = async () => {
      const { scopeType, scopeId } = scopeOf();
      list.innerHTML = '<div class="comment-empty">lade …</div>';
      try {
        const data = await api('GET', `/api/invites?scopeType=${scopeType}&scopeId=${scopeId}`);
        list.innerHTML = '';
        if (!data.invites.length) {
          const empty = el('div', 'comment-empty');
          const art = document.createElement('img');
          art.className = 'empty-icon';
          art.src = '/images/icons/icon-paperclip.png';
          art.alt = '';
          empty.appendChild(art);
          empty.appendChild(el('span', '', 'Noch niemand eingeladen.'));
          list.appendChild(empty);
          return;
        }
        for (const invite of data.invites) {
          const row = el('div', 'invite-row');
          const dot = el('i', 'c-dot');
          dot.style.setProperty('--c', invite.color);
          row.appendChild(dot);
          row.appendChild(el('span', 'invite-name', invite.name));
          row.appendChild(el('span', 'invite-meta', `${permissionLabel(invite.permission)} · ${expiryLabel(invite.expiresAt)}`));
          const revoke = el('button', 'revoke', 'widerrufen');
          revoke.addEventListener('click', async () => {
            try {
              await api('DELETE', `/api/invites/${invite.id}`);
              toast('Einladung widerrufen.');
              await loadInvites();
            } catch (error) {
              toast(error.message);
            }
          });
          row.appendChild(revoke);
          if (invite.url) {
            const open = el('button', 'revoke', 'Link');
            open.addEventListener('click', async () => {
              urlInput.value = invite.url;
              resultField.classList.remove('hidden');
              hint.textContent = invite.localUrl && invite.localUrl !== invite.url ? `Auf diesem Rechner: ${invite.localUrl}` : '';
              if (await copyText(invite.url)) toast('Link kopiert.');
              else { urlInput.focus(); urlInput.select(); }
            });
            row.appendChild(open);
          }
          list.appendChild(row);
        }
      } catch (error) {
        list.innerHTML = '';
        list.appendChild(el('div', 'comment-empty', error.message));
      }
    };

    scopeSelect.addEventListener('change', loadInvites);

    $('#share-read', modal).addEventListener('click', async () => {
      const button = $('#share-read', modal);
      button.disabled = true;
      try {
        const { scopeType, scopeId } = scopeOf();
        const result = await api('POST', '/api/invites', {
          name: 'Lese-Link',
          color: '#6f6a61',
          permission: 'read',
          scopeType,
          scopeId,
          expiresInHours: 0,
        });
        urlInput.value = result.invite.url;
        resultField.classList.remove('hidden');
        hint.textContent = result.invite.localUrl && result.invite.localUrl !== result.invite.url
          ? `Auf diesem Rechner: ${result.invite.localUrl}`
          : '';
        await loadInvites();
        if (await copyText(result.invite.url)) toast('Lese-Link erzeugt und kopiert.');
        else toast('Lese-Link erzeugt.');
      } catch (error) {
        toast(error.message);
      } finally {
        button.disabled = false;
      }
    });

    $('#share-create', modal).addEventListener('click', async () => {
      const name = nameInput.value.trim() || 'Agent';
      const { scopeType, scopeId } = scopeOf();
      try {
        const result = await api('POST', '/api/invites', {
          name,
          color,
          permission: permSelect.value,
          scopeType,
          scopeId,
          expiresInHours: Number(expirySelect.value) || 0,
        });
        urlInput.value = result.invite.url;
        resultField.classList.remove('hidden');
        hint.textContent = result.invite.localUrl && result.invite.localUrl !== result.invite.url
          ? `Auf diesem Rechner: ${result.invite.localUrl}`
          : '';
        await loadInvites();
        if (await copyText(result.invite.url)) toast('Link erzeugt und kopiert.');
        else toast('Link erzeugt.');
      } catch (error) {
        toast(error.message);
      }
    });

    $('#share-copy', modal).addEventListener('click', async () => {
      const value = urlInput.value;
      if (!value) return;
      if (await copyText(value)) toast('Link kopiert.');
      else { urlInput.focus(); urlInput.select(); }
    });

    const close = () => closeModal();
    $$('[data-close]', modal).forEach((button) => button.addEventListener('click', close));
    backdrop.addEventListener('pointerdown', (event) => { if (event.target === backdrop) close(); });
    await loadInvites();
    setTimeout(() => nameInput.focus(), 30);
  }

  /* ----------------------------------------------------------------- export */

  function slugForFile(value) {
    const base = String(value || 'blatt')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
    return base || 'blatt';
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    if (!words.length) return [''];
    const lines = [];
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width <= maxWidth || !line) {
        line = next;
      } else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawFrameExport(ctx, element, theme) {
    const box = bboxFor(element);
    if (!box) return;
    const dark = theme === 'dark';
    ctx.save();
    ctx.fillStyle = dark ? 'rgba(236,230,216,0.035)' : 'rgba(28,28,30,0.025)';
    ctx.strokeStyle = dark ? 'rgba(236,230,216,0.4)' : 'rgba(28,28,30,0.35)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, box.h, 14);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    const label = String(element.title || 'Bereich');
    ctx.font = '600 11px Inter, ui-sans-serif, sans-serif';
    const width = ctx.measureText(label).width + 16;
    ctx.fillStyle = dark ? '#141516' : '#f4f0e6';
    ctx.beginPath();
    ctx.roundRect(box.x + 10, box.y - 10, width, 20, 10);
    ctx.fill();
    ctx.strokeStyle = dark ? 'rgba(236,230,216,0.4)' : 'rgba(28,28,30,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = dark ? '#ece6d8' : '#1c1c1e';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, box.x + 18, box.y);
    ctx.restore();
  }

  function drawNoteExport(ctx, element) {
    const box = bboxFor(element);
    if (!box) return;
    ctx.save();
    ctx.shadowColor = 'rgba(28,28,30,0.16)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 9;
    ctx.fillStyle = NOTE_FILLS[element.fill] || NOTE_FILLS.yellow;
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, box.h, 10);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(box.x + 1, box.y + 1, box.w - 2, box.h - 2, 9);
    ctx.clip();
    ctx.fillStyle = '#1b1d23';
    ctx.font = '13px Inter, ui-sans-serif, sans-serif';
    ctx.textBaseline = 'top';
    let y = box.y + 14;
    for (const line of window.InkExport.plainLines(element.text)) {
      if (!line) { y += 7; continue; }
      for (const part of wrapCanvasText(ctx, line, box.w - 28)) {
        if (y > box.y + box.h - 8) break;
        ctx.fillText(part, box.x + 14, y);
        y += 19.5;
      }
    }
    ctx.restore();
  }

  function drawTextExport(ctx, element, theme) {
    const box = bboxFor(element);
    if (!box) return;
    const size = element.size || 18;
    ctx.save();
    ctx.fillStyle = PALETTES[theme].ink;
    ctx.font = `${size}px Inter, ui-sans-serif, sans-serif`;
    ctx.textBaseline = 'top';
    let y = box.y;
    for (const line of window.InkExport.plainLines(element.text)) {
      if (!line) { y += size * 0.7; continue; }
      for (const part of wrapCanvasText(ctx, line, box.w)) {
        ctx.fillText(part, box.x, y);
        y += size * 1.45;
      }
    }
    ctx.restore();
  }

  function drawStickerExport(ctx, element) {
    const size = element.size || 44;
    ctx.save();
    ctx.font = `${size}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(element.emoji || '✨', element.x, element.y);
    ctx.restore();
  }

  function renderBoardCanvas() {
    if (!state.doc) throw new Error('Kein Blatt geöffnet.');
    const elements = state.doc.elements.filter((element) => !state.pending.has(element.id));
    const boxes = elements.map(bboxFor).filter(Boolean);
    const margin = 60;
    const minX = boxes.length ? Math.min(...boxes.map((box) => box.x)) : 0;
    const minY = boxes.length ? Math.min(...boxes.map((box) => box.y)) : 0;
    const maxX = boxes.length ? Math.max(...boxes.map((box) => box.x + box.w)) : 800;
    const maxY = boxes.length ? Math.max(...boxes.map((box) => box.y + box.h)) : 500;
    const width = Math.max(320, maxX - minX + margin * 2);
    const height = Math.max(240, maxY - minY + margin * 2);
    const scale = Math.max(0.5, Math.min(2, 4096 / Math.max(width, height)));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    const theme = state.doc.theme === 'dark' ? 'dark' : 'light';
    ctx.fillStyle = PALETTES[theme].paper;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(-minX + margin, -minY + margin);

    for (const element of elements.filter((item) => item.type === 'frame')) drawFrameExport(ctx, element, theme);
    for (const element of elements) {
      if (['stroke', 'rect', 'ellipse', 'arrow'].includes(element.type)) drawInk(ctx, element, theme);
    }
    for (const element of elements.filter((item) => item.type === 'note')) drawNoteExport(ctx, element);
    for (const element of elements.filter((item) => item.type === 'text')) drawTextExport(ctx, element, theme);
    for (const element of elements.filter((item) => item.type === 'sticker')) drawStickerExport(ctx, element);

    ctx.restore();
    return canvas;
  }

  function canvasBlob(canvas, type, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Das Bild konnte nicht erzeugt werden.'));
      }, type, quality);
    });
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function jpegBytesFromCanvas(canvas) {
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return { bytes, dataUrl };
  }

  async function exportBoard(format) {
    if (!state.doc) throw new Error('Kein Blatt geöffnet.');
    const canvas = renderBoardCanvas();
    const base = `${slugForFile(state.doc.title)}-${new Date().toISOString().slice(0, 10)}`;
    if (format === 'png') {
      const blob = await canvasBlob(canvas, 'image/png');
      downloadBlob(blob, `${base}.png`);
      return 'PNG gesichert.';
    }
    if (format === 'pdf') {
      const { bytes } = jpegBytesFromCanvas(canvas);
      const pdf = window.InkExport.buildJpegPdf(bytes, canvas.width, canvas.height);
      downloadBlob(new Blob([pdf], { type: 'application/pdf' }), `${base}.pdf`);
      return 'PDF gesichert.';
    }
    if (format === 'html') {
      const { dataUrl } = jpegBytesFromCanvas(canvas);
      const notes = state.doc.elements
        .filter((element) => element.type === 'note' || element.type === 'text')
        .map((element) => `<article><h3>${element.type === 'note' ? 'Notiz' : 'Text'}</h3><div>${window.InkMD.render(element.text || '')}</div></article>`)
        .join('\n');
      const json = JSON.stringify({
        version: 1,
        title: state.doc.title,
        elements: state.doc.elements,
        comments: state.doc.comments || [],
        chat: state.doc.chat || [],
        reactions: state.doc.reactions || [],
        activity: state.doc.activity || [],
        agentRuns: state.doc.agentRuns || [],
      }).replace(/</g, '\\u003c');
      const html = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${window.InkMD.escapeHtml(state.doc.title)}</title>
<style>
body{margin:0;background:#f4f0e6;color:#1c1c1e;font:14px/1.55 Inter,ui-sans-serif,system-ui,sans-serif}
main{max-width:1100px;margin:0 auto;padding:40px 24px 64px}
h1{font-size:28px;letter-spacing:-.03em;margin:0 0 4px}
.meta{color:#6f6a61;font-size:12px;margin:0 0 24px}
img{display:block;width:100%;height:auto;border:1px solid rgba(28,28,30,.14);border-radius:12px;box-shadow:0 20px 40px -30px rgba(28,28,30,.5)}
.notes{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin-top:26px}
article{padding:16px 18px;border:1px solid rgba(28,28,30,.14);border-radius:12px;background:#fbf8ef}
article h3{margin:0 0 8px;font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:#6f6a61}
article .body p:first-child{margin-top:0}
article .body p:last-child{margin-bottom:0}
.box{display:inline-block;width:11px;height:11px;border:1.4px solid #1c1c1e;border-radius:3px;vertical-align:-1px;margin-right:4px}
.box.on{background:#b8472f;border-color:#b8472f}
</style>
</head>
<body>
<main>
<h1>${window.InkMD.escapeHtml(state.doc.title)}</h1>
<p class="meta">inkboard · ${new Date().toLocaleDateString('de-DE')} · ${state.doc.elements.length} Elemente</p>
<img src="${dataUrl}" alt="Export des Blattes ${window.InkMD.escapeHtml(state.doc.title)}">
<section class="notes">${notes}</section>
</main>
<script type="application/json" id="inkboard-data">${json}<\/script>
</body>
</html>`;
      downloadBlob(new Blob([html], { type: 'text/html;charset=utf-8' }), `${base}.html`);
      return 'HTML gesichert.';
    }
    throw new Error('Unbekanntes Format.');
  }

  function openExport() {
    if (!state.doc) return;
    if (state.editingId) finishEdit(false);
    closeSettings();
    closeComments();
    closeAssistant();
    closeModal();
    const backdrop = el('div', 'modal-backdrop');
    const modal = el('div', 'modal export-modal');
    modal.innerHTML = `
      <div class="modal-head">
        <div>
          <h2 class="modal-title"><img class="modal-title-icon" src="/images/icons/icon-nib.png" alt="">Exportieren</h2>
          <p>Das ganze Blatt als Datei, ohne offene Seitenleisten.</p>
        </div>
        <button class="icon-btn small" data-close aria-label="Schließen"><svg class="icon"><use href="#i-close"/></svg></button>
      </div>
      <div class="modal-body">
        <div class="export-grid">
          <button type="button" class="export-card" data-export="png">
            <strong>PNG</strong>
            <span>Bild für Folien, Chat und schnelle Ablagen.</span>
          </button>
          <button type="button" class="export-card" data-export="pdf">
            <strong>PDF</strong>
            <span>Eine Seite zum Drucken und Weitergeben.</span>
          </button>
          <button type="button" class="export-card" data-export="html">
            <strong>HTML</strong>
            <span>Eigenständige Datei mit Bild und lesbaren Notizen.</span>
          </button>
        </div>
        <p class="hint">PDF und PNG zeigen das Blatt in der aktuellen Farbe. Das HTML enthält zusätzlich den Text als lesbare Abschnitte.</p>
      </div>
      <div class="modal-foot">
        <button class="btn" data-close>Schließen</button>
      </div>
    `;
    backdrop.appendChild(modal);
    mountModal(backdrop);
    $$('[data-close]', modal).forEach((button) => button.addEventListener('click', closeModal));
    backdrop.addEventListener('pointerdown', (event) => { if (event.target === backdrop) closeModal(); });
    modal.addEventListener('click', async (event) => {
      const button = event.target.closest('[data-export]');
      if (!button) return;
      const format = button.dataset.export;
      button.disabled = true;
      button.classList.add('busy');
      try {
        const message = await exportBoard(format);
        toast(message);
      } catch (error) {
        toast(error.message || 'Export fehlgeschlagen.');
      } finally {
        button.disabled = false;
        button.classList.remove('busy');
      }
    });
  }

  /* ------------------------------------------------------------------- init */

  function cacheDom() {
    dom.lobby = $('#lobby');
    dom.studio = $('#studio');
    dom.boardGrid = $('#board-grid');
    dom.boardTotal = $('#board-total');
    dom.heroMeta = $('#hero-meta');
    dom.heroActions = $('.hero-actions');
    dom.lobbyHealth = $('#lobby-health');
    dom.modalRoot = $('#modal-root');
    dom.toastRoot = $('#toast-root');
    dom.topbar = $('#topbar');
    dom.boardTitle = $('#board-title');
    dom.ownerChip = $('#owner-chip');
    dom.boardCount = $('#board-count');
    dom.analyze = $('#analyze');
    dom.emptyAnalyze = $('#empty-analyze');
    dom.settingsBtn = $('#settings-btn');
    dom.settings = $('#settings');
    dom.setTitle = $('#set-title');
    dom.setTools = $('#set-tools');
    dom.toolCount = $('#tool-count');
    dom.setTheme = $('#set-theme');
    dom.ownerName = $('#owner-name');
    dom.ownerBadge = $('#owner-badge');
    dom.giveOwner = $('#give-owner');
    dom.ownerHint = $('#owner-hint');
    dom.deleteBoard = $('#delete-board');
    dom.presence = $('#presence');
    dom.shareBtn = $('#share-btn');
    dom.exportBtn = $('#export-btn');
    dom.commentsBtn = $('#comments-btn');
    dom.commentCount = $('#comment-count');
    dom.comments = $('#comments');
    dom.commentList = $('#comment-list');
    dom.commentInput = $('#comment-input');
    dom.commentSend = $('#comment-send');
    dom.commentIdentity = $('#comment-identity');
    dom.commentCompose = $('#comment-compose');
    dom.collabTabs = $('#collab-tabs');
    dom.commentTabCount = $('#comment-tab-count');
    dom.commentFilter = $('#comment-filter');
    dom.commentFilterLabel = $('#comment-filter-label');
    dom.commentFilterClear = $('#comment-filter-clear');
    dom.activityList = $('#activity-list');
    dom.assistant = $('#assistant');
    dom.assistantLog = $('#assistant-log');
    dom.assistantInput = $('#assistant-input');
    dom.assistantSend = $('#assistant-send');
    dom.assistantModel = $('#assistant-model');
    dom.assistantQuick = $('#assistant-quick');
    dom.assistantSlash = $('#assistant-slash');
    dom.guestLayer = $('#guest-layer');
    dom.formatBar = $('#format-bar');
    dom.agentStatus = $('#agent-status');
    dom.ghostBar = $('#ghost-bar');
    dom.ghostText = $('#ghost-text');
    dom.ghostApply = $('#ghost-apply');
    dom.ghostDiscard = $('#ghost-discard');
    dom.newWorkspaceBtn = $('#new-workspace');
    dom.newBoardBtn = $('#new-board');
    dom.lobbyContext = $('#lobby-context');
    dom.rail = $('#rail');
    dom.stage = $('#stage');
    dom.ink = $('#ink');
    dom.ui = $('#ui');
    dom.world = $('#world');
    dom.empty = $('#empty');
    dom.cursor = $('#agent-cursor');
    dom.cursorTag = $('.agent-tag', dom.cursor);
    dom.bubble = $('#agent-bubble');
    dom.bubbleText = $('.bubble-text', dom.bubble);
    dom.zoombar = $('#zoombar');
    dom.zoomLabel = $('#zoom-label');
    dom.hintbar = $('#hintbar');
    dom.back = $('#back');
  }

  function bindEvents() {
    $('#new-board').addEventListener('click', openCreate);
    dom.newWorkspaceBtn.addEventListener('click', openWorkspaceCreate);
    dom.back.addEventListener('click', showLobby);
    dom.shareBtn.addEventListener('click', openShare);
    dom.exportBtn.addEventListener('click', openExport);
    dom.commentsBtn.addEventListener('click', openComments);
    $('#close-comments').addEventListener('click', closeComments);
    dom.commentSend.addEventListener('click', submitComment);
    dom.commentInput.addEventListener('keydown', (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        submitComment();
      }
    });
    if (dom.collabTabs) {
      dom.collabTabs.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-tab]');
        if (!button) return;
        state.collabTab = button.dataset.tab === 'activity' ? 'activity' : 'comments';
        renderCollab();
      });
    }
    if (dom.commentFilterClear) {
      dom.commentFilterClear.addEventListener('click', () => {
        state.commentFilter = null;
        state.commentTarget = null;
        renderCollab();
        dom.commentInput.focus();
      });
    }
    $('#close-assistant').addEventListener('click', closeAssistant);
    dom.assistantSend.addEventListener('click', () => sendAssistant());
    dom.assistantInput.addEventListener('input', renderSlashMenu);
    dom.assistantInput.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && dom.assistantSlash && !dom.assistantSlash.classList.contains('hidden')) {
        event.preventDefault();
        hideSlashMenu();
        return;
      }
      if (event.key === 'Tab' && dom.assistantSlash && !dom.assistantSlash.classList.contains('hidden')) {
        const first = dom.assistantSlash.querySelector('button');
        if (first) {
          event.preventDefault();
          first.click();
          return;
        }
      }
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault();
        sendAssistant();
      }
    });
    dom.assistantQuick.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-prompt]');
      if (!button) return;
      sendAssistant(button.dataset.prompt);
    });
    dom.ghostApply.addEventListener('click', () => {
      const run = pendingRun();
      if (run) applyRun(run.id);
    });
    dom.ghostDiscard.addEventListener('click', () => {
      const run = pendingRun();
      if (run) discardRun(run.id);
    });
    dom.settingsBtn.addEventListener('click', () => {
      if (dom.settings.classList.contains('open')) closeSettings();
      else openSettings();
    });
    $('#close-settings').addEventListener('click', closeSettings);
    dom.analyze.addEventListener('click', openAssistant);
    dom.emptyAnalyze.addEventListener('click', openAssistant);

    dom.stage.addEventListener('pointerdown', onStagePointerDown);
    dom.world.addEventListener('pointerdown', (event) => {
      if (event.target instanceof Element && event.target.closest('.box[data-task]')) {
        event.stopPropagation();
      }
    }, true);
    dom.world.addEventListener('click', (event) => {
      if (!(event.target instanceof Element)) return;
      const box = event.target.closest('.box[data-task]');
      if (!box) return;
      event.preventDefault();
      event.stopPropagation();
      const node = box.closest('.el');
      if (node) toggleTask(node.dataset.id, Number(box.dataset.task));
    });
    dom.world.addEventListener('click', (event) => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest('.note-tool');
      if (!button) return;
      const node = button.closest('.el');
      if (!node) return;
      event.preventDefault();
      event.stopPropagation();
      if (button.dataset.noteTool === 'comments') openComments({ elementId: node.dataset.id });
      else if (button.dataset.noteTool === 'yes') toggleReaction(node.dataset.id, 'yes');
      else if (button.dataset.noteTool === 'no') toggleReaction(node.dataset.id, 'no');
    });
    dom.world.addEventListener('keydown', (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      if (!(event.target instanceof Element)) return;
      const box = event.target.closest('.box[data-task]');
      if (!box) return;
      event.preventDefault();
      const node = box.closest('.el');
      if (node) toggleTask(node.dataset.id, Number(box.dataset.task));
    });
    dom.formatBar.addEventListener('pointerdown', (event) => {
      if (event.target.closest('button')) event.preventDefault();
    });
    dom.formatBar.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-format]');
      if (!button) return;
      event.preventDefault();
      applyFormat(button.dataset.format);
    });
    document.addEventListener('pointerdown', (event) => {
      if (event.target instanceof Element && event.target.closest('#format-bar')) return;
      if (!state.editingId) return;
      const node = state.nodes.get(state.editingId);
      if (node && node.contains(event.target)) return;
      finishEdit(false);
      state.swallowPointer = true;
      setTimeout(() => { state.swallowPointer = false; }, 350);
    }, true);
    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerUp);
    dom.stage.addEventListener('wheel', onWheel, { passive: false });
    dom.stage.addEventListener('contextmenu', (event) => event.preventDefault());

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    $('#zoom-in').addEventListener('click', () => zoomCentered(1.18));
    $('#zoom-out').addEventListener('click', () => zoomCentered(1 / 1.18));
    $('#zoom-fit').addEventListener('click', () => fitToContent(true));
    dom.zoomLabel.addEventListener('click', () => fitToContent(true));

    $('#set-theme').addEventListener('click', (event) => {
      const button = event.target.closest('button[data-theme]');
      if (!button || button.disabled) return;
      patchSettings({ theme: button.dataset.theme });
    });

    dom.setTitle.addEventListener('change', () => {
      const title = dom.setTitle.value.trim();
      if (title && title !== state.doc.title) patchSettings({ title });
      else dom.setTitle.value = state.doc.title;
    });

    dom.giveOwner.addEventListener('click', () => {
      if (!state.doc) return;
      const next = state.doc.owner === 'agent' ? 'user' : 'agent';
      const message = next === 'agent'
        ? 'Blatt an den Agenten übergeben? Danach kann nur noch der Agent Farbe und Werkzeuge ändern.'
        : 'Blatt zurückholen? Du bestimmst dann wieder Farbe und Werkzeuge.';
      if (!window.confirm(message)) return;
      patchSettings({ owner: next });
    });

    dom.deleteBoard.addEventListener('click', async () => {
      if (!state.doc) return;
      if (!window.confirm(`„${state.doc.title}“ wirklich löschen? Die Datei verschwindet vom Server.`)) return;
      try {
        await api('DELETE', `/api/boards/${state.doc.id}`, { clientId: state.clientId });
        toast('Blatt gelöscht.');
        showLobby();
      } catch (error) {
        toast(error.message);
      }
    });

    window.addEventListener('resize', resizeCanvases);
    if (window.ResizeObserver) new ResizeObserver(resizeCanvases).observe(dom.stage);

    window.addEventListener('hashchange', () => {
      if (state.suppressHash) return;
      const match = /^#\/b\/([a-z0-9-]+)/.exec(location.hash);
      if (match) {
        if (!state.doc || state.doc.id !== match[1]) openBoard(match[1]);
      } else if (state.doc) {
        showLobby();
      }
    });

    window.addEventListener('pagehide', () => {
      if (state.editingId) finishEdit(false);
      if (state.doc && state.dirty) {
        try {
          fetch(`/api/boards/${state.doc.id}`, {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ doc: state.doc, clientId: state.clientId }),
            keepalive: true,
          });
        } catch { /* ignore */ }
      }
    });
  }

  async function startGuest(token) {
    try {
      const info = await api('GET', `/api/invite/${token}`);
      state.guest = { token, ...info };
      state.canWrite = info.invite.permission === 'write';
      state.canComment = info.invite.permission !== 'read';
      state.readOnly = !state.canWrite;
      document.body.classList.add('guest-mode');
      dom.newBoardBtn.classList.add('hidden');
      dom.newWorkspaceBtn.classList.add('hidden');
      dom.settingsBtn.classList.add('hidden');
      dom.shareBtn.classList.add('hidden');
      dom.analyze.classList.add('hidden');
      dom.emptyAnalyze.classList.add('hidden');
      dom.back.classList.toggle('hidden', info.invite.scopeType === 'board');
      dom.commentsBtn.classList.remove('hidden');
      dom.rail.classList.toggle('hidden', !state.canWrite);
      dom.lobbyContext.classList.remove('hidden');
      dom.lobbyContext.textContent = `${info.invite.scopeType === 'workspace' ? 'Mappe' : 'Blatt'} · ${info.scopeName} · Gast: ${info.invite.name}`;
      dom.commentIdentity.textContent = info.invite.name;

      if (!info.boards.length) {
        dom.lobby.classList.remove('hidden');
        dom.studio.classList.add('hidden');
        dom.lobbyContext.textContent = 'Diese Einladung enthält noch keine Blätter.';
        return;
      }
      const hash = /^#\/b\/([a-z0-9-]+)/.exec(location.hash);
      const target = hash && info.boards.some((board) => board.id === hash[1])
        ? hash[1]
        : info.boards[0].id;
      await openBoard(target);
    } catch (error) {
      document.documentElement.dataset.theme = 'light';
      dom.lobby.classList.remove('hidden');
      dom.studio.classList.add('hidden');
      dom.lobbyContext.classList.remove('hidden');
      dom.lobbyContext.textContent = error.message;
      dom.lobbyContext.style.color = 'var(--accent)';
    }
  }

  function init() {
    cacheDom();
    bindEvents();
    updateHint();
    const guestMatch = /^\/j\/([A-Za-z0-9_-]+)/.exec(location.pathname);
    if (guestMatch) {
      startGuest(guestMatch[1]);
      return;
    }
    const match = /^#\/b\/([a-z0-9-]+)/.exec(location.hash);
    if (match) openBoard(match[1]);
    else refreshBoards();
    setInterval(() => {
      if (state.guestCursors.size) renderGuestCursors();
    }, 3000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}());
