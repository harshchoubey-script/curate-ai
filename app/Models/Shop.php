<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;
use Illuminate\Support\Facades\Schema;
use Throwable;

#[Fillable(['slug', 'name', 'whatsapp_number', 'brand_colour', 'monthly_limit', 'pos_api_key'])]
class Shop extends Model
{
    public function getRouteKeyName(): string
    {
        return 'slug';
    }

    public function members(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'shop_members')->withPivot('role');
    }

    public function products(): HasMany
    {
        return $this->hasMany(Product::class);
    }

    public function previews(): HasManyThrough
    {
        return $this->hasManyThrough(ShopPreview::class, Product::class);
    }

    public function enquiries(): HasManyThrough
    {
        return $this->hasManyThrough(ShopEnquiry::class, Product::class);
    }

    public function customerVisits(): HasMany
    {
        return $this->hasMany(ShopCustomerVisit::class);
    }

    public function visits(): HasMany
    {
        return $this->hasMany(ShopCustomerVisit::class);
    }

    public function floorMessages(): HasMany
    {
        return $this->hasMany(ShopFloorMessage::class);
    }

    public function rooms(): HasMany
    {
        return $this->hasMany(ShopCircleRoom::class);
    }

    public function purchaseConfirmations(): HasMany
    {
        return $this->hasMany(ShopPurchaseConfirmation::class);
    }

    public function monthlyUsage(): int
    {
        return $this->previews()->where('credit_reserved', true)
            ->where('shop_previews.created_at', '>=', now()->startOfMonth())->count();
    }

    public static function defaultPublicShowroom(): ?self
    {
        try {
            if (! Schema::hasTable('shops')) {
                return null;
            }

            return static::where('slug', 'kashi-zari')->first() ?? static::orderBy('id')->first();
        } catch (Throwable) {
            return null;
        }
    }
}
