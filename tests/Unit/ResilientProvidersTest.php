<?php

namespace Tests\Unit;

use App\Services\AI\AiProviderFactory;
use App\Services\AI\Contracts\TryOnProviderInterface;
use App\Services\AI\DTO\TryOnResult;
use App\Services\AI\Providers\MockTryOnProvider;
use App\Services\AI\Providers\ResilientTryOnProvider;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Tests\TestCase;

class ResilientProvidersTest extends TestCase
{
    public function test_tryon_factory_fails_over_when_openai_credits_are_exhausted(): void
    {
        Cache::flush();

        config([
            'curate.tryon.driver' => 'openai',
            'curate.tryon.provider_failover' => true,
            'curate.tryon.allow_illustrative_fallback' => true,
            'curate.tryon.openai_api_key' => 'sk-empty',
            'curate.tryon.gemini_api_key' => '',
            'curate.tryon.fashn_api_key' => '',
            'curate.tryon.hf_spaces' => '',
        ]);

        Http::fake([
            'https://api.openai.com/v1/images/edits' => Http::response([
                'error' => [
                    'message' => 'You have no credits remaining.',
                    'type' => 'insufficient_quota',
                    'code' => 'credit_balance_exhausted',
                ],
            ], 429),
        ]);

        $person = tempnam(sys_get_temp_dir(), 'rp_');
        $garment = tempnam(sys_get_temp_dir(), 'rg_');
        $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAFElEQVR4nGP8z4ADsDAwMGLUQ48AAKxwAQG6W1iSAAAAAElFTkSuQmCC');
        file_put_contents($person, $png);
        file_put_contents($garment, $png);

        try {
            $provider = app(AiProviderFactory::class)->tryOn();
            $this->assertInstanceOf(ResilientTryOnProvider::class, $provider);

            $result = $provider->generateLook($person, $garment, ['category' => 'saree', 'title' => 'Crimson Silk']);

            $this->assertSame('mock', $result->provider);
            $this->assertContains('openai', $result->meta['fallback_from'] ?? []);
            $this->assertTrue((bool) Cache::get('curate:ai_cooldown:tryon:openai'));

            Http::assertSentCount(1);

            // Second invocation while OpenAI is cooling down skips straight to fallback without hitting OpenAI again
            $second = $provider->generateLook($person, $garment, ['category' => 'saree', 'title' => 'Crimson Silk']);
            $this->assertSame('mock', $second->provider);
            Http::assertSentCount(1);
        } finally {
            @unlink($person);
            @unlink($garment);
        }
    }

    public function test_mock_provider_renders_clean_jpeg_lookboard_for_real_raster_images(): void
    {
        if (! function_exists('imagecreatetruecolor')) {
            $this->markTestSkipped('GD extension not enabled in this runtime.');
        }

        $person = tempnam(sys_get_temp_dir(), 'gd_p_');
        $garment = tempnam(sys_get_temp_dir(), 'gd_g_');

        $im = imagecreatetruecolor(120, 160);
        imagejpeg($im, $person, 85);
        imagejpeg($im, $garment, 85);
        imagedestroy($im);

        try {
            $res = (new MockTryOnProvider)->generateLook($person, $garment, ['category' => 'saree', 'title' => 'Royal Saree']);
            $this->assertSame('jpg', $res->extension);
            $this->assertSame('image/jpeg', $res->mimeType);
            $this->assertNotFalse(@getimagesizefromstring($res->imageBytes));
        } finally {
            @unlink($person);
            @unlink($garment);
        }
    }

    public function test_resilient_provider_throws_when_no_candidates_succeed(): void
    {
        $failing = new class implements TryOnProviderInterface
        {
            public function generateLook(string $personAbsolutePath, string $productAbsolutePath, array $options = []): TryOnResult
            {
                throw new RuntimeException('Upstream unavailable');
            }
        };

        $resilient = new ResilientTryOnProvider(['primary' => $failing]);
        $this->expectException(RuntimeException::class);
        $resilient->generateLook('a', 'b');
    }
}
