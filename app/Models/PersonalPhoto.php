<?php

namespace App\Models;

use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\URL;

#[Fillable([
    'user_id',
    'label',
    'disk',
    'path',
    'consent_confirmed',
    'consent_subject_type',
    'expires_at',
])]
class PersonalPhoto extends Model
{
    use HasPublicUlid, SoftDeletes;

    protected function casts(): array
    {
        return [
            'consent_confirmed' => 'boolean',
            'expires_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function looks(): HasMany
    {
        return $this->hasMany(Look::class);
    }

    public function signedUrl(): string
    {
        return URL::temporarySignedRoute(
            'media.personal-photo',
            now()->addMinutes(30),
            ['personalPhoto' => $this->public_id],
        );
    }
}
