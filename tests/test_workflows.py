"""Contracts between the workflows and the scripts they run.

Read as text on purpose: the tests need only the standard library, which has no YAML parser.
"""
from pathlib import Path
import re
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import update_repo_states


def workflows(root: Path) -> dict[str, str]:
    folder = root / '.github' / 'workflows'
    return {p.name: p.read_text(encoding='utf-8') for p in sorted([*folder.glob('*.yml'), *folder.glob('*.yaml')])}


def missing_secrets(root: Path) -> list[str]:
    """The Actions token cannot list the owner's other repos, so the job must pass its own secret."""
    secret = update_repo_states.TOKEN_VARS[0]
    return [f'{name}: runs update_repo_states.py without {secret} from secrets'
            for name, text in workflows(root).items()
            if 'python update_repo_states.py' in text
            and not re.search(rf'^\s+{secret}: \$\{{\{{ secrets\.{secret} \}}\}}', text, re.MULTILINE)]


class WorkflowTests(unittest.TestCase):
    def test_repo_states_job_gets_its_token(self):
        self.assertEqual(missing_secrets(ROOT), [])

    def test_scripts_named_in_workflows_exist(self):
        for name, text in workflows(ROOT).items():
            for script in re.findall(r'(?:python|bash) ([\w./-]+\.(?:py|sh))', text):
                with self.subTest(workflow=name, script=script):
                    self.assertTrue((ROOT / script).is_file())

    def test_a_workflow_that_pushes_verifies_first(self):
        """A push is a production deploy, and pushes made by a workflow do not start test.yml."""
        for name, text in workflows(ROOT).items():
            if 'git push' in text:
                with self.subTest(workflow=name):
                    self.assertIn('bash verify.sh', text[:text.index('git push')])

    def test_health_watches_every_other_workflow(self):
        """workflow_run needs exact names, so a new or renamed workflow must be added there."""
        found = workflows(ROOT)
        health = found.pop('health.yml')
        watched = re.search(r'^    workflows:\n((?:      - .+\n)+)', health, re.MULTILINE)
        self.assertIsNotNone(watched, 'health.yml has no workflow_run list')
        listed = {line.strip()[2:].strip('"') for line in watched[1].splitlines()} if watched else set()
        names = {re.search(r'^name: (.+)$', text, re.MULTILINE)[1].strip('"')  # type: ignore[index]
                 for text in found.values()}
        self.assertEqual(listed, names)

    def test_health_checks_out_the_full_history(self):
        """Page age is read from git; a shallow clone would make every page look fresh."""
        self.assertIn('fetch-depth: 0', workflows(ROOT)['health.yml'])

    def test_every_workflow_uses_the_supported_python(self):
        wanted = re.search(r'^pythonVersion = "(.+)"$', (ROOT / 'pyproject.toml').read_text(encoding='utf-8'),
                           re.MULTILINE)
        self.assertIsNotNone(wanted)
        for name, text in workflows(ROOT).items():
            with self.subTest(workflow=name):
                self.assertEqual(set(re.findall(r'python-version: (.+)', text)), {f'"{wanted[1]}"'} if wanted else set())


if __name__ == '__main__':
    unittest.main()
