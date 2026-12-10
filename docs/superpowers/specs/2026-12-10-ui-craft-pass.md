# UI Craft Pass: Papierwerkstatt, sharper

**Status:** umgesetzt am 10. Dezember 2026. Ergebnis:
`docs/research/2026-12-10-ui-craft-pass.md`.

## Absicht

Die App hat bereits eine eigene Welt: Papier, Tinte, Koralle und gezeichnete
Objekte. Dieser Durchgang ist kein neuer Entwurf. Er ist der redaktionelle
Feinschliff, den die erste Runde offen gelassen hat: ruhigere Schriftschnitte,
lesbare Meta-Texte, ein sauberer Rhythmus und weniger gestellte Mikrotexte.
Die Inhalte, die Reihenfolge der Bereiche und die Bildwelt bleiben.

## Fünf Zeilen zur Richtung

- **Produkt:** Ein lokales, gemeinsames Blatt, auf dem ein Mensch und ein
  Agent schreiben, skizzieren und planen. Jedes Blatt ist eine Markdown-Datei.
- **Charakter:** warm, exakt, unaufgeregt.
- **Welt:** ein Schreibtisch am Fenster. Cremefarbenes Papier, Graphit, ein
  korallener Funke, gezeichnete Gegenstände mit echter Kante.
- **Momente:** der gezeichnete Schreibtisch im Hero, die pastellfarbenen
  Notizen auf der echten Fläche, der Korallenfunke des Agenten.
- **Signatur:** die geschnittene Feder im Logo, als kleiner korallener
  Papierstreifen an Mappen und Agentenzuständen wiederholt.

## Audit

Jede Zeile nennt den Fund und den Fix. Die Fundstellen sind die sichtbaren
Zustände unter 1440 px und 390 px.

### Typografie

- Hero-Titel 52 px, Gewicht 650, Laufweite −0,045 em: zu schwer und zu eng
  für die ruhige Papierwelt. → 500, −0,03 em, Zeilenhöhe 1,06.
- Wortmarke 680, Laufweite −0,055 em. → 600, −0,03 em.
- Abschnittstitel, Karten, Dialoge und Schubladen mischen 620, 640, 650 und
  680. → eine Skala: 500 für Inhalt, 600 für seltene Betonung.
- Meta-Texte stehen bei 9 bis 10,5 px (Hero-Meta, Karten-Meta, Kopfzeile,
  Fußzeile, Agentenmodell, Zeitstempel). → mindestens 11 px.
- Für Fließtext (Hero-Unterzeile, Leerzustand) wird die gedämpfte Farbe
  benutzt. → eine zweite Textrolle `--secondary` für Fließtext, `--muted`
  nur für Meta.

### Abstände und Form

- Hero-Titel-Abstände 22/14, Hero-Meta 14, Abschnitt 22, Gruppen 30. →
  24/16, 16, 24, 32.
- Karten-Meta-Padding 12/14/14. → 12/16/16.
- Hero-Aktionen sind 34 px hoch, obwohl sie die Hauptaktion der Startseite
  sind. → 42 px, mobil 44 px.
- Die Startseite hat 46 px zwischen Hero und Blättern. → 48 px.
- Vier 261-px-Karten in 1092 px lassen Vorschau und Meta eng werden. → ab
  1180 px drei 353-px-Karten; die „Ohne Mappe“-Reihe füllt sich.

### Farbe

- Nur zwei Textrollen plus Akzent; Fließtext und Meta teilen sich `--muted`. →
  `--secondary` ergänzt, Kontrast 6,9:1 auf Papier und 8,6:1 auf Tinte.
- Inaktive Segmente stehen bei 4,20:1 auf `--panel-2`, die Hell/Dunkel-Knöpfe
  erben außerdem die Token des jeweils anderen Themes. → `--muted` auf
  #68635a hell (4,66:1) und #9a9385 dunkel (4,90:1); Theme-Variablen nur am
  `:root`.
- Mappen haben eine Farbe im Datenmodell, aber der Farbpunkt ist ausgeblendet.
  → kleiner Papierstreifen in Mappenfarbe, sichtbar in der Gruppenzeile.
- Der Verlauf nennt „Owner“ und „Schwarz/Weiß“. → „Inhaber“, „Dunkel/Hell“
  auch in den Server-Meldungen.

### Kopie

- „Ein Blatt, das wir beide beschreiben.“ und „Fang einfach an.“ enden mit
  Punkt. → Punkt weg.
- „Projektname“ im Dialog „Neues Blatt“. → „Name“.
- „Owner“ / „Ownership“ mitten im deutschen Text. → „Inhaber“.
- „Weiß“ / „Schwarz“ für Papier und Tinte. → „Hell“ / „Dunkel“.
- Platzhalter mit Auslassungspunkten und Slash-Liste. → kurze, klare
  Platzhalter; die Kurzbefehle stehen im Slash-Menü.

### Komponenten und Zustände

- Kein sichtbarer Tastaturfokus auf Buttons, Karten und Werkzeugen. →
  `:focus-visible` mit 2-px-Ring in Indigo.
- Geschlossene Schubladen bleiben per `transform` im Tab-Fokus; Dialoge haben
  keine Rolle und keinen Fokus. → `inert` + `aria-hidden` an geschlossenen
  Schubladen, Fokus in die geöffnete Schublade, `role="dialog"` und
  `aria-modal="true"` plus `inert` Hintergrund für Dialoge.
- Kommentar- und Agenten-Schublade sind auf 390 px nicht ganz breit; ein
  Streifen der Werkzeugleiste bleibt sichtbar. → mobil 100 % Breite.
- `transition: all` auf den Werkzeug-Chips. → benannte Eigenschaften.
- Mehrere Easing-Kurven. → eine Kurve `cubic-bezier(0.22, 1, 0.36, 1)` auf
  den sichtbaren Interaktionen.

### Bewegung

- Der Agentenpunkt pulsiert nur, wenn wirklich ein Lauf aktiv ist; das bleibt.
- Karten heben sich 3 px, Werkzeuge wechseln die Fläche; das bleibt.

## Nicht in diesem Durchgang

- Keine neuen Bilder. Das Guthaben ist bei 1 Credit; die Welt ist vollständig.
- Keine neue Navigation, keine neuen Features und keine andere
  Bereichsreihenfolge.
- Kein Wechsel der Schriftfamilie. Inter ist Teil der bestehenden Marke und
  die App läuft offline ohne Web-Font.
