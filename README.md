# WPEssential Pro

**2026-12-02 — Custom Code ownership:** Custom Code, including its planned editor, workflow and AI-Native features, belongs entirely to the Free plugin. Pro has no Custom Code extension or entitlement split.

Premium module add-on for the [WPEssential](https://github.com/Vertex-Systems-Network/wpessential) WordPress platform.
The WordPress plugin header declares `Requires Plugins: wpessential`: Pro never runs without the Free plugin.

This repository was split out of the Free monorepo with full git history for every Pro file
(Free `main @ ba3621e5`). The packaged `wpessential-pro.zip` built here is byte-for-byte identical to the
ZIP the monorepo produced before the split.

## What lives where

| Repository | Contents |
|---|---|
| `Vertex-Systems-Network/wpessential` (Free) | `wpessential.php`, Platform/Kernel/Contracts/Bootstrap, Custom Post Types + Taxonomies modules, Core admin UI, WordPress.org package |
| `Vertex-Systems-Network/wpessential-pro` (this repo) | `wpessential-pro.php`, every other module under `frameworks/Modules/`, Pro admin entries (`fields`, `query`, `columns-runtime`, `custom-tables`), Pro tests, Free+Pro pair tooling |

## Local setup

Pro is developed against a Free checkout placed **beside** it:

```
workspace/
├── wpessential/       # git clone https://github.com/Vertex-Systems-Network/wpessential
└── wpessential-pro/   # this repository
```

```bash
composer update          # pulls wpessential/wpessential from ../wpessential (path repository)
vendor/bin/phpunit       # Pro unit suite
npm ci && npm run build:admin
php tools/release/build-pro-distributable.php   # -> artifacts/wpessential-pro.zip
```

Integration fixtures under `tests/Integration/` load Free classes through `tests/Integration/free-root.php`.
It reads `WPE_FREE_ROOT` and defaults to `../wpessential`.

## CI

Every workflow checks out the Free repository and moves it to `../wpessential` before it runs.

- Repository variable `WPE_FREE_REF`: the Free branch, tag or SHA to test against. The default is `main`.
- Secret `WPE_FREE_REPO_TOKEN`: a read-only token. It is only needed if the Free repository is private.

| Workflow | Purpose |
|---|---|
| `pro-ci.yml` | Lint, unit tests, admin build/typecheck/lint, deterministic Pro ZIP, ZIP boundary, packaged Free+Pro bootstrap pairs |
| `pro-platform-compatibility.yml` | Roles / Fields / Dashboard Widgets persistence on the WordPress × PHP × DB matrix |
| `custom-tables-r1-execution.yml`, `relations-edge-persistence.yml`, `query-native-execution-reference.yml`, `listings-reference-application.yml`, `status-reference-application.yml`, `multisite-runtime.yml`, `taxonomy-role-impact.yml` | Module runtime fixtures moved from the Free repo |

## P-006 evidence tooling

`tools/p006/` and `tools/release/p006-*` are the historical Free/Pro pair evidence harnesses.
They were written for the monorepo layout and some of them call `tools/release/build-free-pro-distributables.php`.
To re-run one, point it at the Free checkout first.

## License

GPL-3.0-or-later.

## Shared builder integration

Admin Columns and Custom Fields use Free's public builderV1 listing, workspace, session and submit bindings when version 1 is present. Older Free builds retain the original editor and table path. Pro still owns its field controls, validation requests, lifecycle, previews and revision checks. The builder job in wp-env-audit pairs these screens with Free #1758 and checks clean and edited navigation before discard.

## Editor panels

With Free #1759, open a saved Field Group or Column Set and choose Revision history. Expand a revision to compare with current values. Restore to draft loads values without saving. The next save uses the active record ID, revision and lifecycle. Previously anonymous saves may lack attribution.

Export JSON downloads an editor template, without post values or query rows. Use Import JSON with a unique group_key or view_key, or choose Duplicate as draft. Preview first. Creation uses the module's existing save ability in draft status and does not replace the open editor. Reload the listing to see the new draft. Check copied storage keys and references before publishing. The original builderV1 and earlier installations keep the existing UI when mountEditor is unavailable.

## Native admin screens

Relations uses the shared workspace for definition editing and a searchable, sortable listing. Connection changes still use their separate WordPress form. Query supports JSON file save and load plus an authenticated preview of readable published posts. Type and status are fixed for preview. Custom Tables enhances the definition list without changing the review, approval, revalidation or verified backup requirements.

Call mountNativeWorkspace with the existing form and action nodes. Call mountNativeList after inserting a populated table, passing stable keys in header order. Leave empty states and older installations without builderV1 on their native paths. Reverting these presentation adapters requires no data conversion.

## Admin workflows in #50

Open the enabled module in Free #1760 or use its submenu. Dynamic Listings saves a personal date order, date visibility and page size on the current site. Roles shows explicit allow, deny and absent values, without changing grants. Dashboard Widgets creates inactive text drafts with a trusted component. Custom Tables links to the existing definition builder. Saving a definition does not execute database changes.

Save my query keeps one verified Query request per site and account. Saving replaces that account’s prior request after confirmation. Remove saved query deletes it and leaves local edits intact. Only semantic settings are saved, never preview rows. JSON downloads remain local. Only open trusted drafts. File loading validates the shape and asks before replacing local edits. Preview uses the canonical Query consumer, a nonce, current-site permissions and individual post checks. No public endpoint or automatic publication is introduced.

## Admin option review

See [the option inventory](docs/ADMIN-OPTION-RECHECK.md) for historical identifiers, current review points and verification boundaries.
