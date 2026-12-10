# inkboard Ausbau: alle sieben Punkte

**Status:** umgesetzt am 10. Dezember 2026.

**Ziel:** Das Blatt wird zum vollständigen Arbeitsort: Notizen behalten Umbrüche, Karten tragen kein Branding, Kommentare hängen an Notizen, Ja/Nein-Reaktionen ersetzen Chat, ein Verlauf zeigt Änderungen, Rahmen und Vorlagen geben Struktur, der Agent zeigt seinen Status und arbeitet mit übernehmbaren Vorschlägen, Kurzbefehle und Skizzen-Deutung beschleunigen die Eingabe, und das Blatt lässt sich als PNG, PDF und HTML sichern und als Lese-Link teilen.

**Architektur:** Neue Board-Felder (`reactions`, `activity`, `agentRuns`) und ein neuer Elementtyp `frame` werden in `lib/doc.mjs` normalisiert und im Markdown-Block serialisiert. Der Server bleibt die Wahrheit für Kommentar-Anker, Reaktionen, Verlauf und Agentenläufe; der Client rendert sie nur. Der Agent liefert zuerst einen Vorschlag (`agentRuns`, Status `pending`), der als Geisterkarte auf dem Blatt erscheint und erst nach „Übernehmen“ animiert gezeichnet wird.

**Tech Stack:** Vanilla JavaScript, Node HTTP-Server, `node:test`, kein Build-Schritt, keine neuen Abhängigkeiten.

**Spec:** Blatt `Launch-Plan`, alle sieben Notizen (http://192.168.2.108:4780/j/hC397SvpNkvPodInSI69XlKW).

## Global Constraints

- Oberfläche auf Deutsch, keine Em-Dashes oder En-Dashes in sichtbarem Text.
- Inter, runde Formen, vorhandene Notiz-Schatten und die ruhige Farbwelt bleiben.
- Keine neuen Abhängigkeiten, kein Build-Schritt.
- Owner- und Gast-Rechte bleiben unverändert. Gäste mit `comment` dürfen kommentieren und reagieren, nicht zeichnen.
- Bestehende Blätter bleiben lesbar; fehlende neue Felder werden als leer interpretiert.
- `author` bleibt in den Daten. Notizkarten zeigen keinen Absender.
- Jede Phase endet mit `node --test test/`, Syntaxcheck und einer Browser-Prüfung.

## Datenmodell

```js
doc = {
  // bisher: id, title, owner, theme, workspace, tools, created, updated, rev
  elements: [
    // note, text, rect, ellipse, arrow, sticker, stroke
    // neu: { type: 'frame', x, y, w, h, title, color }
  ],
  comments: [
    // neu: elementId?: string
  ],
  chat: [],
  reactions: [
    { id, elementId, value: 'yes' | 'no', by, author, created }
  ],
  activity: [
    { id, at, by, author, action, detail, targetId }
  ],
  agentRuns: [
    {
      id, prompt, message, speech, actions: [], model,
      createdAt, status: 'pending' | 'accepted' | 'discarded' | 'undone',
      acceptedAt, undoneAt, elementIds: []
    }
  ]
}
```

`lib/doc.mjs` bekommt `normalizeReaction`, `normalizeActivity`, `normalizeAgentRun` und erweitert `normalizeElement` um `frame`. `parseBoard` und `serializeBoard` nehmen die neuen Arrays auf. Der Server ignoriert eingehende `reactions`, `activity` und `agentRuns` bei `PUT /api/boards/:id`; diese Felder werden nur über eigene Endpunkte geändert.

## Phase 0: Zeilenumbrüche und Branding

Siehe `docs/superpowers/plans/2026-12-09-note-linebreaks-branding.md`.

- Text in `finishEdit` vor dem Entfernen der Klasse `editing` lesen und normalisieren.
- `.who`-Badge und `.is-agent`-Sonderregeln am Notizzettel entfernen.
- Tests: `test/editor-text.test.mjs`, `test/md.test.mjs`.

## Phase 1: Fundament und Persistenz

**Files:** `lib/doc.mjs`, `lib/reactions.mjs` (neu), `lib/activity.mjs` (neu), `server.mjs`, `test/doc.test.mjs`, `test/reactions.test.mjs`, `test/activity.test.mjs`

- [x] `frame` in `ALL_TOOLS`, `TOOL_LABELS`, `DEFAULT_TOOLS` und `ELEMENT_TYPES` aufnehmen. `normalizeElement` validiert `x/y/w/h`, `title` (max. 80 Zeichen) und `color`.
- [x] `normalizeComment` bekommt optionales `elementId` (nur gültige IDs, max. 40 Zeichen).
- [x] `normalizeReaction` und `applyReaction` implementieren. `applyReaction(list, input)` schaltet dieselbe Stimme aus, ersetzt die Gegenstimme derselben Person und lässt andere Stimmen stehen.
- [x] `normalizeActivity` und `diffElements(before, after, actor)` implementieren. Diff erkennt `add`, `remove`, `edit` (Text), `move` (x/y), `resize`, `rename` (frame title), `color`.
- [x] `normalizeAgentRun` mit Status-Whitelist, Aktionsliste (max. 10), `elementIds` (max. 10) und Zeitstempeln.
- [x] `parseBoard`/`serializeBoard` um `reactions`, `activity`, `agentRuns` erweitern. Alte Dateien liefern leere Arrays.
- [x] Board-Erstellung initialisiert die neuen Arrays und protokolliert „Blatt angelegt“.
- [x] `PUT` sanitisiert Kommentar-Anker: Wenn `elementId` nicht mehr existiert, bleibt der Kommentar, der Anker wird entfernt.
- [x] Tests: Roundtrip mit Frame, Kommentar-Anker, Reaktion, Aktivität, Agentenlauf; Diff-Fälle; Reaktions-Toggle.

**Akzeptanz:** Eine bestehende Board-Datei lässt sich laden, speichern und erneut laden, ohne neue Felder zu verlieren. Unbekannte Elementtypen werden weiterhin verworfen.

## Phase 2: Zusammenarbeit

**Files:** `public/index.html`, `public/style.css`, `public/app.js`, `server.mjs`, `test/reactions.test.mjs`

### Kommentare an Notizen

- [x] Notizkarte bekommt eine schwebende `.note-tools`-Leiste (Kommentar, Ja, Nein), sichtbar bei Hover/Auswahl und dauerhaft, wenn Zähler > 0.
- [x] Kommentar-Pin zeigt die Zahl offener Kommentare der Notiz. Klick öffnet den Kommentar-Drawer gefiltert auf diese Notiz.
- [x] Drawer zeigt über der Liste einen Filter-Chip „Notiz: …“ mit „Alle anzeigen“. Der Composer sendet `elementId` mit.
- [x] Board-Kommentare ohne Anker bleiben sichtbar. Topbar-Zähler zählt weiterhin alle offenen Kommentare.
- [x] Gast mit `comment` darf Kommentare an Notizen schreiben; Gast mit `read` sieht sie nur.

### Reaktionen

- [x] `POST /api/boards/:id/reactions` mit `{ elementId, value: 'yes' | 'no' }`, Zugriff `comment`.
- [x] Server prüft, dass das Element existiert, und protokolliert die Reaktion im Verlauf.
- [x] Notizkarte zeigt ✓- und ✗-Zähler, Tooltip mit Namen. Klick toggelt die eigene Stimme.
- [x] Kein Chat-Eintrag, keine Toast-Meldung bei jeder Reaktion.

### Zeitachse

- [x] Drawer bekommt Tabs „Kommentare“ und „Verlauf“.
- [x] `renderActivity` zeigt neueste zuerst: Zeit, Person, Aktion, kurzer Bezug (Notiztitel oder Elementname).
- [x] Server protokolliert Element-Diff, Kommentare, Reaktionen, Einstellungen und Agentenläufe. Maximal 200 Einträge.
- [x] Der Verlauf ist auch für Gäste lesbar.

**Akzeptanz:** Zwei Browser (Owner und Gast) sehen Kommentare, Reaktionen und Verlauf in Echtzeit. Ein gelöschter Notiz-Anker hinterlässt keinen toten Pin.

## Phase 3: Struktur

**Files:** `public/app.js`, `public/index.html`, `public/style.css`, `lib/templates.mjs`, `test/templates.test.mjs`

### Rahmen und Bereiche

- [x] Neues Werkzeug `frame` in der Rail, Icon `i-frame`, Tastenkürzel `F`.
- [x] Rahmen aufziehen: halbtransparente Fläche, gestrichelte Kante, Titel oben links. Standardtitel „Bereich“.
- [x] Doppelklick auf den Titel öffnet ein Inline-Feld. Enter/blur speichert, Escape verwirft.
- [x] Klick auf Kante oder Titel wählt den Rahmen; Klick in die Fläche erreicht die Notiz darin.
- [x] Rahmen verschieben bewegt alle Elemente, deren Mittelpunkt innerhalb liegt. Striche, Pfeile, Notizen, Texte, Formen und Sticker werden korrekt übersetzt.
- [x] Rahmen löschen entfernt nur den Rahmen, nicht den Inhalt.
- [x] Rahmen liegen hinter Notizen und Texten (`z-index`), bleiben aber im Verlauf und Export sichtbar.

### Vorlagen

- [x] Neue Vorlage „Ideensammlung“ mit drei beschrifteten Bereichen („Ideen“, „Favoriten“, „Später“) und je einer Notiz.
- [x] „Projektplan“ und „Retrospektive“ bleiben. Alle drei sind im Anlegen-Dialog sichtbar.
- [x] Client- und Server-TEMPLATES-Liste bleiben synchron.
- [x] Test: jede Vorlage baut gültige Elemente inklusive `frame`; Ideensammlung hat drei Bereiche.

**Akzeptanz:** Ein Rahmen um drei Notizen lässt sich verschieben, ohne dass die Notizen zurückbleiben. Der Titel bleibt beim Verschieben lesbar.

## Phase 4: Agent-Sichtbarkeit

**Files:** `server.mjs`, `public/index.html`, `public/style.css`, `public/app.js`, `cli.mjs`, `test/brain.test.mjs`

### Vorschläge als Geisterkarten

- [x] `POST /assistant` ruft das Modell auf, speichert Chat und einen `agentRun` mit Status `pending`, zeichnet aber noch nichts.
- [x] Antwort enthält `runId`, `message`, `speech`, `actions`, `model`.
- [x] Client zeigt die Aktionen als halbtransparente Geisterkarten und gezeichnete Vorschau (gestrichelt) auf dem Blatt.
- [x] Über der Bühne erscheint eine Vorschlagsleiste: „Agent-Vorschlag: 2 Karten, 1 Pfeil“ mit „Übernehmen“ und „Verwerfen“.
- [x] `POST /assistant/apply` mit `{ runId }` animiert die Aktionen, speichert die erzeugten Element-IDs im Lauf und protokolliert „Vorschlag übernommen“.
- [x] `POST /assistant/discard` markiert den Lauf als verworfen und entfernt die Geister.
- [x] Beim Neuladen erscheint ein noch offener Vorschlag wieder.

### Verlauf und Rückgängig

- [x] Agent-Panel zeigt unter dem Chat eine Liste der letzten Läufe: Prompt-Auszug, Zeit, Status, Anzahl Aktionen.
- [x] „Rückgängig“ bei einem übernommenen Lauf entfernt genau die Elemente dieses Laufs (`author: agent`, IDs im Lauf). Andere Elemente bleiben.
- [x] `POST /assistant/undo` mit `{ runId }`; Status wird `undone`.
- [x] Verlauf protokolliert Anfrage, Übernehmen, Verwerfen und Rückgängig.

### Statuszeile

- [x] Während das Modell denkt: „Liest Blatt und Mappe …“ im Panel und als kleiner Chip auf der Bühne.
- [x] Während der Animation: „Fährt zur Stelle …“, „Zeichnet Notiz …“, „Markiert Stelle …“, „Spricht …“.
- [x] Chip verschwindet nach dem letzten Schritt mit kurzer Verzögerung. Kein Fake-Fortschritt.

### CLI

- [x] `inkboard analyze` ruft `/assistant` auf und danach `/assistant/apply` mit der `runId`, damit die CLI weiter direkt zeichnet.
- [x] `cli.mjs` zeigt bei Fehlern die echte Meldung.

**Akzeptanz:** Ein Agentenlauf zeichnet erst nach „Übernehmen“. „Rückgängig“ entfernt nur die Elemente dieses Laufs. Der Status nennt den echten Schritt.

## Phase 5: Eingabe

**Files:** `public/slash.js` (neu), `public/index.html`, `public/style.css`, `public/app.js`, `lib/brain.mjs`, `test/slash.test.mjs`

### Kurzbefehle

- [x] `window.InkSlash.parse(input)` erkennt `/plan`, `/todo`, `/skizze`, `/export`, `/hilfe` und gibt `{ command, rest }` zurück.
- [x] Eingabe im Agentenfeld zeigt bei `/` ein Vorschlagsmenü mit Beschreibung. Klick füllt den Befehl, Enter führt ihn aus.
- [x] `/plan` und `/todo` werden zu klaren Prompts; `/export` öffnet den Export-Dialog; `/hilfe` schreibt eine kurze Hilfe in den Chat.
- [x] Unbekannte Befehle bleiben normaler Text.

### Skizze deuten

- [x] `/skizze` oder der Quick-Prompt „Skizze deuten“ schickt die Strichgeometrie (vereinfachte Pfade) und die umliegenden Notizen an das Modell.
- [x] Das Modell beschriftet die Skizze mit Text oder Notizen und erklärt sie kurz.
- [x] Im Hilfetext steht ehrlich: „Das Modell liest den Strichverlauf, keine Handschrift.“
- [x] `lib/brain.mjs` nimmt für Skizzen bis zu 5 Pfade mit maximal 24 Punkten in den Kontext auf; der übrige Kontext bleibt begrenzt.

**Akzeptanz:** `/plan` erzeugt einen Planvorschlag, `/todo` eine Checkliste, `/skizze` eine Deutung. Das Menü ist per Tastatur und Maus bedienbar.

## Phase 6: Export und Teilen

**Files:** `public/export.js` (neu), `public/index.html`, `public/style.css`, `public/app.js`, `test/export.test.mjs`

### Export

- [x] Topbar-Button `i-download` öffnet ein Export-Panel mit „PNG“, „PDF“ und „HTML“.
- [x] PNG: gesamtes Blatt auf Offscreen-Canvas, 2x Auflösung, Rand 60 px, Hintergrund, Rahmen, Striche, Formen, Pfeile, Notizen, Texte und Sticker.
- [x] PDF: das gerenderte Bild als JPEG in ein einseitiges PDF einbetten. `public/export.js` baut das PDF ohne Abhängigkeit; Test prüft Header, `/DCTDecode`, Bildmaße, xref und `%%EOF`.
- [x] HTML: eigenständige Datei mit eingebettetem Bild, Titel, allen Notizen/Texten als lesbarem HTML und dem Board-JSON in einem `script`-Block. HTML wird escaped.
- [x] Dateinamen: `blatt-slug.png`, `.pdf`, `.html`; Datum im Namen ist erlaubt.

### Lese-Link

- [x] Im Teilen-Dialog gibt es „Lese-Link erzeugen“ als Ein-Klick-Aktion.
- [x] Der Link nutzt die vorhandene `read`-Einladung, kopiert die URL und zeigt sie an.
- [x] Ein Gast über diesen Link sieht keine Zeichenwerkzeuge, keine Einstellungen und keinen eingebauten Agenten, aber Kommentare lesen und das Blatt exportieren.
- [x] Der Button ist für Gäste ausgeblendet.

**Akzeptanz:** PNG, PDF und HTML öffnen sich lokal und enthalten alle sichtbaren Elemente. Der Lese-Link öffnet das Blatt ohne Schreibrechte.

## Phase 7: Gesamtprüfung

- [x] `node --test test/` grün, inklusive der bisherigen Tests.
- [x] `node --check` für alle geänderten JS-Dateien.
- [x] Browser-Test auf einem temporären Blatt: Umbrüche, Branding, Kommentar an Notiz, Ja/Nein, Verlauf, Rahmen verschieben, Agent-Vorschlag übernehmen und rückgängig, `/plan`, Export, Lese-Link.
- [x] Zwei Browser: Owner und Gast sehen Änderungen live; Gast mit `read` kann nicht zeichnen.
- [x] Light und Dark prüfen; keine Em-Dashes in neuer UI.
- [x] Temporäre Blätter löschen; `node cli.mjs list` zeigt nur die echten Blätter.
- [x] README um Agent-Vorschläge, Rahmen, Vorlagen, Export und Verlauf ergänzen.

## Offene Grenze

„Skizze in Text“ ist eine Deutung der Strichgeometrie durch das Textmodell. Es liest keine Handschrift. Echtes Handschrift-OCR bräuchte ein Vision-Modell und wäre ein eigener Schritt.
