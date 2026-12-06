<?php

namespace App\Services\AI\Providers;

use App\Services\AI\Contracts\OpinionSummarizerInterface;
use App\Services\AI\DTO\SummaryResult;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class OpenAiOpinionSummarizer implements OpinionSummarizerInterface
{
    public function __construct(
        private readonly string $apiKey,
        private readonly string $model = 'gpt-4.1-mini',
    ) {}

    public function summarize(array $messagesPayload, string $scopeType, string $locale = 'en'): SummaryResult
    {
        $languageName = $locale === 'hi' ? 'Hindi (natural Devanagari)' : 'English';

        $systemInstruction = implode(' ', [
            'You are Curate AI\'s shopping decision assistant.',
            'Summarize ONLY the provided permitted messages and explicit votes.',
            'Strictly distinguish explicit votes from inferred text/voice sentiment.',
            'Preserve disagreements and dissenting suggestions instead of forcing false consensus.',
            "Write summary_text and all text items in {$languageName}.",
        ]);

        $response = Http::withToken($this->apiKey)
            ->timeout(45)
            ->post('https://api.openai.com/v1/chat/completions', [
                'model' => $this->model,
                'messages' => [
                    ['role' => 'system', 'content' => $systemInstruction],
                    [
                        'role' => 'user',
                        'content' => json_encode([
                            'scope' => $scopeType,
                            'feedback_items' => $messagesPayload,
                        ], JSON_THROW_ON_ERROR),
                    ],
                ],
                'response_format' => [
                    'type' => 'json_schema',
                    'json_schema' => [
                        'name' => 'curate_opinion_summary',
                        'strict' => true,
                        'schema' => [
                            'type' => 'object',
                            'additionalProperties' => false,
                            'properties' => [
                                'summary_text' => ['type' => 'string'],
                                'explicit_votes' => [
                                    'type' => 'object',
                                    'additionalProperties' => false,
                                    'properties' => [
                                        'love' => ['type' => 'integer'],
                                        'like' => ['type' => 'integer'],
                                        'maybe' => ['type' => 'integer'],
                                        'no' => ['type' => 'integer'],
                                    ],
                                    'required' => ['love', 'like', 'maybe', 'no'],
                                ],
                                'inferred_sentiment' => [
                                    'type' => 'object',
                                    'additionalProperties' => false,
                                    'properties' => [
                                        'positive' => ['type' => 'integer'],
                                        'mixed_or_suggestions' => ['type' => 'integer'],
                                        'negative' => ['type' => 'integer'],
                                    ],
                                    'required' => ['positive', 'mixed_or_suggestions', 'negative'],
                                ],
                                'positives' => ['type' => 'array', 'items' => ['type' => 'string']],
                                'concerns_and_disagreements' => ['type' => 'array', 'items' => ['type' => 'string']],
                                'suggested_next_step' => ['type' => 'string'],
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
                ],
            ]);

        if ($response->failed()) {
            throw new RuntimeException('OpenAI summarizer failed: '.$response->body());
        }

        $payload = json_decode((string) $response->json('choices.0.message.content', '{}'), true) ?: [];

        return new SummaryResult(
            summaryText: (string) ($payload['summary_text'] ?? 'Summary generated.'),
            structuredPayload: $payload,
            provider: 'openai',
        );
    }
}
