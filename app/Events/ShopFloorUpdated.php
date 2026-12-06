<?php

namespace App\Events;

use App\Models\Shop;
use Illuminate\Broadcasting\Channel;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class ShopFloorUpdated implements ShouldBroadcastNow
{
    use Dispatchable;
    use InteractsWithSockets;
    use SerializesModels;

    public function __construct(
        public readonly int $shopId,
        public readonly string $shopSlug,
        public readonly string $customerCode,
        public readonly string $eventType = 'floor_sync',
    ) {}

    public static function forShop(Shop $shop, string $customerCode, string $eventType = 'floor_sync'): self
    {
        return new self($shop->id, $shop->slug, $customerCode, $eventType);
    }

    /**
     * @return array<int, Channel>
     */
    public function broadcastOn(): array
    {
        return [
            new PrivateChannel("shop-staff.{$this->shopId}"),
            new Channel("shop-visit.{$this->shopSlug}.{$this->customerCode}"),
        ];
    }

    public function broadcastAs(): string
    {
        return 'floor.updated';
    }

    /**
     * @return array{customer_code: string, event_type: string, timestamp: string}
     */
    public function broadcastWith(): array
    {
        return [
            'customer_code' => $this->customerCode,
            'event_type' => $this->eventType,
            'timestamp' => now()->toIso8601String(),
        ];
    }
}
