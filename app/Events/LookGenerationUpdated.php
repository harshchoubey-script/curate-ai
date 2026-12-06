<?php

namespace App\Events;

use App\Models\Look;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class LookGenerationUpdated implements ShouldBroadcast
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(
        public readonly Look $look,
    ) {}

    public function broadcastOn(): array
    {
        return [
            new PrivateChannel('user.'.$this->look->user_id),
        ];
    }

    public function broadcastWith(): array
    {
        return [
            'look_id' => $this->look->public_id,
            'generation_status' => $this->look->generation_status->value,
            'generation_provider' => $this->look->generation_provider,
            'generated_image_url' => $this->look->generatedImageUrl(),
        ];
    }
}
