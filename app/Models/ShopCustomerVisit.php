<?php

namespace App\Models;

use App\Casts\GracefulEncryptedString;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'shop_id',
    'customer_code',
    'session_token_hash',
    'phone',
    'name',
    'otp_hash',
    'otp_expires_at',
    'otp_last_sent_at',
    'verified_at',
    'budget_min',
    'budget_max',
    'preferred_colour',
    'preferred_category',
    'audience_preference',
    'status',
    'session_selfie_path',
    'session_selfie_expires_at',
    'trial_room',
    'trial_room_status',
    'last_active_at',
])]
#[Hidden(['otp_hash', 'session_token_hash', 'session_selfie_path'])]
class ShopCustomerVisit extends Model
{
    protected function casts(): array
    {
        return [
            'phone' => GracefulEncryptedString::class,
            'name' => GracefulEncryptedString::class,
            'otp_expires_at' => 'datetime',
            'otp_last_sent_at' => 'datetime',
            'verified_at' => 'datetime',
            'session_selfie_expires_at' => 'datetime',
            'last_active_at' => 'datetime',
            'budget_min' => 'integer',
            'budget_max' => 'integer',
        ];
    }

    public function shop(): BelongsTo
    {
        return $this->belongsTo(Shop::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(ShopCustomerItem::class);
    }

    public function messages(): HasMany
    {
        return $this->hasMany(ShopFloorMessage::class);
    }

    public function circleRooms(): HasMany
    {
        return $this->hasMany(ShopCircleRoom::class);
    }

    public function circleSummaries(): HasMany
    {
        return $this->hasMany(ShopCircleSummary::class);
    }

    public function isVerified(): bool
    {
        return $this->verified_at !== null;
    }

    public function budgetLabel(): string
    {
        if ($this->budget_min === null && $this->budget_max === null) {
            return 'Any budget';
        }
        if ($this->budget_min !== null && $this->budget_max !== null) {
            return '₹'.number_format($this->budget_min).' – ₹'.number_format($this->budget_max);
        }
        if ($this->budget_max !== null) {
            return 'Under ₹'.number_format($this->budget_max);
        }

        return '₹'.number_format((int) $this->budget_min).'+';
    }
}
