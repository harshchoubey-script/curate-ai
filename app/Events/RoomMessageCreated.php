<?php

namespace App\Events;

use App\Models\RoomMessage;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class RoomMessageCreated implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public readonly RoomMessage $message,
    ) {}

    public function broadcastOn(): array
    {
        return [
            new PrivateChannel('room.'.$this->message->room->public_id),
            new PrivateChannel('campaign.owner.'.$this->message->campaign->public_id),
        ];
    }

    public function broadcastWith(): array
    {
        return [
            'message' => $this->message->loadMissing(['senderParticipant', 'senderUser', 'room', 'look'])
                ->toArrayForViewer(false, $this->message->campaign->public_id),
        ];
    }
}
