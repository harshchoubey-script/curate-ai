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
