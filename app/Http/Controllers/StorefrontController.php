<?php

namespace App\Http\Controllers;

use App\Enums\GenerationStatus;
use App\Events\ShopFloorUpdated;
use App\Models\Product;
use App\Models\Shop;
use App\Models\ShopCustomerItem;
use App\Models\ShopCustomerVisit;
use App\Models\ShopFloorMessage;
use App\Models\ShopPreview;
use App\Models\ShopPurchaseConfirmation;
use App\Services\AI\ShowroomPairingAdvisorService;
use App\Services\Privacy\MediaStorageService;
use App\Services\ShopCircleService;
use App\Services\ShopPreviewService;
use App\Services\Sms\OtpDeliveryService;
use App\Support\ShowroomGarmentCatalog;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class StorefrontController extends Controller
{
    public function catalogue(Request $request, Shop $shop): Response
    {
        $visit = $this->verifiedVisit($request, $shop);
        $availableQuery = $shop->products()
            ->where('available', true)
            ->where(function ($q): void {
                $q->whereNull('photo_source')
                    ->orWhere('photo_source', '!=', 'customer_pending')
                    ->orWhereNotNull('photo_path');
            });

        $colours = (clone $availableQuery)
            ->whereNotNull('colour')
            ->where('colour', '!=', '')
            ->distinct()
            ->orderBy('colour')
            ->pluck('colour')
            ->values()
            ->all();

        $categories = (clone $availableQuery)
            ->distinct()
            ->orderBy('category')
            ->pluck('category')
            ->values()
            ->all();

        $minAvailable = (int) ((clone $availableQuery)->min('price_inr') ?? 0);
        $maxAvailable = (int) ((clone $availableQuery)->max('price_inr') ?? 50000);

        $minPrice = $request->filled('min_price') ? max(0, (int) $request->input('min_price')) : null;
        $maxPrice = $request->filled('max_price') ? max(0, (int) $request->input('max_price')) : null;
        $colour = trim((string) $request->input('colour', ''));
        $category = trim((string) $request->input('category', ''));

        if ($visit && ! $request->hasAny(['min_price', 'max_price', 'colour', 'category', 'reset'])) {
            $minPrice = $visit->budget_min;
            $maxPrice = $visit->budget_max;
            $colour = (string) ($visit->preferred_colour ?? '');
            $category = (string) ($visit->preferred_category ?? '');
        }

        $filteredQuery = (clone $availableQuery)->orderBy('name');
        if ($minPrice !== null) {
            $filteredQuery->where('price_inr', '>=', $minPrice);
        }
        if ($maxPrice !== null && $maxPrice > 0) {
            $filteredQuery->where('price_inr', '<=', $maxPrice);
        }
        if ($colour !== '' && strtolower($colour) !== 'all') {
            $filteredQuery->where('colour', 'like', '%'.$colour.'%');
        }
        if ($category !== '' && strtolower($category) !== 'all') {
            $filteredQuery->where('category', $category);
        }

        return Inertia::render('Storefront/Catalogue', [
            'shop' => $shop->publicBrandConfig(),
            'products' => $filteredQuery->paginate(24)->withQueryString()
                ->through(fn (Product $item) => $item->publicDetails($shop)),
            'filterOptions' => [
                'colours' => $colours,
                'categories' => $categories,
                'min_price' => $minAvailable,
                'max_price' => $maxAvailable,
            ],
            'activeFilters' => [
                'min_price' => $minPrice,
                'max_price' => $maxPrice,
                'colour' => $colour !== '' ? $colour : null,
                'category' => $category !== '' ? $category : null,
            ],
            'customerVisit' => $visit ? $this->serializeCustomerVisit($shop, $visit) : null,
            'initialCircle' => $visit ? app(ShopCircleService::class)->serializeCircleState($shop, $visit) : null,
            'sessionPreviews' => $this->serializeSessionPreviews($request, $shop),
            'garmentCatalog' => ShowroomGarmentCatalog::all(),
            'otpDemoMode' => config('curate.otp_driver', 'demo') === 'demo',
            'otpResendCooldown' => (int) config('curate.otp_resend_cooldown_seconds', 45),
        ]);
    }

    public function sendOtp(Request $request, Shop $shop, OtpDeliveryService $otpDelivery): JsonResponse
    {
        $data = $request->validate([
            'phone' => ['required', 'string', 'max:24'],
            'name' => ['nullable', 'string', 'max:120'],
        ]);

        $digits = preg_replace('/\D+/', '', $data['phone']) ?? '';
        if (strlen($digits) < 10 || strlen($digits) > 15) {
            throw ValidationException::withMessages(['phone' => 'Enter a valid 10 to 15 digit mobile number.']);
        }

        $sessionHash = $this->visitSessionHash($request, $shop);
        $cooldown = max(5, (int) config('curate.otp_resend_cooldown_seconds', 45));
        $visit = $shop->visits()->where('session_token_hash', $sessionHash)->first();
        $normalizedPhone = '+'.$digits;

        if ($visit && $visit->phone === $normalizedPhone && $visit->otp_last_sent_at) {
            $elapsed = (int) $visit->otp_last_sent_at->diffInSeconds(now());
            if ($elapsed < $cooldown) {
                $remaining = max(1, $cooldown - $elapsed);

                return response()->json([
                    'message' => "Please wait {$remaining}s before requesting another OTP.",
                    'retry_after' => $remaining,
                ], 429);
            }
        }

        $otp = (string) random_int(100000, 999999);

        if (! $visit) {
            $visit = $shop->visits()->create([
                'customer_code' => $this->generateUniqueCustomerCode($shop),
                'session_token_hash' => $sessionHash,
                'phone' => $normalizedPhone,
                'name' => $data['name'] ?? null,
                'otp_hash' => Hash::make($otp),
                'otp_expires_at' => now()->addMinutes(10),
                'otp_last_sent_at' => now(),
                'status' => 'browsing',
                'last_active_at' => now(),
            ]);
        } else {
            $visit->update([
                'phone' => $normalizedPhone,
                'name' => ($data['name'] ?? null) ?: $visit->name,
                'otp_hash' => Hash::make($otp),
                'otp_expires_at' => now()->addMinutes(10),
                'otp_last_sent_at' => now(),
                'verified_at' => null,
                'last_active_at' => now(),
            ]);
        }

        $delivery = $otpDelivery->send($visit->phone, $otp, $shop->name);

        return response()->json([
            'sent' => true,
            'channel' => $delivery['channel'],
            'masked_phone' => $this->maskPhone($visit->phone),
            'expires_in' => 600,
            'resend_in' => $cooldown,
            'demo_otp' => $delivery['demo_otp'],
        ]);
    }

    public function verifyOtp(Request $request, Shop $shop): JsonResponse
    {
        $data = $request->validate([
            'phone' => ['required', 'string', 'max:24'],
            'otp' => ['required', 'string', 'size:6'],
            'name' => ['nullable', 'string', 'max:120'],
        ]);

        $digits = preg_replace('/\D+/', '', $data['phone']) ?? '';
        $sessionHash = $this->visitSessionHash($request, $shop);
        $visit = $shop->visits()->where('session_token_hash', $sessionHash)->first();

        if (
            ! $visit
            || $visit->phone !== '+'.$digits
            || ! $visit->otp_hash
            || ! $visit->otp_expires_at
            || $visit->otp_expires_at->isPast()
            || ! Hash::check($data['otp'], $visit->otp_hash)
        ) {
            throw ValidationException::withMessages(['otp' => 'Invalid or expired OTP. Please request a new code.']);
        }

        $visit->update([
            'name' => ($data['name'] ?? null) ?: $visit->name,
            'otp_hash' => null,
            'otp_expires_at' => null,
            'verified_at' => now(),
            'last_active_at' => now(),
        ]);

        $freshVisit = $visit->fresh();

        return response()->json([
            'verified' => true,
            'customer_visit' => $this->serializeCustomerVisit($shop, $freshVisit),
            'circle' => app(ShopCircleService::class)->serializeCircleState($shop, $freshVisit),
        ]);
    }

    public function updatePreferences(Request $request, Shop $shop): JsonResponse
    {
        $visit = $this->requireVerifiedVisit($request, $shop);
        $data = $request->validate([
            'budget_min' => ['nullable', 'integer', 'min:0', 'max:10000000'],
            'budget_max' => ['nullable', 'integer', 'min:0', 'max:10000000'],
            'preferred_colour' => ['nullable', 'string', 'max:60'],
            'preferred_category' => ['nullable', 'string', 'max:40'],
        ]);

        $visit->update([
            'budget_min' => $data['budget_min'] ?? null,
            'budget_max' => $data['budget_max'] ?? null,
            'preferred_colour' => ($data['preferred_colour'] ?? null) !== 'all' ? ($data['preferred_colour'] ?? null) : null,
            'preferred_category' => ($data['preferred_category'] ?? null) !== 'all' ? ($data['preferred_category'] ?? null) : null,
            'last_active_at' => now(),
        ]);

        return response()->json([
            'customer_visit' => $this->serializeCustomerVisit($shop, $visit->fresh()),
        ]);
    }

    public function toggleItem(Request $request, Shop $shop, Product $product): JsonResponse
    {
        $visit = $this->requireVerifiedVisit($request, $shop);
        $data = $request->validate([
            'action' => ['required', 'in:like,cart'],
        ]);

        $item = ShopCustomerItem::firstOrCreate([
            'shop_customer_visit_id' => $visit->id,
            'product_id' => $product->id,
        ]);

        if ($data['action'] === 'like') {
            $item->liked = ! $item->liked;
        } else {
            $item->in_cart = ! $item->in_cart;
        }

        if (! $item->liked && ! $item->in_cart) {
            $item->delete();
        } else {
            $item->save();
        }

        $visit->update(['last_active_at' => now()]);
        ShopFloorUpdated::forShop($shop, $visit->customer_code, 'cart');

        return response()->json([
            'customer_visit' => $this->serializeCustomerVisit($shop, $visit->fresh()),
        ]);
    }

    public function chat(Request $request, Shop $shop): JsonResponse
    {
        $visit = $this->requireVerifiedVisit($request, $shop);

        $visit->messages()
            ->where('sender_type', 'salesman')
            ->whereNull('read_at')
            ->update(['read_at' => now()]);

        return response()->json([
            'messages' => $this->serializeCustomerMessages($shop, $visit),
            'customer_visit' => $this->serializeCustomerVisit($shop, $visit->fresh()),
        ]);
    }

    public function sendChat(Request $request, Shop $shop): JsonResponse
    {
        $visit = $this->requireVerifiedVisit($request, $shop);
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
            'sender_type' => 'customer',
            'product_id' => $product?->id,
            'body' => trim($data['body']),
        ]);

        $visit->update(['last_active_at' => now()]);
        ShopFloorUpdated::forShop($shop, $visit->customer_code, 'message');

        return response()->json([
            'messages' => $this->serializeCustomerMessages($shop, $visit),
        ], 201);
    }

    public function product(Request $request, Shop $shop, Product $product): Response
    {
        $preview = $product->previews()->where('session_hash', $this->sessionHash($request))
            ->where('expires_at', '>', now())->latest('id')->first();
        $details = $product->publicDetails($shop);
        $visit = $this->verifiedVisit($request, $shop);
        $visitItem = $visit ? $visit->items()->where('product_id', $product->id)->first() : null;

        return Inertia::render('Storefront/Product', [
            'shop' => $shop->publicBrandConfig(),
            'product' => $details,
            'initialPreview' => $preview ? $this->previewDetails($preview) : null,
            'allowanceAvailable' => $shop->credit_balance > 0 && $shop->monthlyUsage() < $shop->monthly_limit,
            'customerVisit' => $visit ? $this->serializeCustomerVisit($shop, $visit) : null,
            'initialCircle' => $visit ? app(ShopCircleService::class)->serializeCircleState($shop, $visit) : null,
            'sessionPreviews' => $this->serializeSessionPreviews($request, $shop),
            'garmentCatalog' => ShowroomGarmentCatalog::all(),
            'otpDemoMode' => config('curate.otp_driver', 'demo') === 'demo',
            'otpResendCooldown' => (int) config('curate.otp_resend_cooldown_seconds', 45),
            'customerItemState' => $visit ? [
                'verified' => true,
                'customer_code' => $visit->customer_code,
                'liked' => (bool) ($visitItem?->liked ?? false),
                'in_cart' => (bool) ($visitItem?->in_cart ?? false),
            ] : null,
        ])->withViewData('productCard', [
            'title' => $product->name.' · '.$shop->name,
            'description' => '₹'.number_format($product->price_inr).' · '.$product->code.' · '.($product->available ? 'Available to enquire' : 'Currently unavailable'),
            'image' => $details['photo_url'], 'url' => $details['url'], 'shop' => $shop->name,
        ]);
    }

    public function photo(Shop $shop, Product $product, MediaStorageService $media)
    {
        $path = $product->effectivePhotoPath();
        if (! $path || ! Storage::disk('local')->exists($path)) {
            $title = htmlspecialchars($product->code.' · '.$product->name, ENT_XML1, 'UTF-8');
            $svg = <<<SVG
<svg xmlns="http://www.w3.org/2000/svg" width="500" height="650" viewBox="0 0 500 650">
  <rect width="500" height="650" fill="#FAF7F2"/>
  <rect x="20" y="20" width="460" height="610" rx="24" fill="none" stroke="#DFD4C5" stroke-width="2" stroke-dasharray="8 8"/>
  <text x="250" y="295" text-anchor="middle" fill="#8B1E3F" font-family="sans-serif" font-size="18" font-weight="bold">NO SHOP PHOTO YET</text>
  <text x="250" y="330" text-anchor="middle" fill="#4F474C" font-family="sans-serif" font-size="13">{$title}</text>
  <text x="250" y="365" text-anchor="middle" fill="#6B6168" font-family="sans-serif" font-size="12">Synced from POS • Snap outfit to preview</text>
</svg>
SVG;

            return response($svg, 200, [
                'Content-Type' => 'image/svg+xml',
                'Cache-Control' => 'no-store',
            ]);
        }

        return $media->streamDecryptedResponse($path, 'local', [
            'Cache-Control' => 'public, max-age=0, must-revalidate',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function lookupProduct(Request $request, Shop $shop): JsonResponse
    {
        $needle = trim((string) $request->query('code', ''));
        if ($needle === '') {
            throw ValidationException::withMessages(['code' => 'Enter a Product ID or Barcode.']);
        }

        $product = $this->findByCodeOrBarcode($shop, $needle);
        if (! $product) {
            throw ValidationException::withMessages(['code' => "No garment found for ID/Barcode \"{$needle}\" in {$shop->name}."]);
        }

        return response()->json(['product' => $product->publicDetails($shop)]);
    }

    public function snapProduct(Request $request, Shop $shop, MediaStorageService $media): JsonResponse
    {
        if (! $shop->isFeatureEnabled('customer_snap_product')) {
            throw ValidationException::withMessages([
                'code_or_barcode' => 'Uncatalogued garment upload is currently turned off by the showroom admin.',
            ]);
        }

        $this->requireVerifiedVisit($request, $shop);

        $data = $request->validate([
            'code_or_barcode' => ['required', 'string', 'max:64'],
            'photo' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'extensions:jpg,jpeg,png,webp', 'max:10240'],
            'name' => ['nullable', 'string', 'max:160'],
            'category' => ['nullable', Rule::in(Product::CATEGORIES)],
        ]);

        $needle = trim($data['code_or_barcode']);
        $product = $this->findByCodeOrBarcode($shop, $needle);
        $fallbackSaved = false;
        $createdFromSnap = false;

        if (! $product) {
            if (! $request->hasFile('photo')) {
                throw ValidationException::withMessages([
                    'photo' => "Code \"{$needle}\" is not in the catalogue yet — upload or snap the outfit photo along with the product code to try AI on it.",
                ]);
            }

            $normalizedCode = Str::upper(trim((string) preg_replace('/[^A-Za-z0-9_-]+/', '-', $needle), '-'));
            if ($normalizedCode === '') {
                $normalizedCode = 'RACK-'.strtoupper(Str::random(5));
            }
            $normalizedCode = Str::limit($normalizedCode, 64, '');

            $storedPath = $media->storePrivateImage($request->file('photo'), 'catalogues/'.$shop->id.'/pending');
            $category = in_array($data['category'] ?? '', Product::CATEGORIES, true) ? $data['category'] : 'saree';
            $customName = trim((string) ($data['name'] ?? ''));

            $product = $shop->products()->create([
                'code' => $normalizedCode,
                'barcode' => ($needle !== $normalizedCode || ctype_digit($normalizedCode)) ? $needle : null,
                'name' => $customName !== '' ? $customName : "Showroom Rack Piece · {$normalizedCode}",
                'category' => $category,
                'details' => 'Uploaded by customer on showroom floor (not yet in POS/catalogue) · Pending Owner/Salesman approval.',
                'price_inr' => 0,
                'pending_photo_path' => $storedPath,
                'photo_source' => 'customer_pending',
                'available' => false,
            ]);
            $fallbackSaved = true;
            $createdFromSnap = true;
        } elseif ($request->hasFile('photo') && ! $product->photo_path) {
            $oldPending = $product->pending_photo_path;
            $storedPath = $media->storePrivateImage($request->file('photo'), 'catalogues/'.$shop->id.'/pending');
            $product->update([
                'pending_photo_path' => $storedPath,
                'photo_source' => 'customer_pending',
            ]);
            if ($oldPending && $oldPending !== $storedPath) {
                $media->deleteIfPresent($oldPending);
            }
            $fallbackSaved = true;
        }

        if ($fallbackSaved) {
            $visit = $this->verifiedVisit($request, $shop);
            ShopFloorUpdated::forShop($shop, $visit?->customer_code ?? 'WALKIN', 'pending_photo');
        }

        return response()->json([
            'product' => $product->fresh()->publicDetails($shop),
            'fallback_saved' => $fallbackSaved,
            'created_from_snap' => $createdFromSnap,
            'held_for_confirmation' => $product->fresh()->photo_source === 'customer_pending',
        ]);
    }

    public function tryOn(Request $request, Shop $shop, Product $product, ShopPreviewService $service, MediaStorageService $media): JsonResponse
    {
        $data = $request->validate([
            'photo' => ['required_without:reuse_session_selfie', 'nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'extensions:jpg,jpeg,png,webp', 'max:10240'],
            'reuse_session_selfie' => ['nullable', 'boolean'],
            'garment_photo' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'extensions:jpg,jpeg,png,webp', 'max:10240'],
            'consent' => ['accepted'], 'request_key' => ['required', 'uuid'],
        ]);

        $visit = $this->verifiedVisit($request, $shop);
        $reuseSelfiePath = null;

        if ($request->hasFile('photo') && $visit) {
            $oldSelfie = $visit->session_selfie_path;
            $savedSelfie = $media->storePrivateImage($request->file('photo'), "showroom-selfies/{$visit->id}");
            $visit->update([
                'session_selfie_path' => $savedSelfie,
                'session_selfie_expires_at' => now()->addDay(),
                'last_active_at' => now(),
            ]);
            if ($oldSelfie && $oldSelfie !== $savedSelfie) {
                $media->deleteIfPresent($oldSelfie);
            }
        } elseif (! $request->hasFile('photo') && $request->boolean('reuse_session_selfie')) {
            if (
                ! $visit
                || ! $visit->session_selfie_path
                || ! $visit->session_selfie_expires_at?->isFuture()
                || ! Storage::disk('local')->exists($visit->session_selfie_path)
            ) {
                throw ValidationException::withMessages(['photo' => 'Your saved session photo expired. Please upload or take a photo.']);
            }
            $reuseSelfiePath = $visit->session_selfie_path;
        }

        $preview = $service->reserve(
            $shop,
            $product,
            $this->sessionHash($request),
            $data['request_key'],
            $request->file('photo'),
            $request->file('garment_photo'),
            $reuseSelfiePath,
        );

        return response()->json($this->previewDetails($preview), 202)->header('Cache-Control', 'private, no-store');
    }

    public function selfie(Request $request, Shop $shop, MediaStorageService $media): \Symfony\Component\HttpFoundation\Response
    {
        $visit = $this->requireVerifiedVisit($request, $shop);
        abort_unless(
            $visit->session_selfie_path
            && $visit->session_selfie_expires_at?->isFuture()
            && Storage::disk('local')->exists($visit->session_selfie_path),
            404,
        );

        return $media->streamDecryptedResponse($visit->session_selfie_path, 'local', [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
            'Referrer-Policy' => 'no-referrer',
        ]);
    }

    public function status(Request $request, ShopPreview $preview): JsonResponse
    {
        $this->requireOwner($request, $preview);

        return response()->json($this->previewDetails($preview))->header('Cache-Control', 'private, no-store');
    }

    public function image(Request $request, ShopPreview $preview, MediaStorageService $media): \Symfony\Component\HttpFoundation\Response
    {
        $this->requireOwner($request, $preview);

        return $this->sharedImage($preview, $media);
    }

    public function share(Request $request, ShopPreview $preview): JsonResponse
    {
        $this->requireOwner($request, $preview);
        abort_unless($preview->status === GenerationStatus::Completed && $preview->result_path, 409);

        return response()->json(['url' => URL::temporarySignedRoute('storefront.shared', $preview->expires_at, ['preview' => $preview])])
            ->header('Cache-Control', 'private, no-store');
    }

    public function sharedImage(ShopPreview $preview, MediaStorageService $media): \Symfony\Component\HttpFoundation\Response
    {
        abort_unless($preview->expires_at->isFuture() && $preview->status === GenerationStatus::Completed && $preview->result_path, 404);

        return $media->streamDecryptedResponse($preview->result_path, 'local', [
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
            'Referrer-Policy' => 'no-referrer',
            'Content-Security-Policy' => "sandbox; default-src 'none'; img-src data:",
        ]);
    }

    public function endSession(Request $request, ShopPreviewService $service, MediaStorageService $media): JsonResponse
    {
        ShopPreview::where('session_hash', $this->sessionHash($request))
            ->eachById(fn (ShopPreview $preview) => $service->forget($preview));

        foreach ($request->session()->all() as $sessionKey => $sessionVal) {
            if (is_string($sessionKey) && str_starts_with($sessionKey, 'shop_visit_token_') && is_string($sessionVal)) {
                $hash = hash('sha256', $sessionVal);
                ShopCustomerVisit::where('session_token_hash', $hash)->each(function (ShopCustomerVisit $v) use ($media): void {
                    $media->deleteIfPresent($v->session_selfie_path);
                    $v->update(['session_selfie_path' => null, 'session_selfie_expires_at' => null]);
                });
            }
        }

        $request->session()->forget('showroom_shopper');

        return response()->json(['cleared' => true]);
    }

    public function whatsapp(Shop $shop, Product $product): JsonResponse
    {
        $product->increment('whatsapp_clicks');
        $message = "Hi {$shop->name}, is {$product->name} ({$product->code}) available?";

        return response()->json(['url' => 'https://wa.me/'.$shop->whatsapp_number.'?text='.rawurlencode($message)]);
    }

    public function hold(Request $request, Shop $shop, Product $product): JsonResponse
    {
        if (! $product->available) {
            throw ValidationException::withMessages(['product' => 'This item is currently unavailable.']);
        }
        $data = $request->validate([
            'request_key' => ['required', 'uuid'],
            'name' => ['required', 'string', 'max:120'],
            'contact' => ['required', 'string', 'max:120'],
            'consent' => ['accepted'],
        ]);
        $product->enquiries()->firstOrCreate(['request_key' => $data['request_key']], [
            'name' => $data['name'], 'contact' => $data['contact'],
        ]);

        return response()->json(['message' => 'Your request is with the showroom. Staff will contact you to confirm availability.'], 201);
    }

    public function smartTryOn(
        Request $request,
        Shop $shop,
        ShopPreviewService $service,
        MediaStorageService $media,
    ): JsonResponse {
        $data = $request->validate([
            'audience' => ['required', Rule::in(ShowroomGarmentCatalog::AUDIENCES)],
            'garment_type' => ['required', 'string', 'max:120'],
            'capture_mode' => ['nullable', 'in:complex_single_item,multi_item_compare'],
            'photo' => ['required_without:reuse_session_selfie', 'nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'extensions:jpg,jpeg,png,webp', 'max:10240'],
            'reuse_session_selfie' => ['nullable', 'boolean'],
            'consent' => ['accepted'],
            // Mode A: Complex Single Item (1 to 3 angle/part photos of SAME outfit)
            'code_or_barcode' => ['nullable', 'string', 'max:64'],
            'item_name' => ['nullable', 'string', 'max:160'],
            'angle_photos' => ['nullable', 'array', 'max:3'],
            'angle_photos.*' => ['image', 'mimes:jpg,jpeg,png,webp', 'extensions:jpg,jpeg,png,webp', 'max:10240'],
            // Mode B: Multi-Item Compare (1 to 3 DIFFERENT items, 1 photo each)
            'compare_codes' => ['nullable', 'array', 'max:3'],
            'compare_codes.*' => ['nullable', 'string', 'max:64'],
            'compare_names' => ['nullable', 'array', 'max:3'],
            'compare_names.*' => ['nullable', 'string', 'max:160'],
            'compare_photos' => ['nullable', 'array', 'max:3'],
            'compare_photos.*' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'extensions:jpg,jpeg,png,webp', 'max:10240'],
        ]);

        $resolved = ShowroomGarmentCatalog::resolve($data['garment_type']);
        $mode = $data['capture_mode'] ?? $resolved['capture_mode'];
        $audience = $data['audience'];
        $visit = $this->verifiedVisit($request, $shop);
        $sessionHash = $this->sessionHash($request);

        // Stage customer selfie once so it can be shared across 1–3 items in this batch
        $sharedSelfiePath = null;
        if ($request->hasFile('photo')) {
            $dir = $visit ? "showroom-selfies/{$visit->id}" : "showroom-selfies/guest-".substr($sessionHash, 0, 16);
            $sharedSelfiePath = $media->storePrivateImage($request->file('photo'), $dir);
            if ($visit) {
                $old = $visit->session_selfie_path;
                $visit->update([
                    'session_selfie_path' => $sharedSelfiePath,
                    'session_selfie_expires_at' => now()->addDay(),
                    'audience_preference' => $audience,
                    'last_active_at' => now(),
                ]);
                if ($old && $old !== $sharedSelfiePath) {
                    $media->deleteIfPresent($old);
                }
            }
        } elseif ($request->boolean('reuse_session_selfie')) {
            if (
                ! $visit
                || ! $visit->session_selfie_path
                || ! $visit->session_selfie_expires_at?->isFuture()
                || ! Storage::disk('local')->exists($visit->session_selfie_path)
            ) {
                throw ValidationException::withMessages(['photo' => 'Your saved session photo expired. Please upload or capture your photo.']);
            }
            $sharedSelfiePath = $visit->session_selfie_path;
            $visit->update(['audience_preference' => $audience, 'last_active_at' => now()]);
        }

        if ($mode === 'complex_single_item') {
            /** @var array<int, UploadedFile> $angleFiles */
            $angleFiles = array_values(array_filter((array) $request->file('angle_photos', [])));
            $codeInput = trim((string) ($data['code_or_barcode'] ?? ''));
            $product = $codeInput !== '' ? $this->findByCodeOrBarcode($shop, $codeInput) : null;

            if (! $product && empty($angleFiles)) {
                throw ValidationException::withMessages([
                    'angle_photos' => 'Upload 1 to 3 angle photos (e.g. front, blouse/vest, pallu/detail) or scan a catalogued Product Code.',
                ]);
            }

            $compositePath = null;
            if (! empty($angleFiles)) {
                $sheet = $media->buildCompositeGarmentSheet($angleFiles, 'catalogues/'.$shop->id.'/pending');
                $compositePath = $sheet['composite_path'];

                if (! $product) {
                    $normalizedCode = $codeInput !== ''
                        ? Str::limit(Str::upper(trim((string) preg_replace('/[^A-Za-z0-9_-]+/', '-', $codeInput), '-')), 64, '')
                        : 'TRY-'.strtoupper(Str::random(5));
                    if ($normalizedCode === '') {
                        $normalizedCode = 'TRY-'.strtoupper(Str::random(5));
                    }
                    $customName = trim((string) ($data['item_name'] ?? ''));
                    $product = $shop->products()->create([
                        'code' => $normalizedCode,
                        'barcode' => ($codeInput !== '' && $codeInput !== $normalizedCode) ? $codeInput : null,
                        'name' => $customName !== '' ? $customName : ($resolved['label']." · {$normalizedCode}"),
                        'category' => $resolved['category'],
                        'audience' => $audience,
                        'garment_type' => $resolved['key'],
                        'details' => count($angleFiles).' angle photo(s) captured on showroom floor · Pending Owner/Salesman approval.',
                        'price_inr' => 0,
                        'stock_qty' => 1,
                        'pending_photo_path' => $compositePath,
                        'extra_photos_json' => $sheet['stored_paths'],
                        'photo_source' => 'customer_pending',
                        'available' => false,
                    ]);
                } else {
                    $updates = [
                        'audience' => $product->audience ?: $audience,
                        'garment_type' => $product->garment_type ?: $resolved['key'],
                        'extra_photos_json' => $sheet['stored_paths'],
                    ];
                    if (! $product->photo_path) {
                        $updates['pending_photo_path'] = $compositePath;
                        $updates['photo_source'] = 'customer_pending';
                    }
                    $product->update($updates);
                }
            } elseif ($product && (! $product->audience || ! $product->garment_type)) {
                $product->update([
                    'audience' => $product->audience ?: $audience,
                    'garment_type' => $product->garment_type ?: $resolved['key'],
                ]);
            }

            $preview = $service->reserve(
                $shop,
                $product,
                $sessionHash,
                (string) Str::uuid(),
                null,
                null,
                $sharedSelfiePath,
                $compositePath,
            );

            return response()->json([
                'mode' => 'complex_single_item',
                'audience' => $audience,
                'garment_type' => $resolved['key'],
                'garment_label' => $resolved['label'],
                'items' => [[
                    'product' => $product->fresh()->publicDetails($shop),
                    'preview' => $this->previewDetails($preview),
                    'angle_count' => max(1, count($angleFiles)),
                ]],
            ], 202)->header('Cache-Control', 'private, no-store');
        }

        // Mode B: Multi-Item Compare (1, 2, or max 3 DIFFERENT items)
        $codes = (array) ($data['compare_codes'] ?? []);
        $names = (array) ($data['compare_names'] ?? []);
        $photos = (array) $request->file('compare_photos', []);
        $slotIndexes = array_unique(array_merge(array_keys($codes), array_keys($names), array_keys($photos)));
        sort($slotIndexes);

        $preparedItems = [];
        foreach (array_slice($slotIndexes, 0, 3) as $idx) {
            $cInput = trim((string) ($codes[$idx] ?? ''));
            $nInput = trim((string) ($names[$idx] ?? ''));
            /** @var ?UploadedFile $gFile */
            $gFile = $photos[$idx] ?? null;

            if ($cInput === '' && ! $gFile) {
                continue;
            }

            $prod = $cInput !== '' ? $this->findByCodeOrBarcode($shop, $cInput) : null;
            $preStoredGarment = null;

            if ($gFile) {
                $preStoredGarment = $media->storePrivateImage($gFile, 'catalogues/'.$shop->id.'/pending');
                if (! $prod) {
                    $normCode = $cInput !== ''
                        ? Str::limit(Str::upper(trim((string) preg_replace('/[^A-Za-z0-9_-]+/', '-', $cInput), '-')), 64, '')
                        : 'CMP-'.strtoupper(Str::random(5));
                    if ($normCode === '' || $shop->products()->where('code', $normCode)->exists()) {
                        $normCode = 'CMP-'.strtoupper(Str::random(5));
                    }
                    $prod = $shop->products()->create([
                        'code' => $normCode,
                        'barcode' => ($cInput !== '' && $cInput !== $normCode) ? $cInput : null,
                        'name' => $nInput !== '' ? $nInput : ($resolved['label'].' #'.(count($preparedItems) + 1)),
                        'category' => $resolved['category'],
                        'audience' => $audience,
                        'garment_type' => $resolved['key'],
                        'details' => 'Captured in Smart Multi-Item Comparison · Pending Owner/Salesman approval.',
                        'price_inr' => 0,
                        'stock_qty' => 1,
                        'pending_photo_path' => $preStoredGarment,
                        'photo_source' => 'customer_pending',
                        'available' => false,
                    ]);
                } elseif (! $prod->photo_path) {
                    $prod->update([
                        'pending_photo_path' => $preStoredGarment,
                        'photo_source' => 'customer_pending',
                        'audience' => $prod->audience ?: $audience,
                        'garment_type' => $prod->garment_type ?: $resolved['key'],
                    ]);
                }
            }

            if (! $prod) {
                throw ValidationException::withMessages([
                    'compare_photos' => "Code \"{$cInput}\" is not in the catalogue — snap or upload its photo to compare.",
                ]);
            }

            $preparedItems[] = ['product' => $prod, 'garment_path' => $preStoredGarment];
        }

        if (empty($preparedItems)) {
            throw ValidationException::withMessages([
                'compare_photos' => 'Select or upload 1 to 3 items to generate and compare looks.',
            ]);
        }

        $results = [];
        foreach ($preparedItems as $entry) {
            /** @var Product $itemProd */
            $itemProd = $entry['product'];
            $preview = $service->reserve(
                $shop,
                $itemProd,
                $sessionHash,
                (string) Str::uuid(),
                null,
                null,
                $sharedSelfiePath,
                $entry['garment_path'],
            );
            $results[] = [
                'product' => $itemProd->fresh()->publicDetails($shop),
                'preview' => $this->previewDetails($preview),
                'angle_count' => 1,
            ];
        }

        return response()->json([
            'mode' => 'multi_item_compare',
            'audience' => $audience,
            'garment_type' => $resolved['key'],
            'garment_label' => $resolved['label'],
            'items' => $results,
        ], 202)->header('Cache-Control', 'private, no-store');
    }

    public function pairingSuggestions(
        Request $request,
        Shop $shop,
        ShowroomPairingAdvisorService $advisor,
    ): JsonResponse {
        if (! $shop->isFeatureEnabled('pairing_advisor')) {
            throw ValidationException::withMessages([
                'garment_type' => 'AI Pairing suggestions are currently turned off by the showroom admin.',
            ]);
        }

        $data = $request->validate([
            'audience' => ['required', Rule::in(ShowroomGarmentCatalog::AUDIENCES)],
            'garment_type' => ['required', 'string', 'max:120'],
            'product_code' => ['nullable', 'string', 'max:64'],
            'colour' => ['nullable', 'string', 'max:80'],
        ]);

        $product = ! empty($data['product_code'])
            ? $this->findByCodeOrBarcode($shop, trim($data['product_code']))
            : null;

        return response()->json(
            $advisor->suggest(
                $shop,
                $data['audience'],
                $data['garment_type'],
                $product,
                $data['colour'] ?? null,
            ),
        );
    }

    public function confirmPurchase(Request $request, Shop $shop): JsonResponse
    {
        $data = $request->validate([
            'product_codes' => ['required', 'array', 'min:1', 'max:5'],
            'product_codes.*' => ['required', 'string', 'max:64'],
            'audience' => ['nullable', Rule::in(ShowroomGarmentCatalog::AUDIENCES)],
            'garment_type' => ['nullable', 'string', 'max:80'],
            'decision' => ['required', 'in:confirmed,hold_review'],
            'payment_method' => ['nullable', 'in:upi_qr,pay_at_counter'],
            'upi_txn_ref' => ['nullable', 'string', 'max:64'],
            'notes' => ['nullable', 'string', 'max:300'],
        ]);

        $paymentMethod = $data['payment_method'] ?? 'pay_at_counter';
        if ($paymentMethod === 'upi_qr' && ! $shop->isFeatureEnabled('upi_online_payment')) {
            throw ValidationException::withMessages([
                'payment_method' => 'Online UPI payment is currently turned off by the showroom admin.',
            ]);
        }
        $paymentStatus = $paymentMethod === 'upi_qr' ? 'upi_submitted' : 'pending';
        $upiTxnRef = trim((string) ($data['upi_txn_ref'] ?? '')) ?: null;

        $visit = $this->verifiedVisit($request, $shop);
        $confirmedCodes = [];
        $totalInr = 0;

        DB::transaction(function () use ($shop, $visit, $data, $paymentMethod, $paymentStatus, $upiTxnRef, &$confirmedCodes, &$totalInr): void {
            foreach ($data['product_codes'] as $rawCode) {
                $product = $this->findByCodeOrBarcode($shop, trim($rawCode));
                if (! $product) {
                    continue;
                }

                $audience = $data['audience'] ?? $product->audience ?? $visit?->audience_preference ?? 'female';
                $garmentType = $data['garment_type'] ?? $product->garment_type ?? $product->category;
                $totalInr += (int) $product->price_inr;

                ShopPurchaseConfirmation::create([
                    'shop_id' => $shop->id,
                    'product_id' => $product->id,
                    'shop_customer_visit_id' => $visit?->id,
                    'audience' => $audience,
                    'garment_type' => $garmentType,
                    'quantity' => 1,
                    'unit_price_inr' => $product->price_inr,
                    'decision' => $data['decision'],
                    'payment_method' => $paymentMethod,
                    'payment_status' => $paymentStatus,
                    'upi_txn_ref' => $upiTxnRef,
                    'notes' => $data['notes'] ?? null,
                ]);

                if ($data['decision'] === 'confirmed') {
                    $nextStock = max(0, ((int) ($product->stock_qty ?? 1)) - 1);
                    $product->update([
                        'stock_qty' => $nextStock,
                        'available' => $nextStock > 0,
                        'audience' => $product->audience ?: $audience,
                        'garment_type' => $product->garment_type ?: $garmentType,
                    ]);

                    $product->enquiries()->create([
                        'request_key' => (string) Str::uuid(),
                        'name' => $visit?->name ?: ($visit?->customer_code ?: 'Showroom Smart Buyer'),
                        'contact' => $visit?->phone ?: 'In-Store Confirmed',
                        'status' => 'sold',
                        'confirmed_at' => now(),
                        'sold_at' => now(),
                    ]);

                    if ($visit) {
                        ShopCustomerItem::updateOrCreate(
                            ['shop_customer_visit_id' => $visit->id, 'product_id' => $product->id],
                            ['in_cart' => true, 'salesman_status' => 'sold'],
                        );
                    }
                } else {
                    $product->enquiries()->create([
                        'request_key' => (string) Str::uuid(),
                        'name' => $visit?->name ?: ($visit?->customer_code ?: 'Showroom Trial Hold'),
                        'contact' => $visit?->phone ?: 'In-Store Hold',
                        'status' => 'requested',
                    ]);

                    if ($visit) {
                        ShopCustomerItem::updateOrCreate(
                            ['shop_customer_visit_id' => $visit->id, 'product_id' => $product->id],
                            ['in_cart' => true, 'salesman_status' => 'ready'],
                        );
                    }
                }

                $confirmedCodes[] = $product->code;
            }
        });

        if (empty($confirmedCodes)) {
            throw ValidationException::withMessages(['product_codes' => 'No matching showroom products found to confirm.']);
        }

        if ($visit) {
            $visit->update(['last_active_at' => now()]);
        }
        ShopFloorUpdated::forShop($shop, $visit?->customer_code ?? 'WALKIN', 'purchase_confirmed');

        return response()->json([
            'confirmed' => $data['decision'] === 'confirmed',
            'decision' => $data['decision'],
            'payment_method' => $paymentMethod,
            'payment_status' => $paymentStatus,
            'upi_txn_ref' => $upiTxnRef,
            'total_inr' => $totalInr,
            'product_codes' => $confirmedCodes,
            'customer_visit' => $visit ? $this->serializeCustomerVisit($shop, $visit->fresh()) : null,
            'message' => $paymentMethod === 'upi_qr'
                ? 'UPI payment submitted & order confirmed! Shop Owner dashboard and live stock updated.'
                : ($data['decision'] === 'confirmed'
                    ? 'Purchase confirmed! Floor counter and Shop Owner inventory insights have been updated.'
                    : 'Saved to your trial hold list — floor staff and owner dashboard notified.'),
        ], 201);
    }

    private function sessionHash(Request $request): string
    {
        return hash('sha256', $request->session()->remember('showroom_shopper', fn () => Str::random(64)));
    }

    private function requireOwner(Request $request, ShopPreview $preview): void
    {
        abort_unless($preview->expires_at->isFuture() && hash_equals((string) $preview->session_hash, $this->sessionHash($request)), 404);
    }

    private function previewDetails(ShopPreview $preview): array
    {
        return [
            'id' => $preview->public_id, 'status' => $preview->status->value,
            'demo' => $preview->provider === 'mock',
            'image_url' => $preview->result_path ? route('storefront.preview.image', $preview) : null,
            'expires_at' => $preview->expires_at->toIso8601String(),
        ];
    }

    private function findByCodeOrBarcode(Shop $shop, string $needle): ?Product
    {
        $upper = strtoupper($needle);
        $normalized = strtoupper(trim((string) preg_replace('/[^A-Za-z0-9_-]+/', '-', $needle), '-'));

        return $shop->products()
            ->where(fn ($q) => $q
                ->whereRaw('upper(code) = ?', [$upper])
                ->when($normalized !== '' && $normalized !== $upper, fn ($qq) => $qq->orWhereRaw('upper(code) = ?', [$normalized]))
                ->orWhere('barcode', $needle))
            ->first();
    }

    private function visitSessionHash(Request $request, Shop $shop): string
    {
        $token = $request->session()->remember('shop_visit_token_'.$shop->id, fn () => Str::random(48));

        return hash('sha256', (string) $token);
    }

    private function verifiedVisit(Request $request, Shop $shop): ?ShopCustomerVisit
    {
        $key = 'shop_visit_token_'.$shop->id;
        if (! $request->session()->has($key)) {
            return null;
        }

        $hash = hash('sha256', (string) $request->session()->get($key));

        return $shop->visits()
            ->where('session_token_hash', $hash)
            ->whereNotNull('verified_at')
            ->first();
    }

    private function requireVerifiedVisit(Request $request, Shop $shop): ShopCustomerVisit
    {
        $visit = $this->verifiedVisit($request, $shop);
        abort_unless($visit !== null, 403, 'Verify your mobile number via OTP first.');

        return $visit;
    }

    private function generateUniqueCustomerCode(Shop $shop): string
    {
        do {
            $code = 'CUST-'.random_int(1000, 9999);
        } while ($shop->visits()->where('customer_code', $code)->exists());

        return $code;
    }

    private function maskPhone(string $phone): string
    {
        $len = strlen($phone);
        if ($len <= 4) {
            return $phone;
        }

        return substr($phone, 0, min(3, $len - 4)).str_repeat('•', max(2, $len - 7)).substr($phone, -4);
    }

    private function serializeCustomerVisit(Shop $shop, ShopCustomerVisit $visit): array
    {
        $items = $visit->items()->with('product')->get();
        $likedCodes = $items->where('liked', true)->map(fn (ShopCustomerItem $i) => $i->product->code)->values()->all();
        $cartItems = $items->where('in_cart', true)->map(fn (ShopCustomerItem $i): array => [
            'code' => $i->product->code,
            'name' => $i->product->name,
            'colour' => $i->product->colour,
            'price_inr' => $i->product->price_inr,
            'photo_url' => route('storefront.photo', [$shop, $i->product]),
            'salesman_status' => $i->salesman_status,
        ])->values()->all();

        $hasSessionSelfie = (bool) (
            $visit->session_selfie_path
            && $visit->session_selfie_expires_at?->isFuture()
            && Storage::disk('local')->exists($visit->session_selfie_path)
        );

        return [
            'customer_code' => $visit->customer_code,
            'name' => $visit->name,
            'masked_phone' => $this->maskPhone($visit->phone),
            'budget_min' => $visit->budget_min,
            'budget_max' => $visit->budget_max,
            'preferred_colour' => $visit->preferred_colour,
            'preferred_category' => $visit->preferred_category,
            'trial_room' => $visit->trial_room,
            'trial_room_status' => $visit->trial_room_status ?: 'none',
            'has_session_selfie' => $hasSessionSelfie,
            'session_selfie_url' => $hasSessionSelfie ? route('storefront.selfie', $shop) : null,
            'liked_codes' => $likedCodes,
            'cart_codes' => collect($cartItems)->pluck('code')->all(),
            'cart_items' => $cartItems,
            'messages' => $this->serializeCustomerMessages($shop, $visit),
            'unread_from_salesman' => $visit->messages()
                ->where('sender_type', 'salesman')
                ->whereNull('read_at')
                ->count(),
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function serializeSessionPreviews(Request $request, Shop $shop): array
    {
        if (! $request->session()->has('showroom_shopper')) {
            return [];
        }

        return $shop->previews()
            ->with('product:id,code,name,price_inr')
            ->where('session_hash', $this->sessionHash($request))
            ->where('status', GenerationStatus::Completed->value)
            ->whereNotNull('result_path')
            ->where('expires_at', '>', now())
            ->orderByDesc('shop_previews.id')
            ->take(8)
            ->get()
            ->map(fn (ShopPreview $p): array => [
                'id' => $p->public_id,
                'product_code' => $p->product->code,
                'product_name' => $p->product->name,
                'price_inr' => $p->product->price_inr,
                'image_url' => route('storefront.preview.image', $p),
            ])
            ->values()
            ->all();
    }

    private function serializeCustomerMessages(Shop $shop, ShopCustomerVisit $visit): array
    {
        return $visit->messages()
            ->with('product')
            ->orderBy('id')
            ->get()
            ->map(fn (ShopFloorMessage $msg): array => [
                'id' => $msg->id,
                'sender_type' => $msg->sender_type,
                'sender_label' => $msg->sender_type === 'customer' ? 'You' : 'Showroom Stylist',
                'body' => $msg->body,
                'created_at' => $msg->created_at?->toIso8601String(),
                'product' => $msg->product ? [
                    'code' => $msg->product->code,
                    'name' => $msg->product->name,
                    'colour' => $msg->product->colour,
                    'price_inr' => $msg->product->price_inr,
                    'photo_url' => route('storefront.photo', [$shop, $msg->product]),
                ] : null,
            ])
            ->values()
            ->all();
    }
}
