<?php

namespace App\Services\AI\Providers;

use App\Services\AI\Contracts\OpinionSummarizerInterface;
use App\Services\AI\DTO\SummaryResult;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class GeminiOpinionSummarizer implements OpinionSummarizerInterface
{
    public function __construct(
        private readonly string $apiKey,
        private readonly string $model,
    ) {}

    public function summarize(array $messagesPayload, string $scopeType, string $locale = 'en'): SummaryResult
    {
        $endpoint = sprintf(
            'https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent?key=%s',
            $this->model,
            $this->apiKey,
        );

        $languageName = $locale === 'hi' ? 'Hindi (simple, natural Devanagari)' : 'English';
        $systemInstruction = implode(' ', [
            'You are Curate AI\'s shopping decision assistant.',
            'Summarize ONLY the provided permitted messages and votes.',
            'Strictly distinguish explicit votes from inferred text/voice sentiment.',
            'Preserve disagreements and dissenting suggestions instead of forcing false consensus.',
            "Write the summary_text and text fields in {$languageName}.",
        ]);

        $response = Http::timeout(45)->post($endpoint, [
            'systemInstruction' => ['parts' => [['text' => $systemInstruction]]],
            'contents' => [[
                'parts' => [[
                    'text' => json_encode([
                        'scope' => $scopeType,
                        'feedback_items' => $messagesPayload,
                    ], JSON_THROW_ON_ERROR),
                ]],
            ]],
            'generationConfig' => [
                'responseMimeType' => 'application/json',
                'responseSchema' => [
                    'type' => 'OBJECT',
                    'properties' => [
                        'summary_text' => ['type' => 'STRING'],
                        'explicit_votes' => [
                            'type' => 'OBJECT',
                            'properties' => [
                                'love' => ['type' => 'INTEGER'],
                                'like' => ['type' => 'INTEGER'],
                                'maybe' => ['type' => 'INTEGER'],
                                'no' => ['type' => 'INTEGER'],
                            ],
                        ],
                        'inferred_sentiment' => [
                            'type' => 'OBJECT',
                            'properties' => [
                                'positive' => ['type' => 'INTEGER'],
                                'mixed_or_suggestions' => ['type' => 'INTEGER'],
                                'negative' => ['type' => 'INTEGER'],
                            ],
                        ],
                        'positives' => ['type' => 'ARRAY', 'items' => ['type' => 'STRING']],
                        'concerns_and_disagreements' => ['type' => 'ARRAY', 'items' => ['type' => 'STRING']],
                        'suggested_next_step' => ['type' => 'STRING'],
                    ],
                    'required' => [
                        'summary_text',
                        'explicit_votes',
                        'inferred_sentiment',
                        'positives',
                        'concerns_and_disagreements',
                        'suggested_next_step',
                    ],
                ],
            ],
        ]);

        if ($response->failed()) {
            throw new RuntimeException('Gemini summarizer failed: '.$response->body());
        }

        $payload = json_decode((string) $response->json('candidates.0.content.parts.0.text', '{}'), true) ?: [];

        return new SummaryResult(
            summaryText: (string) ($payload['summary_text'] ?? 'Summary generated.'),
            structuredPayload: $payload,
            provider: 'gemini',
        );
    }
}
