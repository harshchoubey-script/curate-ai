<?php

namespace Tests\Feature;

use App\Enums\ApprovalStatus;
use App\Enums\GenerationStatus;
use App\Enums\MessageType;
use App\Enums\RoomType;
use App\Enums\SharingMode;
use App\Enums\SummaryScope;
use App\Models\AiSummary;
use App\Models\Look;
use App\Models\PersonalPhoto;
use App\Models\RoomMessage;
use App\Models\ShareCampaign;
use App\Models\ShareParticipant;
use App\Models\ShareRoom;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class AiOpinionSummaryScopesTest extends TestCase
{
    use RefreshDatabase;

    public function test_three_summary_scopes_strictly_respect_room_and_participant_boundaries(): void
    {
        $owner = User::factory()->create();
        $otherUser = User::factory()->create();

        $look = Look::create([
            'user_id' => $owner->id,
            'title' => 'Look 01',
            'category' => 'saree',
            'disk' => 'local',
            'product_image_path' => 'looks/p.svg',
            'generation_status' => GenerationStatus::Completed,
        ]);

        $campaign = ShareCampaign::create([
            'user_id' => $owner->id,
            'primary_look_id' => $look->id,
            'title' => 'Look 01 Share',
            'sharing_mode' => SharingMode::CustomSharing,
            'invite_token_hash' => hash('sha256', 'sum-token'),
        ]);

        $familyRoom = ShareRoom::create([
            'share_campaign_id' => $campaign->id,
            'room_type' => RoomType::Group,
            'name' => 'Family room',
            'created_by_user_id' => $owner->id,
        ]);

        $partnerRoom = ShareRoom::create([
            'share_campaign_id' => $campaign->id,
            'room_type' => RoomType::DirectOneToOne,
            'name' => 'Partner room',
            'created_by_user_id' => $owner->id,
        ]);

        $mummy = ShareParticipant::create([
            'share_campaign_id' => $campaign->id,
            'share_room_id' => $familyRoom->id,
            'self_declared_name' => 'Sunita',
            'customer_nickname' => 'Mummy',
            'approval_status' => ApprovalStatus::Approved,
            'session_token_hash' => hash('sha256', Str::random(24)),
        ]);

        $didi = ShareParticipant::create([
            'share_campaign_id' => $campaign->id,
            'share_room_id' => $familyRoom->id,
            'self_declared_name' => 'Priya',
            'customer_nickname' => 'Didi',
            'approval_status' => ApprovalStatus::Approved,
            'session_token_hash' => hash('sha256', Str::random(24)),
        ]);

        $rahul = ShareParticipant::create([
            'share_campaign_id' => $campaign->id,
            'share_room_id' => $partnerRoom->id,
            'self_declared_name' => 'Rahul',
            'customer_nickname' => 'Rahul',
            'approval_status' => ApprovalStatus::Approved,
            'session_token_hash' => hash('sha256', Str::random(24)),
        ]);

        RoomMessage::create([
            'share_campaign_id' => $campaign->id,
            'share_room_id' => $familyRoom->id,
            'sender_type' => 'guest',
            'sender_participant_id' => $mummy->id,
            'message_type' => MessageType::Text,
            'body' => 'Beautiful colour and embroidery!',
            'vote_value' => 'love',
        ]);

        RoomMessage::create([
            'share_campaign_id' => $campaign->id,
            'share_room_id' => $familyRoom->id,
            'sender_type' => 'guest',
            'sender_participant_id' => $didi->id,
            'message_type' => MessageType::Text,
            'body' => 'Try a darker shade before deciding.',
        ]);

        RoomMessage::create([
            'share_campaign_id' => $campaign->id,
            'share_room_id' => $partnerRoom->id,
            'sender_type' => 'guest',
            'sender_participant_id' => $rahul->id,
            'message_type' => MessageType::Text,
            'body' => 'Secret partner message: I love this over the green one.',
            'vote_value' => 'love',
        ]);

        // 1. All Opinions (3 participants, 2 explicit votes)
        $this->actingAs($owner)->post("/shares/{$campaign->public_id}/summaries", [
            'scope_type' => SummaryScope::AllOpinions->value,
            'locale' => 'en',
        ])->assertRedirect();

        $allSummary = AiSummary::latest('id')->firstOrFail();
        $this->assertEquals(3, $allSummary->structured_payload['participant_count']);
        $this->assertEquals(2, $allSummary->structured_payload['explicit_votes']['love']);
        $this->assertEquals(['Mummy', 'Rahul'], $allSummary->structured_payload['voters_by_vote']['love']);
        $this->assertNotEmpty($allSummary->structured_payload['concerns_and_disagreements']);

        // 2. Separate Room (Family room only — must NOT include Rahul's secret partner message!)
        $this->actingAs($owner)->post("/shares/{$campaign->public_id}/summaries", [
            'scope_type' => SummaryScope::SeparateRoom->value,
            'room_ids' => [$familyRoom->public_id],
            'locale' => 'en',
        ])->assertRedirect();

        $familySummary = AiSummary::latest('id')->firstOrFail();
        $this->assertEquals([$familyRoom->public_id], $familySummary->included_room_ids);
        $this->assertEquals(2, $familySummary->structured_payload['participant_count']);
        $this->assertEquals(1, $familySummary->structured_payload['explicit_votes']['love']);
        $this->assertEquals(['Mummy'], $familySummary->structured_payload['voters_by_vote']['love']);

        // 3. Custom Subset (Mummy + Rahul only = 2 participants, 0 concerns from Didi)
        $this->actingAs($owner)->post("/shares/{$campaign->public_id}/summaries", [
            'scope_type' => SummaryScope::CustomSubset->value,
            'room_ids' => [$familyRoom->public_id, $partnerRoom->public_id],
            'participant_ids' => [$mummy->public_id, $rahul->public_id],
            'locale' => 'en',
        ])->assertRedirect();

        $customSummary = AiSummary::latest('id')->firstOrFail();
        $this->assertEquals(2, $customSummary->structured_payload['participant_count']);
        $this->assertEmpty($customSummary->structured_payload['concerns_and_disagreements']);

        // Customer correction & disregard
        $this->actingAs($owner)->patch("/shares/{$campaign->public_id}/summaries/{$allSummary->public_id}", [
            'customer_correction_note' => 'Didi actually meant maroon.',
            'is_disregarded' => true,
        ])->assertRedirect();

        $allSummary->refresh();
        $this->assertTrue($allSummary->is_customer_corrected);
        $this->assertTrue($allSummary->is_disregarded);

        // Unauthorized user cannot generate summary
        $this->actingAs($otherUser)->post("/shares/{$campaign->public_id}/summaries", [
            'scope_type' => SummaryScope::AllOpinions->value,
        ])->assertForbidden();
    }

    public function test_retention_purge_command_hard_deletes_expired_personal_photos_and_looks(): void
    {
        Storage::fake('local');
        $user = User::factory()->create();

        Storage::disk('local')->put('personal-photos/expired.jpg', 'img');
        Storage::disk('local')->put('personal-photos/active.jpg', 'img');

        $expired = PersonalPhoto::create([
            'user_id' => $user->id,
            'label' => 'Expired',
            'disk' => 'local',
            'path' => 'personal-photos/expired.jpg',
            'consent_confirmed' => true,
            'expires_at' => now()->subDay(),
        ]);

        $active = PersonalPhoto::create([
            'user_id' => $user->id,
            'label' => 'Active',
            'disk' => 'local',
            'path' => 'personal-photos/active.jpg',
            'consent_confirmed' => true,
            'expires_at' => now()->addDays(10),
        ]);

        $this->artisan('curate:purge-expired')->assertSuccessful();

        Storage::disk('local')->assertMissing('personal-photos/expired.jpg');
        Storage::disk('local')->assertExists('personal-photos/active.jpg');
        $this->assertNull(PersonalPhoto::withTrashed()->find($expired->id));
        $this->assertNotNull(PersonalPhoto::find($active->id));
    }
}
