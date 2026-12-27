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

	public const ABILITY = 'wpessential/dashboard-widgets/create-text-draft';

	public function __construct(
		private DefinitionRepositoryInterface $repo,
		private DashboardWidgetRegistrationCompiler $compiler,
		private DashboardWidgetComponentBlueprintCatalog $catalog,
	) {}

	/** @param array<string,mixed> $input */
	public function handle( array $input, ExecutionContext $context ): mixed {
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
}
