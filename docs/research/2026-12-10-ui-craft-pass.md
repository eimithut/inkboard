# UI-Craft-Pass: Research-Loop

**Ziel:** Die Papierwerkstatt ruhiger und lesbarer machen, ohne Layout,
Features, Palette oder Bildwelt zu ändern.

**Metrik:** Fehlgeschlagene Prüfungen in `docs/research/ui-audit.py`.
Richtung: minimieren. Ziel: 0.

**Evaluator:**

```bash
python3 docs/research/ui-audit.py
```

Der Audit prüft die laufende App mit Playwright. Die 13 Prüfungen der ersten
Unslop-Runde bleiben erhalten. Neu sind 16 Prüfungen für den Craft-Pass:
Hero- und Leerzustands-Punkt, Gewichtsskala, Meta-Größe (auch Studio,
Agent, Verlauf, Einladungen), Mappen-Punkt mit Datenfarbe, Karten-Meta ohne
Umbruch, Tastaturfokus, Studio-Gewichte, Theme-Beschriftung, Inhaber-
Beschriftung, keine Großbuchstaben-Labels, mobiler Dialog ohne Überlauf,
mobile Schubladen in voller Breite, Kontrast der Theme-Auswahl und die
Semantik von Schubladen und Dialogen (`inert`, `aria-hidden`, `role`).

## Baseline

- 34 von 34 Server-Tests bestanden.
- 13 von 13 bisherigen UI-Prüfungen bestanden.
- Der Audit der sichtbaren Oberfläche bei 1440 px und 390 px zeigte die
  folgenden offenen Punkte:

| Fund | Ort | Fix |
| --- | --- | --- |
| Hero 650, Wortmarke 680, viele 620–650 | ganze Oberfläche | 500/600 |
| Hero-Laufweite −0,045 em | `.hero-title` | −0,03 em |
| Meta 9–10,5 px | Hero, Karten, Kopfzeile, Fußzeile | mindestens 11 px |
| Nur zwei Textrollen | Hero-Unterzeile, Leerzustand | `--secondary` |
| Hero-Aktionen 34 px | `.hero-actions` | 42 px, mobil 44 px |
| Karten-Meta 12/14/14 | `.board-meta` | 12/16/16 |
| Mappenfarbe unsichtbar | `.ws-dot` | sichtbarer Papierstreifen |
| „Owner“, „Projektname“, „Weiß/Schwarz“ | Dialoge, Einstellungen | Inhaber, Name, Hell/Dunkel |
| Kein Tastaturfokus | Buttons, Karten, Werkzeuge | 2-px-`:focus-visible` |
| Schublade 380 px bei 390 px | Kommentare, Agent | mobil 100 % |
| Karten-Meta bricht um | „Willkommen“ nach größerer Schrift | 11 px, `nowrap` |
| Werkzeug-Grid läuft rechts heraus | „Neues Blatt“ bei 390 px | zwei Spalten |
| Drei gleichrangige Buttons | Teilen-Fußzeile | Lese-Link als Textlink |
| Inaktive Segmente 4,20:1 | Hell/Dunkel, Verlauf | `--muted` #68635a / #9a9385 |
| Geschlossene Schubladen im Tab-Fokus | Einstellungen, Kommentare, Agent | `inert` + `aria-hidden` |
| Dialoge ohne Rolle und Fokus | Neues Blatt, Teilen, Export | `role=dialog`, Hintergrund `inert` |
| Verlauf nennt „Owner“/„Schwarz“ | Server-Aktivität | Inhaber / Dunkel / Hell |

## Iteration 1: Satz, Abstände, Rollen

- Neue Textrolle `--secondary` (#575249 hell, #b5aea0 dunkel). Fließtext in
  Hero, Leerzustand und leeren Dialogen nutzt sie; `--muted` bleibt Meta.
- Gewichte auf 400/500/600 reduziert; Hero 500 bei 50 px, Wortmarke 600.
- Laufweiten geöffnet: Hero −0,03 em, Wortmarke −0,03 em.
- Meta-Texte auf 11–11,5 px angehoben.
- Abstände: Hero 24/16, Abschnitt 24, Gruppen 32, Karten-Meta 12/16/16.
- Hero-CTA 42 px, mobil 44 px.
- Desktop-Raster ab 1180 px: drei 353-px-Karten statt vier 261-px-Karten.
  Die Vorschauen und die Meta-Zeile haben dadurch mehr Raum, und die
  „Ohne Mappe“-Reihe füllt sich mit zwei Blättern und der Anlegen-Karte.

Ergebnis: `type_weights`, `meta_size`, `hero_cta_tall` grün.

## Iteration 2: Kopie und Zustände

- Hero und Leerzustand enden ohne Punkt.
- „Projektname“ → „Name“, „Owner“ → „Inhaber“, „Weiß/Schwarz“ →
  „Hell/Dunkel“.
- Platzhalter gekürzt: „Kommentar schreiben“, „Frage an den Agenten“,
  „Skizze, Plan, Idee“, „Produkt, Recherche, Kunde“.
- Mappenpunkt zeigt die Mappenfarbe (Koralle, Indigo, Salbei, Ocker,
  Flieder; „Ohne Mappe“ gedämpft).
- Teilen-Fußzeile: „Lese-Link“ ist ein leiser Textlink links, „Schließen“ und
  „Einladung erzeugen“ bleiben rechts.
- Tastaturfokus: 2-px-Ring in Indigo auf Buttons, Karten, Werkzeugen und
  Eingaben; Eingaben ohne doppelten Ring.
- Geschlossene Schubladen sind `inert` und `aria-hidden`; Einstellungen,
  Kommentare und Agent setzen den Fokus in die Schublade. Dialoge tragen
  `role="dialog"` und `aria-modal="true"`, der Hintergrund wird `inert`.
- Die inaktive Theme-Auswahl lag bei 4,20:1 auf `--panel-2`. `--muted` ist
  jetzt #68635a hell (4,66:1) und #9a9385 dunkel (4,90:1). Die
  Theme-Variablen hängen nur noch am `:root`, damit die Hell/Dunkel-Knöpfe
  nicht die Token des jeweils anderen Themes erben.
- Server-Meldungen im Verlauf sagen „Inhaber“, „Dunkel“ und „Hell“.

Ergebnis: `hero_no_period`, `empty_no_period`, `theme_labels`, `owner_label`,
`workspace_dot`, `focus_ring`, `theme_picker_contrast` grün.

## Iteration 3: Mobil und Feinschliff

- Kommentar- und Agenten-Schublade sind bei 390 px 100 % breit.
- „Neues Blatt“: Werkzeug-Grid zweispaltig, Dialog ohne horizontalen Überlauf.
- „Darf“ und „Gültig“ stehen im Teilen-Dialog mobil untereinander.
- Einladungszeile bricht mobil sauber um: Name und Aktionen oben, Meta unten.
- Karten-Meta bleibt einzeilig; „Willkommen“ zeigt
  „8 Elemente · 2 Kommentare · vor 14 Std.“ wieder in einer Zeile.
- Bewegung: eine Easing-Kurve für die sichtbaren Interaktionen, benannte
  Übergänge statt `transition: all`; der Live-Puls des Agenten behält seine
  eigene Kurve.

Ergebnis: `mobile_drawer_full`, `mobile_modal_no_overflow`,
`board_meta_single_line`, `no_uppercase_chrome` grün.

## Ergebnis

```json
{
  "pass": true,
  "score": 0,
  "checks": {
    "lobby_hero": true,
    "lobby_flat_background": true,
    "hero_no_period": true,
    "hero_cta_tall": true,
    "type_weights": true,
    "meta_size": true,
    "workspace_dot": true,
    "board_meta_single_line": true,
    "accessibility_semantics": true,
    "focus_ring": true,
    "create_mark": true,
    "studio_weights": true,
    "empty_no_period": true,
    "share_mark": true,
    "export_mark": true,
    "empty_state_art": true,
    "empty_state_visible": true,
    "theme_labels": true,
    "owner_label": true,
    "no_uppercase_chrome": true,
    "comments_empty_art": true,
    "agent_mark": true,
    "agent_empty_art": true,
    "activity_empty_art": true,
    "mobile_no_overflow": true,
    "mobile_modal_no_overflow": true,
    "mobile_compact_header": true,
    "mobile_drawer_full": true,
    "theme_picker_contrast": true
  }
}
```

- `node --test test/`: 34 von 34 bestanden.
- Keine Konsolenfehler in Lobby, Studio, Dialogen und mobilen Ansichten.
- Theme-Wechsel dunkel → hell → dunkel funktioniert.

## Belege

- `docs/research/screenshots/craft-before-after.png`
- `docs/research/screenshots/craft-lobby-1440.png`
- `docs/research/screenshots/craft-lobby-boards-1440.png`
- `docs/research/screenshots/craft-lobby-390.png`
- `docs/research/screenshots/craft-studio-light-1440.png`
- `docs/research/screenshots/craft-studio-dark-1440.png`
- `docs/research/screenshots/craft-studio-390.png`
- `docs/research/screenshots/craft-empty-1440.png`
- `docs/research/screenshots/craft-empty-390.png`
- `docs/research/screenshots/craft-settings-light-1440.png`
- `docs/research/screenshots/craft-settings-dark-1440.png`
- `docs/research/screenshots/craft-share-dark-1440.png`
- `docs/research/screenshots/craft-share-390.png`
- `docs/research/screenshots/craft-activity-1440.png`
- `docs/research/screenshots/craft-agent-1440.png`
- `docs/research/screenshots/craft-new-board-1440.png`
- `docs/research/screenshots/craft-comments-390.png`

## Kosten

- Keine neuen Bilder, keine Limora-Credits. Das Guthaben bleibt bei 1 Credit.
- Keine neuen Abhängigkeiten und keine Schriftdateien.

## Grenzen

- Emoji bleiben als Canvas-Inhalt im Sticker-Werkzeug erhalten. Sie sind
  kein Chrome und keine Icons; die Oberfläche selbst nutzt nur Linienicons.
- Die Startseite bleibt immer hell. Das ist die Papierwelt; die Dunkelheit
  gehört zum einzelnen Blatt.
- Der Audit prüft sichtbare Zustände, keine Pixel-Diffs. Ein Screenshot
  bleibt die menschliche Abnahme.
