<?php

namespace App\Services\AI\Providers;

use App\Services\AI\Contracts\TryOnProviderInterface;
use App\Services\AI\DTO\TryOnResult;
use Illuminate\Support\Facades\Process;
use RuntimeException;

class HuggingFaceIdmVtonProvider implements TryOnProviderInterface
{
    public function __construct(
        private readonly string $spaces = 'WeShopAI/WeShopAI-Virtual-Try-On,yisol/IDM-VTON,Nymbo/Virtual-Try-On',
        private readonly ?string $hfToken = null,
    ) {}

    public function generateLook(
        string $personAbsolutePath,
        string $productAbsolutePath,
        array $options = [],
    ): TryOnResult {
        $startedAt = microtime(true);
        $category = (string) ($options['category'] ?? 'garment');
        $title = (string) ($options['title'] ?? 'garment');
        $garmentDesc = trim("{$category} {$title}") ?: 'shirt or ethnic garment';

        $tempOutput = sys_get_temp_dir().'/curate_vton_'.uniqid('', true).'.png';
        $scriptPath = base_path('scripts/idm_vton.py');

        try {
            $result = Process::timeout(165)
                ->env(array_filter([
                    'HUGGINGFACE_TOKEN' => $this->hfToken,
                ]))
                ->run([
                    'python3',
                    $scriptPath,
                    $personAbsolutePath,
                    $productAbsolutePath,
                    $garmentDesc,
                    $tempOutput,
                    $this->spaces,
                ]);

            $lines = preg_split("/\r\n|\n|\r/", trim($result->output())) ?: [];
            $lastLine = (string) end($lines);
            $payload = json_decode($lastLine, true);
            if (! $result->successful() || ! is_array($payload) || empty($payload['ok'])) {
                $error = is_array($payload) && ! empty($payload['error'])
                    ? (string) $payload['error']
                    : trim($result->errorOutput() ?: $result->output() ?: 'IDM-VTON process failed');

                throw new RuntimeException('IDM-VTON Space error: '.$error);
            }

            if (! file_exists($tempOutput)) {
                throw new RuntimeException('IDM-VTON succeeded but output file was missing.');
            }

            $bytes = (string) file_get_contents($tempOutput);

            return new TryOnResult(
                imageBytes: $bytes,
                extension: 'png',
                mimeType: 'image/png',
                provider: 'hf_idm_vton',
                latencyMs: (int) round((microtime(true) - $startedAt) * 1000),
                meta: [
                    'space' => $payload['space'] ?? 'yisol/IDM-VTON',
                ],
            );
        } finally {
            @unlink($tempOutput);
        }
    }
}
