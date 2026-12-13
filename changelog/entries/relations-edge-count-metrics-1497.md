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

- Explicitly activate Pro and Contact Form 7, then verify the local Pro trial entitlement and compatibility preflight before the Free + Pro WordPress audit.

#### Exact-head E2E follow-up

- Hover the field-name cell before clicking row actions so the browser test exercises the UI's hover-revealed controls.

- Follow-up: hover the field group row before using its hover-revealed row actions.

#### Exact-head E2E follow-up

- Hover the field-name cell before activating its hover-revealed row action.


#### Exact-head E2E follow-up

- Rerun the complete Free + Pro workflow after consolidating the hover-cell test adjustment with its changelog note.

- Follow-up: target the Custom Fields name cell in shared Free + Pro row-action coverage.

- Follow-up: rerun the shared Free + Pro audit with the merged Free builder row-action hit-testing fix.

- Follow-up: assert the listing's visible `Active` label after publishing a field group.
