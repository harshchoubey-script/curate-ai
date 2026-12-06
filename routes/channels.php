<?php

use App\Models\ShareCampaign;
use App\Models\ShareParticipant;
use App\Models\ShareRoom;
use App\Models\Shop;
use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('user.{id}', function ($user, $id) {
    return (int) $user->id === (int) $id;
});

Broadcast::channel('shop-staff.{shopId}', function ($user, int $shopId) {
    return $user && Shop::whereKey($shopId)
        ->whereHas('members', fn ($q) => $q->whereKey($user->id))
        ->exists();
});

Broadcast::channel('campaign.owner.{campaignPublicId}', function ($user, string $campaignPublicId) {
    $campaign = ShareCampaign::where('public_id', $campaignPublicId)->first();

    return $campaign && (int) $campaign->user_id === (int) $user->id;
});

Broadcast::channel('room.{roomPublicId}', function ($user, string $roomPublicId) {
    $room = ShareRoom::with('campaign')->where('public_id', $roomPublicId)->first();
    if (! $room) {
        return false;
    }

    if ($user && (int) $room->campaign->user_id === (int) $user->id) {
        return true;
    }

    return false;
});

Broadcast::channel('participant.{participantPublicId}', function ($user, string $participantPublicId) {
    $participant = ShareParticipant::with('campaign')->where('public_id', $participantPublicId)->first();

    return $participant && $user && (int) $participant->campaign->user_id === (int) $user->id;
});
