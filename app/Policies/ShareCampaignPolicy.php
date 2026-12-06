<?php

namespace App\Policies;

use App\Models\ShareCampaign;
use App\Models\User;

class ShareCampaignPolicy
{
    public function view(User $user, ShareCampaign $campaign): bool
    {
        return $campaign->user_id === $user->id;
    }

    public function update(User $user, ShareCampaign $campaign): bool
    {
        return $campaign->user_id === $user->id;
    }
}
