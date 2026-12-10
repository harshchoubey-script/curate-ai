<?php

namespace App\Services\AI;

use App\Services\AI\Contracts\OpinionSummarizerInterface;
use App\Services\AI\Contracts\SpeechToTextInterface;
use App\Services\AI\Contracts\TryOnProviderInterface;
use App\Services\AI\Providers\FashnTryOnProvider;
use App\Services\AI\Providers\GeminiOpinionSummarizer;
use App\Services\AI\Providers\GeminiSttProvider;
use App\Services\AI\Providers\GeminiTryOnProvider;
use App\Services\AI\Providers\HuggingFaceIdmVtonProvider;
use App\Services\AI\Providers\MockOpinionSummarizer;
use App\Services\AI\Providers\MockSttProvider;
use App\Services\AI\Providers\MockTryOnProvider;
use App\Services\AI\Providers\OpenAiOpinionSummarizer;
use App\Services\AI\Providers\OpenAiSttProvider;
use App\Services\AI\Providers\OpenAiTryOnProvider;
use App\Services\AI\Providers\ResilientOpinionSummarizer;
use App\Services\AI\Providers\ResilientSpeechToText;
use App\Services\AI\Providers\ResilientTryOnProvider;
use App\Services\AI\Providers\SarvamSttProvider;
use RuntimeException;

class AiProviderFactory
{
    public function showroomTryOn(): TryOnProviderInterface
    {
        $driver = config('curate.tryon.showroom_driver') ?: config('curate.tryon.driver', 'auto');
        if (! in_array($driver, ['auto', 'openai', 'gemini', 'fashn', 'hf_idm_vton', 'weshop_vton', 'mock'], true)) {
            throw new RuntimeException('Configure a supported showroom try-on provider.');
        }

        if ($driver === 'mock') {
            $provider = new MockTryOnProvider;
            if (! app()->environment(['local', 'testing']) && ! config('curate.tryon.allow_illustrative_fallback', true)) {
                throw new RuntimeException('A live preview provider must be configured for showrooms.');
            }

            return $provider;
        }

        $provider = $this->tryOn($driver);
        if ($provider instanceof MockTryOnProvider && ! app()->environment(['local', 'testing'])) {
            throw new RuntimeException('A live preview provider must be configured for showrooms.');
        }

        return $provider;
    }

    public function tryOn(?string $driver = null): TryOnProviderInterface
    {
        $driver ??= config('curate.tryon.driver', 'auto');
        if ($driver === 'mock') {
            return new MockTryOnProvider;
        }

        $candidates = $this->buildTryOnCandidates($driver);
        if ($candidates === []) {
            return new MockTryOnProvider;
        }

        $failover = (bool) config('curate.tryon.provider_failover', true);
        if (! $failover) {
            return reset($candidates);
        }

        if (config('curate.tryon.allow_illustrative_fallback', true)) {
            $candidates['mock'] = new MockTryOnProvider;
        }

        return count($candidates) === 1
            ? reset($candidates)
            : new ResilientTryOnProvider($candidates);
    }

    public function speechToText(): SpeechToTextInterface
    {
        $driver = (string) config('curate.stt.driver', 'auto');
        if ($driver === 'mock') {
            return new MockSttProvider;
        }

        $openaiKey = (string) config('curate.stt.openai_api_key');
        $sarvamKey = (string) config('curate.stt.sarvam_api_key');
        $geminiKey = (string) config('curate.stt.gemini_api_key');

        $pool = [];
        if ($openaiKey !== '') {
            $pool['openai'] = new OpenAiSttProvider(
                $openaiKey,
                (string) config('curate.stt.openai_stt_model'),
                (string) config('curate.stt.openai_text_model'),
            );
        }
        if ($sarvamKey !== '') {
            $pool['sarvam'] = new SarvamSttProvider($sarvamKey);
        }
        if ($geminiKey !== '') {
            $pool['gemini'] = new GeminiSttProvider($geminiKey, (string) config('curate.stt.gemini_text_model'));
        }

        $ordered = $this->orderPoolByPreference($pool, $driver);
        if ($ordered === []) {
            return new MockSttProvider;
        }

        if (! (bool) config('curate.tryon.provider_failover', true)) {
            return reset($ordered);
        }

        $ordered['mock'] = new MockSttProvider;

        return new ResilientSpeechToText($ordered);
    }

    public function summarizer(): OpinionSummarizerInterface
    {
        $driver = (string) config('curate.convo.driver', 'auto');
        if ($driver === 'mock') {
            return new MockOpinionSummarizer;
        }

        $openaiKey = (string) config('curate.convo.openai_api_key');
        $geminiKey = (string) config('curate.convo.gemini_api_key');

        $pool = [];
        if ($openaiKey !== '') {
            $pool['openai'] = new OpenAiOpinionSummarizer($openaiKey, (string) config('curate.convo.openai_text_model'));
        }
        if ($geminiKey !== '') {
            $pool['gemini'] = new GeminiOpinionSummarizer($geminiKey, (string) config('curate.convo.gemini_text_model'));
        }

        $ordered = $this->orderPoolByPreference($pool, $driver);
        if ($ordered === []) {
            return new MockOpinionSummarizer;
        }

        if (! (bool) config('curate.tryon.provider_failover', true)) {
            return reset($ordered);
        }

        $ordered['mock'] = new MockOpinionSummarizer;

        return new ResilientOpinionSummarizer($ordered);
    }

    /**
     * @return array<string, TryOnProviderInterface>
     */
    private function buildTryOnCandidates(string $preferredDriver): array
    {
        $openaiKey = (string) config('curate.tryon.openai_api_key');
        $geminiKey = (string) config('curate.tryon.gemini_api_key');
        $fashnKey = (string) config('curate.tryon.fashn_api_key');

        $pool = [];
        if ($openaiKey !== '') {
            $pool['openai'] = new OpenAiTryOnProvider($openaiKey, (string) config('curate.tryon.openai_image_model'));
        }
        if ($fashnKey !== '') {
            $pool['fashn'] = new FashnTryOnProvider($fashnKey, (string) config('curate.tryon.fashn_base_url'));
        }
        if ($geminiKey !== '') {
            $pool['gemini'] = new GeminiTryOnProvider($geminiKey, (string) config('curate.tryon.gemini_image_model'));
        }

        $spaces = trim((string) config('curate.tryon.hf_spaces', ''));
        if ($spaces !== '') {
            $pool['hf_idm_vton'] = new HuggingFaceIdmVtonProvider($spaces, config('curate.tryon.hf_token'));
        }

        $normalized = $preferredDriver === 'weshop_vton' ? 'hf_idm_vton' : $preferredDriver;

        return $this->orderPoolByPreference($pool, $normalized);
    }

    /**
     * @template T
     *
     * @param  array<string, T>  $pool
     * @return array<string, T>
     */
    private function orderPoolByPreference(array $pool, string $preferred): array
    {
        if ($preferred !== 'auto' && isset($pool[$preferred])) {
            $first = [$preferred => $pool[$preferred]];
            unset($pool[$preferred]);

            return $first + $pool;
        }

        return $pool;
    }
}
