<?php

namespace App\Models;

use App\Enums\GenerationStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\URL;

#[Fillable([
    'user_id',
    'personal_photo_id',
    'title',
    'category',
    'disk',
    'product_image_path',
    'generated_image_path',
    'generation_status',
    'generation_provider',
    'generation_meta',
    'shop_name',
    'price_inr',
    'notes',
    'is_shortlisted',
    'is_pinned_compare',
    'expires_at',
])]
class Look extends Model
{
    use HasPublicUlid, SoftDeletes;

    protected function casts(): array
    {
        return [
            'generation_status' => GenerationStatus::class,
            'generation_meta' => 'array',
            'price_inr' => 'integer',
            'is_shortlisted' => 'boolean',
            'is_pinned_compare' => 'boolean',
            'expires_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function personalPhoto(): BelongsTo
    {
        return $this->belongsTo(PersonalPhoto::class);
    }

    public function shareCampaigns(): BelongsToMany
    {
        return $this->belongsToMany(ShareCampaign::class, 'share_campaign_looks')
            ->withPivot('sort_order');
    }

    public function productImageUrl(?string $campaignPublicId = null): string
    {
        return URL::temporarySignedRoute(
            'media.look-asset',
            now()->addMinutes(30),
            array_filter([
                'look' => $this->public_id,
                'type' => 'product',
                'campaign' => $campaignPublicId,
            ]),
        );
    }

    public function generatedImageUrl(?string $campaignPublicId = null): ?string
    {
        if (! $this->generated_image_path) {
            return null;
        }

        return URL::temporarySignedRoute(
            'media.look-asset',
            now()->addMinutes(30),
            array_filter([
                'look' => $this->public_id,
                'type' => 'generated',
                'campaign' => $campaignPublicId,
            ]),
        );
    }
}
