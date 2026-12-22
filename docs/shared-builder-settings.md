# Column Sets and Field Groups

Both lists supply version 1 listingSchema data to the Free table API. The table IDs remain wpessential-columns-saved-views and wpessential-fields-table. Column order matches the data cells before bulk selection. Required columns stay available. For example, a numeric revision column uses `{ "key": "revision", "label": "Revision", "sort": "number", "visible": true }`.

Open Table settings, hide Revision and reload. Reset to Default restores it. This changes per-user display preferences only. Older Free releases ignore the new option and keep their existing controls. The paired WordPress test checks both lists before continuing to open the saved view and publish the field group.
