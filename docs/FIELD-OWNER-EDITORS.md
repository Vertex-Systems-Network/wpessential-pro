# Field owner editors

Use wpessential_field_secret_references to supply a map of ref:slug identifiers to display labels for administrators. Never pass actual secrets. An absent provider preserves the old reference. Hidden fields submit the configured fixed value. Neither setting is exposed by the field REST switch.

On post edit screens select Connect or Disconnect and supply the target ID. Set the published post-source relation UUID in the builder. Operations require the Relations owner and the current group revision. The field stores no duplicate edges in post metadata.

Flexible Content supports comma-separated layout names with a shared subfield schema. Clone stores an embedded schema. Both need configured subfields before publication. Tab separates rows on screens loading the shared toolkit, with plain headings as fallback. Image Select takes attachment ID and label pairs. Choose only images you can read.
