<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('Listing', function (Blueprint $table) {
            $table->dateTime('expiresAt', 3)->nullable();
        });
        DB::table('Listing')->where('type', 'physical_product')->where('status', 'published')->whereNull('deletedAt')
            ->update(['expiresAt' => now('UTC')->addDays(30)->format('Y-m-d H:i:s.v')]);

        Schema::table('ListingMedia', function (Blueprint $table) {
            $table->boolean('cleanupPending')->default(false);
            $table->index(['cleanupPending', 'id'], 'ListingMedia_cleanup_pending_idx');
        });
    }

    public function down(): void
    {
        Schema::table('ListingMedia', function (Blueprint $table) {
            $table->dropIndex('ListingMedia_cleanup_pending_idx');
            $table->dropColumn('cleanupPending');
        });
        Schema::table('Listing', fn (Blueprint $table) => $table->dropColumn('expiresAt'));
    }
};
