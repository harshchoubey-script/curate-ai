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
use App\Services\AI\Providers\SarvamSttProvider;
use RuntimeException;

class AiProviderFactory
{
    public function showroomTryOn(): TryOnProviderInterface
    {
        $driver = config('curate.tryon.showroom_driver') ?: config('curate.tryon.driver', 'auto');
        if (! in_array($driver, ['auto', 'openai', 'gemini', 'fashn', 'mock'], true)) {
            throw new RuntimeException('Configure a supported showroom try-on provider.');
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
        $openaiKey = (string) config('curate.tryon.openai_api_key');
        $geminiKey = (string) config('curate.tryon.gemini_api_key');
        $fashnKey = (string) config('curate.tryon.fashn_api_key');

        return match ($driver) {
            'openai' => $openaiKey !== ''
                ? new OpenAiTryOnProvider($openaiKey, (string) config('curate.tryon.openai_image_model'))
                : new MockTryOnProvider,
            'gemini' => $geminiKey !== ''
                ? new GeminiTryOnProvider($geminiKey, (string) config('curate.tryon.gemini_image_model'))
                : new MockTryOnProvider,
            'fashn' => $fashnKey !== ''
                ? new FashnTryOnProvider($fashnKey, (string) config('curate.tryon.fashn_base_url'))
                : new MockTryOnProvider,
            'hf_idm_vton', 'weshop_vton' => new HuggingFaceIdmVtonProvider(
                (string) config('curate.tryon.hf_spaces'),
                config('curate.tryon.hf_token'),
            ),
            'mock' => new MockTryOnProvider,
            default => $openaiKey !== ''
                ? new OpenAiTryOnProvider($openaiKey, (string) config('curate.tryon.openai_image_model'))
                : ($fashnKey !== ''
                    ? new FashnTryOnProvider($fashnKey, (string) config('curate.tryon.fashn_base_url'))
                    : ($geminiKey !== ''
                        ? new GeminiTryOnProvider($geminiKey, (string) config('curate.tryon.gemini_image_model'))
                        : new MockTryOnProvider)),
        };
    }

    public function speechToText(): SpeechToTextInterface
    {
        $driver = config('curate.stt.driver', 'auto');
        $openaiKey = (string) config('curate.stt.openai_api_key');
        $sarvamKey = (string) config('curate.stt.sarvam_api_key');
        $geminiKey = (string) config('curate.stt.gemini_api_key');

        return match ($driver) {
            'openai' => $openaiKey !== ''
                ? new OpenAiSttProvider(
                    $openaiKey,
                    (string) config('curate.stt.openai_stt_model'),
                    (string) config('curate.stt.openai_text_model'),
                )
                : new MockSttProvider,
            'sarvam' => $sarvamKey !== '' ? new SarvamSttProvider($sarvamKey) : new MockSttProvider,
            'gemini' => $geminiKey !== ''
                ? new GeminiSttProvider($geminiKey, (string) config('curate.stt.gemini_text_model'))
                : new MockSttProvider,
            'mock' => new MockSttProvider,
            default => $openaiKey !== ''
                ? new OpenAiSttProvider(
                    $openaiKey,
                    (string) config('curate.stt.openai_stt_model'),
                    (string) config('curate.stt.openai_text_model'),
                )
                : ($sarvamKey !== ''
                    ? new SarvamSttProvider($sarvamKey)
                    : ($geminiKey !== ''
                        ? new GeminiSttProvider($geminiKey, (string) config('curate.stt.gemini_text_model'))
                        : new MockSttProvider)),
        };
    }

    public function summarizer(): OpinionSummarizerInterface
    {
        $driver = config('curate.convo.driver', 'auto');
        $openaiKey = (string) config('curate.convo.openai_api_key');
        $geminiKey = (string) config('curate.convo.gemini_api_key');

        return match ($driver) {
            'openai' => $openaiKey !== ''
                ? new OpenAiOpinionSummarizer($openaiKey, (string) config('curate.convo.openai_text_model'))
                : new MockOpinionSummarizer,
            'gemini' => $geminiKey !== ''
                ? new GeminiOpinionSummarizer($geminiKey, (string) config('curate.convo.gemini_text_model'))
                : new MockOpinionSummarizer,
            'mock' => new MockOpinionSummarizer,
            default => $openaiKey !== ''
                ? new OpenAiOpinionSummarizer($openaiKey, (string) config('curate.convo.openai_text_model'))
                : ($geminiKey !== ''
                    ? new GeminiOpinionSummarizer($geminiKey, (string) config('curate.convo.gemini_text_model'))
                    : new MockOpinionSummarizer),
        };
    }
}
