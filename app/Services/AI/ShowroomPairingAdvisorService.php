<?php

namespace App\Services\AI;

use App\Models\Product;
use App\Models\Shop;
use App\Support\ShowroomGarmentCatalog;
use Illuminate\Support\Facades\Http;

class ShowroomPairingAdvisorService
{
    /**
     * Generate "What Will Suit With It?" North Indian / Banaras pairing recommendations
     * plus live in-stock matching items from the showroom catalogue.
     *
     * @return array{
     *     headline: string,
     *     pairings: array<int, array{slot: string, suggestion: string, why: string}>,
     *     in_stock_matches: array<int, array<string, mixed>>
     * }
     */
    public function suggest(
        Shop $shop,
        string $audience,
        string $garmentTypeOrLabel,
        ?Product $product = null,
        ?string $customColour = null,
    ): array {
        $resolved = ShowroomGarmentCatalog::resolve($garmentTypeOrLabel);
        $colour = $product?->colour ?: ($customColour ?: 'Classic Festive Shade');
        $title = $product ? "{$product->name} ({$product->code})" : $resolved['label'];

        $aiResult = $this->queryAi($audience, $title, $colour, $resolved['pairing_prompt_hint']);
        $matches = $this->findInStockComplements($shop, $resolved['category'], $product?->id, $colour);

        return [
            'headline' => $aiResult['headline'],
            'pairings' => $aiResult['pairings'],
            'in_stock_matches' => $matches,
        ];
    }

    /**
     * @return array{
     *     headline: string,
     *     pairings: array<int, array{slot: string, suggestion: string, why: string}>
     * }
     */
    private function queryAi(string $audience, string $title, string $colour, string $hint): array
    {
        $driver = (string) config('curate.convo.driver', 'auto');
        $openaiKey = (string) config('curate.convo.openai_api_key');
        $geminiKey = (string) config('curate.convo.gemini_api_key');

        $prompt = "Audience: {$audience}. Outfit: {$title} in {$colour}. Pairing focus: {$hint}. "
            .'Return JSON only with keys "headline" (max 16 words) and "pairings" (array of 3 objects with keys "slot", "suggestion", "why") '
            .'tailored to North Indian / Banaras showroom styling.';

        if ($driver !== 'mock' && $openaiKey !== '') {
            try {
                $res = Http::withToken($openaiKey)->timeout(15)->post('https://api.openai.com/v1/chat/completions', [
                    'model' => (string) config('curate.convo.openai_text_model', 'gpt-4.1-mini'),
                    'response_format' => ['type' => 'json_object'],
                    'max_tokens' => 260,
                    'temperature' => 0.4,
                    'messages' => [
                        ['role' => 'system', 'content' => 'Expert North Indian & Banaras fashion stylist. Output valid JSON only.'],
                        ['role' => 'user', 'content' => $prompt],
                    ],
                ]);
                if ($res->successful()) {
                    $decoded = json_decode((string) $res->json('choices.0.message.content', ''), true);
                    if (is_array($decoded) && ! empty($decoded['headline']) && is_array($decoded['pairings'] ?? null)) {
                        return [
                            'headline' => (string) $decoded['headline'],
                            'pairings' => array_slice($decoded['pairings'], 0, 4),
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
                        'contents' => [['parts' => [['text' => $prompt]]]],
                        'generationConfig' => ['responseMimeType' => 'application/json', 'maxOutputTokens' => 260],
                    ],
                );
                if ($res->successful()) {
                    $decoded = json_decode((string) $res->json('candidates.0.content.parts.0.text', ''), true);
                    if (is_array($decoded) && ! empty($decoded['headline']) && is_array($decoded['pairings'] ?? null)) {
                        return [
                            'headline' => (string) $decoded['headline'],
                            'pairings' => array_slice($decoded['pairings'], 0, 4),
                        ];
                    }
                }
            } catch (\Throwable $e) {
                report($e);
            }
        }

        return $this->curatedNorthIndianFallback($audience, $title, $colour);
    }

    /**
     * @return array{
     *     headline: string,
     *     pairings: array<int, array{slot: string, suggestion: string, why: string}>
     * }
     */
    private function curatedNorthIndianFallback(string $audience, string $title, string $colour): array
    {
        $lower = strtolower($title);

        if (str_contains($lower, 'kurti') || str_contains($lower, 'tunic')) {
            return [
                'headline' => "Complete {$title} ({$colour}) with contrast North Indian separates:",
                'pairings' => [
                    [
                        'slot' => 'Bottomwear',
                        'suggestion' => 'Ivory Chikankari Palazzo or Tailored Gold Cigarette Pants',
                        'why' => "Balances {$colour} nicely for both festive visits and family dinners.",
                    ],
                    [
                        'slot' => 'Dupatta / Layer',
                        'suggestion' => 'Lightweight Banarasi Organza or Tissue Zari Dupatta',
                        'why' => 'Adds instant Banarasi sheen without feeling heavy.',
                    ],
                    [
                        'slot' => 'Jewellery & Footwear',
                        'suggestion' => 'Oxidised Silver / Kundan Jhumkas with Embroidered Juttis',
                        'why' => 'Classic North Indian ethnic finish.',
                    ],
                ],
            ];
        }

        if (str_contains($lower, 'saree')) {
            return [
                'headline' => "Elevate {$title} ({$colour}) with traditional Banarasi accents:",
                'pairings' => [
                    [
                        'slot' => 'Blouse Styling',
                        'suggestion' => 'Elbow-Sleeve Brocade Blouse with Zari Piping or Contrast Raw Silk',
                        'why' => 'Highlights the pallu and kadhua border weave cleanly.',
                    ],
                    [
                        'slot' => 'Jewellery',
                        'suggestion' => 'Antique Gold Temple Choker or Meenakari Kundan Set',
                        'why' => 'Echoes traditional Varanasi gold zari craftsmanship.',
                    ],
                    [
                        'slot' => 'Bag & Footwear',
                        'suggestion' => 'Zardozi Potli Clutch & Gold Block Heels',
                        'why' => 'Keeps the fall and pleats graceful.',
                    ],
                ],
            ];
        }

        if ($audience === 'male' || str_contains($lower, '3-piece') || str_contains($lower, 'sherwani') || str_contains($lower, 'kurta')) {
            return [
                'headline' => "Sharp North Indian menswear pairing for {$title} ({$colour}):",
                'pairings' => [
                    [
                        'slot' => 'Layer / Shirt',
                        'suggestion' => str_contains($lower, 'suit')
                            ? 'Crisp Ivory French-Cuff Shirt & Deep Maroon Silk Tie'
                            : 'Banarasi Brocade Sadri / Nehru Jacket over Cream Churidar',
                        'why' => "Creates rich contrast against {$colour}.",
                    ],
                    [
                        'slot' => 'Pocket Square / Stole',
                        'suggestion' => 'Woven Silk Pocket Square or Zari Border Dupatta',
                        'why' => 'Adds a polished wedding/reception accent.',
                    ],
                    [
                        'slot' => 'Footwear',
                        'suggestion' => str_contains($lower, 'suit') ? 'Tan / Burgundy Leather Oxfords' : 'Handcrafted Velvet or Tan Mojaris',
                        'why' => 'Completes the silhouette proportionately.',
                    ],
                ],
            ];
        }

        return [
            'headline' => "Recommended styling matches for {$title} ({$colour}):",
            'pairings' => [
                [
                    'slot' => 'Bottom / Base',
                    'suggestion' => 'Well-fitted Indigo Denim, Cream Chinos, or Contrast Skirt',
                    'why' => "Lets {$colour} stand out cleanly.",
                ],
                [
                    'slot' => 'Layering',
                    'suggestion' => 'Light Ethnic Shrug, Denim Jacket, or Woven Stole',
                    'why' => 'Versatile day-to-evening transition.',
                ],
                [
                    'slot' => 'Footwear & Finish',
                    'suggestion' => 'Clean White Sneakers, Loafers, or Festive Flats',
                    'why' => 'Comfortable and well-proportioned look.',
                ],
            ],
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function findInStockComplements(Shop $shop, string $baseCategory, ?int $excludeId, string $colour): array
    {
        $preferredCategories = match ($baseCategory) {
            'kurti' => ['salwar_suit', 'saree', 'other'],
            'western' => ['western', 'kurti', 'other'],
            'saree' => ['saree', 'bridal_lehenga'],
            default => Product::CATEGORIES,
        };

        return $shop->products()
            ->where('available', true)
            ->when($excludeId, fn ($q) => $q->where('id', '!=', $excludeId))
            ->orderByRaw(
                'case when category in ('.implode(',', array_fill(0, count($preferredCategories), '?')).') then 0 else 1 end',
                $preferredCategories,
            )
            ->orderByRaw('case when colour is not null and lower(colour) != ? then 0 else 1 end', [strtolower($colour)])
            ->take(3)
            ->get()
            ->map(fn (Product $p): array => [
                'code' => $p->code,
                'name' => $p->name,
                'colour' => $p->colour,
                'rack' => $p->rack,
                'price_inr' => $p->price_inr,
                'photo_url' => route('storefront.photo', [$shop, $p]),
                'url' => route('storefront.product', [$shop, $p]),
            ])
            ->values()
            ->all();
    }
}
