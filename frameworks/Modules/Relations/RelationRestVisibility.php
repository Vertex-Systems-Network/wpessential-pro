<?php

declare(strict_types=1);

namespace WPEssential\Modules\Relations;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

use RuntimeException;
use WPEssential\Platform\Auth\ExecutionChannel;
use WPEssential\Platform\Auth\ExecutionContext;
use WPEssential\Platform\Definitions\Definition;

/** Restrict REST reads after normal capability and ownership checks. */
final class RelationRestVisibility {

	public static function allows( Definition $definition, ExecutionContext $context ): bool {
		if ( ExecutionChannel::Rest !== $context->channel || ! array_key_exists( 'rest_policy', $definition->payload ) ) {
			return true;
		}
		$policy = $definition->payload['rest_policy'];
		return is_array( $policy ) && ( $policy['expose'] ?? null ) === true && ( $policy['namespace'] ?? null ) === null;
	}

	public static function check( Definition $definition, ExecutionContext $context ): void {
		if ( ! self::allows( $definition, $context ) ) {
			throw new RuntimeException( 'Relation unavailable for this request.' );
		}
	}
}
