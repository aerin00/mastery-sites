"""Run publish_inbox.py for real against a local git remote: import, commit, push, archive.

Unit tests patched every subprocess, so a wrong argument between publish_inbox.py and
import_site.py only showed up in production. Here only the network is faked.
"""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
TOOLS = ('generate_index.py', 'import_site.py', 'publish_inbox.py')
PAGE = '<!DOCTYPE html>\n<html><head><title>{0}</title></head>\n<body>\n<p>{0} text</p>\n</body></html>\n'

# Fakes the deploy, the live page and the test run. The "test run" also pushes a commit from
# another clone, as the daily jobs do, so the first push is rejected and must be retried.
DRIVER = '''
import os, subprocess, sys
import publish_inbox as p

def git(*args, cwd=p.ROOT):
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, encoding="utf-8").stdout

def other_clone_pushes():
    other = os.environ["OTHER_CLONE"]
    with open(other + "/daily.txt", "w", encoding="utf-8", newline="\\n") as f:
        f.write("refreshed")
    git("add", "daily.txt", cwd=other)
    git("commit", "-qm", "daily job", cwd=other)
    git("push", "-q", "origin", "main", cwd=other)

p.run_tests = other_clone_pushes
p.wait_for_deploy = lambda sha: "success" if git("rev-parse", "origin/main").strip() == sha else "not pushed"
p.live_ok = lambda path, title: title in git("show", f"origin/main:{path}/index.html")
sys.argv = ["publish_inbox.py", "--yes", "--local"]
p.main()
'''


class PublishEndToEndTests(unittest.TestCase):
    def test_page_is_published_and_archived_while_another_job_pushes(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
            remote, repo, other = Path(d) / 'remote.git', Path(d) / 'repo', Path(d) / 'other'
            # PYTHONIOENCODING: piped output on Windows is cp1252, which cannot print every page title.
            env = os.environ | {'GIT_CONFIG_GLOBAL': os.devnull, 'GIT_CONFIG_NOSYSTEM': '1',
                                'PYTHONIOENCODING': 'cp1252', 'PYTHONDONTWRITEBYTECODE': '1'}
            for who in ('AUTHOR', 'COMMITTER'):
                env |= {f'GIT_{who}_NAME': 'test', f'GIT_{who}_EMAIL': 'test@example.com'}

            def run(*cmd: str, cwd: str | Path = repo) -> str:
                done = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, encoding='utf-8', check=False)
                self.assertEqual(done.returncode, 0, f'{cmd}\n{done.stdout}\n{done.stderr}')
                return done.stdout

            run('git', 'init', '-q', '--bare', '-b', 'main', str(remote), cwd=d)
            run('git', 'clone', '-q', str(remote), str(repo), cwd=d)
            for tool in TOOLS:
                shutil.copy(ROOT / tool, repo / tool)
            (repo / '.gitignore').write_text('inbox/\n', encoding='utf-8')
            run(sys.executable, 'generate_index.py')
            run('git', 'checkout', '-q', '-B', 'main')
            run('git', 'add', '-A')
            run('git', 'commit', '-qm', 'start')
            run('git', 'push', '-q', '-u', 'origin', 'main')
            run('git', 'clone', '-q', str(remote), str(other), cwd=d)

            inbox = repo / 'inbox'
            inbox.mkdir()
            (inbox / 'shared--first.html').write_text(PAGE.format('First'), encoding='utf-8')
            (inbox / 'shared--second.html').write_text(PAGE.format('Second \u2192 2'), encoding='utf-8')
            env['OTHER_CLONE'] = str(other)
            out = run(sys.executable, '-c', DRIVER)

            published = run('git', 'ls-tree', '-r', '--name-only', 'origin/main').split()
            self.assertIn('shared/first/index.html', published)
            self.assertIn('shared/second/index.html', published)
            self.assertIn('daily.txt', published, 'the other job\'s commit must survive')
            self.assertIn('/shared/second/', run('git', 'show', 'origin/main:index.html'))
            self.assertEqual(sorted(p.name for p in (inbox / 'archive').iterdir()),
                             ['shared--first.html', 'shared--second.html'], out)
            self.assertEqual(run('git', 'status', '--porcelain'), '')


if __name__ == '__main__':
    unittest.main()
