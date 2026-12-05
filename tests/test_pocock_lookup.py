import json
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE_DIR = ROOT / "claude" / "pocock-skills-workflow"
PAGES = [
    "index.html",
    "paths.html",
    "pomodoro.html",
    "legacy.html",
    "drills.html",
    "craft.html",
    "composer.html",
]


class PocockLookupTests(unittest.TestCase):
    def test_all_seven_pages_preserve_core_structure(self):
        for name in PAGES:
            path = SITE_DIR / name
            text = path.read_text(encoding="utf-8")
            self.assertIn("<title>", text, f"{name} missing <title>")
            self.assertIn('id="ms-homebar"', text, f"{name} missing All-sites bar")
            self.assertIn("assets/kit.js", text, f"{name} missing kit.js")
            self.assertIn("assets/kit.css", text, f"{name} missing kit.css")
            self.assertIn('data-kit="page-tools"', text, f"{name} missing page-tools")
        index_text = (SITE_DIR / "index.html").read_text(encoding="utf-8")
        self.assertIn("<!-- index:", index_text[:8000])
        self.assertIn("ingested: 2026-11-23T16:01:00-07:00", index_text[:8000])

    def test_modified_and_added_assets_use_lf_line_endings(self):
        files = [
            SITE_DIR / "assets" / "lookup.js",
            SITE_DIR / "assets" / "kit.js",
            SITE_DIR / "assets" / "kit.css",
            SITE_DIR / "assets" / "walk.js",
            SITE_DIR / "pomodoro.html",
        ]
        for path in files:
            raw = path.read_bytes()
            self.assertNotIn(b"\r\n", raw, f"CRLF line endings found in {path.name}")

    def test_sync_status_is_valid_json(self):
        data = json.loads((SITE_DIR / "sync-status.json").read_text(encoding="utf-8"))
        self.assertEqual(data["mapped_count"], 27)
        self.assertTrue(data["in_sync"])

    def test_node_lookup_and_pomodoro_suite(self):
        res = subprocess.run(
            ["node", "--test", str(ROOT / "tests" / "test_pocock_lookup.cjs")],
            capture_output=True,
            text=True,
            check=False,
        )
        self.assertEqual(res.returncode, 0, msg=res.stdout + "\n" + res.stderr)


if __name__ == "__main__":
    unittest.main()
