<?php

namespace App\Services\Privacy;

use finfo;
use Illuminate\Http\Response;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use RuntimeException;

class MediaStorageService
{
    public const ENCRYPTION_MAGIC = 'CENC1';

    private const CIPHER = 'aes-256-gcm';

    private const IV_LENGTH = 12;

    private const TAG_LENGTH = 16;

    public function storePrivateImage(UploadedFile $file, string $directory, string $disk = 'local'): string
    {
        $bytes = (string) file_get_contents($file->getRealPath());
        $ext = strtolower($file->getClientOriginalExtension() ?: $file->guessExtension() ?: 'jpg');
        if (! in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'gif'], true)) {
            $ext = 'jpg';
        }

        if (@getimagesizefromstring($bytes) === false) {
            throw new RuntimeException('Uploaded file is not a valid image.');
        }

        if (in_array($ext, ['jpg', 'jpeg'], true)) {
            $bytes = $this->normalizeJpegOrientationAndStripExif($file->getRealPath(), $bytes);
        }

        $path = trim($directory, '/').'/'.Str::ulid().'.'.$ext;
        $this->putEncryptedBytes($path, $bytes, $disk);

        return $path;
    }

    public function storePrivateAudio(UploadedFile $file, string $directory, string $disk = 'local'): string
    {
        $bytes = (string) file_get_contents($file->getRealPath());
        $ext = strtolower($file->getClientOriginalExtension() ?: $file->guessExtension() ?: 'webm');
        if (! in_array($ext, ['webm', 'ogg', 'mp3', 'wav', 'm4a', 'mp4', 'aac'], true)) {
            $ext = 'webm';
        }
        $path = trim($directory, '/').'/'.Str::ulid().'.'.$ext;
        $this->putEncryptedBytes($path, $bytes, $disk);

        return $path;
    }

    public function isEncryptedPayload(string $bytes): bool
    {
        return str_starts_with($bytes, self::ENCRYPTION_MAGIC);
    }

    public function encryptBytes(string $plainBytes): string
    {
        if ($this->isEncryptedPayload($plainBytes)) {
            return $plainBytes;
        }

        $iv = random_bytes(self::IV_LENGTH);
        $tag = '';
        $ciphertext = openssl_encrypt(
            $plainBytes,
            self::CIPHER,
            $this->deriveMediaKey(),
            OPENSSL_RAW_DATA,
            $iv,
            $tag,
            self::ENCRYPTION_MAGIC,
            self::TAG_LENGTH,
        );

        if ($ciphertext === false || strlen($tag) !== self::TAG_LENGTH) {
            throw new RuntimeException('Unable to encrypt private media payload.');
        }

        return self::ENCRYPTION_MAGIC.$iv.$tag.$ciphertext;
    }

    public function decryptBytes(string $storedBytes): string
    {
        if (! $this->isEncryptedPayload($storedBytes)) {
            return $storedBytes;
        }

        $headerLength = strlen(self::ENCRYPTION_MAGIC) + self::IV_LENGTH + self::TAG_LENGTH;
        if (strlen($storedBytes) < $headerLength) {
            throw new RuntimeException('Corrupted encrypted media header.');
        }

        $magicLen = strlen(self::ENCRYPTION_MAGIC);
        $iv = substr($storedBytes, $magicLen, self::IV_LENGTH);
        $tag = substr($storedBytes, $magicLen + self::IV_LENGTH, self::TAG_LENGTH);
        $ciphertext = substr($storedBytes, $headerLength);

        $plain = openssl_decrypt(
            $ciphertext,
            self::CIPHER,
            $this->deriveMediaKey(),
            OPENSSL_RAW_DATA,
            $iv,
            $tag,
            self::ENCRYPTION_MAGIC,
        );

        if ($plain === false) {
            throw new RuntimeException('Encrypted media authentication failed.');
        }

        return $plain;
    }

    public function putEncryptedBytes(string $path, string $plainBytes, string $disk = 'local'): void
    {
        $stored = Storage::disk($disk)->put($path, $this->encryptBytes($plainBytes));
        if (! $stored) {
            throw new RuntimeException('Unable to persist encrypted media file.');
        }
    }

    public function getDecryptedBytes(string $path, string $disk = 'local'): string
    {
        $stored = Storage::disk($disk)->get($path);
        if ($stored === null) {
            throw new RuntimeException("Stored media file not found: {$path}");
        }

        return $this->decryptBytes($stored);
    }

    public function materializeDecryptedTempFile(string $path, string $disk = 'local', ?string $extHint = null): string
    {
        $bytes = $this->getDecryptedBytes($path, $disk);
        $ext = strtolower($extHint ?: pathinfo($path, PATHINFO_EXTENSION) ?: 'bin');
        $safeExt = preg_replace('/[^a-z0-9]/', '', $ext) ?: 'bin';
        $tempPath = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR).DIRECTORY_SEPARATOR.'curate_dec_'.Str::ulid().'.'.$safeExt;

        if (file_put_contents($tempPath, $bytes, LOCK_EX) === false) {
            throw new RuntimeException('Unable to materialize ephemeral decrypted file.');
        }
        @chmod($tempPath, 0600);

        return $tempPath;
    }

    public function secureDeleteTempFile(?string $tempPath): void
    {
        if (! $tempPath || ! is_file($tempPath)) {
            return;
        }

        $size = (int) @filesize($tempPath);
        if ($size > 0) {
            @file_put_contents($tempPath, str_repeat("\0", min($size, 1048576)));
        }
        @unlink($tempPath);
    }

    /**
     * Decrypt and return a private or catalogue media asset with strict anti-sniffing headers.
     *
     * @param  array<string, string>  $extraHeaders
     */
    public function streamDecryptedResponse(string $path, string $disk = 'local', array $extraHeaders = []): Response
    {
        if (! Storage::disk($disk)->exists($path)) {
            abort(404);
        }

        $bytes = $this->getDecryptedBytes($path, $disk);
        $mime = $this->detectMimeType($path, $bytes);

        $headers = array_merge([
            'Content-Type' => $mime,
            'Content-Length' => (string) strlen($bytes),
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ], $extraHeaders);

        return response($bytes, 200, $headers);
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
            $raw = $this->getDecryptedBytes($p, $disk);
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
        $this->putEncryptedBytes($compositePath, $jpegBytes, $disk);

        return [
            'composite_path' => $compositePath,
            'stored_paths' => $storedPaths,
        ];
    }

    private function deriveMediaKey(): string
    {
        $appKey = (string) config('app.key', '');
        if (str_starts_with($appKey, 'base64:')) {
            $decoded = base64_decode(substr($appKey, 7), true);
            $keyMaterial = $decoded !== false ? $decoded : $appKey;
        } else {
            $keyMaterial = $appKey;
        }

        return hash_hkdf('sha256', $keyMaterial, 32, 'curate-media-aes-256-gcm-v1');
    }

    private function detectMimeType(string $path, string $bytes): string
    {
        $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
        $byExtension = match ($ext) {
            'svg' => 'image/svg+xml',
            'jpg', 'jpeg' => 'image/jpeg',
            'png' => 'image/png',
            'webp' => 'image/webp',
            'gif' => 'image/gif',
            'mp3' => 'audio/mpeg',
            'wav' => 'audio/wav',
            'ogg' => 'audio/ogg',
            'm4a', 'mp4' => 'audio/mp4',
            'webm' => 'audio/webm',
            default => null,
        };

        if ($byExtension !== null) {
            return $byExtension;
        }

        if (class_exists(finfo::class)) {
            $detected = (new finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
            if (is_string($detected) && $detected !== '') {
                return $detected;
            }
        }

        return 'application/octet-stream';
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
            if ($marker === 0xDA) {
                $clean .= substr($bytes, $offset);
                break;
            }

            if ($marker === 0xD9) {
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

            if ($marker !== 0xE1 && $marker !== 0xFE) {
                $clean .= substr($bytes, $offset, 2 + $segmentLen);
            }

            $offset += 2 + $segmentLen;
        }

        return $clean;
    }
}
