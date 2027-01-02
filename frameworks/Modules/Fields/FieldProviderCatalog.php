<?php

declare(strict_types=1);

namespace WPEssential\Modules\Fields;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/** Schema discovery only. Never expose defaults, callbacks, settings blobs or stored values. */
final class FieldProviderCatalog {
	private const SOURCES = [
		'acf', 'scf', 'acf_extended', 'metabox', 'jetengine', 'redux', 'cmb2', 'pods',
		'carbon_fields', 'smart_custom_fields', 'cfs_atshift', 'piklist', 'toolset_types',
	];

	private static array $captured = [];

	public static function register(): void {
		add_filter( 'piklist_field', static function ( mixed $row ): mixed {
			if ( is_array( $row ) && isset( $row['field'], $row['type'] ) ) {
				self::$captured[ get_current_blog_id() ]['piklist'][0]['fields'][] = $row;
			}
			return $row;
		}, PHP_INT_MAX );
		foreach ( [ 'rwmb_meta_boxes' => 'metabox', 'jet-engine/meta-boxes/raw-meta-boxes' => 'jetengine', 'smart-cf-register-fields' => 'smart_custom_fields', 'redux/options/sections' => 'redux' ] as $hook => $source ) {
			add_filter( $hook, static function ( mixed $groups ) use ( $source ): mixed {
				if ( is_array( $groups ) && function_exists( 'get_current_blog_id' ) ) {
					self::$captured[ get_current_blog_id() ][ $source ] = $groups;
				}
				return $groups;
			}, PHP_INT_MAX );
		}
	}

	private static function discover( string $source ): array {
		$groups = self::$captured[ get_current_blog_id() ][ $source ] ?? [];
		if ( in_array( $source, [ 'acf', 'scf', 'acf_extended' ], true ) && function_exists( 'acf_get_field_groups' ) && function_exists( 'acf_get_fields' ) ) {
			foreach ( acf_get_field_groups() as $group ) {
				$groups[] = [ 'title' => $group['title'], 'fields' => acf_get_fields( $group ) ];
			}
		} elseif ( 'cmb2' === $source && function_exists( 'cmb2_get_metaboxes' ) ) {
			foreach ( cmb2_get_metaboxes() as $box ) {
				if ( is_callable( [ $box, 'prop' ] ) ) {
					$groups[] = [ 'title' => $box->prop( 'title' ), 'fields' => $box->prop( 'fields' ) ];
				}
			}
		} elseif ( 'jetengine' === $source && function_exists( 'jet_engine' ) && is_callable( [ jet_engine()->meta_boxes ?? null, 'get_meta_boxes' ] ) ) {
			$groups = jet_engine()->meta_boxes->get_meta_boxes();
		} elseif ( 'pods' === $source && function_exists( 'pods_api' ) ) {
			foreach ( pods_api()->load_pods() as $pod ) {
				$groups[] = [ 'title' => $pod['label'], 'fields' => $pod['fields'] ];
			}
		} elseif ( 'redux' === $source && is_callable( [ 'Redux', 'getSections' ] ) ) {
			foreach ( (array) apply_filters( 'wpessential_redux_option_names', [] ) as $name ) {
				if ( is_string( $name ) ) {
					$groups = array_merge( $groups, (array) \Redux::getSections( $name ) );
				}
			}
		} elseif ( 'carbon_fields' === $source && is_callable( [ 'Carbon_Fields\\Carbon_Fields', 'resolve' ] ) ) {
			$repository = \Carbon_Fields\Carbon_Fields::resolve( 'container_repository' );
			foreach ( $repository->get_containers() as $container ) {
				$fields = [];
				foreach ( $container->get_fields() as $field ) {
					$fields[] = [ 'name' => $field->get_base_name(), 'label' => $field->get_label(), 'type' => $field->get_type() ];
				}
				$groups[] = [ 'title' => $container->get_title(), 'fields' => $fields ];
			}
		} elseif ( 'smart_custom_fields' === $source ) {
			foreach ( get_posts( [ 'post_type' => 'smart-custom-fields', 'numberposts' => 50 ] ) as $post ) {
				foreach ( (array) get_post_meta( $post->ID, 'smart-custom-fields', true ) as $settings ) {
					if ( is_array( $settings ) && isset( $settings['fields'] ) ) {
						$groups[] = [ 'title' => $post->post_title, 'fields' => $settings['fields'] ];
					}
				}
			}
		} elseif ( 'toolset_types' === $source ) {
			$groups[] = [ 'title' => 'Post fields', 'fields' => get_option( 'wpcf-fields', [] ) ];
		} elseif ( 'cfs_atshift' === $source && function_exists( 'CFS' ) && is_callable( [ CFS(), 'get_field_info' ] ) ) {
			foreach ( get_posts( [ 'post_type' => 'cfs', 'numberposts' => 50 ] ) as $group ) {
				$groups[] = [ 'title' => $group->post_title, 'fields' => get_post_meta( $group->ID, 'cfs_fields', true ) ];
			}
		}
		return is_array( $groups ) ? $groups : [];
	}

	private static function fields( array $rows, bool $nested = false ): array {
		$out = [];
		foreach ( $rows as $row ) {
			if ( $row instanceof \ArrayObject ) {
				$row = $row->getArrayCopy();
			}
			if ( ! is_array( $row ) ) {
				return [];
			}
			$field = [];
			foreach ( [ 'type', 'key', 'id', 'name', 'label', 'title', 'slug', 'field', 'required', 'is_required', 'min', 'max', 'maxlength', 'minlength', 'multiple', 'rows' ] as $key ) {
				if ( isset( $row[ $key ] ) && is_scalar( $row[ $key ] ) ) {
					$field[ $key ] = $row[ $key ];
				}
			}
			foreach ( [ 'options', 'choices' ] as $key ) {
				if ( isset( $row[ $key ] ) && is_array( $row[ $key ] ) && count( $row[ $key ] ) <= 200 && ! array_diff_key( $row[ $key ], array_filter( $row[ $key ], 'is_scalar' ) ) ) {
					$field[ $key ] = $row[ $key ];
				}
			}
			$children = $row['sub_fields'] ?? $row['fields'] ?? null;
			if ( ! $nested && is_array( $children ) && count( $children ) <= 50 ) {
				$field['sub_fields'] = self::fields( $children, true );
			}
			$out[] = $field;
		}
		return $out;
	}

	public static function groups(): array {
		if ( ! function_exists( 'current_user_can' ) || ! current_user_can( 'manage_options' ) || ! function_exists( 'get_current_blog_id' ) || ! function_exists( 'apply_filters' ) ) {
			return [];
		}
		$out = [];
		$remaining = 524288;
		foreach ( self::SOURCES as $source ) {
			try {
				$groups = self::discover( $source );
			} catch ( \Throwable ) {
				$groups = [];
			}
			try {
				$groups = apply_filters( 'wpessential_field_groups_' . $source, $groups, get_current_blog_id() );
				foreach ( is_array( $groups ) ? $groups : [] as $group ) {
					if ( ! is_array( $group ) || empty( $group['fields'] ) || ! is_array( $group['fields'] ) || count( $group['fields'] ) > 50 ) {
						continue;
					}
					$fields = self::fields( $group['fields'] );
					$json = json_encode( $fields, JSON_THROW_ON_ERROR );
					if ( ! $fields || strlen( $json ) > min( $remaining, 65536 ) ) {
						continue;
					}
					$remaining -= strlen( $json );
					$title = $group['title'] ?? $group['name'] ?? $source;
					$out[] = [ 'provider' => $source, 'title' => is_string( $title ) ? wp_html_excerpt( $title, 180 ) : $source, 'fields' => $fields ];
				}
			} catch ( \Throwable ) {
				continue;
			}
		}
		return $out;
	}
}
