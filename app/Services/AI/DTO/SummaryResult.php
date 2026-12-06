<?php

namespace App\Services\AI\DTO;

readonly class SummaryResult
{
    public function __construct(
        public string $summaryText,
        public array $structuredPayload,
        public string $provider,
    ) {}
}
