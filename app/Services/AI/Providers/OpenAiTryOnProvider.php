<?php

namespace App\Services\AI\Providers;

use App\Services\AI\Contracts\TryOnProviderInterface;
use App\Services\AI\DTO\TryOnResult;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class OpenAiTryOnProvider implements TryOnProviderInterface
{
    public function __construct(
        private readonly string $apiKey,
        private readonly string $model = 'gpt-image-2.5-sunburst',
    ) {}

    public function generateLook(
        string $personAbsolutePath,
        string $productAbsolutePath,
        array $options = [],
    ): TryOnResult {
        $startedAt = microtime(true);
        $category = (string) ($options['category'] ?? 'auto');
        $title = (string) ($options['title'] ?? 'garment');
        $refinement = trim((string) ($options['refinement_instruction'] ?? ''));

        $request = Http::withToken($this->apiKey)->timeout(120);

        if ($refinement !== '') {
            $request = $request->attach('image[]', (string) file_get_contents($personAbsolutePath), basename($personAbsolutePath));
            $prompt = $this->buildRefinementPrompt($refinement);
        } else {
            $request = $request
                ->attach('image[]', (string) file_get_contents($personAbsolutePath), basename($personAbsolutePath))
                ->attach('image[]', (string) file_get_contents($productAbsolutePath), basename($productAbsolutePath));
            $prompt = $this->buildDrapingPrompt($category, $title);
        }

        $response = $request->post('https://api.openai.com/v1/images/edits', [
            'model' => $this->model,
            'prompt' => $prompt,
            'size' => '1024x1536',
            'n' => '1',
        ]);

        if ($response->failed()) {
            throw new RuntimeException('OpenAI try-on failed: '.$response->body());
        }

        $b64 = $response->json('data.0.b64_json');
        $url = $response->json('data.0.url');

        if (is_string($b64) && $b64 !== '') {
            $bytes = base64_decode($b64);
        } elseif (is_string($url) && $url !== '') {
            $imgRes = Http::timeout(45)->get($url);
            if ($imgRes->failed()) {
                throw new RuntimeException('Failed to download OpenAI try-on image.');
            }
            $bytes = $imgRes->body();
        } else {
            throw new RuntimeException('OpenAI did not return image data.');
        }

        return new TryOnResult(
            imageBytes: $bytes,
            extension: 'png',
            mimeType: 'image/png',
            provider: 'openai',
            latencyMs: (int) round((microtime(true) - $startedAt) * 1000),
            meta: ['model' => $this->model, 'category' => $category],
        );
    }

    private function buildDrapingPrompt(string $category, string $title): string
    {
        $garmentGuidance = match ($category) {
            'saree' => 'Drape the saree naturally with crisp waist pleats and the pallu flowing cleanly over the left shoulder, paired with a matching blouse.',
            'bridal_lehenga' => 'Fit the bridal lehenga skirt, choli, and embroidered dupatta naturally.',
            'auto' => "Inspect the exact garment shown in the second image ({$title}) — whether saree, lehenga, kurta, shirt, blazer, top, or jeans — and dress the person in it naturally.",
            default => "Fit the {$category} ({$title}) shown in the second image naturally onto the person without turning it into another garment type.",
        };

        return implode(' ', [
            'Dress the person in the first image in the exact garment shown in the second image.',
            $garmentGuidance,
            'Strictly keep the first image person\'s exact face, identity, skin tone, hair, pose, and background.',
            'Preserve the exact colour, motifs, print, and pattern of the garment.',
        ]);
    }

    private function buildRefinementPrompt(string $refinement): string
    {
        return implode(' ', [
            'Edit the fashion photo while keeping the person\'s exact face, identity, hair, pose, and background unchanged.',
            "Apply this styling update cleanly: {$refinement}.",
            'Keep the rest of the outfit cohesive and photorealistic.',
        ]);
    }
}
