<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['code', 'barcode', 'name', 'category', 'colour', 'details', 'rack', 'price_inr', 'photo_path', 'pending_photo_path', 'photo_source', 'purchase_url', 'available'])]
class Product extends Model
{
    public const CATEGORIES = ['saree', 'bridal_lehenga', 'salwar_suit', 'kurti', 'western', 'other'];

    protected function casts(): array
    {
        return ['available' => 'boolean', 'price_inr' => 'integer'];
    }

    public function getRouteKeyName(): string
    {
        return 'code';
    }

    public function shop(): BelongsTo
    {
        return $this->belongsTo(Shop::class);
    }

    public function previews(): HasMany
    {
        return $this->hasMany(ShopPreview::class);
    }

    public function enquiries(): HasMany
    {
        return $this->hasMany(ShopEnquiry::class);
    }

    public function customerItems(): HasMany
    {
        return $this->hasMany(ShopCustomerItem::class);
    }

    public function effectivePhotoPath(): ?string
    {
        return $this->photo_path ?: $this->pending_photo_path;
    }

    public function publicDetails(Shop $shop): array
    {
        $origin = rtrim((string) config('curate.storefront_origin'), '/');
        $link = $origin !== ''
            ? $origin.route('storefront.product', [$shop, $this], false)
            : route('storefront.product', [$shop, $this]);

        return [
            ...$this->only('code', 'barcode', 'name', 'category', 'colour', 'details', 'price_inr', 'purchase_url', 'available'),
            'has_photo' => $this->effectivePhotoPath() !== null,
            'photo_source' => $this->effectivePhotoPath() ? ($this->photo_source ?: 'owner') : 'none',
            'url' => $link,
            'photo_url' => route('storefront.photo', [$shop, $this]),
        ];
    }
}
