<?php

declare(strict_types=1);

namespace WPEssential\Modules\Roles;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use WPEssential\Contracts\ServiceRegistryInterface;
use WPEssential\Platform\Admin\PlatformAdminController;
use WPEssential\Platform\Admin\Ui\Shell;
use WPEssential\Platform\Auth\ExecutionChannel;
use WPEssential\Platform\Auth\ExecutionContext;
use WPEssential\Platform\WordPress\Abilities\WordPressExecutionContextFactory;

final readonly class RolesAdmin {

	private const PAGE = 'wpessential-roles';

	public function __construct( private ServiceRegistryInterface $services ) {}

	public function register(): void {
		add_action( 'admin_menu', function (): void {
			add_submenu_page( PlatformAdminController::PAGE_SLUG, __( 'Roles and capabilities', 'wpessential' ), __( 'Roles and capabilities', 'wpessential' ), 'manage_options', self::PAGE, [ $this, 'render' ] );
		} );
	}

	public function render(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'Access denied.', 'wpessential' ), 403 );
			return;
		}
		echo '<div class="wrap wpe-ui">';
		echo Shell::topbar( self::PAGE ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped by Shell.
		echo '<h1>' . esc_html__( 'Roles and capabilities', 'wpessential' ) . '</h1>';
		try {
			$factory = $this->services->get( 'platform.abilities.contexts' );
			if ( ! $factory instanceof WordPressExecutionContextFactory ) {
				throw new \RuntimeException();
			}
			$current = $factory->current();
			$context = new ExecutionContext( principal: $current->principal, siteId: $current->siteId, channel: ExecutionChannel::Ui, networkId: $current->networkId, correlationId: $current->correlationId );
			$this->screen( $context );
		} catch ( \Throwable ) {
			echo '<p role="alert">' . esc_html__( 'This request could not be completed. Check permissions and input.', 'wpessential' ) . '</p>';
		}
		echo '</div>';
	}

	private function screen( ExecutionContext $context ): void {
		$read = $this->services->get( RolesModule::SERVICE_READ );
		if ( ! $read instanceof RolesReadService ) {
			throw new \RuntimeException();
		}
		if ( isset( $_POST['wpe_role_after'] ) ) {
			$before = sanitize_key( wp_unslash( (string) ( $_POST['wpe_role_before'] ?? '' ) ) );
			$after = sanitize_key( wp_unslash( (string) $_POST['wpe_role_after'] ) );
			check_admin_referer( self::PAGE . $before . $after );
			$abilities = $this->services->get( 'platform.abilities' );
			if ( ! $abilities instanceof \WPEssential\Platform\Abilities\AbilityRegistry ) {
				throw new \RuntimeException();
			}
			$abilities->execute( ManagedAuthorRole::ABILITY, compact( 'before', 'after' ), $context );
			echo '<p role="status">' . esc_html__( 'Draft author role updated.', 'wpessential' ) . '</p>';
		}
		$before = ManagedAuthorRole::state();
		echo '<h2>' . esc_html__( 'WPE Draft Author', 'wpessential' ) . '</h2>';
		echo '<p>' . esc_html__( 'This site role always grants read access. Writing adds edit_posts only. Assigned, default and externally changed roles are locked. No users are assigned here.', 'wpessential' ) . '</p>';
		$actions = $before === 'absent' ? [ 'reader' => __( 'Create reader role', 'wpessential' ) ] : [
			'reader' => __( 'Remove draft writing', 'wpessential' ),
			'writer' => __( 'Allow draft writing', 'wpessential' ),
			'absent' => __( 'Delete unused role', 'wpessential' ),
		];
		if ( $before === 'locked' ) {
			echo '<p>' . esc_html__( 'Role editing is locked for this site or role.', 'wpessential' ) . '</p>';
		} else {
			foreach ( $actions as $after => $label ) {
				if ( $after === $before ) {
					continue;
				}
				echo '<form method="post">';
				wp_nonce_field( self::PAGE . $before . $after );
				echo '<input type="hidden" name="wpe_role_before" value="' . esc_attr( $before ) . '"><button class="button" name="wpe_role_after" value="' . esc_attr( $after ) . '">' . esc_html( $label ) . '</button></form>';
			}
		}
		if ( isset( $_POST['wpe_grant'] ) ) {
			$role = sanitize_key( wp_unslash( (string) ( $_POST['role'] ?? '' ) ) );
			$cap = sanitize_key( wp_unslash( (string) ( $_POST['cap'] ?? '' ) ) );
			$revision = sanitize_key( wp_unslash( (string) ( $_POST['revision'] ?? '' ) ) );
			$next = sanitize_key( wp_unslash( (string) ( $_POST['wpe_restore'] ?? $_POST['wpe_grant'] ) ) );
			check_admin_referer( self::PAGE . ':' . $revision, '_grant_nonce' );
			$registry = $this->services->get( 'platform.abilities' );
			if ( ! $registry instanceof \WPEssential\Platform\Abilities\AbilityRegistry ) {
				throw new \RuntimeException();
			}
			$registry->execute( RoleGrantEditor::ABILITY, compact( 'role', 'cap', 'revision', 'next' ), $context );
			echo '<p role="status">' . esc_html__( 'Explicit role permission saved.', 'wpessential' ) . '</p>';
		}
		$catalog = $read->roleCatalog( $context );
		$key     = isset( $_GET['wpe_cap'] ) && is_string( $_GET['wpe_cap'] ) ? sanitize_key( wp_unslash( $_GET['wpe_cap'] ) ) : 'edit_posts';
		echo '<p>' . esc_html__( 'Inspect explicit role grants. Individual permissions can depend on the resource, site and other plugins.', 'wpessential' ) . '</p>';
		echo '<form method="get"><input type="hidden" name="page" value="' . esc_attr( self::PAGE ) . '"><label>' . esc_html__( 'Capability', 'wpessential' ) . ' <select name="wpe_cap">';
		$choices = array_unique( array_merge( array_column( $catalog['capability_registry'], 'key' ), RoleGrantEditor::CAPS ) );
		foreach ( $choices as $name ) {
			echo '<option value="' . esc_attr( $name ) . '"' . selected( $key, $name, false ) . '>' . esc_html( $name ) . '</option>';
		}
		echo '</select></label> <button class="button button-primary">' . esc_html__( 'Inspect impact', 'wpessential' ) . '</button></form>';
		$filter = isset( $_GET['wpe_grant_filter'] ) && is_string( $_GET['wpe_grant_filter'] ) ? sanitize_key( wp_unslash( $_GET['wpe_grant_filter'] ) ) : '';
		echo '<form method="get"><input type="hidden" name="page" value="' . esc_attr( self::PAGE ) . '"><input type="hidden" name="wpe_cap" value="' . esc_attr( $key ) . '"><label>' . esc_html__( 'Explicit setting', 'wpessential' ) . ' <select name="wpe_grant_filter">';
		foreach ( [ '' => 'All', 'allow' => 'Allow', 'deny' => 'Deny', 'absent' => 'Absent' ] as $code => $name ) {
			echo '<option value="' . esc_attr( $code ) . '"' . selected( $filter, $code, false ) . '>' . esc_html( $name ) . '</option>';
		}
		echo '</select></label> <button class="button">' . esc_html__( 'Filter roles', 'wpessential' ) . '</button></form>';
		$impact = $read->capabilityImpact( $key, $context );
		$schema = [
			'schemaVersion' => 1, 'id' => 'role-grants', 'type' => 'listing',
			'itemsLabel' => __( 'Roles', 'wpessential' ), 'perPage' => 20,
			'columns' => [
				[ 'key' => 'role', 'label' => __( 'Role', 'wpessential' ), 'visible' => true, 'required' => true, 'sort' => 'text' ],
				[ 'key' => 'grant', 'label' => __( 'Explicit setting', 'wpessential' ), 'visible' => true, 'sort' => 'text' ],
				[ 'key' => 'actions', 'label' => __( 'Change for all users of this role', 'wpessential' ), 'visible' => true, 'required' => true ],
			],
		];
		echo '<h2>' . esc_html( $key ) . '</h2><table id="wpessential-role-grants-table" data-wpe-listing-schema="' . esc_attr( (string) wp_json_encode( $schema ) ) . '" class="widefat striped"><thead><tr><th>' . esc_html__( 'Role', 'wpessential' ) . '</th><th>' . esc_html__( 'Explicit setting', 'wpessential' ) . '</th><th>' . esc_html__( 'Change for all users of this role', 'wpessential' ) . '</th></tr></thead><tbody>';
		foreach ( $catalog['roles'] as $role ) {
			$value = $role['capabilities'][ $key ] ?? null;
			if ( in_array( $filter, [ 'absent', 'allow', 'deny' ], true ) && $filter !== ( $value === null ? 'absent' : ( $value ? 'allow' : 'deny' ) ) ) {
				continue;
			}
			$label = $value === null ? __( 'Absent', 'wpessential' ) : ( $value ? __( 'Allow', 'wpessential' ) : __( 'Deny', 'wpessential' ) );
			echo '<tr data-wpe-native-row data-wpe-search-text="' . esc_attr( $role['name'] . ' ' . $role['key'] . ' ' . $label ) . '"><th scope="row">' . esc_html( $role['name'] ) . '</th><td>' . esc_html( $label ) . '</td><td>';
			$slug = $role['key'];
			if ( RoleGrantEditor::allowed( $slug, $key ) ) {
				$count = 0;
				$revision = RoleGrantEditor::fingerprint( $slug, $key, $count );
				$last = get_option( 'wpessential_last_role_grant_v1', [] );
				echo '<span>' . esc_html( sprintf( __( 'Assigned users: %d', 'wpessential' ), $count ) ) . '</span> ';
				echo '<form method="post">';
				echo '<input type="hidden" name="_grant_nonce" value="' . esc_attr( wp_create_nonce( self::PAGE . ':' . $revision ) ) . '">';
				foreach ( [ 'role' => $slug, 'cap' => $key, 'revision' => $revision ] as $name => $val ) {
					echo '<input type="hidden" name="' . esc_attr( $name ) . '" value="' . esc_attr( $val ) . '">';
				}
				echo '<select name="wpe_grant" aria-label="' . esc_attr( $role['name'] . ' ' . $key ) . '">';
				foreach ( [ 'allow' => __( 'Allow', 'wpessential' ), 'deny' => __( 'Deny', 'wpessential' ), 'absent' => __( 'Absent', 'wpessential' ) ] as $mode => $title ) {
					echo '<option value="' . esc_attr( $mode ) . '"' . selected( $mode, $value === null ? 'absent' : ( $value ? 'allow' : 'deny' ), false ) . '>' . esc_html( $title ) . '</option>';
				}
				echo '</select> <button class="button">' . esc_html__( 'Save permission', 'wpessential' ) . '</button>';
				if ( is_array( $last ) && ( $last['revision'] ?? '' ) === $revision && ( $last['actor'] ?? 0 ) === get_current_user_id() && array_key_exists( 'before', $last ) && $last['before'] !== $value ) {
					$undo = $last['before'] === null ? 'absent' : ( $last['before'] ? 'allow' : 'deny' );
					echo ' <button class="button" name="wpe_restore" value="' . esc_attr( $undo ) . '">' . esc_html__( 'Restore previous permission', 'wpessential' ) . '</button>';
				}
				echo '</form>';
			} else {
				echo esc_html__( 'Read only', 'wpessential' );
			}
			echo '</td></tr>';
		}
		echo '</tbody></table>';
		foreach ( $impact['caveats'] as $note ) {
			echo '<p>' . esc_html( $note ) . '</p>';
		}
	}
}
