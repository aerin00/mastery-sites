#!/usr/bin/env python3
"""Report what needs a person: stopped jobs, failed workflows or deploys, an expiring token, a broken live site.

Every past outage of this site was silent. The daily jobs stopped for days, once because a token
expired, and nothing said so. .github/workflows/health.yml runs this script daily and after every
other workflow. It keeps one GitHub issue open while something needs a person, comments only when
a new problem appears, and closes the issue when all checks pass. No issue means nothing to do.

Usage:
    python check_health.py          # print the problems; exit 1 if there are any
    python check_health.py --live   # also request every live page
    python check_health.py --issue  # open, update or close the GitHub issue; exit 0

Needs `gh` (logged in, or GH_TOKEN) and the full git history. With REPO_STATES_TOKEN set it also
checks when that token expires.
"""
import argparse
import datetime as dt
import json
import os
import re
import subprocess
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from pathlib import Path
from typing import NamedTuple

from generate_index import collect
from publish_inbox import CHECK_NAME, LIVE_BASE

ROOT = Path(__file__).resolve().parent
HERMES = "its Hermes job, which runs outside this repository"

# Path written by a scheduled job -> (days without a commit that mean it stopped, what to restart).
# To retire a job, delete its line here and in AGENTS.md.
SCHEDULED = {
    "watchlist/repo-states": (3, "the `Update repo-states watchlist` workflow"),
    "claude/pocock-skills-workflow/sync-status.json": (9, "the `Check mattpocock/skills upstream sync` workflow"),
    "ai/ai-newsfeed": (3, HERMES),
    "astrology/merriman-market-watch": (3, HERMES),
    "hermes/field-notes": (3, HERMES),
}
TOKEN_WARN_DAYS = 14
# Must never be served; .assetsignore keeps them off the site.
PRIVATE = (".git/HEAD", ".git/config", ".github/workflows/test.yml", "wrangler.jsonc", "README.md",
           "generate_index.py", "tests/test_index.cjs")
FAILED = {"failure", "timed_out", "startup_failure"}
LABEL = "needs-person"
TITLE = "Mastery Sites needs a person"
RETRY_SECONDS = 60


class Problem(NamedTuple):
    key: str  # stable from day to day, so a known problem is not announced twice
    text: str


def run(*cmd: str, root: Path = ROOT) -> str:
    return subprocess.run(cmd, cwd=root, capture_output=True, encoding="utf-8", check=True).stdout.strip()


def stopped_jobs(root: Path, now: dt.datetime) -> list[Problem]:
    """Pages whose last commit is older than their job's schedule allows."""
    shallow = root / run("git", "rev-parse", "--git-path", "shallow", root=root)
    cut_off = set(shallow.read_text(encoding="utf-8").split()) if shallow.is_file() else set()
    problems = []
    for path, (limit, owner) in SCHEDULED.items():
        commit, _, stamp = run("git", "log", "-1", "--format=%H %ct", "--", path, root=root).partition(" ")
        if not commit:
            continue  # this checkout predates the page
        last = dt.datetime.fromtimestamp(int(stamp), dt.timezone.utc)
        if now - last > dt.timedelta(days=limit):
            problems.append(Problem(f"stopped:{path}", f"`{path}` was last updated {last:%Y-%m-%d}, "
                                                       f"{(now - last).days} days ago. Restart {owner}."))
        elif commit in cut_off:  # git blames the oldest commit it has, so the page may be older
            raise RuntimeError(f"shallow clone: the age of {path} is unknown; run git fetch --unshallow")
    return problems


def upstream_drift(root: Path) -> list[Problem]:
    status = json.loads((root / "claude/pocock-skills-workflow/sync-status.json").read_text(encoding="utf-8"))
    if status["in_sync"]:
        return []
    return [Problem("skills-drift", "mattpocock/skills changed: "
                    f"added {status['added_upstream'] or 'nothing'}, removed {status['removed_upstream'] or 'nothing'}. "
                    "Update `claude/pocock-skills-workflow` and `MAPPED_CORE_SKILLS`.")]


def failed_workflows() -> list[Problem]:
    """Workflows whose latest finished run on main failed. A scheduled run must fail twice in a
    row, so one network error does not call anyone."""
    problems = []
    for flow in json.loads(run("gh", "api", "repos/{owner}/{repo}/actions/workflows"))["workflows"]:
        if not flow["path"].startswith(".github/workflows/") or flow["path"].endswith("/health.yml"):
            continue
        if flow["state"] == "disabled_inactivity":
            problems.append(Problem(f"disabled:{flow['path']}", f"GitHub disabled the `{flow['name']}` workflow for "
                                                                f"inactivity. Enable it at {flow['html_url']}."))
        runs = json.loads(run("gh", "api", f"repos/{{owner}}/{{repo}}/actions/workflows/{flow['id']}/runs"
                                           "?branch=main&status=completed&per_page=2"))["workflow_runs"]
        failed = [r["conclusion"] in FAILED for r in runs]
        if failed and (all(failed) and len(failed) == 2 if runs[0]["event"] == "schedule" else failed[0]):
            problems.append(Problem(f"failed:{flow['path']}", f"The `{flow['name']}` workflow failed: "
                                                              f"{runs[0]['html_url']}"))
    return problems


def failed_deploy() -> list[Problem]:
    """The newest commit on main did not deploy. Pages still load, but they are the old version."""
    checks = json.loads(run("gh", "api", "repos/{owner}/{repo}/commits/main/check-runs"))["check_runs"]
    return [Problem("failed-deploy", f"Cloudflare did not deploy {c['head_sha'][:7]}, so the live site is out of date. "
                                     f"Build log: {c['details_url']}")
            for c in checks if c["name"] == CHECK_NAME and c["conclusion"] in FAILED]


def expiring_token(now: dt.datetime, token: str) -> list[Problem]:
    """GitHub names a token's expiry date in every response."""
    if not token:
        return []
    fix = "Create a fine-grained PAT (Metadata read-only, all repositories) and update the secret."
    req = urllib.request.Request("https://api.github.com/user", headers={
        "Authorization": f"Bearer {token}", "User-Agent": "mastery-sites-health/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            expires = resp.headers.get("GitHub-Authentication-Token-Expiration") or ""
    except urllib.error.HTTPError as exc:
        if exc.code != 401:
            raise
        return [Problem("token", f"`REPO_STATES_TOKEN` is expired or revoked. {fix}")]
    if not expires or (dt.date.fromisoformat(expires[:10]) - now.date()).days > TOKEN_WARN_DAYS:
        return []
    return [Problem("token", f"`REPO_STATES_TOKEN` expires on {expires[:10]}. {fix}")]


def http_status(path: str) -> int:
    """The status code of a live path, or 0 when the site cannot be reached."""
    req = urllib.request.Request(f"{LIVE_BASE}/{path}", headers={"User-Agent": "mastery-sites-health/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status
    except urllib.error.HTTPError as exc:
        return exc.code
    except (urllib.error.URLError, TimeoutError):
        return 0


def live_site(root: Path, status: Callable[[str], int] = http_status) -> list[Problem]:
    """Every page answers 200 and no repo-only file is served."""
    pages = ["", *(e["path"].lstrip("/") for e in collect(root))]
    down = {p: code for p in pages if (code := status(p)) != 200}
    if down:  # a deploy may be in progress
        time.sleep(RETRY_SECONDS)
        down = {p: code for p in down if (code := status(p)) != 200}
    exposed = [p for p in PRIVATE if status(p) == 200]
    problems = []
    if down:
        listed = ", ".join(f"{LIVE_BASE}/{p} (HTTP {code or 'none'})" for p, code in down.items())
        problems.append(Problem("live-down", f"These live pages do not load: {listed}"))
    if exposed:
        problems.append(Problem("live-exposed", "Repo-only files are public; fix `.assetsignore`: " + ", ".join(exposed)))
    return problems


def attempt(name: str, check: Callable[[], list[Problem]], tries: int = 3) -> list[Problem]:
    """Run one check. A check that keeps crashing is itself a problem, and must not hide the others."""
    detail = ""
    for left in reversed(range(tries)):
        try:
            return check()
        except (OSError, ValueError, KeyError, RuntimeError, subprocess.SubprocessError) as exc:
            detail = str(getattr(exc, "stderr", None) or exc).strip()[:300]
            if left:
                time.sleep(RETRY_SECONDS)
    return [Problem(f"check:{name}", f"The health check `{name}` could not run: {detail}")]


def sync_issue(problems: list[Problem]) -> str:
    """Make the open issue match the problems. Editing notifies nobody; opening and commenting do."""
    run("gh", "label", "create", LABEL, "--force", "--color", "d73a4a", "--description", "Opened by check_health.py")
    found = json.loads(run("gh", "issue", "list", "--label", LABEL, "--state", "open", "--limit", "1",
                           "--json", "number,body"))
    keys = " ".join(p.key for p in problems)
    body = "\n".join([*(f"- {p.text}" for p in problems), "",
                      "Opened by `check_health.py`. It closes itself when every check passes.", f"<!-- keys: {keys} -->"])
    if not found:
        if not problems:
            return "healthy, no issue open"
        owner = os.environ.get("GITHUB_REPOSITORY_OWNER")
        return run("gh", "issue", "create", "--title", TITLE, "--label", LABEL, "--body", body,
                   *(["--assignee", owner] if owner else []))
    number = str(found[0]["number"])
    if not problems:
        run("gh", "issue", "close", number, "--comment", "Every check passes again.")
        return f"closed issue {number}"
    run("gh", "issue", "edit", number, "--body", body)
    m = re.search(r"<!-- keys: (.*?) -->", found[0]["body"])
    known = set(m[1].split()) if m else set()
    new = [p for p in problems if p.key not in known]
    if new:
        run("gh", "issue", "comment", number, "--body", "New:\n" + "\n".join(f"- {p.text}" for p in new))
    return f"updated issue {number}, {len(new)} new"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--live", action="store_true", help="Also request every live page.")
    ap.add_argument("--issue", action="store_true", help="Open, update or close the GitHub issue.")
    args = ap.parse_args()

    now = dt.datetime.now(dt.timezone.utc)
    checks: dict[str, Callable[[], list[Problem]]] = {
        "stopped jobs": lambda: stopped_jobs(ROOT, now),
        "upstream drift": lambda: upstream_drift(ROOT),
        "failed workflows": failed_workflows,
        "failed deploy": failed_deploy,
        "token expiry": lambda: expiring_token(now, os.environ.get("REPO_STATES_TOKEN", "")),
    }
    if args.live:
        checks["live site"] = lambda: live_site(ROOT)
    problems = [p for name, check in checks.items() for p in attempt(name, check)]
    for p in problems:
        print(f"- {p.text}")
    if args.issue:
        print(sync_issue(problems))
        return 0
    if not problems:
        print("healthy: nothing needs a person")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
