#!/usr/bin/env python3
"""Evaluate the inkboard UI craft pass with observable checks."""

import json
import sys
import urllib.request
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:4780"

TYPE_WEIGHTS = """() => {
  const selectors = [
    '.wordmark', '.hero-title', '.section-head h2', '.board-title',
    '#board-title', '.modal-head h2', '.drawer-head h2', '.empty-card h2',
    '.ws-head'
  ];
  const bad = [];
  for (const selector of selectors) {
    for (const el of document.querySelectorAll(selector)) {
      const weight = parseFloat(getComputedStyle(el).fontWeight);
      if (weight > 600) bad.push(`${selector}: ${weight}`);
    }
  }
  return bad;
}"""

META_SIZE = """() => {
  const selectors = [
    '.hero-meta', '.board-sub', '.meta-row', '.ws-head', '.lobby-foot',
    '.assistant-model', '.assistant-runs-head', '.run-status',
    '.run-head .c-time', '.run-meta', '.comment-head .c-time',
    '.activity-head .c-time', '.comment-anchor', '.invite-row .invite-meta',
    '.note-tool-count'
  ];
  const bad = [];
  for (const selector of selectors) {
    for (const el of document.querySelectorAll(selector)) {
      if (!el.textContent.trim()) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 11) bad.push(`${selector}: ${size}px`);
    }
  }
  return bad;
}"""

CONTRAST_SEG = """() => {
  const parse = (value) => value.match(/[\\d.]+/g).slice(0, 3).map(Number);
  const lum = ([r, g, b]) => {
    const c = [r, g, b].map((v) => {
      const x = v / 255;
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, b) => {
    const la = lum(a);
    const lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };
  const seg = document.querySelector('#set-theme');
  const button = seg ? [...seg.querySelectorAll('button')].find((b) => !b.classList.contains('active')) : null;
  if (!seg || !button) return true;
  return ratio(parse(getComputedStyle(button).color), parse(getComputedStyle(seg).backgroundColor)) >= 4.5;
}"""

UPPERCASE_CHROME = """() => {
  const roots = ['#lobby', '#topbar', '.drawer', '.modal'];
  const bad = [];
  for (const root of roots) {
    for (const el of document.querySelectorAll(root + ' *')) {
      if (el.offsetParent === null || !el.textContent.trim()) continue;
      if (getComputedStyle(el).textTransform === 'uppercase') {
        bad.push(`${root} ${el.tagName}.${el.className}: ${el.textContent.trim().slice(0, 24)}`);
      }
    }
  }
  return bad.slice(0, 10);
}"""


def api(path, method="GET", payload=None):
    data = None if payload is None else json.dumps(payload).encode()
    req = urllib.request.Request(
        BASE + path,
        data=data,
        headers={"content-type": "application/json"},
        method=method,
    )
    with urllib.request.urlopen(req) as res:
        return json.loads(res.read().decode())


def main():
    created = api("/api/boards", "POST", {"title": "UI Audit", "template": "blank"})
    board_id = created["doc"]["id"]
    checks = {}
    details = {}
    meta_bad = []
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)

            page = browser.new_page(viewport={"width": 1440, "height": 900})
            page.goto(BASE, wait_until="networkidle")
            page.wait_for_timeout(500)
            checks["lobby_hero"] = page.locator(".hero-art img").evaluate(
                "(img) => img.complete && img.naturalWidth > 200"
            )
            checks["lobby_flat_background"] = page.evaluate(
                "getComputedStyle(document.querySelector('#lobby')).backgroundImage === 'none'"
            )
            checks["hero_no_period"] = not page.locator(".hero-title").inner_text().strip().endswith(".")
            checks["hero_cta_tall"] = page.locator(".hero-actions .btn.primary").bounding_box()["height"] >= 40
            checks["type_weights"] = page.evaluate(TYPE_WEIGHTS) == []
            meta_bad.extend(page.evaluate(META_SIZE))
            checks["workspace_dot"] = page.evaluate(
                "() => {"
                " const dots = [...document.querySelectorAll('.ws-head .ws-dot')];"
                " if (!dots.length) return false;"
                " return dots.every((d) => getComputedStyle(d).display !== 'none' && d.getBoundingClientRect().width > 0)"
                " && dots.some((d) => d.dataset.color === 'coral' && getComputedStyle(d).backgroundColor !== 'rgba(0, 0, 0, 0)')"
                " && dots.some((d) => d.dataset.color === 'muted');"
                "}"
            )
            checks["board_meta_single_line"] = page.evaluate(
                "() => [...document.querySelectorAll('.board-sub')].every((el) =>"
                " el.getBoundingClientRect().height < 22 && el.scrollWidth <= el.clientWidth + 1)"
            )
            checks["accessibility_semantics"] = page.evaluate(
                "() => ['settings', 'comments', 'assistant'].every((id) => {"
                " const el = document.getElementById(id);"
                " return el.inert && el.getAttribute('aria-hidden') === 'true'; })"
            )

            page.keyboard.press("Tab")
            focus = page.evaluate(
                "() => { const el = document.activeElement; const cs = getComputedStyle(el);"
                " return { tag: el.tagName, cls: String(el.className), outlineWidth: cs.outlineWidth,"
                " outlineStyle: cs.outlineStyle, text: (el.textContent || '').trim().slice(0, 30) }; }"
            )
            details["focus"] = focus
            checks["focus_ring"] = (
                focus["outlineStyle"] != "none"
                and float(focus["outlineWidth"].replace("px", "")) >= 2
            )

            page.locator("#new-board").click()
            page.wait_for_timeout(300)
            checks["create_mark"] = page.locator(".modal-title-icon").evaluate(
                "(img) => img.complete && img.naturalWidth > 20"
            )
            checks["type_weights"] = checks["type_weights"] and page.evaluate(TYPE_WEIGHTS) == []
            checks["no_uppercase_chrome"] = page.evaluate(UPPERCASE_CHROME) == []
            checks["accessibility_semantics"] = checks["accessibility_semantics"] and page.evaluate(
                "() => { const modal = document.querySelector('.modal');"
                " const active = document.activeElement;"
                " return !!modal && modal.getAttribute('role') === 'dialog'"
                " && modal.getAttribute('aria-modal') === 'true'"
                " && document.getElementById('lobby').inert && modal.contains(active); }"
            )
            page.locator("[data-close]").first.click()
            page.wait_for_timeout(200)

            page.goto(BASE + "/#/b/" + board_id, wait_until="networkidle")
            page.wait_for_timeout(900)
            checks["studio_weights"] = page.evaluate(TYPE_WEIGHTS) == []
            meta_bad.extend(page.evaluate(META_SIZE))
            checks["empty_no_period"] = not page.locator(".empty-card h2").inner_text().strip().endswith(".")
            page.locator("#share-btn").click()
            page.wait_for_timeout(300)
            checks["share_mark"] = page.locator(".modal-title-icon").evaluate(
                "(img) => img.complete && img.naturalWidth > 20"
            )
            page.locator(".modal-foot [data-close]").click()
            page.wait_for_timeout(200)
            page.locator("#export-btn").click()
            page.wait_for_timeout(300)
            checks["export_mark"] = page.locator(".modal-title-icon").evaluate(
                "(img) => img.complete && img.naturalWidth > 20"
            )
            page.locator(".export-modal [data-close]").first.click()
            page.wait_for_timeout(200)
            checks["empty_state_art"] = page.locator(".empty-art img").count() == 3
            checks["empty_state_visible"] = page.locator(".empty-art").is_visible()

            page.locator("#settings-btn").click()
            page.wait_for_timeout(300)
            labels = page.evaluate(
                "() => [...document.querySelectorAll('#set-theme button')].map((b) => b.textContent.trim())"
            )
            details["theme_labels"] = labels
            checks["theme_labels"] = labels == ["Hell", "Dunkel"]
            checks["owner_label"] = page.evaluate(
                "() => [...document.querySelectorAll('#settings .setting > label')]"
                ".some((el) => el.textContent.trim() === 'Inhaber')"
            )
            checks["no_uppercase_chrome"] = checks["no_uppercase_chrome"] and page.evaluate(UPPERCASE_CHROME) == []
            checks["theme_picker_contrast"] = page.evaluate(CONTRAST_SEG)
            checks["accessibility_semantics"] = checks["accessibility_semantics"] and page.evaluate(
                "() => { const drawer = document.getElementById('settings');"
                " const active = document.activeElement;"
                " return !drawer.inert && drawer.getAttribute('aria-hidden') === 'false'"
                " && drawer.contains(active); }"
            )
            page.locator("#close-settings").click()
            page.wait_for_timeout(200)

            page.locator("#comments-btn").click()
            page.wait_for_timeout(300)
            checks["comments_empty_art"] = page.locator(".comment-empty .empty-icon").count() == 1
            page.locator("#close-comments").click()
            page.wait_for_timeout(200)
            page.locator("#analyze").click()
            page.wait_for_timeout(400)
            checks["agent_mark"] = page.locator(".agent-spark").evaluate(
                "(img) => img.complete && img.naturalWidth > 16"
            )
            checks["agent_empty_art"] = page.locator(".assistant-empty-art").count() == 1
            page.locator("#assistant-input").fill("/hilfe")
            page.locator("#assistant-input").press("Enter")
            page.wait_for_timeout(300)
            meta_bad.extend(page.evaluate(META_SIZE))
            page.locator("#close-assistant").click()
            page.wait_for_timeout(200)

            # The empty activity state lives on a board that has never been edited.
            page.goto(BASE + "/#/b/skizzenbrett-1226", wait_until="networkidle")
            page.wait_for_timeout(700)
            page.locator("#comments-btn").click()
            page.wait_for_timeout(300)
            page.locator('#collab-tabs button[data-tab="activity"]').click()
            page.wait_for_timeout(250)
            checks["activity_empty_art"] = page.locator(".activity-list .empty-icon").count() == 1
            page.locator("#close-comments").click()
            page.wait_for_timeout(200)

            # Populated activity and an active invitation for the small-print checks.
            page.goto(BASE + "/#/b/launch-plan-eb14", wait_until="networkidle")
            page.wait_for_timeout(700)
            page.locator("#comments-btn").click()
            page.wait_for_timeout(300)
            page.locator('#collab-tabs button[data-tab="activity"]').click()
            page.wait_for_timeout(250)
            meta_bad.extend(page.evaluate(META_SIZE))
            page.locator("#close-comments").click()
            page.wait_for_timeout(200)
            page.locator("#share-btn").click()
            page.wait_for_timeout(300)
            meta_bad.extend(page.evaluate(META_SIZE))
            page.locator(".modal-foot [data-close]").click()
            page.wait_for_timeout(200)
            page.locator("#settings-btn").click()
            page.wait_for_timeout(300)
            checks["theme_picker_contrast"] = checks["theme_picker_contrast"] and page.evaluate(CONTRAST_SEG)
            page.locator("#close-settings").click()
            page.wait_for_timeout(200)

            # Comment timestamps, anchors and note counts live on this board.
            page.goto(BASE + "/#/b/willkommen-b441", wait_until="networkidle")
            page.wait_for_timeout(700)
            page.locator("#comments-btn").click()
            page.wait_for_timeout(300)
            meta_bad.extend(page.evaluate(META_SIZE))
            page.locator("#close-comments").click()
            page.wait_for_timeout(200)

            mobile = browser.new_page(viewport={"width": 390, "height": 844})
            mobile.goto(BASE, wait_until="networkidle")
            mobile.wait_for_timeout(500)
            checks["mobile_no_overflow"] = mobile.evaluate(
                "document.documentElement.scrollWidth <= window.innerWidth"
            )
            mobile.locator("#new-board").click()
            mobile.wait_for_timeout(400)
            checks["mobile_modal_no_overflow"] = mobile.evaluate(
                "() => { const modal = document.querySelector('.modal');"
                " if (!modal) return false; const box = modal.getBoundingClientRect();"
                " const chips = [...modal.querySelectorAll('.tool-chip')];"
                " return modal.scrollWidth <= modal.clientWidth + 1"
                " && chips.every((chip) => chip.getBoundingClientRect().right <= box.right + 1); }"
            )
            mobile.locator("[data-close]").first.click()
            mobile.wait_for_timeout(200)
            mobile.goto(BASE + "/#/b/" + board_id, wait_until="networkidle")
            mobile.wait_for_timeout(900)
            checks["mobile_compact_header"] = mobile.evaluate(
                "getComputedStyle(document.querySelector('#owner-chip')).display === 'none'"
                " && [...document.querySelectorAll('#topbar .topbar-right > *')]"
                ".every(el => el.getBoundingClientRect().right <= window.innerWidth + 1)"
            )
            mobile.locator("#share-btn").click()
            mobile.wait_for_timeout(400)
            checks["mobile_modal_no_overflow"] = checks["mobile_modal_no_overflow"] and mobile.evaluate(
                "() => { const modal = document.querySelector('.modal');"
                " if (!modal) return false; const box = modal.getBoundingClientRect();"
                " const fields = [...modal.querySelectorAll('.select-input, .title-input')];"
                " return modal.scrollWidth <= modal.clientWidth + 1"
                " && fields.every((el) => el.getBoundingClientRect().right <= box.right + 1); }"
            )
            mobile.locator(".modal-foot [data-close]").click()
            mobile.wait_for_timeout(200)

            drawer_boxes = {}
            mobile.locator("#settings-btn").click()
            mobile.wait_for_timeout(350)
            drawer_boxes["settings"] = mobile.locator("#settings").bounding_box()
            mobile.locator("#close-settings").click()
            mobile.wait_for_timeout(200)
            mobile.locator("#analyze").click()
            mobile.wait_for_timeout(350)
            drawer_boxes["assistant"] = mobile.locator("#assistant").bounding_box()
            mobile.locator("#close-assistant").click()
            mobile.wait_for_timeout(200)
            mobile.locator("#comments-btn").click()
            mobile.wait_for_timeout(350)
            drawer_boxes["comments"] = mobile.locator("#comments").bounding_box()
            details["mobile_drawers"] = drawer_boxes
            checks["mobile_drawer_full"] = all(
                box is not None and box["x"] <= 1 and box["width"] >= 389
                for box in drawer_boxes.values()
            )
            browser.close()
    finally:
        api("/api/boards/" + board_id, "DELETE")

    checks["meta_size"] = meta_bad == []
    details["meta_size_bad"] = meta_bad[:20]
    score = sum(1 for value in checks.values() if not value)
    result = {
        "pass": score == 0,
        "score": score,
        "checks": checks,
        "details": details,
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if score == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
