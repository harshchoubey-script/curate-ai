<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'shop_customer_visit_id',
    'product_id',
    'liked',
    'in_cart',
    'salesman_status',
])]
class ShopCustomerItem extends Model
{
    protected function casts(): array
    {
        return [
            'liked' => 'boolean',
            'in_cart' => 'boolean',
        ];
    }

    public function visit(): BelongsTo
    {
        return $this->belongsTo(ShopCustomerVisit::class, 'shop_customer_visit_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
