<?php

namespace App\Services\AI;

use App\Models\Look;
use Illuminate\Support\Facades\Http;

class StylistAdviceService
{
    /**
     * Ultra-concise, strictly positive, low-token styling guidance for a look.
     */
    public function advise(Look $look, string $question): string
    {
        $cleanQuestion = trim(preg_replace('/\s+/', ' ', $question) ?? '');
        if ($cleanQuestion === '') {
            return 'Classic gold studs, neutral heels, and a sleek clutch pair effortlessly.';
        }

        $openaiKey = (string) config('curate.convo.openai_api_key');
        if ($openaiKey !== '' && config('curate.convo.driver', 'auto') !== 'mock') {
            return $this->askOpenAi($openaiKey, $look, $cleanQuestion);
        }

        $geminiKey = (string) config('curate.convo.gemini_api_key');
        if ($geminiKey !== '' && config('curate.convo.driver', 'auto') !== 'mock') {
            return $this->askGemini($geminiKey, $look, $cleanQuestion);
        }

        return $this->mockAdvice($look, $cleanQuestion);
    }

    private function askOpenAi(string $apiKey, Look $look, string $question): string
    {
        $system = 'Fashion stylist only. Be strictly positive, uplifting, never negative or critical. '
            .'Answer in at most 20 words with concise pairing items only—no intro, no fluff. '
            .'If question is unrelated to clothing/styling, reply: "Ask about pairings, colours, or accessories for this look."';

        $user = sprintf(
            'Look:%s(%s)%s. Q:%s',
            $look->title,
            $look->category,
            $look->notes ? ' '.$look->notes : '',
            $question,
        );

        $res = Http::withToken($apiKey)
            ->timeout(20)
            ->post('https://api.openai.com/v1/chat/completions', [
                'model' => (string) config('curate.convo.openai_text_model', 'gpt-4.1-mini'),
                'max_tokens' => 60,
                'temperature' => 0.4,
                'messages' => [
                    ['role' => 'system', 'content' => $system],
                    ['role' => 'user', 'content' => $user],
                ],
            ]);

        if ($res->successful()) {
            $text = trim((string) $res->json('choices.0.message.content', ''));
            if ($text !== '') {
                return $text;
            }
        }

        return $this->mockAdvice($look, $question);
    }

    private function askGemini(string $apiKey, Look $look, string $question): string
    {
        $model = (string) config('curate.convo.gemini_text_model', 'gemini-3.5-flash-lite');
        $endpoint = "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent?key={$apiKey}";

        $res = Http::timeout(20)->post($endpoint, [
            'systemInstruction' => [
                'parts' => [[
                    'text' => 'Fashion stylist only. Strictly positive, never negative. Reply in <=20 words with concise pairings only. Off-topic: "Ask about pairings, colours, or accessories for this look."',
                ]],
            ],
            'contents' => [[
                'parts' => [['text' => "Look: {$look->title} ({$look->category}). Q: {$question}"]],
            ]],
            'generationConfig' => ['maxOutputTokens' => 60, 'temperature' => 0.4],
        ]);

        if ($res->successful()) {
            $text = trim((string) $res->json('candidates.0.content.parts.0.text', ''));
            if ($text !== '') {
                return $text;
            }
        }

        return $this->mockAdvice($look, $question);
    }

    private function mockAdvice(Look $look, string $question): string
    {
        $lower = strtolower($question);
        if (str_contains($lower, 'jean') || str_contains($lower, 'bottom') || str_contains($lower, 'pant')) {
            return 'High-rise dark indigo jeans or tailored cream trousers with minimal heels elevate this effortlessly.';
        }

        return match ($look->category) {
            'saree', 'bridal_lehenga' => 'Antique gold jhumkas, stacked bangles, embroidered potli bag, and warm metallic block heels.',
            default => 'Clean white sneakers or tan loafers, minimalist watch, and structured crossbody bag.',
        };
    }
}
