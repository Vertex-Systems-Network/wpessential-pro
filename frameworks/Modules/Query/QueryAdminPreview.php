<?php

declare(strict_types=1);

namespace WPEssential\Modules\Query;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use WPEssential\Contracts\QueryReadConsumerInterface;
use WPEssential\Platform\Auth\ExecutionChannel;
use WPEssential\Platform\Auth\ExecutionContext;
use WPEssential\Platform\WordPress\Abilities\WordPressExecutionContextFactory;

final readonly class QueryAdminPreview {

	public const DRAFT  = 'wpessential_query_admin_draft_v1';
	public const ACTION = 'wpessential_query_preview';

	public function __construct(
		private QueryReadConsumerInterface $reader,
		private WordPressExecutionContextFactory $contexts,
	) {}

	public function register(): void {
		add_action( 'admin_post_' . self::ACTION, [ $this, 'respond' ] );
	}

	public function respond(): void {
		if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'edit_posts' ) ) {
			wp_send_json_error( 'Forbidden', 403 );
			return;
		}
		check_admin_referer( self::ACTION );
		$operation = isset( $_POST['operation'] ) && is_string( $_POST['operation'] ) ? sanitize_key( wp_unslash( $_POST['operation'] ) ) : 'preview';
		if ( $operation === 'clear' ) {
			delete_user_option( get_current_user_id(), self::DRAFT );
			if ( get_user_option( self::DRAFT ) !== false ) {
				wp_send_json_error( 'Could not clear draft.', 409 );
				return;
			}
			wp_send_json_success( [ 'cleared' => true ] );
			return;
		}
		$raw = isset( $_POST['query'] ) && is_string( $_POST['query'] ) ? wp_unslash( $_POST['query'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Validated by the bounded consumer below.
		if ( strlen( $raw ) > QueryReadConsumerInterface::MAX_REQUEST_BYTES ) {
			wp_send_json_error( 'Request too large', 413 );
			return;
		}
		try {
			$request = json_decode( $raw, true, 10, JSON_THROW_ON_ERROR );
			if ( ! is_array( $request ) || ( $request['source_ref'] ?? '' ) !== WordPressPostsQueryCompiler::SOURCE_REF ) {
				throw new \InvalidArgumentException();
			}
			if ( isset( $request['search'] ) || ! is_array( $request['order_by'] ?? null ) || count( $request['order_by'] ) > 1 || ! is_int( $request['page_size'] ?? null ) || ! is_int( $request['offset'] ?? null ) ) {
				throw new \InvalidArgumentException();
			}
			$draft      = $request;
			$projection = $request['projection'] ?? null;
			$filters    = $request['filters'] ?? [];
			if ( ! is_array( $projection ) || ! array_is_list( $projection ) || $projection === [] || ! is_array( $filters ) || ! array_is_list( $filters ) || count( $filters ) > 1 ) {
				throw new \InvalidArgumentException();
			}
			foreach ( $projection as $field ) {
				if ( ! is_string( $field ) || ! in_array( $field, [ 'post.id', 'post.title', 'post.slug', 'post.date', 'post.modified', 'post.status', 'post.type', 'post.author_id', 'post.parent_id', 'post.excerpt', 'post.content' ], true ) ) {
					throw new \InvalidArgumentException();
				}
			}
			foreach ( $filters as $filter ) {
				if ( ! is_array( $filter ) || in_array( $filter['field_ref'] ?? '', [ 'post.type', 'post.status' ], true ) ) {
					throw new \InvalidArgumentException();
				}
			}
			$request['projection'] = array_values( array_unique( array_merge( [ 'post.id' ], $projection ) ) );
			$filters[]             = [ 'field_ref' => 'post.type', 'operator' => 'eq', 'value' => 'post' ];
			$filters[]             = [ 'field_ref' => 'post.status', 'operator' => 'eq', 'value' => 'publish' ];
			$request['filters']    = $filters;
			$current               = $this->contexts->current();
			$context               = new ExecutionContext( principal: $current->principal, siteId: $current->siteId, channel: ExecutionChannel::Ui, networkId: $current->networkId, correlationId: $current->correlationId );
			$result                = $this->reader->read( $request, $context );
			if ( ! ( $result['ok'] ?? false ) ) {
				throw new \InvalidArgumentException();
			}
			if ( $operation === 'save' ) {
				// Store only the original, validated semantic request. Never store result rows or nonces.
				update_user_option( get_current_user_id(), self::DRAFT, wp_slash( $draft ) );
				if ( get_user_option( self::DRAFT ) !== $draft ) {
					throw new \RuntimeException();
				}
			}
			$rows = [];
			foreach ( $result['rows'] as $row ) {
				$id = (int) ( $row['post.id'] ?? 0 );
				if ( $id > 0 && get_post_type( $id ) === 'post' && get_post_status( $id ) === 'publish' && ! post_password_required( $id ) && current_user_can( 'read_post', $id ) ) {
					$rows[] = array_intersect_key( $row, array_flip( $projection ) );
				}
			}
		} catch ( \Throwable ) {
			wp_send_json_error( 'Unsupported or unauthorized query. Check filters, ordering and pagination.', 400 );
			return;
		}
		wp_send_json_success( [ 'rows' => $rows ] );
	}
}
