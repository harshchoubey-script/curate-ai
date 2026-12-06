<?php

namespace App\Http\Controllers;

use App\Models\PersonalPhoto;
use App\Models\PrivacyAuditLog;
use App\Models\Shop;
use App\Services\Privacy\MediaStorageService;
use App\Services\Privacy\PrivacyAuditService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class PrivacySettingsController extends Controller
{
    public function show(Request $request): Response|RedirectResponse
    {
        if ($showroom = Shop::defaultPublicShowroom()) {
            return redirect()->route('storefront.catalogue', $showroom);
        }
        if (! $request->user()) {
            return redirect()->route('login');
        }

        $user = $request->user();

        $auditLogs = PrivacyAuditLog::query()
            ->where('user_id', $user->id)
            ->latest('created_at')
            ->limit(25)
            ->get()
            ->map(fn (PrivacyAuditLog $log): array => [
                'id' => $log->id,
                'action' => $log->action,
                'actor_type' => $log->actor_type,
                'subject_type' => $log->subject_type,
                'subject_id' => $log->subject_id,
                'metadata' => $log->metadata,
                'created_at' => $log->created_at?->toIso8601String(),
            ]);

        return Inertia::render('Settings/Privacy', [
            'personalPhotoCount' => $user->personalPhotos()->count(),
            'activeCampaignCount' => $user->shareCampaigns()->where('is_revoked', false)->count(),
            'auditLogs' => $auditLogs,
        ]);
    }

    public function update(Request $request, PrivacyAuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'default_retention_days' => ['nullable', 'integer', 'min:1', 'max:365'],
            'preferred_locale' => ['required', 'in:en,hi'],
            'ai_consent_accepted' => ['boolean'],
        ]);

        $user = $request->user();
        $user->update([
            'default_retention_days' => $validated['default_retention_days'] ?? null,
            'preferred_locale' => $validated['preferred_locale'],
            'ai_consent_accepted_at' => ($validated['ai_consent_accepted'] ?? false)
                ? ($user->ai_consent_accepted_at ?? now())
                : null,
        ]);

        $request->session()->put('locale', $validated['preferred_locale']);

        $audit->log(
            userId: $user->id,
            actorType: 'customer',
            actorId: (string) $user->id,
            action: 'privacy_settings_updated',
            subjectType: 'user',
            subjectId: (string) $user->id,
            metadata: ['retention_days' => $user->default_retention_days],
            request: $request,
        );

        return back()->with('success', 'Privacy & retention preferences updated.');
    }

    public function purgeAllPhotos(
        Request $request,
        MediaStorageService $storage,
        PrivacyAuditService $audit,
    ): RedirectResponse {
        $user = $request->user();
        $photos = PersonalPhoto::withTrashed()->where('user_id', $user->id)->get();

        foreach ($photos as $photo) {
            $storage->deleteIfPresent($photo->path, $photo->disk);
            $photo->forceDelete();
        }

        $audit->log(
            userId: $user->id,
            actorType: 'customer',
            actorId: (string) $user->id,
            action: 'all_personal_photos_deleted',
            subjectType: 'user',
            subjectId: (string) $user->id,
            metadata: ['deleted_count' => $photos->count()],
            request: $request,
        );

        return back()->with('success', 'All stored personal photos have been permanently deleted.');
    }
}
