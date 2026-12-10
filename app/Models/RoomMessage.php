<?php

namespace App\Models;

use App\Casts\GracefulEncryptedString;
use App\Enums\MessageType;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\URL;

#[Fillable([
    'share_campaign_id',
    'share_room_id',
    'sender_type',
    'sender_user_id',
    'sender_participant_id',
    'look_id',
    'message_type',
    'body',
    'attachment_disk',
    'attachment_path',
    'audio_duration_seconds',
    'transcript',
    'translated_text',
    'transcription_status',
    'vote_value',
    'reactions_json',
])]
class RoomMessage extends Model
{
    use HasPublicUlid, SoftDeletes;

    protected function casts(): array
    {
        return [
            'message_type' => MessageType::class,
            'body' => GracefulEncryptedString::class,
            'transcript' => GracefulEncryptedString::class,
            'translated_text' => GracefulEncryptedString::class,
            'audio_duration_seconds' => 'integer',
            'reactions_json' => 'array',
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

    public function senderUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_user_id');
    }

    public function senderParticipant(): BelongsTo
    {
        return $this->belongsTo(ShareParticipant::class, 'sender_participant_id');
    }

    public function look(): BelongsTo
    {
        return $this->belongsTo(Look::class);
    }

    public function attachmentUrl(?string $campaignPublicId = null): ?string
    {
        if (! $this->attachment_path) {
            return null;
        }

        return URL::temporarySignedRoute(
            'media.message-attachment',
            now()->addMinutes(30),
            array_filter([
                'message' => $this->public_id,
                'campaign' => $campaignPublicId,
            ]),
        );
    }

    public function toArrayForViewer(bool $isCustomer, ?string $campaignPublicId = null): array
    {
        $senderName = match ($this->sender_type) {
            'customer' => $this->senderUser?->name ?? 'Shopper',
            'guest' => $isCustomer
                ? ($this->senderParticipant?->customerDisplayName() ?? 'Guest')
                : ($this->senderParticipant?->self_declared_name ?? 'Guest'),
            default => 'Curate AI',
        };

        return [
            'id' => $this->public_id,
            'room_id' => $this->room?->public_id,
            'sender_type' => $this->sender_type,
            'sender_name' => $senderName,
            'sender_participant_id' => $this->senderParticipant?->public_id,
            'look_id' => $this->look?->public_id,
            'look' => $this->look ? [
                'id' => $this->look->public_id,
                'title' => $this->look->title,
                'preview_url' => $this->look->generatedImageUrl($campaignPublicId)
                    ?? $this->look->productImageUrl($campaignPublicId),
                'shop_name' => $this->look->shop_name,
                'price_inr' => $this->look->price_inr,
            ] : null,
            'message_type' => $this->message_type->value,
            'body' => $this->body,
            'attachment_url' => $this->attachmentUrl($campaignPublicId),
            'audio_duration_seconds' => $this->audio_duration_seconds,
            'transcript' => $this->transcript,
            'translated_text' => $this->translated_text,
            'transcription_status' => $this->transcription_status,
            'vote_value' => $this->vote_value,
            'reactions' => $this->reactions_json ?? [],
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
