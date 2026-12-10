<?php

namespace App\Jobs;

use App\Enums\GenerationStatus;
use App\Events\LookGenerationUpdated;
use App\Models\Look;
use App\Models\ShopPreview;
use App\Services\AI\AiProviderFactory;
use App\Services\Privacy\MediaStorageService;
use App\Services\ShopPreviewService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Middleware\WithoutOverlapping;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

class GenerateLookPreviewJob implements ShouldQueue
{
    use Queueable;

    public int $tries = 2;

    public int $timeout = 180;

    private bool $showroom = false;

    public function __construct(
        public readonly int $lookId,
    ) {}

    public static function forShowroom(ShopPreview $preview): self
    {
        $job = new self($preview->id);
        $job->showroom = true;

        return $job;
    }

    public function middleware(): array
    {
        return $this->showroom
            ? [(new WithoutOverlapping('shop-preview-'.$this->lookId))->releaseAfter(30)->expireAfter(200)]
            : [];
    }

    public function handle(AiProviderFactory $aiFactory): void
    {
        if ($this->showroom) {
            app(ShopPreviewService::class)->generate($this->lookId, $aiFactory);

            return;
        }

        $look = Look::with('personalPhoto')->find($this->lookId);
        if (! $look || ! $look->personalPhoto) {
            return;
        }

        $look->update(['generation_status' => GenerationStatus::Processing]);

        $disk = $look->disk ?: 'local';
        $meta = $look->generation_meta ?? [];
        $refinement = (string) ($meta['refinement_instruction'] ?? '');
        $baseRelPath = $meta['refinement_base_image_path'] ?? null;

        $media = app(MediaStorageService::class);
        $useRefinementBase = $refinement !== '' && is_string($baseRelPath) && Storage::disk($disk)->exists($baseRelPath);
        $personTempPath = null;
        $productTempPath = null;

        try {
            $personTempPath = $useRefinementBase
                ? $media->materializeDecryptedTempFile($baseRelPath, $disk)
                : $media->materializeDecryptedTempFile($look->personalPhoto->path, $look->personalPhoto->disk);
            $productTempPath = $media->materializeDecryptedTempFile($look->product_image_path, $disk);

            $result = $aiFactory->tryOn()->generateLook(
                $personTempPath,
                $productTempPath,
                [
                    'category' => $look->category,
                    'title' => $look->title,
                    'refinement_instruction' => $refinement,
                ],
            );

            $generatedPath = "looks/generated/{$look->user_id}/".Str::ulid().'.'.$result->extension;
            $media->putEncryptedBytes($generatedPath, $result->imageBytes, $disk);

            $look->update([
                'generated_image_path' => $generatedPath,
                'generation_status' => GenerationStatus::Completed,
                'generation_provider' => $result->provider,
                'generation_meta' => array_merge($result->meta, [
                    'latency_ms' => $result->latencyMs,
                    'mime_type' => $result->mimeType,
                ]),
            ]);
        } catch (Throwable $e) {
            $look->update([
                'generation_status' => GenerationStatus::Failed,
                'generation_meta' => ['error' => $e->getMessage()],
            ]);
            throw $e;
        } finally {
            $media->secureDeleteTempFile($personTempPath);
            $media->secureDeleteTempFile($productTempPath);
            event(new LookGenerationUpdated($look->fresh()));
        }
    }

    public function failed(?Throwable $exception): void
    {
        if ($this->showroom) {
            app(ShopPreviewService::class)->fail($this->lookId);

            return;
        }

        $look = Look::with('user')->find($this->lookId);
        if ($look && $look->user) {
            $look->user->increment('tryon_credits');
        }
    }
}
