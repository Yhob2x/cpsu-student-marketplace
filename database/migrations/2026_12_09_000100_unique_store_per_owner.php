<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const INDEX = 'SellerProfile_ownerUserId_key';

    /** One store per user. A double-submitted "create store" could previously insert two. */
    public function up(): void
    {
        if (DB::select('SHOW INDEX FROM `SellerProfile` WHERE Key_name = ?', [self::INDEX]) !== []) {
            return;
        }

        $duplicates = DB::select('SELECT ownerUserId, COUNT(*) AS stores FROM `SellerProfile` GROUP BY ownerUserId HAVING COUNT(*) > 1');
        if ($duplicates !== []) {
            // Merging stores moves listings, follows and reviews: a person must choose which store survives.
            $owners = implode(', ', array_map(fn ($row) => "user {$row->ownerUserId} ({$row->stores} stores)", $duplicates));
            throw new RuntimeException("Resolve duplicate stores before migrating: {$owners}.");
        }

        DB::statement('ALTER TABLE `SellerProfile` ADD UNIQUE KEY `'.self::INDEX.'` (`ownerUserId`)');
    }

    public function down(): void
    {
        if (DB::select('SHOW INDEX FROM `SellerProfile` WHERE Key_name = ?', [self::INDEX]) !== []) {
            DB::statement('ALTER TABLE `SellerProfile` DROP INDEX `'.self::INDEX.'`');
        }
    }
};
