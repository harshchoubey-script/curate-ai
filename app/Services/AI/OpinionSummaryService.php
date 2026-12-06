<?php

namespace App\Services\AI;

use App\Enums\SummaryScope;
use App\Models\AiSummary;
use App\Models\RoomMessage;
use App\Models\ShareCampaign;
use App\Models\ShareRoom;
use App\Models\User;
use App\Services\Privacy\PrivacyAuditService;
use Illuminate\Auth\Access\AuthorizationException;
use InvalidArgumentException;

class OpinionSummaryService
{
    public function __construct(
        private readonly AiProviderFactory $aiFactory,
        private readonly PrivacyAuditService $audit,
    ) {}

    /**
     * Strictly resolves permitted room IDs in SQL before sending any content to the AI summarizer.
     *
     * @param  array<int, string>  $requestedRoomPublicIds
     * @param  array<int, string>  $requestedParticipantPublicIds
     */
    public function generateForCampaign(
        User $customer,
        ShareCampaign $campaign,
        SummaryScope $scope,
        array $requestedRoomPublicIds = [],
        array $requestedParticipantPublicIds = [],
        string $locale = 'en',
    ): AiSummary {
        if ($campaign->user_id !== $customer->id) {
            throw new AuthorizationException('You do not own this share campaign.');
        }

        $permittedRoomsQuery = ShareRoom::query()
            ->where('share_campaign_id', $campaign->id);

        if ($scope === SummaryScope::SeparateRoom) {
            if (count($requestedRoomPublicIds) !== 1) {
                throw new InvalidArgumentException('Separate room summary requires exactly one room.');
            }
            $permittedRoomsQuery->whereIn('public_id', $requestedRoomPublicIds);
        } elseif ($scope === SummaryScope::CustomSubset && count($requestedRoomPublicIds) > 0) {
            $permittedRoomsQuery->whereIn('public_id', $requestedRoomPublicIds);
        }

        $rooms = $permittedRoomsQuery->get();
        if ($rooms->isEmpty()) {
            throw new InvalidArgumentException('No permitted rooms matched the requested summary scope.');
        }

        $roomIds = $rooms->pluck('id')->all();
        $roomPublicIds = $rooms->pluck('public_id')->all();

        $messagesQuery = RoomMessage::query()
            ->with(['senderParticipant', 'senderUser', 'room', 'look'])
            ->where('share_campaign_id', $campaign->id)
            ->whereIn('share_room_id', $roomIds)
            ->where('sender_type', 'guest')
            ->orderBy('created_at');

        $participantPublicIds = [];
        if ($scope === SummaryScope::CustomSubset && count($requestedParticipantPublicIds) > 0) {
            $participants = $campaign->participants()
                ->whereIn('public_id', $requestedParticipantPublicIds)
                ->whereIn('share_room_id', $roomIds)
                ->get();

            $participantIds = $participants->pluck('id')->all();
            $participantPublicIds = $participants->pluck('public_id')->all();
            $messagesQuery->whereIn('sender_participant_id', $participantIds);
        }

        $messages = $messagesQuery->get();

        $payload = $messages->map(fn (RoomMessage $msg): array => [
            'room_name' => $msg->room?->name,
            'sender_name' => $msg->senderParticipant?->customerDisplayName() ?? 'Guest',
            'look_title' => $msg->look?->title,
            'message_type' => $msg->message_type->value,
            'body' => $msg->body,
            'transcript' => $msg->transcript,
            'translated_text' => $msg->translated_text,
            'vote_value' => $msg->vote_value,
            'reactions' => $msg->reactions_json ?? [],
        ])->all();

        $result = $this->aiFactory->summarizer()->summarize(
            $payload,
            $scope->value,
            $locale,
        );

        $summary = AiSummary::create([
            'share_campaign_id' => $campaign->id,
            'user_id' => $customer->id,
            'scope_type' => $scope,
            'included_room_ids' => $roomPublicIds,
            'included_participant_ids' => $participantPublicIds,
            'locale' => $locale,
            'summary_text' => $result->summaryText,
            'structured_payload' => $result->structuredPayload,
            'provider' => $result->provider,
            'owner_only' => true,
        ]);

        $this->audit->log(
            userId: $customer->id,
            actorType: 'customer',
            actorId: (string) $customer->id,
            action: 'ai_summary_generated',
            subjectType: 'ai_summary',
            subjectId: $summary->public_id,
            metadata: [
                'scope' => $scope->value,
                'included_room_ids' => $roomPublicIds,
                'message_count' => count($payload),
                'provider' => $result->provider,
            ],
        );

        return $summary;
    }
}
