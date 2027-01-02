<?php

declare(strict_types=1);

namespace WPEssential\Modules\Fields;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use DateTimeImmutable;
use DateTimeZone;
use InvalidArgumentException;
use Throwable;

final class FieldValueNormalizer {

	/**
	 * Normalize a submitted value against one normalized Field definition.
	 *
	 * This is deliberately fail-closed. Types that require an owning engine/provider
	 * (for example Relations) are rejected until their adapter is explicitly wired.
	 *
	 * @param array<string,mixed> $field
	 */
	public function normalize( array $field, mixed $value ): mixed {
		$this->assertNormalizedField( $field );

		if ( $field['stores_value'] === false ) {
			if ( $value !== null && $value !== '' && $value !== [] ) {
				throw new InvalidArgumentException( sprintf( 'UI-only field "%s" cannot persist a value.', $field['key'] ) );
			}
			return null;
		}

		if ( $field['type'] === 'password' && ( ! function_exists( 'current_user_can' ) || ! current_user_can( 'manage_options' ) ) ) {
			throw new InvalidArgumentException( 'Only administrators can change secret references.' );
		}
		if ( $field['type'] === 'hidden' && $value !== ( $field['settings']['fixed_value'] ?? '' ) ) {
			throw new InvalidArgumentException( 'Hidden value differs from its definition.' );
		}
		$settings    = $field['settings'];
		$required    = $this->boolSetting( $settings, 'required', false );
		$emptyScalar = $value === null || $value === '';
		if ( $required && ( $emptyScalar || $value === [] ) ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" is required.', $field['key'] ) );
		}
		if ( $emptyScalar ) {
			return null;
		}

		$repeatability = $field['repeatability'];
		if ( ( $repeatability['mode'] ?? null ) !== 'container_managed' && ( $repeatability['enabled'] ?? false ) === true ) {
			if ( ! is_array( $value ) || ! array_is_list( $value ) ) {
				throw new InvalidArgumentException( sprintf( 'Repeatable field "%s" requires a list value.', $field['key'] ) );
			}
			$this->assertItemCount( $field, $value, $repeatability );
			return array_map( fn ( mixed $item ): mixed => $this->normalizeSingle( $field, $item ), $value );
		}

		return $this->normalizeSingle( $field, $value );
	}

	/** @param array<string,mixed> $field */
	private function normalizeSingle( array $field, mixed $value ): mixed {
		$type = $field['type'];
		if ( ! is_string( $type ) ) {
			throw new InvalidArgumentException( 'Normalized field type must be a string.' );
		}

		if ( ( $field['settings']['reference_only'] ?? false ) === true && in_array( $type, [ 'user', 'taxonomy', 'page_link', 'nav_menu', 'sidebar' ], true ) ) {
			foreach ( (array) $value as $ref ) {
				$id = is_scalar( $ref ) ? (int) $ref : 0;
				$valid = match ( $type ) {
					'user' => $id > 0 && function_exists( 'get_userdata' ) && get_userdata( $id ) && current_user_can( 'edit_user', $id ),
					'taxonomy' => $id > 0 && function_exists( 'term_exists' ) && term_exists( $id ) && current_user_can( 'edit_term', $id ),
					'page_link' => $id > 0 && function_exists( 'get_post_type' ) && get_post_type( $id ) === 'page' && current_user_can( 'read_post', $id ),
					'nav_menu' => is_string( $ref ) && function_exists( 'wp_get_nav_menu_object' ) && current_user_can( 'edit_theme_options' ) && wp_get_nav_menu_object( $ref ),
					'sidebar' => is_string( $ref ) && isset( $GLOBALS['wp_registered_sidebars'][ $ref ] ) && current_user_can( 'edit_theme_options' ),
				};
				if ( ! $valid ) {
					throw new InvalidArgumentException( 'Invalid or inaccessible reference.' );
				}
			}
		}
		if ( in_array( $type, [ 'wysiwyg', 'block_editor' ], true ) ) {
			if ( ! function_exists( 'wp_kses_post' ) ) {
				throw new InvalidArgumentException( 'WordPress content sanitization is required.' );
			}
			return wp_kses_post( $this->stringValue( $field, $value ) );
		}
		if ( in_array( $type, [ 'key_value', 'palette' ], true ) ) {
			if ( ! is_array( $value ) || ! array_is_list( $value ) || count( $value ) > 100 ) {
				throw new InvalidArgumentException( 'Provide at most 100 list entries.' );
			}
			if ( $type === 'palette' ) {
				return array_map( fn ( mixed $color ): string => $this->colorValue( $field, $color ), $value );
			}
			$keys = [];
			foreach ( $value as $pair ) {
				if ( ! is_array( $pair ) || count( $pair ) !== 2 || ! is_string( $pair['key'] ?? null ) || ! preg_match( '/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/D', $pair['key'] )
					|| isset( $keys[ $pair['key'] ] ) || ! is_string( $pair['value'] ?? null ) || preg_match( '/\R/', $pair['value'] ) || strlen( $pair['value'] ) > 1024 ) {
					throw new InvalidArgumentException( 'Use unique key=value pairs, one per line.' );
				}
				$keys[ $pair['key'] ] = true;
			}
			return $value;
		}
		if ( isset( self::COMPONENTS[ $type ] ) ) {
			return $this->components( $field, $value );
		}
		if ( $type === 'hidden' ) {
			$fixed = $field['settings']['fixed_value'] ?? '';
			if ( ! is_string( $fixed ) || $value !== $fixed ) {
				throw new InvalidArgumentException( 'Hidden value differs from its definition.' );
			}
			return $fixed;
		}
		if ( $type === 'password' ) {
			if ( ! is_string( $value ) || ! isset( self::secretReferences()[ $value ] ) ) {
				throw new InvalidArgumentException( 'Choose a registered secret reference.' );
			}
			return $value;
		}
		if ( $type === 'image_select' ) {
			foreach ( (array) $value as $image ) {
				if ( ! is_scalar( $image ) || ! ctype_digit( (string) $image ) || ! function_exists( 'wp_attachment_is_image' ) || ! wp_attachment_is_image( (int) $image ) || ! current_user_can( 'read_post', (int) $image ) ) {
					throw new InvalidArgumentException( 'Choose an available image.' );
				}
			}
		}
		return match ( $type ) {
			'text', 'textarea', 'code_editor', 'markdown', 'phone' => $this->stringValue( $field, $value ),
			'email' => $this->emailValue( $field, $value ),
			'url', 'oembed' => $this->urlValue( $field, $value ),
			'number', 'range', 'angle' => $this->numberValue( $field, $value ),
			'true_false', 'switcher', 'checkbox' => $this->booleanValue( $field, $value ),
			'checkbox_list', 'text_list' => $this->scalarListValue( $field, $value ),
			'image_select', 'radio', 'button_group', 'select', 'select_advanced', 'autocomplete', 'combobox' => $this->choiceValue( $field, $value ),
			'date' => $this->dateValue( $field, $value ),
			'time' => $this->timeValue( $field, $value ),
			'datetime' => $this->dateTimeValue( $field, $value ),
			'color' => $this->colorValue( $field, $value ),
			'image', 'file', 'media', 'video' => $this->positiveIntegerReference( $field, $value ),
			'gallery', 'file_advanced' => $this->positiveIntegerReferenceList( $field, $value ),
			'post_object', 'page_link' => $this->positiveIntegerReference( $field, $value ),
			'posts' => $this->positiveIntegerReferenceList( $field, $value ),
			'taxonomy', 'user' => $this->wordpressEntityValue( $field, $value ),
			'nav_menu', 'sidebar', 'icon' => $this->machineReference( $field, $value ),
			'clone', 'group' => $this->groupValue( $field, $value ),
			'flexible_content', 'repeater' => $this->repeaterValue( $field, $value ),
			'relationship' => throw new InvalidArgumentException( 'Relationship values are owned by the Relations Engine and cannot be normalized as ordinary field meta.' ),
			default => throw new InvalidArgumentException( sprintf( 'Field value normalization for type "%s" is not implemented yet.', $type ) ),
		};
	}

	/** @param array<string,mixed> $field */
	private function stringValue( array $field, mixed $value ): string {
		if ( ! is_string( $value ) ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" requires a string value.', $field['key'] ) );
		}
		$settings = $field['settings'];
		$trim     = $this->boolSetting( $settings, 'trim', in_array( $field['type'], [ 'text', 'email', 'url' ], true ) );
		$value    = $trim ? trim( $value ) : $value;
		if ( $field['type'] === 'phone' && ( $settings['phone_validate'] ?? false ) && $value !== '' ) {
			$number = trim( $value );
			if ( $settings['phone_extension'] ?? false ) {
				$number = (string) preg_replace( '/\s*(?:ext\.?|x)\s*[0-9]{1,8}$/iD', '', $number );
			}
			$number = str_replace( [ ' ', '-', '(', ')', '.' ], '', $number );
			if ( ! preg_match( '/^\+?[0-9]{3,15}$/D', $number ) ) {
				throw new InvalidArgumentException( 'Enter a valid phone number.' );
			}
		}
		if ( ( $settings['counter_enforce'] ?? false ) === true ) {
			$pattern = ( $settings['counter_mode'] ?? '' ) === 'words' ? '/\S+/u' : '/./us';
			$count = preg_match_all( $pattern, str_replace( [ "\r\n", "\r" ], "\n", $value ) );
			if ( $count === false || $count > ( $settings['counter_limit'] ?? 0 ) ) {
				throw new InvalidArgumentException( 'Value exceeds the configured counter limit.' );
			}
		}
		$length   = function_exists( 'mb_strlen' ) ? mb_strlen( $value ) : strlen( $value );
		$min      = $this->optionalNonNegativeInt( $settings['min_length'] ?? null, 'min_length' );
		$max      = $this->optionalNonNegativeInt( $settings['max_length'] ?? ( $settings['maxlength'] ?? null ), 'max_length' );
		if ( $min !== null && $length < $min ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" is shorter than its minimum length.', $field['key'] ) );
		}
		if ( $max !== null && $length > $max ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" exceeds its maximum length.', $field['key'] ) );
		}
		if ( $field['type'] === 'text' && isset( $settings['text_pattern'] ) ) {
			$pattern = match ( $settings['text_pattern'] ) {
				'digits' => '/^[0-9]+$/D',
				'slug' => '/^[a-z0-9]+(?:-[a-z0-9]+)*$/D',
				'letters' => '/^[\p{L}\p{M} ]+$/uD',
				default => null,
			};
			if ( $pattern === null || preg_match( $pattern, $value ) !== 1 ) {
				throw new InvalidArgumentException( 'Text does not match the selected pattern.' );
			}
		}
		return $value;
	}

	/** @param array<string,mixed> $field */
	private function emailValue( array $field, mixed $value ): string {
		$email = $this->stringValue( $field, $value );
		if ( filter_var( $email, FILTER_VALIDATE_EMAIL ) === false ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" requires a valid email address.', $field['key'] ) );
		}
		return $email;
	}

	/** @param array<string,mixed> $field */
	private function urlValue( array $field, mixed $value ): string {
		$url = $this->stringValue( $field, $value );
		if ( filter_var( $url, FILTER_VALIDATE_URL ) === false ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" requires a valid URL.', $field['key'] ) );
		}
		$scheme  = strtolower( (string) parse_url( $url, PHP_URL_SCHEME ) );
		$allowed = $field['settings']['allowed_schemes'] ?? [ 'http', 'https' ];
		if ( ! is_array( $allowed ) || ! array_is_list( $allowed ) || ! in_array( $scheme, $allowed, true ) ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" URL scheme is not allowed.', $field['key'] ) );
		}
		return $url;
	}

	/** @param array<string,mixed> $field */
	private function numberValue( array $field, mixed $value ): int|float {
		if ( ! is_int( $value ) && ! is_float( $value ) && ! ( is_string( $value ) && is_numeric( $value ) ) ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" requires a numeric value.', $field['key'] ) );
		}
		$settings = $field['settings'];
		$integer  = $this->boolSetting( $settings, 'integer', false );
		if ( $integer ) {
			if ( filter_var( $value, FILTER_VALIDATE_INT ) === false ) {
				throw new InvalidArgumentException( sprintf( 'Field "%s" requires an integer value.', $field['key'] ) );
			}
			$normalized = (int) $value;
		} else {
			$normalized = is_int( $value ) ? $value : (float) $value;
		}
		if ( ! is_finite( (float) $normalized ) ) {
			throw new InvalidArgumentException( 'Numeric field values must be finite.' );
		}
		$min = $this->optionalNumber( $settings['min'] ?? null, 'min' );
		$max = $this->optionalNumber( $settings['max'] ?? null, 'max' );
		if ( $min !== null && $normalized < $min ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" is below its minimum.', $field['key'] ) );
		}
		if ( $max !== null && $normalized > $max ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" exceeds its maximum.', $field['key'] ) );
		}
		if ( isset( $settings['step'] ) && $settings['step'] !== 'any' ) {
			$step = $this->optionalNumber( $settings['step'], 'step' );
			if ( $step === null || $step <= 0 || ! is_finite( (float) $step ) ) {
				throw new InvalidArgumentException( 'Invalid numeric step.' );
			}
			$units = ( $normalized - ( $min ?? 0 ) ) / $step;
			if ( ! is_finite( $units ) || abs( $units - round( $units ) ) > min( 0.000001, 1e-10 * max( 1, abs( $units ) ) ) ) {
				throw new InvalidArgumentException( 'Value must match the configured step.' );
			}
		}
		return $normalized;
	}

	/** @param array<string,mixed> $field */
	private function booleanValue( array $field, mixed $value ): bool {
		if ( ! is_bool( $value ) ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" requires a boolean value.', $field['key'] ) );
		}
		return $value;
	}

	/** @param array<string,mixed> $field @return list<int|float|string|bool> */
	private function scalarListValue( array $field, mixed $value ): array {
		if ( ! is_array( $value ) || ! array_is_list( $value ) ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" requires a list.', $field['key'] ) );
		}
		$normalized = [];
		foreach ( $value as $item ) {
			$normalized[] = $this->scalar( $field, $item );
		}
		$this->assertChoiceMembership( $field, $normalized );
		return $normalized;
	}

	/** @param array<string,mixed> $field */
	private function choiceValue( array $field, mixed $value ): mixed {
		$multiple = $this->boolSetting( $field['settings'], 'multiple', false );
		if ( $multiple ) {
			return $this->scalarListValue( $field, $value );
		}
		$normalized = $this->scalar( $field, $value );
		$this->assertChoiceMembership( $field, [ $normalized ] );
		return $normalized;
	}

	/** @param array<string,mixed> $field */
	private function scalar( array $field, mixed $value ): int|float|string|bool {
		if ( ! is_int( $value ) && ! is_float( $value ) && ! is_string( $value ) && ! is_bool( $value ) ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" accepts scalar choices only.', $field['key'] ) );
		}
		return $value;
	}

	/** @param array<string,mixed> $field */
	public static function resolveChoices( array $field ): mixed {
		$settings = $field['settings'] ?? [];
		$source = $settings['choice_provider'] ?? null;
		if ( $source === null ) {
			return $settings['choices'] ?? null;
		}
		$args = [ 'public' => true ];
		if ( ( $settings['choice_custom_only'] ?? false ) === true ) {
			$args['_builtin'] = false;
		}
		$objects = match ( $source ) {
			'post_types' => function_exists( 'get_post_types' ) ? get_post_types( $args, 'objects' ) : [],
			'taxonomies' => function_exists( 'get_taxonomies' ) ? get_taxonomies( $args, 'objects' ) : [],
			default => [],
		};
		$choices = [];
		foreach ( $objects as $key => $object ) {
			if ( ! is_string( $key ) || ! is_string( $object->label ?? null ) ) {
				continue;
			}
			$choices[ $key ] = $object->label . ( ( $settings['choice_show_slug'] ?? false ) === true ? ' (' . $key . ')' : '' );
		}
		natcasesort( $choices );
		return $choices;
	}

	/** @param array<string,mixed> $field @param list<int|float|string|bool> $values */
	private function assertChoiceMembership( array $field, array $values ): void {
		$choices = self::resolveChoices( $field );
		if ( $choices === null ) {
			return;
		}
		if ( ! is_array( $choices ) ) {
			throw new InvalidArgumentException( 'choices must be a list or named map.' );
		}
		$allowed = array_is_list( $choices ) ? $choices : array_keys( $choices );
		foreach ( $values as $value ) {
			if ( ! in_array( $value, $allowed, true ) ) {
				throw new InvalidArgumentException( sprintf( 'Field "%s" contains a value outside its allowed choices.', $field['key'] ) );
			}
		}
	}

	/** @param array<string,mixed> $field */
	private function dateValue( array $field, mixed $value ): string {
		if ( ! is_string( $value ) ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" requires a date string.', $field['key'] ) );
		}
		$mode = $field['settings']['precision'] ?? ( $field['settings']['control_mode'] ?? 'day' );
		if ( $mode === 'week' ) {
			if ( preg_match( '/^\d{4}-W(?:0[1-9]|[1-4]\d|5[0-3])$/', $value ) !== 1 ) {
				throw new InvalidArgumentException( sprintf( 'Field "%s" requires an ISO week value.', $field['key'] ) );
			}
			return $value;
		}
		if ( $mode === 'month' ) {
			if ( preg_match( '/^\d{4}-(?:0[1-9]|1[0-2])$/', $value ) !== 1 ) {
				throw new InvalidArgumentException( sprintf( 'Field "%s" requires a YYYY-MM month value.', $field['key'] ) );
			}
			return $value;
		}
		$date = DateTimeImmutable::createFromFormat( '!Y-m-d', $value );
		if ( ! $date instanceof DateTimeImmutable || $date->format( 'Y-m-d' ) !== $value ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" requires a valid YYYY-MM-DD date.', $field['key'] ) );
		}
		if ( in_array( $value, $field['settings']['excluded_dates'] ?? [], true )
			|| ( isset( $field['settings']['allowed_days'] ) && ! in_array( (int) $date->format( 'N' ), $field['settings']['allowed_days'], true ) ) ) {
			throw new InvalidArgumentException( 'This day is unavailable.' );
		}
		if ( ( isset( $field['settings']['min_date'] ) && $value < $field['settings']['min_date'] )
			|| ( isset( $field['settings']['max_date'] ) && $value > $field['settings']['max_date'] ) ) {
			throw new InvalidArgumentException( 'Date is outside the allowed interval.' );
		}
		return $value;
	}

	/** @param array<string,mixed> $field */
	private function timeValue( array $field, mixed $value ): string {
		if ( ! is_string( $value ) || preg_match( '/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/', $value ) !== 1 ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" requires HH:MM or HH:MM:SS.', $field['key'] ) );
		}
		return $value;
	}

	/** @param array<string,mixed> $field */
	private function dateTimeValue( array $field, mixed $value ): string {
		if ( ! is_string( $value ) ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" requires an RFC3339 datetime.', $field['key'] ) );
		}
		try {
			$instant = new DateTimeImmutable( $value );
		} catch ( Throwable ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" requires an RFC3339 datetime.', $field['key'] ) );
		}
		if ( preg_match( '/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/', $value ) !== 1 ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" requires an explicit timezone offset.', $field['key'] ) );
		}
		$minute = $instant->setTimezone( new DateTimeZone( 'UTC' ) )->format( 'Y-m-d\TH:i' );
		if ( ( isset( $field['settings']['min_datetime'] ) && $minute < $field['settings']['min_datetime'] )
			|| ( isset( $field['settings']['max_datetime'] ) && $minute > $field['settings']['max_datetime'] ) ) {
			throw new InvalidArgumentException( 'Date and time are outside the permitted UTC minutes.' );
		}
		return $instant->setTimezone( new DateTimeZone( 'UTC' ) )->format( 'Y-m-d\TH:i:s\Z' );
	}

	/** @param array<string,mixed> $field */
	private function colorValue( array $field, mixed $value ): string {
		if ( ! is_string( $value ) ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" requires a color string.', $field['key'] ) );
		}
		$value = strtolower( trim( $value ) );
		$valid = preg_match( '/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/', $value ) === 1
			|| $this->validRgbColor( $value )
			|| $this->validHslColor( $value );
		if ( ! $valid ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" requires a supported HEX/RGB/RGBA/HSL/HSLA color.', $field['key'] ) );
		}
		return $value;
	}

	private function validRgbColor( string $value ): bool {
		if ( preg_match( '/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/', $value, $matches ) === 1 ) {
			return (int) $matches[1] <= 255 && (int) $matches[2] <= 255 && (int) $matches[3] <= 255;
		}
		if ( preg_match( '/^rgba\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(0(?:\.\d+)?|1(?:\.0+)?)\s*\)$/', $value, $matches ) === 1 ) {
			return (int) $matches[1] <= 255 && (int) $matches[2] <= 255 && (int) $matches[3] <= 255;
		}
		return false;
	}

	private function validHslColor( string $value ): bool {
		if ( preg_match( '/^hsl\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)%\s*,\s*(\d+(?:\.\d+)?)%\s*\)$/', $value, $matches ) === 1 ) {
			return (float) $matches[2] <= 100.0 && (float) $matches[3] <= 100.0;
		}
		if ( preg_match( '/^hsla\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)%\s*,\s*(\d+(?:\.\d+)?)%\s*,\s*(0(?:\.\d+)?|1(?:\.0+)?)\s*\)$/', $value, $matches ) === 1 ) {
			return (float) $matches[2] <= 100.0 && (float) $matches[3] <= 100.0;
		}
		return false;
	}

	/** @param array<string,mixed> $field */
	private function positiveIntegerReference( array $field, mixed $value ): int {
		if ( filter_var( $value, FILTER_VALIDATE_INT, [ 'options' => [ 'min_range' => 1 ] ] ) === false ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" requires a positive WordPress object ID.', $field['key'] ) );
		}
		$id = (int) $value;
		$settings = $field['settings'];
		if ( in_array( $field['type'], [ 'file', 'image' ], true )
			&& array_intersect( array_keys( $settings ), [ 'mime_types', 'min_bytes', 'max_bytes', 'min_width', 'max_width', 'min_height', 'max_height' ] ) ) {
			if ( ! function_exists( 'wp_get_attachment_metadata' ) || get_post_type( $id ) !== 'attachment' ) {
				throw new InvalidArgumentException( 'Media constraints require an existing attachment.' );
			}
			$mime = get_post_mime_type( $id );
			if ( ! is_string( $mime ) || ( $field['type'] === 'image' && ! str_starts_with( $mime, 'image/' ) )
				|| ( isset( $settings['mime_types'] ) && ! in_array( $mime, $settings['mime_types'], true ) ) ) {
				throw new InvalidArgumentException( 'Media type is not allowed.' );
			}
			$meta = wp_get_attachment_metadata( $id );
			foreach ( [ 'bytes' => 'filesize', 'width' => 'width', 'height' => 'height' ] as $unit => $key ) {
				$min = $settings[ 'min_' . $unit ] ?? null;
				$max = $settings[ 'max_' . $unit ] ?? null;
				if ( $min === null && $max === null ) {
					continue;
				}
				$actual = $meta[ $key ] ?? null;
				if ( ! is_numeric( $actual ) || ( $min !== null && $actual < $min ) || ( $max !== null && $actual > $max ) ) {
					throw new InvalidArgumentException( 'Missing or out-of-range attachment metadata for ' . $unit );
				}
			}
		}
		return $id;
	}

	/** @param array<string,mixed> $field @return list<int> */
	private function positiveIntegerReferenceList( array $field, mixed $value ): array {
		if ( ! is_array( $value ) || ! array_is_list( $value ) ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" requires a list of WordPress object IDs.', $field['key'] ) );
		}
		return array_map( fn ( mixed $item ): int => $this->positiveIntegerReference( $field, $item ), $value );
	}

	/** @param array<string,mixed> $field */
	private function wordpressEntityValue( array $field, mixed $value ): int|array {
		if ( $this->boolSetting( $field['settings'], 'multiple', false ) ) {
			return $this->positiveIntegerReferenceList( $field, $value );
		}
		return $this->positiveIntegerReference( $field, $value );
	}

	/** @param array<string,mixed> $field */
	private function machineReference( array $field, mixed $value ): string {
		if ( ! is_string( $value ) || preg_match( '/^[a-z0-9][a-z0-9_.:-]{0,127}$/i', $value ) !== 1 ) {
			throw new InvalidArgumentException( sprintf( 'Field "%s" requires a safe registry reference.', $field['key'] ) );
		}
		return $value;
	}

	/** @param array<string,mixed> $field @return array<string,mixed> */
	private function groupValue( array $field, mixed $value ): array {
		if ( ! is_array( $value ) || array_is_list( $value ) ) {
			throw new InvalidArgumentException( sprintf( 'Group field "%s" requires an object/map.', $field['key'] ) );
		}
		$subfields = $field['subfields'];
		if ( ! is_array( $subfields ) || ! array_is_list( $subfields ) ) {
			throw new InvalidArgumentException( 'Normalized group subfields must be a list.' );
		}
		return $this->normalizeRow( $field, $subfields, $value );
	}

	/** @param array<string,mixed> $field @return list<array<string,mixed>> */
	private function repeaterValue( array $field, mixed $value ): array {
		if ( ! is_array( $value ) || ! array_is_list( $value ) ) {
			throw new InvalidArgumentException( sprintf( 'Repeater field "%s" requires a list of rows.', $field['key'] ) );
		}
		$subfields = $field['subfields'];
		if ( ! is_array( $subfields ) || ! array_is_list( $subfields ) ) {
			throw new InvalidArgumentException( 'Normalized repeater subfields must be a list.' );
		}
		$min = $this->optionalNonNegativeInt( $field['settings']['min_rows'] ?? null, 'min_rows' );
		$max = $this->optionalNonNegativeInt( $field['settings']['max_rows'] ?? null, 'max_rows' );
		if ( $min !== null && count( $value ) < $min ) {
			throw new InvalidArgumentException( sprintf( 'Repeater field "%s" has too few rows.', $field['key'] ) );
		}
		if ( $max !== null && count( $value ) > $max ) {
			throw new InvalidArgumentException( sprintf( 'Repeater field "%s" has too many rows.', $field['key'] ) );
		}
		$rows = [];
		foreach ( $value as $row ) {
			if ( ! is_array( $row ) || array_is_list( $row ) ) {
				throw new InvalidArgumentException( sprintf( 'Repeater field "%s" rows must be objects/maps.', $field['key'] ) );
			}
			if ( $field['type'] === 'flexible_content' ) {
				$layout = $row['_wpe_layout'] ?? '';
				if ( ! in_array( $layout, self::layouts( $field ), true ) ) {
					throw new InvalidArgumentException( 'Select a valid content layout.' );
				}
				unset( $row['_wpe_layout'] );
				$rows[] = [ '_wpe_layout' => $layout ] + $this->normalizeRow( $field, $subfields, $row );
			} else {
				$rows[] = $this->normalizeRow( $field, $subfields, $row );
			}
		}
		return $rows;
	}

	/**
	 * @param array<string,mixed> $container
	 * @param list<array<string,mixed>> $subfields
	 * @param array<string,mixed> $row
	 * @return array<string,mixed>
	 */
	private function normalizeRow( array $container, array $subfields, array $row ): array {
		$known      = [];
		$normalized = [];
		foreach ( $subfields as $subfield ) {
			$key = $subfield['key'] ?? null;
			if ( ! is_string( $key ) ) {
				throw new InvalidArgumentException( 'Normalized subfield key must be a string.' );
			}
			$known[ $key ]      = true;
			$normalized[ $key ] = $this->normalize( $subfield, $row[ $key ] ?? null );
		}
		foreach ( array_keys( $row ) as $key ) {
			if ( ! is_string( $key ) || ! isset( $known[ $key ] ) ) {
				throw new InvalidArgumentException( sprintf( 'Container field "%s" received an unknown subfield.', $container['key'] ) );
			}
		}
		return $normalized;
	}

	/** @param array<string,mixed> $field @param list<mixed> $items @param array<string,mixed> $repeatability */
	private function assertItemCount( array $field, array $items, array $repeatability ): void {
		$count = count( $items );
		$min   = $repeatability['min'] ?? 0;
		$max   = $repeatability['max'] ?? null;
		if ( is_int( $min ) && $count < $min ) {
			throw new InvalidArgumentException( sprintf( 'Repeatable field "%s" has too few values.', $field['key'] ) );
		}
		if ( is_int( $max ) && $count > $max ) {
			throw new InvalidArgumentException( sprintf( 'Repeatable field "%s" has too many values.', $field['key'] ) );
		}
	}

	/** @param array<string,mixed> $field */
	private function assertNormalizedField( array $field ): void {
		foreach ( [ 'key', 'type', 'stores_value', 'settings', 'repeatability', 'subfields' ] as $required ) {
			if ( ! array_key_exists( $required, $field ) ) {
				throw new InvalidArgumentException( sprintf( 'Field definition is not normalized; missing "%s".', $required ) );
			}
		}
		if ( ! is_string( $field['key'] ) || ! is_string( $field['type'] ) || ! is_bool( $field['stores_value'] )
			|| ! is_array( $field['settings'] ) || ( $field['settings'] !== [] && array_is_list( $field['settings'] ) )
			|| ! is_array( $field['repeatability'] ) || array_is_list( $field['repeatability'] )
			|| ! is_array( $field['subfields'] ) || ! array_is_list( $field['subfields'] )
		) {
			throw new InvalidArgumentException( 'Field definition has an invalid normalized shape.' );
		}
	}

	/** @param array<string,mixed> $settings */
	private function boolSetting( array $settings, string $key, bool $default ): bool {
		if ( ! array_key_exists( $key, $settings ) ) {
			return $default;
		}
		if ( ! is_bool( $settings[ $key ] ) ) {
			throw new InvalidArgumentException( sprintf( 'Field setting "%s" must be boolean.', $key ) );
		}
		return $settings[ $key ];
	}

	private function optionalNonNegativeInt( mixed $value, string $label ): ?int {
		if ( $value === null ) {
			return null;
		}
		if ( ! is_int( $value ) || $value < 0 ) {
			throw new InvalidArgumentException( sprintf( '%s must be a non-negative integer.', $label ) );
		}
		return $value;
	}

	private function optionalNumber( mixed $value, string $label ): int|float|null {
		if ( $value === null ) {
			return null;
		}
		if ( ! is_int( $value ) && ! is_float( $value ) ) {
			throw new InvalidArgumentException( sprintf( '%s must be numeric.', $label ) );
		}
		return $value;
	}

	/** @return array<string,string> */
	public static function secretReferences(): array {
		if ( ! function_exists( 'apply_filters' ) || ! current_user_can( 'manage_options' ) ) {
			return [];
		}
		$result = [];
		foreach ( (array) apply_filters( 'wpessential_field_secret_references', [] ) as $key => $label ) {
			if ( is_string( $key ) && preg_match( '/^ref:[a-z0-9_-]{1,64}$/D', $key ) && is_string( $label ) ) {
				$result[ $key ] = $label;
			}
		}
		return $result;
	}

	/** @param array<string,mixed> $field @return list<string> */
	public static function layouts( array $field ): array {
		return array_values( array_unique( array_filter( array_map( 'trim', explode( ',', $field['settings']['layouts'] ?? 'Default' ) ), 'strlen' ) ) );
	}

	public const COMPONENTS = [
		'currency' => [ 'amount' => 'number', 'currency' => 'currency' ],
		'unit' => [ 'value' => 'number', 'unit' => 'unit' ],
		'gradient' => [ 'start' => 'color', 'end' => 'color', 'angle' => 'number' ],
		'border' => [ 'width' => 'positive', 'style' => 'style', 'color' => 'color' ],
		'dimensions' => [ 'width' => 'positive', 'height' => 'positive', 'unit' => 'unit' ],
		'spacing' => [ 'top' => 'number', 'right' => 'number', 'bottom' => 'number', 'left' => 'number', 'unit' => 'unit' ],
		'box_shadow' => [ 'x' => 'number', 'y' => 'number', 'blur' => 'positive', 'spread' => 'number', 'color' => 'color' ],
		'typography' => [ 'family' => 'label', 'size' => 'positive', 'weight' => 'weight', 'unit' => 'unit' ],
		'background' => [ 'color' => 'color', 'image' => 'url' ],
		'link' => [ 'title' => 'label', 'url' => 'url', 'target' => 'target' ],
		'advanced_date' => [ 'start' => 'date', 'end' => 'date' ],
	];

	/** @param array<string,mixed> $field @return array<string,string|float> */
	private function components( array $field, mixed $value ): array {
		$schema = self::COMPONENTS[ $field['type'] ];
		if ( ! is_array( $value ) || array_diff_key( $value, $schema ) || array_diff_key( $schema, $value ) ) {
			throw new InvalidArgumentException( 'Incomplete field components.' );
		}
		$result = [];
		foreach ( $schema as $name => $kind ) {
			$raw = $value[ $name ];
			if ( ! is_string( $raw ) && ! is_int( $raw ) && ! is_float( $raw ) ) {
				throw new InvalidArgumentException( 'Expected a scalar component.' );
			}
			$text = trim( (string) $raw );
			$valid = match ( $kind ) {
				'number', 'positive' => is_numeric( $text ) && is_finite( (float) $text ) && abs( (float) $text ) <= 1e12 && ( $kind === 'number' || (float) $text >= 0 ),
				'currency' => preg_match( '/^[A-Z]{3}$/D', $text ),
				'color' => preg_match( '/^#[0-9a-f]{6}([0-9a-f]{2})?$/iD', $text ),
				'unit' => in_array( $text, [ 'px', '%', 'em', 'rem', 'vh', 'vw', 'cm', 'mm', 'kg', 'g' ], true ),
				'style' => in_array( $text, [ 'none', 'solid', 'dashed', 'dotted', 'double' ], true ),
				'weight' => preg_match( '/^[1-9]00$/D', $text ),
				'label' => preg_match( '/^[\p{L}\p{N} _.,-]{1,120}$/uD', $text ),
				'target' => in_array( $text, [ '_self', '_blank' ], true ),
				'url' => filter_var( $text, FILTER_VALIDATE_URL ) && preg_match( '~^https?://~i', $text ),
				'date' => preg_match( '/^(\d{4})-(\d\d)-(\d\d)$/D', $text, $parts ) && checkdate( (int) $parts[2], (int) $parts[3], (int) $parts[1] ),
				default => false,
			};
			if ( ! $valid ) {
				throw new InvalidArgumentException( 'Invalid field component ' . $name );
			}
			$result[ $name ] = in_array( $kind, [ 'number', 'positive' ], true ) ? (float) $text : $text;
		}
		if ( $field['type'] === 'advanced_date' && $result['start'] > $result['end'] ) {
			throw new InvalidArgumentException( 'Start must precede or equal end.' );
		}
		return $result;
	}
}
