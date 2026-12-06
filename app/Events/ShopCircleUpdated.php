<?php

namespace App\Events;

use App\Models\ShopCircleRoom;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ShopCircleUpdated implements ShouldBroadcastNow
{
    use Dispatchable;
    use InteractsWithSockets;
    use SerializesModels;

    public function __construct(
        public readonly string $roomPublicId,
        public readonly string $eventType = 'message',
    ) {}

    public static function forRoom(ShopCircleRoom $room, string $eventType = 'message'): self
    {
        return new self((string) $room->public_id, $eventType);
    }

    /**
     * @return array<int, Channel>
     */
    public function broadcastOn(): array
    {
        return [new Channel("circle-room.{$this->roomPublicId}")];
    }

    public function broadcastAs(): string
    {
        return 'circle.updated';
    }

    /**
     * @return array{room_id: string, event_type: string, timestamp: string}
     */
    public function broadcastWith(): array
    {
        return [
            'room_id' => $this->roomPublicId,
            'event_type' => $this->eventType,
            'timestamp' => now()->toIso8601String(),
        ];
    }
}
