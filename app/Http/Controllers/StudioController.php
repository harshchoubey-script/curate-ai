<?php

namespace App\Http\Controllers;

use App\Models\Look;
use App\Models\PersonalPhoto;
use App\Models\ShareCampaign;
use App\Models\Shop;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class StudioController extends Controller
{
    public function home(Request $request): Response|RedirectResponse
    {
        if ($redirect = $this->redirectToShowroom($request)) {
            return $redirect;
        }

        return Inertia::render('Landing', [
            'isAuthenticated' => $request->user() !== null,
        ]);
    }

    public function studio(Request $request): Response|RedirectResponse
    {
        if ($redirect = $this->redirectToShowroom($request)) {
            return $redirect;
        }
        if (! $request->user()) {
            return redirect()->route('login');
        }

        $user = $request->user();

        $personalPhotos = $user->personalPhotos()
            ->latest()
            ->get()
            ->map(fn (PersonalPhoto $photo): array => [
                'id' => $photo->public_id,
                'label' => $photo->label,
                'consent_subject_type' => $photo->consent_subject_type,
                'url' => $photo->signedUrl(),
                'expires_at' => $photo->expires_at?->toIso8601String(),
                'created_at' => $photo->created_at?->toIso8601String(),
            ]);

        $looks = $user->looks()
            ->with('personalPhoto')
            ->withCount('shareCampaigns')
            ->latest()
            ->get()
            ->map(fn (Look $look): array => $this->serializeLook($look));

        return Inertia::render('Studio/Index', [
            'personalPhotos' => $personalPhotos,
            'looks' => $looks,
            'activeCampaigns' => $this->serializeActiveCampaigns($user),
        ]);
    }

    public function myTray(Request $request): Response|RedirectResponse
    {
        if ($redirect = $this->redirectToShowroom($request)) {
            return $redirect;
        }
        if (! $request->user()) {
            return redirect()->route('login');
        }

        $user = $request->user();

        $looks = $user->looks()
            ->with(['personalPhoto', 'shareCampaigns'])
            ->latest()
            ->get()
            ->map(fn (Look $look): array => $this->serializeLook($look));

        $campaigns = $user->shareCampaigns()
            ->withCount(['participants', 'rooms', 'messages'])
            ->latest()
            ->get()
            ->map(fn (ShareCampaign $c): array => [
                'id' => $c->public_id,
                'title' => $c->title,
                'sharing_mode' => $c->sharing_mode->value,
                'is_revoked' => $c->is_revoked,
                'participants_count' => $c->participants_count,
                'rooms_count' => $c->rooms_count,
                'messages_count' => $c->messages_count,
                'created_at' => $c->created_at?->toIso8601String(),
            ]);

        return Inertia::render('MyTray/Index', [
            'looks' => $looks,
            'campaigns' => $campaigns,
            'activeCampaigns' => $this->serializeActiveCampaigns($user),
        ]);
    }

    private function serializeActiveCampaigns($user): array
    {
        return $user->shareCampaigns()
            ->with(['rooms', 'looks'])
            ->where('is_revoked', false)
            ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))
            ->latest()
            ->get()
            ->map(fn (ShareCampaign $c): array => [
                'id' => $c->public_id,
                'title' => $c->title,
                'sharing_mode' => $c->sharing_mode->value,
                'invite_url' => $c->inviteUrl(),
                'rooms_count' => $c->rooms->count(),
                'look_ids' => $c->looks->pluck('public_id')->values()->all(),
                'rooms' => $c->rooms->map(fn ($r): array => [
                    'id' => $r->public_id,
                    'name' => $r->name,
                ])->values()->all(),
            ])
            ->values()
            ->all();
    }

    private function serializeLook(Look $look): array
    {
        return [
            'id' => $look->public_id,
            'title' => $look->title,
            'category' => $look->category,
            'personal_photo_url' => $look->personalPhoto?->signedUrl(),
            'product_image_url' => $look->productImageUrl(),
            'generated_image_url' => $look->generatedImageUrl(),
            'generation_status' => $look->generation_status->value,
            'generation_provider' => $look->generation_provider,
            'generation_meta' => $look->generation_meta,
            'shop_name' => $look->shop_name,
            'price_inr' => $look->price_inr,
            'notes' => $look->notes,
            'is_shortlisted' => $look->is_shortlisted,
            'is_pinned_compare' => $look->is_pinned_compare,
            'share_campaigns_count' => $look->share_campaigns_count ?? $look->shareCampaigns->count(),
            'created_at' => $look->created_at?->toIso8601String(),
        ];
    }

    private function redirectToShowroom(Request $request): ?RedirectResponse
    {
        $user = $request->user();
        if ($user) {
            $memberShop = $user->shops()->orderByRaw("case when shop_members.role = 'owner' then 0 else 1 end")->first();
            if ($memberShop) {
                $route = $memberShop->pivot->role === 'owner' ? 'shops.owner' : 'shops.floor';

                return redirect()->route($route, $memberShop);
            }
        }

        $showroom = Shop::defaultPublicShowroom();
        if ($showroom) {
            return redirect()->route('storefront.catalogue', $showroom);
        }

        return null;
    }
}
