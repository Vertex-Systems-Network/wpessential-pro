<?php

declare(strict_types=1);

namespace WPEssential\Modules\Fields;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use InvalidArgumentException;
use RuntimeException;
use WPEssential\Contracts\AbilityHandlerInterface;
use WPEssential\Contracts\DefinitionDeletableRepositoryInterface;
use WPEssential\Contracts\DefinitionRepositoryInterface;
use WPEssential\Platform\Auth\ExecutionContext;
use WPEssential\Platform\Definitions\Definition;
use WPEssential\Platform\Definitions\DefinitionStatus;

final readonly class FieldGroupAbilityHandler implements AbilityHandlerInterface {

	public const LIST   = 'list';
	public const GET    = 'get';
	public const SAVE   = 'save';
	public const STATUS = 'status';
	/** Lock / unlock / trash / restore / delete, like the post type builder. */
	public const LIFECYCLE = 'lifecycle';

	private FieldIdentityAssigner $identities;

	public function __construct(
		private DefinitionRepositoryInterface $definitions,
		private FieldGroupDefinitionNormalizer $normalizer,
		private FieldGroupValidationService $validation,
		private string $action,
		?FieldIdentityAssigner $identities = null,
	) {
		if ( ! in_array( $this->action, [ self::LIST, self::GET, self::SAVE, self::STATUS, self::LIFECYCLE ], true ) ) {
			throw new InvalidArgumentException( 'Unsupported Field Group ability action.' );
		}
		$this->identities = $identities ?? new FieldIdentityAssigner( $definitions );
	}

	public function handle( array $input, ExecutionContext $context ): mixed {
		return match ( $this->action ) {
			self::LIST => $this->list(),
			self::GET => $this->get( $input ),
			self::SAVE => $this->save( $input, $context ),
			self::STATUS => $this->changeStatus( $input, $context ),
			self::LIFECYCLE => $this->lifecycle( $input, $context ),
			default => throw new RuntimeException( 'Unsupported Field Group ability action.' ),
		};
	}

	/** @return array{definitions:list<array<string,mixed>>} */
	private function list(): array {
		$definitions = array_values(
			array_filter(
				$this->definitions->byType( FieldGroupDefinitionNormalizer::DEFINITION_TYPE ),
				static fn ( Definition $definition ): bool => $definition->ownerSurfaceId === FieldGroupDefinitionNormalizer::OWNER_SURFACE_ID,
			)
		);
		usort( $definitions, static fn ( Definition $left, Definition $right ): int => [ $left->slug, $left->id ] <=> [ $right->slug, $right->id ] );
		return [ 'definitions' => array_map( $this->serialize( ... ), $definitions ) ];
	}

	/** @param array<string,mixed> $input @return array<string,mixed> */
	private function get( array $input ): array {
		$current = $this->owned( $this->requiredUuid( $input, 'id' ) );
		if ( array_key_exists( 'history_before', $input ) && class_exists( \WPEssential\Platform\Definitions\EditorRevisionPage::class ) ) {
			return \WPEssential\Platform\Definitions\EditorRevisionPage::read( $this->definitions, $current, $input['history_before'] );
		}
		return [ 'definition' => $this->serialize( $current ) ];
	}

	/** @param array<string,mixed> $input @return array{definition:array<string,mixed>} */
	private function save( array $input, ExecutionContext $context ): array {
		$payload = $input['payload'] ?? null;
		if ( ! is_array( $payload ) || array_is_list( $payload ) ) {
			throw new InvalidArgumentException( 'Field Group payload must be an object/map.' );
		}

		$id       = $input['id'] ?? null;
		$existing = null;
		if ( $id !== null ) {
			if ( ! is_string( $id ) || ! $this->isUuid( $id ) ) {
				throw new InvalidArgumentException( 'Field Group id must be a lowercase RFC 4122 UUID.' );
			}
			$existing = $this->owned( $id );
			$this->assertExpectedRevision( $input, $existing );
		}

		$status          = $this->statusFromInput( $input, $existing?->status ?? DefinitionStatus::Draft );
		$payload         = $this->identities->assign( $payload, $existing?->payload, $existing?->id );
		$validationInput = [
			'payload' => $payload,
			'status'  => $status->value,
		];
		if ( $existing instanceof Definition ) {
			$validationInput['id'] = $existing->id;
		}
		$this->assertValidationAllowsMutation( $this->validation->validate( $validationInput ) );
		$normalized = $this->normalizer->normalize( $payload, $status === DefinitionStatus::Published );
		$groupKey   = $normalized['group_key'];
		if ( ! is_string( $groupKey ) ) {
			throw new RuntimeException( 'Normalized Field Group key is missing.' );
		}

		$candidate = new Definition(
			id: $existing?->id ?? $this->uuid(),
			slug: $existing?->slug ?? ( 'field-group-' . str_replace( '_', '-', $groupKey ) ),
			type: FieldGroupDefinitionNormalizer::DEFINITION_TYPE,
			schemaVersion: $existing?->schemaVersion ?? 1,
			ownerSurfaceId: FieldGroupDefinitionNormalizer::OWNER_SURFACE_ID,
			status: $status,
			payload: $normalized,
			revision: ( $existing?->revision ?? 0 ) + 1,
			dependencies: $existing?->dependencies ?? [],
		);
		$candidate = $this->withChecksum( $candidate );
		if ( $this->definitions instanceof \WPEssential\Contracts\DefinitionRevisionRepositoryInterface ) {
			$this->definitions->saveWithContext( $candidate, $context );
		} else {
			$this->definitions->save( $candidate );
		}
		return [ 'definition' => $this->serialize( $candidate ) ];
	}

	/** @param array<string,mixed> $input @return array{definition:array<string,mixed>} */
	private function changeStatus( array $input, ExecutionContext $context ): array {
		$existing = $this->owned( $this->requiredUuid( $input, 'id' ) );
		$this->assertExpectedRevision( $input, $existing );
		$status  = $this->statusFromInput( $input, $existing->status, required: true );
		$payload = $this->identities->assign( $existing->payload, $existing->payload, $existing->id );
		$this->assertValidationAllowsMutation(
			$this->validation->validate(
				[
					'id'      => $existing->id,
					'payload' => $payload,
					'status'  => $status->value,
				]
			)
		);
		$normalized = $this->normalizer->normalize( $payload, $status === DefinitionStatus::Published );

		$candidate = new Definition(
			id: $existing->id,
			slug: $existing->slug,
			type: $existing->type,
			schemaVersion: $existing->schemaVersion,
			ownerSurfaceId: $existing->ownerSurfaceId,
			status: $status,
			payload: $normalized,
			revision: $existing->revision + 1,
			dependencies: $existing->dependencies,
		);
		$candidate = $this->withChecksum( $candidate );
		if ( $this->definitions instanceof \WPEssential\Contracts\DefinitionRevisionRepositoryInterface ) {
			$this->definitions->saveWithContext( $candidate, $context );
		} else {
			$this->definitions->save( $candidate );
		}
		return [ 'definition' => $this->serialize( $candidate ) ];
	}

	/**
	 * Locked groups cannot be trashed or deleted; only trashed, unlocked groups with no dependents are deleted.
	 * Trashing a published group disables it first.
	 *
	 * @param array<string,mixed> $input
	 * @return array<string,mixed>
	 */
	private function lifecycle( array $input, ExecutionContext $context ): array {
		$existing = $this->owned( $this->requiredUuid( $input, 'id' ) );
		$this->assertExpectedRevision( $input, $existing );
		$action  = (string) ( $input['action'] ?? '' );
		$locked  = ( $existing->payload['locked'] ?? false ) === true;
		$trashed = ( $existing->payload['trashed'] ?? false ) === true;
		if ( $action === 'delete' ) {
			if ( $locked || ! $trashed ) {
				throw new InvalidArgumentException( 'Only unlocked Field Groups in the Trash can be deleted permanently.' );
			}
			if ( $this->definitions->dependentsOf( $existing->id ) !== [] ) {
				throw new InvalidArgumentException( 'Other definitions depend on this Field Group; remove those links first.' );
			}
			if ( ! $this->definitions instanceof DefinitionDeletableRepositoryInterface || ! $this->definitions->deleteIfCurrentRevision( $existing->id, $existing->revision ) ) {
				throw new RuntimeException( 'The Field Group could not be deleted; reload and try again.' );
			}

			return [ 'deleted' => $existing->id ];
		}
		$payload = $existing->payload;
		$status  = $existing->status;
		switch ( $action ) {
			case 'lock':
			case 'unlock':
				unset( $payload['locked'] );
				if ( $action === 'lock' ) {
					$payload['locked'] = true;
				}
				break;
			case 'trash':
				if ( $locked ) {
					throw new InvalidArgumentException( 'This Field Group is locked. Unlock it before moving it to the Trash.' );
				}
				$payload['trashed'] = true;
				$status             = $status === DefinitionStatus::Published ? DefinitionStatus::Disabled : $status;
				break;
			case 'restore':
				unset( $payload['trashed'] );
				break;
			default:
				throw new InvalidArgumentException( 'Field Group lifecycle action must be lock, unlock, trash, restore or delete.' );
		}
		$candidate = $this->withChecksum(
			new Definition(
				id: $existing->id,
				slug: $existing->slug,
				type: $existing->type,
				schemaVersion: $existing->schemaVersion,
				ownerSurfaceId: $existing->ownerSurfaceId,
				status: $status,
				payload: $this->normalizer->normalize( $payload, false ),
				revision: $existing->revision + 1,
				dependencies: $existing->dependencies,
			)
		);
		if ( $this->definitions instanceof \WPEssential\Contracts\DefinitionRevisionRepositoryInterface ) {
			$this->definitions->saveWithContext( $candidate, $context );
		} else {
			$this->definitions->save( $candidate );
		}

		return [ 'definition' => $this->serialize( $candidate ) ];
	}

	/** @param array<string,mixed> $input */
	private function assertExpectedRevision( array $input, Definition $existing ): void {
		$expected = $input['expected_revision'] ?? null;
		if ( ! is_int( $expected ) || $expected < 1 ) {
			throw new InvalidArgumentException( 'Updating a Field Group requires a positive expected_revision.' );
		}
		if ( $expected !== $existing->revision ) {
			throw new RuntimeException(
				sprintf(
					'Field Group write conflict: expected revision %d, current revision is %d.',
					$expected,
					$existing->revision,
				)
			);
		}
	}

	/** @param array{valid:bool,issues:list<array{id:string,severity:string,field:string,message:string}>,candidate:array{group_key:?string,field_count:int}} $report */
	private function assertValidationAllowsMutation( array $report ): void {
		if ( $report['valid'] ) {
			return;
		}
		foreach ( $report['issues'] as $issue ) {
			if ( $issue['severity'] === 'blocked' ) {
				throw new InvalidArgumentException( $issue['message'] );
			}
		}
		throw new InvalidArgumentException( 'Field Group validation blocked the requested mutation.' );
	}

	/** @param array<string,mixed> $input */
	private function statusFromInput( array $input, DefinitionStatus $default, bool $required = false ): DefinitionStatus {
		$value = $input['status'] ?? null;
		if ( $value === null && ! $required ) {
			return $default;
		}
		if ( ! is_string( $value ) ) {
			throw new InvalidArgumentException( 'Field Group status must be a string.' );
		}
		$status = DefinitionStatus::tryFrom( $value );
		if ( ! $status instanceof DefinitionStatus ) {
			throw new InvalidArgumentException( 'Field Group status must be draft, published, disabled, or archived.' );
		}
		return $status;
	}

	private function owned( string $id ): Definition {
		$definition = $this->definitions->get( $id );
		if ( ! $definition instanceof Definition
			|| $definition->type !== FieldGroupDefinitionNormalizer::DEFINITION_TYPE
			|| $definition->ownerSurfaceId !== FieldGroupDefinitionNormalizer::OWNER_SURFACE_ID
		) {
			throw new RuntimeException( 'Field Group definition was not found in canonical Surface 3.' );
		}
		return $definition;
	}

	private function withChecksum( Definition $definition ): Definition {
		return new Definition(
			id: $definition->id,
			slug: $definition->slug,
			type: $definition->type,
			schemaVersion: $definition->schemaVersion,
			ownerSurfaceId: $definition->ownerSurfaceId,
			status: $definition->status,
			payload: $definition->payload,
			revision: $definition->revision,
			dependencies: $definition->dependencies,
			checksum: $definition->computedChecksum(),
		);
	}

	/** @return array<string,mixed> */
	private function serialize( Definition $definition ): array {
		return [
			'id'               => $definition->id,
			'slug'             => $definition->slug,
			'type'             => $definition->type,
			'schema_version'   => $definition->schemaVersion,
			'owner_surface_id' => $definition->ownerSurfaceId,
			'status'           => $definition->status->value,
			'payload'          => $definition->payload,
			'revision'         => $definition->revision,
			'dependencies'     => $definition->dependencies,
			'checksum'         => $definition->checksum,
		];
	}

	/** @param array<string,mixed> $input */
	private function requiredUuid( array $input, string $field ): string {
		$value = $input[ $field ] ?? null;
		if ( ! is_string( $value ) || ! $this->isUuid( $value ) ) {
			throw new InvalidArgumentException( sprintf( '%s must be a lowercase RFC 4122 UUID.', $field ) );
		}
		return $value;
	}

	private function isUuid( string $value ): bool {
		return preg_match( '/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/', $value ) === 1;
	}

	private function uuid(): string {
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
