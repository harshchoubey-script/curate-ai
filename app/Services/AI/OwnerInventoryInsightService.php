<?php

namespace App\Services\AI;

use App\Enums\GenerationStatus;
use App\Models\Product;
use App\Models\Shop;
use App\Models\ShopPurchaseConfirmation;
use Illuminate\Support\Facades\Http;

class OwnerInventoryInsightService
{
    /**
     * Generate a short, actionable AI Inventory & Future Order Insight digest for the Shop Owner
     * combining confirmed customer purchases, try-on velocity, audience mix, and low-stock SKUs.
     *
     * @return array{
     *     headline: string,
     *     bullets: array<int, string>,
     *     restock_alerts: array<int, array{code: string, name: string, rack: ?string, stock_qty: int, available: bool}>,
     *     audience_breakdown: array<int, array{audience: string, confirmed_count: int, revenue_inr: int}>,
     *     recent_confirmations: array<int, array{id: int, code: string, name: string, audience: string, garment_type: ?string, quantity: int, unit_price_inr: int, decision: string, customer_code: ?string, created_at: ?string}>
     * }
     */
    public function analyze(Shop $shop): array
    {
        $confirmations = ShopPurchaseConfirmation::query()
            ->with(['product:id,code,name,colour,category,price_inr,stock_qty,available', 'visit:id,customer_code'])
            ->where('shop_id', $shop->id)
            ->orderByDesc('id')
            ->get();

        $confirmedOnly = $confirmations->where('decision', 'confirmed');

        $audiences = ['female', 'male', 'teenage', 'kids'];
        $audienceBreakdown = [];
        foreach ($audiences as $aud) {
            $subset = $confirmedOnly->where('audience', $aud);
            $audienceBreakdown[] = [
                'audience' => ucfirst($aud),
                'confirmed_count' => (int) $subset->sum('quantity'),
                'revenue_inr' => (int) $subset->sum(fn (ShopPurchaseConfirmation $c) => $c->quantity * $c->unit_price_inr),
            ];
        }

        $restockAlerts = $shop->products()
            ->where(fn ($q) => $q->where('available', false)->orWhere('stock_qty', '<=', 1))
            ->orderBy('stock_qty')
            ->take(6)
            ->get()
            ->map(fn (Product $p): array => [
                'code' => $p->code,
                'name' => $p->name,
                'rack' => $p->rack,
                'stock_qty' => (int) ($p->stock_qty ?? 0),
                'available' => (bool) $p->available,
            ])
            ->values()
            ->all();

        $recent = $confirmations->take(8)->map(fn (ShopPurchaseConfirmation $c): array => [
            'id' => $c->id,
            'code' => $c->product?->code ?? 'SKU',
            'name' => $c->product?->name ?? 'Showroom Item',
            'audience' => ucfirst($c->audience ?: 'female'),
            'garment_type' => $c->garment_type,
            'quantity' => $c->quantity,
            'unit_price_inr' => $c->unit_price_inr,
            'decision' => $c->decision,
            'customer_code' => $c->visit?->customer_code,
            'created_at' => $c->created_at?->toIso8601String(),
        ])->values()->all();

        $totalTryOns = $shop->previews()->where('status', GenerationStatus::Completed->value)->count();
        $topColours = $confirmedOnly
            ->map(fn (ShopPurchaseConfirmation $c) => $c->product?->colour)
            ->filter()
            ->countBy()
            ->sortDesc()
            ->keys()
            ->take(3)
            ->values()
            ->all();

        $topGarments = $confirmedOnly
            ->map(fn (ShopPurchaseConfirmation $c) => $c->garment_type ?: $c->product?->category)
            ->filter()
            ->countBy()
            ->sortDesc()
            ->keys()
            ->take(3)
            ->values()
            ->all();

        $aiDigest = $this->generateShortAiDigest(
            shopName: $shop->name,
            confirmedUnits: (int) $confirmedOnly->sum('quantity'),
            confirmedRevenue: (int) $confirmedOnly->sum(fn (ShopPurchaseConfirmation $c) => $c->quantity * $c->unit_price_inr),
            holdCount: $confirmations->where('decision', 'hold_review')->count(),
            totalTryOns: $totalTryOns,
            topColours: $topColours,
            topGarments: $topGarments,
            lowStockCount: count($restockAlerts),
            audienceBreakdown: $audienceBreakdown,
        );

        return [
            'headline' => $aiDigest['headline'],
            'bullets' => $aiDigest['bullets'],
            'restock_alerts' => $restockAlerts,
            'audience_breakdown' => $audienceBreakdown,
            'recent_confirmations' => $recent,
        ];
    }

    /**
     * @param  array<int, string>  $topColours
     * @param  array<int, string>  $topGarments
     * @param  array<int, array{audience: string, confirmed_count: int, revenue_inr: int}>  $audienceBreakdown
     * @return array{headline: string, bullets: array<int, string>}
     */
    private function generateShortAiDigest(
        string $shopName,
        int $confirmedUnits,
        int $confirmedRevenue,
        int $holdCount,
        int $totalTryOns,
        array $topColours,
        array $topGarments,
        int $lowStockCount,
        array $audienceBreakdown,
    ): array {
        $driver = (string) config('curate.convo.driver', 'auto');
        $openaiKey = (string) config('curate.convo.openai_api_key');
        $geminiKey = (string) config('curate.convo.gemini_api_key');

        $metricsSummary = json_encode([
            'shop' => $shopName,
            'confirmed_units' => $confirmedUnits,
            'confirmed_revenue_inr' => $confirmedRevenue,
            'holds_pending' => $holdCount,
            'completed_tryons' => $totalTryOns,
            'top_colours' => $topColours,
            'top_garment_types' => $topGarments,
            'low_stock_skus' => $lowStockCount,
            'audience_sales' => $audienceBreakdown,
        ]);

        if ($driver !== 'mock' && $openaiKey !== '') {
            try {
                $res = Http::withToken($openaiKey)->timeout(15)->post('https://api.openai.com/v1/chat/completions', [
                    'model' => (string) config('curate.convo.openai_text_model', 'gpt-4.1-mini'),
                    'response_format' => ['type' => 'json_object'],
                    'max_tokens' => 240,
                    'temperature' => 0.3,
                    'messages' => [
                        [
                            'role' => 'system',
                            'content' => 'Retail inventory & buying analyst for an Indian showroom. Return JSON with "headline" (1 short sentence) and "bullets" (3 concise action bullets for restocking and next wholesale/weaver order).',
                        ],
                        ['role' => 'user', 'content' => (string) $metricsSummary],
                    ],
                ]);
                if ($res->successful()) {
                    $decoded = json_decode((string) $res->json('choices.0.message.content', ''), true);
                    if (is_array($decoded) && ! empty($decoded['headline']) && is_array($decoded['bullets'] ?? null)) {
                        return [
                            'headline' => (string) $decoded['headline'],
                            'bullets' => array_values(array_map('strval', array_slice($decoded['bullets'], 0, 4))),
                        ];
                    }
                }
            } catch (\Throwable $e) {
                report($e);
            }
        }

        if ($driver !== 'mock' && $geminiKey !== '') {
            try {
                $model = (string) config('curate.convo.gemini_text_model', 'gemini-3.5-flash-lite');
                $res = Http::timeout(15)->post(
                    "https://generativelanguage.googleapis.com/v1beta/models/{$model}:generateContent?key={$geminiKey}",
                    [
                        'contents' => [[
                            'parts' => [[
                                'text' => 'Retail inventory & buying analyst. Return JSON only with keys "headline" (1 short sentence) and "bullets" (3 concise action bullets): '.(string) $metricsSummary,
                            ]],
                        ]],
                        'generationConfig' => ['responseMimeType' => 'application/json', 'maxOutputTokens' => 260],
                    ],
                );
                if ($res->successful()) {
                    $decoded = json_decode((string) $res->json('candidates.0.content.parts.0.text', ''), true);
                    if (is_array($decoded) && ! empty($decoded['headline']) && is_array($decoded['bullets'] ?? null)) {
                        return [
                            'headline' => (string) $decoded['headline'],
                            'bullets' => array_values(array_map('strval', array_slice($decoded['bullets'], 0, 4))),
                        ];
                    }
                }
            } catch (\Throwable $e) {
                report($e);
            }
        }

        $leadAudience = collect($audienceBreakdown)->sortByDesc('confirmed_count')->first();
        $leadAudText = ($leadAudience && $leadAudience['confirmed_count'] > 0)
            ? "{$leadAudience['audience']} wear leads with {$leadAudience['confirmed_count']} confirmed piece(s)"
            : 'Walk-in AI try-ons are active across your catalogue';

        $colourText = ! empty($topColours) ? implode(', ', $topColours) : 'Crimson Red, Gold & Maroon';
        $garmentText = ! empty($topGarments)
            ? implode(', ', array_map(fn ($g) => str_replace('_', ' ', $g), $topGarments))
            : 'Banarasi Sarees & Kurtis';

        return [
            'headline' => $confirmedUnits > 0
                ? "AI Order Brief: {$confirmedUnits} customer-confirmed purchase(s) (₹".number_format($confirmedRevenue).") from {$totalTryOns} AI try-on(s)."
                : "AI Order Brief: {$totalTryOns} AI try-on(s) tracked — ready to capture live customer purchase confirmations.",
            'bullets' => [
                "Demand Signal: {$leadAudText}; prioritize {$garmentText} in {$colourText} for your next weaver/supplier order.",
                $lowStockCount > 0
                    ? "Immediate Restock: {$lowStockCount} SKU(s) are sold out or down to 1 final piece — replenish fast-moving racks before weekend footfall."
                    : 'Stock Health: All active showroom racks currently have healthy multi-piece availability.',
                $holdCount > 0
                    ? "Floor Follow-Up: {$holdCount} tried outfit(s) are marked 'Hold / Deciding' — prompt floor salesmen to assist at the trial cabin to close sales."
                    : 'Pairing Upsell: Stock matching Chikankari palazzos, Banarasi dupattas & Sadri jackets next to Kurti/Kurta racks to lift average bill value.',
            ],
        ];
    }
}
