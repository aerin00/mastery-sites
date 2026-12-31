#!/usr/bin/env bash
# Every check in one command: tests, then lint and types. CI and the scheduled jobs run it too.
set -euo pipefail
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1

# Stock Linux has no `python`, and `python3` on Windows can be a Store stub: take one that runs.
for candidate in "${PYTHON:-}" python3 python; do
  if [ -n "$candidate" ] && "$candidate" -c '' 2>/dev/null; then
    export PYTHON="$candidate"
    break
  fi
done

"$PYTHON" -m unittest discover -s tests
node tests/test_index.cjs index.html

# Pinned, so a new linter release cannot turn the checks red. Settings are in ruff.toml and pyrightconfig.json.
if command -v uvx >/dev/null; then
  uvx ruff@0.17.8 check --no-cache .
  PYRIGHT_PYTHON_IGNORE_WARNINGS=1 uvx pyright@1.1.411 # no "new version" notice
elif [ -n "${REQUIRE_LINT:-}" ]; then
  echo "lint needs uv: https://docs.astral.sh/uv/" >&2
  exit 1
else
  echo "lint and types skipped: uv is not on PATH (the push checks run them)" >&2
fi
