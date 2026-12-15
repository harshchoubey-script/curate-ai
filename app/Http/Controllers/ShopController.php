<?php

namespace App\Http\Controllers;

use App\Enums\GenerationStatus;
use App\Models\Product;
use App\Models\Shop;
use App\Models\ShopCustomerItem;
use App\Models\ShopCustomerVisit;
use App\Models\ShopEnquiry;
use App\Models\ShopPurchaseConfirmation;
use App\Models\User;
use App\Services\AI\OwnerInventoryInsightService;
use App\Services\Privacy\MediaStorageService;
use App\Support\ShowroomGarmentCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use ZipArchive;

class ShopController extends Controller
{
    public function index(Request $request): Response|RedirectResponse
    {
        $shops = Shop::whereHas('members', fn ($query) => $query->whereKey($request->user()->id))
            ->withCount('products')
            ->orderBy('name')
            ->get(['id', 'slug', 'name', 'brand_colour', 'brand_tagline', 'industry_preset']);

        if ($shops->count() === 1 && ! $request->boolean('manage')) {
            $shop = $shops->first();

            return redirect()->route(
                $request->user()->can('manage', $shop) ? 'shops.owner' : 'shops.floor',
                $shop,
            );
        }

        return Inertia::render('Shops/Index', [
            'shops' => $shops->map(fn (Shop $shop): array => $shop->only('name', 'slug', 'brand_colour', 'brand_tagline', 'industry_preset', 'products_count') + [
                'resolved_tagline' => $shop->resolvedTagline(),
                'storefront_url' => route('storefront.catalogue', $shop),
                'owner_url' => $request->user()->can('manage', $shop)
                    ? route('shops.owner', $shop)
                    : route('shops.floor', $shop),
            ]),
            'industryPresets' => collect(Shop::INDUSTRY_PRESETS)
                ->map(fn (array $preset, string $key): array => [
                    'key' => $key,
                    'label' => $preset['label'],
                    'tagline' => $preset['tagline'],
                    'brand_colour' => $preset['brand_colour'],
                ])
                ->values()
                ->all(),
        ]);
    }

    public function store(Request $request, MediaStorageService $media): RedirectResponse
    {
        $request->merge(['slug' => strtolower((string) $request->input('slug'))]);
        $data = $request->validate([
            ...$this->settingsRules(),
            'slug' => ['required', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/D', 'max:64', 'unique:shops,slug'],
            'industry_preset' => ['sometimes', Rule::in(array_keys(Shop::INDUSTRY_PRESETS))],
            'brand_tagline' => ['sometimes', 'nullable', 'string', 'max:180'],
            'seed_sample_catalogue' => ['sometimes', 'boolean'],
        ]);

        $presetKey = $data['industry_preset'] ?? 'ethnic_bridal';
        $seedCatalogue = (bool) ($data['seed_sample_catalogue'] ?? false);

        $shop = DB::transaction(function () use ($data, $presetKey, $seedCatalogue, $request, $media): Shop {
            $shopPayload = [
                'name' => $data['name'],
                'slug' => $data['slug'],
                'whatsapp_number' => $data['whatsapp_number'],
                'brand_colour' => $data['brand_colour'],
                'monthly_limit' => $data['monthly_limit'],
                'industry_preset' => $presetKey,
                'brand_tagline' => trim((string) ($data['brand_tagline'] ?? '')) ?: null,
            ];

            if (array_key_exists('industry_preset', $data) && isset(Shop::INDUSTRY_PRESETS[$presetKey])) {
                $shopPayload['feature_flags_json'] = array_merge(
                    Shop::DEFAULT_FEATURE_FLAGS,
                    Shop::INDUSTRY_PRESETS[$presetKey]['feature_flags'],
                );
            }

            if ($seedCatalogue) {
                $vpaPrefix = preg_replace('/[^a-z0-9]/i', '', $data['slug']) ?: 'showroom';
                $shopPayload['upi_id'] = "{$vpaPrefix}@upi";
                $shopPayload['upi_payee_name'] = $data['name'];
            }

            $shop = Shop::create($shopPayload);
            $shop->members()->attach($request->user()->id, ['role' => 'owner']);

            if ($seedCatalogue) {
                $shop->increment('credit_balance', max(15, min(50, (int) $data['monthly_limit'])));
                $this->seedStarterCatalogueForPitch($shop, $request->user(), $media);
            }

            return $shop;
        });

        return to_route('shops.show', $shop)->with('success', 'Showroom created. Publish your first product to get its QR tag.');
    }

    public function show(Request $request, Shop $shop): Response
    {
        $this->authorize('view', $shop);
        $owner = $request->user()->can('manage', $shop);
        $products = $shop->products()->withCount([
            'previews as tryons' => fn ($q) => $q->where('status', GenerationStatus::Completed->value),
            'enquiries as confirmed' => fn ($q) => $q->whereNotNull('confirmed_at'),
            'enquiries as sales' => fn ($q) => $q->whereNotNull('sold_at'),
        ])->orderByDesc('id')->paginate(15, ['*'], 'catalogue_page')->withQueryString()
            ->through(fn (Product $product) => $product->publicDetails($shop) + $product->only('rack', 'whatsapp_clicks', 'tryons', 'confirmed', 'sales'));
        $enquiries = $shop->enquiries()->with(['product:id,name,code', 'handler:id,name'])
            ->orderByDesc('shop_enquiries.id')->paginate(15, ['shop_enquiries.*'], 'enquiries_page')->withQueryString()
            ->through(fn (ShopEnquiry $entry) => [
                ...$entry->only('id', 'name', 'contact', 'status', 'created_at'),
                'product' => $entry->product->only('name', 'code'),
                'handler' => $entry->handler?->name,
            ]);

        return Inertia::render('Shops/Dashboard', [
            'shop' => $shop->only('name', 'slug', 'whatsapp_number', 'brand_colour', 'monthly_limit', 'credit_balance') + [
                'pos_api_key' => $owner ? ($shop->pos_api_key ?: null) : null,
                'pos_sync_url' => $owner ? url("/api/shops/{$shop->slug}/pos/sync") : null,
                'pos_billed_url' => $owner ? url("/api/shops/{$shop->slug}/pos/billed") : null,
            ],
            'owner' => $owner,
            'usage' => $shop->monthlyUsage(),
            'totals' => [
                'tryons' => $shop->previews()->where('status', GenerationStatus::Completed->value)->count(),
                'clicks' => (int) $shop->products()->sum('whatsapp_clicks'),
                'confirmed' => $shop->enquiries()->whereNotNull('confirmed_at')->count(),
                'sales' => $shop->enquiries()->whereNotNull('sold_at')->count(),
            ],
            'products' => $products,
            'enquiries' => $enquiries,
            'members' => $owner ? $shop->members()->orderBy('name')->get()->map(fn (User $user) => [
                ...$user->only('id', 'name', 'email'), 'role' => $user->pivot->role,
            ]) : [],
        ]);
    }

    public function ownerDashboard(Request $request, Shop $shop): Response
    {
        $this->authorize('manage', $shop);

        $visits = $shop->visits()
            ->whereNotNull('verified_at')
            ->with(['items.product'])
            ->withCount('messages')
            ->orderByDesc('last_active_at')
            ->orderByDesc('id')
            ->get();

        $allItems = $visits->flatMap->items;
        $cartItems = $allItems->where('in_cart', true);
        $likedItems = $allItems->where('liked', true);

        $cartValue = (int) $cartItems->sum(fn (ShopCustomerItem $item) => $item->product?->price_inr ?? 0);
        $salesRevenue = (int) $shop->enquiries()
            ->whereNotNull('sold_at')
            ->with('product:id,price_inr')
            ->get()
            ->sum(fn (ShopEnquiry $enquiry) => $enquiry->product?->price_inr ?? 0);

        $days = collect(range(6, 0))->map(function (int $daysAgo) use ($shop, $visits): array {
            $date = now()->subDays($daysAgo)->startOfDay();
            $next = (clone $date)->addDay();

            return [
                'date' => $date->toDateString(),
                'label' => $date->format('D'),
                'visits' => $visits->filter(fn (ShopCustomerVisit $v) => $v->verified_at && $v->verified_at->between($date, $next))->count(),
                'tryons' => $shop->previews()
                    ->where('status', GenerationStatus::Completed->value)
                    ->whereBetween('shop_previews.created_at', [$date, $next])
                    ->count(),
                'sales' => $shop->enquiries()
                    ->whereNotNull('sold_at')
                    ->whereBetween('sold_at', [$date, $next])
                    ->count(),
            ];
        })->values()->all();

        $colourCounts = [];
        foreach ($visits as $visit) {
            if ($visit->preferred_colour) {
                $colourCounts[$visit->preferred_colour] = ($colourCounts[$visit->preferred_colour] ?? 0) + 1;
            }
        }
        foreach ($allItems as $item) {
            $col = $item->product?->colour;
            if ($col) {
                $colourCounts[$col] = ($colourCounts[$col] ?? 0) + 1;
            }
        }
        arsort($colourCounts);
        $colourDemand = collect($colourCounts)
            ->take(6)
            ->map(fn (int $count, string $colour): array => ['colour' => $colour, 'count' => $count])
            ->values()
            ->all();

        $budgetDemand = [
            ['label' => 'Under ₹6k', 'count' => $visits->filter(fn (ShopCustomerVisit $v) => $v->budget_max !== null && $v->budget_max <= 6000)->count()],
            ['label' => '₹6k – ₹15k', 'count' => $visits->filter(fn (ShopCustomerVisit $v) => ($v->budget_min ?? 0) >= 6000 && ($v->budget_max ?? 0) <= 15000)->count()],
            ['label' => '₹15k – ₹25k', 'count' => $visits->filter(fn (ShopCustomerVisit $v) => ($v->budget_min ?? 0) >= 15000 && ($v->budget_max ?? 0) <= 25000)->count()],
            ['label' => '₹25k+', 'count' => $visits->filter(fn (ShopCustomerVisit $v) => ($v->budget_min ?? 0) >= 25000)->count()],
        ];

        $categoryCounts = [];
        foreach ($allItems as $item) {
            $cat = $item->product?->category;
            if ($cat) {
                $categoryCounts[$cat] = ($categoryCounts[$cat] ?? 0) + 1;
            }
        }
        arsort($categoryCounts);
        $categoryDemand = collect($categoryCounts)
            ->map(fn (int $count, string $category): array => ['category' => $category, 'count' => $count])
            ->values()
            ->all();

        $origin = rtrim((string) config('curate.storefront_origin'), '/');
        $storefrontUrl = $origin !== ''
            ? $origin.route('storefront.catalogue', $shop, false)
            : route('storefront.catalogue', $shop);

        $customers = $visits->map(fn (ShopCustomerVisit $visit): array => [
            'id' => $visit->id,
            'customer_code' => $visit->customer_code,
            'name' => $visit->name ?: 'Walk-in Guest',
            'phone' => $visit->phone,
            'budget_label' => $visit->budgetLabel(),
            'preferred_colour' => $visit->preferred_colour,
            'preferred_category' => $visit->preferred_category,
            'verified_at' => $visit->verified_at?->toIso8601String(),
            'last_active_at' => $visit->last_active_at?->toIso8601String(),
            'messages_count' => (int) $visit->messages_count,
            'liked_items' => $visit->items->where('liked', true)->map(fn (ShopCustomerItem $i): array => [
                'code' => $i->product->code,
                'name' => $i->product->name,
                'rack' => $i->product->rack,
                'price_inr' => $i->product->price_inr,
            ])->values()->all(),
            'cart_items' => $visit->items->where('in_cart', true)->map(fn (ShopCustomerItem $i): array => [
                'code' => $i->product->code,
                'name' => $i->product->name,
                'rack' => $i->product->rack,
                'price_inr' => $i->product->price_inr,
                'salesman_status' => $i->salesman_status,
            ])->values()->all(),
            'cart_value_inr' => (int) $visit->items->where('in_cart', true)->sum(fn (ShopCustomerItem $i) => $i->product->price_inr),
        ])->values()->all();

        $stockItems = $shop->products()
            ->withCount([
                'previews as tryons_count' => fn ($q) => $q->where('status', GenerationStatus::Completed->value),
            ])
            ->orderBy('stock_qty')
            ->orderByDesc('id')
            ->get()
            ->map(fn (Product $p): array => $this->serializeStockRow($shop, $p))
            ->values()
            ->all();

        $pendingPhotos = $shop->products()
            ->where('photo_source', 'customer_pending')
            ->whereNotNull('pending_photo_path')
            ->latest('updated_at')
            ->get()
            ->map(fn (Product $p): array => [
                'code' => $p->code,
                'barcode' => $p->barcode,
                'name' => $p->name,
                'category' => $p->category,
                'rack' => $p->rack,
                'price_inr' => (int) $p->price_inr,
                'photo_url' => route('storefront.photo', [$shop, $p]),
                'created_at' => $p->created_at?->toIso8601String(),
            ])
            ->values()
            ->all();

        $upiOrders = $shop->purchaseConfirmations()
            ->with(['product:id,code,name', 'visit:id,customer_code,name,phone'])
            ->orderByDesc('id')
            ->take(40)
            ->get()
            ->map(fn (ShopPurchaseConfirmation $c): array => $this->serializePaymentRow($c))
            ->values()
            ->all();

        return Inertia::render('Shops/OwnerDashboard', [
            'shop' => $shop->only('name', 'slug', 'whatsapp_number', 'upi_id', 'upi_payee_name', 'brand_colour', 'monthly_limit', 'credit_balance') + [
                'feature_flags' => $shop->resolvedFeatureFlags(),
                'brand_tagline' => $shop->brand_tagline,
                'industry_preset' => $shop->industry_preset ?? 'ethnic_bridal',
            ],
            'industryPresets' => collect(Shop::INDUSTRY_PRESETS)
                ->map(fn (array $preset, string $key): array => [
                    'key' => $key,
                    'label' => $preset['label'],
                    'tagline' => $preset['tagline'],
                    'brand_colour' => $preset['brand_colour'],
                ])
                ->values()
                ->all(),
            'storefrontUrl' => $storefrontUrl,
            'kpis' => [
                'verified_visits' => $visits->count(),
                'total_cart_items' => $cartItems->count(),
                'total_likes' => $likedItems->count(),
                'cart_value_inr' => $cartValue,
                'completed_tryons' => $shop->previews()->where('status', GenerationStatus::Completed->value)->count(),
                'whatsapp_clicks' => (int) $shop->products()->sum('whatsapp_clicks'),
                'confirmed_enquiries' => $shop->enquiries()->whereNotNull('confirmed_at')->count(),
                'confirmed_sales' => $shop->enquiries()->whereNotNull('sold_at')->count(),
                'sales_revenue_inr' => $salesRevenue,
                'monthly_usage' => $shop->monthlyUsage(),
                'products_count' => $shop->products()->count(),
                'low_stock_count' => $shop->products()->whereColumn('stock_qty', '<=', 'low_stock_threshold')->count(),
                'pending_upi_count' => $shop->purchaseConfirmations()->where('payment_method', 'upi_qr')->where('payment_status', 'upi_submitted')->count(),
            ],
            'dailyTrend' => $days,
            'colourDemand' => $colourDemand,
            'budgetDemand' => $budgetDemand,
            'categoryDemand' => $categoryDemand,
            'funnel' => [
                ['stage' => 'Verified Visits', 'count' => $visits->count()],
                ['stage' => 'Liked Pieces', 'count' => $visits->filter(fn ($v) => $v->items->where('liked', true)->isNotEmpty())->count()],
                ['stage' => 'Added to Cart', 'count' => $visits->filter(fn ($v) => $v->items->where('in_cart', true)->isNotEmpty())->count()],
                ['stage' => 'Hold Enquiries', 'count' => $shop->enquiries()->count()],
                ['stage' => 'Confirmed Sales', 'count' => $shop->enquiries()->whereNotNull('sold_at')->count()],
            ],
            'customers' => $customers,
            'stockItems' => $stockItems,
            'pendingPhotos' => $pendingPhotos,
            'upiOrders' => $upiOrders,
            'inventoryInsights' => app(OwnerInventoryInsightService::class)->analyze($shop),
        ]);
    }

    public function aiInventoryInsights(Request $request, Shop $shop, OwnerInventoryInsightService $insights): JsonResponse
    {
        $this->authorize('manage', $shop);

        return response()->json($insights->analyze($shop));
    }

    public function updateAdminControls(Request $request, Shop $shop): JsonResponse
    {
        $this->authorize('manage', $shop);

        $flagRules = [];
        foreach (array_keys(Shop::DEFAULT_FEATURE_FLAGS) as $flagKey) {
            $flagRules["feature_flags.{$flagKey}"] = ['sometimes', 'boolean'];
        }

        $data = $request->validate([
            'upi_id' => ['nullable', 'string', 'max:120', 'regex:/^[A-Za-z0-9.\-_]{2,64}@[A-Za-z0-9.\-_]{2,48}$/'],
            'upi_payee_name' => ['nullable', 'string', 'max:120'],
            'feature_flags' => ['sometimes', 'array'],
            ...$flagRules,
        ], [
            'upi_id.regex' => 'Enter a valid UPI ID / VPA (for example: kashizari@upi or merchant@okaxis).',
        ]);

        $nextFlags = $shop->resolvedFeatureFlags();
        if (isset($data['feature_flags']) && is_array($data['feature_flags'])) {
            foreach (Shop::DEFAULT_FEATURE_FLAGS as $flagKey => $_default) {
                if (array_key_exists($flagKey, $data['feature_flags'])) {
                    $nextFlags[$flagKey] = (bool) $data['feature_flags'][$flagKey];
                }
            }
        }

        $updates = ['feature_flags_json' => $nextFlags];
        if (array_key_exists('upi_id', $data)) {
            $updates['upi_id'] = trim((string) ($data['upi_id'] ?? '')) ?: null;
        }
        if (array_key_exists('upi_payee_name', $data)) {
            $updates['upi_payee_name'] = trim((string) ($data['upi_payee_name'] ?? '')) ?: null;
        }

        $shop->update($updates);
        $fresh = $shop->fresh();

        return response()->json([
            'saved' => true,
            'upi_id' => $fresh->upi_id,
            'upi_payee_name' => $fresh->upi_payee_name ?: $fresh->name,
            'feature_flags' => $fresh->resolvedFeatureFlags(),
        ]);
    }

    /**
     * Instantly rebrand the showroom for a prospective client during a live sales pitch.
     */
    public function updateBranding(Request $request, Shop $shop): JsonResponse
    {
        $this->authorize('manage', $shop);

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'min:2', 'max:120'],
            'brand_colour' => ['sometimes', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'brand_tagline' => ['sometimes', 'nullable', 'string', 'max:180'],
            'whatsapp_number' => ['sometimes', 'nullable', 'string', 'regex:/^\+?[0-9]{10,15}$/'],
            'industry_preset' => ['sometimes', Rule::in(array_keys(Shop::INDUSTRY_PRESETS))],
            'apply_preset_defaults' => ['sometimes', 'boolean'],
        ], [
            'brand_colour.regex' => 'Use a hex colour such as #8B1E3F.',
            'whatsapp_number.regex' => 'Enter a valid WhatsApp number with country code (10–15 digits).',
        ]);

        $updates = [];
        foreach (['name', 'brand_colour', 'industry_preset'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = trim((string) $data[$field]);
            }
        }
        foreach (['brand_tagline', 'whatsapp_number'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = trim((string) ($data[$field] ?? '')) ?: null;
            }
        }

        if (($data['apply_preset_defaults'] ?? false) && isset($data['industry_preset'])) {
            $preset = Shop::INDUSTRY_PRESETS[$data['industry_preset']];
            $updates['brand_colour'] = $data['brand_colour'] ?? $preset['brand_colour'];
            $updates['brand_tagline'] = array_key_exists('brand_tagline', $data) && $data['brand_tagline'] ? $data['brand_tagline'] : null;
            $updates['feature_flags_json'] = array_merge($shop->resolvedFeatureFlags(), $preset['feature_flags']);
        }

        $shop->update($updates);
        $fresh = $shop->fresh();

        return response()->json([
            'saved' => true,
            'name' => $fresh->name,
            'brand_colour' => $fresh->brand_colour,
            'brand_tagline' => $fresh->brand_tagline,
            'resolved_tagline' => $fresh->resolvedTagline(),
            'whatsapp_number' => $fresh->whatsapp_number,
            'industry_preset' => $fresh->industry_preset,
            'feature_flags' => $fresh->resolvedFeatureFlags(),
        ]);
    }

    public function updateStockItem(Request $request, Shop $shop, Product $product): JsonResponse
    {
        $this->authorize('manage', $shop);

        $data = $request->validate([
            'stock_qty' => ['sometimes', 'integer', 'min:0', 'max:99999'],
            'adjust_delta' => ['sometimes', 'integer', 'min:-999', 'max:999'],
            'low_stock_threshold' => ['sometimes', 'integer', 'min:0', 'max:500'],
            'price_inr' => ['sometimes', 'integer', 'min:0', 'max:10000000'],
            'rack' => ['sometimes', 'nullable', 'string', 'max:80'],
            'colour' => ['sometimes', 'nullable', 'string', 'max:80'],
            'audience' => ['sometimes', 'nullable', Rule::in(ShowroomGarmentCatalog::AUDIENCES)],
            'available' => ['sometimes', 'boolean'],
            'name' => ['sometimes', 'string', 'max:160'],
        ]);

        $nextStock = (int) ($product->stock_qty ?? 0);
        if (array_key_exists('stock_qty', $data)) {
            $nextStock = max(0, (int) $data['stock_qty']);
        } elseif (array_key_exists('adjust_delta', $data)) {
            $nextStock = max(0, $nextStock + (int) $data['adjust_delta']);
        }

        $nextAvailable = array_key_exists('available', $data)
            ? (bool) $data['available']
            : ($nextStock > 0);

        if ($nextStock === 0 && ! array_key_exists('available', $data)) {
            $nextAvailable = false;
        }

        $product->update([
            'name' => $data['name'] ?? $product->name,
            'stock_qty' => $nextStock,
            'low_stock_threshold' => $data['low_stock_threshold'] ?? ($product->low_stock_threshold ?? 2),
            'price_inr' => $data['price_inr'] ?? $product->price_inr,
            'rack' => array_key_exists('rack', $data) ? ($data['rack'] ?: null) : $product->rack,
            'colour' => array_key_exists('colour', $data) ? ($data['colour'] ?: null) : $product->colour,
            'audience' => array_key_exists('audience', $data) ? ($data['audience'] ?: null) : $product->audience,
            'available' => $nextAvailable,
        ]);

        $refreshed = $product->fresh()->loadCount([
            'previews as tryons_count' => fn ($q) => $q->where('status', GenerationStatus::Completed->value),
        ]);

        return response()->json([
            'saved' => true,
            'item' => $this->serializeStockRow($shop, $refreshed),
        ]);
    }

    public function quickCreateStockItem(
        Request $request,
        Shop $shop,
        MediaStorageService $media,
    ): JsonResponse {
        $this->authorize('manage', $shop);

        $data = $request->validate([
            'code' => ['required', 'string', 'max:64'],
            'name' => ['required', 'string', 'max:160'],
            'category' => ['required', Rule::in(Product::CATEGORIES)],
            'audience' => ['nullable', Rule::in(ShowroomGarmentCatalog::AUDIENCES)],
            'colour' => ['nullable', 'string', 'max:80'],
            'rack' => ['nullable', 'string', 'max:80'],
            'price_inr' => ['required', 'integer', 'min:0', 'max:10000000'],
            'stock_qty' => ['required', 'integer', 'min:0', 'max:99999'],
            'low_stock_threshold' => ['nullable', 'integer', 'min:0', 'max:500'],
            'photo' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:10240'],
        ]);

        $normalizedCode = Str::upper(trim((string) preg_replace('/[^A-Za-z0-9_-]+/', '-', $data['code']), '-'));
        if ($normalizedCode === '' || $shop->products()->whereRaw('upper(code) = ?', [$normalizedCode])->exists()) {
            throw ValidationException::withMessages(['code' => "Product code \"{$normalizedCode}\" already exists in {$shop->name}."]);
        }

        $photoPath = $request->hasFile('photo')
            ? $media->storePrivateImage($request->file('photo'), 'catalogues/'.$shop->id)
            : null;

        $product = $shop->products()->create([
            'code' => $normalizedCode,
            'name' => trim($data['name']),
            'category' => $data['category'],
            'audience' => $data['audience'] ?? 'female',
            'colour' => $data['colour'] ?? null,
            'rack' => $data['rack'] ?? null,
            'price_inr' => (int) $data['price_inr'],
            'stock_qty' => (int) $data['stock_qty'],
            'low_stock_threshold' => (int) ($data['low_stock_threshold'] ?? 2),
            'photo_path' => $photoPath,
            'photo_source' => $photoPath ? 'owner' : 'none',
            'available' => ((int) $data['stock_qty']) > 0,
        ]);

        $product->loadCount([
            'previews as tryons_count' => fn ($q) => $q->where('status', GenerationStatus::Completed->value),
        ]);

        return response()->json([
            'created' => true,
            'item' => $this->serializeStockRow($shop, $product),
        ], 201);
    }

    public function verifyUpiPayment(
        Request $request,
        Shop $shop,
        ShopPurchaseConfirmation $confirmation,
    ): JsonResponse {
        $this->authorize('manage', $shop);
        abort_unless($confirmation->shop_id === $shop->id, 404);

        $data = $request->validate([
            'payment_status' => ['required', 'in:verified,upi_submitted,pending'],
            'upi_txn_ref' => ['nullable', 'string', 'max:64'],
        ]);

        $confirmation->update([
            'payment_status' => $data['payment_status'],
            'upi_txn_ref' => array_key_exists('upi_txn_ref', $data)
                ? (trim((string) $data['upi_txn_ref']) ?: $confirmation->upi_txn_ref)
                : $confirmation->upi_txn_ref,
        ]);

        return response()->json([
            'saved' => true,
            'order' => $this->serializePaymentRow($confirmation->fresh(['product:id,code,name', 'visit:id,customer_code,name,phone'])),
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeStockRow(Shop $shop, Product $p): array
    {
        $qty = (int) ($p->stock_qty ?? 0);
        $threshold = (int) ($p->low_stock_threshold ?? 2);

        return [
            'code' => $p->code,
            'barcode' => $p->barcode,
            'name' => $p->name,
            'category' => $p->category,
            'audience' => $p->audience,
            'garment_type' => $p->garment_type,
            'colour' => $p->colour,
            'rack' => $p->rack,
            'price_inr' => (int) $p->price_inr,
            'stock_qty' => $qty,
            'low_stock_threshold' => $threshold,
            'stock_state' => $qty <= 0 ? 'out_of_stock' : ($qty <= $threshold ? 'low_stock' : 'in_stock'),
            'available' => (bool) $p->available,
            'has_photo' => $p->effectivePhotoPath() !== null,
            'photo_source' => $p->effectivePhotoPath() ? ($p->photo_source ?: 'owner') : 'none',
            'photo_url' => route('storefront.photo', [$shop, $p]),
            'tryons_count' => (int) ($p->tryons_count ?? 0),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function serializePaymentRow(ShopPurchaseConfirmation $c): array
    {
        return [
            'id' => $c->id,
            'code' => $c->product?->code ?? '—',
            'product_name' => $c->product?->name ?? 'Garment',
            'customer_code' => $c->visit?->customer_code ?? 'WALK-IN',
            'customer_name' => $c->visit?->name ?? 'Walk-in Guest',
            'customer_phone' => $c->visit?->phone,
            'audience' => $c->audience,
            'quantity' => (int) $c->quantity,
            'unit_price_inr' => (int) $c->unit_price_inr,
            'decision' => $c->decision,
            'payment_method' => $c->payment_method ?: 'pay_at_counter',
            'payment_status' => $c->payment_status ?: 'pending',
            'upi_txn_ref' => $c->upi_txn_ref,
            'notes' => $c->notes,
            'created_at' => $c->created_at?->toIso8601String(),
        ];
    }

    public function update(Request $request, Shop $shop): RedirectResponse
    {
        $this->authorize('manage', $shop);
        $shop->update($request->validate($this->settingsRules()));

        return back()->with('success', 'Showroom settings saved.');
    }

    public function addMember(Request $request, Shop $shop): RedirectResponse
    {
        $this->authorize('manage', $shop);
        $data = $request->validate(['email' => ['required', 'email']]);
        $user = User::where('email', $data['email'])->first();
        if (! $user) {
            throw ValidationException::withMessages(['email' => 'Ask this team member to register with that address first.']);
        }
        DB::table('shop_members')->insertOrIgnore(['shop_id' => $shop->id, 'user_id' => $user->id, 'role' => 'staff']);

        return back()->with('success', 'Team access saved.');
    }

    public function removeMember(Shop $shop, int $member): RedirectResponse
    {
        $this->authorize('manage', $shop);
        $shop->members()->wherePivot('role', 'staff')->detach($member);

        return back()->with('success', 'Staff access removed.');
    }

    public function fund(Request $request, Shop $shop): RedirectResponse
    {
        $this->authorize('manage', $shop);
        $data = $request->validate(['credits' => ['required', 'integer', 'between:1,100000'], 'request_key' => ['required', 'uuid']]);
        DB::transaction(function () use ($shop, $data, $request): void {
            $locked = Shop::lockForUpdate()->findOrFail($shop->id);
            $inserted = DB::table('shop_credit_topups')->insertOrIgnore([
                'shop_id' => $shop->id, 'reference' => 'transfer-'.$data['request_key'], 'credits' => $data['credits'],
                'created_at' => now(), 'updated_at' => now(),
            ]);
            if (! $inserted) {
                return;
            }
            $debited = User::whereKey($request->user()->id)->where('tryon_credits', '>=', $data['credits'])->decrement('tryon_credits', $data['credits']);
            if (! $debited) {
                throw ValidationException::withMessages(['credits' => 'You have fewer personal credits than this transfer requires.']);
            }
            $locked->increment('credit_balance', $data['credits']);
        });

        return back()->with('success', 'Credits transferred to the showroom.');
    }

    public function shopifyExtension(Shop $shop): BinaryFileResponse
    {
        $this->authorize('view', $shop);
        $path = tempnam(sys_get_temp_dir(), 'curate-extension-');
        $zip = new ZipArchive;
        abort_unless($path !== false && $zip->open($path, ZipArchive::OVERWRITE) === true, 500);
        $extension = 'extensions/curate-try-on/';
        foreach (['shopify.extension.toml', 'blocks/try-on.liquid'] as $file) {
            $zip->addFile(resource_path('shopify/'.$extension.$file), $extension.$file);
        }
        $zip->close();

        return response()->download($path, 'curate-try-on-extension.zip')->deleteFileAfterSend();
    }

    public function qrTags(Request $request, Shop $shop): Response
    {
        $this->authorize('view', $shop);

        $products = $shop->products()
            ->where('available', true)
            ->orderBy('code')
            ->get()
            ->map(fn (Product $product): array => [
                'code' => $product->code,
                'barcode' => $product->barcode,
                'name' => $product->name,
                'category' => $product->category,
                'colour' => $product->colour,
                'rack' => $product->rack,
                'price_inr' => $product->price_inr,
                'url' => $product->publicDetails($shop)['url'],
            ])
            ->values()
            ->all();

        $origin = rtrim((string) config('curate.storefront_origin'), '/');
        $storefrontUrl = $origin !== ''
            ? $origin.route('storefront.catalogue', $shop, false)
            : route('storefront.catalogue', $shop);

        return Inertia::render('Shops/QrTags', [
            'shop' => $shop->only('name', 'slug', 'brand_colour'),
            'storefrontUrl' => $storefrontUrl,
            'products' => $products,
        ]);
    }

    private function settingsRules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'whatsapp_number' => ['required', 'regex:/^[1-9][0-9]{6,14}$/D'],
            'brand_colour' => ['required', 'regex:/^#[0-9a-fA-F]{6}$/D'],
            'monthly_limit' => ['required', 'integer', 'between:0,100000'],
        ];
    }

    private function seedStarterCatalogueForPitch(Shop $targetShop, User $owner, MediaStorageService $media): void
    {
        $sourceShop = $owner->shops()->whereKeyNot($targetShop->id)->orderBy('id')->first()
            ?? Shop::defaultPublicShowroom();

        if (! $sourceShop || $sourceShop->id === $targetShop->id) {
            return;
        }

        $sourceProducts = $sourceShop->products()
            ->where('available', true)
            ->orderBy('id')
            ->limit(6)
            ->get();

        foreach ($sourceProducts as $idx => $item) {
            $clonedPhotoPath = null;
            if ($item->photo_path) {
                try {
                    $bytes = $media->getDecryptedBytes($item->photo_path);
                    $ext = pathinfo($item->photo_path, PATHINFO_EXTENSION) ?: 'png';
                    $clonedPhotoPath = 'catalogues/'.$targetShop->id.'/'.Str::ulid().'.'.$ext;
                    $media->putEncryptedBytes($clonedPhotoPath, $bytes);
                } catch (\Throwable) {
                    $clonedPhotoPath = null;
                }
            }

            $prefix = strtoupper(substr(preg_replace('/[^A-Za-z0-9]/', '', $targetShop->slug) ?: 'DEMO', 0, 3));
            $targetShop->products()->create([
                'code' => sprintf('%s-%03d', $prefix, $idx + 101),
                'name' => $item->name,
                'category' => $item->category,
                'audience' => $item->audience,
                'garment_type' => $item->garment_type,
                'colour' => $item->colour,
                'details' => $item->details,
                'rack' => $item->rack ?: ('Rack A-'.($idx + 1)),
                'price_inr' => $item->price_inr,
                'stock_qty' => max(3, (int) $item->stock_qty),
                'low_stock_threshold' => max(1, (int) $item->low_stock_threshold),
                'photo_path' => $clonedPhotoPath,
                'photo_source' => $clonedPhotoPath ? 'owner' : 'none',
                'available' => true,
            ]);
        }
    }
}
