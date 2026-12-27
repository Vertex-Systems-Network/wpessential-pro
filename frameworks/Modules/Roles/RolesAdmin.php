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
		$catalog = $read->roleCatalog( $context );
		$key     = isset( $_GET['wpe_cap'] ) && is_string( $_GET['wpe_cap'] ) ? sanitize_key( wp_unslash( $_GET['wpe_cap'] ) ) : 'edit_posts';
		echo '<p>' . esc_html__( 'Inspect explicit role grants. Individual permissions can depend on the resource, site and other plugins.', 'wpessential' ) . '</p>';
		echo '<form method="get"><input type="hidden" name="page" value="' . esc_attr( self::PAGE ) . '"><label>' . esc_html__( 'Capability', 'wpessential' ) . ' <select name="wpe_cap">';
		foreach ( $catalog['capability_registry'] as $entry ) {
			$name = $entry['key'];
			echo '<option value="' . esc_attr( $name ) . '"' . selected( $key, $name, false ) . '>' . esc_html( $name ) . '</option>';
		}
		echo '</select></label> <button class="button button-primary">' . esc_html__( 'Inspect impact', 'wpessential' ) . '</button></form>';
		$impact = $read->capabilityImpact( $key, $context );
		echo '<h2>' . esc_html( $key ) . '</h2><table class="widefat striped"><thead><tr><th>' . esc_html__( 'Role', 'wpessential' ) . '</th><th>' . esc_html__( 'Explicit setting', 'wpessential' ) . '</th></tr></thead><tbody>';
		foreach ( $catalog['roles'] as $role ) {
			$value = $role['capabilities'][ $key ] ?? null;
			$label = $value === null ? __( 'Absent', 'wpessential' ) : ( $value ? __( 'Allow', 'wpessential' ) : __( 'Deny', 'wpessential' ) );
			echo '<tr><th scope="row">' . esc_html( $role['name'] ) . '</th><td>' . esc_html( $label ) . '</td></tr>';
		}
		echo '</tbody></table>';
		foreach ( $impact['caveats'] as $note ) {
			echo '<p>' . esc_html( $note ) . '</p>';
		}
	}
}
