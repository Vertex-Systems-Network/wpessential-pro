<?php

declare(strict_types=1);

namespace WPEssential\Modules\Listings;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use WPEssential\Contracts\ServiceRegistryInterface;
use WPEssential\Platform\Admin\PlatformAdminController;
use WPEssential\Platform\Admin\Ui\Shell;
use WPEssential\Platform\Auth\ExecutionChannel;
use WPEssential\Platform\Auth\ExecutionContext;
use WPEssential\Platform\WordPress\Abilities\WordPressExecutionContextFactory;
use WPEssential\Modules\Listings\QueryBinding\ListingQueryBinding;
use WPEssential\Modules\Listings\QueryBinding\ListingQueryReader;

final readonly class ListingsAdmin {

	private const PAGE = 'wpessential-listings';

	public function __construct( private ServiceRegistryInterface $services ) {}

	public function register(): void {
		add_action( 'admin_menu', function (): void {
			add_submenu_page( PlatformAdminController::PAGE_SLUG, __( 'Dynamic Listings', 'wpessential' ), __( 'Dynamic Listings', 'wpessential' ), 'manage_options', self::PAGE, [ $this, 'render' ] );
		} );
	}

	public function render(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			wp_die( esc_html__( 'Access denied.', 'wpessential' ), 403 );
			return;
		}
		echo '<div class="wrap wpe-ui">';
		echo Shell::topbar( self::PAGE ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Escaped by Shell.
		echo '<h1>' . esc_html__( 'Dynamic Listings', 'wpessential' ) . '</h1>';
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
		$reader = $this->services->get( ListingsModule::SERVICE_QUERY_READER );
		if ( ! $reader instanceof ListingQueryReader || ! current_user_can( 'edit_posts' ) ) {
			throw new \RuntimeException();
		}
		$preference = 'wpessential_listing_preview';
		$settings   = get_user_option( $preference );
		$save       = isset( $_POST['wpe_listing_save'] );
		if ( $save ) {
			check_admin_referer( self::PAGE );
			$settings = [
				'size'  => absint( $_POST['size'] ?? 10 ),
				'order' => sanitize_key( wp_unslash( (string) ( $_POST['order'] ?? '' ) ) ),
				'date'  => isset( $_POST['show_date'] ),
			];
		}
		$size  = min( 20, max( 1, (int) ( $settings['size'] ?? 10 ) ) );
		$order = ( $settings['order'] ?? '' ) === 'asc' ? 'asc' : 'desc';
		$date  = ! empty( $settings['date'] );
		echo '<form method="post">';
		wp_nonce_field( self::PAGE );
		echo '<p><label>' . esc_html__( 'Posts per listing', 'wpessential' ) . ' <input name="size" type="number" min="1" max="20" value="' . esc_attr( (string) $size ) . '"></label></p>';
		echo '<p><label>' . esc_html__( 'Order by date', 'wpessential' ) . ' <select name="order">';
		foreach ( [ 'desc' => __( 'Newest first', 'wpessential' ), 'asc' => __( 'Oldest first', 'wpessential' ) ] as $key => $label ) {
			echo '<option value="' . esc_attr( $key ) . '"' . selected( $order, $key, false ) . '>' . esc_html( $label ) . '</option>';
		}
		echo '</select></label></p><p><label><input type="checkbox" name="show_date"' . checked( $date, true, false ) . '> ' . esc_html__( 'Show date', 'wpessential' ) . '</label></p>';
		submit_button( __( 'Save my listing and preview', 'wpessential' ), 'primary', 'wpe_listing_save' );
		echo '</form>';
		$binding = new ListingQueryBinding(
			sourceRef: 'wordpress.posts',
			projection: [ 'post.id', 'post.title', 'post.date' ],
			filterParameters: [ 'kind' => 'post.type', 'state' => 'post.status' ],
			orderBy: [ [ 'field_ref' => 'post.date', 'direction' => $order ] ],
			pageSize: $size,
		);
		$result = $reader->read( $binding, [ 'kind' => 'post', 'state' => 'publish' ], $context );
		if ( ! $result->ok ) {
			throw new \RuntimeException();
		}
		if ( $save ) {
			$values = compact( 'size', 'order', 'date' );
			update_user_option( get_current_user_id(), $preference, $values );
			if ( get_user_option( $preference ) !== $values ) {
				throw new \RuntimeException();
			}
			echo '<p role="status">' . esc_html__( 'Saved for your account on this site.', 'wpessential' ) . '</p>';
		}
		echo '<h2>' . esc_html__( 'Published post preview', 'wpessential' ) . '</h2><ul>';
		foreach ( $result->rows as $row ) {
			$id = (int) ( $row['post.id'] ?? 0 );
			if ( $id < 1 || get_post_type( $id ) !== 'post' || get_post_status( $id ) !== 'publish' || post_password_required( $id ) || ! current_user_can( 'read_post', $id ) ) {
				continue;
			}
			echo '<li><a href="' . esc_url( (string) get_permalink( $id ) ) . '">' . esc_html( (string) $row['post.title'] ) . '</a>';
			if ( $date ) {
				echo ' ' . esc_html( (string) get_the_date( '', $id ) );
			}
			echo '</li>';
		}
		echo '</ul>';
	}
}
