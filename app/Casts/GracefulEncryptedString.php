<?php

namespace App\Casts;

use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Crypt;

/**
 * Encrypts sensitive chat messages, transcripts, AI summaries, and customer PII at rest
 * using Laravel's authenticated AES-256 encrypter while gracefully supporting legacy plaintext rows.
 *
 * @implements CastsAttributes<?string, ?string>
 */
class GracefulEncryptedString implements CastsAttributes
{
    public const PREFIX = 'ENC1:';

    /**
     * Decrypt the stored attribute value when reading from the database.
     *
     * @param  array<string, mixed>  $attributes
     */
    public function get(Model $model, string $key, mixed $value, array $attributes): ?string
    {
        if ($value === null) {
            return null;
        }

        $stringValue = (string) $value;
        if ($stringValue === '') {
            return '';
        }

        if (! str_starts_with($stringValue, self::PREFIX)) {
            return $stringValue;
        }

        try {
            return Crypt::decryptString(substr($stringValue, strlen(self::PREFIX)));
        } catch (DecryptException) {
            return '[Encrypted content unavailable]';
        }
    }

    /**
     * Encrypt the attribute value with AES-256 + HMAC before persisting to the database.
     *
     * @param  array<string, mixed>  $attributes
     */
    public function set(Model $model, string $key, mixed $value, array $attributes): ?string
    {
        if ($value === null) {
            return null;
        }

        $stringValue = (string) $value;
        if ($stringValue === '') {
            return '';
        }

        if (str_starts_with($stringValue, self::PREFIX)) {
            return $stringValue;
        }

        return self::PREFIX.Crypt::encryptString($stringValue);
    }
}
