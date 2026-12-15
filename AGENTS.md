# WPEssential Pro — AI engineering entry point

Before creating or updating any module, read this repository's existing development documentation and the canonical Free engineering contract:
https://github.com/Vertex-Systems-Network/wpessential/blob/main/AGENTS.md

## Mandatory common admin UI contract
Read and apply the owner-required plan before every new module or existing module update:
https://github.com/Vertex-Systems-Network/wpessential/blob/main/docs/IMPLEMENTATION/COMMON-SCHEMA-ADMIN-UI-PLAN.md

- Audit and extend existing components first. Free owns reusable UI; Pro extends compatible public registries/adapters without duplicating core components, CSS or bundles.
- Preserve approved CPT/Taxonomy visuals and behavior. Capture before/after evidence and test visual differences; build success alone is not visual verification.
- Use versioned validated JSON-compatible configuration for fields, columns, filters, settings and actions. Stored JSON must contain trusted IDs rather than executable callbacks or raw components.
- Extend the existing common listing and CPT/Taxonomy editor. Share search, filtering, selection, pagination, lifecycle actions, modal/drawer and feedback state.
- Register reusable additions centrally and document practical configuration examples. Implement actual module needs rather than speculative controls.
- Complete each option's render/edit/validate/save/retrieve/display/applicable execution/reset/delete lifecycle, with server permissions, sanitization, storage, revisions, compatibility and cache invalidation.
- Preserve existing records/preferences, module capabilities, licensing and paid functionality ownership.
- Prioritize Custom Code then Admin Columns while respecting dependencies. Continue independent work during CI, return to failures, and never bypass required checks.
- Commit changes with incremental changelog and documentation. Report exact PR/commit/checks, component/module status, visual evidence, blockers and pending work truthfully.
- This contract is mandatory for updates as well as new modules; existing module-specific markup does not justify further duplication.

## Current reusable integration evidence
Admin Columns shared-list integration merged in #44 (source head bfbaefc8e34b74e090fdb746c8cd6c0a622ade0d; merge ee3df2dc51a7e226b8435bbfbbaec207ba6abead). Its six workflows passed, including Free+Pro WordPress E2E. This establishes a bounded saved-view lifecycle integration, not full schema migration or visual parity certification.
