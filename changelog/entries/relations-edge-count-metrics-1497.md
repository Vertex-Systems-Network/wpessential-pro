# Relations edge-count metrics

## Changed

- Added a scoped total edge count query for a single Relation definition.
- Included the count in existing Relation diagnostics and the saved Relations list.
- Kept the count inside the registered site/network scope and reused the shared database adapter.

## Scope

- Read-only count metric; no deletion, repair, bulk mutation, or option authoring was added.
- Remaining #1497 options stay blocked until their owning runtime services exist.


#### Exact-head E2E follow-up

- Canonicalize object key order in JSON-backed Site Kit payload comparisons so the reload audit checks saved values rather than serialization order.

## CI

- Set and report the local Pro trial entitlement and compatibility preflight before the Free + Pro WordPress audit so premium admin routes are tested with the intended trial state.
