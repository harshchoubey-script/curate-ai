<?php

namespace App\Models;

use App\Enums\GenerationStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['session_hash', 'request_key', 'photo_path', 'garment_path', 'expires_at'])]
class ShopPreview extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return ['status' => GenerationStatus::class, 'expires_at' => 'datetime', 'credit_reserved' => 'boolean'];
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
