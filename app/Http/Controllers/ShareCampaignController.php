<?php

namespace App\Http\Controllers;

use App\Enums\ApprovalStatus;
use App\Enums\MessageType;
use App\Enums\RoomType;
use App\Enums\SharingMode;
use App\Enums\SummaryScope;
use App\Events\ParticipantUpdated;
use App\Events\RoomMessageCreated;
use App\Models\AiSummary;
use App\Models\Look;
use App\Models\RoomMessage;
use App\Models\ShareCampaign;
use App\Models\ShareParticipant;
use App\Models\ShareRoom;
use App\Models\Shop;
use App\Services\AI\OpinionSummaryService;
use App\Services\Privacy\MediaStorageService;
use App\Services\Privacy\PrivacyAuditService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class ShareCampaignController extends Controller
{
    public function index(Request $request): Response|RedirectResponse
    {
        if ($showroom = Shop::defaultPublicShowroom()) {
            return redirect()->route('storefront.catalogue', $showroom);
        }
        if (! $request->user()) {
            return redirect()->route('login');
        }

        $campaigns = $request->user()
            ->shareCampaigns()
            ->with(['primaryLook', 'rooms', 'participants'])
            ->latest()
            ->get()
            ->map(fn (ShareCampaign $c): array => [
                'id' => $c->public_id,
                'title' => $c->title,
                'sharing_mode' => $c->sharing_mode->value,
                'is_revoked' => $c->is_revoked,
                'invite_url' => $c->inviteUrl(),
                'expires_at' => $c->expires_at?->toIso8601String(),
                'primary_look' => $c->primaryLook ? [
                    'id' => $c->primaryLook->public_id,
                    'title' => $c->primaryLook->title,
                    'generated_image_url' => $c->primaryLook->generatedImageUrl() ?? $c->primaryLook->productImageUrl(),
                ] : null,
                'rooms_count' => $c->rooms->count(),
                'approved_count' => $c->participants->where('approval_status', ApprovalStatus::Approved)->count(),
                'pending_count' => $c->participants->where('approval_status', ApprovalStatus::Pending)->count(),
                'created_at' => $c->created_at?->toIso8601String(),
            ]);

        return Inertia::render('Shares/Index', [
            'campaigns' => $campaigns,
        ]);
    }

    public function store(Request $request, PrivacyAuditService $audit): RedirectResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'look_ids' => ['required', 'array', 'min:1', 'max:10'],
            'look_ids.*' => ['required', 'string'],
            'sharing_mode' => ['required', 'in:private_group,individual_feedback,custom_sharing'],
            'require_approval' => ['boolean'],
            'initial_room_name' => ['nullable', 'string', 'max:120'],
            'expires_in_days' => ['nullable', 'integer', 'min:1', 'max:90'],
        ]);

        $user = $request->user();
        $looks = Look::where('user_id', $user->id)
            ->whereIn('public_id', $validated['look_ids'])
            ->get();

        if ($looks->isEmpty()) {
            return back()->withErrors(['look_ids' => 'Select at least one valid look from MyTray.']);
        }

        $rawToken = Str::random(36);
        $sharingMode = SharingMode::from($validated['sharing_mode']);

        $campaign = DB::transaction(function () use ($user, $looks, $validated, $rawToken, $sharingMode): ShareCampaign {
            $campaign = ShareCampaign::create([
                'user_id' => $user->id,
                'primary_look_id' => $looks->first()->id,
                'title' => $validated['title'],
                'sharing_mode' => $sharingMode,
                'invite_token_hash' => hash('sha256', $rawToken),
                'invite_token_encrypted' => Crypt::encryptString($rawToken),
                'require_approval' => $sharingMode === SharingMode::CustomSharing
                    ? true
                    : (bool) ($validated['require_approval'] ?? false),
                'expires_at' => isset($validated['expires_in_days'])
                    ? now()->addDays((int) $validated['expires_in_days'])
                    : null,
            ]);

            foreach ($looks->values() as $idx => $look) {
                $campaign->looks()->attach($look->id, ['sort_order' => $idx]);
            }

            if ($sharingMode === SharingMode::PrivateGroup || $sharingMode === SharingMode::CustomSharing) {
                ShareRoom::create([
                    'share_campaign_id' => $campaign->id,
                    'room_type' => RoomType::Group,
                    'name' => $validated['initial_room_name'] ?: 'Family room',
                    'created_by_user_id' => $user->id,
                ]);
            }

            return $campaign;
        });

        $inviteUrl = route('invite.show', ['token' => $rawToken]);

        $audit->log(
            userId: $user->id,
            actorType: 'customer',
            actorId: (string) $user->id,
            action: 'share_campaign_created',
            subjectType: 'share_campaign',
            subjectId: $campaign->public_id,
            metadata: ['sharing_mode' => $sharingMode->value, 'looks_count' => $looks->count()],
            request: $request,
        );

        return redirect()
            ->route('shares.show', $campaign)
            ->with('invite_url', $inviteUrl)
            ->with('success', 'Share campaign created! Copy the private invite link below.');
    }

    public function show(Request $request, ShareCampaign $campaign): Response
    {
        $this->authorize('view', $campaign);

        $campaign->load([
            'looks',
            'rooms.participants',
            'rooms.messages.senderParticipant',
            'rooms.messages.senderUser',
            'rooms.messages.look',
            'participants.room',
            'summaries' => fn ($q) => $q->latest(),
        ]);

        $attachedIds = $campaign->looks->pluck('id')->all();
        $availableLooks = $request->user()
            ->looks()
            ->whereNotIn('id', $attachedIds)
            ->latest()
            ->get()
            ->map(fn (Look $look): array => [
                'id' => $look->public_id,
                'title' => $look->title,
                'category' => $look->category,
                'shop_name' => $look->shop_name,
                'price_inr' => $look->price_inr,
                'preview_url' => $look->generatedImageUrl() ?? $look->productImageUrl(),
            ])
            ->values();

        return Inertia::render('Shares/Show', [
            'availableLooks' => $availableLooks,
            'campaign' => [
                'id' => $campaign->public_id,
                'title' => $campaign->title,
                'sharing_mode' => $campaign->sharing_mode->value,
                'require_approval' => $campaign->require_approval,
                'is_revoked' => $campaign->is_revoked,
                'invite_url' => $campaign->inviteUrl(),
                'expires_at' => $campaign->expires_at?->toIso8601String(),
                'created_at' => $campaign->created_at?->toIso8601String(),
                'looks' => $campaign->looks->map(fn (Look $look): array => [
                    'id' => $look->public_id,
                    'title' => $look->title,
                    'category' => $look->category,
                    'shop_name' => $look->shop_name,
                    'price_inr' => $look->price_inr,
                    'product_image_url' => $look->productImageUrl($campaign->public_id),
                    'generated_image_url' => $look->generatedImageUrl($campaign->public_id),
                ])->values(),
                'rooms' => $campaign->rooms->map(fn (ShareRoom $room): array => [
                    'id' => $room->public_id,
                    'room_type' => $room->room_type->value,
                    'name' => $room->name,
                    'participants' => $room->participants
                        ->where('approval_status', ApprovalStatus::Approved)
                        ->values()
                        ->map(fn (ShareParticipant $p): array => $p->toCustomerArray()),
                    'messages' => $room->messages->map(
                        fn (RoomMessage $m): array => $m->toArrayForViewer(true, $campaign->public_id)
                    )->values(),
                ])->values(),
                'participants' => $campaign->participants->map(
                    fn (ShareParticipant $p): array => $p->toCustomerArray()
                )->values(),
                'summaries' => $campaign->summaries->map(fn (AiSummary $s): array => [
                    'id' => $s->public_id,
                    'scope_type' => $s->scope_type->value,
                    'included_room_ids' => $s->included_room_ids,
                    'included_participant_ids' => $s->included_participant_ids,
                    'locale' => $s->locale,
                    'summary_text' => $s->summary_text,
                    'structured_payload' => $s->structured_payload,
                    'provider' => $s->provider,
                    'is_customer_corrected' => $s->is_customer_corrected,
                    'customer_correction_note' => $s->customer_correction_note,
                    'is_disregarded' => $s->is_disregarded,
                    'created_at' => $s->created_at?->toIso8601String(),
                ])->values(),
            ],
        ]);
    }

    public function addLooks(
        Request $request,
        ShareCampaign $campaign,
        PrivacyAuditService $audit,
    ): RedirectResponse {
        $this->authorize('update', $campaign);

        $validated = $request->validate([
            'look_ids' => ['required', 'array', 'min:1', 'max:10'],
            'look_ids.*' => ['required', 'string'],
            'announce_in_rooms' => ['boolean'],
            'message' => ['nullable', 'string', 'max:500'],
            'room_ids' => ['nullable', 'array'],
            'room_ids.*' => ['string'],
        ]);

        $user = $request->user();
        $looks = Look::where('user_id', $user->id)
            ->whereIn('public_id', $validated['look_ids'])
            ->get();

        if ($looks->isEmpty()) {
            return back()->withErrors(['look_ids' => 'No valid looks selected.']);
        }

        $existingIds = $campaign->looks()->pluck('looks.id')->all();
        $nextOrder = (int) ($campaign->looks()->max('share_campaign_looks.sort_order') ?? 0) + 1;
        $newlyAdded = collect();

        foreach ($looks as $look) {
            if (! in_array($look->id, $existingIds, true)) {
                $campaign->looks()->attach($look->id, ['sort_order' => $nextOrder++]);
                $newlyAdded->push($look);
            }
        }

        if ($validated['announce_in_rooms'] ?? true) {
            $roomsQuery = $campaign->rooms();
            if (! empty($validated['room_ids'])) {
                $roomsQuery->whereIn('public_id', $validated['room_ids']);
            }
            $targetRooms = $roomsQuery->get();
            $toAnnounce = $newlyAdded->isNotEmpty() ? $newlyAdded : $looks;

            foreach ($targetRooms as $room) {
                foreach ($toAnnounce as $look) {
                    $msg = RoomMessage::create([
                        'share_campaign_id' => $campaign->id,
                        'share_room_id' => $room->id,
                        'sender_type' => 'customer',
                        'sender_user_id' => $user->id,
                        'look_id' => $look->id,
                        'message_type' => MessageType::Text,
                        'body' => trim((string) ($validated['message'] ?? '')) !== ''
                            ? $validated['message']
                            : "Added {$look->title} to this room — what do you think?",
                        'transcription_status' => 'none',
                    ]);
                    event(new RoomMessageCreated($msg));
                }
            }
        }

        $audit->log(
            userId: $user->id,
            actorType: 'customer',
            actorId: (string) $user->id,
            action: 'share_campaign_looks_added',
            subjectType: 'share_campaign',
            subjectId: $campaign->public_id,
            metadata: ['added_count' => $newlyAdded->count()],
            request: $request,
        );

        return redirect()
            ->route('shares.show', $campaign)
            ->with('success', 'Look(s) shared into existing room(s) using the same link!');
    }

    public function createRoom(Request $request, ShareCampaign $campaign): RedirectResponse
    {
        $this->authorize('update', $campaign);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'room_type' => ['required', 'in:group,direct_1to1'],
        ]);

        ShareRoom::create([
            'share_campaign_id' => $campaign->id,
            'room_type' => RoomType::from($validated['room_type']),
            'name' => $validated['name'],
            'created_by_user_id' => $request->user()->id,
        ]);

        return back()->with('success', 'Room created.');
    }

    public function createPersonalInvite(Request $request, ShareCampaign $campaign): RedirectResponse
    {
        $this->authorize('update', $campaign);

        $validated = $request->validate([
            'intended_name' => ['required', 'string', 'max:100'],
            'customer_nickname' => ['nullable', 'string', 'max:100'],
            'customer_relationship' => ['nullable', 'string', 'max:100'],
            'room_id' => ['nullable', 'string'],
        ]);

        $roomId = null;
        if (! empty($validated['room_id'])) {
            $room = ShareRoom::where('share_campaign_id', $campaign->id)
                ->where('public_id', $validated['room_id'])
                ->firstOrFail();
            $roomId = $room->id;
        } elseif ($campaign->sharing_mode === SharingMode::IndividualFeedback) {
            $room = ShareRoom::create([
                'share_campaign_id' => $campaign->id,
                'room_type' => RoomType::DirectOneToOne,
                'name' => ($validated['customer_nickname'] ?: $validated['intended_name']).' (Private)',
                'created_by_user_id' => $request->user()->id,
            ]);
            $roomId = $room->id;
        }

        $rawToken = Str::random(36);
        ShareParticipant::create([
            'share_campaign_id' => $campaign->id,
            'share_room_id' => $roomId,
            'self_declared_name' => $validated['intended_name'],
            'customer_nickname' => $validated['customer_nickname'] ?? null,
            'customer_relationship' => $validated['customer_relationship'] ?? null,
            'approval_status' => $roomId ? ApprovalStatus::Approved : ApprovalStatus::Pending,
            'invitation_token_hash' => hash('sha256', $rawToken),
        ]);

        return back()
            ->with('invite_url', route('invite.show', ['token' => $rawToken]))
            ->with('success', "Personal invite link created for {$validated['intended_name']}.");
    }

    public function regenerateLink(Request $request, ShareCampaign $campaign, PrivacyAuditService $audit): RedirectResponse
    {
        $this->authorize('update', $campaign);

        $rawToken = Str::random(36);
        $campaign->update([
            'invite_token_hash' => hash('sha256', $rawToken),
            'invite_token_encrypted' => Crypt::encryptString($rawToken),
            'is_revoked' => false,
        ]);

        $audit->log(
            userId: $request->user()->id,
            actorType: 'customer',
            actorId: (string) $request->user()->id,
            action: 'share_campaign_link_regenerated',
            subjectType: 'share_campaign',
            subjectId: $campaign->public_id,
            request: $request,
        );

        return back()
            ->with('invite_url', route('invite.show', ['token' => $rawToken]))
            ->with('success', 'A fresh invite link has been generated (old generic link invalidated).');
    }

    public function revoke(Request $request, ShareCampaign $campaign, PrivacyAuditService $audit): RedirectResponse
    {
        $this->authorize('update', $campaign);

        $campaign->update(['is_revoked' => true]);

        $audit->log(
            userId: $request->user()->id,
            actorType: 'customer',
            actorId: (string) $request->user()->id,
            action: 'share_campaign_revoked',
            subjectType: 'share_campaign',
            subjectId: $campaign->public_id,
            request: $request,
        );

        return back()->with('success', 'Share link revoked. Guests can no longer access this campaign.');
    }

    public function updateParticipant(
        Request $request,
        ShareCampaign $campaign,
        ShareParticipant $participant,
        PrivacyAuditService $audit,
    ): RedirectResponse {
        $this->authorize('update', $campaign);

        if ($participant->share_campaign_id !== $campaign->id) {
            abort(404);
        }

        $validated = $request->validate([
            'approval_status' => ['required', 'in:pending,approved,rejected,revoked'],
            'room_id' => ['nullable', 'string'],
            'create_private_room' => ['boolean'],
            'customer_nickname' => ['nullable', 'string', 'max:100'],
            'customer_relationship' => ['nullable', 'string', 'max:100'],
        ]);

        $roomId = $participant->share_room_id;
        if (! empty($validated['create_private_room'])) {
            $displayName = $validated['customer_nickname'] ?: $participant->self_declared_name;
            $room = ShareRoom::create([
                'share_campaign_id' => $campaign->id,
                'room_type' => RoomType::DirectOneToOne,
                'name' => "{$displayName} (Private)",
                'created_by_user_id' => $request->user()->id,
            ]);
            $roomId = $room->id;
        } elseif (! empty($validated['room_id'])) {
            $room = ShareRoom::where('share_campaign_id', $campaign->id)
                ->where('public_id', $validated['room_id'])
                ->firstOrFail();
            $roomId = $room->id;
        }

        $participant->update([
            'approval_status' => ApprovalStatus::from($validated['approval_status']),
            'share_room_id' => $roomId,
            'customer_nickname' => $validated['customer_nickname'] ?? $participant->customer_nickname,
            'customer_relationship' => $validated['customer_relationship'] ?? $participant->customer_relationship,
        ]);

        event(new ParticipantUpdated($participant->fresh(['room', 'campaign'])));

        $audit->log(
            userId: $request->user()->id,
            actorType: 'customer',
            actorId: (string) $request->user()->id,
            action: 'participant_updated',
            subjectType: 'share_participant',
            subjectId: $participant->public_id,
            metadata: ['status' => $validated['approval_status'], 'room_id' => $roomId],
            request: $request,
        );

        return back()->with('success', 'Participant updated.');
    }

    public function sendCustomerMessage(
        Request $request,
        ShareCampaign $campaign,
        MediaStorageService $storage,
    ): RedirectResponse {
        $this->authorize('update', $campaign);

        $validated = $request->validate([
            'room_id' => ['required', 'string'],
            'message_type' => ['nullable', 'in:text,image,vote'],
            'vote_value' => ['nullable', 'in:love,like,maybe,no'],
            'body' => ['nullable', 'string', 'max:2000'],
            'look_id' => ['nullable', 'string'],
            'image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:8192'],
        ]);

        $room = ShareRoom::where('share_campaign_id', $campaign->id)
            ->where('public_id', $validated['room_id'])
            ->firstOrFail();

        $lookId = null;
        if (! empty($validated['look_id'])) {
            $lookId = Look::where('public_id', $validated['look_id'])->value('id');
        }

        $attachmentPath = null;
        $messageType = ! empty($validated['vote_value']) || ($validated['message_type'] ?? null) === 'vote'
            ? MessageType::Vote
            : MessageType::Text;
        if (! empty($validated['image'])) {
            $attachmentPath = $storage->storePrivateImage(
                $validated['image'],
                "room-media/{$campaign->id}/{$room->id}",
            );
            $messageType = MessageType::Image;
        }

        if ($messageType === MessageType::Vote && empty($validated['vote_value'])) {
            return back()->withErrors(['vote_value' => 'Please select a vote option.']);
        }

        if ($messageType === MessageType::Text && trim((string) ($validated['body'] ?? '')) === '') {
            return back()->withErrors(['body' => 'Message cannot be empty.']);
        }

        $message = RoomMessage::create([
            'share_campaign_id' => $campaign->id,
            'share_room_id' => $room->id,
            'sender_type' => 'customer',
            'sender_user_id' => $request->user()->id,
            'look_id' => $lookId,
            'message_type' => $messageType,
            'body' => $validated['body'] ?? null,
            'vote_value' => $validated['vote_value'] ?? null,
            'attachment_disk' => $attachmentPath ? 'local' : null,
            'attachment_path' => $attachmentPath,
            'transcription_status' => 'none',
        ]);

        event(new RoomMessageCreated($message));

        return back();
    }

    public function generateSummary(
        Request $request,
        ShareCampaign $campaign,
        OpinionSummaryService $summaryService,
    ): RedirectResponse {
        $this->authorize('view', $campaign);

        $validated = $request->validate([
            'scope_type' => ['required', 'in:all_opinions,separate_room,custom_subset'],
            'room_ids' => ['nullable', 'array'],
            'room_ids.*' => ['string'],
            'participant_ids' => ['nullable', 'array'],
            'participant_ids.*' => ['string'],
            'locale' => ['nullable', 'in:en,hi'],
        ]);

        $locale = $validated['locale'] ?? $request->session()->get('locale', 'en');

        try {
            $summaryService->generateForCampaign(
                customer: $request->user(),
                campaign: $campaign,
                scope: SummaryScope::from($validated['scope_type']),
                requestedRoomPublicIds: $validated['room_ids'] ?? [],
                requestedParticipantPublicIds: $validated['participant_ids'] ?? [],
                locale: $locale,
            );
        } catch (\Throwable $e) {
            report($e);

            return back()->with('error', 'Could not generate AI summary: '.$e->getMessage());
        }

        return back()->with('success', 'AI opinion summary generated.');
    }

    public function updateSummary(
        Request $request,
        ShareCampaign $campaign,
        AiSummary $summary,
        PrivacyAuditService $audit,
    ): RedirectResponse {
        $this->authorize('update', $campaign);

        if ($summary->share_campaign_id !== $campaign->id) {
            abort(404);
        }

        $validated = $request->validate([
            'customer_correction_note' => ['nullable', 'string', 'max:2000'],
            'is_disregarded' => ['boolean'],
        ]);

        $hasCorrection = trim((string) ($validated['customer_correction_note'] ?? '')) !== '';
        $summary->update([
            'customer_correction_note' => $validated['customer_correction_note'] ?? $summary->customer_correction_note,
            'is_customer_corrected' => $hasCorrection || $summary->is_customer_corrected,
            'is_disregarded' => $validated['is_disregarded'] ?? $summary->is_disregarded,
        ]);

        $audit->log(
            userId: $request->user()->id,
            actorType: 'customer',
            actorId: (string) $request->user()->id,
            action: 'ai_summary_updated',
            subjectType: 'ai_summary',
            subjectId: $summary->public_id,
            metadata: ['is_disregarded' => $summary->is_disregarded],
            request: $request,
        );

        return back()->with('success', 'Summary status updated.');
    }
}
