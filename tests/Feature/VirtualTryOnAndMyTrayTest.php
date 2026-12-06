<?php

namespace Tests\Feature;

use App\Enums\GenerationStatus;
use App\Models\Look;
use App\Models\PersonalPhoto;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class VirtualTryOnAndMyTrayTest extends TestCase
{
    use RefreshDatabase;

    private function fakePng(string $name = 'sample.png'): UploadedFile
    {
        // Minimal valid 1x1 transparent PNG
        $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=');

        return UploadedFile::fake()->createWithContent($name, $png);
    }

    public function test_shopper_can_upload_personal_photo_generate_tryon_look_and_update_mytray(): void
    {
        Storage::fake('local');

        $this->post('/register', [
            'name' => 'Ananya',
            'email' => 'bride@example.com',
            'password' => 'password123',
            'password_confirmation' => 'password123',
            'preferred_locale' => 'en',
            'ai_consent_accepted' => true,
        ])->assertRedirect('/studio');

        $user = User::where('email', 'bride@example.com')->firstOrFail();
        $this->assertEquals(25, $user->tryon_credits);

        $this->actingAs($user)
            ->post('/personal-photos', [
                'photo' => $this->fakePng('me.png'),
                'label' => 'Trial Portrait',
                'consent_confirmed' => true,
                'consent_subject_type' => 'self',
            ])
            ->assertRedirect();

        $photo = PersonalPhoto::where('user_id', $user->id)->firstOrFail();
        Storage::disk('local')->assertExists($photo->path);

        $this->actingAs($user)
            ->post('/looks', [
                'personal_photo_id' => $photo->public_id,
                'product_photo' => $this->fakePng('saree.png'),
                'title' => 'Look 01 Red Banarasi Saree',
                'category' => 'saree',
                'shop_name' => 'Shop A',
                'price_inr' => 18500,
                'notes' => 'Heavy gold zari border',
            ])
            ->assertRedirect();

        $user->refresh();
        $this->assertEquals(24, $user->tryon_credits);

        $look = Look::where('user_id', $user->id)->firstOrFail();
        $this->assertEquals(GenerationStatus::Completed, $look->generation_status);
        $this->assertEquals('mock', $look->generation_provider);
        $this->assertNotNull($look->generated_image_path);
        Storage::disk('local')->assertExists($look->generated_image_path);

        $this->actingAs($user)
            ->patch("/looks/{$look->public_id}", [
                'shop_name' => 'Shop A Updated',
                'price_inr' => 19000,
                'is_pinned_compare' => true,
            ])
            ->assertRedirect();

        $look->refresh();
        $this->assertEquals('Shop A Updated', $look->shop_name);
        $this->assertEquals(19000, $look->price_inr);
        $this->assertTrue($look->is_pinned_compare);
    }

    public function test_other_users_cannot_access_or_delete_another_shoppers_looks_or_photos(): void
    {
        Storage::fake('local');

        $owner = User::factory()->create();
        $other = User::factory()->create();

        $this->actingAs($owner)->post('/personal-photos', [
            'photo' => $this->fakePng('owner.png'),
            'label' => 'Owner Photo',
            'consent_confirmed' => true,
            'consent_subject_type' => 'self',
        ]);
        $photo = PersonalPhoto::where('user_id', $owner->id)->firstOrFail();

        $this->actingAs($owner)->post('/looks', [
            'personal_photo_id' => $photo->public_id,
            'product_photo' => $this->fakePng('saree.png'),
            'title' => 'Private Look',
            'category' => 'saree',
        ]);
        $look = Look::where('user_id', $owner->id)->firstOrFail();

        $this->actingAs($other)->delete("/personal-photos/{$photo->public_id}")->assertForbidden();
        $this->actingAs($other)->patch("/looks/{$look->public_id}", ['title' => 'Hacked'])->assertForbidden();
        $this->actingAs($other)->delete("/looks/{$look->public_id}")->assertForbidden();
        $this->actingAs($other)->get($photo->signedUrl())->assertForbidden();
        $this->actingAs($other)->postJson("/looks/{$look->public_id}/ask-stylist", ['question' => 'What goes with this?'])->assertForbidden();
    }

    public function test_shopper_can_ask_stylist_and_refine_look_variation(): void
    {
        Storage::fake('local');
        $user = User::factory()->create(['tryon_credits' => 10]);

        $this->actingAs($user)->post('/personal-photos', [
            'photo' => $this->fakePng('me.png'),
            'label' => 'Model 1',
            'consent_confirmed' => true,
            'consent_subject_type' => 'self',
        ]);
        $photo = PersonalPhoto::where('user_id', $user->id)->firstOrFail();

        $this->actingAs($user)->post('/looks', [
            'personal_photo_id' => $photo->public_id,
            'product_photo' => $this->fakePng('top.png'),
            'title' => 'Cream Blazer',
            'category' => 'auto',
        ]);
        $look = Look::where('user_id', $user->id)->firstOrFail();

        $stylistRes = $this->actingAs($user)
            ->postJson("/looks/{$look->public_id}/ask-stylist", ['question' => 'Would jeans match this?'])
            ->assertOk();
        $this->assertNotEmpty($stylistRes->json('answer'));

        $this->actingAs($user)
            ->post("/looks/{$look->public_id}/refine", ['instruction' => 'show me this look with dark blue jeans'])
            ->assertRedirect();

        $user->refresh();
        $this->assertEquals(8, $user->tryon_credits);
        $this->assertEquals(2, Look::where('user_id', $user->id)->count());
    }
}
