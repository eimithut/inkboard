import { normalizeReaction } from './doc.mjs';

function sameActor(a, b) {
  return a.elementId === b.elementId && a.by === b.by && a.author === b.author;
}

export function applyReaction(list, input) {
  const current = Array.isArray(list) ? list : [];
  const reaction = normalizeReaction(input);
  if (!reaction) return current;
  const hadSame = current.some((item) => sameActor(item, reaction) && item.value === reaction.value);
  const rest = current.filter((item) => !sameActor(item, reaction));
  if (hadSame) return rest;
  return [...rest, reaction].slice(-500);
}

export function reactionCounts(list, elementId) {
  const yesBy = [];
  const noBy = [];
  for (const reaction of Array.isArray(list) ? list : []) {
    if (reaction.elementId !== elementId) continue;
    if (reaction.value === 'yes') yesBy.push(reaction.by);
    else if (reaction.value === 'no') noBy.push(reaction.by);
  }
  return { yes: yesBy.length, no: noBy.length, yesBy, noBy };
}
