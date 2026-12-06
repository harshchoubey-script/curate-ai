<?php

namespace App\Http\Controllers;

use App\Enums\GenerationStatus;
use App\Events\ShopCircleUpdated;
use App\Models\Shop;
use App\Models\ShopCircleMessage;
use App\Models\ShopCircleRoom;
use App\Models\ShopCircleSummary;
use App\Models\ShopCustomerVisit;
use App\Models\ShopPreview;
use App\Services\AI\AiProviderFactory;
use App\Services\Privacy\MediaStorageService;
use App\Services\ShopCircleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ShopCircleController extends Controller
{
    public function __construct(private readonly ShopCircleService $circle) {}

    public function index(Request $request, Shop $shop): JsonResponse
    {
        $visit = $this->requireVerifiedVisit($request, $shop);

        return response()->json($this->circle->serializeCircleState($shop, $visit));
    }

    public function createRoom(Request $request, Shop $shop): JsonResponse
    {
        $visit = $this->requireVerifiedVisit($request, $shop);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'room_type' => ['required', 'in:group,direct'],
        ]);

        $room = $visit->circleRooms()->create([
            'shop_id' => $shop->id,
            'room_type' => $data['room_type'],
            'name' => trim($data['name']),
            'invite_token' => Str::random(32),
        ]);

        $visit->update(['last_active_at' => now()]);

        return response()->json([
            ...$this->circle->serializeCircleState($shop, $visit),
            'created_room_id' => $room->public_id,
        ], 201);
    }

    public function sendMessage(
        Request $request,
        Shop $shop,
        ShopCircleRoom $room,
        MediaStorageService $media,
        AiProviderFactory $aiFactory,
    ): JsonResponse {
        $visit = $this->requireVerifiedVisit($request, $shop);
        abort_unless($room->shop_customer_visit_id === $visit->id && $room->shop_id === $shop->id, 404);

        $data = $request->validate([
            'body' => ['required_without:audio', 'nullable', 'string', 'max:800'],
            'product_code' => ['nullable', 'string', 'max:64'],
            'preview_id' => ['nullable', 'string', 'max:32'],
            'audio' => ['nullable', 'file', 'max:15360'],
            'duration_seconds' => ['nullable', 'integer', 'min:1', 'max:300'],
            'audio_locale' => ['nullable', 'in:en,hi,ta,te,gu,mr,bn'],
        ]);

        $product = null;
        if (! empty($data['product_code'])) {
            $product = $shop->products()->where('code', $data['product_code'])->first();
        }

        $previewPublicId = null;
        if (! empty($data['preview_id'])) {
            $preview = ShopPreview::where('public_id', $data['preview_id'])
                ->where('expires_at', '>', now())
                ->whereNotNull('result_path')
                ->first();
            if ($preview) {
                $previewPublicId = $preview->public_id;
            }
        }

        $audioPayload = $this->handleAudioUpload($request, $room, $data['audio_locale'] ?? 'en', $data['duration_seconds'] ?? null, $media, $aiFactory);
        $body = trim((string) ($data['body'] ?? ''));
        if ($body === '') {
            $body = $audioPayload['translated_text'] ?: $audioPayload['transcript'] ?: 'Voice note';
        }

        $room->messages()->create([
            'sender_type' => 'customer',
            'sender_name' => $visit->name ?: $visit->customer_code,
            'product_id' => $product?->id,
            'preview_public_id' => $previewPublicId,
            'body' => $body,
            ...$audioPayload,
        ]);

        $visit->update(['last_active_at' => now()]);
        ShopCircleUpdated::forRoom($room, 'message');

        return response()->json($this->circle->serializeCircleState($shop, $visit), 201);
    }

    public function compare(Request $request, Shop $shop, ShopCircleRoom $room): JsonResponse
    {
        $visit = $this->requireVerifiedVisit($request, $shop);
        abort_unless($room->shop_customer_visit_id === $visit->id && $room->shop_id === $shop->id, 404);

        $data = $request->validate([
            'body' => ['nullable', 'string', 'max:400'],
            'preview_ids' => ['nullable', 'array', 'max:4'],
            'preview_ids.*' => ['string', 'max:32'],
            'product_codes' => ['nullable', 'array', 'max:4'],
            'product_codes.*' => ['string', 'max:64'],
        ]);

        $labels = ['Option A', 'Option B', 'Option C', 'Option D'];
        $items = [];

        if (! empty($data['preview_ids'])) {
            $previews = $shop->previews()
                ->with('product')
                ->whereIn('public_id', $data['preview_ids'])
                ->where('status', GenerationStatus::Completed->value)
                ->whereNotNull('result_path')
                ->where('expires_at', '>', now())
                ->get()
                ->keyBy('public_id');

            foreach ($data['preview_ids'] as $pid) {
                $p = $previews->get($pid);
                if ($p && $p->product) {
                    $items[] = [
                        'label' => $labels[count($items)] ?? ('Option '.(count($items) + 1)),
                        'code' => $p->product->code,
                        'name' => $p->product->name,
                        'price_inr' => $p->product->price_inr,
                        'preview_id' => $p->public_id,
                        'photo_url' => route('storefront.photo', [$shop, $p->product]),
                        'product_url' => route('storefront.product', [$shop, $p->product]),
                    ];
                }
            }
        }

        if (count($items) < 2 && ! empty($data['product_codes'])) {
            $products = $shop->products()->whereIn('code', $data['product_codes'])->get()->keyBy('code');
            foreach ($data['product_codes'] as $code) {
                $prod = $products->get($code);
                if ($prod && ! collect($items)->contains('code', $prod->code)) {
                    $items[] = [
                        'label' => $labels[count($items)] ?? ('Option '.(count($items) + 1)),
                        'code' => $prod->code,
                        'name' => $prod->name,
                        'price_inr' => $prod->price_inr,
                        'preview_id' => null,
                        'photo_url' => route('storefront.photo', [$shop, $prod]),
                        'product_url' => route('storefront.product', [$shop, $prod]),
                    ];
                }
            }
        }

        if (count($items) < 2) {
            throw ValidationException::withMessages(['items' => 'Select at least 2 looks or products to compare side-by-side.']);
        }

        $room->messages()->create([
            'sender_type' => 'customer',
            'sender_name' => $visit->name ?: $visit->customer_code,
            'body' => trim((string) ($data['body'] ?? '')) ?: 'Help me choose! Vote Option A, B, or C below.',
            'comparison_items_json' => array_slice($items, 0, 4),
            'comparison_votes_json' => [],
        ]);

        $visit->update(['last_active_at' => now()]);
        ShopCircleUpdated::forRoom($room, 'comparison');

        return response()->json($this->circle->serializeCircleState($shop, $visit), 201);
    }

    public function voteComparison(Request $request, Shop $shop, ShopCircleMessage $message): JsonResponse
    {
        $visit = $this->requireVerifiedVisit($request, $shop);
        $room = $message->room;
        abort_unless($room && $room->shop_customer_visit_id === $visit->id, 404);

        $this->applyComparisonVote($message, (int) $request->validate(['option_index' => ['required', 'integer', 'min:0', 'max:3']])['option_index'], $visit->name ?: $visit->customer_code);
        ShopCircleUpdated::forRoom($room, 'vote');

        return response()->json($this->circle->serializeCircleState($shop, $visit));
    }

    public function audio(Request $request, Shop $shop, ShopCircleMessage $message): StreamedResponse
    {
        $visit = $this->requireVerifiedVisit($request, $shop);
        $room = $message->room;
        abort_unless($room && $room->shop_customer_visit_id === $visit->id && $message->audio_path && Storage::disk('local')->exists($message->audio_path), 404);

        return $this->streamAudio($message->audio_path);
    }

    public function react(Request $request, Shop $shop, ShopCircleMessage $message): JsonResponse
    {
        $visit = $this->requireVerifiedVisit($request, $shop);
        $room = $message->room;
        abort_unless($room && $room->shop_customer_visit_id === $visit->id, 404);

        $data = $request->validate([
            'emoji' => ['required', 'in:❤️,👍,🤔,👎,✨'],
        ]);

        $reactions = $message->reactions_json ?? [];
        $emoji = $data['emoji'];
        $reactions[$emoji] = ((int) ($reactions[$emoji] ?? 0)) + 1;
        $message->update(['reactions_json' => $reactions]);
        ShopCircleUpdated::forRoom($room, 'reaction');

        return response()->json($this->circle->serializeCircleState($shop, $visit));
    }

    public function summarize(Request $request, Shop $shop, AiProviderFactory $aiFactory): JsonResponse
    {
        $visit = $this->requireVerifiedVisit($request, $shop);
        $this->circle->ensureDefaultRooms($shop, $visit);

        $data = $request->validate([
            'room_id' => ['nullable', 'string', 'max:32'],
            'locale' => ['nullable', 'in:en,hi'],
        ]);

        $roomsQuery = $visit->circleRooms();
        $targetRoom = null;
        $scopeType = 'all_rooms';

        if (! empty($data['room_id'])) {
            $targetRoom = (clone $roomsQuery)->where('public_id', $data['room_id'])->firstOrFail();
            $rooms = collect([$targetRoom]);
            $scopeType = 'single_room';
        } else {
            $rooms = $roomsQuery->get();
        }

        $roomIds = $rooms->pluck('id')->all();

        $messages = ShopCircleMessage::query()
            ->with(['room', 'product'])
            ->whereIn('shop_circle_room_id', $roomIds)
            ->where('sender_type', 'guest')
            ->orderBy('id')
            ->get();

        $payload = $messages->map(fn (ShopCircleMessage $msg): array => [
            'room_name' => $msg->room?->name,
            'sender_name' => $msg->sender_name,
            'look_title' => $msg->product ? "{$msg->product->code} · {$msg->product->name}" : null,
            'message_type' => $msg->audio_path ? 'voice' : ($msg->vote_value ? 'vote' : 'text'),
            'body' => $msg->body,
            'transcript' => $msg->transcript,
            'translated_text' => $msg->translated_text,
            'vote_value' => $msg->vote_value,
            'reactions' => $msg->reactions_json ?? [],
        ])->values()->all();

        $result = $aiFactory->summarizer()->summarize(
            $payload,
            $scopeType,
            $data['locale'] ?? 'en',
        );

        $structured = $result->structuredPayload;
        $highlights = array_values(array_filter(array_merge(
            (array) ($structured['positives'] ?? []),
            (array) ($structured['concerns_and_disagreements'] ?? []),
        )));

        ShopCircleSummary::create([
            'shop_customer_visit_id' => $visit->id,
            'shop_circle_room_id' => $targetRoom?->id,
            'scope_type' => $scopeType,
            'summary_text' => $result->summaryText,
            'explicit_votes_json' => $structured['explicit_votes'] ?? null,
            'inferred_sentiment_json' => $structured['inferred_sentiment'] ?? null,
            'highlights_json' => $highlights,
            'message_count' => $messages->count(),
        ]);

        return response()->json($this->circle->serializeCircleState($shop, $visit));
    }

    public function guestShow(string $token): Response
    {
        $room = ShopCircleRoom::where('invite_token', $token)
            ->with(['shop', 'visit'])
            ->firstOrFail();

        return Inertia::render('Storefront/CircleGuest', [
            'shop' => $room->shop->only('name', 'slug', 'brand_colour'),
            'room' => $this->circle->serializeGuestRoom($room),
            'token' => $token,
        ]);
    }

    public function guestPoll(string $token): JsonResponse
    {
        $room = ShopCircleRoom::where('invite_token', $token)
            ->with(['shop', 'visit'])
            ->firstOrFail();

        return response()->json([
            'room' => $this->circle->serializeGuestRoom($room),
        ]);
    }

    public function guestSendMessage(
        Request $request,
        string $token,
        MediaStorageService $media,
        AiProviderFactory $aiFactory,
    ): JsonResponse {
        $room = ShopCircleRoom::where('invite_token', $token)
            ->with(['shop', 'visit'])
            ->firstOrFail();

        $data = $request->validate([
            'sender_name' => ['required', 'string', 'max:80'],
            'body' => ['required_without:audio', 'nullable', 'string', 'max:800'],
            'vote_value' => ['nullable', 'in:love,like,maybe,no'],
            'audio' => ['nullable', 'file', 'max:15360'],
            'duration_seconds' => ['nullable', 'integer', 'min:1', 'max:300'],
            'audio_locale' => ['nullable', 'in:en,hi,ta,te,gu,mr,bn'],
        ]);

        $audioPayload = $this->handleAudioUpload($request, $room, $data['audio_locale'] ?? 'hi', $data['duration_seconds'] ?? null, $media, $aiFactory);
        $body = trim((string) ($data['body'] ?? ''));
        if ($body === '') {
            $body = $audioPayload['translated_text'] ?: $audioPayload['transcript'] ?: 'Voice note';
        }

        $room->messages()->create([
            'sender_type' => 'guest',
            'sender_name' => trim($data['sender_name']),
            'body' => $body,
            'vote_value' => $data['vote_value'] ?? null,
            ...$audioPayload,
        ]);

        $room->visit->update(['last_active_at' => now()]);
        ShopCircleUpdated::forRoom($room, 'message');

        return response()->json([
            'room' => $this->circle->serializeGuestRoom($room->fresh(['shop', 'visit'])),
        ], 201);
    }

    public function guestVoteComparison(Request $request, string $token, ShopCircleMessage $message): JsonResponse
    {
        $room = ShopCircleRoom::where('invite_token', $token)
            ->with(['shop', 'visit'])
            ->firstOrFail();
        abort_unless($message->shop_circle_room_id === $room->id, 404);

        $data = $request->validate([
            'sender_name' => ['required', 'string', 'max:80'],
            'option_index' => ['required', 'integer', 'min:0', 'max:3'],
        ]);

        $this->applyComparisonVote($message, (int) $data['option_index'], trim($data['sender_name']));
        ShopCircleUpdated::forRoom($room, 'vote');

        return response()->json([
            'room' => $this->circle->serializeGuestRoom($room->fresh(['shop', 'visit'])),
        ]);
    }

    public function guestAudio(string $token, ShopCircleMessage $message): StreamedResponse
    {
        $room = ShopCircleRoom::where('invite_token', $token)->firstOrFail();
        abort_unless($message->shop_circle_room_id === $room->id && $message->audio_path && Storage::disk('local')->exists($message->audio_path), 404);

        return $this->streamAudio($message->audio_path);
    }

    public function guestReact(Request $request, string $token, ShopCircleMessage $message): JsonResponse
    {
        $room = ShopCircleRoom::where('invite_token', $token)
            ->with(['shop', 'visit'])
            ->firstOrFail();
        abort_unless($message->shop_circle_room_id === $room->id, 404);

        $data = $request->validate([
            'emoji' => ['required', 'in:❤️,👍,🤔,👎,✨'],
        ]);

        $reactions = $message->reactions_json ?? [];
        $emoji = $data['emoji'];
        $reactions[$emoji] = ((int) ($reactions[$emoji] ?? 0)) + 1;
        $message->update(['reactions_json' => $reactions]);
        ShopCircleUpdated::forRoom($room, 'reaction');

        return response()->json([
            'room' => $this->circle->serializeGuestRoom($room->fresh(['shop', 'visit'])),
        ]);
    }

    /**
     * @return array{audio_path: ?string, duration_seconds: ?int, transcript: ?string, translated_text: ?string, audio_locale: ?string}
     */
    private function handleAudioUpload(
        Request $request,
        ShopCircleRoom $room,
        string $locale,
        ?int $durationSeconds,
        MediaStorageService $media,
        AiProviderFactory $aiFactory,
    ): array {
        if (! $request->hasFile('audio')) {
            return [
                'audio_path' => null,
                'duration_seconds' => null,
                'transcript' => null,
                'translated_text' => null,
                'audio_locale' => null,
            ];
        }

        $audioPath = $media->storePrivateAudio($request->file('audio'), "circle-audio/{$room->public_id}");
        $transcript = null;
        $translated = null;
        $detectedLocale = $locale;

        try {
            $stt = $aiFactory->speechToText()->transcribe(Storage::disk('local')->path($audioPath), [
                'locale' => $locale,
                'look_title' => $room->name,
            ]);
            $transcript = $stt->transcript;
            $translated = $stt->translatedText;
            $detectedLocale = $stt->detectedLanguage ?: $locale;
        } catch (\Throwable $e) {
            report($e);
        }

        return [
            'audio_path' => $audioPath,
            'duration_seconds' => $durationSeconds,
            'transcript' => $transcript,
            'translated_text' => $translated,
            'audio_locale' => $detectedLocale,
        ];
    }

    private function applyComparisonVote(ShopCircleMessage $message, int $optionIndex, string $voterName): void
    {
        $items = $message->comparison_items_json ?? [];
        abort_unless(isset($items[$optionIndex]), 422, 'Selected option is not valid.');

        $votes = $message->comparison_votes_json ?? [];
        foreach ($votes as $idx => $voters) {
            $votes[(string) $idx] = array_values(array_filter((array) $voters, fn (string $v) => strcasecmp($v, $voterName) !== 0));
        }
        $key = (string) $optionIndex;
        $votes[$key] = array_values(array_unique([...(array) ($votes[$key] ?? []), $voterName]));
        $message->update(['comparison_votes_json' => $votes]);
    }

    private function streamAudio(string $path): StreamedResponse
    {
        $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
        $mime = match ($ext) {
            'mp3' => 'audio/mpeg',
            'wav' => 'audio/wav',
            'ogg' => 'audio/ogg',
            'm4a', 'mp4' => 'audio/mp4',
            default => 'audio/webm',
        };

        return Storage::disk('local')->response($path, null, [
            'Content-Type' => $mime,
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function requireVerifiedVisit(Request $request, Shop $shop): ShopCustomerVisit
    {
        $key = 'shop_visit_token_'.$shop->id;
        $token = $request->session()->get($key);
        $visit = $token
            ? $shop->visits()->where('session_token_hash', hash('sha256', (string) $token))->whereNotNull('verified_at')->first()
            : null;

        abort_unless($visit !== null, 403, 'Verify your mobile number via OTP first.');

        return $visit;
    }
}
