# Admin Columns list status actions

## Changed

- Added row-level Activate/Deactivate actions to the shared saved Column Set table.
- Status changes use the existing Admin Columns status Ability with the row's expected revision.
- Validate the returned definition identity, next revision, status, and immutable View key before updating the list.

## Scope

- No Trash or permanent deletion behavior is implied by these status actions.
- Stale or malformed responses leave the displayed saved revision unchanged.
- Update the browser audit to activate the saved View through its stable open-action data hook.
- Align lifecycle button selectors with the shared UI's hyphenated data attributes so saved-row actions are renamed and wired correctly.

- Exercise the shared row hover before clicking Open in the saved Column Set E2E scenario; shared actions intentionally disable pointer events until hover/focus. Verification pending on this commit.
