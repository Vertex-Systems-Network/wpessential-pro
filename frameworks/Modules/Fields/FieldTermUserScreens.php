<?php

declare(strict_types=1);

namespace WPEssential\Modules\Fields;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use InvalidArgumentException;
use Throwable;
use WPEssential\Contracts\AbilityHandlerInterface;
use WPEssential\Contracts\DefinitionRepositoryInterface;
use WPEssential\Platform\Abilities\AbilityRegistry;
use WPEssential\Platform\Auth\ExecutionChannel;
use WPEssential\Platform\Auth\ExecutionContext;
use WPEssential\Platform\Definitions\Definition;
use WPEssential\Platform\Definitions\DefinitionStatus;
use WPEssential\Platform\WordPress\Abilities\WordPressExecutionContextFactory;

/**
 * Field Groups stored as term meta (taxonomy screens) or user meta (profile screens).
 *
 * A group opts in with storage.mode native_term_meta + taxonomy location rules, or
 * native_user_meta + user_role location rules. Values go through the same normalizer and
 * persistence guard as post meta, under the field key, via the write-object-value Ability.
 */
final class FieldTermUserScreens implements AbilityHandlerInterface {

	public const ABILITY = 'wpessential/fields/write-object-value';
	private const NONCE  = 'wpessential_fields_object';
	private const MODES  = [
		'native_comment_meta' => [ 'comment', 'post_type' ],
		'native_term_meta' => [ 'term', 'taxonomy' ],
		'native_user_meta' => [ 'user', 'user_role' ],
	];

	/** @var array<string,callable> */
	private array $meta;

	/**
	 * @param array<string,callable>|null $meta get/update/delete for term and user meta; WordPress functions by default.
	 * @param (callable(string,int):bool)|null $can Capability check for an object, current_user_can() by default.
	 */
	public function __construct(
		private readonly DefinitionRepositoryInterface $definitions,
		private ?AbilityRegistry $abilities = null,
		private ?WordPressExecutionContextFactory $contexts = null,
		?array $meta = null,
		private $can = null,
		private readonly FieldValueNormalizer $values = new FieldValueNormalizer(),
		private readonly FieldValuePersistenceGuard $guard = new FieldValuePersistenceGuard(),
		private readonly FieldSiteStorage $siteStorage = new FieldSiteStorage(),
	) {
		$this->meta = $meta ?? [
			'comment.get' => 'get_comment_meta',
			'comment.update' => 'update_comment_meta',
			'comment.delete' => 'delete_comment_meta',
			'term.get'    => 'get_term_meta',
			'term.update' => 'update_term_meta',
			'term.delete' => 'delete_term_meta',
			'user.get'    => 'get_user_meta',
			'user.update' => 'update_user_meta',
			'user.delete' => 'delete_user_meta',
		];
		$this->can ??= static fn ( string $kind, int $id ): bool => current_user_can( 'edit_' . $kind, $id );
	}

	/**
	 * Which screens a group belongs on, or null for groups stored elsewhere.
	 *
	 * @param array<string,mixed> $payload
	 * @return array{kind:string,keys:list<string>}|null
	 */
	public static function targets( array $payload ): ?array {
		$mode = (string) ( $payload['storage']['mode'] ?? '' );
		if ( in_array( $mode, FieldSiteStorage::MODES, true ) ) {
			if ( ! empty( $payload['locations'] ) ) {
				throw new InvalidArgumentException( 'Site settings cannot use object locations.' );
			}
			return [ 'kind' => 'site', 'keys' => [ 'site' ] ];
		}
		if ( ! isset( self::MODES[ $mode ] ) ) {
			return null;
		}
		[$kind, $source] = self::MODES[ $mode ];
		$keys            = [];
		foreach ( (array) ( $payload['locations'] ?? [] ) as $group ) {
			$anchored = false;
			foreach ( (array) $group as $rule ) {
				if ( ( $rule['source'] ?? null ) !== $source ) {
					continue;
				}
				$operator = (string) ( $rule['operator'] ?? '' );
				if ( ( $rule['negate'] ?? false ) === true || ! in_array( $operator, [ 'equals', 'in' ], true ) ) {
					throw new InvalidArgumentException( sprintf( '%s fields support only "%s equals" or "%s in" location rules.', ucfirst( $kind ), $source, $source ) );
				}
				foreach ( (array) $rule['value'] as $value ) {
					if ( ! is_string( $value ) || preg_match( '/^[a-z0-9_-]{1,32}$/', $value ) !== 1 ) {
						throw new InvalidArgumentException( sprintf( '"%s" location values must be machine keys.', $source ) );
					}
					$keys[ $value ] = true;
				}
				$anchored = true;
			}
			if ( ! $anchored ) {
				throw new InvalidArgumentException( sprintf( 'Every location group of a %s field group needs a "%s" rule.', $kind, $source ) );
			}
		}
		if ( $keys === [] ) {
			throw new InvalidArgumentException( sprintf( 'A %s field group needs at least one "%s" location rule.', $kind, $source ) );
		}

		return [
			'kind' => $kind,
			'keys' => array_keys( $keys ),
		];
	}

	/**
	 * Publish check: placement resolves and every field has a certified storage shape.
	 *
	 * @param array<string,mixed> $payload
	 */
	public static function assertBindable( array $payload ): void {
		self::targets( $payload );
		$compiler = new PostMetaRegistrationCompiler();
		foreach ( (array) ( $payload['fields'] ?? [] ) as $field ) {
			if ( ( $field['stores_value'] ?? true ) === false ) {
				continue;
			}
			$compiler->compile( $field, 'post' ); // The shape is the same for term and user meta.
		}
	}

	public function register(): void {
		add_action( 'admin_menu', function (): void {
			if ( $this->groups( 'site' ) ) {
				add_options_page( 'WPEssential Fields', 'WPEssential Fields', 'manage_options', 'wpe-site-fields', [ $this, 'sitePage' ] );
			}
		} );
		add_action( 'init', [ $this, 'hook' ], 99 );
		add_action( 'add_meta_boxes_comment', [ $this, 'addCommentBox' ] );
		add_action( 'edit_comment', [ $this, 'saveComment' ] );
		add_action( 'personal_options_update', [ $this, 'saveUser' ] );
		add_action( 'edit_user_profile_update', [ $this, 'saveUser' ] );
		add_action( 'show_user_profile', [ $this, 'renderUser' ] );
		add_action( 'edit_user_profile', [ $this, 'renderUser' ] );
	}

	/** @return list<Definition> */
	private function commentGroups( int $id ): array {
		$comment = get_comment( $id );
		if ( ! $comment || ! ( $this->can )( 'comment', $id ) ) {
			return [];
		}
		$type = get_post_type( (int) $comment->comment_post_ID );
		return $type ? $this->matching( $this->groupsFor( 'comment', [ $type ] ), [ 'post_type' => [ $type ] ] ) : [];
	}

	public function addCommentBox( object $comment ): void {
		$id = (int) $comment->comment_ID;
		$groups = $this->commentGroups( $id );
		if ( $groups !== [] ) {
			add_meta_box( 'wpe-comment-fields', __( 'Custom Fields', 'wpessential' ), function () use ( $groups, $id ): void {
				echo '<table class="form-table"><tbody>';
				$this->renderGroups( $groups, 'comment', $id );
				echo '</tbody></table>';
			}, 'comment', 'normal' );
		}
	}

	public function saveComment( int $id ): void {
		$this->saveSubmitted( 'comment', $id );
	}

	public function hook(): void {
		foreach ( $this->groups( 'term' ) as [$group, $targets] ) {
			unset( $group );
			foreach ( $targets['keys'] as $taxonomy ) {
				if ( has_action( $taxonomy . '_edit_form_fields', [ $this, 'renderTermEdit' ] ) ) {
					continue;
				}
				add_action( $taxonomy . '_add_form_fields', [ $this, 'renderTermAdd' ] );
				add_action( $taxonomy . '_edit_form_fields', [ $this, 'renderTermEdit' ], 10, 2 );
				add_action( 'created_' . $taxonomy, [ $this, 'saveTerm' ] );
				add_action( 'edited_' . $taxonomy, [ $this, 'saveTerm' ] );
			}
		}
	}

	public function renderTermAdd( string $taxonomy ): void {
		$groups = $this->matching( $this->groupsFor( 'term', [ $taxonomy ] ), [ 'taxonomy' => [ $taxonomy ], 'term' => [], 'term_parent' => [] ] + FieldLocationMatcher::currentUser() );
		if ( $groups === [] ) {
			return;
		}
		echo '<table class="form-table" role="presentation"><tbody>';
		$this->renderGroups( $groups, 'term', 0 );
		echo '</tbody></table>';
	}

	public function renderTermEdit( object $term, string $taxonomy ): void {
		$this->renderGroups( $this->matching( $this->groupsFor( 'term', [ $taxonomy ] ), [ 'taxonomy' => [ $taxonomy ], 'term' => [ (string) ( $term->term_id ?? '' ) ], 'term_parent' => [ (string) ( $term->parent ?? 0 ) ] ] + FieldLocationMatcher::currentUser() ), 'term', (int) $term->term_id );
	}

	public function renderUser( object $user ): void {
		$roles  = array_values( array_map( 'strval', (array) ( $user->roles ?? [] ) ) );
		$groups = $this->matching( $this->groupsFor( 'user', $roles ), [ 'user_role' => $roles, 'user' => [ (string) ( $user->ID ?? '' ) ], 'user_screen' => [ defined( 'IS_PROFILE_PAGE' ) && IS_PROFILE_PAGE ? 'profile' : 'edit' ] ] + FieldLocationMatcher::currentUser() );
		foreach ( $groups as $group ) {
			echo '<h2>' . esc_html( (string) ( $group->payload['title'] ?? '' ) ) . '</h2><table class="form-table" role="presentation"><tbody>';
			$this->renderGroups( [ $group ], 'user', (int) $user->ID );
			echo '</tbody></table>';
		}
	}

	/**
	 * Groups whose location rules (specific terms or users included) match the screen.
	 *
	 * @param list<Definition> $groups
	 * @param array<string,list<string>> $context
	 * @return list<Definition>
	 */
	private function matching( array $groups, array $context ): array {
		return array_values( array_filter( $groups, static fn ( Definition $group ): bool => FieldLocationMatcher::matches( (array) ( $group->payload['locations'] ?? [] ), $context ) ) );
	}

	/** @param list<Definition> $groups */
	private function renderGroups( array $groups, string $kind, int $id ): void {
		if ( $groups === [] ) {
			return;
		}
		wp_nonce_field( self::NONCE, self::NONCE );
		foreach ( $groups as $group ) {
			FieldPostMetaBox::renderRows(
				(array) ( $group->payload['fields'] ?? [] ),
				'wpe_object_fields[' . $group->id . ']',
				fn ( string $uuid ): mixed => $id > 0 ? $this->read( $kind, $id, $group, $uuid ) : null,
			);
		}
		FieldPostMetaBox::printConditionsScript();
	}

	public function sitePage(): void {
		if ( ! current_user_can( 'manage_options' ) ) {
			return;
		}
		$id = get_current_blog_id();
		$groups = $this->groupsFor( 'site', [ 'site' ] );
		if ( isset( $_POST['wpe_object_fields'] ) ) {
			check_admin_referer( self::NONCE, self::NONCE );
			$this->saveSubmitted( 'site', $id );
		} elseif ( isset( $_POST['wpe_copy_group'], $_POST['wpe_copy_from'] ) && $this->contexts && $this->abilities ) {
			$groupId = sanitize_text_field( wp_unslash( (string) $_POST['wpe_copy_group'] ) );
			$revision = (int) ( $_POST['wpe_site_revision'] ?? 0 );
			check_admin_referer( 'wpe_copy_' . $groupId . '_' . $revision );
			$current = $this->contexts->current();
			$context = new ExecutionContext( principal: $current->principal, siteId: $current->siteId, channel: ExecutionChannel::Ui, networkId: $current->networkId, correlationId: $current->correlationId );
			try {
				$this->abilities->execute( self::ABILITY, [
					'object_type' => 'site',
					'object_id' => $id,
					'group_id' => $groupId,
					'expected_revision' => $revision,
					'copy_from' => sanitize_key( wp_unslash( (string) $_POST['wpe_copy_from'] ) ),
				], $context );
				echo '<p role="status">Storage copy finished. Source retained.</p>';
			} catch ( Throwable ) {
				echo '<p role="alert">Copy incomplete. Check the storage providers, group revision and conflicting values. Source retained.</p>';
			}
		}
		echo '<div class="wrap"><h1>WPEssential Fields</h1>';
		foreach ( $groups as $group ) {
			ob_start();
			try {
				$this->renderGroups( [ $group ], 'site', $id );
				$html = ob_get_clean();
			} catch ( Throwable ) {
				ob_end_clean();
				echo '<p>' . esc_html( $group->payload['title'] ?? $group->id ) . ' — storage unavailable.</p>';
				continue;
			}
			echo '<form method="post"><h2>' . esc_html( $group->payload['title'] ?? $group->id ) . '</h2>';
			echo '<input type="hidden" name="wpe_site_revision" value="' . esc_attr( (string) $group->revision ) . '">';
			echo '<table class="form-table"><tbody>' . $html . '</tbody></table>'; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- renderGroups escapes field markup.
			submit_button();
			echo '</form><form method="post">';
			wp_nonce_field( 'wpe_copy_' . $group->id . '_' . $group->revision );
			echo '<input type="hidden" name="wpe_copy_group" value="' . esc_attr( $group->id ) . '">';
			echo '<input type="hidden" name="wpe_site_revision" value="' . esc_attr( (string) $group->revision ) . '">';
			echo '<label>Copy missing values from <select name="wpe_copy_from">';
			foreach ( FieldSiteStorage::MODES as $mode ) {
				if ( $mode !== $group->payload['storage']['mode'] ) {
					echo '<option value="' . esc_attr( $mode ) . '">' . esc_html( $mode ) . '</option>';
				}
			}
			echo '</select></label> <button type="submit" class="button">Copy and keep originals</button></form>';
		}
		echo '</div>';
	}

	public function saveTerm( int $termId ): void {
		$this->saveSubmitted( 'term', $termId );
	}

	public function saveUser( int $userId ): void {
		$this->saveSubmitted( 'user', $userId );
	}

	private function saveSubmitted( string $kind, int $id ): void {
		if ( ! isset( $_POST[ self::NONCE ], $_POST['wpe_object_fields'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( (string) $_POST[ self::NONCE ] ) ), self::NONCE ) ) {
			return;
		}
		$submitted = wp_unslash( $_POST['wpe_object_fields'] ); // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- every value is normalized by the Ability.
		if ( ! is_array( $submitted ) || $this->abilities === null || $this->contexts === null ) {
			return;
		}
		$current = $this->contexts->current();
		$context = new ExecutionContext( principal: $current->principal, siteId: $current->siteId, channel: ExecutionChannel::Ui, networkId: $current->networkId, correlationId: $current->correlationId );
		foreach ( $submitted as $groupId => $fields ) {
			$group = is_string( $groupId ) ? $this->definitions->get( $groupId ) : null;
			if ( $group === null || ! is_array( $fields ) ) {
				continue;
			}
			$byUuid = array_column( (array) ( $group->payload['fields'] ?? [] ), null, 'uuid' );
			$values = [];
			foreach ( $fields as $uuid => $raw ) {
				if ( isset( $byUuid[ $uuid ] ) ) {
					$values[ (string) $byUuid[ $uuid ]['key'] ] = FieldPostMetaBox::value( (string) $byUuid[ $uuid ]['type'], $raw, $byUuid[ $uuid ] );
				}
			}
			foreach ( $fields as $uuid => $raw ) {
				$field = $byUuid[ $uuid ] ?? null;
				if ( $field === null || ! FieldConditionalLogic::fieldVisible( (array) ( $field['settings'] ?? [] ), $values ) ) {
					continue;
				}
				try {
					$this->abilities->execute(
						self::ABILITY,
						[
							'expected_revision' => 'site' === $kind ? (int) ( $_POST['wpe_site_revision'] ?? 0 ) : 0,
							'object_type' => $kind,
							'object_id'   => $id,
							'group_id'    => $group->id,
							'field_uuid'  => (string) $uuid,
							'value'       => FieldPostMetaBox::value( (string) $field['type'], $raw, $field ),
						],
						$context,
					);
				} catch ( Throwable ) {
					if ( 'site' === $kind ) {
						echo '<p role="alert">' . esc_html( $field['key'] ) . ' could not be saved. Reload and check the field and storage provider.</p>';
					}
					continue; // Same rule as posts: one bad field never loses the others.
				}
			}
		}
	}

	/** Ability: {object_type: term|user, object_id, group_id, field_uuid, value}. */
	public function handle( array $input, ExecutionContext $context ): mixed {
		$kind = (string) ( $input['object_type'] ?? '' );
		$id   = (int) ( $input['object_id'] ?? 0 );
		if ( ! in_array( $kind, [ 'term', 'user', 'comment', 'site' ], true ) || $id < 1 ) {
			throw new InvalidArgumentException( 'object_type must be term, comment, site or user with a positive object_id.' );
		}
		if ( 'site' === $kind ? ( $id !== $context->siteId || $id !== get_current_blog_id() || ! current_user_can( 'manage_options' ) ) : ! ( $this->can )( $kind, $id ) ) {
			throw new InvalidArgumentException( sprintf( 'You cannot edit this %s.', $kind ) );
		}
		$group = $this->definitions->get( (string) ( $input['group_id'] ?? '' ) );
		if ( $group === null || $group->status !== DefinitionStatus::Published || ( self::targets( $group->payload )['kind'] ?? null ) !== $kind ) {
			throw new InvalidArgumentException( sprintf( 'Field Group is not a published %s field group.', $kind ) );
		}
		if ( 'site' === $kind && ( $group->ownerSurfaceId !== FieldGroupDefinitionNormalizer::OWNER_SURFACE_ID || $group->type !== FieldGroupDefinitionNormalizer::DEFINITION_TYPE || $group->revision !== ( $input['expected_revision'] ?? null ) ) ) {
			throw new InvalidArgumentException( 'Invalid site field owner or stale group revision.' );
		}
		if ( 'site' === $kind && isset( $input['copy_from'] ) ) {
			if ( $context->channel !== ExecutionChannel::Ui ) {
				throw new InvalidArgumentException( 'Use the settings screen to copy values.' );
			}
			return $this->copySiteValues( $group, $input['copy_from'] );
		}
		if ( $kind === 'comment' && ( $context->siteId !== get_current_blog_id() || ! in_array( $group->id, array_column( $this->commentGroups( $id ), 'id' ), true ) ) ) {
			throw new InvalidArgumentException( 'Field group does not apply to this comment.' );
		}
		$field = array_column( (array) ( $group->payload['fields'] ?? [] ), null, 'uuid' )[ (string) ( $input['field_uuid'] ?? '' ) ] ?? null;
		if ( ! is_array( $field ) ) {
			throw new InvalidArgumentException( 'Unknown field.' );
		}
		$value = $this->guard->assertSafe( $this->values->normalize( $field, $input['value'] ?? null ) );
		if ( 'site' === $kind ) {
			$this->siteStorage->write( $group->payload['storage']['mode'], $group->id, $field['uuid'], $value );
		} elseif ( $value === null ) {
			( $this->meta[ $kind . '.delete' ] )( $id, (string) $field['key'] );
		} else {
			( $this->meta[ $kind . '.update' ] )( $id, (string) $field['key'], $value );
		}

		return [
			'object_type' => $kind,
			'object_id'   => $id,
			'field_key'   => (string) $field['key'],
			'value'       => $value,
		];
	}

	/** @return array{copied:int} */
	private function copySiteValues( Definition $group, string $source ): array {
		$mode = $group->payload['storage']['mode'];
		if ( ! in_array( $source, FieldSiteStorage::MODES, true ) || $source === $mode ) {
			throw new InvalidArgumentException( 'Choose a distinct site storage source.' );
		}
		$pending = [];
		foreach ( $group->payload['fields'] as $field ) {
			if ( false === ( $field['stores_value'] ?? true ) ) {
				continue;
			}
			$uuid = $field['uuid'];
			$value = $this->siteStorage->read( $source, $group->id, $uuid );
			if ( null === $value ) {
				continue;
			}
			$safe = $this->guard->assertSafe( $this->values->normalize( $field, $value ) );
			$current = $this->siteStorage->read( $mode, $group->id, $uuid );
			if ( $safe !== $value || ( null !== $current && $current !== $safe ) ) {
				throw new InvalidArgumentException( 'Field storage conflict.' );
			}
			if ( null === $current ) {
				$pending[ $uuid ] = $safe;
			}
		}
		foreach ( $pending as $uuid => $safe ) {
			if ( null !== $this->siteStorage->read( $mode, $group->id, $uuid ) || $this->siteStorage->read( $source, $group->id, $uuid ) !== $safe ) {
				throw new InvalidArgumentException( 'Field changed while copying.' );
			}
			$this->siteStorage->write( $mode, $group->id, $uuid, $safe );
		}
		return [ 'copied' => count( $pending ) ];
	}

	private function read( string $kind, int $id, Definition $group, string $uuid ): mixed {
		$field = array_column( (array) ( $group->payload['fields'] ?? [] ), null, 'uuid' )[ $uuid ] ?? null;
		if ( ! is_array( $field ) ) {
			return null;
		}
		if ( 'site' === $kind ) {
			return $this->siteStorage->read( $group->payload['storage']['mode'], $group->id, $uuid );
		}
		$value = ( $this->meta[ $kind . '.get' ] )( $id, (string) $field['key'], true );

		return $value === '' ? null : $value;
	}

	/** @return list<array{0:Definition,1:array{kind:string,keys:list<string>}}> */
	private function groups( string $kind ): array {
		$out = [];
		foreach ( $this->definitions->byType( FieldGroupDefinitionNormalizer::DEFINITION_TYPE ) as $group ) {
			if ( $group->status !== DefinitionStatus::Published ) {
				continue;
			}
			try {
				$targets = self::targets( $group->payload );
			} catch ( InvalidArgumentException ) {
				continue;
			}
			if ( $targets !== null && $targets['kind'] === $kind ) {
				$out[] = [ $group, $targets ];
			}
		}

		return $out;
	}

	/**
	 * @param list<string> $keys Taxonomy of the screen, or the user's roles.
	 * @return list<Definition>
	 */
	private function groupsFor( string $kind, array $keys ): array {
		$out = [];
		foreach ( $this->groups( $kind ) as [$group, $targets] ) {
			if ( array_intersect( $keys, $targets['keys'] ) !== [] ) {
				$out[] = $group;
			}
		}

		return $out;
	}
}
