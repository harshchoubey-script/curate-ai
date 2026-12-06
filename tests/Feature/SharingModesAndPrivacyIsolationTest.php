<?php

namespace Tests\Feature;

use App\Enums\ApprovalStatus;
use App\Enums\GenerationStatus;
use App\Enums\SharingMode;
use App\Models\Look;
use App\Models\RoomMessage;
use App\Models\ShareCampaign;
use App\Models\ShareParticipant;
use App\Models\User;
use App\Services\Sharing\GuestSessionResolver;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SharingModesAndPrivacyIsolationTest extends TestCase
{
    use RefreshDatabase;

    private function createOwnerAndLook(): array
    {
        Storage::fake('local');
        $owner = User::factory()->create();
        Storage::disk('local')->put('looks/products/1/saree.svg', '<svg></svg>');

        $look = Look::create([
            'user_id' => $owner->id,
            'title' => 'Red Banarasi Silk Saree',
            'category' => 'saree',
            'disk' => 'local',
            'product_image_path' => 'looks/products/1/saree.svg',
            'generated_image_path' => 'looks/products/1/saree.svg',
            'generation_status' => GenerationStatus::Completed,
            'generation_provider' => 'mock',
        ]);

        return [$owner, $look];
    }

    public function test_custom_sharing_enforces_pending_approval_room_isolation_and_hides_private_nicknames(): void
    {
        [$owner, $look] = $this->createOwnerAndLook();

        $this->actingAs($owner)->post('/shares', [
            'title' => 'Look 01 Opinions',
            'look_ids' => [$look->public_id],
            'sharing_mode' => SharingMode::CustomSharing->value,
            'initial_room_name' => 'Family room',
        ])->assertRedirect();

        $campaign = ShareCampaign::firstOrFail();
        $familyRoom = $campaign->rooms()->firstOrFail();

        $inviteUrl = session('invite_url');
        $this->assertEquals($inviteUrl, $campaign->inviteUrl());
        $token = basename((string) parse_url($inviteUrl, PHP_URL_PATH));

        // Guest 1 (Mummy) joins and waits for approval
        $joinMummy = $this->post("/invite/{$token}/join", ['self_declared_name' => 'Sunita Sharma']);
        $mummyCookie = $joinMummy->getCookie(GuestSessionResolver::cookieName($campaign), false)->getValue();
        $mummy = ShareParticipant::where('self_declared_name', 'Sunita Sharma')->firstOrFail();
        $this->assertEquals(ApprovalStatus::Pending, $mummy->approval_status);

        // Guest 2 (Rahul) joins with a separate guest session
        $joinRahul = $this->post("/invite/{$token}/join", ['self_declared_name' => 'Rahul Verma']);
        $rahulCookie = $joinRahul->getCookie(GuestSessionResolver::cookieName($campaign), false)->getValue();
        $rahul = ShareParticipant::where('self_declared_name', 'Rahul Verma')->firstOrFail();

        // Owner approves Sunita into Family room with private nickname "Mummy"
        $this->actingAs($owner)->patch("/shares/{$campaign->public_id}/participants/{$mummy->public_id}", [
            'approval_status' => 'approved',
            'room_id' => $familyRoom->public_id,
            'customer_nickname' => 'Mummy',
            'customer_relationship' => 'Mother / Family',
        ])->assertRedirect();

        // Owner approves Rahul into his own isolated 1:1 private room
        $this->actingAs($owner)->patch("/shares/{$campaign->public_id}/participants/{$rahul->public_id}", [
            'approval_status' => 'approved',
            'create_private_room' => true,
            'customer_nickname' => 'Rahul',
            'customer_relationship' => 'Partner / Private',
        ])->assertRedirect();

        // Mummy sends a message in Family room
        $this->withUnencryptedCookie(GuestSessionResolver::cookieName($campaign), $mummyCookie)
            ->post("/g/{$campaign->public_id}/messages", [
                'message_type' => 'text',
                'body' => 'Family message: beautiful zari!',
            ])->assertRedirect();

        // Rahul sends a private message in Partner room
        $this->withUnencryptedCookie(GuestSessionResolver::cookieName($campaign), $rahulCookie)
            ->post("/g/{$campaign->public_id}/messages", [
                'message_type' => 'text',
                'body' => 'Private partner message: love it!',
            ])->assertRedirect();

        // Mummy's poll must NEVER see Rahul's private message OR private nicknames/relationships
        $mummyPoll = $this->withCredentials()
            ->withUnencryptedCookie(GuestSessionResolver::cookieName($campaign), $mummyCookie)
            ->getJson("/g/{$campaign->public_id}/poll")
            ->assertOk();

        $mummyMessages = collect($mummyPoll->json('messages'))->pluck('body')->all();
        $this->assertContains('Family message: beautiful zari!', $mummyMessages);
        $this->assertNotContains('Private partner message: love it!', $mummyMessages);

        // Verify guest room response never leaks customer_nickname or customer_relationship
        $mummyRoomResponse = $this->withUnencryptedCookie(GuestSessionResolver::cookieName($campaign), $mummyCookie)
            ->get("/g/{$campaign->public_id}")
            ->assertOk();
        $mummyRoomResponse->assertDontSee('Mother / Family');
        $mummyRoomResponse->assertDontSee('Private partner message: love it!');

        // Revoking the share link immediately blocks guest access
        $this->actingAs($owner)->post("/shares/{$campaign->public_id}/revoke")->assertRedirect();

        $this->withCredentials()
            ->withUnencryptedCookie(GuestSessionResolver::cookieName($campaign), $mummyCookie)
            ->getJson("/g/{$campaign->public_id}/poll")
            ->assertForbidden();
    }

    public function test_individual_feedback_mode_isolates_every_guest_and_transcribes_voice_notes(): void
    {
        [$owner, $look] = $this->createOwnerAndLook();

        $this->actingAs($owner)->post('/shares', [
            'title' => 'Private 1-to-1 Check',
            'look_ids' => [$look->public_id],
            'sharing_mode' => SharingMode::IndividualFeedback->value,
        ])->assertRedirect();

        $campaign = ShareCampaign::firstOrFail();
        $token = basename((string) parse_url((string) session('invite_url'), PHP_URL_PATH));

        $g1Cookie = $this->post("/invite/{$token}/join", ['self_declared_name' => 'Didi'])
            ->getCookie(GuestSessionResolver::cookieName($campaign), false)
            ->getValue();

        $g2Cookie = $this->post("/invite/{$token}/join", ['self_declared_name' => 'Anu'])
            ->getCookie(GuestSessionResolver::cookieName($campaign), false)
            ->getValue();

        $audio = UploadedFile::fake()->createWithContent('note.webm', 'fake-audio-bytes');

        $this->withUnencryptedCookie(GuestSessionResolver::cookieName($campaign), $g1Cookie)
            ->post("/g/{$campaign->public_id}/messages", [
                'message_type' => 'voice',
                'audio' => $audio,
                'audio_duration_seconds' => 18,
            ])->assertRedirect();

        $voiceMsg = RoomMessage::firstOrFail();
        $this->assertEquals('completed', $voiceMsg->transcription_status);
        $this->assertNotEmpty($voiceMsg->transcript);

        $g2Poll = $this->withCredentials()
            ->withUnencryptedCookie(GuestSessionResolver::cookieName($campaign), $g2Cookie)
            ->getJson("/g/{$campaign->public_id}/poll")
            ->assertOk();

        $this->assertCount(0, $g2Poll->json('messages'));
    }

    public function test_shopper_can_add_next_look_into_existing_share_rooms_using_same_link(): void
    {
        [$owner, $look1] = $this->createOwnerAndLook();

        $look2 = Look::create([
            'user_id' => $owner->id,
            'title' => 'Maroon Silk Saree — Shop B',
            'category' => 'saree',
            'disk' => 'local',
            'product_image_path' => 'looks/products/1/saree.svg',
            'generated_image_path' => 'looks/products/1/saree.svg',
            'generation_status' => GenerationStatus::Completed,
            'generation_provider' => 'mock',
        ]);

        $this->actingAs($owner)->post('/shares', [
            'title' => 'Wedding Sarees',
            'look_ids' => [$look1->public_id],
            'sharing_mode' => SharingMode::PrivateGroup->value,
            'require_approval' => false,
            'initial_room_name' => 'Family room',
        ])->assertRedirect();

        $campaign = ShareCampaign::firstOrFail();
        $token = basename((string) parse_url((string) session('invite_url'), PHP_URL_PATH));

        $guestCookie = $this->post("/invite/{$token}/join", ['self_declared_name' => 'Mummy'])
            ->getCookie(GuestSessionResolver::cookieName($campaign), false)
            ->getValue();

        // Add Look 2 into the SAME campaign & rooms without creating a new link
        $this->actingAs($owner)->post("/shares/{$campaign->public_id}/looks", [
            'look_ids' => [$look2->public_id],
            'announce_in_rooms' => true,
            'message' => 'Trying Look 2 at Shop B now!',
        ])->assertRedirect("/shares/{$campaign->public_id}");

        $poll = $this->withCredentials()
            ->withUnencryptedCookie(GuestSessionResolver::cookieName($campaign), $guestCookie)
            ->getJson("/g/{$campaign->public_id}/poll")
            ->assertOk();

        $this->assertCount(2, $poll->json('looks'));
        $this->assertEquals('Trying Look 2 at Shop B now!', $poll->json('messages.0.body'));
        $this->assertEquals($look2->public_id, $poll->json('messages.0.look_id'));
    }
}
