<?php

namespace App\Services\AI\DTO;

readonly class TryOnResult
{
    public function __construct(
        public string $imageBytes,
        public string $extension,
        public string $mimeType,
        public string $provider,
        public int $latencyMs,
        public array $meta = [],
    ) {}
}
