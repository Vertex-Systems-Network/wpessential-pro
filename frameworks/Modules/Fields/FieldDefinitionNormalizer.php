<?php

declare(strict_types=1);

namespace WPEssential\Modules\Fields;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use InvalidArgumentException;

final class FieldDefinitionNormalizer {

	private readonly FieldPresetRegistry $presets;

	public function __construct(
		private readonly FieldTypeRegistry $types = new FieldTypeRegistry(),
		?FieldPresetRegistry $presets = null,
	) {
		$this->presets = $presets ?? new FieldPresetRegistry( $this->types );
	}

	/**
	 * @param array<string,mixed> $field
	 * @return array<string,mixed>
	 */
	public function normalize( array $field ): array {
		$uuid          = $this->optionalUuid( $field['uuid'] ?? null );
		$submittedType = $this->requiredMachineKey( $field['type'] ?? null, 'Field type' );
		$requestedType = $this->requestedType( $submittedType, $field['preset'] ?? null );
		$key           = $this->requiredMachineKey( $field['key'] ?? null, 'Field key' );
		$label         = $field['label'] ?? '';
		if ( ! is_string( $label ) ) {
			throw new InvalidArgumentException( 'Field label must be a string.' );
		}

		$preset = null;
		if ( $this->presets->has( $requestedType ) ) {
			$preset = $this->presets->get( $requestedType );
			$type   = $preset->canonicalType;
		} else {
			$type = $requestedType;
		}
		$descriptor = $this->types->get( $type );

		$settings = $field['settings'] ?? [];
		if ( ! is_array( $settings ) || ( $settings !== [] && array_is_list( $settings ) ) ) {
			throw new InvalidArgumentException( 'Field settings must be a named map.' );
		}
		if ( $preset instanceof FieldPresetDescriptor ) {
			$settings = array_replace( $preset->defaults, $settings );
		}

		if ( in_array( $type, [ 'group', 'repeater', 'clone', 'flexible_content' ], true ) ) {
			if ( isset( $settings['row_layout'] ) && ! in_array( $settings['row_layout'], [ 'stack', 'grid' ], true ) ) {
				throw new InvalidArgumentException( 'Choose a stacked or grid layout.' );
			}
			foreach ( [ 'start_collapsed', 'allow_duplicate', 'allow_reorder' ] as $flag ) {
				if ( isset( $settings[ $flag ] ) && ! is_bool( $settings[ $flag ] ) ) {
					throw new InvalidArgumentException( 'Row flags must be boolean.' );
				}
			}
			foreach ( [ 'row_label', 'button_label' ] as $name ) {
				if ( isset( $settings[ $name ] ) && ( ! is_string( $settings[ $name ] ) || strlen( $settings[ $name ] ) > 160 || preg_match( '/[<>[:cntrl:]]/', $settings[ $name ] ) ) ) {
					throw new InvalidArgumentException( 'Use a short plain-text row label.' );
				}
			}
			if ( $type === 'repeater' || $type === 'flexible_content' ) {
				foreach ( [ 'min_rows', 'max_rows' ] as $name ) {
					if ( isset( $settings[ $name ] ) ) {
						$this->nonNegativeInt( $settings[ $name ], $name );
					}
				}
				if ( isset( $settings['min_rows'], $settings['max_rows'] ) && $settings['min_rows'] > $settings['max_rows'] ) {
					throw new InvalidArgumentException( 'Minimum rows exceeds maximum rows.' );
				}
			}
		}
		if ( in_array( $type, [ 'file', 'image' ], true ) ) {
			foreach ( [ 'bytes', 'width', 'height' ] as $unit ) {
				$low = 'min_' . $unit;
				$high = 'max_' . $unit;
				foreach ( [ $low, $high ] as $keyName ) {
					if ( isset( $settings[ $keyName ] ) ) {
						if ( $type === 'file' && $unit !== 'bytes' ) {
							throw new InvalidArgumentException( 'Dimensions require an image field.' );
						}
						$settings[ $keyName ] = $this->nonNegativeInt( $settings[ $keyName ], $keyName );
					}
				}
				if ( isset( $settings[ $low ], $settings[ $high ] ) && $settings[ $low ] > $settings[ $high ] ) {
					throw new InvalidArgumentException( 'Media minimum exceeds maximum for ' . $unit );
				}
			}
			if ( isset( $settings['mime_types'] ) ) {
				$types = $settings['mime_types'];
				if ( ! is_array( $types ) || ! array_is_list( $types ) || count( $types ) > 50 || $types === [] ) {
					throw new InvalidArgumentException( 'Supply one to fifty MIME types.' );
				}
				foreach ( $types as $mime ) {
					if ( ! is_string( $mime ) || ! preg_match( '~^[a-z0-9.+-]{1,64}/[a-z0-9.+-]{1,100}$~D', $mime ) || ( $type === 'image' && ! str_starts_with( $mime, 'image/' ) ) ) {
						throw new InvalidArgumentException( 'Use exact lowercase MIME types.' );
					}
				}
				$settings['mime_types'] = array_values( array_unique( $types ) );
			}
		}
		if ( $type === 'phone' ) {
			foreach ( [ 'phone_validate', 'phone_extension' ] as $phoneKey ) {
				if ( array_key_exists( $phoneKey, $settings ) && ! is_bool( $settings[ $phoneKey ] ) ) {
					throw new InvalidArgumentException( 'Invalid phone field flag.' );
				}
			}
		}
		if ( $type === 'text' ) {
			foreach ( [ 'input_type' => [ 'text', 'search', 'tel' ], 'text_pattern' => [ 'digits', 'slug', 'letters' ] ] as $name => $allowed ) {
				if ( isset( $settings[ $name ] ) && ! in_array( $settings[ $name ], $allowed, true ) ) {
					throw new InvalidArgumentException( 'Unsupported text control or pattern.' );
				}
			}
		}
		if ( $type === 'date' ) {
			foreach ( [ 'allowed_days', 'excluded_dates' ] as $option ) {
				if ( ! isset( $settings[ $option ] ) ) {
					continue;
				}
				$entries = $settings[ $option ];
				if ( ( $settings['precision'] ?? $settings['control_mode'] ?? 'day' ) !== 'day' || ! is_array( $entries ) || ! array_is_list( $entries ) || ! $entries || count( $entries ) > 366 ) {
					throw new InvalidArgumentException( 'Use a nonempty list with day precision.' );
				}
				foreach ( $entries as $entry ) {
					if ( $option === 'allowed_days' ) {
						if ( ! is_int( $entry ) || $entry < 1 || $entry > 7 ) {
							throw new InvalidArgumentException( 'Weekdays must be between 1 and 7.' );
						}
					} elseif ( ! is_string( $entry ) || ! preg_match( '/^([0-9]{4})-([0-9]{2})-([0-9]{2})$/D', $entry, $parts ) || ! checkdate( (int) $parts[2], (int) $parts[3], (int) $parts[1] ) ) {
						throw new InvalidArgumentException( 'Invalid excluded date.' );
					}
				}
				$settings[ $option ] = array_values( array_unique( $entries ) );
			}
		}
		if ( $type === 'datetime' ) {
			foreach ( [ 'min_datetime', 'max_datetime' ] as $keyName ) {
				$limit = $settings[ $keyName ] ?? null;
				if ( $limit === null ) {
					continue;
				}
				if ( ! is_string( $limit ) || ! preg_match( '/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$/D', $limit )
					|| ( \DateTimeImmutable::createFromFormat( '!Y-m-d\TH:i', $limit, new \DateTimeZone( 'UTC' ) ) ?: null )?->format( 'Y-m-d\TH:i' ) !== $limit ) {
					throw new InvalidArgumentException( 'Use a valid UTC date and time to the minute.' );
				}
			}
			if ( isset( $settings['min_datetime'], $settings['max_datetime'] ) && $settings['min_datetime'] > $settings['max_datetime'] ) {
				throw new InvalidArgumentException( 'Earliest instant exceeds latest instant.' );
			}
		}
		if ( in_array( $type, [ 'text', 'textarea' ], true ) ) {
			if ( isset( $settings['counter_mode'] ) && ! in_array( $settings['counter_mode'], [ 'characters', 'words' ], true ) ) {
				throw new InvalidArgumentException( 'Choose a character or word counter.' );
			}
			if ( isset( $settings['counter_limit'] ) ) {
				$this->positiveInt( $settings['counter_limit'], 'counter_limit' );
			}
			if ( isset( $settings['counter_enforce'] ) && ! is_bool( $settings['counter_enforce'] ) ) {
				throw new InvalidArgumentException( 'Invalid counter enforcement flag.' );
			}
			if ( ! empty( $settings['counter_enforce'] ) && ! isset( $settings['counter_limit'], $settings['counter_mode'] ) ) {
				throw new InvalidArgumentException( 'Select a counter and a limit before enforcing it.' );
			}
			if ( isset( $settings['counter_label'] ) && ( ! is_string( $settings['counter_label'] ) || strlen( $settings['counter_label'] ) > 160 || preg_match( '/[<>[:cntrl:]]/', $settings['counter_label'] ) ) ) {
				throw new InvalidArgumentException( 'Use a short plain-text counter label.' );
			}
		}
		if ( $type === 'textarea' && isset( $settings['rows'] ) ) {
			$settings['rows'] = $this->positiveInt( $settings['rows'], 'rows' );
			if ( $settings['rows'] > 100 ) {
				throw new InvalidArgumentException( 'Textarea height cannot exceed 100 rows.' );
			}
		}
		if ( $type === 'angle' ) {
			foreach ( [ 'min', 'max' ] as $bound ) {
				if ( isset( $settings[ $bound ] ) && ( ! is_numeric( $settings[ $bound ] ) || ! is_finite( (float) $settings[ $bound ] ) ) ) {
					throw new InvalidArgumentException( 'Angle bounds must be finite numbers.' );
				}
			}
			if ( isset( $settings['min'], $settings['max'] ) && $settings['min'] > $settings['max'] ) {
				throw new InvalidArgumentException( 'Angle minimum exceeds maximum.' );
			}
		}
		if ( in_array( $type, [ 'number', 'range', 'angle' ], true ) && isset( $settings['step'] ) && $settings['step'] !== 'any' ) {
			$step = $settings['step'];
			if ( ! is_numeric( $step ) || ! is_finite( (float) $step ) || (float) $step <= 0 ) {
				throw new InvalidArgumentException( 'Numeric step must be positive and finite.' );
			}
			$settings['step'] = (float) $step;
		}
		if ( $type === 'date' && ( isset( $settings['min_date'] ) || isset( $settings['max_date'] ) ) ) {
			if ( ( $settings['precision'] ?? $settings['control_mode'] ?? 'day' ) !== 'day' ) {
				throw new InvalidArgumentException( 'Clear day limits before using month or week precision.' );
			}
			foreach ( [ 'min_date', 'max_date' ] as $bound ) {
				$day = $settings[ $bound ] ?? null;
				if ( $day !== null && ( ! is_string( $day ) || ! preg_match( '/^([0-9]{4})-([0-9]{2})-([0-9]{2})$/D', $day, $parts ) || ! checkdate( (int) $parts[2], (int) $parts[3], (int) $parts[1] ) ) ) {
					throw new InvalidArgumentException( 'Use a valid YYYY-MM-DD date.' );
				}
			}
			if ( isset( $settings['min_date'], $settings['max_date'] ) && $settings['min_date'] > $settings['max_date'] ) {
				throw new InvalidArgumentException( 'Earliest date exceeds latest date.' );
			}
		}

		if ( isset( $settings['choice_provider'] ) && ( ! in_array( $type, [ 'select', 'select_advanced', 'combobox', 'autocomplete', 'radio', 'button_group', 'checkbox_list' ], true )
			|| ! in_array( $settings['choice_provider'], [ 'post_types', 'taxonomies' ], true ) ) ) {
			throw new InvalidArgumentException( 'Unsupported dynamic choice provider.' );
		}
		foreach ( [ 'choice_custom_only', 'choice_show_slug' ] as $option ) {
			if ( array_key_exists( $option, $settings ) && ! is_bool( $settings[ $option ] ) ) {
				throw new InvalidArgumentException( 'Choice provider switches must be boolean.' );
			}
		}
		if ( array_key_exists( 'conditional_enabled', $settings ) && ! is_bool( $settings['conditional_enabled'] ) ) {
			throw new InvalidArgumentException( 'Conditional visibility requires a boolean switch.' );
		}
		foreach ( [ 'conditional_action' => [ 'show', 'hide' ], 'conditional_match' => [ 'any', 'all' ] ] as $keyName => $choices ) {
			if ( array_key_exists( $keyName, $settings ) && ! in_array( $settings[ $keyName ], $choices, true ) ) {
				throw new InvalidArgumentException( 'Invalid conditional visibility option.' );
			}
		}
		if ( array_key_exists( 'conditional_logic', $settings ) ) {
			$settings['conditional_logic'] = FieldConditionalLogic::normalize( $settings['conditional_logic'] );
			if ( $settings['conditional_logic'] === [] ) {
				unset( $settings['conditional_logic'] );
			}
		}

		if ( $descriptor->key === 'code_editor' && ( ( $settings['execute'] ?? false ) === true || ( $settings['eval'] ?? false ) === true ) ) {
			throw new InvalidArgumentException( 'Code fields store text only and can never enable PHP/JS execution.' );
		}

		$showInRest = $field['show_in_rest'] ?? false;
		if ( ! is_bool( $showInRest ) ) {
			throw new InvalidArgumentException( 'Field show_in_rest must be boolean.' );
		}

		$restSchema = $field['rest_schema'] ?? 'auto';
		if ( ! is_string( $restSchema ) || $restSchema !== 'auto' ) {
			throw new InvalidArgumentException( 'Field rest_schema V1 must be "auto" so the certified compiler derives the native schema.' );
		}

		if ( in_array( $type, [ 'password', 'relationship', 'hidden' ], true ) ) {
			$showInRest = false;
		}
		if ( $type === 'password' && array_diff_key( $settings, array_flip( [ 'required', 'conditional_logic', 'conditional_enabled', 'conditional_action', 'conditional_match' ] ) ) ) {
			throw new InvalidArgumentException( 'Secret fields accept reference selection only.' );
		}
		foreach ( [ 'fixed_value', 'layouts', 'relation_id' ] as $option ) {
			if ( isset( $settings[ $option ] ) && ( ! is_string( $settings[ $option ] ) || strlen( $settings[ $option ] ) > 512 || preg_match( '/[<>[:cntrl:]]/', $settings[ $option ] ) ) ) {
				throw new InvalidArgumentException( 'Invalid field configuration.' );
			}
		}
		$repeat    = $this->repeatability( $field, $descriptor );
		$subfields = $this->subfields( $field, $descriptor );

		return [
			'uuid'                  => $uuid,
			'key'                   => $key,
			'label'                 => trim( $label ),
			'instructions'          => self::instructions( $field['instructions'] ?? '' ),
			'type'                  => $descriptor->key,
			'preset'                => $preset?->key,
			'logical_type'          => $descriptor->logicalType,
			'editor_control'        => $descriptor->editorControl,
			'editor_strategy'       => $descriptor->enhancedControlRequired ? 'enhanced' : 'standard',
			'native_browser_picker' => false,
			'stores_value'          => $type === 'relationship' ? false : $descriptor->storesValue,
			'show_in_rest'          => $showInRest,
			'rest_schema'           => $restSchema,
			'settings'              => $settings,
			'repeatability'         => $repeat,
			'subfields'             => $subfields,
		];
	}

	/** Help text shown under the field; plain text only. */
	private static function instructions( mixed $value ): string {
		if ( ! is_string( $value ) ) {
			throw new InvalidArgumentException( 'Field instructions must be text.' );
		}
		$value = trim( $value );
		if ( mb_strlen( $value ) > 1000 || str_contains( $value, '<' ) ) {
			throw new InvalidArgumentException( 'Field instructions must be plain text up to 1000 characters.' );
		}

		return $value;
	}

	private function requestedType( string $submittedType, mixed $submittedPreset ): string {
		if ( $submittedPreset === null ) {
			return $submittedType;
		}
		if ( ! is_string( $submittedPreset ) || ! $this->presets->has( $submittedPreset ) ) {
			throw new InvalidArgumentException( 'Field preset must reference a registered preset or be null.' );
		}
		$preset = $this->presets->get( $submittedPreset );
		if ( $preset->canonicalType !== $submittedType ) {
			throw new InvalidArgumentException(
				sprintf(
					'Field preset "%s" does not compile to submitted canonical type "%s".',
					$submittedPreset,
					$submittedType,
				)
			);
		}
		return $submittedPreset;
	}

	/**
	 * @param array<string,mixed> $field
	 * @return array<string,mixed>
	 */
	private function repeatability( array $field, FieldTypeDescriptor $descriptor ): array {
		$canonical = $field['repeatability'] ?? null;
		if ( $canonical !== null && ( ! is_array( $canonical ) || array_is_list( $canonical ) ) ) {
			throw new InvalidArgumentException( 'Canonical repeatability must be a named map when supplied.' );
		}
		if ( is_array( $canonical ) && isset( $canonical['mode'] )
			&& ( ! is_string( $canonical['mode'] ) || $canonical['mode'] !== ( $descriptor->managesItsOwnRows() ? 'container_managed' : $descriptor->repeatabilityMode ) )
		) {
			throw new InvalidArgumentException( 'Canonical repeatability mode does not match the field type.' );
		}

		if ( $descriptor->managesItsOwnRows() ) {
			if ( ( $field['cloneable'] ?? false ) === true || ( $field['repeatable'] ?? false ) === true ) {
				throw new InvalidArgumentException(
					sprintf(
						'Field type "%s" manages row repeatability internally; use its row settings instead of common cloneable.',
						$descriptor->key,
					)
				);
			}
			return [
				'mode'     => 'container_managed',
				'enabled'  => true,
				'sortable' => $descriptor->sortableClones,
			];
		}

		$enabled = array_key_exists( 'cloneable', $field )
			? $field['cloneable']
			: ( array_key_exists( 'repeatable', $field ) ? $field['repeatable'] : ( $canonical['enabled'] ?? false ) );
		if ( ! is_bool( $enabled ) ) {
			throw new InvalidArgumentException( 'cloneable/repeatable must be boolean.' );
		}
		$sortable = array_key_exists( 'sortable', $field ) ? $field['sortable'] : ( $canonical['sortable'] ?? false );
		if ( ! is_bool( $sortable ) ) {
			throw new InvalidArgumentException( 'sortable must be boolean.' );
		}

		if ( $enabled && ! $descriptor->supportsCloneableValues() ) {
			throw new InvalidArgumentException( sprintf( 'Field type "%s" does not store repeatable values.', $descriptor->key ) );
		}
		if ( $sortable && ! $enabled ) {
			throw new InvalidArgumentException( 'Sortable clones require cloneable/repeatable to be enabled first.' );
		}
		if ( $sortable && ! $descriptor->sortableClones ) {
			throw new InvalidArgumentException( sprintf( 'Field type "%s" does not support sortable clones.', $descriptor->key ) );
		}

		$minSource = array_key_exists( 'min_clones', $field ) ? $field['min_clones'] : ( $canonical['min'] ?? 0 );
		$min       = $this->nonNegativeInt( $minSource, 'min_clones' );
		$maxSource = array_key_exists( 'max_clones', $field ) ? $field['max_clones'] : ( $canonical['max'] ?? null );
		$max       = $maxSource;
		if ( $max !== null ) {
			$max = $this->positiveInt( $max, 'max_clones' );
			if ( $max < $min ) {
				throw new InvalidArgumentException( 'max_clones cannot be lower than min_clones.' );
			}
		}

		$cloneDefault    = array_key_exists( 'clone_default', $field ) ? $field['clone_default'] : ( $canonical['clone_default'] ?? false );
		$storeAsMultiple = array_key_exists( 'clone_as_multiple', $field ) ? $field['clone_as_multiple'] : ( $canonical['store_as_multiple'] ?? false );
		$emptyStart      = array_key_exists( 'clone_empty_start', $field ) ? $field['clone_empty_start'] : ( $canonical['empty_start'] ?? false );
		$addLabel        = array_key_exists( 'add_button_label', $field ) ? $field['add_button_label'] : ( $canonical['add_button_label'] ?? null );

		return [
			'mode'              => $descriptor->repeatabilityMode,
			'enabled'           => $enabled,
			'sortable'          => $sortable,
			'clone_default'     => $this->boolValue( $cloneDefault, 'clone_default' ),
			'store_as_multiple' => $this->boolValue( $storeAsMultiple, 'clone_as_multiple' ),
			'empty_start'       => $this->boolValue( $emptyStart, 'clone_empty_start' ),
			'min'               => $min,
			'max'               => $max,
			'add_button_label'  => $this->optionalString( $addLabel ),
		];
	}

	/**
	 * @param array<string,mixed> $field
	 * @return list<array<string,mixed>>
	 */
	private function subfields( array $field, FieldTypeDescriptor $descriptor ): array {
		$value = $field['subfields'] ?? [];
		if ( ! is_array( $value ) || ! array_is_list( $value ) ) {
			throw new InvalidArgumentException( 'subfields must be a list.' );
		}
		$supportsSubfields = in_array( $descriptor->key, [ 'group', 'repeater', 'clone', 'flexible_content' ], true );
		if ( ! $supportsSubfields && $value !== [] ) {
			throw new InvalidArgumentException( sprintf( 'Field type "%s" cannot contain subfields.', $descriptor->key ) );
		}

		$normalized = [];
		$keys       = [];
		foreach ( $value as $subfield ) {
			if ( ! is_array( $subfield ) ) {
				throw new InvalidArgumentException( 'Each subfield must be an object/map.' );
			}
			$item   = $this->normalize( $subfield );
			$subKey = $item['key'];
			if ( ! is_string( $subKey ) || isset( $keys[ $subKey ] ) ) {
				throw new InvalidArgumentException( 'Subfield keys must be unique within their container.' );
			}
			$keys[ $subKey ] = true;
			$normalized[]    = $item;
		}
		return $normalized;
	}

	private function optionalUuid( mixed $value ): ?string {
		if ( $value === null ) {
			return null;
		}
		if ( ! is_string( $value ) || preg_match( '/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/', $value ) !== 1 ) {
			throw new InvalidArgumentException( 'Field uuid must be a lowercase RFC 4122 UUID or null before first save.' );
		}
		return $value;
	}

	private function requiredMachineKey( mixed $value, string $label ): string {
		if ( ! is_string( $value ) || preg_match( '/^[a-z0-9][a-z0-9_-]{0,63}$/', $value ) !== 1 ) {
			throw new InvalidArgumentException( sprintf( '%s must be a lowercase machine key up to 64 characters.', $label ) );
		}
		return $value;
	}

	private function boolValue( mixed $value, string $label ): bool {
		if ( ! is_bool( $value ) ) {
			throw new InvalidArgumentException( sprintf( '%s must be boolean.', $label ) );
		}
		return $value;
	}

	private function nonNegativeInt( mixed $value, string $label ): int {
		if ( ! is_int( $value ) || $value < 0 ) {
			throw new InvalidArgumentException( sprintf( '%s must be a non-negative integer.', $label ) );
		}
		return $value;
	}

	private function positiveInt( mixed $value, string $label ): int {
		if ( ! is_int( $value ) || $value < 1 ) {
			throw new InvalidArgumentException( sprintf( '%s must be a positive integer.', $label ) );
		}
		return $value;
	}

	private function optionalString( mixed $value ): ?string {
		if ( $value === null ) {
			return null;
		}
		if ( ! is_string( $value ) ) {
			throw new InvalidArgumentException( 'add_button_label must be a string or null.' );
		}
		$value = trim( $value );
		return $value === '' ? null : $value;
	}
}
