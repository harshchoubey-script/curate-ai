<?php

namespace App\Models;

use App\Casts\GracefulEncryptedString;
use App\Enums\SummaryScope;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'share_campaign_id',
    'user_id',
    'scope_type',
    'included_room_ids',
    'included_participant_ids',
    'locale',
    'summary_text',
    'structured_payload',
    'provider',
    'is_customer_corrected',
    'customer_correction_note',
    'is_disregarded',
    'owner_only',
])]
class AiSummary extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return [
            'scope_type' => SummaryScope::class,
            'summary_text' => GracefulEncryptedString::class,
            'customer_correction_note' => GracefulEncryptedString::class,
            'included_room_ids' => 'array',
            'included_participant_ids' => 'array',
            'structured_payload' => 'array',
            'is_customer_corrected' => 'boolean',
            'is_disregarded' => 'boolean',
            'owner_only' => 'boolean',
        ];
    }

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(ShareCampaign::class, 'share_campaign_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
