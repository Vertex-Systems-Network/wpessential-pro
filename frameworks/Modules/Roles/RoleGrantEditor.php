<?php

declare(strict_types=1);

namespace WPEssential\Modules\Roles;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use RuntimeException;
use WPEssential\Contracts\AbilityHandlerInterface;
use WPEssential\Platform\Auth\ExecutionContext;

/** Explicit native role grants only. No user, network or administrative authority changes. */
final class RoleGrantEditor implements AbilityHandlerInterface {

	public const ABILITY = 'wpessential/roles/edit-content-grant';
	public const CAPS = [
		'edit_posts', 'edit_published_posts', 'publish_posts', 'upload_files',
		'edit_pages', 'edit_published_pages', 'publish_pages', 'edit_others_posts', 'edit_others_pages',
		'delete_posts', 'delete_pages', 'delete_published_posts', 'delete_published_pages',
		'edit_private_posts', 'edit_private_pages', 'delete_private_posts', 'delete_private_pages',
		'delete_others_posts', 'delete_others_pages', 'read_private_posts', 'read_private_pages', 'manage_categories', 'moderate_comments',
	];

	public static function allowed( string $role, string $cap ): bool {
		if ( is_multisite() || ! in_array( $cap, self::CAPS, true ) || ! current_user_can( 'manage_options' )
			|| ! current_user_can( 'promote_users' ) || ! current_user_can( 'edit_users' ) || ! current_user_can( $cap )
			|| in_array( $role, [ 'administrator', ManagedAuthorRole::KEY, get_option( 'default_role' ) ], true )
			|| in_array( $role, wp_get_current_user()->roles, true ) || ! isset( get_editable_roles()[ $role ] ) ) {
			return false;
		}
		$target = get_role( $role );
		if ( ! $target ) {
			return false;
		}
		foreach ( [ 'manage_options', 'promote_users', 'edit_users', 'activate_plugins', 'install_plugins', 'manage_network' ] as $protected ) {
			if ( $target->has_cap( $protected ) ) {
				return false;
			}
		}
		return true;
	}

	public static function fingerprint( string $role, string $cap, ?int &$count = null ): string {
		$users = new \WP_User_Query( [ 'role' => $role, 'number' => 1, 'fields' => 'ID', 'count_total' => true ] );
		$count = (int) $users->get_total();
		return hash( 'sha256', (string) wp_json_encode( [ get_current_blog_id(), $role, $cap, wp_roles()->roles[ $role ] ?? null, $count ] ) );
	}

	/** @param array<string,mixed> $input */
	public function handle( array $input, ExecutionContext $context ): mixed {
		$role = $input['role'] ?? '';
		$cap = $input['cap'] ?? '';
		$next = $input['next'] ?? '';
		$lock = 'wpessential_role_grant_lock_v1';
		if ( ! is_string( $role ) || ! is_string( $cap ) || ! self::allowed( $role, $cap )
			|| $context->siteId !== get_current_blog_id() || ! in_array( $next, [ 'allow', 'deny', 'absent' ], true )
			|| ! add_option( $lock, wp_generate_uuid4(), '', false ) ) {
			throw new RuntimeException( 'Role grant cannot be changed.' );
		}
		try {
			$roles = wp_roles();
			$stored = get_option( $roles->role_key, [] );
			if ( ( $stored[ $role ] ?? null ) !== ( $roles->roles[ $role ] ?? null )
				|| self::fingerprint( $role, $cap ) !== ( $input['revision'] ?? null ) ) {
				throw new RuntimeException( 'Reload the role before editing.' );
			}
			$target = get_role( $role );
			if ( ! $target ) {
				throw new RuntimeException( 'Missing role.' );
			}
			$previous = $target->capabilities[ $cap ] ?? null;
			if ( $next === 'absent' ) {
				$target->remove_cap( $cap );
			} else {
				$target->add_cap( $cap, $next === 'allow' );
			}
			$after = get_option( $roles->role_key, [] );
			$expected = $next === 'absent' ? null : $next === 'allow';
			if ( ( $after[ $role ]['capabilities'][ $cap ] ?? null ) !== $expected ) {
				throw new RuntimeException( 'Native role verification failed.' );
			}
			update_option( 'wpessential_last_role_grant_v1', [
				'actor' => get_current_user_id(), 'time' => time(), 'role' => $role, 'cap' => $cap,
				'before' => $previous, 'after' => $expected, 'revision' => self::fingerprint( $role, $cap ),
			], false );
			return [ 'role' => $role, 'cap' => $cap, 'next' => $next ];
		} finally {
			delete_option( $lock );
		}
	}
}
