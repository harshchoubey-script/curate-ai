<?php

namespace App\Services\AI\Providers;

use App\Services\AI\Contracts\TryOnProviderInterface;
use App\Services\AI\DTO\TryOnResult;
use Illuminate\Support\Facades\Http;
use RuntimeException;

class FashnTryOnProvider implements TryOnProviderInterface
{
    public function __construct(
        private readonly string $apiKey,
        private readonly string $baseUrl = 'https://api.fashn.ai/v1',
    ) {}

    public function generateLook(
        string $personAbsolutePath,
        string $productAbsolutePath,
        array $options = [],
    ): TryOnResult {
        $startedAt = microtime(true);

        $personB64 = 'data:'.(mime_content_type($personAbsolutePath) ?: 'image/jpeg').';base64,'
            .base64_encode((string) file_get_contents($personAbsolutePath));
        $productB64 = 'data:'.(mime_content_type($productAbsolutePath) ?: 'image/jpeg').';base64,'
            .base64_encode((string) file_get_contents($productAbsolutePath));

        $runResponse = Http::withToken($this->apiKey)
            ->timeout(30)
            ->post(rtrim($this->baseUrl, '/').'/run', [
                'model_name' => 'tryon-v1.6',
                'inputs' => [
                    'model_image' => $personB64,
                    'garment_image' => $productB64,
                    'category' => ($options['category'] ?? 'saree') === 'saree' ? 'one-pieces' : 'auto',
                    'output_format' => 'png',
                    'return_base64' => true,
                ],
            ]);

        if ($runResponse->failed()) {
            throw new RuntimeException('FASHN could not accept this preview (HTTP '.$runResponse->status().').');
        }

        $predictionId = $runResponse->json('id');
        if (! $predictionId) {
            throw new RuntimeException('FASHN did not return a prediction id.');
        }

        for ($attempt = 0; $attempt < 30; $attempt++) {
            if ($attempt > 0) {
                usleep(1_500_000);
            }
            $statusResponse = Http::withToken($this->apiKey)
                ->timeout(15)
                ->get(rtrim($this->baseUrl, '/')."/status/{$predictionId}");

            if ($statusResponse->failed()) {
                continue;
            }

            $status = $statusResponse->json('status');
            if ($status === 'completed') {
                $output = $statusResponse->json('output.0');
                $prefix = 'data:image/png;base64,';
                $bytes = is_string($output) && str_starts_with($output, $prefix)
                    ? base64_decode(substr($output, strlen($prefix)), true)
                    : false;
                if ($bytes === false || ! str_starts_with($bytes, "\x89PNG\r\n\x1A\n")) {
                    throw new RuntimeException('FASHN completed without the requested PNG image.');
                }

                return new TryOnResult(
                    imageBytes: $bytes,
                    extension: 'png',
                    mimeType: 'image/png',
                    provider: 'fashn',
                    latencyMs: (int) round((microtime(true) - $startedAt) * 1000),
                    meta: ['prediction_id' => $predictionId],
                );
            }

            if ($status === 'failed') {
                throw new RuntimeException('FASHN was unable to generate this preview.');
            }
        }

        throw new RuntimeException('FASHN prediction timed out.');
    }
}
