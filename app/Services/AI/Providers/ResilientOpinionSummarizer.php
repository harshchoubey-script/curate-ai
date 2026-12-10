<?php

namespace App\Services\AI\Providers;

use App\Services\AI\Contracts\OpinionSummarizerInterface;
use App\Services\AI\DTO\SummaryResult;
use Illuminate\Support\Facades\Cache;
use RuntimeException;
use Throwable;

/**
 * Cascades summary generation across available AI providers when billing or quota errors occur.
 */
class ResilientOpinionSummarizer implements OpinionSummarizerInterface
{
    /**
     * @param  array<string, OpinionSummarizerInterface>  $candidates
     */
    public function __construct(
        private readonly array $candidates,
        private readonly int $quotaCooldownSeconds = 300,
    ) {}

    public function summarize(array $messagesPayload, string $scopeType, string $locale = 'en'): SummaryResult
    {
        $errors = [];

        foreach ($this->candidates as $name => $provider) {
            if ($name !== 'mock' && $this->isCoolingDown($name)) {
                continue;
            }

            try {
                return $provider->summarize($messagesPayload, $scopeType, $locale);
            } catch (Throwable $e) {
                $errors[$name] = $e->getMessage();
                report($e);

                if ($name !== 'mock' && $this->shouldCoolDown($e->getMessage())) {
                    Cache::put($this->cooldownKey($name), true, now()->addSeconds($this->quotaCooldownSeconds));
                }
            }
        }

        throw new RuntimeException('All opinion summarizers failed: '.implode(' | ', $errors));
    }

    private function cooldownKey(string $driver): string
    {
        return "curate:ai_cooldown:convo:{$driver}";
    }

    private function isCoolingDown(string $driver): bool
    {
        try {
            return (bool) Cache::get($this->cooldownKey($driver), false);
        } catch (Throwable) {
            return false;
        }
    }

    private function shouldCoolDown(string $message): bool
    {
        $lower = strtolower($message);

        return str_contains($lower, 'credit_balance_exhausted')
            || str_contains($lower, 'insufficient_quota')
            || str_contains($lower, 'resource_exhausted')
            || str_contains($lower, 'exceeded your current quota');
    }
}
