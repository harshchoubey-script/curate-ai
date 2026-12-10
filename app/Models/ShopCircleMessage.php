<?php

namespace App\Models;

use App\Casts\GracefulEncryptedString;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'shop_circle_room_id',
    'sender_type',
    'sender_name',
    'product_id',
    'preview_public_id',
    'body',
    'audio_path',
    'duration_seconds',
    'transcript',
    'translated_text',
    'audio_locale',
    'vote_value',
    'reactions_json',
    'comparison_items_json',
    'comparison_votes_json',
])]
class ShopCircleMessage extends Model
{
    protected function casts(): array
    {
        return [
            'body' => GracefulEncryptedString::class,
            'transcript' => GracefulEncryptedString::class,
            'translated_text' => GracefulEncryptedString::class,
            'reactions_json' => 'array',
            'comparison_items_json' => 'array',
            'comparison_votes_json' => 'array',
            'duration_seconds' => 'integer',
        ];
    }

    public function room(): BelongsTo
    {
        return $this->belongsTo(ShopCircleRoom::class, 'shop_circle_room_id');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
