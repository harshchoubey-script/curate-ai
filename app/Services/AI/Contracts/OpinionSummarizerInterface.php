<?php

namespace App\Services\AI\Contracts;

use App\Services\AI\DTO\SummaryResult;

interface OpinionSummarizerInterface
{
    /**
     * @param  array<int, array<string, mixed>>  $messagesPayload
     */
    public function summarize(array $messagesPayload, string $scopeType, string $locale = 'en'): SummaryResult;
}
