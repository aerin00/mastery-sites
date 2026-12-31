# Mastery Sites

A monorepo of standalone static HTML sites, organized by category and deployed through Cloudflare Workers Builds. Each site folder contains an `index.html`. The generated root `index.html` links to all sites through a left rail and responsive paginated grid with client-side filtering.

## Layout

```
mastery-sites/
├── index.html              ← generated homepage and current site inventory
├── generate_index.py       ← regenerates index.html and lints every site
├── import_site.py          ← imports one page as a new site
├── publish_inbox.py        ← imports, tests, commits, pushes, verifies and archives the pages in inbox/
├── update_repo_states.py   ← regenerates watchlist/repo-states from the GitHub API
├── update_pocock_sync.py   ← refreshes claude/pocock-skills-workflow/sync-status.json
├── check_health.py         ← reports what needs a person: stopped jobs, failed workflows, an expiring token
├── verify.sh               ← runs every check: tests, lint, types
├── ruff.toml               ← lint settings
├── pyrightconfig.json      ← type-check settings
├── tests/                  ← Python unit tests and Node harnesses
├── .github/workflows/      ← checks on every push, the scheduled refreshes, the health watch
├── .assetsignore           ← keeps repo-only files off the public site
├── README.md               ← this file, for people
├── AGENTS.md               ← rules for coding agents
├── CLAUDE.md               ← the same text as AGENTS.md, for Claude Code
└── <category>/
    └── <site-slug>/
        ├── index.html
        └── <local assets, if needed>
```

Use the [generated homepage](index.html) for the current inventory. Do not maintain a second per-site list here.

## Category convention

Categories are folders at the root level that contain site folders inside them. The generator auto-detects them:

- **Folder with `index.html` directly inside** = a **site**. It shows up as a row.
- **Folder with no `index.html`, but subfolders that each have `index.html`** = a **category**. Its children show up grouped under a nav entry named after the folder.

Sites nest one level deep. The lint reports anything deeper.

### Naming

- **Categories**: one word, lowercase letters and digits only (`hermes`, `codex`, `claude`, `shared`, `sharepoint`, `watchlist`).
- **Sites**: lowercase, hyphens, descriptive (`bot-mode-handoff`, `codex-mastery`). Avoid generic names like `site1`.

### Which category?

| If the site is about...                         | Put it in  |
|-------------------------------------------------|------------|
| Hermes Agent (setup, modes, bot fleet, flightpath) | `hermes/`  |
| OpenAI Codex (mastery, hooks)                    | `codex/`   |
| Claude Code (skills workflow, Opus usage)        | `claude/`  |
| AI research, forecasts, prompts, news            | `ai/`      |
| SharePoint / Microsoft 365 (hubs, flows, Copilot) | `sharepoint/` |
| JUAS process maps and draw sheets                | `juas/`    |
| Cross-tool, shared infrastructure, general tools | `shared/`  |
| Grok bots and coordination (no sites at present) | `grok/`    |
| Personal finance (accounts, taxes, investing, planning) | `finance/` |
| Annual plans, learning methods, habits           | `growth/`  |
| Trading indicators and TradingView field guides  | `trading/` |
| Natal and financial astrology                    | `astrology/` |
| Oracle practice                                  | `oracle/`  |
| Personal health protocols and device routines    | `health/`  |
| Live watchlists and scheduled-job pages (repo-states) | `watchlist/` |
| Something new that doesn't fit any of the above  | make a new category folder |

When in doubt, start a new category folder. A sparse category is better than a wrong one. Add the new category to `CATEGORY_DOTS` and `CATEGORY_BLURBS` in `generate_index.py` and to this table; the tests fail until all three have it.

## Adding a new site

1. Pick a category (or create one):
   ```bash
   mkdir -p sharepoint/new-site-name
   ```

2. Add your `index.html` with a `<title>`, the `<!-- index: ... -->` block (see below), and the All-sites bar as the first thing in `<body>`. Copy the bar from `HOMEBAR` in `import_site.py`; its style protects it from the page's own `nav` CSS.

3. Set a descriptive `<title>` in that `index.html`. The generator always reads it as the row label (the prettified folder name is the fallback).

4. Fill in the front-matter block. `description` and `ingested` are required; tags and pinning are optional. Keep the original ingestion timestamp when updating or moving an existing site. The All-sites bar lets a reader return to https://mastery-sites.stenguye.workers.dev/ .

5. Regenerate the homepage:
   ```bash
   python generate_index.py
   ```

6. Run `bash verify.sh` and look at the page in a browser, then commit, and push to `origin/main` with approval. Cloudflare Workers Builds deploys automatically.

For inbox imports, `import_site.py` does steps 1 through 5 in one shot:

```bash
python import_site.py "/path/to/inbox/page.html" category/slug \
  --description "One line for the index row." --tags "runbook, copilot"
```

It refuses an existing target, refuses content that matches an already deployed site (so a re-dropped file does not become a second copy; `--force-duplicate` overrides this), inserts the front-matter and All-sites bar without touching anything else except line endings, which become LF, and regenerates the index. If the generator fails, the copy is removed again, so nothing is left half-imported.

A source moves through three states, and the script reads the current one from the files:

| State | Meaning | What the same command does |
|-------|---------|----------------------------|
| new | Target folder does not exist | Imports the page and regenerates the index |
| imported | Target holds this same page | Stops and names the next step; with `--archive`, moves the source to `archive/` |
| conflict | Target holds a different page | Always refuses |

So after the live path is verified, run the same command again with `--archive` (or move the file by hand).

For inbox imports, preserve source HTML and add metadata only to the deployed copy. After the live deployment is verified, move only successfully imported sources into the `archive/` folder next to them. Leave unprocessed files in the inbox and never overwrite an existing archive file.

### One-command publish from `inbox/`

Drop finished `.html` pages into `inbox/` (gitignored, skipped by the generator, never deployed) and run:

```bash
python publish_inbox.py --dry-run   # show category, folder, description, tags for each page
python publish_inbox.py             # same plan, then "y" to import, test, commit, push, verify, archive
```

The script asks an LLM through OpenRouter for each page's category, folder name, description and tags. It needs `OPENROUTER_API_KEY` in the environment; `OPENROUTER_MODEL` overrides the default `~anthropic/claude-haiku-latest`. The page's title and first 3,000 characters of visible text are sent. To send nothing, name the file `category--slug.html` or pass `--local`; the description then comes from the page's meta description or `<title>`.

Pages with an unknown category, a taken folder, content that is already published, or an unusable reply are skipped and named. Tests run before the commit, and a source moves to `inbox/archive/` only after the Workers Builds check succeeds and its live page loads. The working tree must be clean before a real run.

## Site front-matter

Each page carries an HTML comment block near the top of its own `index.html` (the generator only looks in the first 8000 characters):

```html
<!-- index:
description: One-line description shown under the title.
tags: runbook, mastery
pinned: true
ingested: 2026-09-10T16:27:00-07:00
-->
```

`description` and `ingested` are required: the generator can run without them, but the lint and the tests fail. Tags are optional, and a page is not pinned unless it says so. `pinned: true` floats the site to the top outside Recent Sites (the generator's `PINNED_FIRST` flag controls this globally). Tags also appear as a TAGS filter section in the rail once any site has tags.

`ingested` records when the site first entered this repository, not its latest edit. Use an ISO timestamp including seconds and timezone, as in the example; `YYYY-MM-DD` is also accepted when only a date is known (sorted as midnight UTC). Missing dates display **Unknown** and sort last; malformed dates stop generation instead of silently inventing a date.

**Recent Sites**, directly below **All Sites**, shows a site/date-ingested list ordered newest first. It retains search, tag filters, and pagination without giving pins priority. Timestamps sort by UTC instant, while the date column preserves the source timestamp's calendar date. Identical timestamps use site path as a deterministic tie-breaker.

Historical dates were backfilled from the first Git commit adding each current site's `index.html`. These are repository-entry proxies, not claims about when the source document was originally created. Metadata is persisted with each page so rebuilding or cloning the repository cannot reset its ingestion date; generation does not need Git.

## Regenerating the index

```bash
python generate_index.py              # write index.html into --root
python generate_index.py --root DIR   # scan a different directory
python generate_index.py --dry-run    # print HTML instead of writing
python generate_index.py --strict     # stop if any site fails the lint
```

The generator also lints every site and prints `lint:` warnings to stderr. Warnings do not stop generation; `--strict` makes them fatal and `--no-lint` silences them. The test suite runs the same lint, so a failing site also fails the tests.

`--titles` is still accepted for backward compatibility but is a no-op: titles are always read.

The output is one static HTML file with inline style and script: a left rail with category navigation, search, and tag filters, plus a responsive grid paginated at 10 sites per page. There is no frontend compilation or tracking; Google Fonts loads externally.

The current view is mirrored in the URL hash, so it survives reload and Back and can be linked to: `/#cat=hermes&tag=runbook&q=flow&page=2`. The keys are `cat` (a category folder, `recent`, or `pinned`), `tag`, `q` (search text), and `page`. Defaults are left out, and unknown values fall back to the default view. Nothing is stored in the browser.

Run the generator any time you change a site's title or index metadata, or add, remove, rename, or move a site. The generated `index.html` overwrites the previous one. Identical inputs on the same calendar day produce byte-identical HTML.

Category dot colors and per-category blurbs live in `generate_index.py` (`CATEGORY_DOTS`, `CATEGORY_BLURBS`). A category missing from them gets a fallback dot and no blurb, and fails the lint.

## Checks

```bash
bash verify.sh
```

This one command runs the tests, then ruff and pyright (settings in `ruff.toml` and `pyrightconfig.json`). The tests need only the standard library, Node and git. The linters need [uv](https://docs.astral.sh/uv/) and are skipped with a message when it is missing. `.github/workflows/test.yml` runs everything, linters included, on every push and pull request, on Linux and Windows. These checks do not replace looking at the page in a browser.

A push deploys even when the checks fail, because Cloudflare does not wait for them. Run `bash verify.sh` before you push.

Most checks exist because something broke:

| Test file | What it stops |
|-----------|---------------|
| `tests/test_repo_conventions.py` | Sites that fail the lint, a stale root index, dead links between pages, repo-only files on the public site, CRLF files, changed `ingested` dates, `AGENTS.md` and `CLAUDE.md` drifting apart |
| `tests/test_code_rules.py` | Scripts that write CRLF on Windows or crash when their output is piped there, requests Cloudflare rejects for lacking a User-Agent, an index test that needs one particular Python command |
| `tests/test_workflows.py` | A workflow without its token, pushing before checking, or missing from the health watch |
| `tests/test_docs.py` | Docs that name files, flags, pages, categories or values that no longer exist |
| `tests/test_publish_end_to_end.py` | `publish_inbox.py` and `import_site.py` disagreeing; it publishes for real to a temporary git remote |

The other test files cover one script or page each. When something new breaks, add the check that would have stopped it, and confirm that the check fails on the broken version.

## Health watch

`check_health.py` finds what the push checks cannot see:

- a scheduled page that stopped updating
- a workflow that failed on `main` (scheduled ones must fail twice in a row)
- a push that Cloudflare failed to deploy
- `REPO_STATES_TOKEN` expiring, from 14 days before
- a new or removed skill in mattpocock/skills
- a live page that does not load, or a repo-only file that is public

`.github/workflows/health.yml` runs it daily and after every other workflow. It opens one GitHub issue labelled `needs-person`, comments only when a new problem appears, and closes the issue when everything passes. No open issue means nothing needs a person.

```bash
python check_health.py          # print the problems
python check_health.py --live   # also request every live page
```

## Scheduled job: repo-states

`watchlist/repo-states/index.html` is generated, not hand-edited. `update_repo_states.py` lists every repo owned by the authenticated GitHub user and renders a filterable table sorted by last push.

```bash
python update_repo_states.py            # fetch and write the page
python update_repo_states.py --dry-run  # print HTML instead of writing
```

The token comes from `REPO_STATES_TOKEN`, then `GH_TOKEN`, then `GITHUB_TOKEN`, then `gh auth token`. The workflow `.github/workflows/update-repo-states.yml` is scheduled daily at 14:00 UTC (and on manual dispatch), but GitHub usually starts it several hours late. It regenerates the page and root index, runs the tests, and commits and pushes any change, which triggers the Cloudflare deploy. The Actions `GITHUB_TOKEN` cannot list the owner's other repos, so the repository needs a `REPO_STATES_TOKEN` secret (fine-grained PAT, Metadata read-only on all owned repos).

The page is public and lists private repos too, with their names and descriptions.

The page checks its own age: once the data is 2 days old (`STALE_DAYS`), it shows a "Stale data" warning, so a failing job is visible to readers. An HTTP 401 from the job means `REPO_STATES_TOKEN` expired; create a new token and update the secret.

Its `INGESTED` constant is fixed and must not change; the visible "Data refreshed" line changes on every run, so daily commits are never empty. The `chore: refresh watchlist/repo-states` commits in history come from this job. Pull before committing locally.

## Scheduled job: mattpocock/skills sync

`update_pocock_sync.py` compares the skills in github.com/mattpocock/skills with the ones `claude/pocock-skills-workflow` covers (`MAPPED_CORE_SKILLS`) and writes `claude/pocock-skills-workflow/sync-status.json`. `.github/workflows/update-pocock-sync.yml` runs it on Mondays. When upstream changes, the health watch asks for the page and the list to be updated.

## Scheduled jobs outside this repository

`ai/ai-newsfeed`, `astrology/merriman-market-watch` and `hermes/field-notes` are written and pushed by daily Hermes jobs. Their generators are not in this repository, so an edit made here can be overwritten by the next run.

## Deploy

The production site is deployed by **Cloudflare Workers Builds** from `origin/main`. Every site folder becomes a path:

- https://mastery-sites.stenguye.workers.dev/ → the generated homepage
- https://mastery-sites.stenguye.workers.dev/hermes/bot-mode-handoff/ → that site
- https://mastery-sites.stenguye.workers.dev/sharepoint/ipc-scoped-flow/ → that site

Regenerate and commit the root index before pushing. Check the GitHub commit's `Workers Builds: mastery-sites` result and verify the live homepage and changed site paths before considering deployment complete. Build settings are managed outside this repository; nothing here changes them.

The build publishes the whole repository root, so `.assetsignore` (gitignore syntax) keeps `.git`, `.github/`, the Python tooling, `tests/`, and this README off the public site. Add any new repo-only file at the root to it; the tests name any file you miss. The build also installs dependencies by itself, so keep package manifests (npm, pip and the like) out of the root; the tests check that too.
