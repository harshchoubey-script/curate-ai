<?php

namespace App\Http\Controllers;

use App\Models\PersonalPhoto;
use App\Services\Privacy\MediaStorageService;
use App\Services\Privacy\PrivacyAuditService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class PersonalPhotoController extends Controller
{
    public function store(
        Request $request,
        MediaStorageService $storage,
        PrivacyAuditService $audit,
    ): RedirectResponse {
        $validated = $request->validate([
            'photo' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:10240'],
            'label' => ['required', 'string', 'max:120'],
            'consent_confirmed' => ['accepted'],
            'consent_subject_type' => ['required', 'in:self,other_consenting_person'],
        ]);

        $user = $request->user();
        $path = $storage->storePrivateImage(
            $validated['photo'],
            "personal-photos/{$user->id}",
        );

        $retentionDays = $user->default_retention_days ?? config('curate.privacy.default_retention_days', 30);

        $photo = PersonalPhoto::create([
            'user_id' => $user->id,
            'label' => $validated['label'],
            'disk' => 'local',
            'path' => $path,
            'consent_confirmed' => true,
            'consent_subject_type' => $validated['consent_subject_type'],
            'expires_at' => $retentionDays ? now()->addDays($retentionDays) : null,
        ]);

        $audit->log(
            userId: $user->id,
            actorType: 'customer',
            actorId: (string) $user->id,
            action: 'personal_photo_uploaded',
            subjectType: 'personal_photo',
            subjectId: $photo->public_id,
            metadata: ['subject_type' => $photo->consent_subject_type],
            request: $request,
        );

        return back()->with('success', 'Personal photo saved securely with EXIF stripped.');
    }

    public function destroy(
        Request $request,
        PersonalPhoto $personalPhoto,
        MediaStorageService $storage,
        PrivacyAuditService $audit,
    ): RedirectResponse {
        $this->authorize('delete', $personalPhoto);

        $storage->deleteIfPresent($personalPhoto->path, $personalPhoto->disk);
        $publicId = $personalPhoto->public_id;
        $personalPhoto->forceDelete();

        $audit->log(
            userId: $request->user()->id,
            actorType: 'customer',
            actorId: (string) $request->user()->id,
            action: 'personal_photo_deleted',
            subjectType: 'personal_photo',
            subjectId: $publicId,
            request: $request,
        );

        return back()->with('success', 'Personal photo permanently deleted.');
    }
}
