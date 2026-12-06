<?php

namespace App\Models;

use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'shop_id',
    'shop_customer_visit_id',
    'room_type',
    'name',
    'invite_token',
])]
class ShopCircleRoom extends Model
{
    use HasPublicUlid;

    public function shop(): BelongsTo
    {
        return $this->belongsTo(Shop::class);
    }

    public function visit(): BelongsTo
    {
        return $this->belongsTo(ShopCustomerVisit::class, 'shop_customer_visit_id');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(ShopCircleMessage::class);
    }

    public function summaries(): HasMany
    {
        return $this->hasMany(ShopCircleSummary::class);
    }
}
