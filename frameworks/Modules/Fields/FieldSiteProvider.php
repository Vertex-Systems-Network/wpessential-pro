<?php

declare(strict_types=1);

namespace WPEssential\Modules\Fields;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

interface FieldSiteProvider {
	public function read( int $site, string $group, string $field ): mixed;

	/** A null value deletes the entry. */
	public function write( int $site, string $group, string $field, mixed $value ): void;
}
