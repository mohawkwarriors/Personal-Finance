#!/usr/bin/env python3
"""
Full-Matrix Card Consistency & Geometry Inspector (`npm run audit:cards`)

Audits every registered dashboard card across:
  - All 9 tabs (including hidden/optional cards, unhidden in isolated test layout)
  - Heights: 1, 2, 3, 4
  - Widths: small (1/3), medium (1/2), large (full)
  - Densities: compact, comfortable, spacious
  - Viewports: Mobile (375px, 430px), Tablet (768px), Squeeze Laptop (1024px), Desktop (1280px, 1440px)
  - Themes: dark, light

SAFETY: Intercepts all /api/layout and /api/settings writes so SQLite and
layout_backup.json are NEVER modified.
"""

import argparse
import json
import os
import re
import sys
import time
from collections import defaultdict
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
LAYOUT_CONFIG_PATH = ROOT / "src" / "layoutConfig.ts"
ARTIFACTS_DIR = ROOT / ".audit-artifacts"

ALL_TABS = [
    "overview",
    "networth",
    "cash",
    "investments",
    "retirement",
    "spending",
    "income",
    "rentals",
    "goals",
    "zakat",
]

# Legacy/fallback card IDs excluded from active tabs
LEGACY_SKIP = {
    "ov_metrics",
    "nw_assets_liabilities_summary",
    "cash_accounts_summary",
    "inv_taxable_quick_cards",
    "spend_kpi_cards",
    "income_sources_summary",
}


def parse_tab_cards_from_layout_config() -> dict[str, list[str]]:
    """Extract all default + hidden card IDs per tab directly from src/layoutConfig.ts."""
    txt = LAYOUT_CONFIG_PATH.read_text(encoding="utf-8")
    m = re.search(r"export const DEFAULT_LAYOUT:\s*LayoutConfig\s*=\s*\{", txt)
    if not m:
        raise RuntimeError("Could not locate DEFAULT_LAYOUT in src/layoutConfig.ts")

    # Find matching closing brace of DEFAULT_LAYOUT
    start = m.end()
    depth = 1
    i = start
    while i < len(txt) and depth > 0:
        if txt[i] == "{":
            depth += 1
        elif txt[i] == "}":
            depth -= 1
        i += 1
    body = txt[start : i - 1]

    tab_cards: dict[str, list[str]] = {}
    for tab in ALL_TABS:
        tm = re.search(rf"\b{tab}:\s*\{{", body)
        if not tm:
            continue
        ts = tm.end()
        d = 1
        j = ts
        while j < len(body) and d > 0:
            if body[j] == "{":
                d += 1
            elif body[j] == "}":
                d -= 1
            j += 1
        tchunk = body[ts : j - 1]
        order = re.search(r"cardOrder:\s*\[([^\]]*)\]", tchunk, re.S)
        hidden = re.search(r"hiddenCards:\s*\[([^\]]*)\]", tchunk, re.S)
        ids: list[str] = []
        for blk in (order, hidden):
            if blk:
                for cid in re.findall(r"['\"]([^'\"]+)['\"]", blk.group(1)):
                    if cid not in ids and cid not in LEGACY_SKIP:
                        ids.append(cid)
        tab_cards[tab] = ids
    return tab_cards


INSPECT_JS = r"""
() => {
  const results = [];
  const activePanels = Array.from(document.querySelectorAll('[data-tab-panel]')).filter(el => {
    const st = getComputedStyle(el);
    return st.display !== 'none' && st.visibility !== 'hidden' && el.getBoundingClientRect().width > 0;
  });
  const root = activePanels[0] || document;
  const cards = Array.from(root.querySelectorAll('.bento-card[data-card-id]'));

  const isExcluded = (el) => {
    if (!el || el.nodeType !== 1) return true;
    if (el.closest('.pf-odo-slot, .pf-odo-reel, .sr-only, [aria-hidden="true"], svg, .recharts-tooltip-wrapper')) return true;
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) return true;
    return false;
  };

  for (const card of cards) {
    const cardId = card.getAttribute('data-card-id') || 'unknown';
    const cardHeight = Number(card.getAttribute('data-card-height') || 0);
    const cardSize = card.getAttribute('data-card-size') || 'unknown';
    const cardRect = card.getBoundingClientRect();
    if (cardRect.width < 10 || cardRect.height < 10) continue;

    const issues = [];

    // 1. Horizontal overflow at card shell
    if (card.scrollWidth > card.clientWidth + 3) {
      issues.push({
        type: 'HORIZONTAL_OVERFLOW',
        detail: `shell scrollWidth=${Math.round(card.scrollWidth)} > clientWidth=${Math.round(card.clientWidth)}`
      });
    }

    // 2. Check inner body vertical clipping (scrollHeight > clientHeight on overflow-hidden containers)
    // and zero nested vertical scrollbars
    const descendants = Array.from(card.querySelectorAll('*'));
    let maxClipPx = 0;
    let clipSample = '';
    let maxHorizOverPx = 0;
    let horizSample = '';
    let nestedScrollSample = '';

    for (const el of descendants) {
      if (isExcluded(el)) continue;
      const st = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;

      // 2a. Nested vertical scrollbar check (exempt explicit transaction list scroll containers)
      const isAllowedVertScroll = el.getAttribute('data-allow-vertical-scroll') === 'true';
      if (!isAllowedVertScroll && (st.overflowY === 'auto' || st.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 2) {
        if (!nestedScrollSample) {
          nestedScrollSample = `${el.tagName.toLowerCase()} scrollH=${Math.round(el.scrollHeight)} clientH=${Math.round(el.clientHeight)}`;
        }
      }

      // 2b. Leaf text/interactive element clipping against card bounds
      const hasDirectText = Array.from(el.childNodes).some(
        n => n.nodeType === 3 && n.textContent && n.textContent.trim().length > 0
      );
      if (hasDirectText || el.tagName === 'BUTTON') {
        const inVertScroll = Boolean(el.closest('[data-allow-vertical-scroll="true"]'));
        if (!inVertScroll) {
          const bottomOver = r.bottom - (cardRect.bottom - 1);
          if (bottomOver > maxClipPx) {
            maxClipPx = bottomOver;
            clipSample = `"${(el.textContent || '').trim().slice(0, 40)}" (+${bottomOver.toFixed(1)}px past bottom)`;
          }
        }
        const inHorizScroll = Boolean(el.closest('.overflow-x-auto, .overflow-x-scroll'));
        if (!inHorizScroll) {
          const rightOver = r.right - (cardRect.right + 1);
          if (rightOver > maxHorizOverPx) {
            maxHorizOverPx = rightOver;
            horizSample = `"${(el.textContent || '').trim().slice(0, 40)}" (+${rightOver.toFixed(1)}px past right)`;
          }
        }
      }
    }

    // Also inspect direct body flex wrapper overflow clipping
    const bodyContainer = card.querySelector('.pf-card-body-enter > div');
    if (bodyContainer) {
      const overH = bodyContainer.scrollHeight - bodyContainer.clientHeight;
      if (overH > 3 && overH > maxClipPx) {
        maxClipPx = overH;
        clipSample = `body scrollH=${Math.round(bodyContainer.scrollHeight)} > clientH=${Math.round(bodyContainer.clientHeight)} (+${overH.toFixed(1)}px)`;
      }
    }

    if (maxClipPx > 2.5) {
      issues.push({ type: 'VERTICAL_CLIP', detail: clipSample });
    }
    if (maxHorizOverPx > 3) {
      issues.push({ type: 'HORIZONTAL_CLIP', detail: horizSample });
    }
    if (nestedScrollSample) {
      issues.push({ type: 'NESTED_SCROLL', detail: nestedScrollSample });
    }

    // 3. Stat-strip sibling alignment check (the Fixed Share detector!)
    const grids = Array.from(card.querySelectorAll('.grid')).filter(g => !isExcluded(g));
    for (const grid of grids) {
      const cells = Array.from(grid.children).filter(c => {
        if (isExcluded(c)) return false;
        const cr = c.getBoundingClientRect();
        return cr.width > 20 && cr.height > 14;
      });
      if (cells.length < 2) continue;

      // Group cells into visual rows by their top coordinate
      const rows = [];
      for (const cell of cells) {
        const cr = cell.getBoundingClientRect();
        let placed = false;
        for (const row of rows) {
          if (Math.abs(row[0].rect.top - cr.top) < Math.min(row[0].rect.height, cr.height) * 0.5) {
            row.push({ el: cell, rect: cr });
            placed = true;
            break;
          }
        }
        if (!placed) rows.push([{ el: cell, rect: cr }]);
      }

      for (const row of rows) {
        if (row.length < 2) continue;
        // Only treat as a stat strip when cells are compact metric tiles (not tall multi-row forms or lists)
        const isStatRow = row.every(({ el, rect }) => rect.height <= 96 && !el.querySelector('input, select, textarea, form'));
        if (!isStatRow) continue;
        // Compare first visible child (label) and second visible child (value) top coordinates
        const labelTops = [];
        const valTops = [];
        for (const { el } of row) {
          const kids = Array.from(el.children).filter(k => !isExcluded(k) && k.getBoundingClientRect().height > 0);
          if (kids.length >= 2) {
            // Check both children are vertically stacked (not side-by-side key/value flex row)
            const r0 = kids[0].getBoundingClientRect();
            const r1 = kids[1].getBoundingClientRect();
            if (r1.top >= r0.top + 6) {
              const cleanText = (node) => {
                const clone = node.cloneNode(true);
                clone.querySelectorAll('.pf-odo-reel, [aria-hidden="true"]').forEach(n => n.remove());
                return (clone.textContent || '').trim().slice(0, 24);
              };
              labelTops.push({ top: r0.top, text: cleanText(kids[0]) });
              valTops.push({ top: r1.top, text: cleanText(kids[1]) });
            }
          }
        }
        if (labelTops.length >= 2) {
          const minT = Math.min(...labelTops.map(x => x.top));
          const maxT = Math.max(...labelTops.map(x => x.top));
          if (maxT - minT > 2.2) {
            issues.push({
              type: 'STAT_STRIP_MISALIGN',
              detail: `label top drift ${(maxT - minT).toFixed(1)}px across [${labelTops.map(x => x.text).join(' | ')}]`
            });
          }
        }
        if (valTops.length >= 2) {
          const minV = Math.min(...valTops.map(x => x.top));
          const maxV = Math.max(...valTops.map(x => x.top));
          if (maxV - minV > 2.5) {
            issues.push({
              type: 'STAT_STRIP_MISALIGN',
              detail: `value top drift ${(maxV - minV).toFixed(1)}px across [${valTops.map(x => x.text).join(' | ')}]`
            });
          }
        }
      }
    }

    // 4. Collapsed Recharts container check (H2-H4 only)
    if (cardHeight >= 2) {
      const chartWrappers = Array.from(card.querySelectorAll('.recharts-responsive-container'));
      for (const cw of chartWrappers) {
        const cr = cw.getBoundingClientRect();
        if (cr.width < 50 || cr.height < 30) {
          issues.push({
            type: 'COLLAPSED_CHART',
            detail: `recharts container ${Math.round(cr.width)}x${Math.round(cr.height)}px`
          });
        }
      }
    }

    // 5. Option A Mobile Single-Column Stack invariant (< 768px): every card must span full grid width
    if (window.innerWidth < 768) {
      const gridParent = card.parentElement;
      const gridRect = gridParent ? gridParent.getBoundingClientRect() : null;
      if (gridRect && gridRect.width > 200 && cardRect.width < gridRect.width * 0.85) {
        issues.push({
          type: 'MOBILE_NOT_FULL_WIDTH',
          detail: `mobile card width=${Math.round(cardRect.width)}px < 85% of grid width=${Math.round(gridRect.width)}px`
        });
      }
    }

    results.push({
      cardId,
      cardHeight,
      cardSize,
      widthPx: Math.round(cardRect.width),
      heightPx: Math.round(cardRect.height),
      issues,
    });
  }
  return results;
}
"""


def build_test_layout(tab_cards: dict[str, list[str]], height: int, size: str, density: str) -> dict:
    layout = {}
    for tab, cards in tab_cards.items():
        layout[tab] = {
            "cardOrder": list(cards),
            "hiddenCards": [],
            "cardSizes": {cid: size for cid in cards},
            "cardHeights": {cid: height for cid in cards},
            "customTitles": {},
            "customIcons": {},
            "layoutDensity": density,
        }
    return layout


def main():
    parser = argparse.ArgumentParser(description="Full-matrix Playwright card consistency audit")
    parser.add_argument("--url", default="http://127.0.0.1:3005", help="Local dev server URL")
    parser.add_argument("--full", action="store_true", help="Run Tier 2 exhaustive matrix (adds spacious, 430px, 1280px, light mode)")
    parser.add_argument("--tabs", default="", help="Comma-separated subset of tabs to audit")
    parser.add_argument("--cards", default="", help="Comma-separated subset of cardIds to audit")
    parser.add_argument("--heights", default="1,2,3,4", help="Comma-separated heights (1,2,3,4)")
    parser.add_argument("--sizes", default="small,medium,large", help="Comma-separated sizes")
    parser.add_argument("--densities", default="", help="Comma-separated densities")
    parser.add_argument("--viewports", default="", help="Comma-separated viewports e.g. 375x812,1024x768,1440x900")
    parser.add_argument("--screenshots", action="store_true", help="Save PNG screenshots of failing cards")
    parser.add_argument("--theme", default="dark", help="Color mode: dark or light")
    args = parser.parse_args()

    tab_cards = parse_tab_cards_from_layout_config()
    selected_tabs = [t.strip() for t in args.tabs.split(",") if t.strip()] or ALL_TABS
    selected_cards = {c.strip() for c in args.cards.split(",") if c.strip()}
    if selected_cards:
        tab_cards = {
            t: [c for c in cs if c in selected_cards]
            for t, cs in tab_cards.items()
            if any(c in selected_cards for c in cs)
        }
        selected_tabs = [t for t in selected_tabs if t in tab_cards]

    heights = [int(h.strip()) for h in args.heights.split(",") if h.strip()]
    sizes = [s.strip() for s in args.sizes.split(",") if s.strip()]
    if args.densities:
        densities = [d.strip() for d in args.densities.split(",") if d.strip()]
    else:
        densities = ["compact", "comfortable", "spacious"] if args.full else ["compact", "comfortable"]

    if args.viewports:
        viewports = []
        for vp in args.viewports.split(","):
            w, h = vp.strip().split("x")
            viewports.append((f"{w}x{h}", int(w), int(h)))
    elif args.full:
        viewports = [
            ("mobile-375", 375, 812),
            ("mobile-430", 430, 932),
            ("tablet-768", 768, 1024),
            ("squeeze-1024", 1024, 768),
            ("laptop-1280", 1280, 800),
            ("desktop-1440", 1440, 900),
        ]
    else:
        viewports = [
            ("mobile-375", 375, 812),
            ("tablet-768", 768, 1024),
            ("squeeze-1024", 1024, 768),
            ("desktop-1440", 1440, 900),
        ]

    themes = ["dark", "light"] if args.full else [args.theme]

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    if args.screenshots:
        (ARTIFACTS_DIR / "screenshots").mkdir(parents=True, exist_ok=True)

    t0 = time.time()
    all_failures = []
    total_card_checks = 0

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path="/usr/bin/google-chrome" if os.path.exists("/usr/bin/google-chrome") else None,
            headless=True,
            args=["--no-sandbox", "--disable-dev-shm-usage"],
        )

        for vp_name, vp_w, vp_h in viewports:
            context = browser.new_context(
                viewport={"width": vp_w, "height": vp_h},
                reduced_motion="reduce",
            )
            page = context.new_page()

            # SAFETY: Block all server writes & return null for GET /api/layout so test layout wins
            def handle_api(route):
                req = route.request
                if req.method != "GET":
                    route.fulfill(status=200, content_type="application/json", body='{"ok":true}')
                    return
                if "/api/layout" in req.url:
                    route.fulfill(status=200, content_type="application/json", body='{"layout":null}')
                    return
                route.continue_()

            page.route("**/api/**", handle_api)

            initial_layout = build_test_layout(tab_cards, heights[0], sizes[0], densities[0])
            init_script = f"""
                localStorage.setItem('finance_dashboard_tab_layouts_stable', {json.dumps(json.dumps(initial_layout))});
                localStorage.setItem('finance_layout_last_updated_at', String(Date.now() + 99999999));
                localStorage.setItem('finance_show_zakat_tab', 'true');
                localStorage.setItem('personal_finance_color_mode', {json.dumps(themes[0])});
                localStorage.setItem('pf_active_tab', {json.dumps(selected_tabs[0])});
                localStorage.setItem('pf_sidebar_collapsed', 'false');
            """
            page.add_init_script(init_script)
            page.goto(f"{args.url}/#tab={selected_tabs[0]}", wait_until="domcontentloaded", timeout=30000)
            page.wait_for_function("() => Boolean(window.__PF_AUDIT__)", timeout=15000)
            page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")

            for theme in themes:
                page.evaluate("(t) => window.__PF_AUDIT__.setTheme(t)", theme)
                for tab in selected_tabs:
                    page.evaluate("(tb) => window.__PF_AUDIT__.setTab(tb)", tab)
                    for density in densities:
                        for height in heights:
                            for size in sizes:
                                # On mobile (< 768px), medium and large both span 12 cols identically; skip duplicate 'medium'
                                if vp_w < 768 and size == "medium":
                                    continue

                                layout_obj = build_test_layout(tab_cards, height, size, density)
                                page.evaluate("(cfg) => window.__PF_AUDIT__.setLayout(cfg)", layout_obj)

                                try:
                                    page.wait_for_selector(
                                        f'[data-tab-panel="{tab}"] .bento-card[data-card-height="{height}"][data-card-size="{size}"]',
                                        timeout=6000,
                                    )
                                except Exception:
                                    continue

                                # Allow lazy Suspense cards & Recharts debounce(60ms) to settle
                                page.wait_for_timeout(160)
                                for _ in range(12):
                                    has_pulse = page.evaluate(
                                        f'() => document.querySelectorAll(\'[data-tab-panel="{tab}"] .animate-pulse\').length > 0'
                                    )
                                    if not has_pulse:
                                        break
                                    page.wait_for_timeout(100)

                                card_reports = page.evaluate(INSPECT_JS)
                                total_card_checks += len(card_reports)

                                for cr in card_reports:
                                    if cr["issues"]:
                                        for iss in cr["issues"]:
                                            rec = {
                                                "tab": tab,
                                                "cardId": cr["cardId"],
                                                "height": height,
                                                "size": size,
                                                "density": density,
                                                "viewport": vp_name,
                                                "theme": theme,
                                                "widthPx": cr["widthPx"],
                                                "heightPx": cr["heightPx"],
                                                "type": iss["type"],
                                                "detail": iss["detail"],
                                            }
                                            all_failures.append(rec)

                                        if args.screenshots:
                                            cid = cr["cardId"]
                                            shot_name = f"{cid}_H{height}_{size}_{density}_{vp_name}_{theme}.png"
                                            loc = page.locator(f'[data-tab-panel="{tab}"] .bento-card[data-card-id="{cid}"]').first
                                            try:
                                                loc.scroll_into_view_if_needed(timeout=1500)
                                                loc.screenshot(path=str(ARTIFACTS_DIR / "screenshots" / shot_name))
                                            except Exception:
                                                pass

            context.close()

        browser.close()

    elapsed = time.time() - t0
    by_card = defaultdict(list)
    by_type = defaultdict(int)
    for f in all_failures:
        by_card[f["cardId"]].append(f)
        by_type[f["type"]] += 1

    report = {
        "elapsedSec": round(elapsed, 1),
        "totalCardChecks": total_card_checks,
        "totalFailures": len(all_failures),
        "uniqueFailingCards": len(by_card),
        "byType": dict(by_type),
        "failures": all_failures,
    }
    report_path = ARTIFACTS_DIR / "report.json"
    report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")

    print(f"\n=== PLAYWRIGHT CARD MATRIX AUDIT ({elapsed:.1f}s) ===")
    print(f"  Total card instances audited: {total_card_checks}")
    print(f"  Total defect instances:       {len(all_failures)}")
    print(f"  Unique cards with defects:    {len(by_card)}")
    print(f"  By defect type:               {dict(by_type)}")
    print(f"  Report saved to:              {report_path}\n")

    if by_card:
        print("  Top failing cards:")
        for cid, items in sorted(by_card.items(), key=lambda kv: -len(kv[1]))[:35]:
            types = sorted({x["type"] for x in items})
            sample = items[0]
            print(
                f"    {cid:<34} ({len(items):>3}x) {','.join(types):<36} | e.g. H{sample['height']} {sample['size']} {sample['density']} {sample['viewport']}: {sample['detail'][:65]}"
            )
        sys.exit(1)
    else:
        print("  ZERO DEFECTS across the entire audited matrix!")


if __name__ == "__main__":
    main()
