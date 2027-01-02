<?php

declare(strict_types=1);

namespace WPEssential\Modules\Relations;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use RuntimeException;
use WPEssential\Contracts\DefinitionRepositoryInterface;

final readonly class RelationOwnership {
	public function __construct(
		private DefinitionRepositoryInterface $definitions,
		private RelationEdgeScope $scope,
	) {}

	public static function authorized(): bool {
		return function_exists( 'is_multisite' ) && is_multisite() && is_main_site() && current_user_can( 'manage_network_users' );
	}

	/** @param array<string,mixed> $payload */
	public static function eligible( array $payload ): bool {
		$native = [ 'user', 'term', 'post', 'media', 'comment' ];
		return ( $payload['multisite_scope'] ?? null ) === 'network'
			&& in_array( $payload[ 'from' ]['object_type'] ?? null, $native, true )
			&& in_array( $payload[ 'to' ]['object_type'] ?? null, $native, true );
	}

	public function site( string $id ): int {
		$definition = $this->definitions->get( $id );
		if ( $definition?->status->value === 'draft' || ( $definition?->payload['multisite_scope'] ?? 'site' ) !== 'network' ) {
			return $this->scope->siteId;
		}
		if ( ! self::eligible( $definition->payload ) || ! self::authorized()
			|| get_current_blog_id() !== $this->scope->siteId || get_current_network_id() !== $this->scope->networkId ) {
			throw new RuntimeException( 'Network relations require the owning network main site and network user authority.' );
		}
		return 0;
	}
}
