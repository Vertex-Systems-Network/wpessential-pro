# Admin option review

All 634 historical Pro candidates were matched to versioned Free source projections at 7fcc2748d5042b7c677ab27a2c2feee7339c5742. The 16 CPT candidates remain in Free. Classification describes the contract, not release status. An alias or control still requires persistence and runtime verification.

- Fields has 402 authored mappings, 71 WPE_EXCEED, 25 provider mappings and 2 diagnostic entries. FieldAdminCatalogProjector currently exposes 18 editable types. The contract requires separate runtime support beyond the native type set. Unsupported structures must survive editing unchanged.
- Admin Columns has 51 authored mappings, 19 WPE_EXCEED, 16 integration entries, 14 diagnostics, 4 provider mappings and 3 preferences. Only normalized layout keys persist. JSON transfers are templates, not live rows.
- Relations has 4 authored mappings, 16 WPE_EXCEED, 4 diagnostics and 3 provider mappings. Keep unsupported publication policies blocked. The list obtains edge counts and issue details from the authorized diagnostics handler.
- WPE_EXCEED describes requested extensions. Provider mappings require an installed integration. Diagnostics and security guarantees must not be presented as freely editable switches.

Source locations are Free config/product/option-contracts/{fields,columns}.json and config/product/option-contract-projections/relations/*.json. Fields aliases refer to fields-settings.ts, fields.ts and visibility.ts. Column controls are in columns.ts and columns-runtime.ts. See RelationRuntimePolicySupport for the publication restrictions.

## Import field structure

In a field group choose **Import field structure**, select the source and paste a JSON array or group with a fields array. ACF and Secure Custom Fields use name/label, Meta Box uses id/name, JetEngine uses name/title and Redux uses id/title. Supply type text, textarea, number, email, url, color, range, select or radio. Review required flags, text bounds, trimming, numeric bounds, integer settings, static choices and multi-select in the preview. The color_picker alias maps to color. Review the keys and append to the draft. The normal validation and save actions still apply. The import transfers no values, location rules, default values, provider callbacks or access settings. Unsupported types or duplicate keys stop the entire batch.

## Browser evidence

The paired admin audit reads the plugin registry inside WordPress, follows all 650 source projections and checks for 613 mapped entries and 37 entries without a standalone atomic control. This count tests contract delivery. It does not measure end-to-end behavior. The admin audit publishes results.json for the original 650 IDs. Equal non-empty entered and restored controls are recorded by screen. A preview is separate from saved settings. Unverified rows require independent runtime evidence. The inventory does not certify a provider or a complete lifecycle.

## fields (500)

| Historical ID | Contract classification | Canonical IDs | Control or boundary |
|---|---|---|---|
| fields.compat_acf_import | AUTHORED_ATOMIC | fields.compat_acf_import | Basic JSON structure import, review required for provider settings |
| fields.compat_scf_import | AUTHORED_ATOMIC | fields.compat_scf_import | Basic JSON structure import, review required for provider settings |
| fields.compat_metabox_import | AUTHORED_ATOMIC | fields.compat_metabox_import | Basic JSON structure import, review required for provider settings |
| fields.compat_jetengine_import | AUTHORED_ATOMIC | fields.compat_jetengine_import | Basic JSON structure import, review required for provider settings |
| fields.compat_redux_import | AUTHORED_ATOMIC | fields.compat_redux_import | Basic JSON structure import, review required for provider settings |
| fields.exceed_schema_diff | WPE_EXCEED | fields.exceed_schema_diff | Field changes by identity |
| fields.exceed_usage_graph | WPE_EXCEED | fields.exceed_usage_graph | Field Usage & Dependency Graph |
| fields.exceed_storage_preview | WPE_EXCEED | fields.exceed_storage_preview | Draft storage keys |
| fields.exceed_queryability | WPE_EXCEED | fields.exceed_queryability | Queryability Diagnostic |
| fields.exceed_index_recommendation | WPE_EXCEED | fields.exceed_index_recommendation | Index Recommendation |
| fields.exceed_performance_budget | WPE_EXCEED | fields.exceed_performance_budget | Field Group Performance Budget |
| fields.exceed_nesting_warning | WPE_EXCEED | fields.exceed_nesting_warning | Nested Structure Complexity Warning |
| fields.exceed_migration_plan | WPE_EXCEED | fields.exceed_migration_plan | Schema Migration Plan |
| fields.exceed_rollback | WPE_EXCEED | fields.exceed_rollback | Field Schema Rollback |
| fields.exceed_presets | WPE_EXCEED | fields.exceed_presets | Field Schema Presets |
| fields.exceed_ai_generate | WPE_EXCEED | fields.exceed_ai_generate | AI-Assisted Field Schema Draft |
| fields.exceed_ai_review | WPE_EXCEED | fields.exceed_ai_review | Human Approval for AI Field Changes |
| fields.exceed_search_settings | WPE_EXCEED | fields.exceed_search_settings | Find Setting / Field Option Search |
| fields.exceed_effective_contract | WPE_EXCEED | fields.exceed_effective_contract | Effective Field Contract Preview |
| fields.exceed_roundtrip_test | WPE_EXCEED | fields.exceed_roundtrip_test | Field Round-Trip Test Harness |
| fields.behavior.repeat_clone | AUTHORED_ATOMIC | fields.behavior.repeat_clone | cloneable |
| fields.behavior.repeat_sort | AUTHORED_ATOMIC | fields.behavior.repeat_sort | sortable |
| fields.behavior.repeat_default | AUTHORED_ATOMIC | fields.behavior.repeat_default | clone_default |
| fields.behavior.repeat_as_multiple | AUTHORED_ATOMIC | fields.behavior.repeat_as_multiple | clone_as_multiple |
| fields.behavior.repeat_min | AUTHORED_ATOMIC | fields.behavior.repeat_min | min_clones |
| fields.behavior.repeat_max | AUTHORED_ATOMIC | fields.behavior.repeat_max | max_clones |
| fields.behavior.repeat_add_button | AUTHORED_ATOMIC | fields.behavior.repeat_add_button | add_button_label |
| fields.behavior.repeat_empty_start | AUTHORED_ATOMIC | fields.behavior.repeat_empty_start | clone_empty_start |
| fields.behavior.conditional_enabled | AUTHORED_ATOMIC | fields.behavior.conditional_enabled | Runtime review required for Conditional Logic Enabled |
| fields.behavior.conditional_action | AUTHORED_ATOMIC | fields.behavior.conditional_action | Runtime review required for Show / Hide Action |
| fields.behavior.conditional_match | AUTHORED_ATOMIC | fields.behavior.conditional_match | Runtime review required for All / Any Match |
| fields.behavior.conditional_groups | AUTHORED_ATOMIC | fields.behavior.conditional_groups | conditionsEditor, OR groups of AND rules |
| fields.behavior.conditional_field | AUTHORED_ATOMIC | fields.behavior.conditional_field | conditionsEditor field key |
| fields.behavior.conditional_operator | AUTHORED_ATOMIC | fields.behavior.conditional_operator | conditionsEditor operator |
| fields.behavior.conditional_value | AUTHORED_ATOMIC | fields.behavior.conditional_value | conditionsEditor value |
| fields.behavior.conditional_provider | COMPATIBILITY_PROVIDER_MAPPING | fields.behavior.conditional_provider | Registered Condition Provider |
| fields.behavior.validation_required | AUTHORED_ATOMIC | fields.field.required | required |
| fields.behavior.validation_min | AUTHORED_ATOMIC | fields.behavior.validation_min | min |
| fields.behavior.validation_max | AUTHORED_ATOMIC | fields.behavior.validation_max | max |
| fields.behavior.validation_min_length | AUTHORED_ATOMIC | fields.behavior.validation_min_length | min_length |
| fields.behavior.validation_max_length | AUTHORED_ATOMIC | fields.behavior.validation_max_length | max_length |
| fields.behavior.validation_pattern | AUTHORED_ATOMIC | fields.behavior.validation_pattern | Runtime review required for Pattern / Regex |
| fields.behavior.validation_email | AUTHORED_ATOMIC | fields.behavior.validation_email | Runtime review required for Email Validation |
| fields.behavior.validation_url | AUTHORED_ATOMIC | fields.behavior.validation_url | Runtime review required for URL Validation |
| fields.behavior.validation_file_size | AUTHORED_ATOMIC | fields.behavior.validation_file_size | Runtime review required for File Size Validation |
| fields.behavior.validation_mime | AUTHORED_ATOMIC | fields.behavior.validation_mime | Runtime review required for MIME Validation |
| fields.behavior.validation_custom_provider | COMPATIBILITY_PROVIDER_MAPPING | fields.behavior.validation_custom_provider | Registered Validation Provider |
| fields.behavior.sanitize_provider | COMPATIBILITY_PROVIDER_MAPPING | fields.behavior.sanitize_provider | Registered Sanitization Provider |
| fields.behavior.choices_static | AUTHORED_ATOMIC | fields.behavior.choices_static | Choices list |
| fields.behavior.choices_dynamic | COMPATIBILITY_PROVIDER_MAPPING | fields.behavior.choices_dynamic | Dynamic Choice Provider |
| fields.behavior.choices_query | WPE_EXCEED | fields.behavior.choices_query | Query Builder Choice Source |
| fields.behavior.html_attributes | AUTHORED_ATOMIC | fields.behavior.html_attributes | Runtime review required for Typed HTML Attributes |
| fields.behavior.storage_single | AUTHORED_ATOMIC | fields.behavior.storage_single | Runtime review required for Single Meta Value |
| fields.behavior.storage_multiple | AUTHORED_ATOMIC | fields.behavior.storage_multiple | clone_as_multiple |
| fields.behavior.storage_serialized | AUTHORED_ATOMIC | fields.behavior.storage_serialized | Runtime review required for Serialized / JSON Aggregate |
| fields.behavior.storage_custom_table | AUTHORED_ATOMIC | fields.behavior.storage_custom_table | Runtime review required for Custom Table Storage |
| fields.behavior.storage_indexing | WPE_EXCEED | fields.behavior.storage_indexing | Indexing Policy |
| fields.behavior.storage_encryption | WPE_EXCEED | fields.behavior.storage_encryption | Encrypted Value Storage |
| fields.behavior.storage_revisions | AUTHORED_ATOMIC | fields.behavior.storage_revisions | Keep values in post revisions |
| fields.behavior.rest_auth | AUTHORED_ATOMIC | fields.behavior.rest_auth | Runtime review required for REST Capability / Authorization |
| fields.behavior.value_raw | AUTHORED_ATOMIC | fields.behavior.value_raw | Runtime review required for Raw Stored Value |
| fields.behavior.value_formatted | EFFECTIVE_OR_DIAGNOSTIC | fields.field.format_value | Format Value on Read |
| fields.behavior.value_escape | EFFECTIVE_OR_DIAGNOSTIC | fields.field.escape_html | Escape HTML on Output |
| fields.compat.pods_import | AUTHORED_ATOMIC | fields.compat.pods_import | No provider-specific runtime evidence |
| fields.compat.cmb2_import | AUTHORED_ATOMIC | fields.compat.cmb2_import | No provider-specific runtime evidence |
| fields.compat.carbon_fields_import | AUTHORED_ATOMIC | fields.compat.carbon_fields_import | No provider-specific runtime evidence |
| fields.compat.fieldmanager_import | AUTHORED_ATOMIC | fields.compat.fieldmanager_import | No provider-specific runtime evidence |
| fields.compat.smart_custom_fields_import | AUTHORED_ATOMIC | fields.compat.smart_custom_fields_import | No provider-specific runtime evidence |
| fields.compat.wck_import | AUTHORED_ATOMIC | fields.compat.wck_import | No provider-specific runtime evidence |
| fields.compat.cfs_atshift_import | AUTHORED_ATOMIC | fields.compat.cfs_atshift_import | No provider-specific runtime evidence |
| fields.compat.modern_fields_import | AUTHORED_ATOMIC | fields.compat.modern_fields_import | No provider-specific runtime evidence |
| fields.compat.codeideal_open_fields_import | AUTHORED_ATOMIC | fields.compat.codeideal_open_fields_import | No provider-specific runtime evidence |
| fields.compat.native_custom_fields_import | AUTHORED_ATOMIC | fields.compat.native_custom_fields_import | No provider-specific runtime evidence |
| fields.compat.onemeta_import | AUTHORED_ATOMIC | fields.compat.onemeta_import | No provider-specific runtime evidence |
| fields.compat.ozy_custom_fields_import | AUTHORED_ATOMIC | fields.compat.ozy_custom_fields_import | No provider-specific runtime evidence |
| fields.compat.fieldforge_import | AUTHORED_ATOMIC | fields.compat.fieldforge_import | No provider-specific runtime evidence |
| fields.compat.acf_extended_import | AUTHORED_ATOMIC | fields.compat.acf_extended_import | No provider-specific runtime evidence |
| fields.compat.massoftind_import | AUTHORED_ATOMIC | fields.compat.massoftind_import | No provider-specific runtime evidence |
| fields.compat.cptify_import | AUTHORED_ATOMIC | fields.compat.cptify_import | No provider-specific runtime evidence |
| fields.compat.yaml_custom_fields_import | AUTHORED_ATOMIC | fields.compat.yaml_custom_fields_import | No provider-specific runtime evidence |
| fields.compat.piklist_import | AUTHORED_ATOMIC | fields.compat.piklist_import | No provider-specific runtime evidence |
| fields.compat.toolset_types_import | AUTHORED_ATOMIC | fields.compat.toolset_types_import | No provider-specific runtime evidence |
| fields.compat.acpt_import | AUTHORED_ATOMIC | fields.compat.acpt_import | No provider-specific runtime evidence |
| fields.compat.api_aliases | WPE_EXCEED | fields.compat.api_aliases | Preserve Known Template API Aliases During Migration |
| fields.compat.mapping_preview | WPE_EXCEED | fields.compat.mapping_preview | Source-to-WPE Field Mapping Preview |
| fields.compat.value_migration | WPE_EXCEED | fields.compat.value_migration | Field Value Migration |
| fields.compat.unknown_preserve | WPE_EXCEED | fields.compat.unknown_preserve | Preserve Unknown Source Options for Review |
| fields.compat.dry_run | WPE_EXCEED | fields.compat.dry_run | Migration Dry Run |
| fields.compat.source_lock | WPE_EXCEED | fields.compat.source_lock | Source Schema Snapshot Before Migration |
| fields.exceed2.stable_field_aliases | WPE_EXCEED | fields.exceed2.stable_field_aliases | Stable Field Aliases / Rename Map |
| fields.exceed2.deprecation_window | WPE_EXCEED | fields.exceed2.deprecation_window | Field Deprecation Window |
| fields.exceed2.schema_precedence | WPE_EXCEED | fields.exceed2.schema_precedence | DB / JSON / PHP / YAML Source Precedence |
| fields.exceed2.drift_detection | WPE_EXCEED | fields.exceed2.drift_detection | Schema Drift Detection |
| fields.exceed2.conflict_resolution | WPE_EXCEED | fields.exceed2.conflict_resolution | Schema Conflict Resolution Preview |
| fields.exceed2.location_simulator | WPE_EXCEED | fields.exceed2.location_simulator | Location Rule Simulator |
| fields.exceed2.conditional_trace | WPE_EXCEED | fields.exceed2.conditional_trace | Conditional Logic Trace |
| fields.exceed2.access_matrix | WPE_EXCEED | fields.exceed2.access_matrix | Field Access Matrix Preview |
| fields.exceed2.data_preview | WPE_EXCEED | fields.exceed2.data_preview | Raw → Sanitized → Stored → Formatted Preview |
| fields.exceed2.field_health | WPE_EXCEED | fields.exceed2.field_health | Field Health / Misconfiguration Scanner |
| fields.exceed2.a11y_check | WPE_EXCEED | fields.exceed2.a11y_check | Field-control Accessibility Contract Check |
| fields.exceed2.safe_formula_ast | WPE_EXCEED | fields.exceed2.safe_formula_ast | Sandboxed Typed Formula AST |
| fields.exceed2.computed_provider | WPE_EXCEED | fields.exceed2.computed_provider | Registered Computed-value Provider |
| fields.exceed2.choice_cache | WPE_EXCEED | fields.exceed2.choice_cache | Dynamic Choice Source Cache Policy |
| fields.exceed2.choice_pagination | WPE_EXCEED | fields.exceed2.choice_pagination | Dynamic Choice Pagination / Cursor Policy |
| fields.exceed2.relation_budget | WPE_EXCEED | fields.exceed2.relation_budget | Relationship Search Query Budget |
| fields.exceed2.field_cache | WPE_EXCEED | fields.exceed2.field_cache | Per-field Cache Policy |
| fields.exceed2.field_index | WPE_EXCEED | fields.exceed2.field_index | Per-field Index Policy |
| fields.exceed2.dual_read | WPE_EXCEED | fields.exceed2.dual_read | Storage Migration Dual-read Window |
| fields.exceed2.dual_write | WPE_EXCEED | fields.exceed2.dual_write | Storage Migration Dual-write Window |
| fields.exceed2.cutover_guard | WPE_EXCEED | fields.exceed2.cutover_guard | Validated Storage Cutover Guard |
| fields.exceed2.rollback_snapshot | WPE_EXCEED | fields.exceed2.rollback_snapshot | Pre-migration Value Snapshot |
| fields.exceed2.retention | WPE_EXCEED | fields.exceed2.retention | Field Retention Policy |
| fields.exceed2.masking | WPE_EXCEED | fields.exceed2.masking | Admin / API Value Masking Policy |
| fields.exceed2.write_once | WPE_EXCEED | fields.exceed2.write_once | Write-once / Immutable Value Policy |
| fields.exceed2.audit_changes | WPE_EXCEED | fields.exceed2.audit_changes | Per-field Change Audit Policy |
| fields.exceed2.cli_codegen | WPE_EXCEED | fields.exceed2.cli_codegen | WP-CLI Schema Generate / Validate / Migrate |
| fields.exceed2.fixture_generator | WPE_EXCEED | fields.exceed2.fixture_generator | Field Fixture Generator |
| fields.exceed2.contract_tests | WPE_EXCEED | fields.exceed2.contract_tests | Generated Field Contract Tests |
| fields.exceed2.provider_sdk | WPE_EXCEED | fields.exceed2.provider_sdk | Typed Field Provider SDK |
| fields.exceed2.extension_sandbox | WPE_EXCEED | fields.exceed2.extension_sandbox | Extension Capability Sandbox |
| fields.exceed2.binding_preview | WPE_EXCEED | fields.exceed2.binding_preview | Block Binding Preview |
| fields.exceed2.binding_policy | WPE_EXCEED | fields.exceed2.binding_policy | Per-context Block Binding Policy |
| fields.field.instructions | AUTHORED_ATOMIC | fields.field.instructions | fields.ts and FieldPostMetaBox.php |
| fields.field.format_value | AUTHORED_ATOMIC | fields.field.format_value | Runtime review required for Format Value on Read |
| fields.field.escape_html | AUTHORED_ATOMIC | fields.field.escape_html | Runtime review required for Escape HTML on Output |
| fields.field.ai_access | WPE_EXCEED | fields.field.ai_access | Allow AI Access |
| fields.field.ai_description | WPE_EXCEED | fields.field.ai_description | AI Semantic Description |
| fields.group.display_title | AUTHORED_ATOMIC | fields.group.display_title | Runtime review required for Editor Display Title |
| fields.group.autosave_policy | WPE_EXCEED | fields.group.autosave_policy | Autosave Policy |
| fields.group.location.group_operator | AUTHORED_ATOMIC | fields.group.location.group_operator | Runtime review required for Location Group Operator |
| fields.group.location.rule.parameter | AUTHORED_ATOMIC | fields.group.location.rule.parameter | visibility.ts source selector |
| fields.group.presentation.hide_screen | AUTHORED_ATOMIC | fields.group.presentation.hide_screen | Runtime review required for Hide Core Editor Elements |
| fields.longtail.native_meta_object_subtype | AUTHORED_ATOMIC | fields.longtail.native_meta_object_subtype | Runtime review required for Object Subtype Registration |
| fields.longtail.native_meta_rest_schema_items | AUTHORED_ATOMIC | fields.longtail.native_meta_rest_schema_items | Runtime review required for REST Schema Items for Array Meta |
| fields.longtail.native_meta_rest_prepare_provider | COMPATIBILITY_PROVIDER_MAPPING | fields.longtail.native_meta_rest_prepare_provider | Registered REST Prepare-value Provider |
| fields.longtail.native_meta_revisions_enabled | AUTHORED_ATOMIC | fields.longtail.native_meta_revisions_enabled | Runtime review required for Metadata Revisions Enabled |
| fields.longtail.native_meta_rest_custom_fields_dependency | AUTHORED_ATOMIC | fields.longtail.native_meta_rest_custom_fields_dependency | Runtime review required for Post Type Custom-fields Support Dependency for REST Meta |
| fields.longtail.block_binding_core_post_meta | AUTHORED_ATOMIC | fields.longtail.block_binding_core_post_meta | Runtime review required for Core Post Meta Binding Source |
| fields.longtail.block_binding_server_registration | AUTHORED_ATOMIC | fields.longtail.block_binding_server_registration | Runtime review required for Server-side Block Binding Source Registration |
| fields.longtail.block_binding_get_value_provider | COMPATIBILITY_PROVIDER_MAPPING | fields.longtail.block_binding_get_value_provider | Block Binding Get-value Provider |
| fields.longtail.block_binding_uses_context | AUTHORED_ATOMIC | fields.longtail.block_binding_uses_context | Runtime review required for Block Binding Source Context Requirements |
| fields.longtail.block_binding_editor_registration | AUTHORED_ATOMIC | fields.longtail.block_binding_editor_registration | Runtime review required for Editor-side Block Binding Source Registration |
| fields.longtail.block_binding_field_list_provider | COMPATIBILITY_PROVIDER_MAPPING | fields.longtail.block_binding_field_list_provider | Editor Field-list Provider |
| fields.longtail.block_binding_get_values_provider | COMPATIBILITY_PROVIDER_MAPPING | fields.longtail.block_binding_get_values_provider | Editor Get-values Provider |
| fields.longtail.block_binding_set_values_provider | COMPATIBILITY_PROVIDER_MAPPING | fields.longtail.block_binding_set_values_provider | Editor Set-values Provider |
| fields.longtail.block_binding_can_edit_provider | COMPATIBILITY_PROVIDER_MAPPING | fields.longtail.block_binding_can_edit_provider | Editor Binding Edit-authorization Provider |
| fields.longtail.block_binding_attribute_compatibility | AUTHORED_ATOMIC | fields.longtail.block_binding_attribute_compatibility | Basic JSON structure import, review required for provider settings |
| fields.longtail.block_binding_protected_key_restriction | AUTHORED_ATOMIC | fields.longtail.block_binding_protected_key_restriction | Runtime review required for Protected Meta Key Restriction |
| fields.longtail.block_binding_rest_registration_requirement | AUTHORED_ATOMIC | fields.longtail.block_binding_rest_registration_requirement | Runtime review required for REST-visible Meta Registration Requirement |
| fields.longtail.graphql_group_show | AUTHORED_ATOMIC | fields.longtail.graphql_group_show | Runtime review required for Expose Field Group to GraphQL |
| fields.longtail.graphql_group_field_name | AUTHORED_ATOMIC | fields.longtail.graphql_group_field_name | Runtime review required for GraphQL Field Group Field Name |
| fields.longtail.graphql_group_type_name | AUTHORED_ATOMIC | fields.longtail.graphql_group_type_name | Runtime review required for GraphQL Field Group Type Name |
| fields.longtail.graphql_group_map_location_types | AUTHORED_ATOMIC | fields.longtail.graphql_group_map_location_types | Runtime review required for Map GraphQL Types from Location Rules |
| fields.longtail.graphql_group_types | AUTHORED_ATOMIC | fields.longtail.graphql_group_types | Runtime review required for Explicit GraphQL Object Type Mapping |
| fields.longtail.graphql_field_show | AUTHORED_ATOMIC | fields.longtail.graphql_field_show | Runtime review required for Expose Field to GraphQL |
| fields.longtail.graphql_field_name | AUTHORED_ATOMIC | fields.longtail.graphql_field_name | Runtime review required for GraphQL Field Name |
| fields.longtail.graphql_field_description | AUTHORED_ATOMIC | fields.longtail.graphql_field_description | Runtime review required for GraphQL Field Description |
| fields.longtail.graphql_field_non_null | AUTHORED_ATOMIC | fields.longtail.graphql_field_non_null | Runtime review required for GraphQL Non-null Contract |
| fields.longtail.graphql_field_type_inference | AUTHORED_ATOMIC | fields.longtail.graphql_field_type_inference | Runtime review required for GraphQL Type Inference from Field Type |
| fields.longtail.graphql_custom_type_adapter | COMPATIBILITY_PROVIDER_MAPPING | fields.longtail.graphql_custom_type_adapter | Custom Field Type GraphQL Adapter |
| fields.longtail.network_settings_target | AUTHORED_ATOMIC | fields.longtail.network_settings_target | Runtime review required for Network Settings Field-group Target |
| fields.longtail.network_scope_enabled | AUTHORED_ATOMIC | fields.longtail.network_scope_enabled | Runtime review required for Network-wide Settings Scope |
| fields.longtail.network_scope_admin_menu | AUTHORED_ATOMIC | fields.longtail.network_scope_admin_menu | Runtime review required for Network Admin Menu Placement |
| fields.longtail.network_site_override_policy | WPE_EXCEED | fields.longtail.network_site_override_policy | Site Override Policy for Network Values |
| fields.longtail.network_effective_value_preview | WPE_EXCEED | fields.longtail.network_effective_value_preview | Network vs Site Effective-value Preview |
| fields.longtail.custom_table_name | AUTHORED_ATOMIC | fields.longtail.custom_table_name | Runtime review required for Custom Table Name |
| fields.longtail.custom_table_prefix | AUTHORED_ATOMIC | fields.longtail.custom_table_prefix | Runtime review required for Include WordPress Table Prefix |
| fields.longtail.custom_table_auto_create | AUTHORED_ATOMIC | fields.longtail.custom_table_auto_create | Runtime review required for Auto-create Custom Table |
| fields.longtail.custom_table_existing | AUTHORED_ATOMIC | fields.longtail.custom_table_existing | Runtime review required for Use Existing Custom Table |
| fields.longtail.custom_table_mapping | AUTHORED_ATOMIC | fields.longtail.custom_table_mapping | Runtime review required for Field-to-column Mapping |
| fields.longtail.custom_table_sql_type | AUTHORED_ATOMIC | fields.longtail.custom_table_sql_type | Runtime review required for Custom Table Column SQL Type |
| fields.longtail.custom_table_indexes | AUTHORED_ATOMIC | fields.longtail.custom_table_indexes | Runtime review required for Custom Table Index Keys |
| fields.longtail.custom_table_object_id | AUTHORED_ATOMIC | fields.longtail.custom_table_object_id | Runtime review required for Object ID Primary-key Mapping |
| fields.longtail.custom_table_group_serialization | AUTHORED_ATOMIC | fields.longtail.custom_table_group_serialization | Runtime review required for Top-level Group Value Serialization |
| fields.longtail.custom_table_model_target | AUTHORED_ATOMIC | fields.longtail.custom_table_model_target | Runtime review required for Custom Table Model / Data-object Target |
| fields.longtail.custom_content_type_target | AUTHORED_ATOMIC | fields.longtail.custom_content_type_target | Runtime review required for Custom Content Type Data-object Target |
| fields.longtail.metabox_global_override | AUTHORED_ATOMIC | fields.longtail.metabox_global_override | Runtime review required for Metabox Value Overrides Global Setting |
| fields.longtail.shared_option_key_override | AUTHORED_ATOMIC | fields.longtail.shared_option_key_override | Runtime review required for Shared Option Key Global / Local Override |
| fields.longtail.location_page_template | AUTHORED_ATOMIC | fields.longtail.location_page_template | Runtime review required for Page Template Location Rule |
| fields.longtail.location_post_format | AUTHORED_ATOMIC | fields.longtail.location_post_format | Runtime review required for Post Format Location Rule |
| fields.longtail.cmb2_attached_posts | AUTHORED_ATOMIC | fields.longtail.cmb2_attached_posts | Runtime review required for CMB2 Attached Posts Field Mapping |
| fields.longtail.cmb2_post_search | AUTHORED_ATOMIC | fields.longtail.cmb2_post_search | Runtime review required for CMB2 Post Search Field Mapping |
| fields.longtail.cmb2_ajax_object_search | AUTHORED_ATOMIC | fields.longtail.cmb2_ajax_object_search | Runtime review required for CMB2 AJAX Object Search Mapping |
| fields.market.field_unique | AUTHORED_ATOMIC | fields.market.field_unique | Runtime review required for Unique Value Constraint |
| fields.market.field_unique_scope | WPE_EXCEED | fields.market.field_unique_scope | Unique Constraint Scope |
| fields.market.access_view_roles | AUTHORED_ATOMIC | fields.market.access_view_roles | Runtime review required for Field View Roles |
| fields.market.access_edit_roles | AUTHORED_ATOMIC | fields.market.access_edit_roles | Runtime review required for Field Edit Roles |
| fields.market.access_view_cap | AUTHORED_ATOMIC | fields.market.access_view_cap | Runtime review required for Field View Capability |
| fields.market.access_edit_cap | AUTHORED_ATOMIC | fields.market.access_edit_cap | Runtime review required for Field Edit Capability |
| fields.market.access_mode | WPE_EXCEED | fields.market.access_mode | Denied Access Mode: Hide / Read-only / Mask |
| fields.market.group_access_roles | AUTHORED_ATOMIC | fields.market.group_access_roles | Runtime review required for Field Group Roles |
| fields.market.group_access_cap | AUTHORED_ATOMIC | fields.market.group_access_cap | Runtime review required for Field Group Capability |
| fields.market.counter_mode | AUTHORED_ATOMIC | fields.market.counter_mode | Runtime review required for Character / Word Counter |
| fields.market.counter_limit | AUTHORED_ATOMIC | fields.market.counter_limit | Runtime review required for Counter Limit |
| fields.market.counter_enforce | AUTHORED_ATOMIC | fields.market.counter_enforce | Runtime review required for Enforce Counter Limit |
| fields.market.counter_label | AUTHORED_ATOMIC | fields.market.counter_label | Runtime review required for Counter Label Template |
| fields.market.group_categories | AUTHORED_ATOMIC | fields.market.group_categories | Runtime review required for Field Group Categories / Tags |
| fields.market.group_custom_meta | AUTHORED_ATOMIC | fields.market.group_custom_meta | Runtime review required for Field Group Custom Metadata |
| fields.market.group_admin_note | AUTHORED_ATOMIC | fields.market.group_admin_note | Runtime review required for Administrator-only Note |
| fields.market.raw_inspector | WPE_EXCEED | fields.market.raw_inspector | Raw Configuration Inspector |
| fields.market.location_override | AUTHORED_ATOMIC | fields.market.location_override | Runtime review required for Per-location Field Setting Overrides |
| fields.market.location_override_rules | AUTHORED_ATOMIC | fields.market.location_override_rules | Runtime review required for Context Override Rules |
| fields.market.sync_json | AUTHORED_ATOMIC | fields.market.sync_json | Runtime review required for Local JSON Sync |
| fields.market.sync_php | AUTHORED_ATOMIC | fields.market.sync_php | Runtime review required for Generated PHP Sync |
| fields.market.sync_yaml | AUTHORED_ATOMIC | fields.market.sync_yaml | Runtime review required for YAML Schema Sync |
| fields.market.sync_save_path | AUTHORED_ATOMIC | fields.market.sync_save_path | Runtime review required for Schema Save Path |
| fields.market.sync_load_paths | AUTHORED_ATOMIC | fields.market.sync_load_paths | Runtime review required for Schema Load Paths |
| fields.market.sync_status | WPE_EXCEED | fields.market.sync_status | Sync / Drift Status |
| fields.market.sync_force | AUTHORED_ATOMIC | fields.market.sync_force | Runtime review required for Force Sync Policy |
| fields.market.sync_bulk | AUTHORED_ATOMIC | fields.market.sync_bulk | Runtime review required for Bulk Sync Changes |
| fields.market.code_preview | AUTHORED_ATOMIC | fields.market.code_preview | Runtime review required for Live PHP Code Preview |
| fields.market.export_php | AUTHORED_ATOMIC | fields.market.export_php | Runtime review required for Export Field Group as PHP |
| fields.market.export_json | AUTHORED_ATOMIC | fields.market.export_json | Runtime review required for Export Field Group as JSON |
| fields.market.export_yaml | AUTHORED_ATOMIC | fields.market.export_yaml | Runtime review required for Export Field Group as YAML |
| fields.market.block_bindable | AUTHORED_ATOMIC | fields.market.block_bindable | Runtime review required for Expose Field to Block Bindings |
| fields.market.field_value_block | AUTHORED_ATOMIC | fields.market.field_value_block | Runtime review required for Native Field Value Block |
| fields.market.group_as_block | AUTHORED_ATOMIC | fields.market.group_as_block | Runtime review required for Expose Field Group as Editor Block |
| fields.market.block_local_storage | AUTHORED_ATOMIC | fields.market.block_local_storage | Runtime review required for Block-local Value Storage |
| fields.market.group_live_preview | AUTHORED_ATOMIC | fields.market.group_live_preview | Runtime review required for Field Group Live Preview |
| fields.market.api_opt_in | WPE_EXCEED | fields.market.api_opt_in | API Exposure Opt-in / Opt-out Policy |
| fields.market.rest_generated_schema | AUTHORED_ATOMIC | fields.market.rest_generated_schema | Runtime review required for Generated REST Schema for Structured Values |
| fields.market.quick_edit | AUTHORED_ATOMIC | fields.market.quick_edit | Runtime review required for Quick Edit Support |
| fields.market.settings_changed | AUTHORED_ATOMIC | fields.market.settings_changed | Runtime review required for Changed-setting Indicator |
| fields.market.settings_reset | AUTHORED_ATOMIC | fields.market.settings_reset | Runtime review required for Per-setting / Section Reset |
| fields.market.extension_api | COMPATIBILITY_PROVIDER_MAPPING | fields.market.extension_api | Versioned Field-type Extension API |
| fields.market.relation_add_new | AUTHORED_ATOMIC | fields.market.relation_add_new | Runtime review required for Create Related Item from Field |
| fields.market.relation_modal | AUTHORED_ATOMIC | fields.market.relation_modal | Runtime review required for Inline Create / Edit Modal |
| fields.market.relation_taggable | AUTHORED_ATOMIC | fields.market.relation_taggable | Runtime review required for Taggable Autocomplete |
| fields.market.relation_duplicates | AUTHORED_ATOMIC | fields.market.relation_duplicates | Runtime review required for Allow Duplicate Selections |
| fields.market.relation_list_view | AUTHORED_ATOMIC | fields.market.relation_list_view | Runtime review required for List-view Selector |
| fields.market.relation_row_actions | AUTHORED_ATOMIC | fields.market.relation_row_actions | Runtime review required for Related Item Edit / View Actions |
| fields.market.choice_bulk | AUTHORED_ATOMIC | fields.market.choice_bulk | Runtime review required for Bulk Manual Choice Parser |
| fields.market.choice_glossary | AUTHORED_ATOMIC | fields.market.choice_glossary | Runtime review required for Reusable Glossary Choice Source |
| fields.market.choice_query | COMPATIBILITY_PROVIDER_MAPPING | fields.market.choice_query | Query Builder Choice Source |
| fields.market.choice_layout | AUTHORED_ATOMIC | fields.market.choice_layout | Runtime review required for Horizontal / Vertical Choice Layout |
| fields.market.choice_array | AUTHORED_ATOMIC | fields.market.choice_array | Runtime review required for Save Selected Values as Array |
| fields.market.scope_hierarchy | AUTHORED_ATOMIC | fields.market.scope_hierarchy | Runtime review required for Page → Template → Site Value Hierarchy |
| fields.market.scope_toggle | AUTHORED_ATOMIC | fields.market.scope_toggle | Runtime review required for Per-field Global / Local Toggle |
| fields.market.scope_compare | AUTHORED_ATOMIC | fields.market.scope_compare | Runtime review required for Global vs Local Comparison UI |
| fields.market2.target_post | AUTHORED_ATOMIC | fields.market2.target_post | native_post_meta |
| fields.market2.target_term | AUTHORED_ATOMIC | fields.market2.target_term | native_term_meta |
| fields.market2.target_user | AUTHORED_ATOMIC | fields.market2.target_user | native_user_meta |
| fields.market2.target_comment | AUTHORED_ATOMIC | fields.market2.target_comment | Runtime review required for Comment Field-group Target |
| fields.market2.target_media | AUTHORED_ATOMIC | fields.market2.target_media | Runtime review required for Media / Attachment Field-group Target |
| fields.market2.target_option | AUTHORED_ATOMIC | fields.market2.target_option | Runtime review required for Options / Settings Field-group Target |
| fields.market2.target_menu_item | AUTHORED_ATOMIC | fields.market2.target_menu_item | Runtime review required for Navigation Menu Item Target |
| fields.market2.target_dashboard | AUTHORED_ATOMIC | fields.market2.target_dashboard | Runtime review required for Dashboard Widget Target |
| fields.market2.target_admin_list | AUTHORED_ATOMIC | fields.market2.target_admin_list | Runtime review required for Admin List-screen Target |
| fields.market2.target_block | AUTHORED_ATOMIC | fields.market2.target_block | Runtime review required for Block / Block-local Target |
| fields.market2.relation_comment | AUTHORED_ATOMIC | fields.market2.relation_comment | Runtime review required for Comment Relationship Source |
| fields.market2.relation_custom_table | AUTHORED_ATOMIC | fields.market2.relation_custom_table | Runtime review required for Custom Table / Data-object Relationship Source |
| fields.market2.relation_multisite_network | AUTHORED_ATOMIC | fields.market2.relation_multisite_network | Runtime review required for Multisite Network Relationship Source |
| fields.market2.relation_multisite_site | AUTHORED_ATOMIC | fields.market2.relation_multisite_site | Runtime review required for Multisite Site Relationship Source |
| fields.market2.relation_theme | AUTHORED_ATOMIC | fields.market2.relation_theme | Runtime review required for Theme Relationship Source |
| fields.market2.relation_template | AUTHORED_ATOMIC | fields.market2.relation_template | Runtime review required for Page Template Relationship Source |
| fields.market2.relation_sidebar | AUTHORED_ATOMIC | fields.market2.relation_sidebar | Runtime review required for Sidebar Relationship Source |
| fields.market2.relation_post_type_object | AUTHORED_ATOMIC | fields.market2.relation_post_type_object | Runtime review required for Post Type Object Relationship Source |
| fields.market2.relation_taxonomy_object | AUTHORED_ATOMIC | fields.market2.relation_taxonomy_object | Runtime review required for Taxonomy Object Relationship Source |
| fields.market2.file_uploader_mode | AUTHORED_ATOMIC | fields.market2.file_uploader_mode | Runtime review required for Uploader Mode |
| fields.market2.file_default_tab | AUTHORED_ATOMIC | fields.market2.file_default_tab | Runtime review required for Default Media Modal Tab |
| fields.market2.file_modal_title | AUTHORED_ATOMIC | fields.market2.file_modal_title | Runtime review required for Media Modal Title |
| fields.market2.file_button_label | AUTHORED_ATOMIC | fields.market2.file_button_label | Runtime review required for Select Button Label |
| fields.market2.file_upload_dir | AUTHORED_ATOMIC | fields.market2.file_upload_dir | Runtime review required for Custom Upload Directory Policy |
| fields.market2.media_display_mode | AUTHORED_ATOMIC | fields.market2.media_display_mode | Runtime review required for Rows / Tiles Admin Display |
| fields.market2.gallery_aspect | AUTHORED_ATOMIC | fields.market2.gallery_aspect | Runtime review required for Preview Aspect Ratio |
| fields.market2.gallery_link | AUTHORED_ATOMIC | fields.market2.gallery_link | Runtime review required for Gallery Output Link Policy |
| fields.market2.gallery_columns | AUTHORED_ATOMIC | fields.market2.gallery_columns | Runtime review required for Gallery Output Columns |
| fields.market2.gallery_random | AUTHORED_ATOMIC | fields.market2.gallery_random | Runtime review required for Random Gallery Order |
| fields.market2.map_height | AUTHORED_ATOMIC | fields.market2.map_height | Runtime review required for Map Editor Height |
| fields.market2.map_style | AUTHORED_ATOMIC | fields.market2.map_style | Runtime review required for Map Type / Light / Dark Style |
| fields.market2.map_structured_address | AUTHORED_ATOMIC | fields.market2.map_structured_address | Runtime review required for Store Address Components |
| fields.market2.map_pin_style | AUTHORED_ATOMIC | fields.market2.map_pin_style | Runtime review required for Pin Color / Style |
| fields.market2.complex_layout_modes | AUTHORED_ATOMIC | fields.market2.complex_layout_modes | Runtime review required for Standard / Accordion / Horizontal Tabs / Vertical Tabs |
| fields.market2.repeater_inline_validation | AUTHORED_ATOMIC | fields.market2.repeater_inline_validation | Runtime review required for Inline Row Validation |
| fields.market2.repeater_collapse_state | AUTHORED_ATOMIC | fields.market2.repeater_collapse_state | Runtime review required for Persist Row Collapse State |
| fields.marketaudit.schema_org_property | AUTHORED_ATOMIC | fields.marketaudit.schema_org_property | Runtime review required for Schema.org Property Mapping |
| fields.marketaudit.schema_org_output_format | AUTHORED_ATOMIC | fields.marketaudit.schema_org_output_format | Runtime review required for Schema.org Output Format |
| fields.marketaudit.group_ai_access | AUTHORED_ATOMIC | fields.marketaudit.group_ai_access | Runtime review required for Allow AI Access for Field Group |
| fields.marketaudit.group_ai_description | AUTHORED_ATOMIC | fields.marketaudit.group_ai_description | Runtime review required for Field Group AI Description |
| fields.marketaudit.rest_readable | AUTHORED_ATOMIC | fields.marketaudit.rest_readable | Runtime review required for Per-field REST Read Permission |
| fields.marketaudit.rest_writable | AUTHORED_ATOMIC | fields.marketaudit.rest_writable | Runtime review required for Per-field REST Write Permission |
| fields.marketaudit.relation_rest_response_type | AUTHORED_ATOMIC | fields.marketaudit.relation_rest_response_type | Runtime review required for Relationship REST Response Type |
| fields.marketaudit.relation_rest_depth | AUTHORED_ATOMIC | fields.marketaudit.relation_rest_depth | Runtime review required for Relationship REST Traversal Depth |
| fields.marketaudit.custom_table_foreign_keys | AUTHORED_ATOMIC | fields.marketaudit.custom_table_foreign_keys | Runtime review required for Custom Table Foreign Key Constraints |
| fields.nativeaudit.meta_description | AUTHORED_ATOMIC | fields.nativeaudit.meta_description | Runtime review required for Registered Meta API Description |
| fields.nativeaudit.meta_auth_provider | COMPATIBILITY_PROVIDER_MAPPING | fields.nativeaudit.meta_auth_provider | Registered Meta Authorization Provider |
| fields.nativeaudit.meta_protected_key_policy | AUTHORED_ATOMIC | fields.nativeaudit.meta_protected_key_policy | Runtime review required for Protected Meta Key Policy |
| fields.nativeaudit.meta_subtype_precedence | AUTHORED_ATOMIC | fields.nativeaudit.meta_subtype_precedence | Runtime review required for Subtype Registration Override Precedence |
| fields.nativeaudit.meta_default_schema_validation | AUTHORED_ATOMIC | fields.nativeaudit.meta_default_schema_validation | Runtime review required for Default Value Schema Validation |
| fields.nativeaudit.meta_revisions_post_requirement | AUTHORED_ATOMIC | fields.nativeaudit.meta_revisions_post_requirement | Runtime review required for Metadata Revisions Require Post Object Type |
| fields.nativeaudit.meta_revisions_subtype_requirement | AUTHORED_ATOMIC | fields.nativeaudit.meta_revisions_subtype_requirement | Runtime review required for Metadata Revisions Require Revision-capable Post Subtype |
| fields.nativeaudit.meta_registration_args_provider | COMPATIBILITY_PROVIDER_MAPPING | fields.nativeaudit.meta_registration_args_provider | Registered Meta Arguments Provider |
| fields.nativeaudit.binding_source_name | AUTHORED_ATOMIC | fields.nativeaudit.binding_source_name | Runtime review required for Block Binding Source Name |
| fields.nativeaudit.binding_source_label | AUTHORED_ATOMIC | fields.nativeaudit.binding_source_label | Runtime review required for Block Binding Source Label |
| fields.nativeaudit.binding_editor_label_override | AUTHORED_ATOMIC | fields.nativeaudit.binding_editor_label_override | Runtime review required for Editor Block Binding Label Override |
| fields.nativeaudit.binding_value_filter_provider | COMPATIBILITY_PROVIDER_MAPPING | fields.nativeaudit.binding_value_filter_provider | Block Binding Source Value Filter Provider |
| fields.nativeaudit.binding_editor_default_read_only | AUTHORED_ATOMIC | fields.nativeaudit.binding_editor_default_read_only | Runtime review required for Block Binding Editor Default Read-only Policy |
| fields.option.group_subfields | AUTHORED_ATOMIC | fields.option.group_subfields | subfields |
| fields.option.group_layout | AUTHORED_ATOMIC | fields.option.group_layout | Field type support required for Layout |
| fields.option.group_nesting | AUTHORED_ATOMIC | fields.option.group_nesting | Field type support required for Nested Groups |
| fields.option.group_collapsed | AUTHORED_ATOMIC | fields.option.group_collapsed | Field type support required for Collapsed |
| fields.option.repeater_subfields | AUTHORED_ATOMIC | fields.option.repeater_subfields | subfields |
| fields.option.repeater_min_rows | AUTHORED_ATOMIC | fields.option.repeater_min_rows | min_rows |
| fields.option.repeater_max_rows | AUTHORED_ATOMIC | fields.option.repeater_max_rows | max_rows |
| fields.option.repeater_layout | AUTHORED_ATOMIC | fields.option.repeater_layout | Field type support required for Layout |
| fields.option.repeater_button_label | AUTHORED_ATOMIC | fields.option.repeater_button_label | Field type support required for Add Row Button Label |
| fields.option.repeater_collapsed_field | AUTHORED_ATOMIC | fields.option.repeater_collapsed_field | Field type support required for Collapsed Row Title Field |
| fields.option.repeater_row_label | AUTHORED_ATOMIC | fields.option.repeater_row_label | Field type support required for Row Label Template |
| fields.option.repeater_sortable | AUTHORED_ATOMIC | fields.option.repeater_sortable | Field type support required for Sortable Rows |
| fields.option.repeater_duplicate_row | AUTHORED_ATOMIC | fields.option.repeater_duplicate_row | Field type support required for Duplicate Row |
| fields.option.repeater_clone_row | AUTHORED_ATOMIC | fields.option.repeater_clone_row | Field type support required for Clone Row |
| fields.option.repeater_default_rows | AUTHORED_ATOMIC | fields.option.repeater_default_rows | Field type support required for Default Rows |
| fields.option.repeater_empty_start | AUTHORED_ATOMIC | fields.option.repeater_empty_start | Field type support required for Start Empty |
| fields.option.repeater_pagination | AUTHORED_ATOMIC | fields.option.repeater_pagination | Field type support required for Admin Pagination |
| fields.option.repeater_rows_per_page | AUTHORED_ATOMIC | fields.option.repeater_rows_per_page | Field type support required for Rows per Page |
| fields.option.repeater_virtualization | WPE_EXCEED | fields.option.repeater_virtualization | Large Repeater Virtualization |
| fields.option.repeater_nesting_depth | WPE_EXCEED | fields.option.repeater_nesting_depth | Nesting Depth Policy |
| fields.option.repeater_storage_mode | AUTHORED_ATOMIC | fields.option.repeater_storage_mode | Field type support required for Storage Mode |
| fields.option.repeater_queryable_children | WPE_EXCEED | fields.option.repeater_queryable_children | Queryable Child Storage |
| fields.option.flex_layouts | AUTHORED_ATOMIC | fields.option.flex_layouts | Field type support required for Layouts |
| fields.option.flex_layout_label | AUTHORED_ATOMIC | fields.option.flex_layout_label | Field type support required for Layout Label |
| fields.option.flex_layout_name | AUTHORED_ATOMIC | fields.option.flex_layout_name | Field type support required for Layout Name |
| fields.option.flex_layout_limit | AUTHORED_ATOMIC | fields.option.flex_layout_limit | Field type support required for Layout Limit |
| fields.option.flex_layout_display | AUTHORED_ATOMIC | fields.option.flex_layout_display | Field type support required for Layout Display |
| fields.option.flex_layout_fields | AUTHORED_ATOMIC | fields.option.flex_layout_fields | Field type support required for Layout Fields |
| fields.option.flex_button_label | AUTHORED_ATOMIC | fields.option.flex_button_label | Field type support required for Add Layout Button Label |
| fields.option.flex_min | AUTHORED_ATOMIC | fields.option.flex_min | Field type support required for Minimum Layouts |
| fields.option.flex_max | AUTHORED_ATOMIC | fields.option.flex_max | Field type support required for Maximum Layouts |
| fields.option.flex_sortable | AUTHORED_ATOMIC | fields.option.flex_sortable | Field type support required for Sortable Layouts |
| fields.option.flex_duplicate_layout | AUTHORED_ATOMIC | fields.option.flex_duplicate_layout | Field type support required for Duplicate Layout |
| fields.option.clone_fields | AUTHORED_ATOMIC | fields.option.clone_fields | Field type support required for Fields / Groups to Clone |
| fields.option.clone_display | AUTHORED_ATOMIC | fields.option.clone_display | Field type support required for Clone Display Mode |
| fields.option.clone_layout | AUTHORED_ATOMIC | fields.option.clone_layout | Field type support required for Clone Layout |
| fields.option.clone_prefix_labels | AUTHORED_ATOMIC | fields.option.clone_prefix_labels | Field type support required for Prefix Field Labels |
| fields.option.clone_prefix_names | AUTHORED_ATOMIC | fields.option.clone_prefix_names | Field type support required for Prefix Field Names |
| fields.option.clone_seamless | AUTHORED_ATOMIC | fields.option.clone_seamless | Field type support required for Seamless Display |
| fields.option.clone_grouped | AUTHORED_ATOMIC | fields.option.clone_grouped | Field type support required for Group Display |
| fields.option.date_display_format | AUTHORED_ATOMIC | fields.option.date_display_format | Field type support required for Display Format |
| fields.option.date_return_format | AUTHORED_ATOMIC | fields.option.date_return_format | Field type support required for Return Format |
| fields.option.date_first_day | AUTHORED_ATOMIC | fields.option.date_first_day | Field type support required for First Day of Week |
| fields.option.date_min | AUTHORED_ATOMIC | fields.option.date_min | Field type support required for Minimum Date |
| fields.option.date_max | AUTHORED_ATOMIC | fields.option.date_max | Field type support required for Maximum Date |
| fields.option.date_timezone | WPE_EXCEED | fields.option.date_timezone | Timezone Handling |
| fields.option.datetime_display_format | AUTHORED_ATOMIC | fields.option.datetime_display_format | Field type support required for Date Time Display Format |
| fields.option.datetime_return_format | AUTHORED_ATOMIC | fields.option.datetime_return_format | Field type support required for Date Time Return Format |
| fields.option.datetime_min | AUTHORED_ATOMIC | fields.option.datetime_min | Field type support required for Minimum Date Time |
| fields.option.datetime_max | AUTHORED_ATOMIC | fields.option.datetime_max | Field type support required for Maximum Date Time |
| fields.option.advanced_date_mode | AUTHORED_ATOMIC | fields.option.advanced_date_mode | Field type support required for Single / Range / Recurring Mode |
| fields.option.advanced_date_excluded_dates | AUTHORED_ATOMIC | fields.option.advanced_date_excluded_dates | Field type support required for Excluded Dates |
| fields.option.advanced_date_allowed_days | AUTHORED_ATOMIC | fields.option.advanced_date_allowed_days | Field type support required for Allowed Weekdays |
| fields.option.media_library | AUTHORED_ATOMIC | fields.option.media_library | Field type support required for Library Scope |
| fields.option.media_mime_types | AUTHORED_ATOMIC | fields.option.media_mime_types | Field type support required for Allowed MIME Types |
| fields.option.media_min_size | AUTHORED_ATOMIC | fields.option.media_min_size | Field type support required for Minimum File Size |
| fields.option.media_max_size | AUTHORED_ATOMIC | fields.option.media_max_size | Field type support required for Maximum File Size |
| fields.option.media_min_dimensions | AUTHORED_ATOMIC | fields.option.media_min_dimensions | Field type support required for Minimum Dimensions |
| fields.option.media_max_dimensions | AUTHORED_ATOMIC | fields.option.media_max_dimensions | Field type support required for Maximum Dimensions |
| fields.option.media_return_format | AUTHORED_ATOMIC | fields.option.media_return_format | Field type support required for Return Format |
| fields.option.media_preview_size | AUTHORED_ATOMIC | fields.option.media_preview_size | Field type support required for Preview Size |
| fields.option.gallery_min | AUTHORED_ATOMIC | fields.option.gallery_min | Field type support required for Minimum Items |
| fields.option.gallery_max | AUTHORED_ATOMIC | fields.option.gallery_max | Field type support required for Maximum Items |
| fields.option.gallery_insert | AUTHORED_ATOMIC | fields.option.gallery_insert | Field type support required for Insert Location |
| fields.option.gallery_sortable | AUTHORED_ATOMIC | fields.option.gallery_sortable | Field type support required for Sortable |
| fields.option.oembed_width | AUTHORED_ATOMIC | fields.option.oembed_width | Field type support required for Preview Width |
| fields.option.oembed_height | AUTHORED_ATOMIC | fields.option.oembed_height | Field type support required for Preview Height |
| fields.option.map_provider | COMPATIBILITY_PROVIDER_MAPPING | fields.option.map_provider | Map Provider |
| fields.option.map_value_format | AUTHORED_ATOMIC | fields.option.map_value_format | Field type support required for Map Value Format |
| fields.option.map_default_location | AUTHORED_ATOMIC | fields.option.map_default_location | Field type support required for Default Location |
| fields.option.map_zoom | AUTHORED_ATOMIC | fields.option.map_zoom | Field type support required for Default Zoom |
| fields.option.map_address_search | AUTHORED_ATOMIC | fields.option.map_address_search | Field type support required for Address Search |
| fields.option.map_geocoding | COMPATIBILITY_PROVIDER_MAPPING | fields.option.map_geocoding | Geocoding |
| fields.option.map_reverse_geocoding | COMPATIBILITY_PROVIDER_MAPPING | fields.option.map_reverse_geocoding | Reverse Geocoding |
| fields.option.map_marker | AUTHORED_ATOMIC | fields.option.map_marker | Field type support required for Marker Configuration |
| fields.option.map_multiple | AUTHORED_ATOMIC | fields.option.map_multiple | Field type support required for Multiple Markers |
| fields.option.phone_country | AUTHORED_ATOMIC | fields.option.phone_country | Field type support required for Country / Calling Code Policy |
| fields.option.phone_extension | AUTHORED_ATOMIC | fields.option.phone_extension | Field type support required for Allow Extension |
| fields.option.phone_mask | AUTHORED_ATOMIC | fields.option.phone_mask | Field type support required for Input Mask / Formatting |
| fields.option.code_language | AUTHORED_ATOMIC | fields.option.code_language | Field type support required for Language / Syntax Mode |
| fields.option.code_highlight | AUTHORED_ATOMIC | fields.option.code_highlight | Field type support required for Syntax Highlighting |
| fields.option.code_lines | AUTHORED_ATOMIC | fields.option.code_lines | Field type support required for Line Numbers |
| fields.option.code_lint | COMPATIBILITY_PROVIDER_MAPPING | fields.option.code_lint | Lint Provider |
| fields.option.markdown_preview | AUTHORED_ATOMIC | fields.option.markdown_preview | Field type support required for Live Markdown Preview |
| fields.option.markdown_sanitize | AUTHORED_ATOMIC | fields.option.markdown_sanitize | Field type support required for Markdown Sanitization Profile |
| fields.option.currency_code | AUTHORED_ATOMIC | fields.option.currency_code | Field type support required for Currency Code |
| fields.option.currency_locale | AUTHORED_ATOMIC | fields.option.currency_locale | Field type support required for Locale |
| fields.option.currency_precision | AUTHORED_ATOMIC | fields.option.currency_precision | Field type support required for Precision / Decimal Places |
| fields.option.radio_image_fit | AUTHORED_ATOMIC | fields.option.radio_image_fit | Field type support required for Thumbnail Object Fit |
| fields.option.radio_image_size | AUTHORED_ATOMIC | fields.option.radio_image_size | Field type support required for Preview Size |
| fields.option.calculation_formula | AUTHORED_ATOMIC | fields.option.calculation_formula | Field type support required for Typed Formula / Expression |
| fields.option.calculation_deps | AUTHORED_ATOMIC | fields.option.calculation_deps | Field type support required for Dependency Fields |
| fields.option.calculation_round | AUTHORED_ATOMIC | fields.option.calculation_round | Field type support required for Rounding Policy |
| fields.option.unit_units | AUTHORED_ATOMIC | fields.option.unit_units | Field type support required for Allowed Units |
| fields.option.unit_link | AUTHORED_ATOMIC | fields.option.unit_link | Field type support required for Allow Unit Switching |
| fields.option.angle_range | AUTHORED_ATOMIC | fields.option.angle_range | Field type support required for Angle Range |
| fields.option.angle_step | AUTHORED_ATOMIC | fields.option.angle_step | Field type support required for Angle Step |
| fields.option.alignment_grid | AUTHORED_ATOMIC | fields.option.alignment_grid | Field type support required for Alignment Grid / Preset Matrix |
| fields.option.toggle_multiple | AUTHORED_ATOMIC | fields.option.toggle_multiple | Field type support required for Multiple Selection |
| fields.option.combobox_custom | AUTHORED_ATOMIC | fields.option.combobox_custom | Field type support required for Allow Custom Value |
| fields.option.combobox_search | COMPATIBILITY_PROVIDER_MAPPING | fields.option.combobox_search | Search Provider |
| fields.option.font_theme | AUTHORED_ATOMIC | fields.option.font_theme | Field type support required for Theme JSON Font Size Source |
| fields.option.token_scope | AUTHORED_ATOMIC | fields.option.token_scope | Field type support required for Token Scope / Purpose |
| fields.option.external_target | AUTHORED_ATOMIC | fields.option.external_target | Field type support required for Target |
| fields.option.external_rel | AUTHORED_ATOMIC | fields.option.external_rel | Field type support required for Rel / Security Attributes |
| fields.option.highlight_palette | AUTHORED_ATOMIC | fields.option.highlight_palette | Field type support required for Allowed Highlight Palette |
| fields.option.static_format | AUTHORED_ATOMIC | fields.option.static_format | Field type support required for Plaintext / Markup / Markdown Format |
| fields.option.relation_source_types | AUTHORED_ATOMIC | fields.option.relation_source_types | Field type support required for Allowed Source / Object Types |
| fields.option.relation_taxonomy_filter | AUTHORED_ATOMIC | fields.option.relation_taxonomy_filter | Field type support required for Taxonomy Filter |
| fields.option.relation_status_filter | AUTHORED_ATOMIC | fields.option.relation_status_filter | Field type support required for Status Filter |
| fields.option.relation_role_filter | AUTHORED_ATOMIC | fields.option.relation_role_filter | Field type support required for User Role Filter |
| fields.option.relation_allow_null | AUTHORED_ATOMIC | fields.option.relation_allow_null | Field type support required for Allow Null |
| fields.option.relation_multiple | AUTHORED_ATOMIC | fields.option.relation_multiple | Field type support required for Multiple |
| fields.option.relation_min | AUTHORED_ATOMIC | fields.option.relation_min | Field type support required for Minimum Selections |
| fields.option.relation_max | AUTHORED_ATOMIC | fields.option.relation_max | Field type support required for Maximum Selections |
| fields.option.relation_return_format | AUTHORED_ATOMIC | fields.option.relation_return_format | Field type support required for Return Format |
| fields.option.relation_search | AUTHORED_ATOMIC | fields.option.relation_search | Field type support required for Search Enabled |
| fields.option.relation_min_search_chars | AUTHORED_ATOMIC | fields.option.relation_min_search_chars | Field type support required for Minimum Search Characters |
| fields.option.relation_ajax | AUTHORED_ATOMIC | fields.option.relation_ajax | Field type support required for AJAX Loading |
| fields.option.relation_filters | AUTHORED_ATOMIC | fields.option.relation_filters | Field type support required for Available Filter Controls |
| fields.option.relation_elements | AUTHORED_ATOMIC | fields.option.relation_elements | Field type support required for Displayed Result Elements |
| fields.option.relation_orderby | AUTHORED_ATOMIC | fields.option.relation_orderby | Field type support required for Result Order By |
| fields.option.relation_order | AUTHORED_ATOMIC | fields.option.relation_order | Field type support required for Result Order |
| fields.option.relation_bidirectional | AUTHORED_ATOMIC | fields.option.relation_bidirectional | Field type support required for Bidirectional Update |
| fields.option.relation_bidirectional_target | AUTHORED_ATOMIC | fields.option.relation_bidirectional_target | Field type support required for Bidirectional Target Field |
| fields.option.relation_query_provider | COMPATIBILITY_PROVIDER_MAPPING | fields.option.relation_query_provider | Custom Query Provider |
| fields.option.link_return_format | AUTHORED_ATOMIC | fields.option.link_return_format | Field type support required for Link Return Format |
| fields.option.link_target_options | AUTHORED_ATOMIC | fields.option.link_target_options | Field type support required for Allowed Link Targets |
| fields.option.nav_menu_return_format | AUTHORED_ATOMIC | fields.option.nav_menu_return_format | Field type support required for Nav Menu Return Format |
| fields.option.text_max_length | AUTHORED_ATOMIC | fields.option.text_max_length | Field type support required for Max Length |
| fields.option.text_min_length | AUTHORED_ATOMIC | fields.option.text_min_length | Field type support required for Min Length |
| fields.option.text_pattern | AUTHORED_ATOMIC | fields.option.text_pattern | Field type support required for Pattern |
| fields.option.text_input_type | AUTHORED_ATOMIC | fields.option.text_input_type | Field type support required for HTML Input Type |
| fields.option.textarea_rows | AUTHORED_ATOMIC | fields.option.textarea_rows | Field type support required for Rows |
| fields.option.textarea_new_lines | AUTHORED_ATOMIC | fields.option.textarea_new_lines | Field type support required for New Line Handling |
| fields.option.number_min | AUTHORED_ATOMIC | fields.option.number_min | Field type support required for Minimum |
| fields.option.number_max | AUTHORED_ATOMIC | fields.option.number_max | Field type support required for Maximum |
| fields.option.number_step | AUTHORED_ATOMIC | fields.option.number_step | Field type support required for Step |
| fields.option.range_min | AUTHORED_ATOMIC | fields.option.range_min | Field type support required for Minimum |
| fields.option.range_max | AUTHORED_ATOMIC | fields.option.range_max | Field type support required for Maximum |
| fields.option.range_step | AUTHORED_ATOMIC | fields.option.range_step | Field type support required for Step |
| fields.option.choice_choices | AUTHORED_ATOMIC | fields.option.choice_choices | Field type support required for Choices |
| fields.option.choice_allow_null | AUTHORED_ATOMIC | fields.option.choice_allow_null | Field type support required for Allow Null |
| fields.option.choice_multiple | AUTHORED_ATOMIC | fields.option.choice_multiple | Field type support required for Multiple Selection |
| fields.option.choice_ui | AUTHORED_ATOMIC | fields.option.choice_ui | Field type support required for Enhanced UI |
| fields.option.choice_ajax | AUTHORED_ATOMIC | fields.option.choice_ajax | Field type support required for AJAX Choice Loading |
| fields.option.choice_create_options | AUTHORED_ATOMIC | fields.option.choice_create_options | Field type support required for Allow Create Options |
| fields.option.choice_save_custom | AUTHORED_ATOMIC | fields.option.choice_save_custom | Field type support required for Persist Custom Choices |
| fields.option.choice_dynamic_source | COMPATIBILITY_PROVIDER_MAPPING | fields.option.choice_dynamic_source | Dynamic Choice Source |
| fields.option.choice_return_format | AUTHORED_ATOMIC | fields.option.choice_return_format | Field type support required for Choice Return Format |
| fields.option.wysiwyg_tabs | AUTHORED_ATOMIC | fields.option.wysiwyg_tabs | Field type support required for Editor Tabs |
| fields.option.wysiwyg_toolbar | AUTHORED_ATOMIC | fields.option.wysiwyg_toolbar | Field type support required for Toolbar |
| fields.option.wysiwyg_media_upload | AUTHORED_ATOMIC | fields.option.wysiwyg_media_upload | Field type support required for Media Upload |
| fields.option.color_format | AUTHORED_ATOMIC | fields.option.color_format | Field type support required for Color Return Format |
| fields.option.typography_font_family | AUTHORED_ATOMIC | fields.option.typography_font_family | Field type support required for Font Family |
| fields.option.typography_font_source | AUTHORED_ATOMIC | fields.option.typography_font_source | Field type support required for Font Source |
| fields.option.typography_font_weight | AUTHORED_ATOMIC | fields.option.typography_font_weight | Field type support required for Font Weight |
| fields.option.typography_font_style | AUTHORED_ATOMIC | fields.option.typography_font_style | Field type support required for Font Style |
| fields.option.typography_font_size | AUTHORED_ATOMIC | fields.option.typography_font_size | Field type support required for Font Size |
| fields.option.typography_line_height | AUTHORED_ATOMIC | fields.option.typography_line_height | Field type support required for Line Height |
| fields.option.typography_letter_spacing | AUTHORED_ATOMIC | fields.option.typography_letter_spacing | Field type support required for Letter Spacing |
| fields.option.typography_text_transform | AUTHORED_ATOMIC | fields.option.typography_text_transform | Field type support required for Text Transform |
| fields.option.typography_text_align | AUTHORED_ATOMIC | fields.option.typography_text_align | Field type support required for Text Align |
| fields.option.spacing_units | AUTHORED_ATOMIC | fields.option.spacing_units | Field type support required for Allowed Units |
| fields.option.spacing_link_sides | AUTHORED_ATOMIC | fields.option.spacing_link_sides | Field type support required for Link Sides |
| fields.option.dimensions_units | AUTHORED_ATOMIC | fields.option.dimensions_units | Field type support required for Allowed Units |
| fields.option.dimensions_min_max | AUTHORED_ATOMIC | fields.option.dimensions_min_max | Field type support required for Min / Max Constraints |
| fields.option.border_style | AUTHORED_ATOMIC | fields.option.border_style | Field type support required for Border Style |
| fields.option.border_width | AUTHORED_ATOMIC | fields.option.border_width | Field type support required for Border Width |
| fields.option.border_color | AUTHORED_ATOMIC | fields.option.border_color | Field type support required for Border Color |
| fields.option.border_radius | AUTHORED_ATOMIC | fields.option.border_radius | Field type support required for Border Radius |
| fields.option.background_color | AUTHORED_ATOMIC | fields.option.background_color | Field type support required for Background Color |
| fields.option.background_image | AUTHORED_ATOMIC | fields.option.background_image | Field type support required for Background Image |
| fields.option.background_position | AUTHORED_ATOMIC | fields.option.background_position | Field type support required for Background Position |
| fields.option.background_size | AUTHORED_ATOMIC | fields.option.background_size | Field type support required for Background Size |
| fields.option.background_repeat | AUTHORED_ATOMIC | fields.option.background_repeat | Field type support required for Background Repeat |
| fields.option.background_attachment | AUTHORED_ATOMIC | fields.option.background_attachment | Field type support required for Background Attachment |
| fields.option.gradient_type | AUTHORED_ATOMIC | fields.option.gradient_type | Field type support required for Gradient Type |
| fields.option.gradient_angle | AUTHORED_ATOMIC | fields.option.gradient_angle | Field type support required for Gradient Angle |
| fields.option.gradient_stops | AUTHORED_ATOMIC | fields.option.gradient_stops | Field type support required for Gradient Stops |
| fields.type.file_input | AUTHORED_ATOMIC | fields.type.file_input | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.file_upload | AUTHORED_ATOMIC | fields.type.file_upload | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.image_advanced | AUTHORED_ATOMIC | fields.type.image_advanced | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.single_image | AUTHORED_ATOMIC | fields.type.single_image | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.image_upload | AUTHORED_ATOMIC | fields.type.image_upload | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.google_map | COMPATIBILITY_PROVIDER_MAPPING | fields.type.google_map | Google Map |
| fields.type.openstreetmap | COMPATIBILITY_PROVIDER_MAPPING | fields.type.openstreetmap | OpenStreetMap |
| fields.type.radio_image | AUTHORED_ATOMIC | fields.type.radio_image | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.avatar | AUTHORED_ATOMIC | fields.type.avatar | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.calculation | AUTHORED_ATOMIC | fields.type.calculation | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.alignment_matrix | AUTHORED_ATOMIC | fields.type.alignment_matrix | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.toggle_group | AUTHORED_ATOMIC | fields.type.toggle_group | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.font_size_picker | AUTHORED_ATOMIC | fields.type.font_size_picker | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.form_token | AUTHORED_ATOMIC | fields.type.form_token | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.external_link | AUTHORED_ATOMIC | fields.type.external_link | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.text_highlight | AUTHORED_ATOMIC | fields.type.text_highlight | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.static_content | AUTHORED_ATOMIC | fields.type.static_content | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.taxonomy_advanced | AUTHORED_ATOMIC | fields.type.taxonomy_advanced | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.fieldset_text | AUTHORED_ATOMIC | fields.type.fieldset_text | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.custom_html | AUTHORED_ATOMIC | fields.type.custom_html | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.spinner | AUTHORED_ATOMIC | fields.type.spinner | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.slides | AUTHORED_ATOMIC | fields.type.slides | Unsupported types remain read-only in FieldAdminCatalogProjector |
| fields.type.social_profiles | AUTHORED_ATOMIC | fields.type.social_profiles | Unsupported types remain read-only in FieldAdminCatalogProjector |

## columns (107)

| Historical ID | Contract classification | Canonical IDs | Control or boundary |
|---|---|---|---|
| columns.adapter.acf | COMPATIBILITY_PROVIDER_MAPPING | columns.compatibility.adapter | Compatibility adapter binding; provider remains external owner. |
| columns.adapter.metabox | COMPATIBILITY_PROVIDER_MAPPING | columns.compatibility.adapter | Compatibility adapter binding; provider remains external owner. |
| columns.adapter.jetengine | COMPATIBILITY_PROVIDER_MAPPING | columns.compatibility.adapter | Compatibility adapter binding; provider remains external owner. |
| columns.adapter.woocommerce | COMPATIBILITY_PROVIDER_MAPPING | columns.compatibility.adapter | Compatibility adapter binding; provider remains external owner. |
| columns.bulk.numeric_adjust | INTEGRATION_ATOMIC | columns.edit.bulk | Bulk editing delegates data validation/storage to source owner. |
| columns.bulk.list_add_remove | INTEGRATION_ATOMIC | columns.edit.bulk | Bulk editing delegates data validation/storage to source owner. |
| columns.bulk.date_shift | INTEGRATION_ATOMIC | columns.edit.bulk | Bulk editing delegates data validation/storage to source owner. |
| columns.bulk.selection_query | WPE_EXCEED | columns.safety.bulk_delete | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.delete.impact_preview | WPE_EXCEED | columns.safety.bulk_delete | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.diagnostic.db_queries | EFFECTIVE_OR_DIAGNOSTIC | — | Read-only diagnostic/effective state derived from runtime execution. |
| columns.diagnostic.remote_calls | EFFECTIVE_OR_DIAGNOSTIC | — | Read-only diagnostic/effective state derived from runtime execution. |
| columns.diagnostic.render_duration | EFFECTIVE_OR_DIAGNOSTIC | — | Read-only diagnostic/effective state derived from runtime execution. |
| columns.diagnostic.cache_hit | EFFECTIVE_OR_DIAGNOSTIC | — | Read-only diagnostic/effective state derived from runtime execution. |
| columns.diagnostic.missing_source | EFFECTIVE_OR_DIAGNOSTIC | — | Read-only diagnostic/effective state derived from runtime execution. |
| columns.diagnostic.unsupported_capability | EFFECTIVE_OR_DIAGNOSTIC | — | Read-only diagnostic/effective state derived from runtime execution. |
| columns.diagnostic.invalid_primary | EFFECTIVE_OR_DIAGNOSTIC | — | Read-only diagnostic/effective state derived from runtime execution. |
| columns.diagnostic.duplicate_key | EFFECTIVE_OR_DIAGNOSTIC | — | Read-only diagnostic/effective state derived from runtime execution. |
| columns.diagnostic.inaccessible_field | EFFECTIVE_OR_DIAGNOSTIC | — | Read-only diagnostic/effective state derived from runtime execution. |
| columns.diagnostic.stale_adapter | EFFECTIVE_OR_DIAGNOSTIC | — | Read-only diagnostic/effective state derived from runtime execution. |
| columns.diagnostic.woo_storage | EFFECTIVE_OR_DIAGNOSTIC | — | Read-only diagnostic/effective state derived from runtime execution. |
| columns.diagnostic.remote_failure | EFFECTIVE_OR_DIAGNOSTIC | — | Read-only diagnostic/effective state derived from runtime execution. |
| columns.diagnostic.bulk_unsupported | EFFECTIVE_OR_DIAGNOSTIC | — | Read-only diagnostic/effective state derived from runtime execution. |
| columns.diagnostic.export_sensitive | EFFECTIVE_OR_DIAGNOSTIC | — | Read-only diagnostic/effective state derived from runtime execution. |
| columns.edit.inline_enabled | INTEGRATION_ATOMIC | columns.edit.inline | Inline edit policy delegates validation/storage to source owner. |
| columns.edit.confirm_risky | INTEGRATION_ATOMIC | columns.edit.inline | Inline edit policy delegates validation/storage to source owner. |
| columns.edit.revision_conflict | WPE_EXCEED | columns.safety.edit_audit_conflict | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.export.current_filters | AUTHORED_ATOMIC | columns.export.policy | Export policy setting. |
| columns.export.current_sort | AUTHORED_ATOMIC | columns.export.policy | Export policy setting. |
| columns.export.raw_or_displayed | AUTHORED_ATOMIC | columns.export.policy | Export policy setting. |
| columns.export.permission | AUTHORED_ATOMIC | columns.export.policy | Export policy setting. |
| columns.export.background_threshold | AUTHORED_ATOMIC | columns.export.policy | Export policy setting. |
| columns.export.delimiter | AUTHORED_ATOMIC | columns.export.policy | Export policy setting. |
| columns.export.encoding | AUTHORED_ATOMIC | columns.export.policy | Export policy setting. |
| columns.export.timezone | AUTHORED_ATOMIC | columns.export.policy | Export policy setting. |
| columns.export.privacy | WPE_EXCEED | columns.safety.export | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.export.formula_injection | WPE_EXCEED | columns.safety.export | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.filter.operators | AUTHORED_ATOMIC | columns.filter.policy | Filter configuration compiled through query/target adapter. |
| columns.filter.text_ops | AUTHORED_ATOMIC | columns.filter.policy | Filter configuration compiled through query/target adapter. |
| columns.filter.numeric_ops | AUTHORED_ATOMIC | columns.filter.policy | Filter configuration compiled through query/target adapter. |
| columns.filter.date_ops | AUTHORED_ATOMIC | columns.filter.policy | Filter configuration compiled through query/target adapter. |
| columns.filter.entity_ops | AUTHORED_ATOMIC | columns.filter.policy | Filter configuration compiled through query/target adapter. |
| columns.filter.boolean_ops | AUTHORED_ATOMIC | columns.filter.policy | Filter configuration compiled through query/target adapter. |
| columns.filter.value_source | AUTHORED_ATOMIC | columns.filter.policy | Filter configuration compiled through query/target adapter. |
| columns.filter.presets | AUTHORED_ATOMIC | columns.filter.policy | Filter configuration compiled through query/target adapter. |
| columns.filter.user_state | USER_PREFERENCE_ATOMIC | columns.segment.user_state | User-private saved filter state. |
| columns.format.safe_rich | AUTHORED_ATOMIC | columns.format.mode | Typed display format selection/configuration. |
| columns.format.currency | INTEGRATION_ATOMIC | columns.format.mode | Typed formatter/provider integration. |
| columns.format.percentage | AUTHORED_ATOMIC | columns.format.mode | Typed display format selection/configuration. |
| columns.format.relative_time | AUTHORED_ATOMIC | columns.format.mode | Typed display format selection/configuration. |
| columns.format.media_link | AUTHORED_ATOMIC | columns.format.mode | Typed display format selection/configuration. |
| columns.format.email | AUTHORED_ATOMIC | columns.format.mode | Typed display format selection/configuration. |
| columns.format.relation_items | AUTHORED_ATOMIC | columns.format.mode | Typed display format selection/configuration. |
| columns.format.relation_count | AUTHORED_ATOMIC | columns.format.mode | Typed display format selection/configuration. |
| columns.format.progress | AUTHORED_ATOMIC | columns.format.mode | Typed display format selection/configuration. |
| columns.format.rating | AUTHORED_ATOMIC | columns.format.mode | Typed display format selection/configuration. |
| columns.format.custom_provider | INTEGRATION_ATOMIC | columns.format.mode | Typed formatter/provider integration. |
| columns.formatting.conditional | AUTHORED_ATOMIC | columns.formatting.conditional | Non-executable conditional formatting rule. |
| columns.formatting.rule_order | AUTHORED_ATOMIC | columns.formatting.conditional | Non-executable conditional formatting rule. |
| columns.formatting.accessibility | WPE_EXCEED | columns.safety.accessibility_authorization | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.link.new_tab | AUTHORED_ATOMIC | columns.format.link | Link presentation setting; permission visibility is presentation only. |
| columns.link.permission_visibility | AUTHORED_ATOMIC | columns.format.link | Link presentation setting; permission visibility is presentation only. |
| columns.performance.lazy_mode | AUTHORED_ATOMIC | columns.performance.policy | Performance/lazy delivery policy. |
| columns.performance.lazy_error | AUTHORED_ATOMIC | columns.performance.policy | Performance/lazy delivery policy. |
| columns.performance.sort_filter_lazy | AUTHORED_ATOMIC | columns.performance.policy | Performance/lazy delivery policy. |
| columns.performance.no_n1 | WPE_EXCEED | columns.safety.performance | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.performance.query_budget | WPE_EXCEED | columns.safety.performance | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.performance.cache_invalidation | WPE_EXCEED | columns.safety.performance | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.performance.pathological_block | WPE_EXCEED | columns.safety.performance | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.performance.batch | WPE_EXCEED | columns.safety.performance | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.performance.cost_class | WPE_EXCEED | columns.safety.performance | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.portability.export_definition | AUTHORED_ATOMIC | columns.portability.policy | Export JSON |
| columns.portability.import_definition | AUTHORED_ATOMIC | columns.portability.policy | Preview import and create draft |
| columns.portability.map_target | AUTHORED_ATOMIC | columns.portability.policy | Portable View definition/import mapping policy. |
| columns.portability.degraded_missing | WPE_EXCEED | columns.safety.portability | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.preference.chosen_view | USER_PREFERENCE_ATOMIC | columns.preference.runtime | User-scoped preference; does not mutate shared View definition. |
| columns.preference.column_visibility | USER_PREFERENCE_ATOMIC | columns.preference.runtime | User-scoped preference; does not mutate shared View definition. |
| columns.search.inclusion | INTEGRATION_ATOMIC | columns.search.policy | Search inclusion compiled through backend query semantics. |
| columns.search.backend_required | WPE_EXCEED | columns.safety.backend_truth | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.segment.view_ref | AUTHORED_ATOMIC | columns.segment.definition | Saved segment definition with structured query references. |
| columns.segment.url_share | WPE_EXCEED | columns.safety.segment_share | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.sort.default_direction | AUTHORED_ATOMIC | columns.sort.policy | Sorting request compiled through query/target adapter. |
| columns.sort.initial | AUTHORED_ATOMIC | columns.sort.policy | Sorting request compiled through query/target adapter. |
| columns.sort.null_placement | AUTHORED_ATOMIC | columns.sort.policy | Sorting request compiled through query/target adapter. |
| columns.sort.backend_required | WPE_EXCEED | columns.safety.backend_truth | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.sort.unavailable_reason | WPE_EXCEED | columns.safety.backend_truth | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.sort.expensive_warning | WPE_EXCEED | columns.safety.backend_truth | Future WPE safety/exceed guarantee with explicit contract dependency. |
| columns.source.native_property | INTEGRATION_ATOMIC | columns.source.native | Native object/property source binding. |
| columns.source.user_property | INTEGRATION_ATOMIC | columns.source.native | Native object/property source binding. |
| columns.source.computed | INTEGRATION_ATOMIC | columns.source.provider | Registered provider binding; no arbitrary executable callback. |
| columns.source.custom_provider | INTEGRATION_ATOMIC | columns.source.provider | Registered provider binding; no arbitrary executable callback. |
| columns.source.server_block | INTEGRATION_ATOMIC | columns.source.server_block | Allowlisted registered server-rendered block source. |
| columns.target.custom_entities | INTEGRATION_ATOMIC | columns.target.adapter | Typed target/provider adapter selection. |
| columns.target.woocommerce | INTEGRATION_ATOMIC | columns.target.adapter | Typed target/provider adapter selection. |
| columns.target.third_party | INTEGRATION_ATOMIC | columns.target.adapter | Typed target/provider adapter selection. |
| columns.text.truncate | AUTHORED_ATOMIC | columns.format.text | max_characters |
| columns.text.ellipsis | AUTHORED_ATOMIC | columns.format.text | Saved column layout and preview |
| columns.text.tooltip | AUTHORED_ATOMIC | columns.format.text | Saved column layout and preview |
| columns.text.empty_fallback | AUTHORED_ATOMIC | columns.format.text | Saved column layout and preview |
| columns.text.suffix | AUTHORED_ATOMIC | columns.format.text | Saved column layout and preview |
| columns.text.separator | AUTHORED_ATOMIC | columns.format.text | Text presentation setting. |
| columns.text.safe_html | AUTHORED_ATOMIC | columns.format.text | Text presentation setting. |
| columns.view.target_type | AUTHORED_ATOMIC | columns.view.definition | Column Set target |
| columns.view.target_key | AUTHORED_ATOMIC | columns.view.definition | Column Set target |
| columns.view.clone | AUTHORED_ATOMIC | columns.view.definition | Duplicate as draft |
| columns.view.default_sort | AUTHORED_ATOMIC | columns.view.definition | Shared revisioned View definition setting. |
| columns.view.default_filters | AUTHORED_ATOMIC | columns.view.definition | Shared revisioned View definition setting. |
| columns.visibility.not_authorization | WPE_EXCEED | columns.safety.accessibility_authorization | Future WPE safety/exceed guarantee with explicit contract dependency. |

## relations (27)

| Historical ID | Contract classification | Canonical IDs | Control or boundary |
|---|---|---|---|
| relations.extensibility.endpoint_adapter | COMPATIBILITY_PROVIDER_MAPPING | — | Registered provider adapter mapping. |
| relations.extensibility.storage_adapter | COMPATIBILITY_PROVIDER_MAPPING | — | Registered provider adapter mapping. |
| relations.integrity.transactional_mutation | WPE_EXCEED | — | Future WPE-exceed; not authored in V1. |
| relations.integrity.double_writer_guard | WPE_EXCEED | — | Future WPE-exceed; not authored in V1. |
| relations.integrity.reciprocal_consistency | WPE_EXCEED | — | Future WPE-exceed; not authored in V1. |
| relations.integrity.edge_health | WPE_EXCEED | — | Relation diagnostics |
| relations.lifecycle.delete_relation | EFFECTIVE_OR_DIAGNOSTIC | — | Runtime behavior; no authored option. |
| relations.lifecycle.delete_from_object | AUTHORED_ATOMIC | relations.definition.deletion_policy | Blocked by RelationRuntimePolicySupport until source object deletion hooks exist |
| relations.lifecycle.delete_to_object | AUTHORED_ATOMIC | relations.definition.deletion_policy | Blocked until target object deletion hooks exist |
| relations.lifecycle.orphan_scan | WPE_EXCEED | — | Future WPE-exceed; not authored in V1. |
| relations.lifecycle.repair_orphans | WPE_EXCEED | — | Future WPE-exceed; not authored in V1. |
| relations.lifecycle.impact_preview | WPE_EXCEED | — | Future WPE-exceed; not authored in V1. |
| relations.lifecycle.audit_changes | WPE_EXCEED | — | Future WPE-exceed; not authored in V1. |
| relations.lifecycle.bulk_connect | EFFECTIVE_OR_DIAGNOSTIC | — | Runtime behavior; no authored option. |
| relations.lifecycle.bulk_disconnect | EFFECTIVE_OR_DIAGNOSTIC | — | Runtime behavior; no authored option. |
| relations.lifecycle.bulk_replace | EFFECTIVE_OR_DIAGNOSTIC | — | Runtime behavior; no authored option. |
| relations.marketaudit.rest_read_policy | AUTHORED_ATOMIC | relations.definition.rest_policy | Exposure blocked pending REST policy enforcement |
| relations.migration.provider_import | COMPATIBILITY_PROVIDER_MAPPING | — | Registered provider adapter mapping. |
| relations.migration.storage_move | WPE_EXCEED | — | Future WPE-exceed; not authored in V1. |
| relations.observability.count_metrics | WPE_EXCEED | — | Edge count |
| relations.observability.slow_query_trace | WPE_EXCEED | — | Future WPE-exceed; not authored in V1. |
| relations.performance.edge_limit | WPE_EXCEED | — | Future WPE-exceed; not authored in V1. |
| relations.performance.query_budget | WPE_EXCEED | — | Future WPE-exceed; not authored in V1. |
| relations.performance.bulk_batch_size | WPE_EXCEED | — | Future WPE-exceed; not authored in V1. |
| relations.performance.index_health | WPE_EXCEED | — | Future WPE-exceed; not authored in V1. |
| relations.relation.prevent_cycles | WPE_EXCEED | — | Future WPE-exceed; not authored in V1. |
| relations.scope.multisite | AUTHORED_ATOMIC | relations.definition.multisite_scope | Site only. Network ownership is not supported |
