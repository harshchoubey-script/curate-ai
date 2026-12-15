<?php

namespace App\Services;

use App\Enums\GenerationStatus;
use App\Jobs\GenerateLookPreviewJob;
use App\Models\Product;
use App\Models\Shop;
use App\Models\ShopPreview;
use App\Services\AI\AiProviderFactory;
use App\Services\Privacy\MediaStorageService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;

class ShopPreviewService
{
    public function __construct(private readonly MediaStorageService $media) {}

    public function reserve(
        Shop $shop,
        Product $product,
        string $sessionHash,
        string $key,
        ?UploadedFile $photo = null,
        ?UploadedFile $garmentPhoto = null,
        ?string $reuseSelfieStoragePath = null,
        ?string $preStoredGarmentPath = null,
    ): ShopPreview {
        $directory = 'shop-previews/'.Str::ulid();
        $disk = Storage::disk('local');
        $identity = ['session_hash' => $sessionHash, 'request_key' => $key];
        $existing = $product->previews()->where($identity)->first();
        if ($existing) {
            return $existing;
        }

        try {
            if ($photo) {
                $photoPath = $this->media->storePrivateImage($photo, $directory);
            } elseif ($reuseSelfieStoragePath && $disk->exists($reuseSelfieStoragePath)) {
                $photoPath = $directory.'/photo.'.(pathinfo($reuseSelfieStoragePath, PATHINFO_EXTENSION) ?: 'jpg');
                $this->media->putEncryptedBytes($photoPath, $this->media->getDecryptedBytes($reuseSelfieStoragePath));
            } else {
                throw ValidationException::withMessages(['photo' => 'Upload your photo or select your saved session selfie first.']);
            }

            $uploadedGarmentPath = $garmentPhoto
                ? $this->media->storePrivateImage($garmentPhoto, $directory)
                : ($preStoredGarmentPath && $disk->exists($preStoredGarmentPath) ? $preStoredGarmentPath : null);
            $preview = DB::transaction(function () use ($shop, $product, $identity, $photoPath, $uploadedGarmentPath, $directory, $disk): ShopPreview {
                $lockedShop = Shop::lockForUpdate()->findOrFail($shop->id);
                $product = $lockedShop->products()->lockForUpdate()->findOrFail($product->id);
                $existing = $product->previews()->where($identity)->first();
                if ($existing) {
                    return $existing;
                }
                if (! $product->available && $product->photo_source !== 'customer_pending') {
                    throw ValidationException::withMessages(['product' => 'This item is currently unavailable.']);
                }
                if ($lockedShop->credit_balance < 1 || $lockedShop->monthlyUsage() >= $lockedShop->monthly_limit) {
                    throw ValidationException::withMessages(['credits' => 'The showroom has reached its preview allowance. You can still enquire about this item.']);
                }

                $sourceGarment = $uploadedGarmentPath ?: $product->effectivePhotoPath();
                if (! $sourceGarment || ! $disk->exists($sourceGarment)) {
                    throw ValidationException::withMessages(['garment_photo' => 'No shop photo yet for this item — please snap a photo of the outfit to try it on.']);
                }

                $garmentPath = $directory.'/garment.'.(pathinfo($sourceGarment, PATHINFO_EXTENSION) ?: 'jpg');
                if (! $disk->exists($photoPath)) {
                    throw new RuntimeException('Unable to save the preview inputs.');
                }
                $this->media->putEncryptedBytes($garmentPath, $this->media->getDecryptedBytes($sourceGarment));

                $lockedShop->decrement('credit_balance');

                return $product->previews()->create([
                    ...$identity,
                    'photo_path' => $photoPath,
                    'garment_path' => $garmentPath,
                    'expires_at' => now()->addDay(),
                ]);
            }, attempts: 3);
        } catch (Throwable $exception) {
            $disk->deleteDirectory($directory);
            throw $exception;
        }

        if (! $preview->wasRecentlyCreated) {
            $disk->deleteDirectory($directory);

            return $preview;
        }
        try {
            dispatch(GenerateLookPreviewJob::forShowroom($preview));
        } catch (Throwable $exception) {
            report($exception);
            $this->fail($preview->id);
        }

        return $preview->refresh();
    }

    public function generate(int $id, AiProviderFactory $factory): void
    {
        $preview = ShopPreview::with('product')->find($id);
        if (! $preview || ! $preview->credit_reserved || $preview->status === GenerationStatus::Completed) {
            return;
        }
        if ($preview->expires_at->isPast()) {
            $this->forget($preview);

            return;
        }
        $active = ShopPreview::whereKey($id)->where('credit_reserved', true)
            ->whereNull('result_path')->where('expires_at', '>', now())
            ->update(['status' => GenerationStatus::Processing->value]);
        if (! $active) {
            return;
        }

        $disk = Storage::disk('local');
        $angleCount = is_array($preview->product->extra_photos_json) ? count($preview->product->extra_photos_json) : 1;
        $tempPerson = null;
        $tempGarment = null;

        try {
            $tempPerson = $this->media->materializeDecryptedTempFile($preview->photo_path);
            $tempGarment = $this->media->materializeDecryptedTempFile($preview->garment_path);
            $result = $factory->showroomTryOn()->generateLook(
                $tempPerson,
                $tempGarment,
                [
                    'category' => $preview->product->category,
                    'audience' => $preview->product->audience ?? 'female',
                    'garment_type' => $preview->product->garment_type ?? $preview->product->category,
                    'multi_angle_composite' => $angleCount > 1,
                    'title' => $preview->product->name,
                ],
            );
        } finally {
            $this->media->secureDeleteTempFile($tempPerson);
            $this->media->secureDeleteTempFile($tempGarment);
        }

        $path = 'shop-results/'.$preview->public_id.'/'.Str::ulid().'.'.$result->extension;
        $this->media->putEncryptedBytes($path, $result->imageBytes);

        try {
            $saved = ShopPreview::whereKey($id)->where('credit_reserved', true)
                ->whereNull('result_path')->where('expires_at', '>', now())
                ->update(['result_path' => $path, 'status' => GenerationStatus::Completed->value, 'provider' => $result->provider]);
        } finally {
            if (empty($saved)) {
                $disk->delete($path);
            }
        }
        $this->clearInputs($preview);
    }

    public function fail(int $id): void
    {
        $preview = ShopPreview::with('product')->find($id);
        if (! $preview) {
            return;
        }

        DB::transaction(function () use ($preview): void {
            $shop = Shop::lockForUpdate()->findOrFail($preview->product->shop_id);
            $released = ShopPreview::whereKey($preview->id)->where('credit_reserved', true)
                ->where('status', '!=', GenerationStatus::Completed->value)
                ->update(['credit_reserved' => false, 'status' => GenerationStatus::Failed->value]);
            if ($released) {
                $shop->increment('credit_balance');
            }
        });
        $this->clearInputs($preview);
    }

    public function forget(ShopPreview $preview): void
    {
        // Invalidate every private and shared URL before releasing the files.
        $preview->forceFill(['expires_at' => now(), 'session_hash' => null, 'request_key' => null])->save();
        $this->fail($preview->id);
        $preview->refresh();
        $this->media->deleteIfPresent($preview->result_path);
        $preview->forceFill(['result_path' => null])->save();
    }

    private function clearInputs(ShopPreview $preview): void
    {
        $this->media->deleteIfPresent($preview->photo_path);
        $this->media->deleteIfPresent($preview->garment_path);
        $preview->forceFill(['photo_path' => null, 'garment_path' => null])->save();
    }
}
