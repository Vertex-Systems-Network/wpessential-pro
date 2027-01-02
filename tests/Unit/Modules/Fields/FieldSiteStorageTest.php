<?php

declare(strict_types=1);

namespace WPEssential\Tests\Unit\Modules\Fields;

use PHPUnit\Framework\TestCase;
use WPEssential\Modules\Fields\FieldSiteStorage;
use WPEssential\Modules\Fields\FieldTermUserScreens;
use WPEssential\Modules\Relations\RelationOwnership;
use WPEssential\Modules\Relations\RelationRuntimePolicySupport;

final class FieldSiteStorageTest extends TestCase
{
    public function testSiteModesHaveNoObjectAnchor(): void
    {
        foreach (FieldSiteStorage::MODES as $mode) {
            self::assertSame('site', FieldTermUserScreens::targets(['storage' => ['mode' => $mode]])['kind']);
        }
        $this->expectException(\InvalidArgumentException::class);
        FieldTermUserScreens::targets(['storage' => ['mode' => 'custom_table'], 'locations' => [['invalid']]]);
    }

    public function testEndpointMatrix(): void
    {
        foreach (['term', 'comment', 'user', 'media', 'post'] as $from) {
            foreach (['term', 'comment', 'user', 'media', 'post'] as $to) {
                $pair = ['from' => ['object_type' => $from], 'to' => ['object_type' => $to]];
                self::assertTrue(RelationOwnership::eligible($pair + ['multisite_scope' => 'network']));
                self::assertTrue(RelationRuntimePolicySupport::supportsDeletion($pair + ['deletion_policy' => ['from_object' => 'restrict', 'to_object' => 'restrict']]));
            }
        }
        self::assertFalse(RelationOwnership::eligible(['multisite_scope' => 'network']));
    }
}
