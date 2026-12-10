<?php

namespace App\Services\AI\Providers;

use App\Services\AI\Contracts\TryOnProviderInterface;
use App\Services\AI\DTO\TryOnResult;
use Illuminate\Support\Facades\Cache;
use RuntimeException;
use Throwable;

/**
 * Tries configured virtual try-on providers in order and skips quota-exhausted providers briefly.
 */
class ResilientTryOnProvider implements TryOnProviderInterface
{
    /**
     * @param  array<string, TryOnProviderInterface>  $candidates
     */
    public function __construct(
        private readonly array $candidates,
        private readonly int $quotaCooldownSeconds = 300,
    ) {}

    public function generateLook(
        string $personAbsolutePath,
        string $productAbsolutePath,
        array $options = [],
    ): TryOnResult {
        $errors = [];

        foreach ($this->candidates as $name => $provider) {
            if ($name !== 'mock' && $this->isCoolingDown($name)) {
                continue;
            }

            try {
                $result = $provider->generateLook($personAbsolutePath, $productAbsolutePath, $options);
                $resultMeta = $result->meta;
                if ($errors !== []) {
                    $resultMeta['fallback_from'] = array_keys($errors);
                }

                return new TryOnResult(
                    imageBytes: $result->imageBytes,
                    extension: $result->extension,
                    mimeType: $result->mimeType,
                    provider: $result->provider,
                    latencyMs: $result->latencyMs,
                    meta: $resultMeta,
                );
            } catch (Throwable $e) {
                $errors[$name] = $e->getMessage();
                report($e);

                if ($name !== 'mock' && $this->shouldCoolDown($e->getMessage())) {
                    Cache::put($this->cooldownKey($name), true, now()->addSeconds($this->quotaCooldownSeconds));
                }
            }
        }

        throw new RuntimeException(
            $errors !== []
                ? 'All virtual try-on providers failed: '.implode(' | ', array_map(
                    fn (string $k, string $v): string => "{$k}: ".substr($v, 0, 160),
                    array_keys($errors),
                    $errors,
                ))
                : 'No virtual try-on provider available.',
        );
    }

    private function cooldownKey(string $driver): string
    {
        return "curate:ai_cooldown:tryon:{$driver}";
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
            || str_contains($lower, 'exceeded your current quota')
            || str_contains($lower, 'zerogpu quota')
            || str_contains($lower, 'limit: 0');
    }
}
