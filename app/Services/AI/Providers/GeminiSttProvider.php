<?php

namespace App\Services\AI\Providers;

use App\Services\AI\Contracts\SpeechToTextInterface;
use App\Services\AI\DTO\TranscriptionResult;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class GeminiSttProvider implements SpeechToTextInterface
{
    public function __construct(
        private readonly string $apiKey,
        private readonly string $model,
    ) {}

    public function transcribe(string $audioAbsolutePath, array $options = []): TranscriptionResult
    {
        $mime = mime_content_type($audioAbsolutePath) ?: 'audio/webm';
        $endpoint = sprintf(
            'https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent?key=%s',
            $this->model,
            $this->apiKey,
        );

        $response = Http::timeout(45)->post($endpoint, [
            'contents' => [[
                'parts' => [
                    ['text' => 'Transcribe this Indian family shopping voice note accurately. Support Hindi, English, and Hinglish code-mixing. Return JSON with transcript, translated_text (English), and detected_language (en|hi|hinglish).'],
                    [
                        'inline_data' => [
                            'mime_type' => $mime,
                            'data' => base64_encode((string) file_get_contents($audioAbsolutePath)),
                        ],
                    ],
                ],
            ]],
            'generationConfig' => [
                'responseMimeType' => 'application/json',
                'responseSchema' => [
                    'type' => 'OBJECT',
                    'properties' => [
                        'transcript' => ['type' => 'STRING'],
                        'translated_text' => ['type' => 'STRING'],
                        'detected_language' => ['type' => 'STRING'],
                    ],
                    'required' => ['transcript', 'translated_text', 'detected_language'],
                ],
            ],
        ]);

        if ($response->failed()) {
            throw new RuntimeException('Gemini STT failed: '.$response->body());
        }

        $json = json_decode((string) $response->json('candidates.0.content.parts.0.text', '{}'), true) ?: [];

        return new TranscriptionResult(
            transcript: (string) ($json['transcript'] ?? ''),
            translatedText: $json['translated_text'] ?? null,
            detectedLanguage: (string) ($json['detected_language'] ?? 'hinglish'),
            provider: 'gemini',
        );
    }
}
