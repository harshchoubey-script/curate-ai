<?php

namespace App\Models;

use App\Casts\GracefulEncryptedString;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'shop_id',
    'product_id',
    'shop_customer_visit_id',
    'audience',
    'garment_type',
    'quantity',
    'unit_price_inr',
    'decision',
    'payment_method',
    'payment_status',
    'upi_txn_ref',
    'notes',
])]
class ShopPurchaseConfirmation extends Model
{
    protected function casts(): array
    {
        return [
            'upi_txn_ref' => GracefulEncryptedString::class,
            'notes' => GracefulEncryptedString::class,
            'quantity' => 'integer',
            'unit_price_inr' => 'integer',
        ];
    }

    public function shop(): BelongsTo
    {
        return $this->belongsTo(Shop::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function visit(): BelongsTo
    {
        return $this->belongsTo(ShopCustomerVisit::class, 'shop_customer_visit_id');
    }
}
