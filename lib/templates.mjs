import { newId } from './doc.mjs';

const now = () => new Date().toISOString();

function note(x, y, w, text, fill, author) {
  return {
    id: newId('tpl'), type: 'note', author, x, y, w, h: 150,
    text, fill, created: now(),
  };
}

function text(x, y, w, value, author, size = 18) {
  return {
    id: newId('tpl'), type: 'text', author, x, y, w, h: 70,
    text: value, size, color: 'ink', created: now(),
  };
}

function rect(x, y, w, h, author) {
  return {
    id: newId('tpl'), type: 'rect', author, x, y, w, h,
    color: 'ink', width: 2, fill: 'none', created: now(),
  };
}

function arrow(x, y, x2, y2, author) {
  return {
    id: newId('tpl'), type: 'arrow', author, x, y, x2, y2,
    color: 'ink', width: 2, created: now(),
  };
}

function sticker(x, y, emoji, author) {
  return {
    id: newId('tpl'), type: 'sticker', author, x, y, emoji, size: 46, rot: 0, created: now(),
  };
}

function frame(x, y, w, h, title, author) {
  return {
    id: newId('tpl'), type: 'frame', author, x, y, w, h, title, color: 'ink', created: now(),
  };
}

const BUILDS = {
  blank: () => [],

  starter: (author) => [
    text(90, 84, 460, '## Willkommen\nZeichne, schreib oder hol dir den Agenten dazu.', author, 20),
    note(
      90, 210, 300,
      '**So funktioniert’s**\n\n- Stift: freie Skizzen\n- Notiz: Markdown-Karten\n- Teilen: Einladungslink für einen Agenten',
      'mint', author,
    ),
    note(
      430, 240, 260,
      '**Der Agent**\n\nEr bewegt sich sichtbar über das Blatt und kann Analyse, Kommentare und eigene Notizen beisteuern.',
      'lilac', author,
    ),
    sticker(790, 150, '✨', author),
  ],

  plan: (author) => [
    text(80, 70, 500, '## Projektplan\n**Worum geht es, und was ist der nächste Schritt?**', author, 20),
    note(80, 190, 270, '### Jetzt\n\n- [ ] Ziel schärfen\n- [ ] Erste Skizze\n- [ ] Agent einladen', 'blue', author),
    note(380, 190, 270, '### Als Nächstes\n\n- [ ] Prototyp\n- [ ] Test mit echten Daten\n- [ ] Offene Fragen sammeln', 'lilac', author),
    note(680, 190, 270, '### Später\n\n- [ ] Aufräumen\n- [ ] Teilen\n- [ ] Review', 'mint', author),
    sticker(960, 110, '🚀', author),
  ],

  retro: (author) => [
    text(80, 70, 500, '## Retrospektive\nWas lief gut, was nicht, und was ändern wir?', author, 20),
    note(80, 190, 300, '### Gut\n\n- ...', 'mint', author),
    note(410, 190, 300, '### Nicht so gut\n\n- ...', 'coral', author),
    note(740, 190, 300, '### Ideen\n\n- ...', 'blue', author),
    note(80, 400, 640, '**Nächster Schritt**\n\nEine Sache aus *Ideen*, die diese Woche passiert.', 'yellow', author),
  ],

  ideas: (author) => [
    text(80, 70, 620, '## Ideensammlung\nSammeln, sortieren, auswählen. Die drei Bereiche halten den Raum.', author, 20),
    frame(80, 180, 300, 360, 'Ideen', author),
    note(104, 250, 252, '**Loslegen**\n\n- Erste Idee\n- Noch eine\n- Keine Bewertung', 'yellow', author),
    frame(410, 180, 300, 360, 'Favoriten', author),
    note(434, 250, 252, '**Nächster Test**\n\n- Was probieren wir?\n- Wer prüft es?', 'mint', author),
    frame(740, 180, 300, 360, 'Später', author),
    note(764, 250, 252, '**Parken**\n\n- Gute Idee, falscher Moment', 'lilac', author),
  ],

  debug: (author) => [
    text(80, 70, 560, '## Debugging\nSymptom → Hypothese → Test → Befund', author, 20),
    rect(80, 210, 230, 120, author),
    text(104, 240, 180, '**Symptom**\nWas passiert?', author, 16),
    arrow(310, 270, 380, 270, author),
    rect(380, 210, 230, 120, author),
    text(404, 240, 180, '**Hypothese**\nWarum?', author, 16),
    arrow(610, 270, 680, 270, author),
    rect(680, 210, 230, 120, author),
    text(704, 240, 180, '**Test**\nWas beweist es?', author, 16),
    note(380, 400, 400, '**Befund**\n\n- Beobachtung\n- Nächster Test', 'yellow', author),
  ],

  architektur: (author) => [
    text(80, 70, 560, '## Architektur\nDie drei Kästen, die es zu klären gilt.', author, 20),
    rect(80, 220, 230, 130, author),
    text(104, 250, 180, '**Client**\nWas sieht der Mensch?', author, 16),
    arrow(310, 285, 400, 285, author),
    rect(400, 220, 230, 130, author),
    text(424, 250, 180, '**Server**\nWas entscheidet er?', author, 16),
    arrow(630, 285, 720, 285, author),
    rect(720, 220, 230, 130, author),
    text(744, 250, 180, '**Daten**\nWas bleibt?', author, 16),
    note(720, 400, 300, '**Offene Frage**\n\nWo liegt die Wahrheit, und wer darf sie ändern?', 'coral', author),
  ],
};

export const TEMPLATES = [
  { id: 'starter', name: 'Willkommen', description: 'Ein kurzer Einstieg mit Tipps.' },
  { id: 'blank', name: 'Leeres Blatt', description: 'Ganz ohne Struktur.' },
  { id: 'plan', name: 'Projektplan', description: 'Jetzt, als Nächstes, später.' },
  { id: 'retro', name: 'Retrospektive', description: 'Gut, schlecht, Ideen.' },
  { id: 'ideas', name: 'Ideensammlung', description: 'Ideen, Favoriten, Später in drei Bereichen.' },
  { id: 'debug', name: 'Debugging', description: 'Symptom, Hypothese, Test.' },
  { id: 'architektur', name: 'Architektur', description: 'Client, Server, Daten.' },
];

export function buildTemplate(id, author = 'user') {
  const build = BUILDS[id] || BUILDS.starter;
  return build(author === 'agent' ? 'agent' : 'user');
}
