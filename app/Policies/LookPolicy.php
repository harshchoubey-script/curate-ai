<?php

namespace App\Policies;

use App\Models\Look;
use App\Models\User;

class LookPolicy
{
    public function view(User $user, Look $look): bool
    {
        return $look->user_id === $user->id;
    }

    public function update(User $user, Look $look): bool
    {
        return $look->user_id === $user->id;
    }

    public function delete(User $user, Look $look): bool
    {
        return $look->user_id === $user->id;
    }
}
