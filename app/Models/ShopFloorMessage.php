<?php

namespace App\Models;

use App\Casts\GracefulEncryptedString;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'shop_id',
    'shop_customer_visit_id',
    'sender_type',
    'sender_user_id',
    'product_id',
    'body',
    'read_at',
])]
class ShopFloorMessage extends Model
{
    protected function casts(): array
    {
        return [
            'body' => GracefulEncryptedString::class,
            'read_at' => 'datetime',
        ];
    }

    public function shop(): BelongsTo
    {
        return $this->belongsTo(Shop::class);
    }

    public function visit(): BelongsTo
    {
        return $this->belongsTo(ShopCustomerVisit::class, 'shop_customer_visit_id');
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_user_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
