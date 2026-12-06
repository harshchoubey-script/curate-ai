<?php

namespace App\Policies;

use App\Models\Shop;
use App\Models\User;

class ShopPolicy
{
    public function view(User $user, Shop $shop): bool
    {
        return $shop->members()->whereKey($user->id)->exists();
    }

    public function manage(User $user, Shop $shop): bool
    {
        return $shop->members()->whereKey($user->id)->wherePivot('role', 'owner')->exists();
    }
}
