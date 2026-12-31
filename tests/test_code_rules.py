"""Code rules ruff and pyright have no check for. Each one stopped a real breakage.

The rule functions take the repository root, so they can run on any checkout.
"""
import ast
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


def calls(tree: ast.AST):
    """Yield (call, name of the called function or method)."""
    for node in ast.walk(tree):
        if isinstance(node, ast.Call):
            func = node.func
            yield node, func.attr if isinstance(func, ast.Attribute) else getattr(func, 'id', '')


def tool_scripts(root: Path):
    for path in sorted(root.glob('*.py')):
        yield path.name, ast.parse(path.read_text(encoding='utf-8'))


def writes_text(call: ast.Call, name: str) -> bool:
    if name == 'write_text':
        return True
    if name != 'open':
        return False
    modes = [a.value for a in [*call.args, *(k.value for k in call.keywords if k.arg == 'mode')]
             if isinstance(a, ast.Constant) and isinstance(a.value, str) and len(a.value) <= 3]
    return any(set(m) & set('wax') and 'b' not in m for m in modes)


def platform_dependent_writes(root: Path) -> list[str]:
    """Text written without encoding= and newline= comes out as CRLF and cp1252 on Windows."""
    problems = []
    for script, tree in tool_scripts(root):
        for call, name in calls(tree):
            missing = {'encoding', 'newline'} - {k.arg for k in call.keywords}
            if writes_text(call, name) and missing:
                problems.append(f'{script}:{call.lineno}: {name}() needs {" and ".join(sorted(missing))}')
    return problems


def requests_without_user_agent(root: Path) -> list[str]:
    """Cloudflare answers 403 to urllib's default User-Agent, so every request names its own."""
    problems = []
    for script, tree in tool_scripts(root):
        functions = [n for n in ast.walk(tree) if isinstance(n, ast.FunctionDef | ast.AsyncFunctionDef)]
        covered = {id(call) for f in functions for call, _ in calls(f)
                   if any(isinstance(n, ast.Constant) and str(n.value).lower() == 'user-agent' for n in ast.walk(f))}
        for call, name in calls(tree):
            if name == 'Request' and id(call) not in covered:
                problems.append(f'{script}:{call.lineno}: Request() without a User-Agent header')
            if name == 'urlopen' and call.args and isinstance(call.args[0], ast.Constant | ast.JoinedStr):
                problems.append(f'{script}:{call.lineno}: urlopen() on a bare URL; build a Request with a User-Agent')
    return problems


class RepositoryCodeTests(unittest.TestCase):
    def test_text_writes_are_the_same_on_every_platform(self):
        self.assertEqual(platform_dependent_writes(ROOT), [])

    def test_every_request_names_its_user_agent(self):
        self.assertEqual(requests_without_user_agent(ROOT), [])


class RuleTests(unittest.TestCase):
    """The rules must keep firing: feed each one the mistake it exists for."""

    def _check(self, rule, source):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / 'tool.py').write_text(source, encoding='utf-8')
            return rule(Path(d))

    def test_write_rule(self):
        for bad in ("p.write_text(x)", "p.write_text(x, encoding='utf-8')", "open(p, 'w', encoding='utf-8')",
                    "p.open(mode='a')"):
            with self.subTest(bad=bad):
                self.assertEqual(len(self._check(platform_dependent_writes, bad)), 1)
        for good in ("p.write_text(x, encoding='utf-8', newline='\\n')", "open(p)", "open(p, 'rb')", "open(p, 'wb')"):
            with self.subTest(good=good):
                self.assertEqual(self._check(platform_dependent_writes, good), [])

    def test_user_agent_rule(self):
        for bad in ("def f():\n    return Request(u, headers={'Accept': 'x'})", "Request(u)", "urlopen('https://x')",
                    "def f():\n    urlopen(f'{base}/x')"):
            with self.subTest(bad=bad):
                self.assertEqual(len(self._check(requests_without_user_agent, bad)), 1)
        good = "def f():\n    h = {'User-Agent': 'x'}\n    return urlopen(Request(u, headers=h))"
        self.assertEqual(self._check(requests_without_user_agent, good), [])


class PipedOutputTests(unittest.TestCase):
    def test_index_dry_run_survives_a_windows_pipe(self):
        """Piped output on Windows is cp1252, which lacks the star in the index."""
        result = subprocess.run([sys.executable, 'generate_index.py', '--dry-run', '--no-lint'], cwd=ROOT,
                                env=os.environ | {'PYTHONIOENCODING': 'cp1252', 'PYTHONUTF8': '0'},
                                capture_output=True, check=False)
        self.assertEqual(result.returncode, 0, result.stderr.decode('utf-8', 'replace')[-300:])
        self.assertIn('\u2605', result.stdout.decode('utf-8'))


@unittest.skipIf(os.name == 'nt', 'needs symlinks; Windows CI runs the harness itself')
class InterpreterTests(unittest.TestCase):
    def test_index_harness_runs_wherever_one_python_exists(self):
        """Stock Linux has only `python3`; some virtualenvs and Windows have only `python`."""
        node = shutil.which('node')
        self.assertIsNotNone(node, 'needs node')
        for name in ('python3', 'python'):
            with self.subTest(only=name), tempfile.TemporaryDirectory() as d:
                os.symlink(str(node), Path(d) / 'node')
                # A wrapper, not a symlink: a linked virtualenv python loses its site-packages.
                wrapper = Path(d) / name
                wrapper.write_text(f'#!/bin/sh\nexec "{sys.executable}" "$@"\n', encoding='utf-8')
                wrapper.chmod(0o755)
                env = {k: v for k, v in os.environ.items() if k != 'PYTHON'} | {'PATH': d}
                result = subprocess.run(['node', 'tests/test_index.cjs', 'index.html'], cwd=ROOT, env=env,
                                        capture_output=True, text=True, check=False)
                self.assertEqual(result.returncode, 0, result.stderr[-800:])


if __name__ == '__main__':
    unittest.main()
