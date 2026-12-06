<?php

namespace App\Models;

use App\Enums\RoomType;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable([
    'share_campaign_id',
    'room_type',
    'name',
    'created_by_user_id',
])]
class ShareRoom extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return [
            'room_type' => RoomType::class,
        ];
    }

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(ShareCampaign::class, 'share_campaign_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by_user_id');
    }

    public function participants(): HasMany
    {
        return $this->hasMany(ShareParticipant::class);
    }

    public function messages(): HasMany
    {
        return $this->hasMany(RoomMessage::class)->orderBy('created_at');
    }
}
