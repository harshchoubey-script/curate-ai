<?php

namespace App\Services;

use App\Models\Product;
use App\Models\Shop;
use Illuminate\Support\Collection;

class ShopStockSearch
{
    public function matches(Shop $shop, string $phrase, ?Product $reference): Collection
    {
        $phrase = mb_strtolower($phrase);
        $stock = $shop->products()->where('available', true);
        if ($reference) {
            $stock->where('id', '!=', $reference->id)->where('category', $reference->category);
        }
        $budgetPattern = '/\b(under|below|less than|within|up to|upto|max(?:imum)?|budget)\s*(?:of\s*)?(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)\s*(k)?\b/u';
        if (preg_match($budgetPattern, $phrase, $match)) {
            $amount = (float) str_replace(',', '', $match[2]) * (empty($match[3]) ? 1 : 1000);
            $stock->where('price_inr', in_array($match[1], ['under', 'below', 'less than'], true) ? '<' : '<=', $amount);
            $phrase = str_replace($match[0], '', $phrase);
        }

        $ignore = explode(' ', 'i a an the this that me my please show want something find with and or but for in of like similar same to sarees more one ones colour color');
        $terms = preg_split('/[^\pL\pN-]+/u', str_replace(['darker', 'lighter'], ['dark', 'light'], $phrase), -1, PREG_SPLIT_NO_EMPTY);
        $terms = array_values(array_unique(array_diff($terms, $ignore)));
        $colours = array_intersect($terms, explode(' ', 'green maroon red pink blue purple yellow cream black white gold golden silver orange brown teal beige navy grey gray peach'));
        $referenceTerms = $reference ? array_filter(preg_split('/[^\pL\pN]+/u', mb_strtolower($reference->details ?? '')), fn ($term) => mb_strlen($term) > 2) : [];
        $results = collect();

        // Keep only the three best candidates as stock streams through, including for large catalogues.
        foreach ($stock->orderBy('code')->cursor() as $product) {
            $description = mb_strtolower(implode(' ', $product->only('code', 'name', 'colour', 'details', 'category')));
            $hits = array_filter($terms, fn ($term) => str_contains($description, $term));
            if (($colours && ! array_intersect($colours, $hits)) || ($terms && ! $hits)) {
                continue;
            }
            $shared = array_filter($referenceTerms, fn ($term) => str_contains($description, $term));
            $score = count($hits) * 10 + min(5, count($shared));
            $results->push(['score' => $score, 'product' => $product]);
            $results = $results->sortByDesc('score')->take(3)->values();
        }

        return $results->pluck('product');
    }
}
