<?php

namespace App\Services\AI\Providers;

use App\Services\AI\Contracts\SpeechToTextInterface;
use App\Services\AI\DTO\TranscriptionResult;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class OpenAiSttProvider implements SpeechToTextInterface
{
    public function __construct(
        private readonly string $apiKey,
        private readonly string $sttModel = 'gpt-4o-mini-transcribe',
        private readonly string $textModel = 'gpt-4.1-mini',
    ) {}

    public function transcribe(string $audioAbsolutePath, array $options = []): TranscriptionResult
    {
        $response = Http::withToken($this->apiKey)
            ->timeout(60)
            ->attach('file', (string) file_get_contents($audioAbsolutePath), basename($audioAbsolutePath))
            ->post('https://api.openai.com/v1/audio/transcriptions', [
                'model' => $this->sttModel,
                'prompt' => 'Indian family shopping voice note in Hindi, English, or Hinglish code-mixing about sarees, shirts, outfits, colour, and wedding suitability.',
            ]);

        if ($response->failed()) {
            throw new RuntimeException('OpenAI transcription failed: '.$response->body());
        }

        $transcript = trim((string) ($response->json('text') ?? ''));
        $translated = $transcript;
        $language = 'hinglish';

        if ($transcript !== '') {
            $translateRes = Http::withToken($this->apiKey)
                ->timeout(30)
                ->post('https://api.openai.com/v1/chat/completions', [
                    'model' => $this->textModel,
                    'response_format' => ['type' => 'json_object'],
                    'messages' => [
                        [
                            'role' => 'system',
                            'content' => 'Return JSON with keys detected_language (en|hi|hinglish) and english_translation (concise accurate English translation of the voice note).',
                        ],
                        [
                            'role' => 'user',
                            'content' => $transcript,
                        ],
                    ],
                ]);

            if ($translateRes->successful()) {
                $parsed = json_decode((string) $translateRes->json('choices.0.message.content', '{}'), true);
                if (is_array($parsed)) {
                    $translated = (string) ($parsed['english_translation'] ?? $transcript);
                    $language = (string) ($parsed['detected_language'] ?? 'hinglish');
                }
            }
        }

        return new TranscriptionResult(
            transcript: $transcript,
            translatedText: $translated,
            detectedLanguage: $language,
            provider: 'openai',
        );
    }
}
