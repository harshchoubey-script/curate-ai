<?php

namespace App\Services\AI\Providers;

use App\Services\AI\Contracts\TryOnProviderInterface;
use App\Services\AI\DTO\TryOnResult;

class MockTryOnProvider implements TryOnProviderInterface
{
    public function generateLook(
        string $personAbsolutePath,
        string $productAbsolutePath,
        array $options = [],
    ): TryOnResult {
        $startedAt = microtime(true);

        $personMime = mime_content_type($personAbsolutePath) ?: 'image/jpeg';
        $productMime = mime_content_type($productAbsolutePath) ?: 'image/jpeg';
        $personData = base64_encode((string) file_get_contents($personAbsolutePath));
        $productData = base64_encode((string) file_get_contents($productAbsolutePath));

        $title = htmlspecialchars((string) ($options['title'] ?? 'Curated Look'), ENT_XML1, 'UTF-8');
        $category = htmlspecialchars(strtoupper((string) ($options['category'] ?? 'saree')), ENT_XML1, 'UTF-8');

        $svg = <<<SVG
<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1120" viewBox="0 0 900 1120">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1E1418"/>
      <stop offset="55%" stop-color="#311B24"/>
      <stop offset="100%" stop-color="#140D10"/>
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#D4AF37"/>
      <stop offset="50%" stop-color="#F7DF8D"/>
      <stop offset="100%" stop-color="#C89B2B"/>
    </linearGradient>
    <clipPath id="mainClip">
      <rect x="44" y="96" width="812" height="820" rx="28"/>
    </clipPath>
    <clipPath id="insetClip">
      <rect x="602" y="646" width="224" height="240" rx="20"/>
    </clipPath>
  </defs>
  <rect width="900" height="1120" fill="url(#bg)"/>
  <rect x="24" y="24" width="852" height="1072" rx="34" fill="none" stroke="url(#gold)" stroke-opacity="0.35" stroke-width="2"/>

  <text x="48" y="68" fill="#F7DF8D" font-family="Inter, Segoe UI, sans-serif" font-size="18" font-weight="700" letter-spacing="3">CURATE AI • VIRTUAL TRY-ON PREVIEW</text>
  <rect x="688" y="42" width="168" height="34" rx="17" fill="#D4AF37" fill-opacity="0.16" stroke="#D4AF37" stroke-opacity="0.5"/>
  <text x="772" y="64" text-anchor="middle" fill="#F7DF8D" font-family="Inter, Segoe UI, sans-serif" font-size="13" font-weight="600">{$category}</text>

  <g clip-path="url(#mainClip)">
    <image href="data:{$personMime};base64,{$personData}" x="44" y="96" width="812" height="820" preserveAspectRatio="xMidYMid slice"/>
    <image href="data:{$productMime};base64,{$productData}" x="44" y="410" width="812" height="506" preserveAspectRatio="xMidYMid slice" opacity="0.46"/>
    <rect x="44" y="96" width="812" height="820" fill="url(#bg)" opacity="0.12"/>
  </g>

  <rect x="598" y="642" width="232" height="248" rx="22" fill="#160E12" stroke="url(#gold)" stroke-width="2.5"/>
  <g clip-path="url(#insetClip)">
    <image href="data:{$productMime};base64,{$productData}" x="602" y="646" width="224" height="240" preserveAspectRatio="xMidYMid slice"/>
  </g>
  <rect x="614" y="846" width="200" height="28" rx="14" fill="#140D10" fill-opacity="0.86"/>
  <text x="714" y="865" text-anchor="middle" fill="#F7DF8D" font-family="Inter, Segoe UI, sans-serif" font-size="12" font-weight="600">SOURCE GARMENT</text>

  <text x="48" y="972" fill="#FFFFFF" font-family="Inter, Segoe UI, sans-serif" font-size="28" font-weight="700">{$title}</text>
  <text x="48" y="1008" fill="#E5D5DA" font-family="Inter, Segoe UI, sans-serif" font-size="16">Illustrative preview (Demo Driver) — set GEMINI_API_KEY or FASHN_API_KEY in .env for live AI draping.</text>
  <text x="48" y="1044" fill="#C9A8B2" font-family="Inter, Segoe UI, sans-serif" font-size="14">Fit, fabric drape, and exact shade may vary in person.</text>
</svg>
SVG;

        return new TryOnResult(
            imageBytes: $svg,
            extension: 'svg',
            mimeType: 'image/svg+xml',
            provider: 'mock',
            latencyMs: max(12, (int) round((microtime(true) - $startedAt) * 1000)),
            meta: ['illustrative_only' => true, 'driver' => 'mock'],
        );
    }
}
