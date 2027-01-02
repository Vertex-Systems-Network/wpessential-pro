<?php

declare(strict_types=1);

namespace WPEssential\Modules\Relations;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use Closure;
use InvalidArgumentException;
use RuntimeException;
use Throwable;
use WPEssential\Contracts\DefinitionRepositoryInterface;
use WPEssential\Platform\Auth\ExecutionContext;
use WPEssential\Platform\Definitions\Definition;
use WPEssential\Platform\Definitions\DefinitionStatus;

final readonly class RelationEdgeMutationService {

	private Closure $uuid;
	private Closure $clock;

	/**
	 * @param null|Closure():string $uuid
	 * @param null|Closure():string $clock
	 */
	public function __construct(
		private DefinitionRepositoryInterface $definitions,
		private RelationDefinitionNormalizer $normalizer,
		private WpdbRelationEdgeGateway $gateway,
		private RelationEndpointObjectAuthorizer $objects,
		?Closure $uuid = null,
		?Closure $clock = null,
		private bool $supportsNonUniqueTuples = false,
	) {
		$this->uuid  = $uuid ?? $this->generateUuid( ... );
		$this->clock = $clock ?? static fn (): string => gmdate( 'Y-m-d H:i:s' ) . '.000000';
	}

	/** @return iterable<string,array<string,mixed>> */
	private function endpointPolicies(): iterable {
		foreach ( $this->definitions->byType( RelationDefinitionNormalizer::DEFINITION_TYPE ) as $definition ) {
			if ( $definition->ownerSurfaceId === RelationDefinitionNormalizer::OWNER_SURFACE_ID
				&& $definition->status === DefinitionStatus::Published
				&& RelationRuntimePolicySupport::supportsDeletion( $definition->payload ) ) {
				yield $definition->id => $definition->payload;
			}
		}
	}

	private static function kind( string $type ): string {
		return $type === 'media' ? 'post' : $type;
	}

	private static function missing( string $type, int $id ): bool {
		$object = match ( self::kind( $type ) ) {
			'post' => get_post( $id ),
			'comment' => get_comment( $id ),
			'term' => get_term( $id ),
			'user' => get_userdata( $id ),
			default => throw new RuntimeException( 'Unknown endpoint type.' ),
		};
		return ( $object === null || $object === false ) && empty( $GLOBALS['wpdb']->last_error );
	}

	public function postDeletionAllowed( int $post ): bool {
		return $this->deletionAllowed( $post, 'post' );
	}

	public function deletionAllowed( int $post, string $kind ): bool {
		try {
			foreach ( $this->endpointPolicies() as $id => $policy ) {
				if ( ( self::kind( $policy['from']['object_type'] ) === $kind && ( $policy['deletion_policy']['from_object'] ?? 'detach' ) === 'restrict' && $this->gateway->countBySource( $id, $post ) > 0 )
					|| ( self::kind( $policy['to']['object_type'] ) === $kind && ( $policy['deletion_policy']['to_object'] ?? 'detach' ) === 'restrict' && $this->gateway->countByTarget( $id, $post ) > 0 ) ) {
					return false;
				}
			}
			return true;
		} catch ( Throwable ) {
			return false;
		}
	}

	public function detachDeletedObject( int $post, string $kind ): void {
		try {
			foreach ( $this->endpointPolicies() as $id => $policy ) {
				if ( ( self::kind( $policy['from']['object_type'] ) !== $kind || ! $this->gateway->countBySource( $id, $post ) ) && ( self::kind( $policy['to']['object_type'] ) !== $kind || ! $this->gateway->countByTarget( $id, $post ) ) ) {
					continue;
				}
				try {
					$this->removeMissingEdges( $id, $post, null, $kind );
				} catch ( Throwable ) {
					do_action( 'wpessential_relation_cleanup_failed', $id, $post );
				}
			}
		} catch ( Throwable ) {
			do_action( 'wpessential_relation_cleanup_failed', null, $post );
		}
	}

	/** @return array{checked:int,missing:int,removed:int,next:string} */
	public function scanOrphans( string $id, string $after, bool $repair, ExecutionContext $context ): array {
		if ( $context->siteId !== get_current_blog_id() || ! current_user_can( 'manage_options' ) ) {
			throw new RuntimeException( 'Administrator access required.' );
		}
		$revision = $repair ? $this->gateway->beginRelationMutation( $id ) : null;
		try {
			$payload = $this->mutationPayload( $id );
			$rows = $this->gateway->scanPage( $id, $after );
			$more = count( $rows ) > 100;
			$missing = 0;
			$removed = 0;
			$last = '';
			foreach ( array_slice( $rows, 0, 100 ) as $edge ) {
				$last = $edge->edgeId;
				$source = $edge->fromObjectId;
				$target = $edge->toObjectId;
				$goneFrom = self::missing( $payload['from']['object_type'], $source );
				$goneTo = self::missing( $payload['to']['object_type'], $target );
				if ( ! $goneFrom && ! $goneTo ) {
					continue;
				}
				++$missing;
				if ( ! $repair ) {
					continue;
				}
				if ( ! $goneFrom ) {
					$this->objects->assertCanMutate( $payload['from'], $source, $context, 'source' );
					$this->assertMinimumAfterRemoval( $id, $source, $payload['bounds']['from_min'], 'source' );
				}
				if ( ! $goneTo ) {
					$this->objects->assertCanMutate( $payload['to'], $target, $context, 'target' );
					$this->assertMinimumAfterRemoval( $id, $target, $payload['bounds']['to_min'], 'target' );
				}
				if ( ! $this->gateway->deleteEdge( $id, $edge->edgeId ) ) {
					throw new RuntimeException( 'Edge changed during repair.' );
				}
				++$removed;
			}
			if ( $revision !== null ) {
				if ( $removed ) {
					$this->gateway->completeRelationMutation( $id, $revision );
				} else {
					$this->gateway->rollbackRelationMutation();
				}
			}
			return [ 'checked' => min( 100, count( $rows ) ), 'missing' => $missing, 'removed' => $removed, 'next' => $more ? $last : '' ];
		} catch ( Throwable $error ) {
			if ( $revision !== null ) {
				$this->gateway->rollbackRelationMutation();
			}
			throw $error;
		}
	}

	public function repairPost( string $id, int $post, ExecutionContext $context, string $kind = 'post' ): int {
		if ( $context->siteId !== get_current_blog_id() || ! current_user_can( 'manage_options' ) || $post < 1 ) {
			throw new RuntimeException( 'Repair requires site administrator access.' );
		}
		return $this->removeMissingEdges( $id, $post, $context, $kind );
	}

	private function removeMissingEdges( string $id, int $post, ?ExecutionContext $context, string $kind ): int {
		$revision = $this->gateway->beginRelationMutation( $id );
		try {
			$payload = $this->mutationPayload( $id );
			$check = $payload;
			if ( $context !== null ) {
				$check['deletion_policy'] = [];
			}
			if ( ! RelationRuntimePolicySupport::supportsDeletion( $check ) || ( $context !== null && ! self::missing( $kind, $post ) ) ) {
				throw new RuntimeException( 'Only missing objects in site-local relations with zero minimums can be repaired.' );
			}
			$edges = [];
			$cascades = [];
			foreach ( [ 'from' => $this->gateway->bySource( $id, $post ), 'to' => $this->gateway->byTarget( $id, $post ) ] as $side => $rows ) {
				$type = $payload[ $side ]['object_type'];
				$mode = $payload['deletion_policy'][ $side . '_object' ] ?? 'detach';
				if ( self::kind( $type ) !== $kind || ( $context === null && $mode === 'restrict' ) ) {
					continue;
				}
				foreach ( $rows as $edge ) {
					$other = $side === 'from' ? $edge->toObjectId : $edge->fromObjectId;
					$otherEndpoint = $payload[ $side === 'from' ? 'to' : 'from' ];
					if ( $context !== null && ! self::missing( $otherEndpoint['object_type'], $other ) ) {
						$this->objects->assertCanMutate( $otherEndpoint, $other, $context, $side === 'from' ? 'target' : 'source' );
					}
					if ( $context === null && $mode === 'cascade_provider' ) {
						$cascades[ $edge->edgeId ] = [ $type, $side, $other ];
					}
					$edges[ $edge->edgeId ] = true;
				}
			}
			if ( ! $edges ) {
				$this->gateway->rollbackRelationMutation();
				return 0;
			}
			foreach ( array_keys( $edges ) as $edgeId ) {
				if ( ! $this->gateway->deleteEdge( $id, $edgeId ) ) {
					throw new RuntimeException( 'Failed to remove an orphan edge.' );
				}
			}
			$this->gateway->completeRelationMutation( $id, $revision );
			foreach ( $cascades as [ $type, $side, $other ] ) {
				try {
					do_action( 'wpessential_relation_cascade_' . $type, $id, $side, $post, $other );
				} catch ( Throwable ) {
					do_action( 'wpessential_relation_cleanup_failed', $id, $post );
				}
			}
			return count( $edges );
		} catch ( Throwable $error ) {
			$this->gateway->rollbackRelationMutation();
			throw $error;
		}
	}

	/**
	 * @param list<int> $targets
	 * @param list<int> $expected
	 */
	public function batch( string $id, int $source, array $targets, string $operation, array $expected, ExecutionContext $context ): int {
		if ( ! in_array( $operation, [ 'bulk_connect', 'bulk_disconnect', 'bulk_replace' ], true ) || $targets === [] || $source < 1 ) {
			throw new RuntimeException( 'Invalid batch request.' );
		}
		foreach ( [ $targets, $expected ] as $ids ) {
			if ( ! array_is_list( $ids ) || count( $ids ) > 100 ) {
				throw new RuntimeException( 'Use at most 100 target IDs.' );
			}
			foreach ( $ids as $target ) {
				if ( ! is_int( $target ) || $target < 1 ) {
					throw new RuntimeException( 'Positive target IDs are required.' );
				}
			}
			if ( count( array_unique( $ids ) ) !== count( $ids ) ) {
				throw new RuntimeException( 'Duplicate target IDs are not allowed.' );
			}
		}
		$payload = $this->mutationPayload( $id );
		$this->assertObjectAccess( $payload, $source, $targets[0], $context );
		$revision = $this->gateway->beginRelationMutation( $id );
		try {
			$payload = $this->mutationPayload( $id );
			if ( ! $this->uniqueEdgePolicy( $payload ) ) {
				throw new RuntimeException( 'Batch operations require unique edges.' );
			}
			foreach ( array_unique( array_merge( $targets, $expected ) ) as $target ) {
				$this->assertObjectAccess( $payload, $source, $target, $context );
			}
			$count = $this->gateway->countBySource( $id, $source );
			if ( $count > 100 ) {
				throw new RuntimeException( 'Batch editing supports up to 100 existing edges per source.' );
			}
			$current = [];
			foreach ( $this->gateway->bySource( $id, $source ) as $edge ) {
				$current[ $edge->toObjectId ] = $edge->edgeId;
			}
			if ( count( $current ) !== $count ) {
				throw new RuntimeException( 'Inconsistent edge inventory.' );
			}
			$old = array_keys( $current );
			if ( $operation === 'bulk_replace' && ( array_diff( $expected, $old ) || array_diff( $old, $expected ) ) ) {
				throw new RuntimeException( 'Current target IDs do not match. Review the source before replacing.' );
			}
			$remove = match ( $operation ) {
				'bulk_replace' => array_diff( $old, $targets ),
				'bulk_disconnect' => array_intersect( $old, $targets ),
				default => [],
			};
			$add = $operation === 'bulk_disconnect' ? [] : array_diff( $targets, $old );
			$size = $count - count( $remove ) + count( $add );
			$bounds = $payload['bounds'];
			if ( $size > 100 || ( $remove && $size < $bounds['from_min'] ) || ( $bounds['from_max'] !== null && $size > $bounds['from_max'] ) ) {
				throw new RuntimeException( 'Result exceeds source bounds or the batch limit.' );
			}
			if ( ! $remove && ! $add ) {
				$this->gateway->rollbackRelationMutation();
				return 0;
			}
			foreach ( $remove as $target ) {
				$this->assertMinimumAfterRemoval( $id, $target, $bounds['to_min'], 'target' );
				if ( ! $this->gateway->deleteEdge( $id, $current[ $target ] ) ) {
					throw new RuntimeException( 'Could not remove the selected edge.' );
				}
			}
			foreach ( $add as $target ) {
				$this->assertMaximum( $id, $target, $bounds['to_max'], 'target' );
				$now = $this->now();
				$this->gateway->insertEdge( new RelationEdge( $this->edgeUuid(), $id, $source, $target, $now, $now ) );
			}
			$this->gateway->completeRelationMutation( $id, $revision );
			return count( $add ) + count( $remove );
		} catch ( Throwable $error ) {
			$this->gateway->rollbackRelationMutation();
			throw $error;
		}
	}

	/** @return array{changed:bool,relation_definition_id:string,edge_id:?string,from_object_id:int,to_object_id:int,revision:int} */
	public function connect(
		string $relationDefinitionId,
		int $fromObjectId,
		int $toObjectId,
		ExecutionContext $context,
	): array {
		$payload = $this->mutationPayload( $relationDefinitionId );
		$this->assertObjectAccess( $payload, $fromObjectId, $toObjectId, $context );
		$this->assertStorageSupportsUniquenessPolicy( $this->uniqueEdgePolicy( $payload ) );

		$revision = $this->gateway->beginRelationMutation( $relationDefinitionId );
		try {
			// Definition saves that can strengthen edge invariants use this same relation lock.
			// Re-read after acquiring it so a queued writer cannot continue with stale policy.
			$payload = $this->mutationPayload( $relationDefinitionId );
			$this->assertObjectAccess( $payload, $fromObjectId, $toObjectId, $context );
			$uniqueEdge = $this->uniqueEdgePolicy( $payload );
			$this->assertStorageSupportsUniquenessPolicy( $uniqueEdge );

			if ( $uniqueEdge ) {
				$existing = $this->gateway->findTuple( $relationDefinitionId, $fromObjectId, $toObjectId );
				if ( $existing instanceof RelationEdge ) {
					$this->gateway->rollbackRelationMutation();
					return $this->result(
						false,
						$relationDefinitionId,
						$existing->edgeId,
						$fromObjectId,
						$toObjectId,
						$revision,
					);
				}
			}

			$this->assertMaximum(
				$relationDefinitionId,
				$fromObjectId,
				$payload['bounds']['from_max'],
				'source',
			);
			$this->assertMaximum(
				$relationDefinitionId,
				$toObjectId,
				$payload['bounds']['to_max'],
				'target',
			);

			$edge = new RelationEdge(
				$this->edgeUuid(),
				$relationDefinitionId,
				$fromObjectId,
				$toObjectId,
				$this->now(),
				$this->now(),
			);
			$this->gateway->insertEdge( $edge );
			$nextRevision = $this->gateway->completeRelationMutation( $relationDefinitionId, $revision );

			return $this->result( true, $relationDefinitionId, $edge->edgeId, $fromObjectId, $toObjectId, $nextRevision );
		} catch ( Throwable $error ) {
			$this->gateway->rollbackRelationMutation();
			throw $error;
		}
	}

	/** @return array{changed:bool,relation_definition_id:string,edge_id:?string,from_object_id:int,to_object_id:int,revision:int} */
	public function disconnect(
		string $relationDefinitionId,
		int $fromObjectId,
		int $toObjectId,
		ExecutionContext $context,
	): array {
		$payload = $this->mutationPayload( $relationDefinitionId );
		$this->assertObjectAccess( $payload, $fromObjectId, $toObjectId, $context );
		$this->assertStorageSupportsUniquenessPolicy( $this->uniqueEdgePolicy( $payload ) );

		$revision = $this->gateway->beginRelationMutation( $relationDefinitionId );
		try {
			$payload = $this->mutationPayload( $relationDefinitionId );
			$this->assertObjectAccess( $payload, $fromObjectId, $toObjectId, $context );
			$this->assertStorageSupportsUniquenessPolicy( $this->uniqueEdgePolicy( $payload ) );

			$edge = $this->gateway->findTuple( $relationDefinitionId, $fromObjectId, $toObjectId );
			if ( ! $edge instanceof RelationEdge ) {
				$this->gateway->rollbackRelationMutation();
				return $this->result( false, $relationDefinitionId, null, $fromObjectId, $toObjectId, $revision );
			}

			$this->assertMinimumAfterRemoval(
				$relationDefinitionId,
				$fromObjectId,
				$payload['bounds']['from_min'],
				'source',
			);
			$this->assertMinimumAfterRemoval(
				$relationDefinitionId,
				$toObjectId,
				$payload['bounds']['to_min'],
				'target',
			);

			if ( ! $this->gateway->deleteEdge( $relationDefinitionId, $edge->edgeId ) ) {
				throw new RuntimeException( 'Relation edge disappeared during the locked mutation.' );
			}
			$nextRevision = $this->gateway->completeRelationMutation( $relationDefinitionId, $revision );

			return $this->result(
				true,
				$relationDefinitionId,
				$edge->edgeId,
				$fromObjectId,
				$toObjectId,
				$nextRevision,
			);
		} catch ( Throwable $error ) {
			$this->gateway->rollbackRelationMutation();
			throw $error;
		}
	}

	/**
	 * @return array{
	 *   relation_key:string,
	 *   title:string,
	 *   description:string,
	 *   cardinality:string,
	 *   direction:array{reciprocal:bool,bidirectional_traversal:bool},
	 *   from:array{object_type:string,object_subtype:?string,label:string},
	 *   to:array{object_type:string,object_subtype:?string,label:string},
	 *   bounds:array{from_min:int,from_max:?int,to_min:int,to_max:?int},
	 *   unique_edge:bool
	 * }
	 */
	private function mutationPayload( string $relationDefinitionId ): array {
		if ( ! $this->isUuid( $relationDefinitionId ) ) {
			throw new InvalidArgumentException( 'Relation definition id must be a lowercase RFC 4122 UUID.' );
		}
		$definition = $this->definitions->get( $relationDefinitionId );
		if ( ! $definition instanceof Definition
			|| $definition->type !== RelationDefinitionNormalizer::DEFINITION_TYPE
			|| $definition->ownerSurfaceId !== RelationDefinitionNormalizer::OWNER_SURFACE_ID
		) {
			throw new RuntimeException( 'Relation definition was not found in canonical Surface 4.' );
		}
		if ( $definition->status !== DefinitionStatus::Published ) {
			throw new RuntimeException( 'Relation edge mutation requires a published Relation definition.' );
		}

		$payload = $this->normalizer->normalize( $definition->payload, true );
		/** @var array{
		 *   relation_key:string,title:string,description:string,cardinality:string,
		 *   direction:array{reciprocal:bool,bidirectional_traversal:bool},
		 *   from:array{object_type:string,object_subtype:?string,label:string},
		 *   to:array{object_type:string,object_subtype:?string,label:string},
		 *   bounds:array{from_min:int,from_max:?int,to_min:int,to_max:?int},
		 *   unique_edge:bool
		 * } $payload
		 */
		return $payload;
	}

	/** @param array<string,mixed> $payload */
	private function uniqueEdgePolicy( array $payload ): bool {
		$uniqueEdge = $payload['unique_edge'] ?? null;
		if ( ! is_bool( $uniqueEdge ) ) {
			throw new RuntimeException( 'Relation unique edge policy is malformed.' );
		}
		return $uniqueEdge;
	}

	/**
	 * @param array{
	 *   from:array{object_type:string,object_subtype:?string,label:string},
	 *   to:array{object_type:string,object_subtype:?string,label:string}
	 * } $payload
	 */
	private function assertObjectAccess(
		array $payload,
		int $fromObjectId,
		int $toObjectId,
		ExecutionContext $context,
	): void {
		$from = $payload['from'];
		$to   = $payload['to'];
		$this->assertCertifiedEndpoint( $from, 'source' );
		$this->assertCertifiedEndpoint( $to, 'target' );
		$this->objects->assertCanMutate( $from, $fromObjectId, $context, 'source' );
		$this->objects->assertCanMutate( $to, $toObjectId, $context, 'target' );
	}

	/** @param array<string,mixed> $endpoint */
	private function assertCertifiedEndpoint( array $endpoint, string $side ): void {
		$type = $endpoint['object_type'] ?? null;
		if ( ! is_string( $type ) || ! in_array( $type, [ 'post', 'term', 'user', 'comment', 'media' ], true ) ) {
			throw new RuntimeException(
				sprintf(
					'Relation %s endpoint type is not certified for edge mutation.',
					$side,
				)
			);
		}
	}

	private function assertStorageSupportsUniquenessPolicy( bool $uniqueEdge ): void {
		if ( ! $uniqueEdge && ! $this->supportsNonUniqueTuples ) {
			throw new RuntimeException(
				'Relation edge mutation currently requires unique_edge=true; non-unique tuples need a later storage contract.',
			);
		}
	}

	private function assertMaximum(
		string $relationDefinitionId,
		int $objectId,
		mixed $maximum,
		string $side,
	): void {
		if ( $maximum === null ) {
			return;
		}
		if ( ! is_int( $maximum ) || $maximum < 1 ) {
			throw new RuntimeException( sprintf( 'Relation %s maximum is malformed.', $side ) );
		}
		$count = $side === 'source'
			? $this->gateway->countBySource( $relationDefinitionId, $objectId )
			: $this->gateway->countByTarget( $relationDefinitionId, $objectId );
		if ( $count >= $maximum ) {
			throw new RuntimeException(
				sprintf(
					'Relation %s cardinality limit of %d would be exceeded.',
					$side,
					$maximum,
				)
			);
		}
	}

	private function assertMinimumAfterRemoval(
		string $relationDefinitionId,
		int $objectId,
		mixed $minimum,
		string $side,
	): void {
		if ( ! is_int( $minimum ) || $minimum < 0 ) {
			throw new RuntimeException( sprintf( 'Relation %s minimum is malformed.', $side ) );
		}
		if ( $minimum === 0 ) {
			return;
		}
		$count = $side === 'source'
			? $this->gateway->countBySource( $relationDefinitionId, $objectId )
			: $this->gateway->countByTarget( $relationDefinitionId, $objectId );
		if ( ( $count - 1 ) < $minimum ) {
			throw new RuntimeException(
				sprintf(
					'Relation %s minimum bound of %d would be violated by disconnect.',
					$side,
					$minimum,
				)
			);
		}
	}

	/** @return array{changed:bool,relation_definition_id:string,edge_id:?string,from_object_id:int,to_object_id:int,revision:int} */
	private function result(
		bool $changed,
		string $relationDefinitionId,
		?string $edgeId,
		int $fromObjectId,
		int $toObjectId,
		int $revision,
	): array {
		return [
			'changed'                => $changed,
			'relation_definition_id' => $relationDefinitionId,
			'edge_id'                => $edgeId,
			'from_object_id'         => $fromObjectId,
			'to_object_id'           => $toObjectId,
			'revision'               => $revision,
		];
	}

	private function edgeUuid(): string {
		$uuid = strtolower( (string) ( $this->uuid )() );
		if ( ! $this->isUuid( $uuid ) ) {
			throw new RuntimeException( 'Relation edge UUID provider returned an invalid UUID.' );
		}
		return $uuid;
	}

	private function now(): string {
		$timestamp = (string) ( $this->clock )();
		if ( preg_match( '/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{6}$/', $timestamp ) !== 1 ) {
			throw new RuntimeException( 'Relation edge clock must return UTC database datetime format with microseconds.' );
		}
		return $timestamp;
	}

	private function isUuid( string $value ): bool {
		return preg_match( '/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/', $value ) === 1;
	}

	private function generateUuid(): string {
		if ( function_exists( 'wp_generate_uuid4' ) ) {
			$uuid = strtolower( (string) wp_generate_uuid4() );
			if ( $this->isUuid( $uuid ) ) {
				return $uuid;
			}
		}

		$bytes    = random_bytes( 16 );
		$bytes[6] = chr( ( ord( $bytes[6] ) & 0x0f ) | 0x40 );
		$bytes[8] = chr( ( ord( $bytes[8] ) & 0x3f ) | 0x80 );
		$hex      = bin2hex( $bytes );
		return sprintf(
			'%s-%s-%s-%s-%s',
			substr( $hex, 0, 8 ),
			substr( $hex, 8, 4 ),
			substr( $hex, 12, 4 ),
			substr( $hex, 16, 4 ),
			substr( $hex, 20, 12 ),
		);
	}
}
