<?php

declare(strict_types=1);

namespace WPEssential\Modules\DashboardWidgets;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use InvalidArgumentException;
use WPEssential\Contracts\AbilityHandlerInterface;
use WPEssential\Contracts\DefinitionRepositoryInterface;
use WPEssential\Platform\Auth\ExecutionContext;
use WPEssential\Platform\Definitions\Definition;
use WPEssential\Platform\Definitions\DefinitionStatus;

final readonly class DashboardWidgetDraft implements AbilityHandlerInterface {

	public const TRANSITION = 'wpessential/dashboard-widgets/set-text-status';
	public const ABILITY = 'wpessential/dashboard-widgets/create-text-draft';

	public function __construct(
		private DefinitionRepositoryInterface $repo,
		private DashboardWidgetRegistrationCompiler $compiler,
		private DashboardWidgetComponentBlueprintCatalog $catalog,
		private bool $transition = false,
	) {}

	/** @param array<string,mixed> $input */
	public function handle( array $input, ExecutionContext $context ): mixed {
		if ( $this->transition ) {
			return $this->transition( $input );
		}
		$key     = $input['key'] ?? null;
		$content = $input['content'] ?? null;
		if ( ! is_string( $key ) || ! preg_match( '/^[a-z][a-z0-9-]{0,63}$/D', $key ) || ! is_string( $content ) || trim( $content ) === '' || strlen( $content ) > 2000 || strpbrk( $content, '<>' ) !== false ) {
			throw new InvalidArgumentException( 'Invalid text widget.' );
		}
		foreach ( $this->repo->byType( DashboardWidgetDefinition::TYPE ) as $item ) {
			if ( $item->slug === $key || ( $item->payload['widget']['key'] ?? '' ) === $key ) {
				throw new InvalidArgumentException( 'Widget key already used.' );
			}
		}
		$blueprint = $this->catalog->forContentType( 'rich_text' );
		if ( $blueprint === null ) {
			throw new InvalidArgumentException( 'Text component unavailable.' );
		}
		$widget = [
			'key'               => $key,
			'title'             => $input['title'] ?? '',
			'type'              => 'rich_text',
			'context'           => $input['context'] ?? '',
			'priority'          => 'default',
			'network_dashboard' => false,
			'render_source'     => [
				'kind'               => 'component_blueprint',
				'blueprint_id'       => $blueprint->id,
				'blueprint_revision' => $blueprint->revision,
				'bindings'           => [ 'content' => [ 'source' => 'literal', 'value' => $content ] ],
			],
		];
		$id    = wp_generate_uuid4();
		$make  = static fn ( DefinitionStatus $status, ?string $checksum = null ): Definition => new Definition( $id, $key, DashboardWidgetDefinition::TYPE, 1, DashboardWidgetDefinition::OWNER_SURFACE_ID, $status, [ 'widget' => $widget ], 1, [], $checksum );
		// The compiler checks registration candidates. Only the draft is persisted.
		$this->compiler->compile( $make( DefinitionStatus::Published ) );
		$draft = $make( DefinitionStatus::Draft );
		$this->repo->save( $make( DefinitionStatus::Draft, $draft->computedChecksum() ) );
		return [ 'id' => $id, 'status' => 'draft' ];
	}

	/** @param array<string,mixed> $input
	 * @return array{id:string,status:string}
	 */
	private function transition( array $input ): array {
		$id = $input['id'] ?? '';
		$item = is_string( $id ) ? $this->repo->get( $id ) : null;
		$publish = ( $input['status'] ?? '' ) === 'published';
		if ( ! current_user_can( 'manage_options' ) || ! current_user_can( 'publish_posts' )
			|| ! $item instanceof Definition || $item->ownerSurfaceId !== DashboardWidgetDefinition::OWNER_SURFACE_ID
			|| $item->type !== DashboardWidgetDefinition::TYPE || $item->schemaVersion !== 1 || $item->dependencies !== []
			|| ( $input['revision'] ?? null ) !== $item->revision || ! in_array( $input['status'] ?? '', [ 'published', 'draft' ], true )
			|| $item->status !== ( $publish ? DefinitionStatus::Draft : DefinitionStatus::Published )
			|| $item->checksum !== $item->computedChecksum() ) {
			throw new InvalidArgumentException( 'Invalid or stale widget transition.' );
		}
		$key = $item->slug;
		$input = $item->payload['widget'] ?? [];
		$content = $input['render_source']['bindings']['content']['value'] ?? null;
		$blueprint = $this->catalog->forContentType( 'rich_text' );
		if ( $blueprint === null || ! is_string( $content ) || trim( $content ) === '' || strlen( $content ) > 2000
			|| strpbrk( $content, '<>' ) !== false || ! in_array( $input['context'] ?? '', [ 'normal', 'side' ], true ) ) {
			throw new InvalidArgumentException( 'Only site text widgets are supported.' );
		}
		$widget = [
			'key'               => $key,
			'title'             => $input['title'] ?? '',
			'type'              => 'rich_text',
			'context'           => $input['context'] ?? '',
			'priority'          => 'default',
			'network_dashboard' => false,
			'render_source'     => [
				'kind'               => 'component_blueprint',
				'blueprint_id'       => $blueprint->id,
				'blueprint_revision' => $blueprint->revision,
				'bindings'           => [ 'content' => [ 'source' => 'literal', 'value' => $content ] ],
			],
		];
		$make = static fn ( DefinitionStatus $status, int $revision, ?string $checksum = null ): Definition => new Definition( $id, $key, DashboardWidgetDefinition::TYPE, 1, DashboardWidgetDefinition::OWNER_SURFACE_ID, $status, [ 'widget' => $widget ], $revision, [], $checksum );
		if ( $make( $item->status, $item->revision )->computedChecksum() !== $item->checksum ) {
			throw new InvalidArgumentException( 'Unsupported widget configuration.' );
		}
		$revision = $item->revision + 1;
		$status = $publish ? DefinitionStatus::Published : DefinitionStatus::Draft;
		if ( $publish ) {
			$this->compiler->compile( $make( $status, $revision ) );
		}
		$this->repo->save( $make( $status, $revision, $make( $status, $revision )->computedChecksum() ) );
		return [ 'id' => $item->id, 'status' => $status->value ];
	}
}
