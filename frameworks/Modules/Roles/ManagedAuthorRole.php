<?php

declare(strict_types=1);

namespace WPEssential\Modules\Roles;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use RuntimeException;
use WPEssential\Contracts\AbilityHandlerInterface;
use WPEssential\Platform\Auth\ExecutionContext;

/** Single-site native role, editable only while unused. Never assign users. */
final class ManagedAuthorRole implements AbilityHandlerInterface {

	public const ABILITY = 'wpessential/roles/configure-draft-author';
	public const KEY = 'wpessential_draft_author';
	private const OWNER = 'wpessential_managed_draft_author_v1';

	public static function state(): string {
		if ( is_multisite() || ! current_user_can( 'manage_options' ) || ! current_user_can( 'promote_users' ) || ! current_user_can( 'edit_posts' ) ) {
			return 'locked';
		}
		$role = get_role( self::KEY );
		$owner = get_option( self::OWNER, '' );
		if ( get_option( 'default_role' ) === self::KEY || get_users( [ 'role' => self::KEY, 'number' => 1, 'fields' => 'ID' ] ) ) {
			return 'locked';
		}
		if ( ! $role ) {
			return $owner === '' ? 'absent' : 'locked';
		}
		if ( ! is_string( $owner ) || $owner !== self::fingerprint() ) {
			return 'locked';
		}
		return match ( $role->capabilities ) {
			[ 'read' => true ] => 'reader',
			[ 'read' => true, 'edit_posts' => true ] => 'writer',
			default => 'locked',
		};
	}

	private static function fingerprint(): string {
		return hash( 'sha256', (string) wp_json_encode( wp_roles()->roles[ self::KEY ] ?? null ) );
	}

	/** @param array<string,mixed> $input */
	public function handle( array $input, ExecutionContext $context ): mixed {
		if ( $context->siteId !== get_current_blog_id() || ! add_option( self::OWNER . '_lock', wp_generate_uuid4(), '', false ) ) {
			throw new RuntimeException( 'Role update unavailable.' );
		}
		try {
			$before = self::state();
			$after = $input['after'] ?? '';
			if ( $before === 'locked' || $before !== ( $input['before'] ?? null ) || $before === $after || ! in_array( $after, [ 'reader', 'writer', 'absent' ], true ) ) {
				throw new RuntimeException( 'Invalid or stale role update.' );
			}
			if ( $before === 'absent' ) {
				$caps = [ 'read' => true ];
				if ( $after === 'writer' ) {
					$caps['edit_posts'] = true;
				}
				if ( ! add_role( self::KEY, __( 'WPE Draft Author', 'wpessential' ), $caps ) ) {
					throw new RuntimeException( 'Role creation failed.' );
				}
			} elseif ( $after === 'absent' ) {
				remove_role( self::KEY );
			} elseif ( $after === 'writer' ) {
				get_role( self::KEY )?->add_cap( 'edit_posts' );
			} else {
				get_role( self::KEY )?->remove_cap( 'edit_posts' );
			}
			if ( $after === 'absent' ) {
				delete_option( self::OWNER );
			} else {
				update_option( self::OWNER, self::fingerprint(), false );
			}
			if ( self::state() !== $after ) {
				throw new RuntimeException( 'Check the native role before retrying.' );
			}
			return [ 'state' => $after ];
		} finally {
			delete_option( self::OWNER . '_lock' );
		}
	}
}
