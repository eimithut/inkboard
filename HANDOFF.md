# inkboard: Übergabe

**Stand:** 10. Dezember 2026  
**Projektordner:** `/home/eimithut/Documents/inkboard`  
**App-URL:** http://127.0.0.1:4780  
**Repository:** https://github.com/eimithut/inkboard  
**Version:** 0.3.0

## Kurzfassung

inkboard ist ein lokales, gemeinsames Blatt für einen Menschen und einen
Agenten. Notizen, Skizzen, Rahmen, Kommentare, Reaktionen und ein sichtbarer
Agent liegen auf einer Canvas. Jedes Blatt ist eine lesbare Markdown-Datei.
Der Agent läuft über das konfigurierte OpenCode-Modell, nicht über einen Mock.

Die App ist fertig für den lokalen Einsatz. Es gibt keine Cloud, keine
Datenbank und keine npm-Abhängigkeiten.

## Starten

```bash
cd ~/Documents/inkboard
./start.sh          # startet den Server, falls nötig, und öffnet den Browser
```

Alternativ:

```bash
npm start           # nur Server
npm run seed        # Beispielblatt anlegen
npm test            # 34 Tests
```

Der Desktop-Eintrag `inkboard` zeigt nach dem Umzug auf
`/home/eimithut/Documents/inkboard/start.sh`.

Der Server bindet auf `0.0.0.0:4780`, damit Einladungslinks im LAN funktionieren.
Der Inhaber arbeitet über `http://127.0.0.1:4780` oder `http://localhost:4780`.
Von anderen Geräten braucht es einen Einladungslink.

**Stoppen und neu starten**

```bash
pkill -f "node server.mjs"
cd ~/Documents/inkboard && ./start.sh
```

Der Server schreibt nach `~/.local/state/inkboard/server.log`.
Ein anderer Port geht mit `PORT=4781 ./start.sh`.

## Aktueller Inhalt

Drei Blätter, zwei Mappen:

| Blatt | ID | Elemente | Theme | Mappe |
| --- | --- | ---: | --- | --- |
| Launch-Woche | `launch-plan-eb14` | 11 | dunkel | Produkt |
| Studio-Notizen | `skizzenbrett-1226` | 9 | hell | keine |
| Willkommen | `willkommen-b441` | 10 | hell | keine |

Mappen: `Produkt` (`we33719dc`), `Research` (`w31966ef2`).

Einladungen werden lokal in `invites.json` erzeugt. Die Datei enthält
Bearer-Tokens, ist in `.gitignore` und wird nicht committed.

## Was die App kann

**Blätter und Mappen**

- Lobby mit Hero, Blattkarten, Live-Vorschauen und Mappen.
- Vorlagen: Willkommen, leer, Projektplan, Retrospektive, Ideensammlung,
  Debugging, Architektur.
- Werkzeuge: Auswahl, Stift, Notiz, Text, Rechteck, Kreis, Pfeil, Bereich,
  Sticker, Radierer.

**Arbeitsfläche**

- Freihand, Markdown-Notizen, Textblöcke, Formen, Pfeile, Sticker.
- Beschriftete Bereiche, die ihre Elemente beim Verschieben mitnehmen.
- Klickbare Checklisten, auch inline `[ ]` in Notizen.
- Schreibleiste: Titel, fett, kursiv, Liste, Checkliste, Code, Fertig.
- Zeilenumbrüche bleiben in Ansicht, beim Notizwechsel und nach Reload.
- Pan, Zoom, Undo/Redo, Autosave, SSE-Live-Sync.
- Kein Absender-Branding auf Notizkarten; Autoren stehen im Verlauf.

**Zusammenarbeit**

- Kommentare direkt an Notizen und am Blatt.
- Ja/Nein-Reaktionen auf Notizen.
- Verlauf mit Person, Zeit und Änderung.
- Einladungen mit Lesen, Kommentieren oder Schreiben; Lese-Link per Klick.
- Gäste mit Leserecht sehen Kommentare und Verlauf, aber keine Werkzeuge.

**Agent**

- Echtes Modell über die OpenCode-CLI.
- Vorschläge erscheinen als Geisterkarten und werden erst nach „Übernehmen“
  gezeichnet.
- „Verwerfen“ und „Rückgängig“ pro Agentenrunde.
- Statuszeile nennt den echten Schritt.
- Kurzbefehle: `/plan`, `/todo`, `/skizze`, `/export`, `/hilfe`.
- Offene Vorschläge erscheinen nach einem Reload wieder.
- Skizzen werden als Strichgeometrie gedeutet, nicht als Handschrift.

**Export**

- PNG, PDF (ein Bild auf einer Seite) und eigenständiges HTML mit Bild,
  lesbaren Notizen und Board-JSON.
- Der Lese-Link erlaubt Export ohne Schreibrechte.

## Aufbau

```
server.mjs             HTTP, SSE, Persistenz, Invites, Kommentare, Agentenläufe
lib/brain.mjs          OpenCode-Modell, Prompt, JSON-Antwort, Aktionsprüfung
lib/doc.mjs            Board-Format, Elemente, Kommentare, Chat, neue Felder
lib/reactions.mjs      Ja/Nein-Stimmen
lib/activity.mjs       Element-Diff für den Verlauf
lib/analyze.mjs        Geometrie- und Textkontext
lib/templates.mjs      Vorlagen
cli.mjs                Agent-CLI
public/app.js          Canvas, DOM, Werkzeuge, Agentenpanel, Export
public/md.js           Markdown-Renderer
public/editor-text.js  Zeilenumbruch-Normalisierung
public/slash.js        Kurzbefehle
public/export.js       PDF-Bau und Exporttext
public/style.css       Lobby, Studio, Drawer, Bereiche, Bildwelt
public/images/         Hero und sechs gezeichnete Objekte
boards/                ein Markdown-Board pro Datei
workspaces.json        Mappen
invites.json           Einladungen, Tokens, Rechte (sensibel)
test/                  node:test
docs/                  Design-, Research- und Planungsnotizen
limora-unslop-compare/ Vorher/Nachher-Seite
```

Technik: Node 22 oder neuer, null Dependencies, SSE statt WebSocket,
Canvas plus DOM für Text und Notizen.

## Daten und Sicherheit

- Jedes Board liegt als `.board.md` in `boards/` und enthält Frontmatter plus
  einen JSON-Block. Die Datei ist die Wahrheit; der Server hält sie im
  Speicher und schreibt sie bei Änderungen zurück.
- `workspaces.json` und `invites.json` liegen neben `server.mjs`.
  `invites.json` enthält Bearer-Tokens und hat Dateimodus 0600.
- Inhaber-Endpunkte (intern `owner`) sind nur über Loopback erreichbar. Ein LAN-Zugriff braucht
  einen gültigen Einladungslink.
- Scope und Recht werden serverseitig bei jedem Zugriff geprüft.
- Kein Cloud-Konto, kein Multi-Tenant, keine externen Analytics.
- Der Blattinhalt wird für Agentenantworten an das konfigurierte
  OpenCode-Modell gesendet.

## Agent und Modell

- Standardmodell: `opencode-go/deepseek-v4.1-flash`
- Überschreibbar mit `INKBOARD_MODEL`.
- Die OpenCode-CLI liegt unter `~/.local/bin/opencode`; `start.sh` ergänzt
  diesen Pfad.
- Der Agent braucht die OpenCode-Konfiguration des Nutzers. Es gibt keinen
  API-Key im Projekt.
- `POST /api/boards/:id/assistant` erzeugt einen Lauf und zeichnet noch nichts.
- `.../assistant/apply` animiert und speichert die Elemente.
- `.../assistant/discard` und `.../assistant/undo` verwerfen oder entfernen
  genau diese Runde.

## Tests und Prüfung

```bash
cd ~/Documents/inkboard
node --test test/
python3 docs/research/ui-audit.py
```

Erwartet:

- 34 von 34 Tests bestehen.
- UI-Audit: `"pass": true, "score": 0` mit 29 Prüfpunkten.
- Health: `{"ok":true,"version":"0.3.0","boards":3,"workspaces":2}`.
- Keine Konsolenfehler in der App, kein horizontaler Überlauf bei 390 px.

Der UI-Audit nutzt Playwright und legt für die Prüfung ein temporäres Blatt an,
das er wieder löscht. Er ist kein Produktionsbestandteil.

## Bildwelt und Limora

- Limora-Projekt: intern, die Projekt-ID ist nicht Teil des Repositories.
- Ein Hero (`public/images/hero-desk.webp`, 148 KB) und sechs Objekte in
  `public/images/icons/` (zusammen etwa 233 KB).
- Verbraucht: 9 von 10 Credits. **1 Credit übrig.**
- Eine weitere Bilditeration kostet 4 Credits. Mit dem Restguthaben ist sie
  nicht möglich.
- Die lokale App konnte Limora nicht scrapen; das Brand Kit wurde manuell aus
  Papier, Tinte, Koralle, Inter und den Notizfarben gesetzt.
- Design: `docs/superpowers/specs/2026-12-10-ui-unslop-design.md`
- Research: `docs/research/2026-12-10-ui-unslop.md`
- Craft-Pass: `docs/superpowers/specs/2026-12-10-ui-craft-pass.md`,
  `docs/research/2026-12-10-ui-craft-pass.md`
- Vorher/Nachher: `limora-unslop-compare/index.html`

## Zuletzt umgesetzt

- Alle sieben Ideen vom Brainstorming-Blatt: Agenten-Sichtbarkeit,
  Zusammenarbeit, Struktur, Eingabe, Export, Zeilenumbrüche, Branding.
- UI-Unslop mit Papierwerkstatt: Hero, sechs Objekte, Leerzustände, Dialoge,
  mobile und dunkle Darstellung.
- UI-Craft-Pass: ruhigere Schriftschnitte, lesbare Meta-Texte, eine zweite
  Textrolle, sichtbare Mappenfarben, deutsche Inhaber-Beschriftung,
  Tastaturfokus, `inert`-Schubladen, Dialoge mit Fokus und Rolle, besserer
  Kontrast der Theme-Auswahl, volle mobile Schubladen und ein zweispaltiges
  Werkzeug-Grid im Dialog.
- Server auf 0.3.0, README aktualisiert.

## Bekannte Grenzen

- „Skizze in Text“ ist eine Deutung der Geometrie. Handschrift erkennt das
  Textmodell nicht.
- PDF ist ein Bild-PDF, kein durchsuchbarer Text. HTML enthält den Text.
- Keine CRDT-Synchronisation, kein Offline-Modus, keine Bild-Anhänge in Notizen.
- Der Agent braucht die lokale OpenCode-CLI und ein erreichbares Modell.
- Der sichtbare Agenten-Cursor ist eine Inszenierung der Schrittfolge; bei
  einem Reload während einer langen Animation bleibt der Endzustand.
- Die Lese-Links sind Bearer-Tokens. Ablauf setzen, widerrufen, nicht teilen.
- Die App ist für einen Rechner und ein lokales Netz gedacht.

## Übergabe-Checkliste

- [x] Projektordner und Startweg dokumentiert
- [x] Aktuelle Blätter, Mappen und Rechte dokumentiert
- [x] Architektur und Datenformat dokumentiert
- [x] Agent, Modell und Grenzen dokumentiert
- [x] Tests und UI-Audit dokumentiert
- [x] Bildwelt, Credits und Design-Dokumente verlinkt
- [x] Bekannte Grenzen und Sicherheitsregeln notiert
- [x] Nach dem Umzug: Pfade, Desktop-Eintrag, Server und Tests erneut prüfen

## Nächste sinnvolle Schritte

1. Wenn die Bildwelt weiter soll: 4 Credits für eine Hero-Iteration einplanen.
2. Ein kurzes Vorher/Nachher-Video aus dem bestehenden Vergleich bauen.
3. Bei Bedarf Kommentar-Anker auch für Textblöcke und Rahmen freischalten.
4. Eine echte Volltextsuche über alle Blätter ergänzen.
5. Die mobile Canvas-Bedienung mit zwei Fingern (Pinch-Zoom) prüfen.


## Umzug verifiziert

Am 10. Dezember 2026 wurde das komplette Projekt von
`/home/eimithut/inkboard` nach `/home/eimithut/Documents/inkboard` verschoben.

Geprüft:

- Server läuft aus `/home/eimithut/Documents/inkboard`.
- Health: `{"ok":true,"version":"0.3.0","boards":3,"workspaces":2}`.
- 34 von 34 Tests bestehen.
- UI-Audit: 29 Prüfungen, `"pass": true, "score": 0`.
- Alle drei Blätter und beide Mappen sind vorhanden.
- Desktop-Eintrag im Projekt und unter
  `~/.local/share/applications/inkboard.desktop` zeigt auf den neuen Pfad.
- Der alte Ordner `/home/eimithut/inkboard` existiert nicht mehr.
