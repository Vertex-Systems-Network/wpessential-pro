#!/usr/bin/env python3
"""Require one changelog entry per PR and collect entries for tagged releases."""

import argparse
import pathlib
import re
import subprocess
import sys

ENTRY_DIR = "changelog/entries/"
START = "<!-- changelog:entries:start -->"
END = "<!-- changelog:entries:end -->"


def git(*args: str) -> str:
    return subprocess.run(["git", *args], text=True, capture_output=True, check=True).stdout.strip()


def entries_changed(base: str, head: str) -> list[str]:
    changed = git("diff", "--diff-filter=A", "--name-only", base, head, "--", ENTRY_DIR)
    return sorted(path for path in changed.splitlines() if path.endswith(".md"))


def validate(path: str, content: str) -> None:
    name = path.removeprefix(ENTRY_DIR)
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*\.md", name):
        raise ValueError(f"Invalid changelog entry name: {path}")
    lines = content.strip().splitlines()
    if not lines or not lines[0].startswith("# ") or not any(line.startswith("- ") and len(line.strip()) >= 12 for line in lines[1:]):
        raise ValueError(f"Changelog entry needs a heading and a meaningful bullet: {path}")


def check_pr(base: str) -> None:
    files = entries_changed(base, "HEAD")
    if not files:
        raise ValueError(f"Every PR must add a new {ENTRY_DIR}<slug>.md file")
    for path in files:
        validate(path, pathlib.Path(path).read_text(encoding="utf-8"))
    print(f"Validated {len(files)} new changelog entry file(s).")


def release_notes(tag: str, existing: str) -> str:
    git("rev-parse", "--verify", f"refs/tags/{tag}^{{commit}}")
    try:
        previous = git("describe", "--abbrev=0", "--tags", "--match", "v*", f"{tag}^")
    except subprocess.CalledProcessError:
        previous = ""
    if previous:
        files = entries_changed(previous, tag)
    else:
        files = [path for path in git("ls-tree", "-r", "--name-only", tag, ENTRY_DIR).splitlines() if path.endswith(".md")]
    if not files:
        raise ValueError(f"Release {tag} has no new changelog entries since {previous or 'repository start'}")
    contents = []
    for path in files:
        content = git("show", f"{tag}:{path}")
        validate(path, content)
        contents.append(content.strip())
    block = f"{START}\n## Changes in {tag}\n\n" + "\n\n".join(contents) + f"\n{END}"
    body = pathlib.Path(existing).read_text(encoding="utf-8") if existing else ""
    body = re.sub(re.escape(START) + r".*?" + re.escape(END), "", body, flags=re.DOTALL).strip()
    return (body + "\n\n" if body else "") + block + "\n"


def main() -> None:
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("check-pr").add_argument("--base", required=True)
    release = commands.add_parser("release-notes")
    release.add_argument("--tag", required=True)
    release.add_argument("--existing", default="")
    args = parser.parse_args()
    try:
        if args.command == "check-pr":
            check_pr(args.base)
        else:
            sys.stdout.write(release_notes(args.tag, args.existing))
    except (ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Changelog check failed: {error}\n")


if __name__ == "__main__":
    main()
