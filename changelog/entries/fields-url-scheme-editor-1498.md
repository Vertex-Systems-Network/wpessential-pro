# Fields URL allowed-scheme editor

## Changed

- Exposed the existing `allowed_schemes` runtime setting for URL fields in the Fields editor.
- Validate one or two certified URI scheme tokens in the browser and block save while the authored list is invalid.
- Default new or unset URL settings to the runtime's existing `http` and `https` policy.

## Scope

- No new URL execution, link rendering, or REST schema behavior.
- The existing `FieldValueNormalizer` remains the authority when values are stored.


#### Exact-head E2E follow-up

- Canonicalize object key order in JSON-backed Site Kit payload comparisons so the reload audit checks saved values rather than serialization order.
- PR #42 merged while this PR was green on its prior base. Refresh exact-head required checks on the updated `main` merge ref before merging this change.

- Follow-up: initialize the local Pro trial entitlement and activate Contact Form 7 before the combined WordPress E2E audit.

- Follow-up: hover the field-name cell before clicking row actions so browser tests exercise the hover-revealed controls.

- Follow-up: hover the field group row before using its hover-revealed row actions.

#### Exact-head E2E follow-up

- Hover the field-name cell before activating its hover-revealed row action.


#### Exact-head E2E follow-up

- Rerun the complete Free + Pro workflow after consolidating the hover-cell test adjustment with its changelog note.

- Follow-up: target the Custom Fields name cell in shared Free + Pro row-action coverage.

- Follow-up: rerun the shared Free + Pro audit with the merged Free builder row-action hit-testing fix.

- Follow-up: assert the listing's visible `Active` label after publishing a field group.
