# Custom Code Pro — AI-Native development plan V1

Status: planned; no Pro execution or entitlement feature is claimed. Owner direction: 2026-12-02. Free's independent `custom-code` module, snippet storage and safe baseline are the source of truth. Pro extends that module only when Free is installed and the premium entitlement passes. Pro must not create a second snippet runner.

## Proposed premium stages

1. Shared contract: use Free snippet IDs, validation, location rules and safe mode. Add versioned extension hooks and a compatibility test against the minimum supported Free version.
2. Workflow: reusable snippet libraries, staged drafts, revision history and diff/restore, import/export with dry-run conflict resolution, advanced display rules, schedules, and team review. Each write has capability checks and an audit event.
3. AI-Native: read/list/schema tools, draft proposals, static validation, scope and page impact preview, explicit human approval to apply, rollback, and policy/entitlement gates. Bulk proposals and advanced impact analysis are Pro features. Never let an AI tool silently publish executable code.
4. Release gates: paired Free+Pro E2E for module on/off, no duplicate output, Free-only compatibility, upgrade/downgrade preservation, safe mode, role enforcement, draft restore and AI approval flow.

PHP execution remains excluded. A dedicated security ADR and recovery design must resolve ADR-0004/ADR-0193 before an executor is considered; entitlement alone does not authorize it. Unsupported stored rows remain inert.

Product references supplied by the owner: https://wordpress.org/plugins/insert-headers-and-footers/ ; https://wordpress.org/plugins/code-snippets/ ; https://wordpress.org/plugins/wp-coder/
