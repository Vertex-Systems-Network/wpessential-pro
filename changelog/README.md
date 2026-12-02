# Changelog entries

Every pull request must add one new Markdown file under `changelog/entries/`. Use a descriptive lowercase, hyphenated filename, a `#` heading, and at least one user-facing `-` bullet. Include migration or compatibility notes when they matter.

The `changelog` pull request check enforces this rule. Tagged `v*` releases collect every new entry since the previous reachable `v*` tag and add them to the GitHub release notes. The release build fails if it cannot collect entries. Entries remain in Git history, so each release includes only changes merged since the preceding tag.
