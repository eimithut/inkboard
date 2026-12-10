# inkboard

**Ein gemeinsames Blatt für Mensch und Agent.** Markdown, Skizzen, Sticker,
Rahmen und Gäste, die nur den Ausschnitt sehen, für den ihr Link gilt.

Die App läuft lokal, ohne Abhängigkeiten im Code, und speichert jedes Board als
lesbare Textdatei in `boards/`.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![version](https://img.shields.io/badge/version-0.3.0-green.svg)](package.json)
[![node](https://img.shields.io/badge/node-%3E%3D22-339933?logo=node.js&logoColor=white)](package.json)
[![dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)](package.json)
[![tests](https://github.com/eimithut/inkboard/actions/workflows/test.yml/badge.svg)](https://github.com/eimithut/inkboard/actions/workflows/test.yml)

<a href="#starten"><img src="assets/badges/local-first.svg" alt="Local-first: no cloud, no accounts" height="64"></a>
<a href="#aufbau"><img src="assets/badges/zero-dependencies.svg" alt="Zero dependencies: Node built-ins only" height="64"></a>

![inkboard — ein Blatt, zwei Hände](docs/images/banner-de-1600x900.png)

**Übergabe:** [HANDOFF.md](HANDOFF.md) · **UI-Research:** [docs/research](docs/research)

## Starten

```bash
git clone https://github.com/eimithut/inkboard.git
cd inkboard
./start.sh          # startet den Server (falls nötig) und öffnet den Browser
```

Alternativ:

```bash
npm start           # nur der Server, http://127.0.0.1:4780
npm run seed        # Beispielblatt anlegen
```

`start.sh` startet die App und öffnet den Browser. Der Server bindet auf
`0.0.0.0:4780`, damit Einladungslinks im LAN funktionieren. **Der Inhaber
arbeitet über `http://localhost:4780`**; von anderen Geräten aus braucht es
einen Einladungslink.

`invites.json` wird beim ersten Teilen lokal erzeugt, enthält Bearer-Tokens und
ist in `.gitignore`. Eine leere Vorlage liegt als `invites.example.json` bereit.

## Was drin ist

**Mappen und Blätter**

- Blätter lassen sich zu **Mappen** bündeln; die Lobby gruppiert sie.
- Beim Anlegen: Name, Hell/Dunkel, Inhaber (Du oder Agent) und Werkzeuge.
- **Vorlagen**: Willkommen, leer, Projektplan, Retrospektive, Ideensammlung,
  Debugging, Architektur.
- Werkzeuge einzeln an- und abschalten, mindestens eines bleibt aktiv.

**Startseite und Gestaltung**

- Die Startseite zeigt einen gezeichneten Schreibtisch mit Papier, Haftnotizen,
  Füller, Bleistift und einem kleinen Funken für den Agenten. Links daneben
  stehen die Überschrift und die beiden Einstiege.
- Die Bildwelt ist warmes Papier und Tinte mit einem Korallenakzent. Die
  Bedienoberfläche bleibt ruhig, die gezeichneten Objekte tragen die Farbe.
- Dieselben Objekte erscheinen in den Leerzuständen: Papier im „Neues Blatt“-
  Feld, Haftnotiz und Funke auf einem leeren Blatt, Büroklammer bei leeren
  Kommentaren, Funke beim Agenten, Bleistift im Anlegen-Dialog und im Verlauf.
- Keine Verläufe, kein Neon, kein 3D, keine Emoji-Icons in der Bedienleiste.
- Die Vorher/Nachher-Seite liegt unter `limora-unslop-compare/index.html`.

| Launch-Woche | Studio-Notizen |
| --- | --- |
| ![Launch-Woche](docs/screenshots/launch-woche-1440.png) | ![Studio-Notizen](docs/screenshots/studio-notizen-1440.png) |

| Willkommen | Mobil |
| --- | --- |
| ![Willkommen](docs/screenshots/willkommen-1440.png) | ![inkboard mobil](docs/screenshots/lobby-390.png) |

**Das Blatt**

- Freihandstift, Haftnotizen, Markdown-Textblöcke, Rechtecke, Kreise, Pfeile,
  **Bereiche**, Emoji-Sticker, Radierer, Auswahl/Verschieben.
- **Bereiche** sind beschriftete Rahmen. Ein Bereich lässt sich verschieben und
  nimmt die Elemente mit, deren Mittelpunkt in ihm liegt. Doppelklick auf den
  Titel benennt ihn um. Bereiche liegen hinter Notizen und Texten.
- Pan mit Mausrad oder Leertaste, Zoom mit Strg/Cmd + Mausrad.
- Notizen und Texte rendern Markdown (Überschriften, Listen, Code, Links,
  Checkboxen). Enter erzeugt einen sichtbaren Zeilenumbruch, der beim Speichern,
  beim Wechsel zu einer anderen Notiz und nach dem Neuladen erhalten bleibt.
- Schreibwerkzeug beim Bearbeiten: Titel, fett, kursiv, Liste, Checkliste, Code,
  Fertig. Checkboxen lassen sich direkt anklicken, auch die flachen `[ ]` in
  einer Notiz.
- Notizkarten tragen keinen Absender. Der Autor bleibt im Verlauf und in den
  Kommentaren sichtbar.
- Undo/Redo, Autosave, Live-Sync zwischen Tabs.
- Tastatur: `V` Auswahl, `P` Stift, `N` Notiz, `T` Text, `R` Rechteck,
  `O` Kreis, `A` Pfeil, `F` Bereich, `S` Sticker, `X` Radierer, `⌫` löschen,
  `Esc` abbrechen.

**Zusammenarbeit**

- **Kommentare an Notizen**: Die schwebende Leiste einer Notiz zeigt offene
  Kommentare, Ja- und Nein-Stimmen. Ein Klick öffnet den Thread genau dieser
  Notiz. Board-Kommentare ohne Anker bleiben möglich.
- **Reaktionen statt Chat für Ja/Nein**: Zwei kleine Stimmen auf der Notiz,
  mit Zählern und Namen im Tooltip. Dieselbe Person schaltet ihre Stimme wieder
  aus oder wechselt die Seite. Gäste mit Kommentarrecht dürfen reagieren.
- **Verlauf**: Der Drawer zeigt neben Kommentaren eine Zeitachse mit Person,
  Zeit und Änderung. Elemente, Kommentare, Reaktionen, Einstellungen und
  Agentenläufe landen dort. Maximal 200 Einträge pro Blatt.
- **Lese-Link**: Ein Klick im Teilen-Dialog erzeugt einen Link mit reinem
  Leserecht. Der Gast sieht keine Zeichenwerkzeuge, keine Einstellungen und
  keinen eingebauten Agenten, kann aber lesen und exportieren.

**Teilen: Einladungslinks**

- **Teilen** erzeugt einen Link für genau dieses Blatt oder die ganze Mappe.
- Rollen: **Lesen**, **Kommentieren**, **Zeichnen & schreiben**.
- Gültigkeit: 1 Tag, 7 Tage, 30 Tage oder unbegrenzt; jederzeit widerrufbar.
- Jeder Gast bekommt einen Namen und eine Farbe. Der Inhaber sieht ihn in der
  Präsenzleiste und als farbigen Mauszeiger auf dem Blatt.
- Der Link ist der Schlüssel: `/j/<token>` öffnet die Seite, dieselbe API ist
  für Agenten da. Der Server prüft bei **jedem** Zugriff, ob das Token zu genau
  diesem Blatt oder dieser Mappe passt.

**Der Agent**

- **Echtes Modell statt Mock:** Der Agent läuft über dein konfiguriertes
  OpenCode-Modell (`INKBOARD_MODEL`, sonst das Modell aus deiner
  OpenCode-Konfiguration). Er liest das Blatt und die anderen Blätter der Mappe,
  antwortet im Agent-Panel und kennt den Gesprächsverlauf.
- **Vorschläge als Geisterkarten:** Seine Zeichnungen erscheinen zuerst
  halbtransparent auf dem Blatt, mit einer Vorschlagsleiste und einem
  Aktionsblock im Panel. Erst **Übernehmen** zeichnet sie sichtbar, **Verwerfen**
  räumt sie weg.
- **Verlauf und Rückgängig:** Jede Agentenrunde steht im Panel. **Rückgängig**
  entfernt genau die Elemente dieser Runde, andere Elemente bleiben.
- **Statuszeile:** Während der Arbeit nennt der Agent den echten Schritt:
  liest Blatt und Mappe, fährt zur Stelle, zeichnet Notiz, markiert Stelle,
  spricht. Kein Fake-Fortschritt.
- **Kurzbefehle:** `/plan`, `/todo`, `/skizze`, `/export`, `/hilfe`. Das
  Eingabefeld zeigt bei `/` ein Vorschlagsmenü. `/skizze` deutet den
  Strichverlauf, keine Handschrift.
- **Kein Auto-Kommentar:** Er reagiert nicht auf jede Änderung. Du öffnest das
  Agent-Panel und fragst ihn, wenn du ihn brauchst.
- **Sichtbarer Mauszeiger:** Er fährt in Kurven, drückt sichtbar, zeichnet
  Striche und Formen mit und legt Notizen ab.

**Export**

- **PNG**: das ganze Blatt als Bild, in der aktuellen Farbe.
- **PDF**: eine Seite mit dem gerenderten Blatt, ohne zusätzliche Bibliothek.
- **HTML**: eine eigenständige Datei mit eingebettetem Bild, lesbaren Notizen
  und dem Board-JSON.
- Export ist auch über den Lese-Link möglich.

## Agent-CLI

Die CLI ist die Hand des Agenten. Jeder Befehl wird als kleine Animation
abgespielt.

```bash
node cli.mjs list
node cli.mjs show <board> [--json]
node cli.mjs say <board> "Schau mal hier" --at 820,240
node cli.mjs note <board> 900 300 "**Idee**\n\n- Agent-Cursor"
node cli.mjs stroke <board> "100,100 140,80 180,120"
node cli.mjs rect <board> 120 160 250 150
node cli.mjs arrow <board> 370 235 515 235
node cli.mjs frame <board> 80 180 300 360 --title "Ideen"
node cli.mjs sticker <board> 940 130 "✨"
node cli.mjs analyze <board>
node cli.mjs comments <board>
node cli.mjs comment <board> "Bitte den Pfeil prüfen."
node cli.mjs settings <board> --theme dark --tools pen,note,text
```

`analyze` fragt das echte Modell, zeigt die Antwort und übernimmt den Vorschlag
direkt. Mit `INKBOARD_INVITE=<token>` arbeitet die CLI als Gast, nur im Rahmen
des Links:

```bash
INKBOARD_INVITE=… node cli.mjs show <board>
INKBOARD_INVITE=… node cli.mjs comment <board> "Von außen geprüft."
```

## Dateiformat

Jedes Board ist eine Markdown-Datei mit Frontmatter und einem `board`-Block:

```markdown
---
title: "Launch-Plan"
owner: "user"
theme: "light"
workspace: "w31966ef2"
tools: ["select","pen","note","text","rect","ellipse","arrow","frame","sticker","eraser"]
created: "2026-12-10T09:00:00.000Z"
updated: "2026-12-10T09:02:00.000Z"
rev: 4
---

# Launch-Plan

```board
{
  "version": 1,
  "elements": [
    { "id": "f1", "type": "frame", "title": "Ideen", "x": 80, "y": 180, "w": 300, "h": 360 }
  ],
  "comments": [
    { "id": "c1", "text": "Bitte prüfen.", "by": "Ada", "elementId": "n1", "resolved": false }
  ],
  "chat": [
    { "role": "user", "text": "Lies das Blatt.", "created": "…" },
    { "role": "agent", "text": "Der Plan steht.", "created": "…" }
  ],
  "reactions": [
    { "id": "r1", "elementId": "n1", "value": "yes", "by": "Ada", "author": "user" }
  ],
  "activity": [
    { "id": "a1", "at": "…", "by": "Ada", "action": "comment", "detail": "Kommentar zu Notiz „Plan“" }
  ],
  "agentRuns": [
    {
      "id": "run1",
      "prompt": "Plan entwerfen",
      "message": "Der Plan steht.",
      "actions": [ { "type": "note", "x": 100, "y": 100, "text": "Schritt 1" } ],
      "status": "pending",
      "elementIds": []
    }
  ]
}
```
```

`chat`, `reactions`, `activity` und `agentRuns` liegen direkt im Board. Damit
hat der Agent beim nächsten Öffnen den Kontext, der Verlauf bleibt lesbar und
ein offener Vorschlag erscheint nach dem Neuladen wieder. Mappen stehen in
`workspaces.json`, Einladungen in `invites.json` (Dateimodus 0600).

## Aufbau

```
server.mjs            HTTP, SSE, Datei-Persistenz, Invites, Präsenz, Kommentare,
                      Reaktionen, Verlauf, Agentenläufe
lib/brain.mjs         Modellanbindung über OpenCode, Prompt, Aktionsprüfung
lib/doc.mjs           Board-Format, Elemente, Kommentare, Chat, neue Felder
lib/reactions.mjs     Ja/Nein-Stimmen toggeln und zählen
lib/activity.mjs      Element-Diff für den Verlauf
lib/analyze.mjs       Geometrie- und Textkontext für den Agenten
lib/templates.mjs     Vorlagen inklusive Ideensammlung
cli.mjs               Agent-Werkzeug
seed.mjs              Beispielbrett
public/app.js         Canvas, DOM-Ebenen, Werkzeuge, Cursor, Gäste, Kommentare,
                      Agenten-Vorschläge, Verlauf, Export
public/md.js          kleiner Markdown-Renderer
public/editor-text.js Normalisierung für Zeilenumbrüche
public/slash.js       Kurzbefehle
public/export.js      PDF-Bau und Exporttext
public/style.css      Lobby, Studio, Drawer, Cursor, Bereiche, Geisterkarten
public/images/       gezeichneter Schreibtisch-Hero
public/images/icons/ sechs gezeichnete Objekte für Leerzustände
assets/badges/       eigene README-Badges im Papier-Stil
.github/workflows/   CI: Einzeltests und Playwright-UI-Audit
docs/                 Design- und Research-Notizen zur UI-Überarbeitung
limora-unslop-compare/ Vorher/Nachher-Seite zum lokalen Öffnen
test/                 node:test für Format, Vorlagen, Analyse, Text, Export
start.sh              Launcher
```

Technik: Node ≥ 22, null Dependencies, SSE statt WebSocket, Canvas + DOM für
Text und Notizen.

## Sicherheit und Grenzen

- Inhaber-Aktionen (Anlegen, Einstellungen, Löschen, Einladungen, Agent) sind nur
  über **Loopback** erreichbar. Wer die App über die LAN-IP öffnet, braucht eine
  Einladung, auch für das Lesen.
- Ein Einladungslink ist ein Bearer-Token: Wer ihn hat, kommt im Rahmen der
  Rechte hinein. Deshalb: Ablauf setzen, widerrufen, nicht weitergeben.
- `invites.json` wird lokal erzeugt, ist in `.gitignore` und gehört nicht ins
  Repository. Eine leere Vorlage ist `invites.example.json`.
- Scope wird serverseitig geprüft (Blatt oder Mappe), nicht nur in der UI.
- Ein Rechner, ein Server, lokale Dateien. Kein Cloud-Konto, kein Multi-Tenant.
- Der eingebaute Agent braucht die **OpenCode-CLI** und ein konfiguriertes
  Modell. Der Blattinhalt wird für die Antwort an diesen Provider gesendet.
  Ohne erreichbares Modell bleibt das Panel ehrlich bei einer Fehlermeldung.
- Die Agent-Anfragen sind wie die anderen Inhaber-Aktionen nur über Loopback
  erreichbar. Ein Einladungsgast bringt seinen eigenen Agenten mit.
- „Skizze in Text“ ist eine Deutung der Strichgeometrie durch das Textmodell.
  Es liest keine Handschrift. Echtes Handschrift-OCR bräuchte ein Vision-Modell.
- Keine CRDT-Sync, keine Bilder in Notizen. Der sichtbare Cursor ist eine
  Inszenierung der Schrittfolge; bei einem Reload während einer langen
  Animation bleibt der Endzustand.

## Tests

```bash
npm test                            # 34 Einzeltests, Node ≥ 22

python3 -m pip install -r requirements-dev.txt
python3 -m playwright install chromium
python3 docs/research/ui-audit.py   # 29 UI-Prüfungen, App muss laufen
```

Die CI läuft beides: Einzeltests auf Node 22 und 24, danach den UI-Audit mit
Playwright. Der Workflow liegt in
[.github/workflows/test.yml](.github/workflows/test.yml).

## Lizenz

MIT License. Siehe [LICENSE](LICENSE).

Die UI-Überarbeitung folgt der Unslop-Methode von Damir Sokolovsky
([@heydamir](https://x.com/heydamir), CC BY 4.0). Hero und die sechs
gezeichneten Objekte wurden mit Limora erzeugt.
