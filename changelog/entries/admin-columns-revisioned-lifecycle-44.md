# Admin Columns revisioned lifecycle backend

## Changed

- Added revision checked Trash, Restore, and permanent delete services and UI Ability routes for owned Column Set definitions.
- Trash disables a published View, restore returns it as a draft, and permanent deletion requires the current revision and Trash state.
- Added service and route registration coverage for the new lifecycle actions.

## Scope

- The list UI wiring for these routes is a follow-up increment.
- The shared Definition repository remains the only persistence boundary.
