<?php

declare(strict_types=1);

namespace WPEssential\Modules\DashboardWidgets;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use WPEssential\Contracts\ServiceRegistryInterface;
use WPEssential\Platform\Admin\PlatformAdminController;
use WPEssential\Platform\Admin\Ui\Shell;
use WPEssential\Platform\Auth\ExecutionChannel;
use WPEssential\Platform\Auth\ExecutionContext;
use WPEssential\Platform\WordPress\Abilities\WordPressExecutionContextFactory;
use WPEssential\Platform\Abilities\AbilityRegistry;

final readonly class DashboardWidgetsAdmin {

	private const PAGE = 'wpessential-dashboard-widgets';

	public function __construct( private ServiceRegistryInterface $services ) {}

	public function register(): void {
		add_action( 'admin_menu', function (): void {
			add_submenu_page( PlatformAdminController::PAGE_SLUG, __( 'Dashboard Widgets', 'wpessential' ), __( 'Dashboard Widgets', 'wpessential' ), 'manage_options', self::PAGE, [ $this, 'render' ] );
		} );
	}

	public function render(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'Access denied.', 'wpessential' ), 403 );
			return;
		}
		echo '<div class="wrap wpe-ui">';
		echo Shell::topbar( self::PAGE ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped by Shell.
		echo '<h1>' . esc_html__( 'Dashboard Widgets', 'wpessential' ) . '</h1>';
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
		$abilities = $this->services->get( 'platform.abilities' );
		if ( ! $abilities instanceof AbilityRegistry ) {
			throw new \RuntimeException();
		}
		if ( isset( $_POST['widget_transition'] ) ) {
			$id = sanitize_key( wp_unslash( (string) ( $_POST['widget_id'] ?? '' ) ) );
			$revision = absint( $_POST['widget_revision'] ?? 0 );
			$status = sanitize_key( wp_unslash( (string) $_POST['widget_transition'] ) );
			check_admin_referer( self::PAGE . $id . $revision . $status );
			$abilities->execute( DashboardWidgetDraft::TRANSITION, compact( 'id', 'revision', 'status' ), $context );
			echo '<p role="status">' . esc_html__( 'Widget status updated.', 'wpessential' ) . '</p>';
		} elseif ( isset( $_POST['wpe_widget_save'] ) ) {
			check_admin_referer( self::PAGE );
			$abilities->execute( DashboardWidgetDraft::ABILITY, [
				'key'     => sanitize_key( wp_unslash( (string) ( $_POST['key'] ?? '' ) ) ),
				'title'   => sanitize_text_field( wp_unslash( (string) ( $_POST['title'] ?? '' ) ) ),
				'content' => sanitize_textarea_field( wp_unslash( (string) ( $_POST['content'] ?? '' ) ) ),
				'context' => sanitize_key( wp_unslash( (string) ( $_POST['context'] ?? '' ) ) ),
			], $context );
			echo '<p role="status">' . esc_html__( 'Saved an inactive dashboard widget draft.', 'wpessential' ) . '</p>';
		}
		echo '<form method="post">';
		wp_nonce_field( self::PAGE );
		echo '<p><label>' . esc_html__( 'Widget key', 'wpessential' ) . ' <input name="key" pattern="[a-z][a-z0-9-]{0,63}" required></label></p>';
		echo '<p><label>' . esc_html__( 'Title', 'wpessential' ) . ' <input class="regular-text" name="title" maxlength="160" required></label></p>';
		echo '<p><label>' . esc_html__( 'Text', 'wpessential' ) . ' <textarea class="large-text" name="content" maxlength="2000" rows="4" required></textarea></label></p>';
		echo '<p><label>' . esc_html__( 'Position', 'wpessential' ) . ' <select name="context"><option value="normal">' . esc_html__( 'Normal', 'wpessential' ) . '</option><option value="side">' . esc_html__( 'Side', 'wpessential' ) . '</option></select></label></p>';
		submit_button( __( 'Create draft', 'wpessential' ), 'primary', 'wpe_widget_save' );
		echo '</form><h2>' . esc_html__( 'Saved widgets', 'wpessential' ) . '</h2><ul>';
		$catalog = $abilities->execute( DashboardWidgetsModule::ABILITY_CATALOG, [], $context );
		foreach ( $catalog as $entry ) {
			echo '<li>' . esc_html( (string) ( $entry['payload']['widget']['title'] ?? $entry['slug'] ) ) . ' · ' . esc_html( $entry['status'] );
			if ( current_user_can( 'publish_posts' ) && in_array( $entry['status'], [ 'draft', 'published' ], true ) && ( $entry['payload']['widget']['type'] ?? '' ) === 'rich_text' && ( $entry['payload']['widget']['network_dashboard'] ?? true ) === false && ( $entry['payload']['widget']['render_source']['bindings']['content']['source'] ?? '' ) === 'literal' ) {
				echo '<p>' . esc_html( (string) ( $entry['payload']['widget']['render_source']['bindings']['content']['value'] ?? '' ) ) . '</p>';
				$status = $entry['status'] === 'draft' ? 'published' : 'draft';
				echo '<form method="post">';
				wp_nonce_field( self::PAGE . $entry['id'] . $entry['revision'] . $status );
				echo '<input type="hidden" name="widget_id" value="' . esc_attr( $entry['id'] ) . '"><input type="hidden" name="widget_revision" value="' . esc_attr( (string) $entry['revision'] ) . '">';
				echo '<button class="button" name="widget_transition" value="' . esc_attr( $status ) . '">' . esc_html( $status === 'draft' ? __( 'Return to draft', 'wpessential' ) : __( 'Publish widget', 'wpessential' ) ) . '</button></form>';
			}
			echo '</li>';
		}
		echo '</ul>';
	}
}
