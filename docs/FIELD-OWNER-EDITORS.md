# Field owner editors

Use wpessential_field_secret_references to supply a map of ref:slug identifiers to display labels for administrators. Never pass actual secrets. An absent provider preserves the old reference. Hidden fields submit the configured fixed value. Neither setting is exposed by the field REST switch.

On post edit screens select Connect or Disconnect and supply the target ID. Set the published post-source relation UUID in the builder. Operations require the Relations owner and the current group revision. The field stores no duplicate edges in post metadata.

Flexible Content supports comma-separated layout names with a shared subfield schema. Clone stores an embedded schema. Both need configured subfields before publication. Tab separates rows on screens loading the shared toolkit, with plain headings as fallback. Image Select takes attachment ID and label pairs. Choose only images you can read.

Scan orphan edges in pages of 100. Start with an empty position, then use the next UUID from the report. A read-only scan never deletes edges. Confirm cleanup separately. The repair transaction checks surviving endpoints and minimum bounds. CSV downloads use revision-checked batches of 100 with a continuation tied to the WordPress session, query, selected columns and site. Use stable sorting and avoid concurrent writes during export.

For a clone, use Copy subfields from an existing group before adding manual subfields. The copy gets independent identities. Group and repeater imports accept one level of native scalar children. Review excluded provider properties before saving.
