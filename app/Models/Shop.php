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
    'brand_tagline',
    'industry_preset',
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

    /**
     * White-label industry presets used when pitching Curate AI to a prospective retail client.
     *
     * @var array<string, array{label: string, tagline: string, brand_colour: string, feature_flags: array<string, bool>}>
     */
    public const INDUSTRY_PRESETS = [
        'ethnic_bridal' => [
            'label' => 'Bridal & Ethnic Couture',
            'tagline' => 'Sarees, lehengas & bridal couture — try every drape before you buy.',
            'brand_colour' => '#8B1E3F',
            'feature_flags' => ['smart_tryon_wizard' => true, 'pairing_advisor' => true, 'family_circle_chat' => true],
        ],
        'menswear_suiting' => [
            'label' => 'Menswear & Bespoke Suiting',
            'tagline' => 'Sherwanis, 3-piece suits & bandhgalas — see the fit on you instantly.',
            'brand_colour' => '#1F3A5F',
            'feature_flags' => ['smart_tryon_wizard' => true, 'pairing_advisor' => true, 'family_circle_chat' => true],
        ],
        'contemporary_fashion' => [
            'label' => 'Contemporary Fashion Retail',
            'tagline' => 'Compare up to 3 looks side-by-side and share with friends in one tap.',
            'brand_colour' => '#0F766E',
            'feature_flags' => ['smart_tryon_wizard' => true, 'catalogue_drawer' => true, 'family_circle_chat' => true],
        ],
        'kids_family' => [
            'label' => 'Kids & Family Boutique',
            'tagline' => 'Festive & everyday wear for the whole family — preview together.',
            'brand_colour' => '#C2410C',
            'feature_flags' => ['smart_tryon_wizard' => true, 'family_circle_chat' => true, 'pairing_advisor' => false],
        ],
    ];

    protected function casts(): array
    {
        return [
            'feature_flags_json' => 'array',
        ];
    }

    public function resolvedTagline(): string
    {
        $tagline = trim((string) ($this->brand_tagline ?? ''));
        if ($tagline !== '') {
            return $tagline;
        }

        $preset = self::INDUSTRY_PRESETS[$this->industry_preset ?? 'ethnic_bridal'] ?? self::INDUSTRY_PRESETS['ethnic_bridal'];

        return $preset['tagline'];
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
            'brand_tagline' => $this->resolvedTagline(),
            'industry_preset' => $this->industry_preset ?? 'ethnic_bridal',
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

            $configuredSlug = trim((string) config('curate.default_showroom_slug', ''));
            if ($configuredSlug !== '') {
                $configured = static::where('slug', $configuredSlug)->first();
                if ($configured) {
                    return $configured;
                }
            }

            return static::orderBy('id')->first();
        } catch (Throwable) {
            return null;
        }
    }
}
