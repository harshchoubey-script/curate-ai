<?php

namespace App\Http\Controllers;

use App\Enums\GenerationStatus;
use App\Jobs\GenerateLookPreviewJob;
use App\Models\Look;
use App\Models\PersonalPhoto;
use App\Services\AI\StylistAdviceService;
use App\Services\Privacy\MediaStorageService;
use App\Services\Privacy\PrivacyAuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class LookController extends Controller
{
    public function store(
        Request $request,
        MediaStorageService $storage,
        PrivacyAuditService $audit,
    ): RedirectResponse {
        $validated = $request->validate([
            'personal_photo_id' => ['required', 'string'],
            'product_photo' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:10240'],
            'title' => ['required', 'string', 'max:160'],
            'category' => ['required', 'in:auto,saree,bridal_lehenga,salwar_suit,kurti,western,other'],
            'shop_name' => ['nullable', 'string', 'max:160'],
            'price_inr' => ['nullable', 'integer', 'min:0', 'max:10000000'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $user = $request->user();
        $personalPhoto = PersonalPhoto::where('public_id', $validated['personal_photo_id'])
            ->where('user_id', $user->id)
            ->first();

        if (! $personalPhoto) {
            return back()->withErrors([
                'personal_photo_id' => 'Selected personal photo was not found. Please select or upload a personal photo in Step 1.',
            ]);
        }

        if ($user->tryon_credits < 1) {
            return back()->withErrors([
                'credits' => 'You have no try-on credits remaining.',
            ]);
        }

        $productPath = $storage->storePrivateImage(
            $validated['product_photo'],
            "looks/products/{$user->id}",
        );

        $retentionDays = $user->default_retention_days ?? config('curate.privacy.default_retention_days', 30);

        $look = Look::create([
            'user_id' => $user->id,
            'personal_photo_id' => $personalPhoto->id,
            'title' => $validated['title'],
            'category' => $validated['category'],
            'disk' => 'local',
            'product_image_path' => $productPath,
            'generation_status' => GenerationStatus::Pending,
            'shop_name' => $validated['shop_name'] ?? null,
            'price_inr' => $validated['price_inr'] ?? null,
            'notes' => $validated['notes'] ?? null,
            'is_shortlisted' => true,
            'expires_at' => $retentionDays ? now()->addDays($retentionDays) : null,
        ]);

        $user->decrement('tryon_credits');

        GenerateLookPreviewJob::dispatch($look->id);

        $audit->log(
            userId: $user->id,
            actorType: 'customer',
            actorId: (string) $user->id,
            action: 'look_tryon_requested',
            subjectType: 'look',
            subjectId: $look->public_id,
            metadata: ['category' => $look->category],
            request: $request,
        );

        return back()->with('success', 'Virtual try-on queued! Your preview is generating.');
    }

    public function status(Look $look): JsonResponse
    {
        $this->authorize('view', $look);

        return response()->json([
            'id' => $look->public_id,
            'generation_status' => $look->generation_status->value,
            'generation_provider' => $look->generation_provider,
            'generated_image_url' => $look->generatedImageUrl(),
            'generation_meta' => $look->generation_meta,
        ]);
    }

    public function update(Request $request, Look $look): RedirectResponse
    {
        $this->authorize('update', $look);

        $validated = $request->validate([
            'title' => ['sometimes', 'required', 'string', 'max:160'],
            'shop_name' => ['nullable', 'string', 'max:160'],
            'price_inr' => ['nullable', 'integer', 'min:0', 'max:10000000'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'is_shortlisted' => ['sometimes', 'boolean'],
            'is_pinned_compare' => ['sometimes', 'boolean'],
        ]);

        $look->update($validated);

        return back()->with('success', 'Look details updated in MyTray.');
    }

    public function destroy(
        Request $request,
        Look $look,
        MediaStorageService $storage,
        PrivacyAuditService $audit,
    ): RedirectResponse {
        $this->authorize('delete', $look);

        $storage->deleteIfPresent($look->product_image_path, $look->disk);
        $storage->deleteIfPresent($look->generated_image_path, $look->disk);
        $publicId = $look->public_id;
        $look->forceDelete();

        $audit->log(
            userId: $request->user()->id,
            actorType: 'customer',
            actorId: (string) $request->user()->id,
            action: 'look_deleted',
            subjectType: 'look',
            subjectId: $publicId,
            request: $request,
        );

        return back()->with('success', 'Look removed from MyTray.');
    }

    public function refine(
        Request $request,
        Look $look,
        PrivacyAuditService $audit,
    ): RedirectResponse {
        $this->authorize('update', $look);

        $validated = $request->validate([
            'instruction' => ['required', 'string', 'min:3', 'max:180'],
        ]);

        $user = $request->user();
        if ($user->tryon_credits < 1) {
            return back()->with('error', 'No try-on credits remaining.');
        }

        $baseImagePath = $look->generated_image_path ?: $look->product_image_path;
        $shortTag = Str::limit(trim($validated['instruction']), 36, '…');

        $variation = Look::create([
            'user_id' => $user->id,
            'personal_photo_id' => $look->personal_photo_id,
            'title' => "{$look->title} • {$shortTag}",
            'category' => $look->category,
            'disk' => $look->disk,
            'product_image_path' => $look->product_image_path,
            'generation_status' => GenerationStatus::Pending,
            'generation_meta' => [
                'refinement_instruction' => trim($validated['instruction']),
                'refinement_base_image_path' => $baseImagePath,
                'parent_look_id' => $look->public_id,
            ],
            'shop_name' => $look->shop_name,
            'price_inr' => $look->price_inr,
            'notes' => $look->notes,
            'is_shortlisted' => true,
            'expires_at' => $look->expires_at,
        ]);

        $user->decrement('tryon_credits');
        GenerateLookPreviewJob::dispatch($variation->id);

        $audit->log(
            userId: $user->id,
            actorType: 'customer',
            actorId: (string) $user->id,
            action: 'look_ai_refinement_requested',
            subjectType: 'look',
            subjectId: $variation->public_id,
            metadata: ['parent' => $look->public_id],
            request: $request,
        );

        return back()->with('success', 'Generating your styled variation in MyTray!');
    }

    public function askStylist(
        Request $request,
        Look $look,
        StylistAdviceService $stylist,
    ): JsonResponse {
        $this->authorize('view', $look);

        $validated = $request->validate([
            'question' => ['required', 'string', 'min:2', 'max:140'],
        ]);

        $answer = $stylist->advise($look, $validated['question']);

        return response()->json([
            'question' => $validated['question'],
            'answer' => $answer,
        ]);
    }
}
