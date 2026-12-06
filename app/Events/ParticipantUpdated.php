<?php

namespace App\Events;

use App\Models\ShareParticipant;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ParticipantUpdated implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public readonly ShareParticipant $participant,
    ) {}

    public function broadcastOn(): array
    {
        return [
            new PrivateChannel('campaign.owner.'.$this->participant->campaign->public_id),
            new PrivateChannel('participant.'.$this->participant->public_id),
        ];
    }

    public function broadcastWith(): array
    {
        return [
            'participant_id' => $this->participant->public_id,
            'approval_status' => $this->participant->approval_status->value,
            'room_id' => $this->participant->room?->public_id,
        ];
    }
}
