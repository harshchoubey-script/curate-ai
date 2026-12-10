<?php

namespace App\Http\Middleware;

use App\Models\Shop;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    public function share(Request $request): array
    {
        $user = $request->user();
        $locale = $request->session()->get('locale')
            ?? $user?->preferred_locale
            ?? config('app.locale', 'en');

        $shopMembership = $user
            ? $user->shops()->orderByRaw("case when shop_members.role = 'owner' then 0 else 1 end")->first()
            : null;
        $portalRole = $shopMembership
            ? ($shopMembership->pivot->role === 'owner' ? 'shop_owner' : 'salesman')
            : 'customer';

        return [
            ...parent::share($request),
            'auth' => [
                'user' => $user ? [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'preferred_locale' => $user->preferred_locale,
                    'default_retention_days' => $user->default_retention_days,
                    'ai_consent_accepted' => $user->ai_consent_accepted_at !== null,
                    'tryon_credits' => $user->tryon_credits,
                    'portal_role' => $portalRole,
                    'shop_slug' => $shopMembership?->slug,
                    'shop_name' => $shopMembership?->name,
                ] : null,
            ],
            'locale' => $locale,
            'defaultShowroom' => function (): ?array {
                $showroom = Shop::defaultPublicShowroom();

                return $showroom ? ['slug' => $showroom->slug, 'name' => $showroom->name] : null;
            },
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
                'invite_url' => fn () => $request->session()->get('invite_url'),
            ],
            'reverb' => [
                'enabled' => config('broadcasting.default') === 'reverb',
                'key' => config('broadcasting.connections.reverb.key'),
                'host' => config('broadcasting.connections.reverb.options.host'),
                'port' => config('broadcasting.connections.reverb.options.port'),
                'scheme' => config('broadcasting.connections.reverb.options.scheme'),
            ],
        ];
    }
}
