<?php

namespace App\Models;

use App\Casts\GracefulEncryptedString;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'shop_customer_visit_id',
    'shop_circle_room_id',
    'scope_type',
    'summary_text',
    'explicit_votes_json',
    'inferred_sentiment_json',
    'highlights_json',
    'message_count',
])]
class ShopCircleSummary extends Model
{
    protected function casts(): array
    {
        return [
            'summary_text' => GracefulEncryptedString::class,
            'explicit_votes_json' => 'array',
            'inferred_sentiment_json' => 'array',
            'highlights_json' => 'array',
            'message_count' => 'integer',
        ];
    }

    public function visit(): BelongsTo
    {
        return $this->belongsTo(ShopCustomerVisit::class, 'shop_customer_visit_id');
    }

    public function room(): BelongsTo
    {
        return $this->belongsTo(ShopCircleRoom::class, 'shop_circle_room_id');
    }
}
