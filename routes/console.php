<?php

use App\Services\DeletedListingMedia;
use App\Services\MediaStorage;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('marketplace:prune-drive-media-cache', function (MediaStorage $media) {
    $this->info('Removed '.$media->pruneDriveCache().' expired Drive cache entries.');
})->purpose('Remove expired private Drive media cache files');

Schedule::command('marketplace:prune-drive-media-cache')->hourly()->withoutOverlapping();

Artisan::command('marketplace:cleanup-deleted-listing-media', function (DeletedListingMedia $cleanup) {
    $cleanup->run();
})->purpose('Retry removal of photos from deleted listings');

Schedule::command('marketplace:cleanup-deleted-listing-media')->everyFiveMinutes()->withoutOverlapping();
