<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;
use Illuminate\Support\Facades\Schema;
use Throwable;

#[Fillable([
    'slug',
    'name',
    'whatsapp_number',
    'upi_id',
    'upi_payee_name',
    'brand_colour',
    'monthly_limit',
    'pos_api_key',
    'feature_flags_json',
])]
class Shop extends Model
{
    /**
     * @var array<string, bool>
     */
    public const DEFAULT_FEATURE_FLAGS = [
        'smart_tryon_wizard' => true,
        'catalogue_drawer' => true,
        'family_circle_chat' => true,
        'floor_salesman_chat' => true,
        'pairing_advisor' => true,
        'upi_online_payment' => true,
        'customer_snap_product' => true,
        'otp_gate_banner' => true,
    ];

    protected function casts(): array
    {
        return [
            'feature_flags_json' => 'array',
        ];
    }

    /**
     * @return array<string, bool>
     */
    public function resolvedFeatureFlags(): array
    {
        $saved = is_array($this->feature_flags_json) ? $this->feature_flags_json : [];
        $resolved = [];

        foreach (self::DEFAULT_FEATURE_FLAGS as $key => $default) {
            $resolved[$key] = array_key_exists($key, $saved) ? (bool) $saved[$key] : $default;
        }

        return $resolved;
    }

    public function isFeatureEnabled(string $key): bool
    {
        return $this->resolvedFeatureFlags()[$key] ?? true;
    }

    /**
     * @return array<string, mixed>
     */
    public function publicBrandConfig(): array
    {
        return [
            'name' => $this->name,
            'slug' => $this->slug,
            'brand_colour' => $this->brand_colour,
            'upi_id' => $this->upi_id,
            'upi_payee_name' => $this->upi_payee_name ?: $this->name,
            'feature_flags' => $this->resolvedFeatureFlags(),
        ];
    }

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
