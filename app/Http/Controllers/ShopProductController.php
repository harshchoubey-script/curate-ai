<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\Shop;
use App\Services\Privacy\MediaStorageService;
use App\Services\ShopStockSearch;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use RuntimeException;
use Throwable;

class ShopProductController extends Controller
{
    public function create(Shop $shop): Response
    {
        return $this->editor($shop, null);
    }

    public function edit(Shop $shop, Product $product): Response
    {
        return $this->editor($shop, $product);
    }

    private function editor(Shop $shop, ?Product $product): Response
    {
        $this->authorize('view', $shop);

        return Inertia::render('Shops/ProductEditor', [
            'shop' => $shop->only('name', 'slug', 'brand_colour'),
            'product' => $product ? $product->publicDetails($shop) + ['rack' => $product->rack] : null,
            'categories' => Product::CATEGORIES,
        ]);
    }

    public function store(Request $request, Shop $shop): RedirectResponse
    {
        return $this->save($request, $shop, null);
    }

    public function update(Request $request, Shop $shop, Product $product): RedirectResponse
    {
        return $this->save($request, $shop, $product);
    }

    private function save(Request $request, Shop $shop, ?Product $product): RedirectResponse
    {
        $this->authorize('view', $shop);
        $data = $request->validate([
            'code' => $product ? ['prohibited'] : ['required', 'string', 'regex:/^[A-Za-z0-9][A-Za-z0-9_-]*$/D', 'max:64', Rule::unique('products')->where('shop_id', $shop->id)],
            'name' => ['required', 'string', 'max:160'],
            'category' => ['required', Rule::in(Product::CATEGORIES)],
            'price_inr' => ['required', 'integer', 'between:0,10000000'],
            'colour' => ['nullable', 'string', 'max:80'],
            'details' => ['nullable', 'string', 'max:500'],
            'rack' => ['nullable', 'string', 'max:80'],
            'available' => ['required', 'boolean'],
            'purchase_url' => ['nullable', 'url:http,https', 'max:2048'],
            'photo' => [$product ? 'nullable' : 'required', 'image', 'mimes:jpg,jpeg,png,webp', 'extensions:jpg,jpeg,png,webp', 'max:10240'],
        ]);

        $storage = app(MediaStorageService::class);
        $newPath = $request->hasFile('photo') ? $storage->storePrivateImage($request->file('photo'), 'catalogues/'.$shop->id) : null;
        unset($data['photo']);
        if ($newPath) {
            if (! Storage::disk('local')->exists($newPath)) {
                throw new RuntimeException('Unable to save catalogue photo.');
            }
            $data['photo_path'] = $newPath;
        }
        $oldPath = null;
        try {
            $saved = DB::transaction(function () use ($shop, $product, $data, $newPath, &$oldPath): Product {
                if (! $product) {
                    return $shop->products()->create($data);
                }
                $item = $shop->products()->lockForUpdate()->findOrFail($product->id);
                $oldPath = $newPath ? $item->photo_path : null;
                $item->update($data);

                return $item;
            });
        } catch (Throwable $exception) {
            $storage->deleteIfPresent($newPath);
            throw $exception;
        }
        $storage->deleteIfPresent($oldPath);

        return to_route('shops.products.edit', [$shop, $saved])->with('success', $product ? 'Product updated.' : 'Product published. Your tag and sharing tools are ready.');
    }

    public function search(Request $request, Shop $shop, ShopStockSearch $search): JsonResponse
    {
        $this->authorize('view', $shop);
        $data = $request->validate(['q' => ['nullable', 'string', 'max:240', 'required_without:reference'], 'reference' => ['nullable', 'string', 'max:64']]);
        $reference = isset($data['reference']) ? $shop->products()->where('code', $data['reference'])->firstOrFail() : null;
        $matches = $search->matches($shop, $data['q'] ?? '', $reference);

        return response()->json(['matches' => $matches->map(fn (Product $item) => $item->publicDetails($shop) + ['rack' => $item->rack])]);
    }

    public function toggleVisibility(Request $request, Shop $shop, Product $product): RedirectResponse|JsonResponse
    {
        $this->authorize('view', $shop);

        $data = $request->validate([
            'available' => ['sometimes', 'boolean'],
        ]);

        $nextAvailable = array_key_exists('available', $data)
            ? (bool) $data['available']
            : ! $product->available;

        $product->update([
            'available' => $nextAvailable,
        ]);

        if ($request->expectsJson()) {
            return response()->json([
                'saved' => true,
                'code' => $product->code,
                'available' => $nextAvailable,
            ]);
        }

        return back()->with('success', $nextAvailable ? "Product {$product->code} is now live in the catalogue." : "Product {$product->code} is hidden from customers.");
    }

    public function destroy(Request $request, Shop $shop, Product $product, MediaStorageService $storage): RedirectResponse|JsonResponse
    {
        $this->authorize('view', $shop);

        $code = $product->code;
        $paths = array_values(array_filter([
            $product->photo_path,
            $product->pending_photo_path,
            ...(is_array($product->extra_photos_json) ? $product->extra_photos_json : []),
        ]));

        DB::transaction(function () use ($shop, $product): void {
            $item = $shop->products()->lockForUpdate()->findOrFail($product->id);
            $item->delete();
        });

        foreach ($paths as $path) {
            $storage->deleteIfPresent($path);
        }

        if ($request->expectsJson()) {
            return response()->json([
                'deleted' => true,
                'code' => $code,
            ]);
        }

        $referer = (string) $request->headers->get('Referer', '');
        if ($referer !== '' && ! str_contains($referer, "/products/{$code}")) {
            return back()->with('success', "Product {$code} discarded.");
        }

        $targetRoute = $request->user()?->can('manage', $shop)
            ? route('shops.show', $shop)
            : route('shops.floor', $shop);

        return redirect()->to($targetRoute)->with('success', "Product {$code} discarded.");
    }
}
