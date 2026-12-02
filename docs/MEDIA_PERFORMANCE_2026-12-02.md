# Media performance · December 2, 2026

**Overall status · PARTIAL.** The running local marketplace served prepared photos faster and transferred fewer bytes. Cold Drive reads, throttled mobile LCP, and physical device acceptance remain open. The media benchmark used read-only Drive requests and made no changes to Google Drive files or database media references.

## Audit and conditions

- The local database has 32 listing photos, eight on Drive and 24 legacy local references. Both configured store avatars are on Drive. The active upload directory lacks all 24 legacy files. The old Express upload directory contains 24 matching filenames that decode with their recorded MIME types. Restoration to the active directory is pending owner approval.
- Listings and storefront cards, the gallery strip, and fullscreen zoom used the same original URL. The React components already reserve photo frames and use browser lazy loading. Drive-backed reads performed an OAuth exchange and an upstream download for each new Laravel request. The Windows development server processes the resulting burst serially.
- Uploads already validate and re-encode JPEG, PNG, and WebP via the authenticated loopback photo service. The service removes metadata, shrinks to fit 2,400 pixels, and screens avatars before replacement. Listing uploads check the five-photo limit before processing and again inside a database transaction. Listing cover selection reorders existing references. Storefront cover presentation uses its existing layout, while the store's profile image uses the avatar endpoint.
- Browser measurements used production-built assets on the existing local PHP development server. Each iteration used desktop Chrome at 1280 × 800 and Chrome with a Pixel 7 viewport, touch input, 150 ms added latency, 200 KB/s downstream, 93.75 KB/s upstream, and 4× CPU slowdown. Baseline and follow-up used fresh contexts followed by a repeat visit in each context. Follow-up browser runs used the warmed server cache. These are lab observations with real records and images. Production traffic, physical iOS and Android, and field p75 were outside the available environment.

## Iteration 1 · Private Drive cache

**Status · PASS for prepared endpoint TTFB.** The application now stores short-lived copies in the private Laravel file cache after media authorization. Concurrent fills use one lock per Drive file. An unavailable cache falls back to Drive. Published, draft, reviewer-only, and avatar requests still go through their authorization checks, and media responses keep `private, no-store`.

| Measurement | Baseline | Follow-up |
| --- | ---: | ---: |
| Median successful Laravel media TTFB | 1,434 ms over 12 reads | 33 ms over eight warm reads, 97.7% lower |
| Warm single-request TTFB range | 1,280–1,642 ms | 23–66 ms |
| Five concurrent gallery requests, last completed | 5,953 ms | 124 ms with four warm Drive files and the existing local 404, 97.9% lower |
| Cold Laravel media TTFB | 1,280–1,642 ms | 1,252–1,541 ms on four first reads |
| Direct Drive time with reused OAuth token | 964–1,194 ms over six real files | Zero Drive requests on a prepared cache hit, verified with HTTP fakes |

Successful loopback transfers finished roughly 1–3 ms after first byte. With throttling, a baseline mobile Explore image took 2.47 seconds to download after its first byte. Browser transfer sizes remained effectively the same in this iteration. The next iteration addressed image payloads.

Files include `MediaStorage.php`, `config/cache.php`, `config/marketplace.php`, `.env.example`, and `ListingsAndUploadsApiTest.php`.

## Iteration 2 · Listing variants

**Status · PASS for sampled image sizes.** Listing cards, storefront previews, and gallery filmstrips request a 512-pixel WebP representation when the Drive original exceeds 80 KB. The detail gallery requests a 1,280-pixel representation for originals above 250 KB, and the first image receives high fetch priority. Fullscreen zoom uses the unchanged original URL. Local and non-marketplace URLs retain their original bytes. The same private photo service generates variants on demand, preserves image aspect ratio, avoids upscaling, and falls back to the original when conversion would grow the payload or fails. Two simultaneous resizes are permitted across the service.

| Eight real listing images | Original | Delivered size |
| --- | ---: | ---: |
| Thumbnail total | 2.42 MB | 218 KB, 91.0% lower |
| Thumbnail range | 6–503 KB | 6–46 KB |
| Detail total | 2.42 MB | 1.11 MB, 54.4% lower |
| Detail range | 6–503 KB | 6–219 KB |
| Warm median endpoint TTFB | 40 ms | 42 ms thumbnail, 37 ms detail |

First generated variants with a warm original took 69–224 ms across the sampled requests. One repeat detail request reached 117 ms. The final mobile Explore sample transferred 83 KB of media on the cold browser visit, down from 951 KB. For the five-photo listing, the same legacy cover 404 occurred twice because the detail image and thumbnail use separate URLs. Successful Drive photos continued to decode. No identical requests were repeated on 17 of 18 final browser visits. The mobile Home cold visit recorded two repeated requests across the rails.

Files include `MediaController.php`, `MediaStorage.php`, `PhotoService.php`, `photo-service/server.mjs`, the React listing card, gallery, fullscreen viewer and storefront previews, `listing-photo-url.ts`, and the Explore browser test.

## Iteration 3 · Hero and layout stability

**Status · PARTIAL for browser performance.** The homepage asks for the 1,280-pixel published Drive hero, reducing that file from 592 KB to 221 KB, or 62.7%. The layout trace attributed up to 0.303 CLS to the footer moving after asynchronous page content arrived. The loading layout now reserves a viewport of space while the route, listing detail, or storefront resolves. The desktop and mobile regression test failed before the fix and passed afterward.

| Cold browser sample | Baseline LCP | Final LCP | Baseline → final CLS |
| --- | ---: | ---: | ---: |
| Desktop home | 3.82 s | 4.20 s | 0.000 → 0.000 |
| Desktop Explore | 9.34 s | 3.78 s | 0.292 → 0.000 |
| Mobile home | 5.60 s | 6.47 s | 0.003 → 0.001 |
| Mobile Explore | 13.16 s | 7.83 s | 0.301 → 0.000 |
| Mobile five-photo listing | 4.99 s | 7.28 s | 0.187 → 0.000 |
| Mobile Drive-only listing | 10.31 s | 7.96 s | 0.187 → 0.000 |
| Mobile storefront | 11.78 s | 7.74 s | 0.303 → 0.000 |

The final repeat mobile Home visit improved from 11.68 s to 9.81 s. The variation in both directions prevents a general LCP claim. The local server sends about 883 KB of main CSS and JavaScript before compression, and the throttled setup exposes that asset cost as well as media cost. A separate two-pair loopback experiment applied gzip to built CSS and JavaScript only. Explore's total asset payload fell from 1.22 MB to 302 KB, and median cold mobile LCP fell from 8.17 s to 5.69 s, or 30.4%. This experiment used the same real marketplace responses through a temporary local proxy. Observed zoom interactions with Event Timing entries took 24–80 ms in the final run. Those samples cover the tested interactions and cannot establish page-wide INP or a field percentile.

Files include `CatalogController.php`, `concept-design.css`, `listing-gallery.tsx`, and the fullscreen gallery browser test.

## Verification and operations

- The full isolated Laravel run passed 79 tests after cache hardening. The final media-focused run passed 22 tests, including a new regression check that a derivative expires with its source download. The suite covers authorization, transient retry, expiry, exact original responses, allowed variants, the five-photo limit, upload validation, avatar replacement, and the cache-only sweep. A live concurrency probe received two optimized responses and one immediate busy response from the photo service. Local photo sanitation and avatar screening health checks passed.
- The frontend build and PWA asset validation passed. The focused Playwright suite passed 27 tests with one mobile-only scenario skipped on desktop. It covered listing cards, Explore refresh, owner dashboards, profile photo preview, gallery layout, fullscreen zoom and navigation. The full Bun suite passed 224 tests with the same legacy-button source-contract failure recorded at baseline.
- Desktop Chrome launched the local site in standalone app mode. Chrome reported zero installability errors, the active service worker contained zero API cache entries, and the offline shell rendered after network access was disabled. The physical Android/iPhone installed PWA check remains open.
- Local and production hosts need the existing authenticated photo service for variant generation. When operating this cache in production, have the existing cron facility run `php artisan schedule:run` every minute so the registered hourly expiry sweep runs. `php artisan marketplace:prune-drive-media-cache` triggers the same cache-only cleanup manually. The cache can be disabled with `DRIVE_MEDIA_CACHE_ENABLED=false`. `php artisan cache:clear drive_media` clears its disposable copies, including after an out-of-band Drive removal. The one-hour lifetime limits server reuse of such a copy before re-fetch, while normal app removals clear the prior cache entries and authorization checks run on every request.

## Iteration 4 · Responsive startup

**Status · PARTIAL for the 2.5-second mobile LCP target.** Before this iteration, a clean Explore visit started downloads for all lazy routes as soon as the browser reported an idle period. The page shell now preloads only the requested Explore, listing detail, or storefront route. Other routes load on navigation. Explore also starts its first results request without the 250 ms filter debounce. The debounce still applies after the first request.

The Nginx template enables gzip for hashed CSS and JavaScript. The benchmark used a loopback proxy to compare compressed and uncompressed responses with the same mobile settings from the earlier iterations. The Windows PHP server has no Nginx runtime, so the deployment template still needs `nginx -t` and header verification on the intended host.

## Iteration 5 · Nonblocking fonts

The compressed startup trace showed the app bundle completing at 1.35 s, the external font request ending without a payload at 3.22 s, and the first listing request starting at 3.66 s. The app now requests the existing Inter and EB Garamond stylesheet at low priority after scheduling its first render. `font-display: optional` lets slow visits keep the fallback typefaces. The regression test holds the stylesheet response and checks that Explore renders before it is released.

| Cold mobile Explore, median of two fresh visits | Before startup work | Final |
| --- | ---: | ---: |
| LCP with uncompressed assets | 8.03 s | 6.78 s |
| LCP with gzip through the local proxy | 5.48 s | 2.81 s |
| Uncompressed build asset payload | 1,216 KB | 930 KB |
| Compressed build asset payload | 302 KB | 213 KB |

The compressed benchmark cut median LCP by 48.7% and remains 0.31 s above target. Both final compressed visits finished at 2.80–2.83 seconds. These are cold-browser lab samples over real local listings with warm server-side media, before production rollout. The final Playwright suite passed 25 tests with one expected skip. The responsive browser check covered widths of 320, 390, 768, and 1,280 pixels. The production asset build and PWA checks also passed.

## Next iteration

Restore the 24 verified legacy originals to the configured local directory once approved, then repeat the real listing and storefront checks. Verify Core Web Vitals on the intended HTTPS host with production asset compression and actual Android and iPhone browsers and their installed PWAs. The staging trace can determine whether the remaining delay comes from serving the app shell, fetching listing results, or painting the first cards. Queue-based pre-generation was deferred pending evidence from that host. The current local queue executes synchronously, and demand-driven variants already removed most transferred bytes without adding a service.
