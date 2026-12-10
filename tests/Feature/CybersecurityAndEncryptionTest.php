<?php

namespace Tests\Feature;

use App\Casts\GracefulEncryptedString;
use App\Models\PersonalPhoto;
use App\Models\Product;
use App\Models\Shop;
use App\Models\ShopCircleMessage;
use App\Models\ShopCircleRoom;
use App\Models\ShopCustomerVisit;
use App\Models\ShopFloorMessage;
use App\Models\User;
use App\Services\Privacy\MediaStorageService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use RuntimeException;
use Tests\TestCase;

class CybersecurityAndEncryptionTest extends TestCase
{
    use RefreshDatabase;

    private const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
    }

    private function pngUpload(string $name = 'selfie.png'): UploadedFile
    {
        return UploadedFile::fake()->createWithContent($name, base64_decode(self::PNG_BASE64));
    }

    private function showroomWithOwner(): array
    {
        $owner = User::factory()->create();
        $shop = Shop::create([
            'slug' => 'pitch-demo',
            'name' => 'Pitch Demo',
            'whatsapp_number' => '919876543210',
            'monthly_limit' => 3,
        ]);
        $shop->members()->attach($owner, ['role' => 'owner']);

        return [$owner, $shop];
    }

    public function test_private_media_is_encrypted_at_rest_with_aes_256_gcm_and_decrypts_for_authorised_reads(): void
    {
        $media = app(MediaStorageService::class);
        $plainPng = base64_decode(self::PNG_BASE64);

        $path = $media->storePrivateImage($this->pngUpload(), 'showroom-selfies/1');
        $rawOnDisk = Storage::disk('local')->get($path);

        $this->assertStringStartsWith(MediaStorageService::ENCRYPTION_MAGIC, $rawOnDisk);
        $this->assertStringNotContainsString("\x89PNG", $rawOnDisk);
        $this->assertSame($plainPng, $media->getDecryptedBytes($path));

        Storage::disk('local')->put('legacy/demo.svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
        $this->assertSame('<svg xmlns="http://www.w3.org/2000/svg"></svg>', $media->getDecryptedBytes('legacy/demo.svg'));

        $tampered = $rawOnDisk;
        $tampered[strlen($tampered) - 1] = chr(ord($tampered[strlen($tampered) - 1]) ^ 0x01);
        $this->expectException(RuntimeException::class);
        $media->decryptBytes($tampered);
    }

    public function test_personal_photo_is_stored_encrypted_and_only_owner_can_view_decrypted_image(): void
    {
        $user = User::factory()->create();
        $intruder = User::factory()->create();

        $this->actingAs($user)->post('/personal-photos', [
            'photo' => $this->pngUpload(),
            'label' => 'Me',
            'consent_confirmed' => '1',
            'consent_subject_type' => 'self',
        ])->assertRedirect();

        $photo = PersonalPhoto::firstOrFail();
        $this->assertStringStartsWith(MediaStorageService::ENCRYPTION_MAGIC, Storage::disk('local')->get($photo->path));

        $response = $this->actingAs($user)->get($photo->signedUrl())->assertOk();
        $this->assertSame(base64_decode(self::PNG_BASE64), $response->getContent());
        $this->assertSame('image/png', $response->headers->get('Content-Type'));
        $this->assertStringContainsString('no-store', (string) $response->headers->get('Cache-Control'));

        $this->actingAs($intruder)->get($photo->signedUrl())->assertForbidden();
    }

    public function test_chat_messages_and_customer_pii_are_encrypted_in_the_database(): void
    {
        [, $shop] = $this->showroomWithOwner();

        $visit = ShopCustomerVisit::create([
            'shop_id' => $shop->id,
            'customer_code' => 'CUST-4821',
            'phone' => '9876543210',
            'name' => 'Priya Sharma',
            'verified_at' => now(),
        ]);
        $message = ShopFloorMessage::create([
            'shop_id' => $shop->id,
            'shop_customer_visit_id' => $visit->id,
            'sender_type' => 'customer',
            'body' => 'Please bring the red Banarasi to cabin 2',
        ]);

        $rawVisit = DB::table('shop_customer_visits')->where('id', $visit->id)->first();
        $rawMessage = DB::table('shop_floor_messages')->where('id', $message->id)->first();

        $this->assertStringStartsWith(GracefulEncryptedString::PREFIX, $rawVisit->phone);
        $this->assertStringStartsWith(GracefulEncryptedString::PREFIX, $rawVisit->name);
        $this->assertStringNotContainsString('9876543210', $rawVisit->phone);
        $this->assertStringStartsWith(GracefulEncryptedString::PREFIX, $rawMessage->body);
        $this->assertStringNotContainsString('Banarasi', $rawMessage->body);

        $this->assertSame('9876543210', $visit->fresh()->phone);
        $this->assertSame('Priya Sharma', $visit->fresh()->name);
        $this->assertSame('Please bring the red Banarasi to cabin 2', $message->fresh()->body);

        DB::table('shop_floor_messages')->where('id', $message->id)->update(['body' => 'legacy plaintext row']);
        $this->assertSame('legacy plaintext row', $message->fresh()->body);
    }

    public function test_responses_include_owasp_security_headers(): void
    {
        $response = $this->get('/login')->assertOk();

        $response->assertHeader('X-Content-Type-Options', 'nosniff');
        $response->assertHeader('X-Frame-Options', 'SAMEORIGIN');
        $response->assertHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
        $response->assertHeader('X-Permitted-Cross-Domain-Policies', 'none');
        $this->assertStringContainsString('camera=(self)', (string) $response->headers->get('Permissions-Policy'));
        $this->assertStringContainsString('geolocation=()', (string) $response->headers->get('Permissions-Policy'));
    }

    public function test_login_endpoint_is_rate_limited_against_brute_force(): void
    {
        for ($attempt = 0; $attempt < 10; $attempt++) {
            $this->post('/login', ['email' => 'nobody@example.com', 'password' => 'wrong-password']);
        }

        $this->post('/login', ['email' => 'nobody@example.com', 'password' => 'wrong-password'])
            ->assertStatus(429);
    }

    public function test_owner_can_rebrand_showroom_for_a_client_pitch_with_an_industry_preset(): void
    {
        [$owner, $shop] = $this->showroomWithOwner();

        $this->actingAs($owner)->patchJson("/shops/{$shop->slug}/admin/branding", [
            'industry_preset' => 'menswear_suiting',
            'apply_preset_defaults' => true,
        ])->assertOk()
            ->assertJsonPath('industry_preset', 'menswear_suiting')
            ->assertJsonPath('brand_colour', Shop::INDUSTRY_PRESETS['menswear_suiting']['brand_colour'])
            ->assertJsonPath('resolved_tagline', Shop::INDUSTRY_PRESETS['menswear_suiting']['tagline']);

        $this->actingAs($owner)->patchJson("/shops/{$shop->slug}/admin/branding", [
            'name' => 'Raymond Bespoke Lounge',
            'brand_colour' => '#112233',
            'brand_tagline' => 'Tailored for every celebration',
            'whatsapp_number' => '919811122233',
        ])->assertOk()
            ->assertJsonPath('name', 'Raymond Bespoke Lounge')
            ->assertJsonPath('brand_tagline', 'Tailored for every celebration');

        $fresh = $shop->fresh();
        $this->assertSame('Raymond Bespoke Lounge', $fresh->name);
        $this->assertSame('#112233', $fresh->brand_colour);
        $this->assertSame('Tailored for every celebration', $fresh->publicBrandConfig()['brand_tagline']);

        $this->actingAs($owner)->patchJson("/shops/{$shop->slug}/admin/branding", ['brand_colour' => 'red'])
            ->assertUnprocessable();

        $stranger = User::factory()->create();
        $this->actingAs($stranger)->patchJson("/shops/{$shop->slug}/admin/branding", ['name' => 'Hijacked'])
            ->assertForbidden();
    }

    public function test_private_audio_is_encrypted_at_rest_and_non_image_payload_is_rejected(): void
    {
        $media = app(MediaStorageService::class);
        $rawAudio = 'FAKE-WEBM-AUDIO-BYTES-12345';
        $audioUpload = UploadedFile::fake()->createWithContent('voice-note.webm', $rawAudio);

        $audioPath = $media->storePrivateAudio($audioUpload, 'circle-audio/demo');
        $rawOnDisk = Storage::disk('local')->get($audioPath);

        $this->assertStringStartsWith(MediaStorageService::ENCRYPTION_MAGIC, $rawOnDisk);
        $this->assertStringNotContainsString($rawAudio, $rawOnDisk);
        $this->assertSame($rawAudio, $media->getDecryptedBytes($audioPath));

        $maliciousUpload = UploadedFile::fake()->createWithContent('evil.jpg', '<html><script>alert(1)</script></html>');
        $this->expectException(RuntimeException::class);
        $media->storePrivateImage($maliciousUpload, 'showroom-selfies/1');
    }

    public function test_owner_can_open_client_hub_and_spin_up_a_new_pitch_showroom_with_sample_catalogue(): void
    {
        [$owner, $sourceShop] = $this->showroomWithOwner();
        $media = app(MediaStorageService::class);
        $samplePath = $media->storePrivateImage($this->pngUpload('kurti.png'), 'catalogues/'.$sourceShop->id);

        $sourceShop->products()->create([
            'code' => 'KRT-101',
            'name' => 'Chanderi Festive Kurti',
            'category' => 'kurti',
            'audience' => 'female',
            'price_inr' => 4200,
            'photo_path' => $samplePath,
            'photo_source' => 'owner',
            'available' => true,
        ]);

        $this->actingAs($owner)
            ->get('/shops?manage=1')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Shops/Index', shouldExist: false)
                ->has('shops', 1)
                ->has('industryPresets', 4));

        $this->actingAs($owner)->post('/shops', [
            'name' => 'Raymond Bespoke Studio',
            'slug' => 'raymond-bespoke',
            'whatsapp_number' => '919822233344',
            'brand_colour' => '#1F3A5F',
            'brand_tagline' => 'Savile Row tailoring powered by AI.',
            'industry_preset' => 'menswear_suiting',
            'monthly_limit' => 30,
            'seed_sample_catalogue' => true,
        ])->assertRedirect('/shops/raymond-bespoke');

        $clonedShop = Shop::where('slug', 'raymond-bespoke')->firstOrFail();
        $this->assertSame('menswear_suiting', $clonedShop->industry_preset);
        $this->assertSame('raymondbespoke@upi', $clonedShop->upi_id);
        $this->assertGreaterThanOrEqual(30, $clonedShop->credit_balance);

        $clonedProduct = Product::where('shop_id', $clonedShop->id)->firstOrFail();
        $this->assertNotSame($samplePath, $clonedProduct->photo_path);
        $this->assertStringStartsWith(MediaStorageService::ENCRYPTION_MAGIC, Storage::disk('local')->get($clonedProduct->photo_path));
        $this->assertSame(base64_decode(self::PNG_BASE64), $media->getDecryptedBytes($clonedProduct->photo_path));

        $circleRoom = ShopCircleRoom::create([
            'shop_id' => $clonedShop->id,
            'shop_customer_visit_id' => ShopCustomerVisit::create([
                'shop_id' => $clonedShop->id,
                'customer_code' => 'CUST-9901',
                'phone' => '9876500001',
                'verified_at' => now(),
            ])->id,
            'room_type' => 'group',
            'name' => 'Wedding Circle',
            'invite_token' => 'test-token-raymond-12345',
        ]);

        $msg = ShopCircleMessage::create([
            'shop_circle_room_id' => $circleRoom->id,
            'sender_type' => 'customer',
            'sender_name' => 'Aarav',
            'body' => 'Check this jacket',
        ]);
        $this->assertStringStartsWith(GracefulEncryptedString::PREFIX, DB::table('shop_circle_messages')->where('id', $msg->id)->value('body'));
    }
}
