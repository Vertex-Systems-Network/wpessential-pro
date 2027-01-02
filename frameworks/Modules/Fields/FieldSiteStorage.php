<?php

declare(strict_types=1);

namespace WPEssential\Modules\Fields;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use RuntimeException;
use WPEssential\Contracts\MigrationInterface;
use WPEssential\Platform\Database\DatabaseAdapterInterface;

final readonly class FieldSiteStorage implements MigrationInterface {
	public const MODES = [ 'native_options', 'custom_table', 'registered_provider' ];

	public function __construct( private ?DatabaseAdapterInterface $db = null ) {}

	public function id(): string {
		return '081.create-field-site-values';
	}

	public function sequence(): int {
		return 810;
	}

	public function isDestructive(): bool {
		return false;
	}

	public function recoveryPlan(): ?string {
		return null;
	}

	private function table(): string {
		$prefix = $this->db?->networkTablePrefix();
		if ( ! is_string( $prefix ) || ! preg_match( '/^[a-zA-Z0-9_]+$/', $prefix ) ) {
			throw new RuntimeException( 'Field database unavailable.' );
		}
		return $prefix . 'wpe_field_site_values';
	}

	public function apply(): void {
		$sql = "CREATE TABLE IF NOT EXISTS `{$this->table()}` (
			site_id BIGINT UNSIGNED NOT NULL,
			group_id CHAR(36) NOT NULL,
			field_id CHAR(36) NOT NULL,
			value_json LONGTEXT NOT NULL,
			PRIMARY KEY (site_id, group_id, field_id)
		) ENGINE=InnoDB " . $this->db->charsetCollate();
		if ( false === $this->db->query( $sql ) ) {
			throw new RuntimeException( 'Field value table creation failed.' );
		}
	}

	private function provider( string $group ): FieldSiteProvider {
		$provider = apply_filters( 'wpessential_field_site_provider', null, $group, get_current_blog_id() );
		if ( ! $provider instanceof FieldSiteProvider ) {
			throw new RuntimeException( 'Field storage provider unavailable.' );
		}
		return $provider;
	}

	public function read( string $mode, string $group, string $field ): mixed {
		$site = get_current_blog_id();
		if ( 'registered_provider' === $mode ) {
			return $this->provider( $group )->read( $site, $group, $field );
		}
		if ( 'native_options' === $mode ) {
			$json = get_option( 'wpe_field_' . $group . '_' . $field, null );
		} elseif ( 'custom_table' === $mode && $this->db ) {
			$json = $this->db->getVar( $this->db->prepare(
				"SELECT value_json FROM `{$this->table()}` WHERE site_id=%d AND group_id=%s AND field_id=%s",
				$site, $group, $field
			) );
			if ( '' !== $this->db->lastError() ) {
				throw new RuntimeException( 'Field read failed.' );
			}
		} else {
			throw new RuntimeException( 'Unknown or unavailable field storage.' );
		}
		return null === $json ? null : json_decode( $json, true, 64, JSON_THROW_ON_ERROR );
	}

	public function write( string $mode, string $group, string $field, mixed $value ): void {
		$site = get_current_blog_id();
		$json = json_encode( $value, JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION, 64 );
		if ( 'registered_provider' === $mode ) {
			$this->provider( $group )->write( $site, $group, $field, $value );
		} elseif ( 'native_options' === $mode ) {
			$key = 'wpe_field_' . $group . '_' . $field;
			if ( null === $value ) {
				delete_option( $key );
			} else {
				update_option( $key, $json, false );
			}
		} elseif ( 'custom_table' === $mode && $this->db ) {
			$sql = null === $value
				? $this->db->prepare( "DELETE FROM `{$this->table()}` WHERE site_id=%d AND group_id=%s AND field_id=%s", $site, $group, $field )
				: $this->db->prepare( "INSERT INTO `{$this->table()}` (site_id,group_id,field_id,value_json) VALUES (%d,%s,%s,%s) ON DUPLICATE KEY UPDATE value_json=%s", $site, $group, $field, $json, $json );
			if ( false === $this->db->query( $sql ) ) {
				throw new RuntimeException( 'Field write failed.' );
			}
		} else {
			throw new RuntimeException( 'Unknown or unavailable field storage.' );
		}
		if ( $this->read( $mode, $group, $field ) !== $value ) {
			throw new RuntimeException( 'Field storage did not confirm the write.' );
		}
	}
}
