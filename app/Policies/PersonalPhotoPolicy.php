<?php

namespace App\Policies;

use App\Models\PersonalPhoto;
use App\Models\User;

class PersonalPhotoPolicy
{
    public function view(User $user, PersonalPhoto $personalPhoto): bool
    {
        return $personalPhoto->user_id === $user->id;
    }

    public function delete(User $user, PersonalPhoto $personalPhoto): bool
    {
        return $personalPhoto->user_id === $user->id;
    }
}
