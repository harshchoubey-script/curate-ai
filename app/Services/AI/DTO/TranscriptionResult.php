<?php

namespace App\Services\AI\DTO;

readonly class TranscriptionResult
{
    public function __construct(
        public string $transcript,
        public ?string $translatedText,
        public string $detectedLanguage,
        public string $provider,
    ) {}
}
