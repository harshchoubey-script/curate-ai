<?php

namespace App\Services;

use App\Models\Shop;
use App\Models\ShopCircleMessage;
use App\Models\ShopCircleRoom;
use App\Models\ShopCircleSummary;
use App\Models\ShopCustomerVisit;
use App\Models\ShopPreview;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;

class ShopCircleService
{
    public function ensureDefaultRooms(Shop $shop, ShopCustomerVisit $visit): void
    {
        if ($visit->circleRooms()->exists()) {
            return;
        }

        $visit->circleRooms()->create([
            'shop_id' => $shop->id,
            'room_type' => 'group',
            'name' => 'Family & Friends Group',
            'invite_token' => Str::random(32),
        ]);

        $visit->circleRooms()->create([
            'shop_id' => $shop->id,
            'room_type' => 'direct',
            'name' => 'Private 1-on-1 Side Chat',
            'invite_token' => Str::random(32),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeCircleState(Shop $shop, ShopCustomerVisit $visit): array
    {
        $this->ensureDefaultRooms($shop, $visit);

        $rooms = $visit->circleRooms()
            ->with(['messages.product'])
            ->orderBy('id')
            ->get()
            ->map(fn (ShopCircleRoom $room): array => $this->serializeRoom($shop, $room, false))
            ->values()
            ->all();

        $summaries = $visit->circleSummaries()
            ->with('room:id,public_id,name')
            ->orderByDesc('id')
            ->take(8)
            ->get()
            ->map(fn (ShopCircleSummary $sum): array => [
                'id' => $sum->id,
                'scope_type' => $sum->scope_type,
                'room_id' => $sum->room?->public_id,
                'room_name' => $sum->room?->name ?? 'All Family & Friends',
                'summary_text' => $sum->summary_text,
                'explicit_votes' => $sum->explicit_votes_json,
                'inferred_sentiment' => $sum->inferred_sentiment_json,
                'highlights' => $sum->highlights_json ?? [],
                'message_count' => $sum->message_count,
                'created_at' => $sum->created_at?->toIso8601String(),
            ])
            ->values()
            ->all();

        return [
            'rooms' => $rooms,
            'summaries' => $summaries,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeGuestRoom(ShopCircleRoom $room): array
    {
        $room->loadMissing(['shop', 'visit', 'messages.product']);

        return [
            ...$this->serializeRoom($room->shop, $room, true),
            'shopper_label' => $room->visit?->name ?: ($room->visit?->customer_code ?? 'Shopper'),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeRoom(Shop $shop, ShopCircleRoom $room, bool $forGuest = false): array
    {
        $messages = $room->messages->sortBy('id')->values();
        $previewIds = $messages->pluck('preview_public_id')
            ->merge(
                $messages->flatMap(fn (ShopCircleMessage $m) => collect($m->comparison_items_json ?? [])->pluck('preview_id')),
            )
            ->filter()
            ->unique()
            ->all();
        $previews = $previewIds
            ? ShopPreview::whereIn('public_id', $previewIds)
                ->where('expires_at', '>', now())
                ->whereNotNull('result_path')
                ->get()
                ->keyBy('public_id')
            : collect();

        $participants = $messages
            ->where('sender_type', 'guest')
            ->pluck('sender_name')
            ->unique()
            ->values()
            ->all();

        return [
            'id' => $room->public_id,
            'room_type' => $room->room_type,
            'name' => $room->name,
            'invite_url' => route('storefront.circle.guest', ['token' => $room->invite_token]),
            'participants' => $participants,
            'messages' => $messages->map(function (ShopCircleMessage $msg) use ($shop, $room, $previews, $forGuest): array {
                $preview = $msg->preview_public_id ? $previews->get($msg->preview_public_id) : null;
                $comparisonItems = collect($msg->comparison_items_json ?? [])->map(function (array $item) use ($previews): array {
                    $itemPreview = ! empty($item['preview_id']) ? $previews->get($item['preview_id']) : null;

                    return [
                        'label' => $item['label'] ?? 'Option',
                        'code' => $item['code'] ?? '',
                        'name' => $item['name'] ?? '',
                        'price_inr' => (int) ($item['price_inr'] ?? 0),
                        'image_url' => $itemPreview
                            ? URL::temporarySignedRoute('storefront.shared', $itemPreview->expires_at, ['preview' => $itemPreview])
                            : ($item['photo_url'] ?? ''),
                        'product_url' => $item['product_url'] ?? '',
                    ];
                })->values()->all();

                return [
                    'id' => $msg->id,
                    'sender_type' => $msg->sender_type,
                    'sender_name' => $msg->sender_name,
                    'body' => $msg->body,
                    'audio_url' => $msg->audio_path
                        ? ($forGuest
                            ? route('storefront.circle.guest.audio', ['token' => $room->invite_token, 'message' => $msg->id])
                            : route('storefront.circle.audio', ['shop' => $shop, 'message' => $msg->id]))
                        : null,
                    'duration_seconds' => $msg->duration_seconds,
                    'transcript' => $msg->transcript,
                    'translated_text' => $msg->translated_text,
                    'audio_locale' => $msg->audio_locale,
                    'vote_value' => $msg->vote_value,
                    'reactions' => $msg->reactions_json ?? [],
                    'comparison_items' => $comparisonItems,
                    'comparison_votes' => $msg->comparison_votes_json ?? [],
                    'created_at' => $msg->created_at?->toIso8601String(),
                    'product' => $msg->product ? [
                        'code' => $msg->product->code,
                        'name' => $msg->product->name,
                        'colour' => $msg->product->colour,
                        'price_inr' => $msg->product->price_inr,
                        'photo_url' => route('storefront.photo', [$shop, $msg->product]),
                        'url' => route('storefront.product', [$shop, $msg->product]),
                    ] : null,
                    'preview_image_url' => $preview
                        ? URL::temporarySignedRoute('storefront.shared', $preview->expires_at, ['preview' => $preview])
                        : null,
                ];
            })->all(),
        ];
    }
}
