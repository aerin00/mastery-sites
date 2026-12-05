# AGENTS.md

Static HTML sites at `category/site/index.html`, plus a generated root `index.html`. Cloudflare deploys `origin/main` to https://mastery-sites.stenguye.workers.dev/ on every push. README.md explains the conventions for people.

## Check your work

```bash
python -m unittest discover -s tests && node tests/test_index.cjs index.html
```

The tests enforce the site conventions: metadata, the All-sites bar, folder names, a fresh root index, `.assetsignore` and line endings. Fix what they report. `python generate_index.py` rebuilds the root index.

## Rules the tests cannot check

- Push only after Steven says yes, because a push is a production deploy. Commit locally, then stop and ask. After a push, check the commit's `Workers Builds: mastery-sites` result and load each changed live path.
- Other clones and scheduled jobs push to the same remote. Run `git pull --rebase origin main` before you start and before you push.
- Add a page with `python import_site.py SRC.html category/slug --description "..."`. Leave the source file where it is until the live page is verified, then run the same command with `--archive`.
- Scheduled jobs write these pages. Change the generator, never the page, and leave uncommitted changes in them alone:
  - `watchlist/repo-states`: `update_repo_states.py`, run by a GitHub Action.
  - `astrology/merriman-market-watch`, `watchlist/amex-points`, `hermes/field-notes`: Hermes jobs whose generators live outside this repo. Tell Steven what needs to change instead of editing the page.
- Commit messages are a plain summary that names the site path.
- Secrets never enter the repo.
