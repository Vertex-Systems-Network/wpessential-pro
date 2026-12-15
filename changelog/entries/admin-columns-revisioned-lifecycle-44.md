# Admin Columns revisioned lifecycle

## Changed

- Added revision checked Trash, Restore, and permanent delete services and UI Ability routes for owned Column Set definitions.
- Trash disables a published View, restore returns it as a draft, and permanent deletion requires the current revision and Trash state.
- Added row-level Trash, Restore, and permanent delete actions to the shared saved Views table with shared confirmation dialogs.
- Added common bulk selection/actions for Activate, Deactivate, Move to Trash, Restore, and permanent delete, scoped to each lifecycle view.
- Reused the Free shared `rowActions`, `markRow`, and `runLifecycle` helpers for consistent row state and confirmations.
- Added service and route registration coverage for the lifecycle actions.

## Scope

- Permanent delete rejects non-trashed definitions, stale revisions, and definitions outside the Admin Columns owner/type.
- The shared Definition repository remains the only persistence boundary.
