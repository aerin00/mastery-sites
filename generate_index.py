#!/usr/bin/env python3
"""
Scans the current directory for sites and generates a root index.html:
a left-rail + responsive paginated grid with client-side filtering.

The output is ONE self-contained static HTML file: inline <style>, one small
inline <script>, no build step, no dependencies, no network requests except
the Google Fonts stylesheet, and no localStorage / cookies / analytics.
Filter state lives in memory and is mirrored in the URL hash
(#cat=hermes&tag=runbook&q=flow&page=2), so a view survives reload and
Back and can be linked to. Unknown hash values fall back to defaults.

Metadata: single source of truth
--------------------------------
Each page may carry an HTML comment block of front-matter near the top of
its own index.html:

    <!-- index:
    description: One-line description shown under the title.
    tags: runbook, mastery
    pinned: true
    ingested: 2026-09-10T16:27:00-07:00
    -->

The generator degrades gracefully when a field is missing: description "",
tags [], pinned false, ingestion unknown (no description line, no tag chips,
no TAGS rail section). lint() is stricter: it wants a description and an
ingested date on every site, and the test suite runs it. Titles come from
each page's <title> element; the prettified folder name is the fallback.

Order
-----
Sites keep this generator's historical order (natural sort by folder name,
categories in first-appearance order). When PINNED_FIRST is true, pinned
sites additionally float to the top of the list (stable within each group).
Recent Sites instead sorts by the persisted ingestion timestamp, newest first,
with unknown dates last and site path breaking ties. No Git or filesystem
timestamps are consulted during generation.

Determinism: identical inputs on the same calendar day produce
byte-identical HTML.

Usage:
    python generate_index.py            # write index.html into --root
    python generate_index.py --root DIR
    python generate_index.py --dry-run  # print HTML instead of writing
    python generate_index.py --strict   # exit non-zero if a site fails lint()
    python generate_index.py --no-lint  # skip lint()
    (--titles is accepted for backward compatibility; titles are always read.)
"""
import argparse
import html as html_mod
import json
import re
import sys
from collections import OrderedDict
from datetime import date, datetime, timezone
from pathlib import Path

SKIP_DIRS = {".git", ".github", "node_modules", "__pycache__", ".venv", "venv", "inbox"}

# Flip to False to list sites in plain generator order (pinned not first).
PINNED_FIRST = True
PAGE_SIZE = 10

PAGE_TITLE = "Reference Sites"

# Category dot colors; any unknown folder uses DOT_FALLBACK.
CATEGORY_DOTS = {
    "hermes": "#5b9dff",
    "shared": "#63c7a6",
    "claude": "#d98a5b",
    "codex": "#a78bfa",
    "sharepoint": "#dfae5c",
    "astrology": "#c084fc",
    "trading": "#4ade80",
    "oracle": "#f472b6",
    "grok": "#94a3b8",
    "watchlist": "#fb923c",
    "health": "#f87171",
    "juas": "#22d3ee",
    "finance": "#facc15",
    "ai": "#38bdf8",
    "growth": "#a3e635",
}
DOT_FALLBACK = "#6c737f"
DOT_ALL = "#6c737f"
DOT_PINNED = "#dfae5c"

# Nav ids the index script uses for its built-in views. A category folder
# with one of these names would hijack that view, so lint flags it.
RESERVED_NAV_IDS = {"all", "recent", "pinned"}

# One-line blurb shown under the heading for each nav target. Unknown
# categories get "" and the blurb line is hidden.
ALL_SITES_BLURB = "All reference sites across every category, pinned first."
RECENT_SITES_BLURB = "Most recently ingested first, regardless of pins. Dates are first-ingest dates, not last edits."
PINNED_BLURB = "The sites kept at the top of the list."
CATEGORY_BLURBS = {
    "hermes": "Hermes Agent runbooks and references: bot mode, handoffs, flightpath.",
    "shared": "Cross-tool references: rosters, vault circuits, working agreements.",
    "claude": "Claude Code references and control workflows.",
    "codex": "OpenAI Codex mastery guides and vault circuits.",
    "sharepoint": "SharePoint / Microsoft 365 builds: hubs, flows, briefings.",
    "astrology": "Natal and financial astrology: runbooks, drills, frameworks.",
    "trading": "Trading indicators and TradingView field guides.",
    "oracle": "Oracle practice and field school.",
    "grok": "Grok bot structure and coordination guides.",
    "watchlist": "Live watchlists refreshed by scheduled jobs.",
    "health": "Personal health protocols and device routines.",
    "juas": "JUAS process maps and draw sheets.",
    "finance": "Personal finance playbooks: accounts, taxes, investing, planning.",
    "ai": "AI research, forecasts, and prompt libraries.",
    "growth": "Personal growth: annual plans, learning methods, habits.",
}

FRONT_MATTER_RE = re.compile(r"<!--\s*index:\s*(.*?)-->", re.DOTALL | re.IGNORECASE)
FRONT_MATTER_WINDOW = 8000  # only look for front-matter in the first N chars
TITLE_RE = re.compile(r"<title[^>]*>(.*?)</title>", re.IGNORECASE | re.DOTALL)

FONTS_URL = (
    "https://fonts.googleapis.com/css2?"
    "family=IBM+Plex+Mono:wght@400;500"
    "&family=IBM+Plex+Sans:wght@400;500;600"
    "&display=swap"
)


def esc(s: str) -> str:
    return html_mod.escape(str(s), quote=True)


def natural_sort_key(name: str):
    return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", name)]


def prettify(name: str) -> str:
    return name.replace("_", " ").replace("-", " ").title()


def parse_front_matter(text: str) -> dict:
    """Parse the optional <!-- index: ... --> block. Degrades to defaults."""
    meta = {"description": "", "tags": [], "pinned": False, "ingested": ""}
    m = FRONT_MATTER_RE.search(text[:FRONT_MATTER_WINDOW])
    if not m:
        return meta
    for line in m.group(1).splitlines():
        line = line.strip()
        if line.startswith("description:"):
            meta["description"] = line.split(":", 1)[1].strip()
        elif line.startswith("tags:"):
            raw = line.split(":", 1)[1]
            meta["tags"] = [t.strip() for t in raw.split(",") if t.strip()]
        elif line.startswith("pinned:"):
            meta["pinned"] = line.split(":", 1)[1].strip().lower() in {
                "true", "yes", "1", "on",
            }
        elif line.startswith("ingested:"):
            meta["ingested"] = line.split(":", 1)[1].strip()
    return meta


def make_entry(category, slug: str, html_path: Path) -> dict:
    try:
        text = html_path.read_text(encoding="utf-8", errors="ignore")
    except OSError:
        text = ""
    tm = TITLE_RE.search(text)
    title = html_mod.unescape(tm.group(1).strip()) if tm else prettify(slug)
    meta = parse_front_matter(text)
    ingested_date, ingested_sort = ingestion_date(meta["ingested"])
    if category:
        path_disp = f"/{category}/{slug}/"
        href = f"{category}/{slug}/index.html"
    else:
        path_disp = f"/{slug}/"
        href = f"{slug}/index.html"
    return {
        "category": category or "Sites",
        "title": title,
        "path": path_disp,
        "description": meta["description"],
        "tags": meta["tags"],
        "pinned": meta["pinned"],
        "ingested_date": ingested_date,
        "ingested_sort": ingested_sort,
        "slug": slug,
        "href": href,
    }


def ingestion_date(value: str) -> tuple[str, str]:
    """Keep the source's calendar date; normalize chronology to UTC."""
    if not value:
        return "", ""
    if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}(?:T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:Z|[+-][0-9]{2}:[0-9]{2}))?", value):
        raise ValueError("ingested must be YYYY-MM-DD or an ISO timestamp with timezone")
    timestamp = datetime.fromisoformat(value)
    if timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=timezone.utc)
    return timestamp.date().isoformat(), timestamp.astimezone(timezone.utc).isoformat()


HOMEBAR_ID = "ms-homebar"
# The bar must open the body (comments and whitespace may come first).
HOMEBAR_FIRST_RE = re.compile(
    r"<body\b[^>]*>(?:\s|<!--.*?-->)*<[a-zA-Z][^>]*\bid=[\"\']" + HOMEBAR_ID + r"[\"\']",
    re.IGNORECASE | re.DOTALL)
CATEGORY_NAME_RE = re.compile(r"[a-z0-9]+")
SLUG_NAME_RE = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
# Page CSS for a bare `nav` also hits the bar. It once stretched the bar over the whole
# screen and once hid it, so the bar's own rule must undo it (import_site.HOMEBAR does).
STYLE_RE = re.compile(r"<style\b[^>]*>(.*?)</style>", re.IGNORECASE | re.DOTALL)
BARE_NAV_RE = re.compile(r"(?:^|[\s,;{}>/])nav\s*(?:,[^{}]*)?\{")
HOMEBAR_RULE_RE = re.compile(r"#" + HOMEBAR_ID + r"\s*\{([^}]*)\}")
HOMEBAR_RESETS = ("height:auto", "max-height:none", "overflow:visible", "margin:0", "transition:none")


def lint(root: Path, entries: list) -> list[str]:
    """Return human-readable warnings for sites missing required metadata.

    Checks: front-matter description, ingested date, the All-sites bar as
    the first child of <body> and safe from the page's own nav CSS,
    lowercase folder names, nesting depth, and a known category (one with a
    dot colour and a blurb, and not named after a built-in nav view). Never
    raises; main() decides whether warnings are fatal (--strict)."""
    problems = []
    for e in entries:
        text = (root / e["href"]).read_text(encoding="utf-8", errors="ignore")
        where = e["path"]
        if not e["description"]:
            problems.append(f"{where}: no description in <!-- index: --> block")
        if not e["ingested_date"]:
            problems.append(f"{where}: no ingested date")
        if HOMEBAR_ID not in text:
            problems.append(f"{where}: missing All-sites bar (#{HOMEBAR_ID})")
        elif not HOMEBAR_FIRST_RE.search(text):
            problems.append(f"{where}: All-sites bar (#{HOMEBAR_ID}) is not the first child of <body>")
        css = "\n".join(STYLE_RE.findall(text))
        rules = " ".join(HOMEBAR_RULE_RE.findall(css))
        if HOMEBAR_ID in text and BARE_NAV_RE.search(css) and any(r not in rules for r in HOMEBAR_RESETS):
            problems.append(f"{where}: the page's CSS for `nav` also styles the All-sites bar; "
                            "copy the bar and its style from HOMEBAR in import_site.py")
        for kind, name, pattern in (("category", e["category"], CATEGORY_NAME_RE),
                                    ("site folder", e["slug"], SLUG_NAME_RE)):
            if name != "Sites" and not pattern.fullmatch(name):
                problems.append(f"{where}: {kind} '{name}' must be lowercase"
                                + (" letters and digits only" if kind == "category" else "-hyphenated"))
        if e["category"] != "Sites" and e["category"] not in CATEGORY_DOTS:
            problems.append(f"{where}: category '{e['category']}' has no CATEGORY_DOTS entry")
        if e["category"] != "Sites" and e["category"] not in CATEGORY_BLURBS:
            problems.append(f"{where}: category '{e['category']}' has no CATEGORY_BLURBS entry")
        if e["category"] in RESERVED_NAV_IDS:
            problems.append(f"{where}: category '{e['category']}' collides with a built-in nav view; rename the folder")
    for deep in sorted(root.glob("*/*/*/index.html")):
        parts = deep.relative_to(root).parts
        if any(p in SKIP_DIRS or p.startswith(".") for p in parts[:-1]):
            continue
        if not (deep.parent.parent / "index.html").exists() and not (root / parts[0] / "index.html").exists():
            problems.append(f"/{'/'.join(parts[:-1])}/: nested too deep to be indexed; "
                            "sites live at category/site/index.html")
    return problems


def collect(root: Path) -> list:
    """Scan root (flat sites and one level of category folders) and return
    entries in the generator's historical order: natural sort by slug."""
    entries = []
    for entry in sorted(root.iterdir()):
        if not entry.is_dir() or entry.name in SKIP_DIRS or entry.name.startswith("."):
            continue
        if (entry / "index.html").exists():
            entries.append(make_entry(None, entry.name, entry / "index.html"))
            continue
        children = []
        for child in sorted(entry.iterdir()):
            if not child.is_dir() or child.name in SKIP_DIRS or child.name.startswith("."):
                continue
            if (child / "index.html").exists():
                children.append(make_entry(entry.name, child.name, child / "index.html"))
        entries.extend(children)
    entries.sort(key=lambda e: natural_sort_key(e["slug"]))
    return entries


CSS = """\
:root{
  --bg:#0e1014;
  --surface:#15181e;
  --nav-active:#1a1e26;
  --pill-bg:#1e2430;
  --pill-border:#33405a;
  --hair-rail:#1c2028;
  --hair:#262a33;
  --text:#e8eaed;
  --text-2:#8b919c;
  --dim:#5b6270;
  --gold:#dfae5c;
  --pin-idle:#39404d;
  --link:#5b9dff;
  --link-hover:#8bbaff;
  --chip-bg:#181c23;
  --chip-text:#7d8492;
  --chip-border:#23272f;
  --sans:"IBM Plex Sans",-apple-system,"Segoe UI",system-ui,sans-serif;
  --mono:"IBM Plex Mono",ui-monospace,Consolas,monospace;
}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{background:var(--bg);color:var(--text);font-family:var(--sans);font-size:14px;line-height:1.5}
a{color:var(--link);text-decoration:none}
a:hover{color:var(--link-hover)}
button{font:inherit;color:inherit;background:none;border:0;padding:0;cursor:pointer}
button:disabled{cursor:default;opacity:.38}
input::placeholder{color:#5b6270}
[hidden]{display:none!important}
:focus-visible{outline:2px solid var(--link);outline-offset:2px}

.wrap{display:grid;grid-template-columns:264px 1fr;min-height:100vh}

/* left rail */
.rail{position:sticky;top:0;height:100vh;overflow-y:auto;border-right:1px solid var(--hair-rail);padding:30px 20px;display:flex;flex-direction:column;gap:20px}
.brand-name{font-size:17px;font-weight:600;line-height:1.3}
.brand-sub{font-family:var(--mono);font-size:11px;color:var(--dim);margin-top:4px}
#q{width:100%;min-height:32px;background:var(--surface);border:1px solid var(--hair);border-radius:8px;padding:6px 11px;color:var(--text);font-family:var(--sans);font-size:13px}
#q:focus{outline:none;border-color:var(--link)}
.nav{display:flex;flex-direction:column;gap:2px}
.nav-row{display:flex;align-items:center;gap:9px;min-height:32px;width:100%;padding:5px 10px;border-radius:7px;border:1px solid transparent;color:var(--text-2);text-align:left}
.nav-row:hover{background:var(--surface);color:var(--text)}
.nav-row.active{background:var(--nav-active);color:var(--text)}
.dot{width:6px;height:6px;border-radius:50%;flex:none}
.nav-label{flex:1;font-size:13px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.count{font-family:var(--mono);font-size:11px;color:var(--dim)}
.tags{border-top:1px solid var(--hair-rail);padding-top:16px;display:flex;flex-direction:column;gap:10px;min-width:0}
.tags-head{font-family:var(--mono);font-size:10px;font-weight:500;letter-spacing:.14em;color:var(--dim)}
.tag-wrap{display:flex;flex-wrap:wrap;gap:6px}
.tag{display:inline-flex;align-items:center;gap:6px;min-height:32px;padding:5px 12px;border-radius:999px;border:1px solid var(--hair);color:var(--text-2);font-family:var(--mono);font-size:11px}
.tag:hover{background:var(--surface);color:var(--text)}
.tag.active{background:var(--pill-bg);border-color:var(--pill-border);color:var(--text)}
.tag .n{color:var(--dim)}
.tags-toggle{display:none;align-items:center;justify-content:space-between;min-height:44px;width:100%;padding:8px 12px;border:1px solid var(--hair);border-radius:8px;color:var(--text-2);font-family:var(--mono);font-size:11px;text-align:left}
.tags-toggle .n{color:var(--dim)}

/* right column */
.list-col{padding:34px 44px 42px;max-width:1180px;width:100%;min-width:0}
.list-head{display:flex;align-items:baseline;gap:14px}
.list-head h1{margin:0;font-size:24px;font-weight:600;letter-spacing:-0.02em;line-height:1.2}
.meta{font-family:var(--mono);font-size:11.5px;color:var(--dim);white-space:nowrap}
.clear{margin-left:auto;display:inline-flex;align-items:center;min-height:32px;padding:4px 13px;border-radius:999px;border:1px solid var(--hair);color:var(--text-2);font-family:var(--mono);font-size:11px;white-space:nowrap}
.clear:hover{background:var(--surface);color:var(--text)}
.blurb{margin:8px 0 26px;font-size:13px;color:var(--text-2)}
.rows{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-items:stretch}
.row{display:flex;flex-direction:column;min-height:142px;padding:16px;border-radius:9px;border:1px solid var(--hair);color:var(--text)}
.row:hover{background:var(--surface);border-color:var(--hair);color:var(--text)}
.l1{display:flex}
.pin{flex:none;width:21px;color:var(--pin-idle)}
.pin.on{color:var(--gold)}
.ttl{font-size:15.5px;font-weight:500;line-height:1.35;text-wrap:pretty}
.l2{display:block;margin:5px 0 0 21px;max-width:62ch;font-size:13px;line-height:1.5;color:var(--text-2);text-wrap:pretty}
.l3{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:auto 0 0 21px;padding-top:10px}
.pth{font-family:var(--mono);font-size:11.5px;color:var(--text-2)}
.chip{font-family:var(--mono);font-size:10px;color:var(--chip-text);background:var(--chip-bg);border:1px solid var(--chip-border);border-radius:4px;padding:2px 7px}
.ingested-date{display:none}
.recent-columns{display:grid;grid-template-columns:minmax(0,1fr) 120px;gap:16px;padding:0 16px 10px;font-family:var(--mono);font-size:11px;color:var(--text-2)}
.recent-columns span:last-child{text-align:right;white-space:nowrap}
.rows.recent{grid-template-columns:1fr}
.recent .row{display:grid;grid-template-columns:minmax(0,1fr) 120px;column-gap:16px;min-height:0}
.recent .l1,.recent .l2,.recent .l3{grid-column:1;min-width:0}
.recent .ingested-date{display:block;grid-column:2;grid-row:1 / span 3;align-self:center;text-align:right;white-space:nowrap;font-family:var(--mono);font-size:12px;color:var(--text-2)}
.empty{font-family:var(--mono);font-size:13px;color:var(--dim);padding:56px 0}
.pager{display:flex;align-items:center;justify-content:center;gap:8px;margin-top:26px}
.page-buttons{display:flex;align-items:center;gap:6px}
.page-control,.page-number{display:inline-flex;align-items:center;justify-content:center;min-height:36px;border:1px solid var(--hair);border-radius:7px;color:var(--text-2);font-family:var(--mono);font-size:11px}
.page-control{padding:6px 12px}
.page-number{min-width:36px;padding:6px}
.page-control:not(:disabled):hover,.page-number:hover{background:var(--surface);color:var(--text)}
.page-number.active{background:var(--nav-active);border-color:var(--pill-border);color:var(--text)}
.site-foot{margin-top:34px;padding-top:16px;border-top:1px solid var(--hair);display:flex;gap:8px;font-family:var(--mono);font-size:10.5px;color:var(--dim)}

@media (max-width:1080px){
  .rows{grid-template-columns:1fr}
}

@media (max-width:860px){
  .wrap{grid-template-columns:1fr}
  .rail{position:static;height:auto;border-right:0;border-bottom:1px solid var(--hair-rail);padding:22px 20px 18px;gap:14px}
  .nav{flex-direction:row;overflow-x:auto;gap:6px;padding-bottom:2px;scrollbar-width:none}
  .nav::-webkit-scrollbar{display:none}
  .nav-row{flex:none;width:auto;min-height:44px;white-space:nowrap;border:1px solid var(--hair);border-radius:999px;padding:7px 13px}
  .nav-label{overflow:visible}
  .tags-toggle{display:flex}
  .tags{display:none;border-top:0;padding-top:0}
  .tags.open{display:flex}
  .tag{min-height:44px}
  .list-col{padding:24px 20px 64px}
  .list-head{flex-wrap:wrap}
  .clear{min-height:44px}
  .blurb{margin-bottom:18px}
  .rows{grid-template-columns:1fr}
  .row{min-height:0}
  .recent-columns,.recent .row{grid-template-columns:minmax(0,1fr) 96px;column-gap:10px;padding-left:12px;padding-right:12px}
  .recent .ingested-date{font-size:11px}
  .pth{display:none}
  .pager{gap:6px}
  .page-control{min-height:44px;padding:7px 10px}
  .page-number{min-width:44px;min-height:44px}
  .site-foot{margin-top:28px}
}"""


JS_CORE = """\
(function () {
  "use strict";
  var state = { cat: "all", tag: null, q: "", page: 1 };
  var rows = Array.prototype.slice.call(document.querySelectorAll("#rows .row"));
  var rowsEl = document.getElementById("rows");
  var recentColumns = document.getElementById("recent-columns");
  var defaultOrder = rows.map(function (_, i) { return i; });
  var recentOrder = defaultOrder.slice().sort(function (a, b) {
    var left = SITES[a], right = SITES[b];
    if (left.ingested_sort !== right.ingested_sort) {
      return left.ingested_sort > right.ingested_sort ? -1 : 1;
    }
    return left.path < right.path ? -1 : (left.path > right.path ? 1 : 0);
  });
  var qInput = document.getElementById("q");
  var h1 = document.getElementById("h1");
  var meta = document.getElementById("meta");
  var blurb = document.getElementById("blurb");
  var clearBtn = document.getElementById("clear");
  var emptyEl = document.getElementById("empty");
  var navBtns = Array.prototype.slice.call(document.querySelectorAll("#nav .nav-row"));
  var tagBtns = Array.prototype.slice.call(document.querySelectorAll("#tags .tag"));
  var tagsEl = document.getElementById("tags");
  var tagsToggle = document.getElementById("tags-toggle");
  var tagsToggleLabel = document.getElementById("tags-toggle-label");
  var pager = document.getElementById("pager");
  var previousBtn = document.getElementById("previous");
  var nextBtn = document.getElementById("next");
  var pageButtonsEl = document.getElementById("page-buttons");
  var pageBtns = Array.prototype.slice.call(
    document.querySelectorAll("#page-buttons .page-number")
  );
  var win = (typeof window !== "undefined" && window.location && window.history) ? window : null;

  function known(btns, attr, value) {
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].getAttribute(attr) === value) return true;
    }
    return false;
  }

  // The URL hash mirrors state (#cat=hermes&tag=runbook&q=flow&page=2).
  // Defaults are omitted; unknown categories and tags fall back to defaults.
  function readHash() {
    var next = { cat: "all", tag: null, q: "", page: 1 };
    var pairs = win.location.hash.replace("#", "").split("&");
    for (var i = 0; i < pairs.length; i++) {
      var eq = pairs[i].indexOf("=");
      if (eq === -1) continue;
      var key = pairs[i].slice(0, eq), value;
      try { value = decodeURIComponent(pairs[i].slice(eq + 1)); } catch (e) { continue; }
      if (key === "cat" && known(navBtns, "data-cat", value)) next.cat = value;
      else if (key === "tag" && known(tagBtns, "data-tag", value)) next.tag = value;
      else if (key === "q") next.q = value;
      else if (key === "page" && parseInt(value, 10) >= 1) next.page = parseInt(value, 10);
    }
    state = next;
    qInput.value = state.q;
  }

  function writeHash() {
    var parts = [];
    if (state.cat !== "all") parts.push("cat=" + encodeURIComponent(state.cat));
    if (state.tag !== null) parts.push("tag=" + encodeURIComponent(state.tag));
    if (state.q !== "") parts.push("q=" + encodeURIComponent(state.q));
    if (state.page > 1) parts.push("page=" + state.page);
    var hash = parts.length ? "#" + parts.join("&") : "";
    if (hash === win.location.hash) return;
    try {
      win.history.replaceState(null, "", hash || win.location.pathname + win.location.search);
    } catch (e) {}
  }

  function matches(s) {
    if (state.cat === "pinned") {
      if (!s.pinned) return false;
    } else if (state.cat !== "all" && state.cat !== "recent" && s.category !== state.cat) {
      return false;
    }
    if (state.tag !== null && s.tags.indexOf(state.tag) === -1) return false;
    var q = state.q.replace(/^\\s+|\\s+$/g, "");
    if (q) {
      var hay = (s.title + " " + s.description + " " + s.path + " " +
                 s.category + " " + s.tags.join(" ")).toLowerCase();
      var toks = q.toLowerCase().split(/\\s+/);
      for (var i = 0; i < toks.length; i++) {
        if (toks[i] !== "" && hay.indexOf(toks[i]) === -1) return false;
      }
    }
    return true;
  }

  function apply() {
    var matched = [];
    var recent = state.cat === "recent";
    var order = recent ? recentOrder : defaultOrder;
    rowsEl.classList.toggle("recent", recent);
    recentColumns.hidden = !recent;
    for (var i = 0; i < order.length; i++) {
      var index = order[i];
      rows[index].hidden = true;
      rowsEl.appendChild(rows[index]);
      if (matches(SITES[index])) matched.push(index);
    }
    var total = matched.length;
    var totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;
    var start = (state.page - 1) * PAGE_SIZE;
    var end = Math.min(start + PAGE_SIZE, total);
    for (var shown = start; shown < end; shown++) {
      rows[matched[shown]].hidden = false;
    }
    var name = state.cat === "all" ? "All Sites"
             : state.cat === "recent" ? "Recent Sites"
             : (state.cat === "pinned" ? "\\u2605 Pinned" : state.cat);
    h1.textContent = name;
    var m = total === 0 ? "0 pages" : (start + 1) + "\\u2013" + end + " of " + total;
    if (state.tag !== null) m += " \\u00b7 tag: " + state.tag;
    meta.textContent = m;
    var b = BLURBS[state.cat] || "";
    blurb.textContent = b;
    blurb.hidden = (b === "");
    clearBtn.hidden = !(state.q !== "" || state.tag !== null || state.cat !== "all");
    emptyEl.hidden = (total !== 0);
    pager.hidden = (totalPages <= 1);
    previousBtn.disabled = (state.page <= 1);
    nextBtn.disabled = (state.page >= totalPages);
    for (var j = 0; j < navBtns.length; j++) {
      navBtns[j].classList.toggle("active",
        navBtns[j].getAttribute("data-cat") === state.cat);
    }
    for (var k = 0; k < tagBtns.length; k++) {
      tagBtns[k].classList.toggle("active",
        tagBtns[k].getAttribute("data-tag") === state.tag);
    }
    for (var p = 0; p < pageBtns.length; p++) {
      var pageNumber = parseInt(pageBtns[p].getAttribute("data-page"), 10);
      var isCurrent = pageNumber === state.page;
      pageBtns[p].hidden = (pageNumber > totalPages);
      pageBtns[p].classList.toggle("active", isCurrent);
      if (isCurrent) pageBtns[p].setAttribute("aria-current", "page");
      else pageBtns[p].removeAttribute("aria-current");
    }
    if (tagsToggleLabel) {
      tagsToggleLabel.textContent = state.tag === null ? "Filter by tag" : "tag: " + state.tag;
    }
    if (win) writeHash();
  }

  function goToPage(page) {
    state.page = page;
    apply();
    if (h1.scrollIntoView) h1.scrollIntoView({ block: "start" });
  }

  function closeTags() {
    if (!tagsEl || !tagsToggle) return;
    tagsEl.classList.remove("open");
    tagsToggle.setAttribute("aria-expanded", "false");
  }

  qInput.addEventListener("input", function () {
    state.q = qInput.value;
    state.page = 1;
    apply();
  });

  document.getElementById("nav").addEventListener("click", function (e) {
    var btn = e.target.closest ? e.target.closest(".nav-row") : null;
    if (!btn) return;
    state.cat = btn.getAttribute("data-cat");
    state.page = 1;
    apply();
  });

  if (tagsEl) {
    tagsEl.addEventListener("click", function (e) {
      var btn = e.target.closest ? e.target.closest(".tag") : null;
      if (!btn) return;
      var t = btn.getAttribute("data-tag");
      state.tag = (state.tag === t) ? null : t;
      state.page = 1;
      closeTags();
      apply();
    });
  }

  if (tagsToggle) {
    tagsToggle.addEventListener("click", function () {
      var open = !tagsEl.classList.contains("open");
      tagsEl.classList.toggle("open", open);
      tagsToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  pageButtonsEl.addEventListener("click", function (e) {
    var btn = e.target.closest ? e.target.closest(".page-number") : null;
    if (!btn) return;
    goToPage(parseInt(btn.getAttribute("data-page"), 10));
  });

  previousBtn.addEventListener("click", function () {
    if (!previousBtn.disabled) goToPage(state.page - 1);
  });

  nextBtn.addEventListener("click", function () {
    if (!nextBtn.disabled) goToPage(state.page + 1);
  });

  clearBtn.addEventListener("click", function () {
    state.cat = "all";
    state.tag = null;
    state.q = "";
    state.page = 1;
    qInput.value = "";
    closeTags();
    apply();
  });

  if (win) {
    readHash();
    win.addEventListener("hashchange", function () {
      readHash();
      apply();
    });
  }
  apply();
})();"""


def nav_button(cat_id: str, label: str, color: str, count: int, active: bool = False) -> str:
    cls = "nav-row active" if active else "nav-row"
    return (
        f'<button type="button" class="{cls}" data-cat="{esc(cat_id)}">'
        f'<span class="dot" style="background:{color}"></span>'
        f'<span class="nav-label">{esc(label)}</span>'
        f'<span class="count">{count}</span>'
        f"</button>"
    )


def build_row(i: int, e: dict) -> str:
    pin_cls = "pin on" if e["pinned"] else "pin"
    glyph = "\u2605" if e["pinned"] else "\u00b7"
    parts = [
        f'<a class="row" href="{esc(e["href"])}" data-i="{i}">',
        f'<span class="l1"><span class="{pin_cls}">{glyph}</span>'
        f'<span class="ttl">{esc(e["title"])}</span></span>',
    ]
    if e["description"]:
        parts.append(f'<span class="l2">{esc(e["description"])}</span>')
    chips = "".join(f'<span class="chip">{esc(t)}</span>' for t in e["tags"])
    parts.append(
        f'<span class="l3"><span class="pth">{esc(e["path"])}</span>{chips}</span>'
    )
    ingested = e.get("ingested_date", "")
    date_html = f'<time datetime="{esc(ingested)}">{esc(ingested)}</time>' if ingested else "Unknown"
    parts.append(f'<span class="ingested-date">{date_html}</span>')
    parts.append("</a>")
    return "".join(parts)


def build_html(entries: list) -> str:
    today = date.today().isoformat()

    # Category order: first appearance in the historical (slug-sorted) order.
    grouped = OrderedDict()
    for e in entries:
        grouped.setdefault(e["category"], []).append(e)
    category_order = list(grouped.keys())
    counts = {c: len(v) for c, v in grouped.items()}

    if PINNED_FIRST:
        display = sorted(entries, key=lambda e: 0 if e["pinned"] else 1)
    else:
        display = list(entries)

    tag_counts = {}
    for e in entries:
        for t in e["tags"]:
            tag_counts[t] = tag_counts.get(t, 0) + 1
    tags_sorted = sorted(tag_counts, key=lambda t: (t.lower(), t))

    # --- left rail ---
    nav_lines = [nav_button("all", "All Sites", DOT_ALL, len(entries), active=True)]
    nav_lines.append(nav_button("recent", "Recent Sites", DOT_ALL, len(entries)))
    pinned_count = sum(1 for e in entries if e["pinned"])
    nav_lines.append(nav_button("pinned", "\u2605 Pinned", DOT_PINNED, pinned_count))
    for cat in category_order:
        color = CATEGORY_DOTS.get(cat, DOT_FALLBACK)
        nav_lines.append(nav_button(cat, cat, color, counts[cat]))

    if tags_sorted:
        pill_lines = [
            f'<button type="button" class="tag" data-tag="{esc(t)}">'
            f'{esc(t)} <span class="n">{tag_counts[t]}</span></button>'
            for t in tags_sorted
        ]
        tags_block = (
            '<button type="button" class="tags-toggle" id="tags-toggle" '
            'aria-expanded="false" aria-controls="tags">'
            '<span id="tags-toggle-label">Filter by tag</span>'
            f'<span class="n">{len(tags_sorted)}</span></button>\n'
            '<div class="tags" id="tags">\n'
            '<div class="tags-head">TAGS</div>\n'
            '<div class="tag-wrap">\n' + "\n".join(pill_lines) + "\n</div>\n</div>"
        )
    else:
        tags_block = ""

    # --- right column ---
    if display:
        rows_html = "\n".join(build_row(i, e) for i, e in enumerate(display))
    else:
        rows_html = '<div class="empty">No sites found.</div>'

    page_count = (len(display) + PAGE_SIZE - 1) // PAGE_SIZE
    page_button_lines = []
    for page in range(1, page_count + 1):
        active = ' active' if page == 1 else ''
        current = ' aria-current="page"' if page == 1 else ''
        page_button_lines.append(
            f'<button type="button" class="page-number{active}" '
            f'data-page="{page}"{current}>{page}</button>'
        )

    # Data for the client script (same order as the server-rendered rows).
    sites_payload = [
        {
            "category": e["category"],
            "title": e["title"],
            "path": e["path"],
            "description": e["description"],
            "tags": e["tags"],
            "pinned": e["pinned"],
            "ingested_date": e.get("ingested_date", ""),
            "ingested_sort": e.get("ingested_sort", ""),
        }
        for e in display
    ]
    sites_js = json.dumps(
        sites_payload, ensure_ascii=True, separators=(",", ":")
    ).replace("</", "<\\/")
    blurbs = {"all": ALL_SITES_BLURB, "recent": RECENT_SITES_BLURB, "pinned": PINNED_BLURB}
    for cat in category_order:
        blurbs[cat] = CATEGORY_BLURBS.get(cat, "")
    blurbs_js = json.dumps(blurbs, ensure_ascii=True, sort_keys=True, separators=(",", ":"))

    n = len(entries)
    initial_meta = "0 pages" if n == 0 else f"1\u2013{min(PAGE_SIZE, n)} of {n}"
    return "\n".join([
        "<!DOCTYPE html>",
        '<html lang="en">',
        "<head>",
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        f"<title>{PAGE_TITLE}</title>",
        '<link rel="preconnect" href="https://fonts.googleapis.com">',
        '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
        f'<link href="{FONTS_URL}" rel="stylesheet">',
        "<style>",
        CSS,
        "</style>",
        "</head>",
        "<body>",
        '<div class="wrap">',
        '<aside class="rail">',
        '<div class="brand">',
        f'<div class="brand-name">{PAGE_TITLE}</div>',
        f'<div class="brand-sub">{n} pages \u00b7 {today}</div>',
        "</div>",
        '<input id="q" type="text" placeholder="Filter titles, tags, paths\u2026"'
        ' autocomplete="off" spellcheck="false">',
        '<nav class="nav" id="nav">',
        "\n".join(nav_lines),
        "</nav>",
        tags_block,
        "</aside>",
        '<main class="list-col">',
        '<div class="list-head">',
        '<h1 id="h1">All Sites</h1>',
        f'<div class="meta" id="meta">{initial_meta}</div>',
        '<button type="button" id="clear" class="clear" hidden>clear filters \u00d7</button>',
        "</div>",
        f'<p class="blurb" id="blurb">{esc(ALL_SITES_BLURB)}</p>',
        '<div class="recent-columns" id="recent-columns" hidden>'
        '<span>Site</span><span>Date ingested</span></div>',
        '<div class="rows" id="rows">',
        rows_html,
        "</div>",
        '<div class="empty" id="empty" hidden>nothing matches that filter</div>',
        '<nav class="pager" id="pager" aria-label="Results pages" hidden>',
        '<button type="button" class="page-control" id="previous" disabled>Previous</button>',
        '<div class="page-buttons" id="page-buttons">',
        "\n".join(page_button_lines),
        "</div>",
        '<button type="button" class="page-control" id="next">Next</button>',
        "</nav>",
        '<footer class="site-foot">',
        "<span>generate_index.py</span>",
        "<span>static \u00b7 no tracking</span>",
        "</footer>",
        "</main>",
        "</div>",
        "<script>",
        f"const SITES = {sites_js};",
        f"const BLURBS = {blurbs_js};",
        f"const PAGE_SIZE = {PAGE_SIZE};",
        JS_CORE,
        "</script>",
        "</body>",
        "</html>",
        "",  # trailing newline
    ])


def main():
    ap = argparse.ArgumentParser(
        description="Generate the root index (left rail + paginated grid) for the static sites."
    )
    ap.add_argument("--root", default=".", help="Directory to scan (default: current).")
    ap.add_argument("--titles", action="store_true",
                    help="Deprecated no-op: page <title>s are always read.")
    ap.add_argument("--dry-run", action="store_true", help="Print HTML instead of writing.")
    ap.add_argument("--strict", action="store_true",
                    help="Exit non-zero if any site fails the metadata lint.")
    ap.add_argument("--no-lint", action="store_true", help="Skip the metadata lint warnings.")
    args = ap.parse_args()

    root = Path(args.root).resolve()
    if not root.is_dir():
        sys.exit(f"Not a directory: {root}")

    entries = collect(root)
    if not args.no_lint:
        problems = lint(root, entries)
        for p in problems:
            print(f"lint: {p}", file=sys.stderr)
        if problems and args.strict:
            sys.exit(f"{len(problems)} lint problem(s); fix them or drop --strict.")
    html = build_html(entries)

    if args.dry_run:
        sys.stdout.buffer.write(html.encode("utf-8"))  # piped output on Windows is cp1252, which lacks the star
        return

    out = root / "index.html"
    out.write_text(html, encoding="utf-8", newline="\n")
    print(f"Wrote {out} with {len(entries)} site{'s' if len(entries) != 1 else ''}.")


if __name__ == "__main__":
    main()
