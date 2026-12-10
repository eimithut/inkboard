# Zeilenumbrüche und Notiz-Branding: Umsetzungsplan

**Status:** umgesetzt am 10. Dezember 2026.

> **For agentic workers:** Dieser Plan wird nativ in der aktuellen Sitzung umgesetzt. Schritte mit `- [x]` dienen der Nachverfolgung.

**Ziel:** Enter erzeugt in einer Notiz einen sichtbaren Zeilenumbruch, der beim Speichern, beim Wechsel zu einer anderen Notiz und nach dem Neuladen erhalten bleibt. Notizzettel tragen unten rechts keinen Absender und keine Agent-Kennzeichnung mehr.

**Architektur:** Der Fehler entsteht in `finishEdit`: Der Editor verliert zuerst die Klasse `editing`, dadurch fällt `white-space` von `pre-wrap` auf `normal`, und `innerText` liefert aus dem Zeilenumbruch nur noch ein Leerzeichen. Der Text muss vor dem Entfernen der Editor-Klasse gelesen und normalisiert werden. Die Anzeige rendert `\n` bereits als `<br>`, das bleibt so. Das Branding ist reines DOM/CSS: `.who` und die `.is-agent`-Sonderregeln am Zettel verschwinden, der Autor bleibt in den Daten und im Verlauf.

**Tech Stack:** Vanilla JavaScript, Node HTTP-Server, `node:test`, kein Build-Schritt, keine neuen Abhängigkeiten.

**Spec:** Blatt `Launch-Plan`, Notizen „Zeilenumbrüche“ und „Branding“ (http://192.168.2.108:4780/j/hC397SvpNkvPodInSI69XlKW). Die fünf älteren Brainstorming-Felder sind nicht Teil dieses Plans.

## Global Constraints

- Oberfläche auf Deutsch, keine Em-Dashes oder En-Dashes in sichtbarem Text.
- Inter, runde Formen und die vorhandenen Notiz-Schatten bleiben unverändert.
- Keine neuen Abhängigkeiten, kein Build-Schritt.
- `author` bleibt im Dokument erhalten. Nur die Karte zeigt keinen Absender mehr.
- Owner- und Gast-Rechte bleiben unverändert.
- Die bestehenden 16 Tests bleiben grün.

## Review Focus

- Eingefügter Text mit `\r\n` oder geschützten Leerzeichen (`\u00a0`) darf keine kaputten Umbrüche erzeugen.
- Enter am Textende und mehrere Leerzeilen dürfen keine unsichtbaren Reste hinterlassen.
- Speichern durch Klick auf eine andere Notiz, die Toolbar oder die Bühne muss gleich funktionieren.
- Agent-Notizen müssen in Light und Dark ohne „Agent“-Ecke aussehen.
- Eine leer gewordene Notiz wird weiterhin entfernt, nicht als leere Karte gespeichert.

---

### Task 1: Editor-Text normalisieren

**Files:**
- Create: `public/editor-text.js`
- Modify: `public/index.html` (Script vor `app.js`)
- Test: `test/editor-text.test.mjs`

**Interfaces:**
- Produces: `window.InkText.normalizeEditorText(value: string): string`

- [x] **Step 1: Test schreiben**

`test/editor-text.test.mjs`:
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync('public/editor-text.js', 'utf8'), sandbox);
const { normalizeEditorText } = sandbox.window.InkText;

test('normalisiert Windows-Zeilenenden und geschützte Leerzeichen', () => {
  assert.equal(normalizeEditorText('Zeile 1\r\nZeile 2'), 'Zeile 1\nZeile 2');
  assert.equal(normalizeEditorText('A\u00a0B'), 'A B');
});

test('behält einzelne und doppelte Umbrüche, entfernt Randleerzeilen', () => {
  assert.equal(normalizeEditorText('\n\nA\nB\n\nC\n\n\n'), 'A\nB\n\nC');
});
```

- [x] **Step 2: Test laufen lassen, Fehler erwarten**

Run: `node --test test/editor-text.test.mjs`
Expected: FAIL, weil `public/editor-text.js` fehlt.

- [x] **Step 3: `public/editor-text.js` anlegen**

```js
(function () {
  'use strict';

  function normalizeEditorText(value) {
    return String(value == null ? '' : value)
      .replace(/\r\n?/g, '\n')
      .replace(/\u00a0/g, ' ')
      .replace(/^\n+|\n+$/g, '');
  }

  window.InkText = { normalizeEditorText };
}());
```

- [x] **Step 4: Script einbinden**

In `public/index.html` vor `<script src="/app.js"></script>`:
```html
<script src="/editor-text.js"></script>
```

- [x] **Step 5: Test laufen lassen**

Run: `node --test test/editor-text.test.mjs`
Expected: PASS, 3 Tests.

---

### Task 2: Text vor dem Verlassen des Editors lesen

**Files:**
- Modify: `public/app.js` (`finishEdit`, etwa Zeile 1546)

**Interfaces:**
- Consumes: `window.InkText.normalizeEditorText` aus Task 1.

- [x] **Step 1: Fehlerfall im Browser bestätigen**

Auf einem temporären Blatt eine Notiz doppelklicken, `Zeile 1` tippen, Enter, `Zeile 2` tippen, auf die Bühne klicken. Danach ist der gespeicherte Text `Zeile 1 Zeile 2` statt `Zeile 1\nZeile 2`. Das ist der Ausgangszustand.

- [x] **Step 2: `finishEdit` umbauen**

Der Text wird gelesen, **bevor** `contenteditable` und die Klasse `editing` entfernt werden:

```js
function finishEdit(cancel) {
  const id = state.editingId;
  if (!id) return;
  const element = findEl(id);
  const node = state.nodes.get(id);
  state.editingId = null;
  dom.formatBar.classList.add('hidden');
  if (!element || !node) return;
  const body = node.querySelector('.body');
  const rawText = body ? body.innerText : state.editOriginal;
  if (body) body.removeAttribute('contenteditable');
  node.classList.remove('editing');
  const text = cancel ? state.editOriginal : window.InkText.normalizeEditorText(rawText);
  if (!cancel) {
    if (!text.trim()) {
      removeElement(id);
      return;
    }
    if (text !== state.editOriginal) {
      pushHistory();
      element.text = text.slice(0, 20000);
      state.dirty = true;
      saveSoon();
    }
  }
  renderWorld();
  requestPaint();
}
```

- [x] **Step 3: Browser-Prüfung wiederholen**

Gleicher Ablauf wie Step 1. Erwartet: gespeicherter Text enthält `\n`, die Ansicht zeigt zwei Zeilen, nach Klick auf eine andere Notiz und zurück bleiben beide Zeilen stehen.

- [x] **Step 4: Reload-Prüfung**

Seite neu laden. Erwartet: beide Zeilen sind weiterhin sichtbar, `body.innerHTML` enthält `<br>` zwischen ihnen.

---

### Task 3: Branding vom Notizzettel entfernen

**Files:**
- Modify: `public/app.js` (`createNode`, `updateNode`)
- Modify: `public/style.css` (alle `.who`- und `.el-note.is-agent`-Regeln)

**Interfaces:**
- Keine neuen Signaturen. `element.author` bleibt unverändert im Dokument.

- [x] **Step 1: DOM bereinigen**

In `createNode` für Notizen nur noch Body und Handle erzeugen:
```js
node.innerHTML = '<div class="body"></div><div class="handle"></div>';
```
Die Zeile `if (element.author === 'agent') node.classList.add('is-agent');` entfernen. In `updateNode` die Zeile `node.classList.toggle('is-agent', element.author === 'agent');` entfernen.

- [x] **Step 2: CSS bereinigen**

Alle Regeln entfernen, die nur das Badge oder die Agent-Ecke am Zettel steuern:
`.el-note.is-agent`, `.el-note.is-agent::before`, `.who`, `.is-agent .who`.
Die allgemeinen `.el-note`-Regeln, Farben und Schatten bleiben.

- [x] **Step 3: Aufräumen prüfen**

Run: `grep -rn "class=\"who\"\|\.who\b\|is-agent" public/app.js public/style.css public/index.html`
Expected: keine Treffer in Notiz-Rendering und Notiz-CSS. (`is-agent` darf in anderen, nicht sichtbaren Zusammenhängen nicht mehr vorkommen.)

- [x] **Step 4: Browser-Prüfung**

Eine Agent-Notiz und eine User-Notiz in Light und Dark ansehen. Erwartet: kein „Agent“, kein Absender unten rechts, keine rote Ecke, gleiche Innenabstände wie bei User-Notizen.

---

### Task 4: Gesamtprüfung

**Files:**
- Test: `test/editor-text.test.mjs`
- Test: `test/md.test.mjs` (neu, Regression für `<br>`)

- [x] **Step 1: Renderer-Regression testen**

`test/md.test.mjs`:
```js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync('public/md.js', 'utf8'), sandbox);
const { render } = sandbox.window.InkMD;

test('einzelne Zeilenumbrüche bleiben in der Ansicht erhalten', () => {
  assert.match(render('Zeile 1\nZeile 2'), /Zeile 1<br>Zeile 2/);
});

test('Leerzeilen trennen Absätze', () => {
  assert.match(render('Absatz 1\n\nAbsatz 2'), /<p>Absatz 1<\/p>\s*<p>Absatz 2<\/p>/);
});
```

- [x] **Step 2: Alle Tests laufen lassen**

Run: `node --test test/`
Expected: alle bisherigen 16 Tests plus die neuen Tests bestehen.

- [x] **Step 3: Syntax prüfen**

Run: `node --check public/app.js && node --check public/editor-text.js && node --check public/md.js`
Expected: keine Ausgabe, Exit 0.

- [x] **Step 4: Live-Prüfung mit temporärem Blatt**

1. Temporäres Blatt mit zwei Notizen anlegen.
2. In Notiz A `Zeile 1`, Enter, `Zeile 2` tippen, auf die Bühne klicken.
3. Notiz B öffnen, wieder schließen, Notiz A prüfen.
4. Seite neu laden, Notiz A prüfen.
5. Eine Agent-Notiz per API anlegen und prüfen, dass kein „Agent“-Text im Zettel steht.
6. Screenshots in Light und Dark.
7. Temporäres Blatt löschen.

- [x] **Step 5: Abschluss**

`node cli.mjs list` zeigen, damit nur die drei echten Blätter übrig sind. Die Test-URL des Nutzers bleibt unverändert.
