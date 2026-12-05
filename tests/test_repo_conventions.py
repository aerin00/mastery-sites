"""Repo rules that used to live only in prose (AGENTS.md, CLAUDE.md, README.md).

Each test names the rule it enforces. They run against the real repository,
need only the standard library and `git`, and work on a shallow checkout, so
the scheduled GitHub Actions can run them before pushing.
"""
from fnmatch import fnmatch
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import generate_index as g
import update_repo_states


def git(*args):
    """Return git's stdout, or None when git or the repository is missing."""
    try:
        out = subprocess.run(['git', *args], cwd=ROOT, capture_output=True, check=True)
    except (OSError, subprocess.CalledProcessError):
        return None
    return out.stdout.decode('utf-8', errors='replace')


def tracked_files():
    listing = git('ls-files', '-z')
    if listing is None:
        return None
    return [p for p in listing.split('\0') if p]


class LintRuleTests(unittest.TestCase):
    GOOD = ('<!-- index:\ndescription: fine\ningested: 2026-09-21\n-->'
            '<title>T</title><body><nav id="ms-homebar"></nav></body>')

    def _lint(self, rel, text=None):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            page = root / rel / 'index.html'
            page.parent.mkdir(parents=True)
            page.write_text(text or self.GOOD, encoding='utf-8')
            return '\n'.join(g.lint(root, g.collect(root)))

    def test_homebar_must_be_first_child_of_body(self):
        late = self.GOOD.replace('<body>', '<body><p>intro</p>')
        self.assertIn('not the first child of <body>', self._lint('shared/ok', late))
        commented = self.GOOD.replace('<body>', '<body class="x">\n<!-- note -->\n')
        self.assertEqual(self._lint('shared/ok', commented), '')

    def test_site_folder_must_be_lowercase_hyphenated(self):
        for slug in ('Bad_Name', 'two words', 'trailing-'):
            self.assertIn("must be lowercase-hyphenated", self._lint(f'shared/{slug}'))

    def test_category_must_be_one_lowercase_word(self):
        self.assertIn("category 'my-cat' must be lowercase letters and digits only",
                      self._lint('my-cat/ok'))

    def test_site_nested_two_categories_deep_is_reported(self):
        self.assertIn('nested too deep', self._lint('shared/group/site'))


class RepositoryTests(unittest.TestCase):
    def test_every_site_passes_strict_lint(self):
        """Same check as `python generate_index.py --strict`."""
        self.assertEqual(g.lint(ROOT, g.collect(ROOT)), [])

    def test_root_index_matches_generator_output(self):
        """The root index.html is generated: regenerate it, never hand-edit it."""
        def undated(html):
            return re.sub(r'(pages · )\d{4}-\d{2}-\d{2}', r'\1DATE', html)
        committed = (ROOT / 'index.html').read_text(encoding='utf-8')
        self.assertEqual(
            undated(committed), undated(g.build_html(g.collect(ROOT))),
            'root index.html is stale or hand-edited; run: python generate_index.py')

    def test_repo_only_files_are_kept_off_the_public_site(self):
        """Workers publishes the repo root, so tooling must be in .assetsignore."""
        files = tracked_files()
        if files is None:
            self.skipTest('needs git')
        patterns = [line.strip().strip('/') for line in
                    (ROOT / '.assetsignore').read_text(encoding='utf-8').splitlines()
                    if line.strip() and not line.startswith('#')]
        site_roots = {e['href'].split('/')[0] for e in g.collect(ROOT)}
        # Workers never uploads .assetsignore itself.
        top_level = {p.split('/')[0] for p in files} - site_roots - {'index.html', '.assetsignore'}
        exposed = sorted(n for n in top_level if not any(fnmatch(n, p) for p in patterns))
        self.assertEqual(exposed, [], 'add these to .assetsignore')

    def test_text_files_use_lf_line_endings(self):
        files = tracked_files()
        if files is None:
            self.skipTest('needs git')
        crlf = []
        for rel in files:
            path = ROOT / rel
            if not path.is_file():
                continue
            data = path.read_bytes()
            if b'\0' not in data[:8000] and b'\r\n' in data:
                crlf.append(rel)
        self.assertEqual(crlf, [], 'CRLF line endings; convert to LF')

    def test_claude_and_agents_instructions_are_the_same_file(self):
        """Claude Code reads CLAUDE.md, other agents read AGENTS.md: keep one text."""
        self.assertEqual((ROOT / 'CLAUDE.md').read_bytes(), (ROOT / 'AGENTS.md').read_bytes(),
                         'edit AGENTS.md, then: cp AGENTS.md CLAUDE.md')

    def test_repo_states_ingested_constant_is_fixed(self):
        self.assertEqual(update_repo_states.INGESTED, '2026-10-02T14:18:10-07:00')

    def test_ingested_date_survives_edits_and_moves(self):
        """`ingested` is the first-entry date: an edit or a move must keep it."""
        listing = git('ls-tree', '-r', '--name-only', '-z', 'HEAD')
        if listing is None:
            self.skipTest('needs git and a commit')

        def meta(text):
            title = g.TITLE_RE.search(text)
            return (title.group(1).strip() if title else '',
                    g.parse_front_matter(text)['ingested'])

        def committed(rel):
            return meta(git('show', f'HEAD:{rel}') or '')

        now = {e['href'] for e in g.collect(ROOT)}
        before = {p for p in listing.split('\0')
                  if p.endswith('/index.html') and p.count('/') <= 2}
        changed = set((git('diff', '--name-only', '-z', 'HEAD') or '').split('\0'))
        problems = []
        for rel in sorted(now & before & changed):
            old, new = committed(rel)[1], meta((ROOT / rel).read_text(encoding='utf-8'))[1]
            if old and new != old:
                problems.append(f'{rel}: ingested changed from {old} to {new or "nothing"}')
        gone = {}
        for rel in before - now:
            title, ingested = committed(rel)
            gone[title] = (rel, ingested)
        for rel in sorted(now - before):
            title, ingested = meta((ROOT / rel).read_text(encoding='utf-8'))
            if title in gone and gone[title][1] and ingested != gone[title][1]:
                problems.append(f'{rel}: moved from {gone[title][0]} but ingested changed '
                                f'from {gone[title][1]} to {ingested or "nothing"}')
        self.assertEqual(problems, [])


if __name__ == '__main__':
    unittest.main()
