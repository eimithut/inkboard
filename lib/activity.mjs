import { normalizeActivity } from './doc.mjs';

function firstLine(text) {
  for (const raw of String(text || '').split('\n')) {
    const line = raw
      .replace(/^#{1,6}\s*/, '')
      .replace(/^[-*+]\s+(?:\[[ xX]\]\s*)?/, '')
      .replace(/[*_`~]/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .trim();
    if (line) return line;
  }
  return '';
}

export function elementName(element) {
  if (!element) return 'Element';
  if (element.type === 'note' || element.type === 'text') {
    const kind = element.type === 'note' ? 'Notiz' : 'Text';
    const line = firstLine(element.text);
    return line ? `${kind} „${line.slice(0, 36)}${line.length > 36 ? '…' : ''}“` : kind;
  }
  if (element.type === 'frame') return `Bereich „${String(element.title || 'Bereich').slice(0, 36)}“`;
  if (element.type === 'rect') return 'Rechteck';
  if (element.type === 'ellipse') return 'Kreis';
  if (element.type === 'arrow') return 'Pfeil';
  if (element.type === 'sticker') return 'Sticker';
  if (element.type === 'stroke') return 'Skizze';
  return 'Element';
}

function entry(actor, action, detail, targetId) {
  return normalizeActivity({
    by: actor.by || 'Du',
    author: actor.author === 'agent' ? 'agent' : 'user',
    action,
    detail,
    targetId,
  });
}

export function diffElements(before, after, actor = {}) {
  const oldList = Array.isArray(before) ? before : [];
  const newList = Array.isArray(after) ? after : [];
  const oldMap = new Map(oldList.map((element) => [element.id, element]));
  const newMap = new Map(newList.map((element) => [element.id, element]));
  const out = [];

  const added = newList.filter((element) => !oldMap.has(element.id));
  const removed = oldList.filter((element) => !newMap.has(element.id));
  if (added.length === 1) out.push(entry(actor, 'add', `${elementName(added[0])} hinzugefügt`, added[0].id));
  else if (added.length > 1) out.push(entry(actor, 'add', `${added.length} Elemente hinzugefügt`));
  if (removed.length === 1) out.push(entry(actor, 'remove', `${elementName(removed[0])} entfernt`, removed[0].id));
  else if (removed.length > 1) out.push(entry(actor, 'remove', `${removed.length} Elemente entfernt`));

  const moved = [];
  for (const element of newList) {
    const previous = oldMap.get(element.id);
    if (!previous) continue;
    if (previous.title !== element.title) {
      out.push(entry(actor, 'rename', `Bereich in „${String(element.title || 'Bereich').slice(0, 36)}“ umbenannt`, element.id));
    }
    if (previous.text !== element.text) {
      out.push(entry(actor, 'edit', `${elementName(element)} bearbeitet`, element.id));
    }
    if (previous.w !== element.w || previous.h !== element.h) {
      out.push(entry(actor, 'resize', `${elementName(element)} in der Größe geändert`, element.id));
    }
    if (previous.color !== element.color || previous.fill !== element.fill) {
      out.push(entry(actor, 'color', `${elementName(element)} eingefärbt`, element.id));
    }
    if (previous.x !== element.x || previous.y !== element.y) moved.push(element);
  }
  if (moved.length === 1) out.push(entry(actor, 'move', `${elementName(moved[0])} verschoben`, moved[0].id));
  else if (moved.length > 1) out.push(entry(actor, 'move', `${moved.length} Elemente verschoben`));

  return out;
}
