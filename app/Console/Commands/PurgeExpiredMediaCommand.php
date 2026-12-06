<?php

namespace App\Console\Commands;

use App\Models\Look;
use App\Models\PersonalPhoto;
use App\Models\ShopPreview;
use App\Services\ShopPreviewService;
use App\Services\Privacy\MediaStorageService;
use App\Services\Privacy\PrivacyAuditService;
use Illuminate\Console\Command;

class PurgeExpiredMediaCommand extends Command
{
    protected $signature = 'curate:purge-expired';

    protected $description = 'Hard-delete expired personal photos and looks according to user retention policies.';

    public function handle(MediaStorageService $storage, PrivacyAuditService $audit, ShopPreviewService $previews): int
    {
        $photos = PersonalPhoto::withTrashed()
            ->where(function ($q): void {
                $q->whereNotNull('expires_at')->where('expires_at', '<=', now());
            })
            ->get();

        foreach ($photos as $photo) {
            $storage->deleteIfPresent($photo->path, $photo->disk);
            $audit->log($photo->user_id, 'system', 'retention_cron', 'personal_photo_purged', 'personal_photo', $photo->public_id);
            $photo->forceDelete();
        }

        $looks = Look::withTrashed()
            ->where(function ($q): void {
                $q->whereNotNull('expires_at')->where('expires_at', '<=', now());
            })
            ->get();

        foreach ($looks as $look) {
            $storage->deleteIfPresent($look->product_image_path, $look->disk);
            $storage->deleteIfPresent($look->generated_image_path, $look->disk);
            $audit->log($look->user_id, 'system', 'retention_cron', 'look_purged', 'look', $look->public_id);
            $look->forceDelete();
        }

        ShopPreview::where('expires_at', '<=', now())
            ->where(function ($query): void {
                $query->whereNotNull('session_hash')->orWhereNotNull('result_path')
                    ->orWhereNotNull('photo_path')->orWhereNotNull('garment_path');
            })->eachById(fn (ShopPreview $preview) => $previews->forget($preview));

        $this->info("Purged expired showroom media, {$photos->count()} personal photo(s) and {$looks->count()} look(s).");

        return self::SUCCESS;
    }
}
