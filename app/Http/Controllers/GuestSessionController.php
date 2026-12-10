<?php

namespace App\Http\Controllers;

use App\Enums\ApprovalStatus;
use App\Enums\MessageType;
use App\Enums\RoomType;
use App\Enums\SharingMode;
use App\Events\ParticipantUpdated;
use App\Events\RoomMessageCreated;
use App\Events\RoomMessageUpdated;
use App\Jobs\TranscribeVoiceMessageJob;
use App\Models\Look;
use App\Models\RoomMessage;
use App\Models\ShareCampaign;
use App\Models\ShareParticipant;
use App\Models\ShareRoom;
use App\Services\Privacy\MediaStorageService;
use App\Services\Sharing\GuestSessionResolver;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cookie;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class GuestSessionController extends Controller
{
    public function showInvite(
        Request $request,
        string $token,
        GuestSessionResolver $resolver,
    ): Response|RedirectResponse {
        $resolved = $this->findByToken($token);
        if (! $resolved) {
            return Inertia::render('Guest/Unavailable', [
                'reason' => 'This invite link is invalid, expired, or has been revoked.',
            ]);
        }

        [$campaign, $invitedParticipant] = $resolved;
        if (! $campaign->isAccessible()) {
            return Inertia::render('Guest/Unavailable', [
                'reason' => 'This share link has been revoked or expired by the shopper.',
            ]);
        }

        $existing = $resolver->resolve($request, $campaign);
        if ($existing) {
            return redirect()->route('guest.room', $campaign);
        }

        $campaign->load(['looks', 'user']);

        return Inertia::render('Guest/Join', [
            'token' => $token,
            'campaign' => [
                'id' => $campaign->public_id,
                'title' => $campaign->title,
                'shopper_name' => $campaign->user?->name ?? 'Shopper',
                'sharing_mode' => $campaign->sharing_mode->value,
                'require_approval' => $campaign->require_approval,
                'prefilled_name' => $invitedParticipant?->self_declared_name,
                'looks' => $campaign->looks->map(fn (Look $look): array => [
                    'id' => $look->public_id,
                    'title' => $look->title,
                    'category' => $look->category,
                    'shop_name' => $look->shop_name,
                    'price_inr' => $look->price_inr,
                    'preview_url' => $look->generatedImageUrl($campaign->public_id)
                        ?? $look->productImageUrl($campaign->public_id),
                ])->values(),
            ],
        ]);
    }

    public function join(Request $request, string $token): RedirectResponse
    {
        $resolved = $this->findByToken($token);
        if (! $resolved) {
            return redirect()->route('home')->with('error', 'Invite link is invalid or revoked.');
        }

        [$campaign, $invitedParticipant] = $resolved;
        if (! $campaign->isAccessible()) {
            return redirect()->route('invite.show', $token);
        }

        $validated = $request->validate([
            'self_declared_name' => ['required', 'string', 'min:2', 'max:100'],
        ]);

        $rawSessionToken = Str::random(48);
        $sessionHash = hash('sha256', $rawSessionToken);

        if ($invitedParticipant) {
            $invitedParticipant->update([
                'self_declared_name' => $validated['self_declared_name'],
                'session_token_hash' => $sessionHash,
                'last_seen_at' => now(),
            ]);
            $participant = $invitedParticipant;
        } else {
            $roomId = null;
            $status = ApprovalStatus::Pending;

            if ($campaign->sharing_mode === SharingMode::IndividualFeedback) {
                $room = ShareRoom::create([
                    'share_campaign_id' => $campaign->id,
                    'room_type' => RoomType::DirectOneToOne,
                    'name' => "{$validated['self_declared_name']} (Private)",
                    'created_by_user_id' => $campaign->user_id,
                ]);
                $roomId = $room->id;
                $status = ApprovalStatus::Approved;
            } elseif ($campaign->sharing_mode === SharingMode::PrivateGroup && ! $campaign->require_approval) {
                $groupRoom = $campaign->rooms()->where('room_type', RoomType::Group)->first();
                if ($groupRoom) {
                    $roomId = $groupRoom->id;
                    $status = ApprovalStatus::Approved;
                }
            }

            $participant = ShareParticipant::create([
                'share_campaign_id' => $campaign->id,
                'share_room_id' => $roomId,
                'self_declared_name' => $validated['self_declared_name'],
                'approval_status' => $status,
                'session_token_hash' => $sessionHash,
                'last_seen_at' => now(),
            ]);
        }

        event(new ParticipantUpdated($participant->fresh(['room', 'campaign'])));

        $cookie = Cookie::make(
            name: GuestSessionResolver::cookieName($campaign),
            value: $rawSessionToken,
            minutes: 60 * 24 * 30,
            path: '/',
            secure: $request->isSecure(),
            httpOnly: true,
            sameSite: 'Lax',
        );

        return redirect()->route('guest.room', $campaign)->withCookie($cookie);
    }

    public function showRoom(
        Request $request,
        ShareCampaign $campaign,
        GuestSessionResolver $resolver,
    ): Response {
        if (! $campaign->isAccessible()) {
            return Inertia::render('Guest/Unavailable', [
                'reason' => 'This share link has been revoked or expired.',
            ]);
        }

        $participant = $resolver->resolve($request, $campaign);
        if (! $participant) {
            return Inertia::render('Guest/Unavailable', [
                'reason' => 'Guest session not found. Please open your original invitation link.',
            ]);
        }

        if ($participant->approval_status === ApprovalStatus::Rejected || $participant->approval_status === ApprovalStatus::Revoked) {
            return Inertia::render('Guest/Unavailable', [
                'reason' => 'Your access to this look has been removed by the shopper.',
            ]);
        }

        $campaign->load(['looks', 'user']);

        if ($participant->approval_status === ApprovalStatus::Pending || ! $participant->share_room_id) {
            return Inertia::render('Guest/Waiting', [
                'campaign' => [
                    'id' => $campaign->public_id,
                    'title' => $campaign->title,
                    'shopper_name' => $campaign->user?->name ?? 'Shopper',
                ],
                'participant' => $participant->toGuestArray(),
            ]);
        }

        $room = $participant->room()->with([
            'participants' => fn ($q) => $q->where('approval_status', ApprovalStatus::Approved),
            'messages.senderParticipant',
            'messages.senderUser',
            'messages.look',
        ])->firstOrFail();

        return Inertia::render('Guest/Room', [
            'campaign' => [
                'id' => $campaign->public_id,
                'title' => $campaign->title,
                'shopper_name' => $campaign->user?->name ?? 'Shopper',
                'sharing_mode' => $campaign->sharing_mode->value,
                'looks' => $campaign->looks->map(fn (Look $look): array => [
                    'id' => $look->public_id,
                    'title' => $look->title,
                    'category' => $look->category,
                    'shop_name' => $look->shop_name,
                    'price_inr' => $look->price_inr,
                    'product_image_url' => $look->productImageUrl($campaign->public_id),
                    'generated_image_url' => $look->generatedImageUrl($campaign->public_id),
                ])->values(),
            ],
            'participant' => $participant->toGuestArray(),
            'room' => [
                'id' => $room->public_id,
                'name' => $room->name,
                'room_type' => $room->room_type->value,
                'participants' => $room->participants->map(
                    fn (ShareParticipant $p): array => $p->toGuestArray()
                )->values(),
                'messages' => $room->messages->map(
                    fn (RoomMessage $m): array => $m->toArrayForViewer(false, $campaign->public_id)
                )->values(),
            ],
        ]);
    }

    public function poll(
        Request $request,
        ShareCampaign $campaign,
        GuestSessionResolver $resolver,
    ): JsonResponse {
        $participant = $resolver->resolve($request, $campaign);
        if (! $participant) {
            return response()->json(['status' => 'revoked'], 403);
        }

        if ($participant->approval_status !== ApprovalStatus::Approved || ! $participant->share_room_id) {
            return response()->json([
                'status' => $participant->approval_status->value,
                'messages' => [],
            ]);
        }

        $messages = RoomMessage::query()
            ->with(['senderParticipant', 'senderUser', 'room', 'look'])
            ->where('share_room_id', $participant->share_room_id)
            ->orderBy('created_at')
            ->get()
            ->map(fn (RoomMessage $m): array => $m->toArrayForViewer(false, $campaign->public_id))
            ->values();

        $campaign->load('looks');

        $looks = $campaign->looks->map(fn (Look $look): array => [
            'id' => $look->public_id,
            'title' => $look->title,
            'category' => $look->category,
            'shop_name' => $look->shop_name,
            'price_inr' => $look->price_inr,
            'product_image_url' => $look->productImageUrl($campaign->public_id),
            'generated_image_url' => $look->generatedImageUrl($campaign->public_id),
        ])->values();

        return response()->json([
            'status' => 'approved',
            'room_name' => $participant->room?->name,
            'looks' => $looks,
            'messages' => $messages,
        ]);
    }

    public function sendMessage(
        Request $request,
        ShareCampaign $campaign,
        GuestSessionResolver $resolver,
        MediaStorageService $storage,
    ): RedirectResponse|JsonResponse {
        $participant = $resolver->resolveApproved($request, $campaign);
        if (! $participant) {
            abort(403, 'You are not approved to post in this room.');
        }

        $validated = $request->validate([
            'message_type' => ['required', 'in:text,voice,image,vote'],
            'body' => ['nullable', 'string', 'max:2000'],
            'look_id' => ['nullable', 'string'],
            'vote_value' => ['nullable', 'in:love,like,maybe,no'],
            'audio' => ['nullable', 'file', 'extensions:webm,ogg,mp3,wav,m4a,mp4,aac', 'max:10240'],
            'audio_duration_seconds' => ['nullable', 'integer', 'min:1', 'max:300'],
            'image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
        ]);

        $lookId = null;
        if (! empty($validated['look_id'])) {
            $lookId = $campaign->looks()->where('looks.public_id', $validated['look_id'])->value('looks.id');
        }

        $messageType = MessageType::from($validated['message_type']);
        $attachmentPath = null;
        $transcriptionStatus = 'none';

        if ($messageType === MessageType::Voice) {
            if (! $request->hasFile('audio')) {
                return back()->withErrors(['audio' => 'Voice recording file is required.']);
            }
            $attachmentPath = $storage->storePrivateAudio(
                $request->file('audio'),
                "room-media/{$campaign->id}/{$participant->share_room_id}",
            );
            $transcriptionStatus = 'pending';
        } elseif ($messageType === MessageType::Image) {
            if (! $request->hasFile('image')) {
                return back()->withErrors(['image' => 'Image file is required.']);
            }
            $attachmentPath = $storage->storePrivateImage(
                $request->file('image'),
                "room-media/{$campaign->id}/{$participant->share_room_id}",
            );
        } elseif ($messageType === MessageType::Vote && empty($validated['vote_value'])) {
            return back()->withErrors(['vote_value' => 'Please select a vote option.']);
        } elseif ($messageType === MessageType::Text && trim((string) ($validated['body'] ?? '')) === '') {
            return back()->withErrors(['body' => 'Message cannot be empty.']);
        }

        $message = RoomMessage::create([
            'share_campaign_id' => $campaign->id,
            'share_room_id' => $participant->share_room_id,
            'sender_type' => 'guest',
            'sender_participant_id' => $participant->id,
            'look_id' => $lookId,
            'message_type' => $messageType,
            'body' => $validated['body'] ?? null,
            'attachment_disk' => $attachmentPath ? 'local' : null,
            'attachment_path' => $attachmentPath,
            'audio_duration_seconds' => $validated['audio_duration_seconds'] ?? null,
            'transcription_status' => $transcriptionStatus,
            'vote_value' => $validated['vote_value'] ?? null,
        ]);

        $participant->update(['last_seen_at' => now()]);

        event(new RoomMessageCreated($message));

        if ($messageType === MessageType::Voice) {
            TranscribeVoiceMessageJob::dispatch($message->id);
        }

        return back();
    }

    public function toggleReaction(
        Request $request,
        ShareCampaign $campaign,
        RoomMessage $message,
        GuestSessionResolver $resolver,
    ): RedirectResponse {
        $participant = $resolver->resolveApproved($request, $campaign);
        if (! $participant || $message->share_room_id !== $participant->share_room_id) {
            abort(403);
        }

        $validated = $request->validate([
            'emoji' => ['required', 'string', 'max:16'],
        ]);

        $reactions = $message->reactions_json ?? [];
        $emoji = $validated['emoji'];
        $key = 'p_'.$participant->public_id;
        $users = $reactions[$emoji] ?? [];

        if (in_array($key, $users, true)) {
            $users = array_values(array_diff($users, [$key]));
        } else {
            $users[] = $key;
        }

        if (empty($users)) {
            unset($reactions[$emoji]);
        } else {
            $reactions[$emoji] = $users;
        }

        $message->update(['reactions_json' => $reactions]);
        event(new RoomMessageUpdated($message->fresh()));

        return back();
    }

    /**
     * @return array{0: ShareCampaign, 1: ?ShareParticipant}|null
     */
    private function findByToken(string $token): ?array
    {
        $hash = hash('sha256', $token);

        $participant = ShareParticipant::with('campaign')
            ->where('invitation_token_hash', $hash)
            ->first();

        if ($participant && $participant->campaign) {
            return [$participant->campaign, $participant];
        }

        $campaign = ShareCampaign::where('invite_token_hash', $hash)->first();

        return $campaign ? [$campaign, null] : null;
    }
}
