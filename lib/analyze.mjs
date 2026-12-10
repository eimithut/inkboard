import { bboxOf, unionBox } from './doc.mjs';

const isUser = (el) => el.author !== 'agent';

function inflate(box, pad) {
  return { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 };
}

function intersects(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

function containsPoint(box, x, y) {
  return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
}

function distanceToBox(box, x, y) {
  const dx = Math.max(box.x - x, 0, x - (box.x + box.w));
  const dy = Math.max(box.y - y, 0, y - (box.y + box.h));
  return Math.hypot(dx, dy);
}

function cluster(items, pad = 64) {
  const parent = items.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let i = 0; i < items.length; i += 1) {
    for (let j = i + 1; j < items.length; j += 1) {
      if (intersects(inflate(items[i].box, pad), items[j].box)) union(i, j);
    }
  }

  const groups = new Map();
  items.forEach((item, i) => {
    const root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(item);
  });

  return [...groups.values()].map((group) => {
    const box = unionBox(group.map((g) => g.box));
    const strokes = group.filter((g) => g.el.type === 'stroke');
    const shapes = group.filter((g) => g.el.type !== 'stroke');
    return { items: group, box, strokes, shapes };
  });
}

function inkLength(el) {
  if (el.type !== 'stroke') return 0;
  let total = 0;
  for (let i = 1; i < el.points.length; i += 1) {
    const [x1, y1] = el.points[i - 1];
    const [x2, y2] = el.points[i];
    total += Math.hypot(x2 - x1, y2 - y1);
  }
  return total;
}

function shortText(text, max = 46) {
  const clean = String(text || '')
    .replace(/^\s*[-*+]\s+\[[ xX]\]\s*/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/\[[ xX]\]/g, '')
    .replace(/[#>*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  const first = clean.split(/(?<=[.!?])\s/)[0] || clean;
  return first.length > max ? `${first.slice(0, max - 1)}…` : first;
}

export function analyze(doc) {
  const all = Array.isArray(doc.elements) ? doc.elements : [];
  const user = all.filter(isUser);
  const ink = user.filter((el) => ['stroke', 'rect', 'ellipse', 'arrow'].includes(el.type));
  const notes = user.filter((el) => el.type === 'note' || el.type === 'text');
  const stickers = user.filter((el) => el.type === 'sticker');

  const inkItems = ink.map((el) => ({ el, box: bboxOf(el) })).filter((i) => i.box);
  const clusters = cluster(inkItems);
  const findings = [];

  if (!user.length) {
    return {
      findings: [],
      clusters: [],
      bounds: null,
      stats: { elements: 0, strokes: 0, notes: 0, clusters: 0 },
      summary: '**Noch ist das Blatt leer.**\n\nZeichne etwas oder schreib eine Notiz. Dann schaue ich drüber.',
      empty: true,
    };
  }

  const bounds = unionBox(user.map((el) => bboxOf(el)).filter(Boolean));

  // 1. Overlapping sticky note on top of ink: the most useful observation.
  const noteCards = notes.filter((note) => note.type === 'note');
  for (const note of noteCards) {
    const nb = bboxOf(note);
    if (!nb) continue;
    for (const c of clusters) {
      const overlapX = Math.max(0, Math.min(nb.x + nb.w, c.box.x + c.box.w) - Math.max(nb.x, c.box.x));
      const overlapY = Math.max(0, Math.min(nb.y + nb.h, c.box.y + c.box.h) - Math.max(nb.y, c.box.y));
      const area = overlapX * overlapY;
      if (area > Math.min(nb.w * nb.h, c.box.w * c.box.h) * 0.15) {
        findings.push({
          kind: 'overlap',
          priority: 100,
          bbox: c.box,
          title: 'Notiz und Skizze überlappen',
          say: 'Deine Notiz liegt teilweise auf der Skizze. War das so gedacht?',
          body: `Überlappung von ${Math.round(area)} px² zwischen Notiz und Skizze.`,
        });
      }
    }
  }

  // 2. Open points in notes.
  for (const note of notes) {
    const text = String(note.text || '').trim();
    if (!text) {
      findings.push({
        kind: 'empty-note',
        priority: 80,
        bbox: bboxOf(note),
        title: 'Leere Notiz',
        say: 'Diese Notiz ist noch leer.',
        body: 'Platzhalter ohne Inhalt.',
      });
      continue;
    }
    if (note.type === 'note' && /(todo|offen|noch|später|frage|\?)/i.test(text)) {
      findings.push({
        kind: 'open-point',
        priority: 90,
        bbox: bboxOf(note),
        title: 'Offener Punkt',
        say: `Hier ist noch ein offener Punkt: ${shortText(text, 40)}`,
        body: shortText(text, 120),
      });
    }
  }

  // 3. Each ink group, with a label check.
  for (const c of clusters) {
    const n = c.strokes.length;
    const w = Math.round(c.box.w);
    const h = Math.round(c.box.h);
    const hasRect = c.shapes.some((s) => s.el.type === 'rect');
    const hasArrow = c.shapes.some((s) => s.el.type === 'arrow');
    const label = hasRect && hasArrow ? 'Kasten mit Pfeil' : hasRect ? 'Kasten' : 'Skizze';
    const labelled = notes.some((note) => {
      const nb = bboxOf(note);
      return nb && distanceToBox(c.box, nb.x + nb.w / 2, nb.y + nb.h / 2) < 170;
    });

    const say = n
      ? `${n === 1 ? 'Ein Strich' : `${n} Striche`}, etwa ${w} mal ${h} Punkte.`
      : `Eine Form, etwa ${w} mal ${h} Punkte.`;

    findings.push({
      kind: 'ink',
      priority: labelled ? 40 : 60,
      bbox: c.box,
      title: label,
      say,
      body: `${label}, ${w}×${h} px, ${n} ${n === 1 ? 'Strich' : 'Striche'}${hasArrow ? ', mit Pfeil' : ''}.`,
    });

    if (!labelled && w * h > 4000) {
      findings.push({
        kind: 'unlabelled',
        priority: 55,
        bbox: c.box,
        title: 'Noch unbeschriftet',
        say: 'Diese Skizze hat noch keine Beschriftung.',
        body: 'Keine Notiz in der Nähe der Zeichnung gefunden.',
      });
    }
  }

  // 4. Stray marks far away from everything else.
  if (clusters.length > 1) {
    const big = clusters.reduce((a, b) => (a.box.w * a.box.h >= b.box.w * b.box.h ? a : b));
    for (const c of clusters) {
      if (c === big) continue;
      if (c.box.w * c.box.h < 2200) {
        findings.push({
          kind: 'stray',
          priority: 35,
          bbox: c.box,
          title: 'Einzelne Markierung',
          say: 'Diese Markierung steht etwas allein.',
          body: 'Kleine Skizze abseits der Hauptgruppe.',
        });
      }
    }
  }

  findings.sort((a, b) => b.priority - a.priority);

  const strokeCount = user.filter((e) => e.type === 'stroke').length;
  const stats = {
    elements: user.length,
    strokes: strokeCount,
    notes: notes.length,
    clusters: clusters.length,
    stickers: stickers.length,
  };

  const summaryLines = [];
  const noteCount = notes.filter((note) => note.type === 'note').length;
  const textCount = notes.length - noteCount;
  const sketchGroups = clusters.filter((c) => c.strokes.length > 0).length;
  const diagramGroups = clusters.length - sketchGroups;
  if (sketchGroups) {
    summaryLines.push(
      `- ${sketchGroups === 1 ? 'Eine Skizze' : `${sketchGroups} Skizzen`} · ${strokeCount} ${strokeCount === 1 ? 'Strich' : 'Striche'}`,
    );
  }
  if (diagramGroups) {
    summaryLines.push(`- ${diagramGroups === 1 ? 'Ein Diagramm' : `${diagramGroups} Diagramme`}`);
  }
  if (notes.length) {
    const parts = [];
    if (noteCount) parts.push(noteCount === 1 ? 'Eine Notiz' : `${noteCount} Notizen`);
    if (textCount) parts.push(textCount === 1 ? 'Ein Text' : `${textCount} Texte`);
    summaryLines.push(`- ${parts.join(' · ')}`);
  }
  const open = findings.find((f) => f.kind === 'open-point' || f.kind === 'unlabelled');
  if (open) summaryLines.push(`- ${open.title}: ${shortText(open.body, 60)}`);
  if (!summaryLines.length) summaryLines.push('- Nichts Auffälliges.');

  const summary = `**Kurzbefund**\n\n${summaryLines.join('\n')}`;

  return { findings, clusters, bounds, stats, summary, empty: false };
}
