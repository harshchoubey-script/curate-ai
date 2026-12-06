<?php

namespace App\Services\Sharing;

use App\Enums\ApprovalStatus;
use App\Models\ShareCampaign;
use App\Models\ShareParticipant;
use Illuminate\Http\Request;

class GuestSessionResolver
{
    public static function cookieName(ShareCampaign $campaign): string
    {
        return 'curate_guest_'.$campaign->public_id;
    }

    public function resolve(Request $request, ShareCampaign $campaign): ?ShareParticipant
    {
        if (! $campaign->isAccessible()) {
            return null;
        }

        $rawToken = $request->cookie(self::cookieName($campaign));
        if (! is_string($rawToken) || $rawToken === '') {
            return null;
        }

        $hash = hash('sha256', $rawToken);

        return ShareParticipant::query()
            ->with('room')
            ->where('share_campaign_id', $campaign->id)
            ->where('session_token_hash', $hash)
            ->first();
    }

    public function resolveApproved(Request $request, ShareCampaign $campaign): ?ShareParticipant
    {
        $participant = $this->resolve($request, $campaign);
        if (! $participant || $participant->approval_status !== ApprovalStatus::Approved || ! $participant->share_room_id) {
            return null;
        }

        return $participant;
    }
}
