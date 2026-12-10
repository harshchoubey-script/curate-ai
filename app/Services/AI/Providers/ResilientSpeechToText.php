<?php

namespace App\Services\AI\Providers;

use App\Services\AI\Contracts\SpeechToTextInterface;
use App\Services\AI\DTO\TranscriptionResult;
use Illuminate\Support\Facades\Cache;
use RuntimeException;
use Throwable;

/**
 * Cascades voice note transcription across available STT providers before falling back cleanly.
 */
class ResilientSpeechToText implements SpeechToTextInterface
{
    /**
     * @param  array<string, SpeechToTextInterface>  $candidates
     */
    public function __construct(
        private readonly array $candidates,
        private readonly int $quotaCooldownSeconds = 300,
    ) {}

    public function transcribe(string $audioAbsolutePath, array $options = []): TranscriptionResult
    {
        $errors = [];

        foreach ($this->candidates as $name => $provider) {
            if ($name !== 'mock' && $this->isCoolingDown($name)) {
                continue;
            }

            try {
                return $provider->transcribe($audioAbsolutePath, $options);
            } catch (Throwable $e) {
                $errors[$name] = $e->getMessage();
                report($e);

                if ($name !== 'mock' && $this->shouldCoolDown($e->getMessage())) {
                    Cache::put($this->cooldownKey($name), true, now()->addSeconds($this->quotaCooldownSeconds));
                }
            }
        }

        throw new RuntimeException('All speech-to-text providers failed: '.implode(' | ', $errors));
    }

    private function cooldownKey(string $driver): string
    {
        return "curate:ai_cooldown:stt:{$driver}";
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
