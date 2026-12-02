<?php

namespace App\Services;

use App\Models\ListingMedia;
use RuntimeException;
use Throwable;

final class DeletedListingMedia
{
    public function __construct(private readonly MediaStorage $media) {}

    public function run(?int $listingId = null): void
    {
        $pending = ListingMedia::query()->where('cleanupPending', true);
        if ($listingId !== null) {
            $pending->where('listingId', $listingId);
        }

        foreach ($pending->lazyById(100) as $photo) {
            try {
                $this->media->delete($photo->mediaPath);
                $photo->delete();
            } catch (Throwable) {
                report(new RuntimeException("Cleanup failed for listing photo {$photo->id}."));
            }
        }
    }
}
