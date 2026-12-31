"""Tests for check_health.py. No network: `gh` and HTTP are replaced."""
import datetime as dt
import email.message
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest import mock
import urllib.error

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import check_health as h

NOW = dt.datetime(2026, 12, 31, 20, 0, tzinfo=dt.timezone.utc)
A, B = h.Problem('a', 'first thing'), h.Problem('b', 'second thing')


class StoppedJobTests(unittest.TestCase):
    def _repo(self, folder: str, committed: str) -> Path:
        root = Path(folder)
        env = os.environ | {f'GIT_{who}_{k}': v for who in ('AUTHOR', 'COMMITTER')
                            for k, v in (('NAME', 't'), ('EMAIL', 't@example.com'), ('DATE', committed))}
        page = root / 'hermes' / 'field-notes' / 'index.html'
        page.parent.mkdir(parents=True)
        page.write_text('x', encoding='utf-8')
        for cmd in (['init', '-q'], ['add', '-A'], ['commit', '-qm', 'x', '--no-gpg-sign']):
            subprocess.run(['git', *cmd], cwd=root, env=env, check=True, capture_output=True)
        return root

    def test_old_page_is_reported_and_fresh_page_is_not(self):
        for committed, expected in (('2026-11-11T21:06:00Z', ['stopped:hermes/field-notes']),
                                    ('2026-12-30T14:00:00Z', [])):
            with self.subTest(committed=committed), tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
                self.assertEqual([p.key for p in h.stopped_jobs(self._repo(d, committed), NOW)], expected)

    def test_shallow_clone_never_makes_an_old_page_look_fresh(self):
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
            full = Path(d) / 'full'
            full.mkdir()
            self._repo(str(full), '2026-11-11T21:06:00Z')
            env = os.environ | {f'GIT_{who}_{k}': v for who in ('AUTHOR', 'COMMITTER')
                                for k, v in (('NAME', 't'), ('EMAIL', 't@example.com'), ('DATE', '2026-12-31T12:00:00Z'))}
            subprocess.run(['git', 'commit', '-qm', 'other', '--allow-empty', '--no-gpg-sign'], cwd=full, env=env,
                           check=True, capture_output=True)
            subprocess.run(['git', 'clone', '-q', '--depth', '1', full.as_uri(), str(Path(d) / 'shallow')],
                           check=True, capture_output=True)
            self.assertEqual([p.key for p in h.stopped_jobs(full, NOW)], ['stopped:hermes/field-notes'])
            with self.assertRaises(RuntimeError):
                h.stopped_jobs(Path(d) / 'shallow', NOW)

    def test_watched_paths_exist(self):
        for path in h.SCHEDULED:
            with self.subTest(path=path):
                self.assertTrue((ROOT / path).exists(), 'renamed or removed? update SCHEDULED')


class WorkflowTests(unittest.TestCase):
    def _problems(self, runs, state='active'):
        flow = {'id': 1, 'path': '.github/workflows/x.yml', 'name': 'X', 'state': state, 'html_url': 'u'}
        replies = [{'workflows': [flow, flow | {'path': '.github/workflows/health.yml'}]},
                   {'workflow_runs': [{'event': e, 'conclusion': c, 'html_url': 'run'} for e, c in runs]}]
        with mock.patch.object(h, 'run', side_effect=[json.dumps(r) for r in replies]):
            return [p.key for p in h.failed_workflows()]

    def test_push_failure_counts_once_and_scheduled_failure_twice(self):
        failed = ['failed:.github/workflows/x.yml']
        self.assertEqual(self._problems([('push', 'failure'), ('push', 'success')]), failed)
        self.assertEqual(self._problems([('schedule', 'failure'), ('schedule', 'success')]), [])
        self.assertEqual(self._problems([('schedule', 'failure')]), [])
        self.assertEqual(self._problems([('schedule', 'failure'), ('schedule', 'failure')]), failed)
        self.assertEqual(self._problems([('push', 'success'), ('push', 'failure')]), [])
        self.assertEqual(self._problems([]), [])

    def test_workflow_disabled_by_github_is_reported(self):
        self.assertEqual(self._problems([], 'disabled_inactivity'), ['disabled:.github/workflows/x.yml'])

    def test_failed_deploy_is_reported_and_a_running_one_is_not(self):
        for name, conclusion, expected in ((h.CHECK_NAME, 'failure', ['failed-deploy']), (h.CHECK_NAME, 'success', []),
                                           (h.CHECK_NAME, None, []), ('test (ubuntu-latest)', 'failure', [])):
            checks = [{'name': name, 'conclusion': conclusion, 'head_sha': '4f14d583c844', 'details_url': 'log'}]
            with self.subTest(name=name, conclusion=conclusion), \
                 mock.patch.object(h, 'run', return_value=json.dumps({'check_runs': checks})):
                self.assertEqual([p.key for p in h.failed_deploy()], expected)


class TokenTests(unittest.TestCase):
    def _problems(self, expires=None, error=None):
        headers = email.message.Message()
        if expires:
            headers['GitHub-Authentication-Token-Expiration'] = expires
        resp = mock.MagicMock()
        resp.__enter__.return_value.headers = headers
        side = urllib.error.HTTPError('u', error, 'x', headers, io.BytesIO()) if error else None
        with mock.patch.object(h.urllib.request, 'urlopen', return_value=resp, side_effect=side):
            return [p.text for p in h.expiring_token(NOW, 'token')]

    def test_warns_before_expiry_and_on_401_only(self):
        self.assertIn('expires on 2027-01-08', self._problems('2027-01-08 22:27:19 UTC')[0])
        self.assertEqual(self._problems('2027-02-08 22:27:19 -0800'), [])
        self.assertEqual(self._problems(), [])  # a token without an expiry date
        self.assertIn('expired or revoked', self._problems(error=401)[0])
        with self.assertRaises(urllib.error.HTTPError):
            self._problems(error=500)
        self.assertEqual(h.expiring_token(NOW, ''), [])


class LiveSiteTests(unittest.TestCase):
    def _problems(self, status):
        with mock.patch.object(h.time, 'sleep'):
            return [p.key for p in h.live_site(ROOT, status)]

    def test_healthy_down_and_exposed(self):
        def healthy(path):
            return 404 if path in h.PRIVATE else 200
        self.assertEqual(self._problems(healthy), [])
        self.assertEqual(self._problems(lambda p: 404 if p == 'hermes/field-notes/' else healthy(p)), ['live-down'])
        self.assertEqual(self._problems(lambda p: 200), ['live-exposed'])

    def test_page_that_loads_on_the_second_try_is_fine(self):
        seen = set()

        def deploying(path):
            first = path not in seen
            seen.add(path)
            return 404 if first or path in h.PRIVATE else 200
        self.assertEqual(self._problems(deploying), [])


class DriftTests(unittest.TestCase):
    def test_upstream_change_is_reported(self):
        with tempfile.TemporaryDirectory() as d:
            status = Path(d) / 'claude/pocock-skills-workflow/sync-status.json'
            status.parent.mkdir(parents=True)
            for in_sync, expected in ((True, []), (False, ['skills-drift'])):
                status.write_text(json.dumps({'in_sync': in_sync, 'added_upstream': ['x'], 'removed_upstream': []}),
                                  encoding='utf-8')
                self.assertEqual([p.key for p in h.upstream_drift(Path(d))], expected)


class AttemptTests(unittest.TestCase):
    def test_crashing_check_becomes_a_problem_after_retries(self):
        check = mock.Mock(side_effect=[OSError('blip'), [A]])
        with mock.patch.object(h.time, 'sleep'):
            self.assertEqual(h.attempt('x', check), [A])
            broken = h.attempt('x', mock.Mock(side_effect=subprocess.CalledProcessError(1, 'gh', stderr='HTTP 500')))
        self.assertEqual(broken[0].key, 'check:x')
        self.assertIn('HTTP 500', broken[0].text)


class IssueTests(unittest.TestCase):
    """A person hears about each problem once: when the issue opens or a new problem is added."""

    def _sync(self, problems, open_body=None):
        def fake(*cmd):
            if cmd[1:3] == ('issue', 'list'):
                return json.dumps([] if open_body is None else [{'number': 7, 'body': open_body}])
            return ''
        with mock.patch.object(h, 'run', side_effect=fake) as run:
            h.sync_issue(problems)
        return [c.args[2] for c in run.call_args_list if c.args[1] == 'issue' and c.args[2] != 'list'], run

    def test_silent_when_healthy(self):
        self.assertEqual(self._sync([])[0], [])

    def test_opens_comments_on_new_only_and_closes(self):
        actions, run = self._sync([A])
        self.assertEqual(actions, ['create'])
        args = run.call_args.args
        body = args[args.index('--body') + 1]
        self.assertIn('first thing', body)
        self.assertEqual(self._sync([A], body)[0], ['edit'])
        self.assertEqual(self._sync([A, B], body)[0], ['edit', 'comment'])
        self.assertEqual(self._sync([], body)[0], ['close'])


if __name__ == '__main__':
    unittest.main()
