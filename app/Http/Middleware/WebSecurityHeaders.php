<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Security headers for the React shell. The API keeps its stricter set in ApiResponseHeaders.
 *
 * The CSP only uses directives that restrict nothing the page loads (framing, base URL, plugins, form
 * targets): the map loads tiles and styles from OpenFreeMap and OpenStreetMap, runs blob: workers and
 * opens Reverb websockets, so a resource allowlist needs a browser check of the map before it is added.
 * OpenStreetMap tiles require a Referer, hence strict-origin-when-cross-origin rather than no-referrer.
 * Keep infrastructure/nginx/security-headers.conf in step for files Nginx serves directly.
 */
class WebSecurityHeaders
{
    public const HEADERS = [
        'Content-Security-Policy' => "frame-ancestors 'self';base-uri 'self';object-src 'none';form-action 'self'",
        'Strict-Transport-Security' => 'max-age=31536000; includeSubDomains',
        'X-Frame-Options' => 'SAMEORIGIN',
        'X-Content-Type-Options' => 'nosniff',
        'Referrer-Policy' => 'strict-origin-when-cross-origin',
        'Permissions-Policy' => 'camera=(), microphone=(), payment=(), usb=()',
        'Cross-Origin-Opener-Policy' => 'same-origin',
        'X-Permitted-Cross-Domain-Policies' => 'none',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);
        foreach (self::HEADERS as $name => $value) {
            $response->headers->set($name, $value, false);
        }

        return $response;
    }
}
