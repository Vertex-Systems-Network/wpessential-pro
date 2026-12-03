# Admin Columns bounded text truncation

## Changed

- Added an optional per-column maximum character count from 1 to 500.
- Persisted the setting through the Admin Columns definition normalizer and editor.
- Applied truncation to the row preview using text-only DOM output; the full value remains available through the native title tooltip.

## Scope

- Preview presentation only; underlying values and Fields write payloads remain unchanged.
- Does not add HTML rendering, export behavior, or new data sources.
