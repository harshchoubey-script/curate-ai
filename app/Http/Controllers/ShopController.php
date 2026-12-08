<?php

namespace App\Http\Controllers;

use App\Enums\GenerationStatus;
use App\Models\Product;
use App\Models\Shop;
use App\Models\ShopCustomerItem;
use App\Models\ShopCustomerVisit;
use App\Models\ShopEnquiry;
use App\Models\User;
use App\Services\AI\OwnerInventoryInsightService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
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
            ->withCount('products')->orderBy('name')->get(['id', 'slug', 'name', 'brand_colour']);

        if ($shops->count() === 1) {
            $shop = $shops->first();

            return redirect()->route(
                $request->user()->can('manage', $shop) ? 'shops.owner' : 'shops.floor',
                $shop,
            );
        }

        return Inertia::render('Shops/Index', ['shops' => $shops->map(fn (Shop $shop) => $shop->only('name', 'slug', 'brand_colour', 'products_count'))]);
    }

    public function store(Request $request): RedirectResponse
    {
        $request->merge(['slug' => strtolower((string) $request->input('slug'))]);
        $data = $request->validate([
            ...$this->settingsRules(),
            'slug' => ['required', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/D', 'max:64', 'unique:shops,slug'],
        ]);
        $shop = DB::transaction(function () use ($data, $request): Shop {
            $shop = Shop::create($data);
            $shop->members()->attach($request->user()->id, ['role' => 'owner']);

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

        return Inertia::render('Shops/OwnerDashboard', [
            'shop' => $shop->only('name', 'slug', 'whatsapp_number', 'brand_colour', 'monthly_limit', 'credit_balance'),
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
            'inventoryInsights' => app(OwnerInventoryInsightService::class)->analyze($shop),
        ]);
    }

    public function aiInventoryInsights(Request $request, Shop $shop, OwnerInventoryInsightService $insights): JsonResponse
    {
        $this->authorize('manage', $shop);

        return response()->json($insights->analyze($shop));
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
}
