<?php

namespace App\Http\Controllers;

use App\Models\Look;
use App\Models\PersonalPhoto;
use App\Models\RoomMessage;
use App\Models\ShareCampaign;
use App\Services\Sharing\GuestSessionResolver;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class MediaController extends Controller
{
    public function personalPhoto(Request $request, PersonalPhoto $personalPhoto): BinaryFileResponse
    {
        $user = $request->user();
        if (! $user || $personalPhoto->user_id !== $user->id) {
            abort(403);
        }

        return $this->servePrivateFile($personalPhoto->disk, $personalPhoto->path);
    }

    public function lookAsset(
        Request $request,
        Look $look,
        GuestSessionResolver $resolver,
    ): BinaryFileResponse {
        $type = $request->query('type', 'generated');
        $path = $type === 'product' ? $look->product_image_path : $look->generated_image_path;

        if (! $path) {
            abort(404);
        }

        $user = $request->user();
        if ($user && $look->user_id === $user->id) {
            return $this->servePrivateFile($look->disk, $path);
        }

        $campaignPublicId = $request->query('campaign');
        if (is_string($campaignPublicId) && $campaignPublicId !== '') {
            $campaign = ShareCampaign::where('public_id', $campaignPublicId)->first();
            if ($campaign && $campaign->isAccessible() && $campaign->looks()->where('looks.id', $look->id)->exists()) {
                $participant = $resolver->resolve($request, $campaign);
                if ($participant) {
                    if ($participant->approval_status->value === 'rejected' || $participant->approval_status->value === 'revoked') {
                        abort(403);
                    }

                    return $this->servePrivateFile($look->disk, $path);
                }

                // Signed invite preview before joining (only while campaign is active & unrevoked)
                return $this->servePrivateFile($look->disk, $path);
            }
        }

        abort(403);
    }

    public function messageAttachment(
        Request $request,
        RoomMessage $message,
        GuestSessionResolver $resolver,
    ): BinaryFileResponse {
        if (! $message->attachment_path) {
            abort(404);
        }

        $message->loadMissing('campaign');
        $user = $request->user();
        if ($user && $message->campaign->user_id === $user->id) {
            return $this->servePrivateFile($message->attachment_disk ?: 'local', $message->attachment_path);
        }

        $participant = $resolver->resolveApproved($request, $message->campaign);
        if ($participant && $participant->share_room_id === $message->share_room_id) {
            return $this->servePrivateFile($message->attachment_disk ?: 'local', $message->attachment_path);
        }

        abort(403);
    }

    private function servePrivateFile(string $disk, string $path): BinaryFileResponse
    {
        if (! Storage::disk($disk)->exists($path)) {
            abort(404);
        }

        $absolutePath = Storage::disk($disk)->path($path);
        $headers = [];
        if (str_ends_with(strtolower($path), '.svg')) {
            $headers['Content-Type'] = 'image/svg+xml';
        }

        return response()->file($absolutePath, $headers);
    }
}
