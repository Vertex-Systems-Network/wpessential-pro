#!/usr/bin/env python3
"""Smoke tests for the PR and release changelog contract."""

import pathlib
import subprocess
import tempfile
import unittest

SCRIPT = pathlib.Path(__file__).with_name("changelog.py")


class ChangelogTest(unittest.TestCase):
    def setUp(self) -> None:
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = pathlib.Path(self.temp.name)
        self.git("init", "-q")
        self.git("config", "user.name", "Test")
        self.git("config", "user.email", "test@example.invalid")
        (self.root / "README.md").write_text("start\n")
        self.commit("start")
        self.git("tag", "v1.0.0")

    def git(self, *args: str) -> None:
        subprocess.run(["git", *args], cwd=self.root, check=True, capture_output=True)

    def commit(self, message: str) -> None:
        self.git("add", ".")
        self.git("commit", "-qm", message)

    def run_script(self, *args: str, success: bool = True) -> str:
        result = subprocess.run(["python3", str(SCRIPT), *args], cwd=self.root, text=True, capture_output=True)
        self.assertEqual(result.returncode == 0, success, result.stderr)
        return result.stdout

    def entry(self, name: str) -> None:
        directory = self.root / "changelog/entries"
        directory.mkdir(parents=True, exist_ok=True)
        (directory / f"{name}.md").write_text(f"# {name}\n\n- Describe the {name} user change.\n")

    def test_pr_requires_new_entry(self) -> None:
        self.run_script("check-pr", "--base", "v1.0.0", success=False)
        self.entry("first")
        self.commit("first")
        self.run_script("check-pr", "--base", "v1.0.0")

    def test_release_includes_only_new_entries_and_is_idempotent(self) -> None:
        self.entry("first")
        self.commit("first")
        self.git("tag", "v1.1.0")
        self.entry("second")
        self.commit("second")
        self.git("tag", "v1.2.0")
        existing = self.root / "existing.md"
        existing.write_text("Manual release note.\n")
        notes = self.run_script("release-notes", "--tag", "v1.2.0", "--existing", str(existing))
        self.assertIn("Manual release note.", notes)
        self.assertIn("# second", notes)
        self.assertNotIn("# first", notes)
        existing.write_text(notes)
        repeated = self.run_script("release-notes", "--tag", "v1.2.0", "--existing", str(existing))
        self.assertEqual(repeated.count("# second"), 1)

    def test_release_requires_a_new_entry(self) -> None:
        (self.root / "README.md").write_text("changed without an entry\n")
        self.commit("no entry")
        self.git("tag", "v1.1.0")
        self.run_script("release-notes", "--tag", "v1.1.0", success=False)


if __name__ == "__main__":
    unittest.main()
