<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\Shop;
use App\Models\ShopCustomerItem;
use App\Services\Privacy\MediaStorageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class ShopInventorySyncController extends Controller
{
    public function syncFromDashboard(Request $request, Shop $shop): RedirectResponse
    {
        $this->authorize('view', $shop);

        if ($request->boolean('demo_pos')) {
            $rows = $this->demoPosBatch();
        } else {
            $data = $request->validate([
                'csv' => ['required', 'string', 'max:50000'],
            ]);
            $rows = $this->parseCsv($data['csv']);
        }

        if (empty($rows)) {
            return back()->withErrors(['csv' => 'No valid inventory rows found. Expected: barcode,code,name,category,colour,price_inr,rack,available']);
        }

        $count = $this->upsertInventory($shop, $rows);

        return back()->with('success', "Synced {$count} POS barcode item(s) into showroom inventory.");
    }

    public function posSyncApi(Request $request, Shop $shop): JsonResponse
    {
        $this->authorizePosKey($request, $shop);

        $data = $request->validate([
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.code' => ['required', 'string', 'max:64'],
            'items.*.barcode' => ['nullable', 'string', 'max:64'],
            'items.*.name' => ['required', 'string', 'max:160'],
            'items.*.category' => ['nullable', Rule::in(Product::CATEGORIES)],
            'items.*.colour' => ['nullable', 'string', 'max:80'],
            'items.*.price_inr' => ['required', 'integer', 'min:0'],
            'items.*.rack' => ['nullable', 'string', 'max:80'],
            'items.*.details' => ['nullable', 'string', 'max:500'],
            'items.*.available' => ['nullable', 'boolean'],
        ]);

        $count = $this->upsertInventory($shop, $data['items']);

        return response()->json(['synced' => $count]);
    }

    public function posBilledApi(Request $request, Shop $shop): JsonResponse
    {
        $this->authorizePosKey($request, $shop);

        $data = $request->validate([
            'barcode_or_code' => ['required', 'string', 'max:64'],
        ]);

        $needle = trim($data['barcode_or_code']);
        $product = $shop->products()
            ->where(fn ($q) => $q->where('barcode', $needle)->orWhere('code', $needle))
            ->firstOrFail();

        $product->update(['available' => false]);

        ShopCustomerItem::where('product_id', $product->id)
            ->whereIn('salesman_status', ['pending', 'fetching', 'ready', 'tried'])
            ->update(['salesman_status' => 'sold']);

        return response()->json([
            'billed' => true,
            'code' => $product->code,
            'barcode' => $product->barcode,
            'available' => false,
        ]);
    }

    public function approveFallbackPhoto(Request $request, Shop $shop, Product $product, MediaStorageService $storage): RedirectResponse|JsonResponse
    {
        $this->authorize('view', $shop);

        $data = $request->validate([
            'decision' => ['required', 'in:approve,reject'],
            'name' => ['nullable', 'string', 'max:160'],
            'price_inr' => ['nullable', 'integer', 'min:0'],
            'rack' => ['nullable', 'string', 'max:80'],
            'colour' => ['nullable', 'string', 'max:80'],
        ]);

        if ($data['decision'] === 'approve' && $product->pending_photo_path) {
            $updates = [
                'photo_path' => $product->pending_photo_path,
                'pending_photo_path' => null,
                'photo_source' => 'customer_approved',
                'available' => true,
            ];
            if (! empty(trim((string) ($data['name'] ?? '')))) {
                $updates['name'] = trim((string) $data['name']);
            }
            if (array_key_exists('price_inr', $data) && $data['price_inr'] !== null) {
                $updates['price_inr'] = (int) $data['price_inr'];
            }
            if (! empty(trim((string) ($data['rack'] ?? '')))) {
                $updates['rack'] = trim((string) $data['rack']);
            }
            if (! empty(trim((string) ($data['colour'] ?? '')))) {
                $updates['colour'] = trim((string) $data['colour']);
            }
            $product->update($updates);

            if ($request->expectsJson()) {
                return response()->json([
                    'approved' => true,
                    'code' => $product->code,
                    'photo_source' => 'customer_approved',
                    'product' => $product->fresh()->publicDetails($shop),
                ]);
            }

            return back()->with('success', "Approved customer photo for {$product->code}.");
        }

        if ($product->pending_photo_path) {
            $storage->deleteIfPresent($product->pending_photo_path);
            $product->update([
                'pending_photo_path' => null,
                'photo_source' => $product->photo_path ? 'owner' : 'none',
                'available' => (bool) ($product->photo_path || $product->price_inr > 0),
            ]);
        }

        if ($request->expectsJson()) {
            return response()->json(['approved' => false, 'code' => $product->code, 'photo_source' => $product->photo_source]);
        }

        return back()->with('success', "Cleared pending photo for {$product->code}.");
    }

    public function bulkPhotoUpload(Request $request, Shop $shop, MediaStorageService $storage): JsonResponse
    {
        $this->authorize('view', $shop);

        $request->validate([
            'photos' => ['required', 'array', 'min:1', 'max:60'],
            'photos.*' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'extensions:jpg,jpeg,png,webp', 'max:10240'],
        ]);

        $matched = [];
        $unmatched = [];

        foreach ($request->file('photos', []) as $file) {
            $originalName = $file->getClientOriginalName();
            $stem = trim(pathinfo($originalName, PATHINFO_FILENAME));
            $upperStem = strtoupper($stem);
            $normalizedStem = strtoupper(trim((string) preg_replace('/[^A-Za-z0-9_-]+/', '-', $stem), '-'));

            $product = $shop->products()
                ->where(fn ($q) => $q
                    ->whereRaw('upper(code) = ?', [$upperStem])
                    ->when($normalizedStem !== '' && $normalizedStem !== $upperStem, fn ($qq) => $qq->orWhereRaw('upper(code) = ?', [$normalizedStem]))
                    ->orWhere('barcode', $stem))
                ->first();

            if (! $product) {
                $unmatched[] = $originalName;
                continue;
            }

            $oldPath = $product->photo_path;
            $storedPath = $storage->storePrivateImage($file, 'catalogues/'.$shop->id);
            $product->update([
                'photo_path' => $storedPath,
                'pending_photo_path' => null,
                'photo_source' => 'owner',
            ]);
            if ($oldPath && $oldPath !== $storedPath) {
                $storage->deleteIfPresent($oldPath);
            }
            $matched[] = ['file' => $originalName, 'code' => $product->code, 'name' => $product->name];
        }

        return response()->json([
            'matched' => $matched,
            'unmatched' => $unmatched,
        ]);
    }

    public function regeneratePosKey(Request $request, Shop $shop): RedirectResponse
    {
        $this->authorize('manage', $shop);
        $shop->update(['pos_api_key' => 'pos_'.Str::random(32)]);

        return back()->with('success', 'POS sync key refreshed.');
    }

    private function authorizePosKey(Request $request, Shop $shop): void
    {
        $key = (string) $request->header('X-Shop-Pos-Key', '');
        abort_unless($shop->pos_api_key && $key !== '' && hash_equals($shop->pos_api_key, $key), 401, 'Invalid POS key.');
    }

    private function upsertInventory(Shop $shop, array $rows): int
    {
        $count = 0;
        DB::transaction(function () use ($shop, $rows, &$count): void {
            foreach ($rows as $row) {
                $code = strtoupper(trim((string) ($row['code'] ?? '')));
                $barcode = trim((string) ($row['barcode'] ?? ''));
                if ($code === '' || empty($row['name'])) {
                    continue;
                }

                $existing = $shop->products()
                    ->where(fn ($q) => $q->where('code', $code)->when($barcode !== '', fn ($qq) => $qq->orWhere('barcode', $barcode)))
                    ->first();

                $category = in_array($row['category'] ?? '', Product::CATEGORIES, true)
                    ? $row['category']
                    : 'saree';

                $payload = [
                    'code' => $existing?->code ?? $code,
                    'barcode' => $barcode !== '' ? $barcode : ($existing?->barcode ?? null),
                    'name' => trim((string) $row['name']),
                    'category' => $category,
                    'colour' => isset($row['colour']) && trim((string) $row['colour']) !== '' ? trim((string) $row['colour']) : null,
                    'details' => $row['details'] ?? ($existing?->details ?? 'Synced from POS billing inventory.'),
                    'rack' => isset($row['rack']) && trim((string) $row['rack']) !== '' ? trim((string) $row['rack']) : $existing?->rack,
                    'price_inr' => max(0, (int) ($row['price_inr'] ?? 0)),
                    'available' => array_key_exists('available', $row) ? (bool) $row['available'] : true,
                ];

                if ($existing) {
                    $existing->update($payload);
                } else {
                    $shop->products()->create([
                        ...$payload,
                        'photo_source' => 'none',
                    ]);
                }
                $count++;
            }
        });

        return $count;
    }

    private function parseCsv(string $csv): array
    {
        $lines = preg_split('/\r\n|\r|\n/', trim($csv)) ?: [];
        $rows = [];
        foreach ($lines as $idx => $line) {
            if (trim($line) === '') {
                continue;
            }
            $cols = str_getcsv($line);
            if ($idx === 0 && str_contains(strtolower((string) ($cols[0] ?? '')), 'barcode')) {
                continue;
            }
            if (count($cols) < 6) {
                continue;
            }
            $rows[] = [
                'barcode' => $cols[0] ?? null,
                'code' => $cols[1] ?? '',
                'name' => $cols[2] ?? '',
                'category' => strtolower(trim((string) ($cols[3] ?? 'saree'))),
                'colour' => $cols[4] ?? null,
                'price_inr' => (int) preg_replace('/\D+/', '', (string) ($cols[5] ?? '0')),
                'rack' => $cols[6] ?? null,
                'available' => ! isset($cols[7]) || ! in_array(strtolower(trim((string) $cols[7])), ['0', 'false', 'sold', 'no'], true),
            ];
        }

        return $rows;
    }

    private function demoPosBatch(): array
    {
        return [
            ['barcode' => '890100010126', 'code' => 'KSH-126', 'name' => 'Tally POS Silk Patola Saree', 'category' => 'saree', 'colour' => 'Crimson Red', 'price_inr' => 16400, 'rack' => 'Shelf E-1 · POS Import', 'available' => true],
            ['barcode' => '890100010127', 'code' => 'KSH-127', 'name' => 'Marg POS Bridal Chanderi Lehenga', 'category' => 'bridal_lehenga', 'colour' => 'Maroon', 'price_inr' => 28900, 'rack' => 'Shelf E-2 · POS Import', 'available' => true],
        ];
    }
}
