# UI Craft Pass Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give inkboard's existing Papierwerkstatt UI a calmer type scale, readable meta text, accurate copy, visible keyboard focus and clean mobile drawers without changing the layout, features or image world.

**Architecture:** One new CSS pass appended to `public/style.css` overrides the earlier passes; two small copy fixes in `public/index.html`; copy and workspace-dot changes in `public/app.js`; ten new observable checks in `docs/research/ui-audit.py` act as the evaluator.

**Tech Stack:** Vanilla HTML/CSS/JS, Node 22, `node:test`, Playwright (Python) for the UI audit.

**Spec:** `docs/superpowers/specs/2026-12-10-ui-craft-pass.md`

## Global Constraints

- Keep the palette, Inter, the hero image and all six drawn objects.
- Keep the section order and every feature; no new dependencies.
- Weights only 400, 500 and 600; no uppercase tracked labels in chrome.
- All new spacing values on the 4px scale where a margin, padding or gap is set.
- `node --test test/` must stay at 34/34; the extended UI audit must score 0.

## Review Focus

- A sighted keyboard user tabs through the lobby and studio: every button,
  card and tool shows a 2px focus ring that is visible on both themes.
- A narrow 390px viewport opens comments and agent drawers: no strip of the
  rail is left behind and no horizontal overflow appears.
- The hero headline and the empty state contain no trailing period after the
  copy change, and the old strings do not survive in a cached DOM path.
- The workspace dot is visible for a named map and dimmed for "Ohne Mappe".
- The typography pass does not break the 34/34 server tests or the 13 existing
  UI checks.

---

### Task 1: CSS craft pass

**Files:**
- Modify: `public/style.css` (append one final pass block)

**Interfaces:**
- Consumes: existing selectors and tokens from `public/style.css`.
- Produces: `--secondary` and `--ease` custom properties, plus the final
  cascade values used by the extended audit.

- [x] **Step 1: Append the craft pass block**

Use the existing final-pass section as the insertion point (after the dark
paper-tile rules at the end of the file). Add the secondary text role, the
easing token, the type/spacing/colour/component overrides from the spec, the
`:focus-visible` ring and the mobile drawer width.

- [x] **Step 2: Verify the cascade**

Run the app and check computed styles: `.hero-title` weight 500, `.board-sub`
11px, `.ws-head .ws-dot` display block, `.assistant-runs-head`
`text-transform: none`.

- [x] **Step 3: Commit**

```bash
git add public/style.css
git commit -m "style: add UI craft pass for type, meta and focus states"
```

(Not executed: the workspace is not a git repository. The files are saved in
place and verified by the audit.)

### Task 2: Copy and workspace marker

**Files:**
- Modify: `public/index.html` (hero headline, empty headline, settings labels,
  placeholders)
- Modify: `public/app.js` (create-modal copy, theme labels, owner strings,
  workspace dot)
- Test: `test/doc.test.mjs` (existing board roundtrip stays unchanged)

**Interfaces:**
- Consumes: `group.color` from `GET /api/workspaces` and existing DOM nodes.
- Produces: `data-color` on `.ws-dot`; user-facing strings in German.

- [x] **Step 1: Update static HTML copy**

Change `Ein Blatt, das wir beide beschreiben.` to
`Ein Blatt, das wir beide beschreiben`, `Fang einfach an.` to
`Fang einfach an`, the settings theme labels to `Hell` / `Dunkel`, the
comment placeholder to `Kommentar schreiben`, and the assistant placeholder
to `Frage an den Agenten`.

- [x] **Step 2: Update generated copy in `app.js`**

Change `Projektname` to `Name`, `Weiß` / `Schwarz` to `Hell` / `Dunkel`,
`Owner` / `Ownership` to `Inhaber`, and remove the ellipsis from the title
and workspace placeholders.

- [x] **Step 3: Show the workspace colour**

When building a `.ws-head`, set `dot.dataset.color = group.color || 'muted'`
and keep the muted opacity rule. Add the CSS attribute mapping in Task 1.

- [x] **Step 4: Run the server tests**

Run: `node --test test/`
Expected: `pass 34`, `fail 0`.

### Task 3: Extend the evaluator

**Files:**
- Modify: `docs/research/ui-audit.py` (16 new checks)

**Interfaces:**
- Consumes: the running app at `http://127.0.0.1:4780`.
- Produces: the same `{"pass": bool, "score": number, "checks": {...}}` JSON.

- [x] **Step 1: Add the checks**

Add checks for: hero/empty headline without a trailing period, no chrome font
weight above 600, meta text at least 11px across studio, agent, activity and
share, no uppercase tracked labels in chrome, hero CTA at least 40px,
workspace dot with its data color, mobile drawers and dialogs at 390px,
disabled button opacity, theme-picker contrast, a visible keyboard focus ring,
and drawer/dialog semantics (`inert`, `aria-hidden`, `role`). Keep the
existing 13 checks.

- [x] **Step 2: Run the audit**

Run: `python3 docs/research/ui-audit.py`
Expected: `"pass": true`, `"score": 0`, all checks true.

### Task 4: Render check and review

**Files:**
- Create: `docs/research/screenshots/craft-*.png` (evidence)
- Modify: `docs/research/2026-12-10-ui-craft-pass.md` (results)

- [x] **Step 1: Capture the states**

Capture lobby 1440, lobby 390, studio light, studio dark, empty state, and
the comments drawer at 390.

- [x] **Step 2: Re-run the whole check**

Run: `node --test test/` and `python3 docs/research/ui-audit.py`.
Expected: 34/34 and score 0.

- [x] **Step 3: Request a code review**

Dispatch a reviewer with the changed files, the spec and the verification
output. Fix Critical and Important findings before reporting.

## Self-Review

- Spec coverage: typography, meta readability, copy, focus, closed-drawer
  and modal semantics, contrast, mobile drawers, workspace marker and motion
  are each mapped to Task 1 or 2; the evaluator in Task 3 makes them
  observable.
- Step scan: each step names the file and the exact string or selector to
  change; verification steps name the command and the expected output.
- Type consistency: `--secondary`, `--ease` and `data-color` are defined once
  and used consistently.
- Review focus: the five risk areas above are each covered by a check in
  Task 3 or by the existing tests.
- Proportion: the plan is shorter than the spec and leaves the CSS body to
  the implementation.
