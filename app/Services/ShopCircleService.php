<?php

namespace App\Services;

use App\Models\Shop;
use App\Models\ShopCircleMessage;
use App\Models\ShopCircleRoom;
use App\Models\ShopCircleSummary;
use App\Models\ShopCustomerVisit;
use App\Models\ShopPreview;
use App\Services\AI\AiProviderFactory;
use App\Services\AI\Providers\MockOpinionSummarizer;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;

class ShopCircleService
{
    public function ensureDefaultRooms(Shop $shop, ShopCustomerVisit $visit): void
    {
        if ($visit->circleRooms()->exists()) {
            return;
        }

        $visit->circleRooms()->create([
            'shop_id' => $shop->id,
            'room_type' => 'group',
            'name' => 'Family & Friends Group',
            'invite_token' => Str::random(32),
        ]);

        $visit->circleRooms()->create([
            'shop_id' => $shop->id,
            'room_type' => 'direct',
            'name' => 'Private 1-on-1 Side Chat',
            'invite_token' => Str::random(32),
        ]);
    }

    /**
     * @param  Collection<int, ShopCircleMessage>  $messages
     * @return array{
     *     explicit_votes: array{love: int, like: int, maybe: int, no: int},
     *     total_explicit_votes: int,
     *     voters_by_vote: array{love: array<int, string>, like: array<int, string>, maybe: array<int, string>, no: array<int, string>},
     *     voter_details: array<int, array{voter: string, sender_type: string, vote: string, look_title: ?string, room_name: ?string}>,
     *     comparison_polls: array<int, array{
     *         message_id: int,
     *         question: string,
     *         room_name: ?string,
     *         total_votes: int,
     *         options: array<int, array{index: int, label: string, code: string, name: string, vote_count: int, percentage: int, voters: array<int, string>, is_leader: bool}>
     *     }>,
     *     total_comparison_votes: int
     * }
     */
    public function buildVoteBreakdown(Collection $messages, ?string $defaultRoomName = null): array
    {
        $explicitVotes = ['love' => 0, 'like' => 0, 'maybe' => 0, 'no' => 0];
        $votersByVote = ['love' => [], 'like' => [], 'maybe' => [], 'no' => []];
        $voterDetails = [];
        $comparisonPolls = [];
        $totalComparisonVotes = 0;

        foreach ($messages as $msg) {
            $roomName = $msg->relationLoaded('room') && $msg->room ? $msg->room->name : $defaultRoomName;
            $senderName = trim((string) $msg->sender_name) ?: 'Guest';

            if ($msg->vote_value && array_key_exists($msg->vote_value, $explicitVotes)) {
                $voteKey = $msg->vote_value;
                $explicitVotes[$voteKey]++;
                if (! in_array($senderName, $votersByVote[$voteKey], true)) {
                    $votersByVote[$voteKey][] = $senderName;
                }
                $voterDetails[] = [
                    'voter' => $senderName,
                    'sender_type' => (string) $msg->sender_type,
                    'vote' => $voteKey,
                    'look_title' => $msg->product ? "{$msg->product->code} · {$msg->product->name}" : null,
                    'room_name' => $roomName,
                ];
            }

            $compItems = $msg->comparison_items_json ?? [];
            if (is_array($compItems) && count($compItems) > 0) {
                $rawVotes = is_array($msg->comparison_votes_json) ? $msg->comparison_votes_json : [];
                $pollTotal = 0;
                $maxOptionVotes = 0;
                $normalizedVoters = [];

                foreach ($compItems as $idx => $_item) {
                    $list = array_values(array_filter(
                        array_map(fn ($v): string => trim((string) $v), (array) ($rawVotes[(string) $idx] ?? [])),
                        fn (string $v): bool => $v !== '',
                    ));
                    $normalizedVoters[$idx] = $list;
                    $cnt = count($list);
                    $pollTotal += $cnt;
                    if ($cnt > $maxOptionVotes) {
                        $maxOptionVotes = $cnt;
                    }
                }

                $totalComparisonVotes += $pollTotal;
                $options = [];
                foreach ($compItems as $idx => $item) {
                    $voters = $normalizedVoters[$idx] ?? [];
                    $cnt = count($voters);
                    $options[] = [
                        'index' => (int) $idx,
                        'label' => (string) ($item['label'] ?? ('Option '.((int) $idx + 1))),
                        'code' => (string) ($item['code'] ?? ''),
                        'name' => (string) ($item['name'] ?? ''),
                        'vote_count' => $cnt,
                        'percentage' => $pollTotal > 0 ? (int) round(($cnt / $pollTotal) * 100) : 0,
                        'voters' => $voters,
                        'is_leader' => $cnt > 0 && $cnt === $maxOptionVotes,
                    ];
                }

                $comparisonPolls[] = [
                    'message_id' => (int) $msg->id,
                    'question' => (string) $msg->body,
                    'room_name' => $roomName,
                    'total_votes' => $pollTotal,
                    'options' => $options,
                ];
            }
        }

        return [
            'explicit_votes' => $explicitVotes,
            'total_explicit_votes' => array_sum($explicitVotes),
            'voters_by_vote' => $votersByVote,
            'voter_details' => $voterDetails,
            'comparison_polls' => $comparisonPolls,
            'total_comparison_votes' => $totalComparisonVotes,
        ];
    }

    /**
     * @param  Collection<int, ShopCircleMessage>  $messages
     * @return array<int, array<string, mixed>>
     */
    public function buildSummarizerPayload(Collection $messages): array
    {
        $payload = [];

        foreach ($messages as $msg) {
            if ($msg->sender_type === 'guest' || ! empty($msg->vote_value)) {
                $cleanReactions = collect($msg->reactions_json ?? [])
                    ->except('_voters')
                    ->map(fn ($v): int => (int) $v)
                    ->all();

                $payload[] = [
                    'room_name' => $msg->room?->name,
                    'sender_name' => $msg->sender_name,
                    'look_title' => $msg->product ? "{$msg->product->code} · {$msg->product->name}" : null,
                    'message_type' => $msg->audio_path ? 'voice' : ($msg->vote_value ? 'vote' : 'text'),
                    'body' => $msg->body,
                    'transcript' => $msg->transcript,
                    'translated_text' => $msg->translated_text,
                    'vote_value' => $msg->vote_value,
                    'reactions' => $cleanReactions,
                ];
            }

            $compItems = $msg->comparison_items_json ?? [];
            $compVotes = $msg->comparison_votes_json ?? [];
            if (is_array($compItems) && count($compItems) > 0 && is_array($compVotes)) {
                foreach ($compItems as $idx => $item) {
                    $voters = (array) ($compVotes[(string) $idx] ?? []);
                    $optLabel = (string) ($item['label'] ?? ('Option '.((int) $idx + 1)));
                    $optName = (string) ($item['name'] ?? '');
                    foreach ($voters as $voterName) {
                        $cleanVoter = trim((string) $voterName);
                        if ($cleanVoter === '') {
                            continue;
                        }
                        $payload[] = [
                            'room_name' => $msg->room?->name,
                            'sender_name' => $cleanVoter,
                            'look_title' => trim("{$optLabel} · {$optName}", ' ·'),
                            'message_type' => 'comparison_vote',
                            'body' => "Voted for {$optLabel}".($optName !== '' ? " ({$optName})" : '').' in side-by-side comparison.',
                            'transcript' => null,
                            'translated_text' => null,
                            'vote_value' => null,
                            'comparison_option' => $optLabel,
                            'comparison_item_name' => $optName,
                            'reactions' => [],
                        ];
                    }
                }
            }
        }

        return $payload;
    }

    public function createSummaryForScope(
        ShopCustomerVisit $visit,
        AiProviderFactory $aiFactory,
        ?ShopCircleRoom $targetRoom = null,
        string $locale = 'en',
        ?ShopCircleSummary $existingSummary = null,
        bool $fastVoteRefresh = false,
    ): ShopCircleSummary {
        $scopeType = $targetRoom ? 'single_room' : 'all_rooms';
        $roomIds = $targetRoom
            ? [$targetRoom->id]
            : $visit->circleRooms()->pluck('id')->all();

        $messages = ShopCircleMessage::query()
            ->with(['room', 'product'])
            ->whereIn('shop_circle_room_id', $roomIds)
            ->orderBy('id')
            ->get();

        $breakdown = $this->buildVoteBreakdown($messages, $targetRoom?->name);
        $payload = $this->buildSummarizerPayload($messages);

        $summarizer = $fastVoteRefresh ? new MockOpinionSummarizer() : $aiFactory->summarizer();
        $result = $summarizer->summarize($payload, $scopeType, $locale);

        $structured = $result->structuredPayload;
        $highlights = array_values(array_filter(array_merge(
            (array) ($structured['positives'] ?? []),
            (array) ($structured['concerns_and_disagreements'] ?? []),
        )));

        $sentimentPayload = array_merge(
            is_array($structured['inferred_sentiment'] ?? null) ? $structured['inferred_sentiment'] : [],
            [
                'voters_by_vote' => $breakdown['voters_by_vote'],
                'voter_details' => $breakdown['voter_details'],
                'comparison_polls' => $breakdown['comparison_polls'],
                'total_comparison_votes' => $breakdown['total_comparison_votes'],
            ],
        );

        $attributes = [
            'shop_customer_visit_id' => $visit->id,
            'shop_circle_room_id' => $targetRoom?->id,
            'scope_type' => $scopeType,
            'summary_text' => $result->summaryText,
            'explicit_votes_json' => $breakdown['explicit_votes'],
            'inferred_sentiment_json' => $sentimentPayload,
            'highlights_json' => $highlights,
            'message_count' => count($payload),
        ];

        if ($existingSummary) {
            $existingSummary->update($attributes);

            return $existingSummary->fresh();
        }

        return ShopCircleSummary::create($attributes);
    }

    public function syncExistingSummariesAfterVote(
        ShopCustomerVisit $visit,
        ShopCircleRoom $room,
        AiProviderFactory $aiFactory,
    ): void {
        $latestAll = $visit->circleSummaries()
            ->where('scope_type', 'all_rooms')
            ->latest('id')
            ->first();

        if ($latestAll) {
            $this->createSummaryForScope($visit, $aiFactory, null, 'en', $latestAll, true);
        }

        $latestRoom = $visit->circleSummaries()
            ->where('scope_type', 'single_room')
            ->where('shop_circle_room_id', $room->id)
            ->latest('id')
            ->first();

        if ($latestRoom) {
            $this->createSummaryForScope($visit, $aiFactory, $room, 'en', $latestRoom, true);
        }
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeCircleState(Shop $shop, ShopCustomerVisit $visit): array
    {
        $this->ensureDefaultRooms($shop, $visit);

        $rooms = $visit->circleRooms()
            ->with(['messages.product'])
            ->orderBy('id')
            ->get()
            ->map(fn (ShopCircleRoom $room): array => $this->serializeRoom($shop, $room, false))
            ->values()
            ->all();

        $summaries = $visit->circleSummaries()
            ->with('room:id,public_id,name')
            ->orderByDesc('id')
            ->take(8)
            ->get()
            ->map(function (ShopCircleSummary $sum): array {
                $meta = is_array($sum->inferred_sentiment_json) ? $sum->inferred_sentiment_json : [];

                return [
                    'id' => $sum->id,
                    'scope_type' => $sum->scope_type,
                    'room_id' => $sum->room?->public_id,
                    'room_name' => $sum->room?->name ?? 'All Family & Friends',
                    'summary_text' => $sum->summary_text,
                    'explicit_votes' => $sum->explicit_votes_json,
                    'voters_by_vote' => $meta['voters_by_vote'] ?? ['love' => [], 'like' => [], 'maybe' => [], 'no' => []],
                    'voter_details' => $meta['voter_details'] ?? [],
                    'comparison_polls' => $meta['comparison_polls'] ?? [],
                    'inferred_sentiment' => collect($meta)->except([
                        'voters_by_vote',
                        'voter_details',
                        'comparison_polls',
                        'total_comparison_votes',
                    ])->all(),
                    'highlights' => $sum->highlights_json ?? [],
                    'message_count' => $sum->message_count,
                    'created_at' => $sum->created_at?->toIso8601String(),
                ];
            })
            ->values()
            ->all();

        return [
            'rooms' => $rooms,
            'summaries' => $summaries,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeGuestRoom(ShopCircleRoom $room): array
    {
        $room->loadMissing(['shop', 'visit', 'messages.product']);

        return [
            ...$this->serializeRoom($room->shop, $room, true),
            'shopper_label' => $room->visit?->name ?: ($room->visit?->customer_code ?? 'Shopper'),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function serializeRoom(Shop $shop, ShopCircleRoom $room, bool $forGuest = false): array
    {
        $messages = $room->messages->sortBy('id')->values();
        $previewIds = $messages->pluck('preview_public_id')
            ->merge(
                $messages->flatMap(fn (ShopCircleMessage $m) => collect($m->comparison_items_json ?? [])->pluck('preview_id')),
            )
            ->filter()
            ->unique()
            ->all();
        $previews = $previewIds
            ? ShopPreview::whereIn('public_id', $previewIds)
                ->where('expires_at', '>', now())
                ->whereNotNull('result_path')
                ->get()
                ->keyBy('public_id')
            : collect();

        $voteBreakdown = $this->buildVoteBreakdown($messages, $room->name);

        $pollVoters = collect($voteBreakdown['comparison_polls'])
            ->flatMap(fn (array $poll) => collect($poll['options'])->flatMap(fn (array $opt) => $opt['voters']));

        $participants = $messages
            ->where('sender_type', 'guest')
            ->pluck('sender_name')
            ->merge($pollVoters)
            ->map(fn ($n): string => trim((string) $n))
            ->filter()
            ->unique()
            ->values()
            ->all();

        return [
            'id' => $room->public_id,
            'room_type' => $room->room_type,
            'name' => $room->name,
            'invite_url' => route('storefront.circle.guest', ['token' => $room->invite_token]),
            'participants' => $participants,
            'vote_breakdown' => $voteBreakdown,
            'messages' => $messages->map(function (ShopCircleMessage $msg) use ($shop, $room, $previews, $forGuest): array {
                $preview = $msg->preview_public_id ? $previews->get($msg->preview_public_id) : null;
                $comparisonItems = collect($msg->comparison_items_json ?? [])->map(function (array $item) use ($previews): array {
                    $itemPreview = ! empty($item['preview_id']) ? $previews->get($item['preview_id']) : null;

                    return [
                        'label' => $item['label'] ?? 'Option',
                        'code' => $item['code'] ?? '',
                        'name' => $item['name'] ?? '',
                        'price_inr' => (int) ($item['price_inr'] ?? 0),
                        'image_url' => $itemPreview
                            ? URL::temporarySignedRoute('storefront.shared', $itemPreview->expires_at, ['preview' => $itemPreview])
                            : ($item['photo_url'] ?? ''),
                        'product_photo_url' => $item['photo_url'] ?? null,
                        'product_url' => $item['product_url'] ?? '',
                    ];
                })->values()->all();

                $rawReactions = is_array($msg->reactions_json) ? $msg->reactions_json : [];
                $reactionVoters = is_array($rawReactions['_voters'] ?? null) ? $rawReactions['_voters'] : [];
                $cleanReactions = collect($rawReactions)
                    ->except('_voters')
                    ->map(fn ($cnt): int => (int) $cnt)
                    ->all();

                return [
                    'id' => $msg->id,
                    'sender_type' => $msg->sender_type,
                    'sender_name' => $msg->sender_name,
                    'body' => $msg->body,
                    'audio_url' => $msg->audio_path
                        ? ($forGuest
                            ? route('storefront.circle.guest.audio', ['token' => $room->invite_token, 'message' => $msg->id])
                            : route('storefront.circle.audio', ['shop' => $shop, 'message' => $msg->id]))
                        : null,
                    'duration_seconds' => $msg->duration_seconds,
                    'transcript' => $msg->transcript,
                    'translated_text' => $msg->translated_text,
                    'audio_locale' => $msg->audio_locale,
                    'vote_value' => $msg->vote_value,
                    'reactions' => $cleanReactions,
                    'reaction_voters' => $reactionVoters,
                    'comparison_items' => $comparisonItems,
                    'comparison_votes' => $msg->comparison_votes_json ?? [],
                    'created_at' => $msg->created_at?->toIso8601String(),
                    'product' => $msg->product ? [
                        'code' => $msg->product->code,
                        'name' => $msg->product->name,
                        'colour' => $msg->product->colour,
                        'price_inr' => $msg->product->price_inr,
                        'photo_url' => route('storefront.photo', [$shop, $msg->product]),
                        'url' => route('storefront.product', [$shop, $msg->product]),
                    ] : null,
                    'preview_image_url' => $preview
                        ? URL::temporarySignedRoute('storefront.shared', $preview->expires_at, ['preview' => $preview])
                        : null,
                ];
            })->all(),
        ];
    }
}
