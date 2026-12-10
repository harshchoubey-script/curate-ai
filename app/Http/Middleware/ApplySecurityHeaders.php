<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Applies OWASP-recommended HTTP security headers to every web and API response.
 */
class ApplySecurityHeaders
{
    /**
     * Paths that carry private tokens or customer media and must never leak via Referer or shared caches.
     *
     * @var array<int, string>
     */
    private const SENSITIVE_PATHS = [
        'circle/*',
        'invite/*',
        'g/*',
        'media/*',
        'shared-preview/*',
        'showroom-previews/*',
        's/*/selfie',
        's/*/circle/*',
    ];

    public function handle(Request $request, Closure $next): Response
    {
        /** @var Response $response */
        $response = $next($request);

        $headers = $response->headers;
        $isSensitive = $request->is(...self::SENSITIVE_PATHS);

        $headers->set('X-Content-Type-Options', 'nosniff');
        $headers->set('X-Permitted-Cross-Domain-Policies', 'none');
        $headers->set('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), interest-cohort=()');
        $headers->set('Cross-Origin-Opener-Policy', 'same-origin');

        if (! $headers->has('X-Frame-Options')) {
            $headers->set('X-Frame-Options', 'SAMEORIGIN');
        }

        if (! $headers->has('Content-Security-Policy')) {
            $headers->set('Content-Security-Policy', "base-uri 'self'; frame-ancestors 'self'; object-src 'none'");
        }

        if ($isSensitive) {
            $headers->set('Referrer-Policy', 'no-referrer');
        } elseif (! $headers->has('Referrer-Policy')) {
            $headers->set('Referrer-Policy', 'strict-origin-when-cross-origin');
        }

        if ($request->isSecure()) {
            $headers->set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
        }

        $cacheControl = (string) $headers->get('Cache-Control', '');
        $isPublicAsset = str_contains($cacheControl, 'public');
        if (! $isPublicAsset && ($isSensitive || $request->user() !== null || $request->expectsJson())) {
            $headers->set('Cache-Control', 'private, no-store, max-age=0');
        }

        $headers->remove('X-Powered-By');

        return $response;
    }
}
