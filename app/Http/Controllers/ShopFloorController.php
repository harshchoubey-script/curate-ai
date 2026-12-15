<?php

namespace App\Http\Controllers;

use App\Events\ShopFloorUpdated;
use App\Models\Product;
use App\Models\Shop;
use App\Models\ShopCustomerItem;
use App\Models\ShopCustomerVisit;
use App\Models\ShopFloorMessage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class ShopFloorController extends Controller
{
    public function index(Request $request, Shop $shop): Response
    {
        $this->authorize('view', $shop);

        $visits = $this->serializeVisitsSummary($shop);
        $selectedId = (int) $request->integer('visit', $visits[0]['id'] ?? 0);
        $selectedVisit = $selectedId > 0
            ? $shop->visits()->whereKey($selectedId)->whereNotNull('verified_at')->first()
            : null;

        if (! $selectedVisit && ! empty($visits)) {
            $selectedVisit = $shop->visits()->whereKey($visits[0]['id'])->first();
        }

        if ($selectedVisit) {
            $selectedVisit->messages()
                ->where('sender_type', 'customer')
                ->whereNull('read_at')
                ->update(['read_at' => now()]);
        }

        $catalogueProducts = $shop->products()
            ->where(function ($q): void {
                $q->whereNull('photo_source')
                    ->orWhere('photo_source', '!=', 'customer_pending')
                    ->orWhereNotNull('photo_path');
            })
            ->orderBy('code')
            ->get()
            ->map(fn (Product $p): array => [
                'id' => $p->id,
                'code' => $p->code,
                'name' => $p->name,
                'category' => $p->category,
                'colour' => $p->colour,
                'rack' => $p->rack,
                'price_inr' => (int) $p->price_inr,
                'available' => (bool) $p->available,
                'photo_url' => route('storefront.photo', [$shop, $p]),
            ])
            ->values()
            ->all();

        $inventory = collect($catalogueProducts)
            ->where('available', true)
            ->map(fn (array $p): array => [
                'id' => $p['id'],
                'code' => $p['code'],
                'name' => $p['name'],
                'colour' => $p['colour'],
                'rack' => $p['rack'],
                'price_inr' => $p['price_inr'],
            ])
            ->values()
            ->all();

        return Inertia::render('Shops/FloorDesk', [
            'shop' => $shop->only('name', 'slug', 'brand_colour'),
            'shopId' => $shop->id,
            'owner' => $request->user()->can('manage', $shop),
            'visits' => $this->serializeVisitsSummary($shop),
            'selectedVisit' => $selectedVisit ? $this->serializeVisitDetail($shop, $selectedVisit) : null,
            'inventory' => $inventory,
            'catalogueProducts' => $catalogueProducts,
            'pendingPhotos' => $this->serializePendingPhotos($shop),
        ]);
    }

    public function lookup(Request $request, Shop $shop): JsonResponse
    {
        $this->authorize('view', $shop);

        $raw = strtoupper(trim((string) $request->query('code', '')));
        if ($raw === '') {
            return response()->json(['message' => 'Enter a Customer ID (e.g. CUST-1042).'], 422);
        }

        $normalized = str_starts_with($raw, 'CUST-') ? $raw : 'CUST-'.$raw;
        $visit = $shop->visits()
            ->whereNotNull('verified_at')
            ->where(fn ($q) => $q->whereRaw('upper(customer_code) = ?', [$raw])
                ->orWhereRaw('upper(customer_code) = ?', [$normalized]))
            ->first();

        if (! $visit) {
            return response()->json(['message' => "No verified customer found for ID \"{$raw}\"."], 404);
        }

        $visit->messages()
            ->where('sender_type', 'customer')
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return response()->json([
            'visits' => $this->serializeVisitsSummary($shop),
            'selectedVisit' => $this->serializeVisitDetail($shop, $visit),
        ]);
    }

    public function visit(Request $request, Shop $shop, ShopCustomerVisit $visit): JsonResponse
    {
        $this->authorize('view', $shop);
        abort_unless($visit->verified_at !== null, 404);

        $visit->messages()
            ->where('sender_type', 'customer')
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return response()->json([
            'visits' => $this->serializeVisitsSummary($shop),
            'selectedVisit' => $this->serializeVisitDetail($shop, $visit),
        ]);
    }

    public function updateItemStatus(
        Request $request,
        Shop $shop,
        ShopCustomerVisit $visit,
        ShopCustomerItem $item,
    ): JsonResponse {
        $this->authorize('view', $shop);

        $data = $request->validate([
            'salesman_status' => ['required', 'in:pending,fetching,ready,tried,sold'],
        ]);

        $item->update(['salesman_status' => $data['salesman_status']]);
        ShopFloorUpdated::forShop($shop, $visit->customer_code, 'item_status');

        return response()->json([
            'selectedVisit' => $this->serializeVisitDetail($shop, $visit->fresh()),
        ]);
    }

    public function updateTrialRoom(Request $request, Shop $shop, ShopCustomerVisit $visit): JsonResponse
    {
        $this->authorize('view', $shop);
        abort_unless($visit->shop_id === $shop->id && $visit->verified_at !== null, 404);

        $data = $request->validate([
            'trial_room' => ['nullable', 'string', 'max:60'],
            'trial_room_status' => ['required', 'in:none,queued,ready,in_room'],
        ]);

        $visit->update([
            'trial_room' => trim((string) ($data['trial_room'] ?? '')) ?: null,
            'trial_room_status' => $data['trial_room_status'],
        ]);

        ShopFloorUpdated::forShop($shop, $visit->customer_code, 'trial_room');

        return response()->json([
            'visits' => $this->serializeVisitsSummary($shop),
            'selectedVisit' => $this->serializeVisitDetail($shop, $visit->fresh()),
        ]);
    }

    public function sendMessage(Request $request, Shop $shop, ShopCustomerVisit $visit): JsonResponse
    {
        $this->authorize('view', $shop);
        abort_unless($visit->verified_at !== null, 404);

        $data = $request->validate([
            'body' => ['required', 'string', 'max:600'],
            'product_code' => ['nullable', 'string', 'max:64'],
        ]);

        $product = null;
        if (! empty($data['product_code'])) {
            $product = $shop->products()->where('code', $data['product_code'])->first();
        }

        $visit->messages()->create([
            'shop_id' => $shop->id,
            'sender_type' => 'salesman',
            'sender_user_id' => $request->user()->id,
            'product_id' => $product?->id,
            'body' => trim($data['body']),
        ]);

        ShopFloorUpdated::forShop($shop, $visit->customer_code, 'message');

        return response()->json([
            'selectedVisit' => $this->serializeVisitDetail($shop, $visit->fresh()),
        ], 201);
    }

    private function serializeVisitsSummary(Shop $shop): array
    {
        // Strictly omit customer name & phone (PII is owner-only, never exposed to salesmen).
        return $shop->visits()
            ->whereNotNull('verified_at')
            ->withCount([
                'items as cart_count' => fn ($q) => $q->where('in_cart', true),
                'items as liked_count' => fn ($q) => $q->where('liked', true),
                'messages as unread_count' => fn ($q) => $q->where('sender_type', 'customer')->whereNull('read_at'),
            ])
            ->orderByDesc('last_active_at')
            ->orderByDesc('id')
            ->get()
            ->map(fn (ShopCustomerVisit $v): array => [
                'id' => $v->id,
                'customer_code' => $v->customer_code,
                'budget_label' => $v->budgetLabel(),
                'preferred_colour' => $v->preferred_colour,
                'preferred_category' => $v->preferred_category,
                'status' => $v->status,
                'trial_room' => $v->trial_room,
                'trial_room_status' => $v->trial_room_status ?: 'none',
                'cart_count' => (int) $v->cart_count,
                'liked_count' => (int) $v->liked_count,
                'unread_count' => (int) $v->unread_count,
                'last_active_at' => $v->last_active_at?->toIso8601String(),
            ])
            ->values()
            ->all();
    }

    private function serializeVisitDetail(Shop $shop, ShopCustomerVisit $visit): array
    {
        $items = $visit->items()->with('product')->get();

        $mapItem = fn (ShopCustomerItem $item): array => [
            'id' => $item->id,
            'product_id' => $item->product->id,
            'code' => $item->product->code,
            'name' => $item->product->name,
            'category' => $item->product->category,
            'colour' => $item->product->colour,
            'rack' => $item->product->rack,
            'price_inr' => $item->product->price_inr,
            'photo_url' => route('storefront.photo', [$shop, $item->product]),
            'liked' => $item->liked,
            'in_cart' => $item->in_cart,
            'salesman_status' => $item->salesman_status,
        ];

        $cartItems = $items->where('in_cart', true)->map($mapItem)->values()->all();
        $likedItems = $items->where('liked', true)->map($mapItem)->values()->all();

        $messages = $visit->messages()
            ->with(['product', 'sender:id,name'])
            ->orderBy('id')
            ->get()
            ->map(fn (ShopFloorMessage $msg): array => [
                'id' => $msg->id,
                'sender_type' => $msg->sender_type,
                'sender_label' => $msg->sender_type === 'customer'
                    ? $visit->customer_code
                    : ($msg->sender?->name ?: 'Floor Staff'),
                'body' => $msg->body,
                'created_at' => $msg->created_at?->toIso8601String(),
                'product' => $msg->product ? [
                    'id' => $msg->product->id,
                    'code' => $msg->product->code,
                    'name' => $msg->product->name,
                    'colour' => $msg->product->colour,
                    'rack' => $msg->product->rack,
                    'price_inr' => $msg->product->price_inr,
                    'photo_url' => route('storefront.photo', [$shop, $msg->product]),
                ] : null,
            ])
            ->values()
            ->all();

        // Privacy boundary: never expose customer phone or name to floor salesmen.
        return [
            'id' => $visit->id,
            'customer_code' => $visit->customer_code,
            'budget_label' => $visit->budgetLabel(),
            'preferred_colour' => $visit->preferred_colour,
            'preferred_category' => $visit->preferred_category,
            'status' => $visit->status,
            'trial_room' => $visit->trial_room,
            'trial_room_status' => $visit->trial_room_status ?: 'none',
            'last_active_at' => $visit->last_active_at?->toIso8601String(),
            'cart_items' => $cartItems,
            'liked_items' => $likedItems,
            'messages' => $messages,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function serializePendingPhotos(Shop $shop): array
    {
        return $shop->products()
            ->where('photo_source', 'customer_pending')
            ->whereNotNull('pending_photo_path')
            ->latest('updated_at')
            ->get()
            ->map(fn (Product $p): array => [
                'code' => $p->code,
                'barcode' => $p->barcode,
                'name' => $p->name,
                'rack' => $p->rack,
                'price_inr' => $p->price_inr,
                'photo_url' => route('storefront.photo', [$shop, $p]),
            ])
            ->values()
            ->all();
    }
}
