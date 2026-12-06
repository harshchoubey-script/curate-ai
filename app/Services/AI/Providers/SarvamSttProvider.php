<?php

namespace App\Services\AI\Providers;

use App\Services\AI\Contracts\SpeechToTextInterface;
use App\Services\AI\DTO\TranscriptionResult;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class SarvamSttProvider implements SpeechToTextInterface
{
    public function __construct(
        private readonly string $apiKey,
    ) {}

    public function transcribe(string $audioAbsolutePath, array $options = []): TranscriptionResult
    {
        $response = Http::withHeaders([
            'api-subscription-key' => $this->apiKey,
        ])
            ->timeout(45)
            ->attach('file', (string) file_get_contents($audioAbsolutePath), basename($audioAbsolutePath))
            ->post('https://api.sarvam.ai/speech-to-text-translate', [
                'model' => 'saaras:v2',
            ]);

        if ($response->failed()) {
            throw new RuntimeException('Sarvam STT failed: '.$response->body());
        }

        $transcript = (string) ($response->json('transcript') ?? '');
        $language = (string) ($response->json('language_code') ?? 'hi-IN');

        return new TranscriptionResult(
            transcript: $transcript,
            translatedText: $transcript,
            detectedLanguage: $language,
            provider: 'sarvam',
        );
    }
}
