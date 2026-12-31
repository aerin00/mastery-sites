"""README.md, AGENTS.md and CLAUDE.md must describe the repository as it is.

`doc_problems` reads only the files under the root it is given, so it can check any checkout.
"""
from pathlib import Path
import re
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import check_health
import generate_index as g
import publish_inbox
import update_repo_states

DOCS = ('README.md', 'AGENTS.md', 'CLAUDE.md')
CODE_FILE_RE = re.compile(r'[\w.-]+\.(?:py|sh|cjs|yml|toml|json|md)')


def section(text: str, heading: str) -> str:
    """The text under a markdown heading, up to the next heading of any level."""
    m = re.search(rf'^#+ {re.escape(heading)}\n(.*?)(?=^#+ |\Z)', text, re.MULTILINE | re.DOTALL)
    return m[1] if m else ''


def missing_paths(root: Path, text: str) -> list[str]:
    """Names in backticks or links that look like repository paths but do not exist."""
    top_level = {p.name for p in root.iterdir()}
    missing = []
    for ref in re.findall(r'`([^`\s]+)`', text) + re.findall(r'\]\((?!https?:|#)([^)\s]+)\)', text):
        path = ref.strip('/')
        in_repo = '/' in path and path.split('/')[0] in top_level
        if (in_repo or CODE_FILE_RE.fullmatch(path)) and not re.search(r'[<>*{}]', path) \
                and not path.startswith('inbox/') and not (root / path).exists():
            missing.append(f'`{ref}` does not exist')
    return missing


def missing_live_pages(root: Path, text: str) -> list[str]:
    paths = re.findall(re.escape(publish_inbox.LIVE_BASE) + r'/([\w/-]*)', text)
    return [f'live path /{p} has no page' for p in paths if not (root / p / 'index.html').is_file()]


def unknown_flags(root: Path, text: str) -> list[str]:
    problems = []
    for script, args in re.findall(r'python (\w+\.py)((?:[^\n`#]|\\\n)*)', text):
        source = (root / script).read_text(encoding='utf-8') if (root / script).is_file() else ''
        problems += [f'{script} has no {flag}' for flag in re.findall(r'(?<!\S)--[a-z][\w-]*', args)
                     if f'"{flag}"' not in source]
    return problems


def layout_problems(root: Path, text: str) -> list[str]:
    """The Layout tree lists every root script and nothing that is gone, at any depth."""
    problems, parents, listed = [], [], set()
    for indent, name in re.findall(r'^((?:│   |    )*)[├└]── (\S+)', section(text, 'Layout'), re.MULTILINE):
        parents[len(indent) // 4:] = [name.strip('/')]
        path = '/'.join(parents)
        listed.add(path)
        if '<' not in path and not (root / path).exists():  # <category> and <site-slug> are placeholders
            problems.append(f'Layout lists {path}, which does not exist')
    scripts = {p.name for p in root.iterdir() if p.suffix in {'.py', '.sh', '.toml', '.json', '.md'}}
    return problems + [f'Layout is missing {n}' for n in sorted(scripts - listed)]


def category_problems(root: Path, text: str) -> list[str]:
    listed = set(re.findall(r'\| `([a-z0-9]+)/` *\|$', section(text, 'Which category?'), re.MULTILINE))
    known = set(g.CATEGORY_DOTS) | {p.parent.parent.name for p in root.glob('*/*/index.html')} - g.SKIP_DIRS
    return ([f'category table is missing {c}/' for c in sorted(known - listed)]
            + [f'category table lists unknown {c}/' for c in sorted(listed - known)])


def doc_problems(root: Path) -> list[str]:
    problems = []
    for name in DOCS:
        if not (root / name).is_file():
            continue
        text = (root / name).read_text(encoding='utf-8')
        found = missing_paths(root, text) + missing_live_pages(root, text) + unknown_flags(root, text)
        if name == 'README.md':
            found += layout_problems(root, text) + category_problems(root, text)
        problems += [f'{name}: {p}' for p in found]
    return problems


class DocTests(unittest.TestCase):
    readme = (ROOT / 'README.md').read_text(encoding='utf-8')

    def test_docs_name_only_things_that_exist(self):
        self.assertEqual(doc_problems(ROOT), [])

    def test_readme_quotes_the_current_constants(self):
        """Change a constant and its sentence together."""
        cron = re.search(r'cron: "(\d+) (\d+) \* \* \*"',
                         (ROOT / '.github/workflows/update-repo-states.yml').read_text(encoding='utf-8'))
        self.assertIsNotNone(cron)
        hour = f'{int(cron[2]):02}:{int(cron[1]):02} UTC' if cron else ''
        for sentence in (f'{g.PAGE_SIZE} sites per page',
                         f'first {g.FRONT_MATTER_WINDOW} characters',
                         f'first {publish_inbox.TEXT_LIMIT:,} characters of visible text',
                         f'`{publish_inbox.DEFAULT_MODEL}`',
                         f'{update_repo_states.STALE_DAYS} days old (`STALE_DAYS`)',
                         f'{check_health.TOKEN_WARN_DAYS} days before',
                         f'daily at {hour}',
                         ', then '.join(f'`{v}`' for v in update_repo_states.TOKEN_VARS)):
            with self.subTest(sentence=sentence):
                self.assertTrue(sentence in self.readme, f'README.md must say: {sentence}')

    def test_agent_instructions_list_every_scheduled_page(self):
        """AGENTS.md tells agents which pages not to edit; check_health.py watches the same ones."""
        rules = (ROOT / 'AGENTS.md').read_text(encoding='utf-8')
        listed = {ref for line in re.findall(r'^  - (`.+?): ', rules, re.MULTILINE)
                  for ref in re.findall(r'`([^`]+)`', line)}
        self.assertEqual(listed, set(check_health.SCHEDULED))


class DocRuleTests(unittest.TestCase):
    """The rules must keep firing on the drift they exist for."""

    def test_each_kind_of_drift_is_reported(self):
        for rule, text in ((missing_paths, 'see `tests/gone.py`'), (missing_paths, 'run `gone.py`'),
                           (missing_paths, '[x](tests/gone.md)'),
                           (missing_live_pages, f'{publish_inbox.LIVE_BASE}/hermes/gone/'),
                           (unknown_flags, 'python generate_index.py --gone'),
                           (layout_problems, '## Layout\n├── gone.py\n'),
                           (layout_problems, '## Layout\n├── hermes/\n│   └── gone/\n'),
                           (category_problems, '### Which category?\n| x | `gone/` |\n')):
            with self.subTest(rule=rule.__name__, text=text):
                self.assertTrue(any('gone' in p for p in rule(ROOT, text)))


if __name__ == '__main__':
    unittest.main()
