<?php

namespace App\Services\AI\Providers;

use App\Services\AI\Contracts\TryOnProviderInterface;
use App\Services\AI\DTO\TryOnResult;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class GeminiTryOnProvider implements TryOnProviderInterface
{
    public function __construct(
        private readonly string $apiKey,
        private readonly string $model,
    ) {}

    public function generateLook(
        string $personAbsolutePath,
        string $productAbsolutePath,
        array $options = [],
    ): TryOnResult {
        $startedAt = microtime(true);

        $personMime = mime_content_type($personAbsolutePath) ?: 'image/jpeg';
        $productMime = mime_content_type($productAbsolutePath) ?: 'image/jpeg';
        $category = $options['category'] ?? 'saree';
        $title = $options['title'] ?? 'garment';

        $prompt = $this->buildDrapingPrompt($category, $title);

        $endpoint = sprintf(
            'https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent?key=%s',
            $this->model,
            $this->apiKey,
        );

        $response = Http::timeout(90)->post($endpoint, [
            'contents' => [[
                'parts' => [
                    ['text' => $prompt],
                    [
                        'inline_data' => [
                            'mime_type' => $personMime,
                            'data' => base64_encode((string) file_get_contents($personAbsolutePath)),
                        ],
                    ],
                    [
                        'inline_data' => [
                            'mime_type' => $productMime,
                            'data' => base64_encode((string) file_get_contents($productAbsolutePath)),
                        ],
                    ],
                ],
            ]],
            'generationConfig' => [
                'responseModalities' => ['TEXT', 'IMAGE'],
            ],
        ]);

        if ($response->failed()) {
            throw new RuntimeException('Gemini try-on failed: '.$response->body());
        }

        $parts = $response->json('candidates.0.content.parts', []);
        foreach ($parts as $part) {
            $inline = $part['inlineData'] ?? $part['inline_data'] ?? null;
            if ($inline && ! empty($inline['data'])) {
                $mime = $inline['mimeType'] ?? $inline['mime_type'] ?? 'image/png';
                $ext = str_contains($mime, 'jpeg') || str_contains($mime, 'jpg') ? 'jpg' : 'png';

                return new TryOnResult(
                    imageBytes: base64_decode($inline['data']),
                    extension: $ext,
                    mimeType: $mime,
                    provider: 'gemini',
                    latencyMs: (int) round((microtime(true) - $startedAt) * 1000),
                    meta: ['model' => $this->model, 'category' => $category],
                );
            }
        }

        throw new RuntimeException('Gemini did not return an image part.');
    }

    private function buildDrapingPrompt(string $category, string $title): string
    {
        $garmentGuidance = match ($category) {
            'saree' => 'Drape the saree naturally with crisp waist pleats and the pallu flowing cleanly over the left shoulder, matched with a complementary blouse.',
            'bridal_lehenga' => 'Fit the bridal lehenga skirt, choli, and embroidered dupatta naturally.',
            default => "Fit the {$category} ({$title}) naturally onto the person.",
        };

        return implode(' ', [
            'Create a realistic virtual try-on preview of the person in the first image wearing the exact product shown in the second image.',
            $garmentGuidance,
            'Preserve the person\'s face, skin tone, hair, pose, and body proportions faithfully.',
            'Preserve the exact colour, zari border, motifs, weave, and embroidery of the product without inventing new patterns.',
            'Keep the background clean and natural.',
        ]);
    }
}
