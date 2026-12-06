<?php

namespace App\Models;

use App\Enums\ApprovalStatus;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'share_campaign_id',
    'share_room_id',
    'self_declared_name',
    'is_identity_verified',
    'customer_nickname',
    'customer_relationship',
    'approval_status',
    'session_token_hash',
    'invitation_token_hash',
    'last_seen_at',
])]
#[Hidden(['session_token_hash', 'invitation_token_hash'])]
class ShareParticipant extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return [
            'approval_status' => ApprovalStatus::class,
            'is_identity_verified' => 'boolean',
            'last_seen_at' => 'datetime',
        ];
    }

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(ShareCampaign::class, 'share_campaign_id');
    }

    public function room(): BelongsTo
    {
        return $this->belongsTo(ShareRoom::class, 'share_room_id');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(RoomMessage::class, 'sender_participant_id');
    }

    public function customerDisplayName(): string
    {
        return $this->customer_nickname ?: $this->self_declared_name;
    }

    public function toCustomerArray(): array
    {
        return [
            'id' => $this->public_id,
            'self_declared_name' => $this->self_declared_name,
            'is_identity_verified' => $this->is_identity_verified,
            'customer_nickname' => $this->customer_nickname,
            'customer_relationship' => $this->customer_relationship,
            'display_name' => $this->customerDisplayName(),
            'approval_status' => $this->approval_status->value,
            'room_id' => $this->room?->public_id,
            'last_seen_at' => $this->last_seen_at?->toIso8601String(),
        ];
    }

    /**
     * Never expose customer-private nicknames or relationship labels to guests.
     */
    public function toGuestArray(): array
    {
        return [
            'id' => $this->public_id,
            'name' => $this->self_declared_name,
            'is_identity_verified' => $this->is_identity_verified,
        ];
    }
}
