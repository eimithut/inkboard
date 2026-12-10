(function () {
  'use strict';

  const COMMANDS = [
    {
      command: 'plan',
      description: 'Plan entwerfen',
      prompt: 'Entwirf einen klaren Plan für dieses Vorhaben auf dem Blatt. Nutze Notizen, Kästen und Pfeile, halte Abstand zum bestehenden Inhalt und schreibe die Schritte in einer sinnvollen Reihenfolge.',
    },
    {
      command: 'todo',
      description: 'Offene Punkte als Checkliste',
      prompt: 'Liste alle offenen Punkte und nächsten Schritte als Checkliste auf dem Blatt. Nutze Markdown-Checkboxen, damit die Punkte direkt abgehakt werden können.',
    },
    {
      command: 'skizze',
      description: 'Skizze in Text deuten',
      prompt: 'Deute die Skizzen auf dem Blatt. Beschreibe den Strichverlauf in Worten und beschrifte die wichtigste Skizze mit einer kurzen Notiz. Das ist eine Deutung der Geometrie, keine Handschrift-Erkennung.',
    },
    {
      command: 'export',
      description: 'Blatt als PNG, PDF oder HTML sichern',
      action: 'export',
    },
    {
      command: 'hilfe',
      description: 'Kurzbefehle anzeigen',
      action: 'help',
    },
  ];

  function parse(input) {
    const text = String(input == null ? '' : input).trim();
    if (!text.startsWith('/')) return null;
    const match = /^\/([a-zA-ZäöüÄÖÜß-]+)\s*([\s\S]*)$/.exec(text);
    if (!match) return null;
    const command = match[1].toLowerCase();
    const known = COMMANDS.find((item) => item.command === command) || null;
    return {
      command,
      rest: match[2].trim(),
      known: Boolean(known),
      ...(known ? { prompt: known.prompt, action: known.action } : {}),
    };
  }

  window.InkSlash = { parse, commands: COMMANDS };
}());
