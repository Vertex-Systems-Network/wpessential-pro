# Field structure import profiles

- Preview CMB2, Pods, Carbon Fields, Smart Custom Fields, Custom Field Suite, ACF Extended, Piklist and Toolset Types field lists supplied as JSON. The dialog shows a source-specific example. Review omitted keys before appending.
- For CMB2 use id/name, for Piklist field/label, for Toolset slug/name and for the other new profiles name/label. Include type on each record. For example a CMB2 list can contain {"id":"contact","name":"Contact","type":"text_email"}.
- These profiles map basic structures. They do not run source plugins, import PHP definitions, migrate values or grant access. Test fixtures exercise JSON mapping, preview cancellation, reopening field identities, revision policy, CPT support flags and server validation of email and URL values.
- Validate the selected profile before resolving the key and label properties, including under strict TypeScript indexed access.
