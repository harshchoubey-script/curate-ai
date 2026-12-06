<?php

namespace App\Models;

use App\Enums\SharingMode;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Crypt;
use Throwable;

#[Fillable([
    'user_id',
    'primary_look_id',
    'title',
    'sharing_mode',
    'invite_token_hash',
    'invite_token_encrypted',
    'require_approval',
    'is_revoked',
    'expires_at',
])]
#[Hidden(['invite_token_hash', 'invite_token_encrypted'])]
class ShareCampaign extends Model
{
    use HasPublicUlid;

    protected function casts(): array
    {
        return [
            'sharing_mode' => SharingMode::class,
            'require_approval' => 'boolean',
            'is_revoked' => 'boolean',
            'expires_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function primaryLook(): BelongsTo
    {
        return $this->belongsTo(Look::class, 'primary_look_id');
    }

    public function looks(): BelongsToMany
    {
        return $this->belongsToMany(Look::class, 'share_campaign_looks')
            ->withPivot('sort_order')
            ->orderBy('share_campaign_looks.sort_order');
    }

    public function rooms(): HasMany
    {
        return $this->hasMany(ShareRoom::class);
    }

    public function participants(): HasMany
    {
        return $this->hasMany(ShareParticipant::class);
    }

    public function messages(): HasMany
    {
        return $this->hasMany(RoomMessage::class);
    }

    public function summaries(): HasMany
    {
        return $this->hasMany(AiSummary::class);
    }

    public function isAccessible(): bool
    {
        if ($this->is_revoked) {
            return false;
        }

        if ($this->expires_at !== null && $this->expires_at->isPast()) {
            return false;
        }

        return true;
    }

    public function inviteUrl(): ?string
    {
        if (! $this->isAccessible() || empty($this->invite_token_encrypted)) {
            return null;
        }

        try {
            $token = Crypt::decryptString($this->invite_token_encrypted);

            return route('invite.show', ['token' => $token]);
        } catch (Throwable) {
            return null;
        }
    }
}
