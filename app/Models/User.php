<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable([
    'name',
    'email',
    'password',
    'preferred_locale',
    'default_retention_days',
    'ai_consent_accepted_at',
    'tryon_credits',
])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    protected $attributes = [
        'preferred_locale' => 'en',
        'default_retention_days' => 30,
        'tryon_credits' => 25,
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'ai_consent_accepted_at' => 'datetime',
            'password' => 'hashed',
            'default_retention_days' => 'integer',
            'tryon_credits' => 'integer',
        ];
    }

    public function shops(): BelongsToMany
    {
        return $this->belongsToMany(Shop::class, 'shop_members')->withPivot('role');
    }

    public function personalPhotos(): HasMany
    {
        return $this->hasMany(PersonalPhoto::class);
    }

    public function looks(): HasMany
    {
        return $this->hasMany(Look::class);
    }

    public function shareCampaigns(): HasMany
    {
        return $this->hasMany(ShareCampaign::class);
    }

    public function aiSummaries(): HasMany
    {
        return $this->hasMany(AiSummary::class);
    }
}
