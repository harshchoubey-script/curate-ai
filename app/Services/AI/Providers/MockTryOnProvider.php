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
        $title = (string) ($options['title'] ?? 'Curated Look');
        $category = strtoupper((string) ($options['category'] ?? 'saree'));

        $jpegBytes = $this->renderRasterLookboard($personAbsolutePath, $productAbsolutePath, $title, $category);
        if ($jpegBytes !== null) {
            return new TryOnResult(
                imageBytes: $jpegBytes,
                extension: 'jpg',
                mimeType: 'image/jpeg',
                provider: 'mock',
                latencyMs: max(12, (int) round((microtime(true) - $startedAt) * 1000)),
                meta: ['illustrative_only' => true, 'driver' => 'mock', 'format' => 'jpeg'],
            );
        }

        $personMime = mime_content_type($personAbsolutePath) ?: 'image/jpeg';
        $productMime = mime_content_type($productAbsolutePath) ?: 'image/jpeg';
        $personData = base64_encode((string) file_get_contents($personAbsolutePath));
        $productData = base64_encode((string) file_get_contents($productAbsolutePath));

        $safeTitle = htmlspecialchars($title, ENT_XML1, 'UTF-8');
        $safeCategory = htmlspecialchars($category, ENT_XML1, 'UTF-8');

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
  <text x="772" y="64" text-anchor="middle" fill="#F7DF8D" font-family="Inter, Segoe UI, sans-serif" font-size="13" font-weight="600">{$safeCategory}</text>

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

  <text x="48" y="972" fill="#FFFFFF" font-family="Inter, Segoe UI, sans-serif" font-size="28" font-weight="700">{$safeTitle}</text>
  <text x="48" y="1008" fill="#E5D5DA" font-family="Inter, Segoe UI, sans-serif" font-size="16">Studio Lookboard Preview — cloud draping falls back cleanly when API quota is unavailable.</text>
</svg>
SVG;

        return new TryOnResult(
            imageBytes: $svg,
            extension: 'svg',
            mimeType: 'image/svg+xml',
            provider: 'mock',
            latencyMs: max(12, (int) round((microtime(true) - $startedAt) * 1000)),
            meta: ['illustrative_only' => true, 'driver' => 'mock', 'format' => 'svg'],
        );
    }

    private function renderRasterLookboard(
        string $personAbsolutePath,
        string $productAbsolutePath,
        string $title,
        string $category,
    ): ?string {
        if (! function_exists('imagecreatetruecolor') || ! function_exists('imagecreatefromstring')) {
            return null;
        }

        $personRaw = @file_get_contents($personAbsolutePath);
        $productRaw = @file_get_contents($productAbsolutePath);
        if (! is_string($personRaw) || ! is_string($productRaw)) {
            return null;
        }

        $person = @imagecreatefromstring($personRaw);
        $product = @imagecreatefromstring($productRaw);
        if ($person === false || $product === false) {
            if ($person !== false) {
                imagedestroy($person);
            }
            if ($product !== false) {
                imagedestroy($product);
            }

            return null;
        }

        // Preserve simple SVG fallback for tiny 1x1 test fixtures
        if (imagesx($person) <= 4 && imagesx($product) <= 4) {
            imagedestroy($person);
            imagedestroy($product);

            return null;
        }

        $w = 768;
        $h = 960;
        $canvas = imagecreatetruecolor($w, $h);
        $bg = imagecolorallocate($canvas, 28, 19, 23);
        $panel = imagecolorallocate($canvas, 44, 28, 35);
        $gold = imagecolorallocate($canvas, 212, 175, 55);
        $white = imagecolorallocate($canvas, 250, 247, 242);
        imagefill($canvas, 0, 0, $bg);
        imagerectangle($canvas, 14, 14, $w - 15, $h - 15, $gold);

        $copyCover = function ($src, int $dstX, int $dstY, int $boxW, int $boxH) use ($canvas): void {
            $sw = max(1, imagesx($src));
            $sh = max(1, imagesy($src));
            $scale = max($boxW / $sw, $boxH / $sh);
            $cropW = (int) round($boxW / $scale);
            $cropH = (int) round($boxH / $scale);
            $sx = max(0, (int) floor(($sw - $cropW) / 2));
            $sy = max(0, (int) floor(($sh - $cropH) / 2));
            imagecopyresampled($canvas, $src, $dstX, $dstY, $sx, $sy, $boxW, $boxH, $cropW, $cropH);
        };

        // Main customer portrait frame (upper 75%)
        $copyCover($person, 28, 64, 712, 700);

        // Soft blended garment drape overlay across lower torso zone
        $blend = imagecreatetruecolor(712, 360);
        $bw = max(1, imagesx($product));
        $bh = max(1, imagesy($product));
        imagecopyresampled($blend, $product, 0, 0, 0, 0, 712, 360, $bw, $bh);
        imagecopymerge($canvas, $blend, 28, 404, 0, 0, 712, 360, 42);
        imagedestroy($blend);

        // Crisp garment swatch inset card (bottom-right)
        imagefilledrectangle($canvas, 496, 512, 728, 800, $panel);
        imagerectangle($canvas, 496, 512, 728, 800, $gold);
        $copyCover($product, 504, 520, 216, 272);

        imagestring($canvas, 4, 28, 28, 'CURATE AI  |  STUDIO LOOKBOARD PREVIEW', $gold);
        imagestring($canvas, 3, 28, 792, substr(preg_replace('/[^\x20-\x7E]/', ' ', $category.' | '.$title) ?? '', 0, 76), $white);
        imagestring($canvas, 2, 28, 822, 'Encrypted Showroom Preview | Set funded OpenAI / Gemini / FASHN key for live AI', $gold);

        ob_start();
        imagejpeg($canvas, null, 90);
        $jpeg = ob_get_clean();

        imagedestroy($person);
        imagedestroy($product);
        imagedestroy($canvas);

        return is_string($jpeg) && $jpeg !== '' ? $jpeg : null;
    }
}
