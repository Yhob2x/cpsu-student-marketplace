<?php

namespace App\Services;

use App\Support\ApiError;
use Closure;
use FilesystemIterator;
use Illuminate\Cache\FileStore;
use Illuminate\Cache\Repository;
use Illuminate\Contracts\Cache\Lock;
use Illuminate\Support\Facades\Cache;
use RecursiveDirectoryIterator;
use RecursiveIteratorIterator;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\Response;

class MediaStorage
{
    private const DRIVE_PREFIX = 'gdrive:';

    private const DRIVE_CACHE_SECONDS = 3600;

    private const VARIANT_THRESHOLDS = ['thumb' => 80_000, 'detail' => 250_000];

    public function __construct(private readonly GoogleDriveStorage $drive) {}

    public function driveId(string $mediaPath): ?string
    {
        if (! str_starts_with($mediaPath, self::DRIVE_PREFIX)) {
            return null;
        }

        $id = substr($mediaPath, strlen(self::DRIVE_PREFIX));
        if (! GoogleDriveStorage::validFileId($id)) {
            throw new ApiError(404, 'not_found');
        }

        return $id;
    }

    /** Only generated file names are accepted, so stored paths cannot escape the upload folder. */
    public function localFile(string $mediaPath): string
    {
        if (preg_match('/^[a-f0-9]{32}\.(?:webp|jpg|jpeg|png)\z/', $mediaPath) !== 1) {
            throw new ApiError(404, 'not_found');
        }

        return rtrim((string) config('marketplace.upload_dir'), '/\\').DIRECTORY_SEPARATOR.$mediaPath;
    }

    /** Writes sanitized bytes with a random name and owner-only permissions. */
    public function writeSanitized(string $bytes): array
    {
        $directory = (string) config('marketplace.upload_dir');
        if (! is_dir($directory) && ! mkdir($directory, 0700, true) && ! is_dir($directory)) {
            throw new ApiError(503, 'media_storage_unavailable', 'Photo storage is temporarily unavailable.');
        }

        $name = bin2hex(random_bytes(16)).'.webp';
        $path = $this->localFile($name);
        $handle = @fopen($path, 'xb');
        if ($handle === false) {
            throw new ApiError(503, 'media_storage_unavailable', 'Photo storage is temporarily unavailable.');
        }

        $written = fwrite($handle, $bytes);
        fclose($handle);
        if ($written !== strlen($bytes)) {
            @unlink($path);
            throw new ApiError(503, 'media_storage_unavailable', 'Photo storage is temporarily unavailable.');
        }
        @chmod($path, 0600);

        return ['mediaPath' => $name, 'mimeType' => 'image/webp'];
    }

    public function storeSanitized(array $safe): array
    {
        if (config('marketplace.media_storage') !== 'google_drive') {
            return $safe;
        }

        $location = $this->localFile($safe['mediaPath']);
        try {
            $id = $this->drive->upload((string) file_get_contents($location), $safe['mediaPath'], $safe['mimeType']);

            return ['mediaPath' => self::DRIVE_PREFIX.$id, 'mimeType' => $safe['mimeType']];
        } finally {
            // A cleaned local intermediate must never remain on disk in Drive mode.
            @unlink($location);
        }
    }

    public function delete(string $mediaPath): void
    {
        $id = $this->driveId($mediaPath);
        if ($id !== null) {
            $cache = $this->driveCache() ?? (is_dir($this->driveCachePath()) ? Cache::store('drive_media') : null);
            // An in-flight fill may use both Drive and the photo service's timeouts.
            $lock = $cache ? $this->lockDriveCache($cache, $id, 45) : null;
            try {
                $this->drive->delete($id);
            } finally {
                rescue(fn () => $cache?->forget($id), report: false);
                foreach (array_keys(self::VARIANT_THRESHOLDS) as $size) {
                    rescue(fn () => $cache?->forget($this->variantKey($id, $size)), report: false);
                }
                rescue(fn () => $lock?->release(), report: false);
            }

            return;
        }

        $file = $this->localFile($mediaPath);
        if (is_file($file) && ! unlink($file)) {
            throw new \RuntimeException('Stored media could not be deleted.');
        }
    }

    public function deleteQuietly(string $mediaPath): void
    {
        try {
            $this->delete($mediaPath);
        } catch (\Throwable) {
            report(new \RuntimeException('Stored media cleanup failed.'));
        }
    }

    public function pruneDriveCache(): int
    {
        $directory = $this->driveCachePath();
        if (! is_dir($directory) || is_link($directory)) {
            return 0;
        }

        $entries = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($directory, FilesystemIterator::SKIP_DOTS));
        $cutoff = time() - self::DRIVE_CACHE_SECONDS;
        $removed = 0;
        foreach ($entries as $entry) {
            if ($entries->getDepth() !== 2 || ! preg_match('/^[a-f0-9]{40}\z/', $entry->getFilename()) || ! $entry->isFile() || $entry->isLink()) {
                continue;
            }
            $file = $entry->getPathname();
            $modified = @filemtime($file);
            if ($modified !== false && $modified <= $cutoff && @unlink($file)) {
                $removed++;
            }
        }

        return $removed;
    }

    public function response(string $mediaPath, string $mimeType, ?string $size = null, ?Closure $resize = null): Response
    {
        $headers = ['Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff', 'Content-Type' => $mimeType];
        $id = $this->driveId($mediaPath);
        if ($id !== null) {
            $size = $mimeType === 'image/webp' && $size !== null && isset(self::VARIANT_THRESHOLDS[$size]) && $resize !== null ? $size : null;

            return response($this->driveBytes($id, $size, $resize), 200, $headers);
        }

        $file = $this->localFile($mediaPath);
        if (! is_file($file)) {
            throw new ApiError(404, 'not_found');
        }

        // BinaryFileResponse defaults to public caching, which must never apply to student photos.
        return new BinaryFileResponse($file, 200, $headers, false);
    }

    /** Only call after the current request has passed the media route's access checks. */
    private function driveBytes(string $id, ?string $size, ?Closure $resize): string
    {
        $cache = $this->driveCache();
        if ($cache === null) {
            return $this->drive->download($id);
        }

        $key = $size === null ? $id : $this->variantKey($id, $size);
        $cached = rescue(fn () => $cache->get($key), report: false);
        if (is_string($cached)) {
            return $cached;
        }

        $original = $size === null ? null : rescue(fn () => $cache->get($id), report: false);
        if (is_string($original) && ($cached === false || strlen($original) <= self::VARIANT_THRESHOLDS[$size])) {
            return $original;
        }

        $lock = $this->lockDriveCache($cache, $id);
        if ($lock === null) {
            return is_string($original) ? $original : $this->drive->download($id);
        }

        try {
            $cached = rescue(fn () => $cache->get($key), report: false);
            if (is_string($cached)) {
                return $cached;
            }

            $original = $size === null ? null : rescue(fn () => $cache->get($id), report: false);
            if (! is_string($original)) {
                $original = $this->drive->download($id);
                rescue(fn () => $cache->put($id, $original, self::DRIVE_CACHE_SECONDS), report: false);
            }
            if ($size !== null && $cached !== false && strlen($original) > self::VARIANT_THRESHOLDS[$size]) {
                $variant = $resize($original, $size);
                if ($variant !== null) {
                    $this->cacheVariant($cache, $id, $key, $variant);
                }
                if (is_string($variant)) {
                    return $variant;
                }
            }

            return $original;
        } finally {
            rescue(fn () => $lock->release(), report: false);
        }
    }

    private function driveCache(): ?Repository
    {
        if (! config('marketplace.drive_media_cache')) {
            return null;
        }

        $path = $this->driveCachePath();
        if (! is_dir($path) && ! @mkdir($path, 0700, true) && ! is_dir($path)) {
            return null;
        }

        return Cache::store('drive_media');
    }

    private function driveCachePath(): string
    {
        return (string) config('cache.stores.drive_media.path');
    }

    private function variantKey(string $id, string $size): string
    {
        return "variant:v1:{$id}:{$size}";
    }

    private function cacheVariant(Repository $cache, string $id, string $key, string|false $variant): void
    {
        $store = $cache->getStore();
        if (! $store instanceof FileStore) {
            return;
        }

        // A derivative must expire with the Drive download it came from.
        $path = $store->path($id);
        clearstatcache(true, $path);
        $writtenAt = @filemtime($path);
        $remaining = $writtenAt === false ? 0 : $writtenAt + self::DRIVE_CACHE_SECONDS - now()->getTimestamp();
        if ($remaining > 0) {
            rescue(fn () => $cache->put($key, $variant, $remaining), report: false);
        }
    }

    private function lockDriveCache(Repository $cache, string $id, int $waitSeconds = 5): ?Lock
    {
        return rescue(function () use ($cache, $id, $waitSeconds) {
            $lock = $cache->lock('fill:'.$id, 60);
            $lock->block($waitSeconds);

            return $lock;
        }, report: false);
    }
}
