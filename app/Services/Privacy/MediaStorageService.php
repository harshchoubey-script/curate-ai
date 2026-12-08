<?php

namespace App\Services\Privacy;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class MediaStorageService
{
    public function storePrivateImage(UploadedFile $file, string $directory, string $disk = 'local'): string
    {
        $bytes = (string) file_get_contents($file->getRealPath());
        $ext = strtolower($file->getClientOriginalExtension() ?: $file->guessExtension() ?: 'jpg');

        if (in_array($ext, ['jpg', 'jpeg'], true)) {
            $bytes = $this->normalizeJpegOrientationAndStripExif($file->getRealPath(), $bytes);
        }

        $path = trim($directory, '/').'/'.Str::ulid().'.'.$ext;
        Storage::disk($disk)->put($path, $bytes);

        return $path;
    }

    public function storePrivateAudio(UploadedFile $file, string $directory, string $disk = 'local'): string
    {
        $ext = strtolower($file->getClientOriginalExtension() ?: $file->guessExtension() ?: 'webm');
        $path = trim($directory, '/').'/'.Str::ulid().'.'.$ext;
        Storage::disk($disk)->putFileAs(
            dirname($path),
            $file,
            basename($path),
        );

        return $path;
    }

    public function deleteIfPresent(?string $path, string $disk = 'local'): void
    {
        if ($path && Storage::disk($disk)->exists($path)) {
            Storage::disk($disk)->delete($path);
        }
    }

    /**
     * Store 1–3 garment angle photos (e.g. Saree Front + Blouse Piece + Pallu, or 3-Piece Suit Vest + Full Coat + Detail)
     * and build a single multi-panel composite reference image so AI Try-On sees all components accurately.
     *
     * @param  array<int, UploadedFile>  $files
     * @return array{composite_path: string, stored_paths: array<int, string>}
     */
    public function buildCompositeGarmentSheet(array $files, string $directory, string $disk = 'local'): array
    {
        $storedPaths = [];
        foreach (array_slice($files, 0, 3) as $file) {
            $storedPaths[] = $this->storePrivateImage($file, $directory, $disk);
        }

        if (count($storedPaths) <= 1 || ! function_exists('imagecreatetruecolor')) {
            return [
                'composite_path' => $storedPaths[0],
                'stored_paths' => $storedPaths,
            ];
        }

        $images = [];
        foreach ($storedPaths as $p) {
            $raw = (string) Storage::disk($disk)->get($p);
            $im = @imagecreatefromstring($raw);
            if ($im !== false) {
                $images[] = $im;
            }
        }

        if (count($images) <= 1) {
            foreach ($images as $im) {
                imagedestroy($im);
            }

            return [
                'composite_path' => $storedPaths[0],
                'stored_paths' => $storedPaths,
            ];
        }

        $canvasW = 1080;
        $canvasH = 1350;
        $canvas = imagecreatetruecolor($canvasW, $canvasH);
        $bg = imagecolorallocate($canvas, 250, 247, 242);
        imagefill($canvas, 0, 0, $bg);

        $copyFit = function ($src, int $dstX, int $dstY, int $boxW, int $boxH) use ($canvas): void {
            $sw = max(1, imagesx($src));
            $sh = max(1, imagesy($src));
            $scale = min($boxW / $sw, $boxH / $sh);
            $dw = max(1, (int) round($sw * $scale));
            $dh = max(1, (int) round($sh * $scale));
            $ox = $dstX + (int) floor(($boxW - $dw) / 2);
            $oy = $dstY + (int) floor(($boxH - $dh) / 2);
            imagecopyresampled($canvas, $src, $ox, $oy, 0, 0, $dw, $dh, $sw, $sh);
        };

        if (count($images) === 2) {
            $copyFit($images[0], 20, 20, 620, 1310);
            $copyFit($images[1], 660, 20, 400, 1310);
        } else {
            // 3 views of SAME complex garment: Primary Front (left 60%), Blouse/Vest (top-right), Pallu/Detail (bottom-right)
            $copyFit($images[0], 20, 20, 630, 1310);
            $copyFit($images[1], 670, 20, 390, 645);
            $copyFit($images[2], 670, 685, 390, 645);
        }

        ob_start();
        imagejpeg($canvas, null, 90);
        $jpegBytes = (string) ob_get_clean();
        imagedestroy($canvas);
        foreach ($images as $im) {
            imagedestroy($im);
        }

        if ($jpegBytes === '') {
            return [
                'composite_path' => $storedPaths[0],
                'stored_paths' => $storedPaths,
            ];
        }

        $compositePath = trim($directory, '/').'/composite-'.Str::ulid().'.jpg';
        Storage::disk($disk)->put($compositePath, $jpegBytes);

        return [
            'composite_path' => $compositePath,
            'stored_paths' => $storedPaths,
        ];
    }

    private function normalizeJpegOrientationAndStripExif(string $realPath, string $bytes): string
    {
        if (function_exists('exif_read_data') && function_exists('imagecreatefromstring')) {
            $exif = @exif_read_data($realPath);
            $orientation = (int) ($exif['Orientation'] ?? 1);
            $image = @imagecreatefromstring($bytes);

            if ($image !== false) {
                $rotated = match ($orientation) {
                    3 => imagerotate($image, 180, 0),
                    6 => imagerotate($image, -90, 0),
                    8 => imagerotate($image, 90, 0),
                    default => $image,
                };

                if ($rotated !== false) {
                    ob_start();
                    imagejpeg($rotated, null, 92);
                    $reencoded = ob_get_clean();
                    if ($rotated !== $image) {
                        imagedestroy($rotated);
                    }
                    imagedestroy($image);

                    if (is_string($reencoded) && $reencoded !== '') {
                        return $reencoded;
                    }
                } else {
                    imagedestroy($image);
                }
            }
        }

        return $this->stripJpegExif($bytes);
    }

    /**
     * Strip APP1..APP15 metadata segments (including EXIF GPS/device info) from JPEG bytes.
     */
    private function stripJpegExif(string $bytes): string
    {
        if (strlen($bytes) < 4 || substr($bytes, 0, 2) !== "\xFF\xD8") {
            return $bytes;
        }

        $clean = "\xFF\xD8";
        $len = strlen($bytes);
        $offset = 2;

        while ($offset < $len - 1) {
            if ($bytes[$offset] !== "\xFF") {
                $clean .= substr($bytes, $offset);
                break;
            }

            $marker = ord($bytes[$offset + 1]);
            if ($marker === 0xDA) { // Start of Scan: copy remainder intact
                $clean .= substr($bytes, $offset);
                break;
            }

            if ($marker === 0xD9) { // EOI
                $clean .= "\xFF\xD9";
                break;
            }

            if ($offset + 3 >= $len) {
                break;
            }

            $segmentLen = unpack('n', substr($bytes, $offset + 2, 2))[1];
            if ($segmentLen < 2 || $offset + 2 + $segmentLen > $len) {
                $clean .= substr($bytes, $offset);
                break;
            }

            // Drop APP1 (EXIF/XMP) and COM (0xFE) comments; retain APP0 (JFIF) and image frames
            if ($marker !== 0xE1 && $marker !== 0xFE) {
                $clean .= substr($bytes, $offset, 2 + $segmentLen);
            }

            $offset += 2 + $segmentLen;
        }

        return $clean;
    }
}
