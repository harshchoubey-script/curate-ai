<?php

namespace App\Models;

use App\Casts\GracefulEncryptedString;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['request_key', 'name', 'contact', 'status', 'handled_by', 'confirmed_at', 'sold_at'])]
class ShopEnquiry extends Model
{
    protected function casts(): array
    {
        return [
            'name' => GracefulEncryptedString::class,
            'contact' => GracefulEncryptedString::class,
        ];
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function handler(): BelongsTo
    {
        return $this->belongsTo(User::class, 'handled_by');
    }
}
