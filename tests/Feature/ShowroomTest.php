<?php

namespace Tests\Feature;

use App\Enums\GenerationStatus;
use App\Jobs\GenerateLookPreviewJob;
use App\Models\Product;
use App\Models\Shop;
use App\Models\ShopCustomerVisit;
use App\Models\ShopEnquiry;
use App\Models\ShopPreview;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class ShowroomTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private Shop $shop;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        config(['curate.tryon.showroom_driver' => 'mock']);
        $this->owner = User::factory()->create();
        $this->shop = $this->showroom('kashi');
    }

    private function showroom(string $slug): Shop
    {
        $shop = Shop::create(['slug' => $slug, 'name' => ucfirst($slug), 'whatsapp_number' => '919876543210', 'monthly_limit' => 3]);
        $shop->members()->attach($this->owner, ['role' => 'owner']);
        $shop->increment('credit_balance', 5);

        return $shop;
    }

    private function photo(): UploadedFile
    {
        $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=');

        return UploadedFile::fake()->createWithContent('saree.png', $png);
    }

    private function item(Shop $shop, string $code, array $extra = []): Product
    {
        $path = "catalogues/{$shop->id}/{$code}.png";
        $photo = $this->photo();
        Storage::disk('local')->put($path, $photo->getContent());

        return $shop->products()->create([
            'name' => 'Banarasi', 'code' => $code, 'category' => 'saree', 'price_inr' => 8000, 'available' => true,
            'photo_path' => $path, 'rack' => 'Private rack 17', ...$extra,
        ]);
    }

    private function tryOn(Product $product, ?string $key = null): TestResponse
    {
        return $this->post(route('storefront.try-on', [$this->shop, $product]), [
            'photo' => $this->photo(), 'consent' => true, 'request_key' => $key ?? (string) Str::uuid(),
        ], ['Accept' => 'application/json']);
    }

    public function test_owner_can_open_a_showroom_from_registration_and_add_staff(): void
    {
        $this->get('/shops')->assertRedirect('/login');
        $this->post('/register', ['name' => 'Retailer', 'email' => 'retail@example.com', 'password' => 'password123',
            'password_confirmation' => 'password123', 'ai_consent_accepted' => true])->assertRedirect('/shops');
        $this->post('/shops', ['name' => 'Silk House', 'slug' => 'silk-house', 'whatsapp_number' => '919876543210',
            'brand_colour' => '#552244', 'monthly_limit' => 20])->assertRedirect('/shops/silk-house');

        $staff = User::factory()->create();
        $this->post('/shops/silk-house/members', ['email' => $staff->email])->assertRedirect();
        $this->actingAs($staff)->get('/shops/silk-house')->assertInertia(fn (Assert $page) => $page->where('owner', false)->has('members', 0));
        $this->patch('/shops/silk-house', ['monthly_limit' => 100])->assertForbidden();
        $this->delete('/shops/silk-house/members/'.$staff->id)->assertForbidden();
        $this->get('/shops/kashi')->assertForbidden();
        $newOwner = User::whereEmail('retail@example.com')->firstOrFail();
        $this->actingAs($newOwner)->delete('/shops/silk-house/members/'.$newOwner->id)->assertRedirect();
        $this->delete('/shops/silk-house/members/'.$staff->id)->assertRedirect();
        $this->actingAs($staff)->get('/shops/silk-house')->assertForbidden();
    }

    public function test_product_publication_and_edits_keep_the_original_qr_address_and_private_stock_details(): void
    {
        $fields = ['code' => 'BS-104', 'name' => 'Maroon Silk', 'category' => 'saree', 'price_inr' => 8500,
            'rack' => 'Rack ABC', 'available' => true, 'purchase_url' => 'https://example.com/garments/104'];
        $this->actingAs($this->owner)->post('/shops/kashi/products', $fields + ['photo' => $this->photo()])->assertRedirect('/shops/kashi/products/BS-104');
        $this->post('/shops/kashi/products', $fields + ['photo' => $this->photo()])->assertSessionHasErrors('code');
        $product = $this->shop->products()->firstOrFail();
        $this->assertTrue(Storage::disk('local')->exists($product->photo_path));
        $this->post('/logout');
        $this->get('/s/kashi/p/BS-104')->assertOk()->assertSee('og:image', false)->assertDontSee('Rack ABC')
            ->assertInertia(fn (Assert $p) => $p->where('product.code', 'BS-104')->missing('product.rack')->missing('shop.credit_balance'));
        $this->get('/s/kashi/p/BS-104/photo')->assertOk();

        unset($fields['code']);
        $this->actingAs($this->owner)->patch('/shops/kashi/products/BS-104', [...$fields, 'price_inr' => 7100, 'available' => false])->assertRedirect();
        $this->get('/s/kashi/p/BS-104')->assertInertia(fn (Assert $p) => $p->where('product.price_inr', 7100)->where('product.available', false));
        $this->get('/s/kashi')->assertInertia(fn (Assert $p) => $p->has('products.data', 0));
        $this->tryOn($product)->assertUnprocessable();
        $this->get('/shops/kashi/shopify-extension')->assertOk()->assertDownload('curate-try-on-extension.zip');

        $other = $this->showroom('other');
        $this->get('/s/other/p/BS-104')->assertNotFound();
        $this->item($other, 'BS-104', ['name' => 'Different piece']);
        $this->get('/s/other/p/BS-104')->assertInertia(fn (Assert $p) => $p->where('product.name', 'Different piece'));
    }

    public function test_private_guest_preview_debits_the_showroom_once_and_supports_revocable_sharing(): void
    {
        $product = $this->item($this->shop, 'BS-104');
        $this->withSession(['showroom_shopper' => 'shopper-a']);
        $key = (string) Str::uuid();
        $response = $this->tryOn($product, $key)->assertAccepted()->assertJsonPath('status', 'completed')->assertJsonPath('demo', true);
        $id = $response->json('id');
        $image = $response->json('image_url');
        $this->get($image)->assertOk();
        $this->tryOn($product, $key)->assertAccepted()->assertJsonPath('id', $id);
        $this->assertSame(4, $this->shop->fresh()->credit_balance);
        $this->assertSame(1, $this->shop->monthlyUsage());
        $this->assertSame(25, $this->owner->fresh()->tryon_credits);
        $this->assertNull(ShopPreview::first()->photo_path);
        $this->assertGuest();

        $shared = $this->postJson("/showroom-previews/{$id}/share")->assertOk()->json('url');
        $this->withSession(['showroom_shopper' => 'shopper-b'])->get($image)->assertNotFound();
        $this->getJson("/showroom-previews/{$id}")->assertNotFound();
        $this->postJson("/showroom-previews/{$id}/share")->assertNotFound();
        $this->get($shared)->assertOk();
        $this->get("/shared-preview/{$id}")->assertForbidden();
        $this->actingAs($this->owner)->get($image)->assertNotFound();
        $path = ShopPreview::first()->result_path;
        $this->withSession(['showroom_shopper' => 'shopper-a'])->deleteJson('/showroom-session')->assertOk();
        Storage::disk('local')->assertMissing($path);
        $this->get($shared)->assertNotFound();
        $this->assertSame(4, $this->shop->fresh()->credit_balance);
        Storage::disk('local')->assertExists($product->photo_path);
    }

    public function test_monthly_cap_rolls_over_and_failed_or_expired_jobs_refund_only_once(): void
    {
        Queue::fake();
        $product = $this->item($this->shop, 'BS-104');
        $this->shop->update(['monthly_limit' => 1]);
        $this->postJson('/s/kashi/p/BS-104/try-on', [])->assertJsonValidationErrors(['photo', 'consent']);
        $this->tryOn($product)->assertAccepted();
        $this->tryOn($product)->assertUnprocessable()->assertJsonValidationErrors('credits');
        $preview = ShopPreview::firstOrFail();
        $job = GenerateLookPreviewJob::forShowroom($preview);
        $job->failed(null);
        $job->failed(null);
        $this->assertSame(5, $this->shop->fresh()->credit_balance);
        $this->assertSame(GenerationStatus::Failed, $preview->fresh()->status);
        $this->tryOn($product)->assertAccepted();
        $this->travelTo(now()->addMonthNoOverflow()->startOfMonth()->addDays(2));
        $this->assertSame(0, $this->shop->monthlyUsage());
        $this->artisan('curate:purge-expired')->assertSuccessful();
        $this->assertSame(5, $this->shop->fresh()->credit_balance);
        $this->tryOn($product)->assertAccepted();
    }

    public function test_credits_require_an_existing_balance_or_an_idempotent_paid_receipt(): void
    {
        $this->actingAs($this->owner);
        $payload = ['credits' => 10, 'request_key' => (string) Str::uuid()];
        $this->post('/shops/kashi/credits', $payload)->assertRedirect();
        $this->post('/shops/kashi/credits', $payload)->assertRedirect();
        $this->post('/shops/kashi/credits', ['credits' => 50, 'request_key' => (string) Str::uuid()])->assertSessionHasErrors('credits');
        $this->assertSame(15, $this->shop->fresh()->credit_balance);
        $this->assertSame(15, $this->owner->fresh()->tryon_credits);
        $this->artisan('curate:credit-shop kashi 30 receipt-123')->assertSuccessful();
        $this->artisan('curate:credit-shop kashi 30 receipt-123')->assertSuccessful();
        $this->assertSame(45, $this->shop->fresh()->credit_balance);
    }

    public function test_contact_click_hold_and_confirmed_sale_are_counted_independently(): void
    {
        $product = $this->item($this->shop, 'BS-104');
        $this->postJson('/s/kashi/p/BS-104/whatsapp')->assertOk()->assertJsonPath('url', fn ($url) => str_contains($url, 'wa.me/919876543210') && str_contains($url, 'BS-104'));
        $data = ['request_key' => (string) Str::uuid(), 'name' => 'Shopper', 'contact' => 'shopper@example.com', 'consent' => true];
        $this->postJson('/s/kashi/p/BS-104/hold', $data)->assertCreated();
        $this->postJson('/s/kashi/p/BS-104/hold', $data)->assertCreated();
        $this->assertSame(1, ShopEnquiry::count());
        $id = ShopEnquiry::first()->id;
        $this->actingAs($this->owner)->get('/shops/kashi')->assertInertia(fn (Assert $p) => $p->where('totals.clicks', 1)->where('totals.confirmed', 0)->where('totals.sales', 0));
        $other = $this->showroom('other');
        $this->patch("/shops/{$other->slug}/enquiries/{$id}", ['status' => 'sold'])->assertNotFound();
        $this->patch("/shops/kashi/enquiries/{$id}", ['status' => 'confirmed'])->assertRedirect();
        $this->patch("/shops/kashi/enquiries/{$id}", ['status' => 'sold'])->assertRedirect();
        $this->patch("/shops/kashi/enquiries/{$id}", ['status' => 'sold'])->assertRedirect();
        $this->get('/shops/kashi')->assertInertia(fn (Assert $p) => $p->where('totals.clicks', 1)->where('totals.sales', 1)
            ->where('totals.confirmed', 1)->where('products.data.0.sales', 1)->where('enquiries.data.0.handler', $this->owner->name));
        $record = ['request_key' => (string) Str::uuid(), 'status' => 'sold'];
        $this->post('/shops/kashi/products/BS-104/outcomes', $record)->assertRedirect();
        $this->post('/shops/kashi/products/BS-104/outcomes', $record)->assertRedirect();
        $this->assertSame(2, $product->enquiries()->whereNotNull('sold_at')->count());
    }

    public function test_stock_finder_respects_shop_budget_colour_and_availability(): void
    {
        $other = $this->showroom('other');
        $this->item($this->shop, 'REF', ['details' => 'zari border']);
        $green = ['colour' => 'Dark green', 'price_inr' => 7900, 'details' => 'zari border'];
        $this->item($this->shop, 'MATCH', $green);
        $this->item($this->shop, 'LIMIT', [...$green, 'price_inr' => 8000]);
        $this->item($this->shop, 'GONE', [...$green, 'available' => false]);
        $this->item($this->shop, 'RED', [...$green, 'colour' => 'Red']);
        $this->item($other, 'FOREIGN', $green);
        $query = http_build_query(['reference' => 'REF', 'q' => 'I like this border but show me darker green under ₹8,000']);
        $this->actingAs($this->owner)->getJson('/shops/kashi/stock-search?'.$query)->assertOk()
            ->assertJsonCount(1, 'matches')->assertJsonPath('matches.0.code', 'MATCH')->assertJsonPath('matches.0.rack', 'Private rack 17');
    }

    public function test_customer_otp_flow_isolates_pii_from_salesman_desk_while_exposing_to_owner_dashboard(): void
    {
        $red = $this->item($this->shop, 'KSH-101', ['name' => 'Crimson Silk', 'colour' => 'Crimson Red', 'price_inr' => 14000, 'rack' => 'Shelf A-1']);
        $blue = $this->item($this->shop, 'KSH-102', ['name' => 'Royal Silk', 'colour' => 'Royal Blue', 'price_inr' => 28000, 'rack' => 'Shelf B-4']);

        // 1. Customer scans QR, receives OTP, invalid OTP is rejected, valid OTP verifies
        $otpRes = $this->postJson('/s/kashi/otp/send', ['phone' => '9876543210', 'name' => 'Aarti Sharma'])
            ->assertOk()
            ->assertJsonPath('sent', true);

        $otp = (string) $otpRes->json('demo_otp');
        $this->assertSame(6, strlen($otp));

        $this->postJson('/s/kashi/otp/verify', ['phone' => '9876543210', 'otp' => '000000'])
            ->assertUnprocessable();

        $verified = $this->postJson('/s/kashi/otp/verify', ['phone' => '9876543210', 'otp' => $otp, 'name' => 'Aarti Sharma'])
            ->assertOk()
            ->assertJsonPath('verified', true);

        $customerCode = (string) $verified->json('customer_visit.customer_code');
        $this->assertStringStartsWith('CUST-', $customerCode);

        // 2. Customer selects budget range & colour, toggles Like & Cart, and sends chat
        $this->patchJson('/s/kashi/preferences', [
            'budget_min' => 6000,
            'budget_max' => 15000,
            'preferred_colour' => 'Crimson Red',
        ])->assertOk()->assertJsonPath('customer_visit.preferred_colour', 'Crimson Red');

        $this->get('/s/kashi?colour=Crimson+Red&max_price=15000')
            ->assertInertia(fn (Assert $p) => $p->has('products.data', 1)->where('products.data.0.code', 'KSH-101'));

        $this->postJson('/s/kashi/p/KSH-101/toggle', ['action' => 'like'])->assertOk();
        $this->postJson('/s/kashi/p/KSH-101/toggle', ['action' => 'cart'])->assertOk();
        $this->postJson('/s/kashi/chat', ['body' => 'Please bring KSH-101 to trial room!', 'product_code' => 'KSH-101'])
            ->assertCreated();

        $visit = ShopCustomerVisit::firstOrFail();

        // 3. Salesman Floor Desk sees Customer Code, Cart Item Code, Product ID & Shelf, NEVER customer PII
        $staff = User::factory()->create();
        $this->shop->members()->attach($staff, ['role' => 'staff']);

        $this->actingAs($staff)->get('/shops/kashi/floor')
            ->assertOk()
            ->assertDontSee('Aarti Sharma')
            ->assertDontSee('9876543210')
            ->assertInertia(fn (Assert $p) => $p
                ->where('selectedVisit.customer_code', $customerCode)
                ->where('selectedVisit.cart_items.0.code', 'KSH-101')
                ->where('selectedVisit.cart_items.0.product_id', $red->id)
                ->where('selectedVisit.cart_items.0.rack', 'Shelf A-1'));

        $itemId = $visit->items()->firstOrFail()->id;
        $this->actingAs($staff)->patchJson("/shops/kashi/floor/visits/{$visit->id}/items/{$itemId}", [
            'salesman_status' => 'fetching',
        ])->assertOk()->assertJsonPath('selectedVisit.cart_items.0.salesman_status', 'fetching');

        $this->actingAs($staff)->postJson("/shops/kashi/floor/visits/{$visit->id}/messages", [
            'body' => 'Pulling it from Shelf A-1 now!',
            'product_code' => 'KSH-101',
        ])->assertCreated();

        // 4. Owner Dashboard is forbidden to staff, and shows full PII + graphical analytics to Owner
        $this->actingAs($staff)->get('/shops/kashi/owner')->assertForbidden();

        $this->actingAs($this->owner)->get('/shops/kashi/owner')
            ->assertOk()
            ->assertInertia(fn (Assert $p) => $p
                ->where('kpis.verified_visits', 1)
                ->where('kpis.total_cart_items', 1)
                ->where('customers.0.customer_code', $customerCode)
                ->where('customers.0.name', 'Aarti Sharma')
                ->where('customers.0.phone', '+9876543210')
                ->has('dailyTrend', 7)
                ->has('funnel', 5));
    }

    public function test_role_portals_customer_snap_fallback_photo_pos_sync_and_salesman_id_lookup(): void
    {
        $this->shop->update(['pos_api_key' => 'pos_test_key_123']);

        // 1. POS Inventory Sync creates an item WITHOUT a photo
        $this->postJson('/api/shops/kashi/pos/sync', [
            'items' => [[
                'barcode' => '890100010999',
                'code' => 'POS-999',
                'name' => 'Tally Synced Patola',
                'category' => 'saree',
                'colour' => 'Maroon',
                'price_inr' => 16500,
                'rack' => 'Shelf Z-9',
            ]],
        ], ['X-Shop-Pos-Key' => 'pos_test_key_123'])
            ->assertOk()
            ->assertJsonPath('synced', 1);

        $posProduct = $this->shop->products()->where('code', 'POS-999')->firstOrFail();
        $this->assertNull($posProduct->photo_path);

        // 2. Customer verifies OTP, snaps a photo + enters Barcode 890100010999 -> sets fallback preview
        $otp = (string) $this->postJson('/s/kashi/otp/send', ['phone' => '9811223344'])->assertOk()->json('demo_otp');
        $visit = $this->postJson('/s/kashi/otp/verify', ['phone' => '9811223344', 'otp' => $otp])->assertOk()->json('customer_visit');
        $customerCode = $visit['customer_code'];

        $this->post('/s/kashi/snap-product', [
            'code_or_barcode' => '890100010999',
            'photo' => $this->photo(),
        ], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('product.code', 'POS-999')
            ->assertJsonPath('product.photo_source', 'customer_pending')
            ->assertJsonPath('fallback_saved', true);

        $this->postJson('/s/kashi/p/POS-999/toggle', ['action' => 'cart'])->assertOk();

        // 3. Salesman enters Customer ID in Floor Desk lookup and gets cart + shelf without PII
        $staff = User::factory()->create();
        $this->shop->members()->attach($staff, ['role' => 'staff']);

        $this->actingAs($staff)->get('/shops/kashi')->assertInertia(fn (Assert $p) => $p
            ->where('auth.user.portal_role', 'salesman'));

        $this->actingAs($staff)->getJson('/shops/kashi/floor/lookup?code='.urlencode($customerCode))
            ->assertOk()
            ->assertDontSee('9811223344')
            ->assertJsonPath('selectedVisit.customer_code', $customerCode)
            ->assertJsonPath('selectedVisit.cart_items.0.code', 'POS-999')
            ->assertJsonPath('selectedVisit.cart_items.0.rack', 'Shelf Z-9');

        // 4. Owner approves fallback photo + POS billing marks item sold/unavailable
        $this->actingAs($this->owner)->get('/shops/kashi/owner')->assertInertia(fn (Assert $p) => $p
            ->where('auth.user.portal_role', 'shop_owner'));

        $this->actingAs($this->owner)->post('/shops/kashi/products/POS-999/approve-photo', ['decision' => 'approve'])
            ->assertRedirect();
        $this->assertEquals('customer_approved', $posProduct->fresh()->photo_source);
        $this->assertNotNull($posProduct->fresh()->photo_path);

        $this->postJson('/api/shops/kashi/pos/billed', [
            'barcode_or_code' => '890100010999',
        ], ['X-Shop-Pos-Key' => 'pos_test_key_123'])
            ->assertOk()
            ->assertJsonPath('billed', true)
            ->assertJsonPath('available', false);

        $this->assertFalse($posProduct->fresh()->available);
    }

    public function test_salesman_approves_customer_photo_and_dual_circle_chats_isolate_rooms_with_ai_summary(): void
    {
        config(['curate.convo.driver' => 'mock']);

        $staff = User::factory()->create();
        $this->shop->members()->attach($staff, ['role' => 'staff']);

        // 1. POS item without photo -> customer uploads -> salesman approves via Floor Desk JSON
        $noPhoto = $this->shop->products()->create([
            'code' => 'POS-888',
            'name' => 'Silk Loom Without Photo',
            'category' => 'saree',
            'price_inr' => 11500,
            'rack' => 'Shelf G-4',
            'available' => true,
            'photo_source' => 'none',
        ]);

        $otp = (string) $this->postJson('/s/kashi/otp/send', ['phone' => '9899001122', 'name' => 'Neha'])
            ->assertOk()
            ->json('demo_otp');
        $this->postJson('/s/kashi/otp/verify', ['phone' => '9899001122', 'otp' => $otp, 'name' => 'Neha'])
            ->assertOk();

        $this->post('/s/kashi/snap-product', [
            'code_or_barcode' => 'POS-888',
            'photo' => $this->photo(),
        ], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('product.photo_source', 'customer_pending');

        $this->actingAs($staff)->get('/shops/kashi/floor')
            ->assertOk()
            ->assertInertia(fn (Assert $p) => $p->where('pendingPhotos.0.code', 'POS-888'));

        $this->actingAs($staff)->postJson('/shops/kashi/products/POS-888/approve-photo', ['decision' => 'approve'])
            ->assertOk()
            ->assertJsonPath('approved', true)
            ->assertJsonPath('photo_source', 'customer_approved');

        $this->assertEquals('customer_approved', $noPhoto->fresh()->photo_source);

        // 2. Customer opens simultaneous Owner Chat + Family Circle (Group 3+ people & 1-on-1 Side)
        $this->postJson('/s/kashi/chat', [
            'body' => 'Can you pull POS-888?',
            'product_code' => 'POS-888',
        ])->assertCreated();

        $circle = $this->getJson('/s/kashi/circle')->assertOk();
        $rooms = $circle->json('rooms');
        $this->assertCount(2, $rooms);

        $groupRoom = collect($rooms)->firstWhere('room_type', 'group');
        $directRoom = collect($rooms)->firstWhere('room_type', 'direct');
        $this->assertNotNull($groupRoom);
        $this->assertNotNull($directRoom);

        $groupToken = basename($groupRoom['invite_url']);
        $directToken = basename($directRoom['invite_url']);

        // Customer drops outfit in both rooms
        $this->postJson("/s/kashi/circle/rooms/{$groupRoom['id']}/messages", [
            'body' => 'Family group, check POS-888!',
            'product_code' => 'POS-888',
        ])->assertCreated();

        $this->postJson("/s/kashi/circle/rooms/{$directRoom['id']}/messages", [
            'body' => 'Side opinion on POS-888?',
            'product_code' => 'POS-888',
        ])->assertCreated();

        // 3 family members reply in the Group link
        $mummyMsgId = $this->postJson("/circle/{$groupToken}/messages", ['sender_name' => 'Mummy', 'body' => 'Love this zari!', 'vote_value' => 'love'])
            ->assertCreated()
            ->json('room.messages.1.id');
        $this->postJson("/circle/{$groupToken}/messages/{$mummyMsgId}/react", ['emoji' => '❤️'])
            ->assertOk()
            ->assertJsonPath('room.messages.1.reactions.❤️', 1);
        $this->postJson("/s/kashi/circle/messages/{$mummyMsgId}/react", ['emoji' => '✨'])->assertOk();
        $this->postJson("/circle/{$groupToken}/messages", ['sender_name' => 'Didi', 'body' => 'Looks graceful on you.', 'vote_value' => 'love'])->assertCreated();
        $this->postJson("/circle/{$groupToken}/messages", ['sender_name' => 'Bua', 'body' => 'Nice colour for reception.', 'vote_value' => 'like'])->assertCreated();

        // 1 friend replies in the isolated 1-on-1 Side link
        $this->postJson("/circle/{$directToken}/messages", ['sender_name' => 'Riya', 'body' => 'Try a deeper maroon instead.', 'vote_value' => 'maybe'])->assertCreated();

        // Room isolation: 1-on-1 Side guest poll must NOT leak Group messages, and vice versa
        $this->getJson("/circle/{$directToken}/poll")
            ->assertOk()
            ->assertDontSee('Mummy')
            ->assertSee('Riya');

        $this->getJson("/circle/{$groupToken}/poll")
            ->assertOk()
            ->assertDontSee('Try a deeper maroon instead.')
            ->assertSee('Mummy');

        // Summarize isolated 1-on-1 side room + summarize all opinions
        $singleSum = $this->postJson('/s/kashi/circle/summarize', ['room_id' => $directRoom['id']])
            ->assertOk()
            ->json('summaries.0');
        $this->assertSame('single_room', $singleSum['scope_type']);
        $this->assertSame(1, $singleSum['message_count']);

        $allSum = $this->postJson('/s/kashi/circle/summarize')
            ->assertOk()
            ->json('summaries.0');
        $this->assertSame('all_rooms', $allSum['scope_type']);
        $this->assertSame(4, $allSum['message_count']);

        // 3. Strict privacy: Generated try-on preview is shared ONLY to Family Circle, NEVER to Salesman/Owner
        $this->withSession(['showroom_shopper' => 'neha-session']);
        $previewResp = $this->tryOn($noPhoto)->assertAccepted()->json();
        $previewId = $previewResp['id'];

        $this->postJson("/s/kashi/circle/rooms/{$groupRoom['id']}/messages", [
            'body' => 'Here is my generated try-on!',
            'product_code' => 'POS-888',
            'preview_id' => $previewId,
        ])->assertCreated();

        $this->getJson("/circle/{$groupToken}/poll")
            ->assertOk()
            ->assertJsonPath('room.messages.4.preview_image_url', fn ($url) => str_contains((string) $url, '/shared-preview/'.$previewId));

        // Staff & Owner cannot access private customer preview and floor desk only shows item photo
        $visitRecord = ShopCustomerVisit::where('shop_id', $this->shop->id)->firstOrFail();
        $this->withSession(['showroom_shopper' => 'staff-browser'])
            ->actingAs($staff)->get($previewResp['image_url'])->assertNotFound();
        $this->withSession(['showroom_shopper' => 'owner-browser'])
            ->actingAs($this->owner)->get($previewResp['image_url'])->assertNotFound();
        $this->actingAs($staff)->getJson("/shops/kashi/floor/visits/{$visitRecord->id}")
            ->assertOk()
            ->assertDontSee('shared-preview', false)
            ->assertDontSee('preview_image_url')
            ->assertJsonPath('selectedVisit.messages.0.product.photo_url', fn ($url) => str_contains((string) $url, '/s/kashi/p/POS-888/photo'));

        // 4. Personal Studio routes & Home redirect straight to Showroom / role desks
        $this->post('/logout');
        $this->get('/')->assertRedirect('/s/kashi');
        $nonStaff = User::factory()->create();
        $this->actingAs($nonStaff)->get('/studio')->assertRedirect('/s/kashi');
        $this->actingAs($nonStaff)->get('/mytray')->assertRedirect('/s/kashi');
        $this->actingAs($nonStaff)->get('/shares')->assertRedirect('/s/kashi');
        $this->actingAs($this->owner)->get('/studio')->assertRedirect('/shops/kashi/owner');
        $this->actingAs($staff)->get('/studio')->assertRedirect('/shops/kashi/floor');
    }

    public function test_customer_can_upload_uncatalogued_code_and_photo_then_try_on_before_pos_sync(): void
    {
        $this->shop->update(['pos_api_key' => 'pos_test_key_123']);

        $otp = (string) $this->postJson('/s/kashi/otp/send', ['phone' => '9877665544', 'name' => 'Priya'])
            ->assertOk()
            ->json('demo_otp');
        $this->postJson('/s/kashi/otp/verify', ['phone' => '9877665544', 'otp' => $otp, 'name' => 'Priya'])
            ->assertOk();

        // Missing photo + unknown code returns validation error asking for photo
        $this->postJson('/s/kashi/snap-product', [
            'code_or_barcode' => 'RACK-777',
        ])->assertStatus(422)->assertJsonValidationErrors(['photo']);

        // Uploading unknown product code + garment photo auto-creates pending catalog item & allows instant AI Try-On
        $snapRes = $this->post('/s/kashi/snap-product', [
            'code_or_barcode' => '890999888777',
            'name' => 'Floor Pick Crimson Saree',
            'category' => 'saree',
            'photo' => $this->photo(),
        ], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('created_from_snap', true)
            ->assertJsonPath('fallback_saved', true)
            ->assertJsonPath('product.code', '890999888777')
            ->assertJsonPath('product.photo_source', 'customer_pending')
            ->assertJsonPath('product.has_photo', true);

        $createdProduct = $this->shop->products()->where('code', '890999888777')->firstOrFail();
        $this->tryOn($createdProduct)->assertAccepted();

        // Later POS sync updates official name/price/rack on same item without wiping customer photo
        $this->postJson('/api/shops/kashi/pos/sync', [
            'items' => [[
                'barcode' => '890999888777',
                'code' => 'RACK-777',
                'name' => 'Official Kanchipuram Maroon',
                'category' => 'saree',
                'colour' => 'Maroon',
                'price_inr' => 19500,
                'rack' => 'Shelf P-3',
            ]],
        ], ['X-Shop-Pos-Key' => 'pos_test_key_123'])->assertOk()->assertJsonPath('synced', 1);

        $refreshed = $createdProduct->fresh();
        $this->assertSame('Official Kanchipuram Maroon', $refreshed->name);
        $this->assertSame(19500, $refreshed->price_inr);
        $this->assertSame('customer_pending', $refreshed->photo_source);
        $this->assertNotNull($refreshed->pending_photo_path);
    }

    public function test_voice_notes_comparison_polls_selfie_reuse_trial_room_bulk_upload_and_qr_tags(): void
    {
        config(['curate.convo.driver' => 'mock', 'curate.stt.driver' => 'mock']);

        $staff = User::factory()->create();
        $this->shop->members()->attach($staff, ['role' => 'staff']);

        $first = $this->item($this->shop, 'SAR-101');
        $this->item($this->shop, 'KUR-202', ['price_inr' => 4200]);

        // 1. OTP send + 45s cooldown enforcement + verify
        $otp = (string) $this->postJson('/s/kashi/otp/send', ['phone' => '9822334455', 'name' => 'Kavya'])
            ->assertOk()
            ->json('demo_otp');
        $this->postJson('/s/kashi/otp/send', ['phone' => '9822334455', 'name' => 'Kavya'])
            ->assertStatus(429);
        $this->postJson('/s/kashi/otp/verify', ['phone' => '9822334455', 'otp' => $otp, 'name' => 'Kavya'])
            ->assertOk();

        // 2. First try-on saves session selfie; second try-on reuses saved session selfie cleanly
        $this->withSession(['showroom_shopper' => 'kavya-session']);
        $firstPreviewId = (string) $this->tryOn($first)->assertAccepted()->json('id');
        $this->get('/s/kashi/selfie')->assertOk();

        $secondPreviewId = (string) $this->post('/s/kashi/p/KUR-202/try-on', [
            'reuse_session_selfie' => '1',
            'consent' => '1',
            'request_key' => (string) Str::uuid(),
        ], ['Accept' => 'application/json'])->assertAccepted()->json('id');

        // 3. Circle Room: multi-look Comparison Poll + Guest Voting + Voice Note STT + AI Summary
        $rooms = $this->getJson('/s/kashi/circle')->assertOk()->json('rooms');
        $groupRoom = collect($rooms)->firstWhere('room_type', 'group');
        $groupToken = basename($groupRoom['invite_url']);

        $compareMsgId = (int) $this->postJson("/s/kashi/circle/rooms/{$groupRoom['id']}/compare", [
            'body' => 'Which one for Sangeet?',
            'preview_ids' => [$firstPreviewId, $secondPreviewId],
        ])->assertCreated()->json('rooms.0.messages.0.id');

        $this->postJson("/circle/{$groupToken}/messages/{$compareMsgId}/vote-option", [
            'sender_name' => 'Dadi',
            'option_index' => 1,
        ])->assertOk()->assertJsonPath('room.messages.0.comparison_votes.1.0', 'Dadi');

        $voiceFile = UploadedFile::fake()->create('mummy-note.webm', 48, 'audio/webm');
        $voiceRes = $this->post("/circle/{$groupToken}/messages", [
            'sender_name' => 'Mummy',
            'audio' => $voiceFile,
            'duration_seconds' => 6,
            'audio_locale' => 'hi',
        ], ['Accept' => 'application/json'])->assertCreated();

        $voiceMsgId = $voiceRes->json('room.messages.1.id');
        $this->assertNotEmpty($voiceRes->json('room.messages.1.transcript'));
        $this->get("/circle/{$groupToken}/audio/{$voiceMsgId}")->assertOk();

        // 4. End Session clears session selfie cleanly
        $this->deleteJson('/showroom-session')->assertOk();
        $this->get('/s/kashi/selfie')->assertNotFound();

        // 5. Salesman inline Approve + Set Price/Rack + Trial Room assignment + Owner Bulk Photos + QR Tags
        $visitRecord = ShopCustomerVisit::where('shop_id', $this->shop->id)->firstOrFail();
        $this->actingAs($staff)->patchJson("/shops/kashi/floor/visits/{$visitRecord->id}/trial-room", [
            'trial_room' => 'Trial Cabin 2',
            'trial_room_status' => 'ready',
        ])->assertOk()->assertJsonPath('selectedVisit.trial_room', 'Trial Cabin 2');

        $noPhoto = $this->shop->products()->create([
            'code' => 'DPT-777',
            'name' => 'Uncatalogued Rack Piece',
            'category' => 'saree',
            'price_inr' => 0,
            'pending_photo_path' => 'catalogues/'.$this->shop->id.'/pending/test.jpg',
            'photo_source' => 'customer_pending',
            'available' => true,
        ]);
        Storage::disk('local')->put($noPhoto->pending_photo_path, 'img');

        $this->actingAs($staff)->postJson('/shops/kashi/products/DPT-777/approve-photo', [
            'decision' => 'approve',
            'name' => 'Approved Banarasi Peach',
            'price_inr' => 14500,
            'rack' => 'Rack B-4',
        ])->assertOk()->assertJsonPath('approved', true);

        $this->assertSame('Approved Banarasi Peach', $noPhoto->fresh()->name);
        $this->assertSame(14500, $noPhoto->fresh()->price_inr);
        $this->assertSame('Rack B-4', $noPhoto->fresh()->rack);

        // Bulk Photo-by-Code upload + QR Hangtags view
        $bulkRes = $this->actingAs($this->owner)->post('/shops/kashi/products/bulk-photos', [
            'photos' => [
                UploadedFile::fake()->image('DPT-777.jpg', 400, 500),
                UploadedFile::fake()->image('UNKNOWN-999.jpg', 400, 500),
            ],
        ], ['Accept' => 'application/json'])->assertOk();
        $this->assertCount(1, $bulkRes->json('matched'));
        $this->assertSame(['UNKNOWN-999.jpg'], $bulkRes->json('unmatched'));

        $this->actingAs($this->owner)->get('/shops/kashi/qr-tags')->assertOk()
            ->assertInertia(fn (Assert $p) => $p
                ->where('shop.slug', 'kashi')
                ->where('products.0.code', 'DPT-777'));
    }

    public function test_smart_wizard_multi_angle_saree_three_item_compare_pairing_and_owner_ai_purchase_insights(): void
    {
        config(['curate.convo.driver' => 'mock']);
        $this->shop->update(['monthly_limit' => 25, 'credit_balance' => 25]);

        $stockKurti = $this->item($this->shop, 'KUR-501', [
            'name' => 'Crimson Chikankari Kurti',
            'category' => 'kurti',
            'colour' => 'Crimson',
            'price_inr' => 3800,
            'stock_qty' => 2,
        ]);
        $this->item($this->shop, 'SAR-601', [
            'name' => 'Ivory Tissue Banarasi Dupatta Saree',
            'category' => 'saree',
            'colour' => 'Ivory',
            'price_inr' => 14500,
        ]);

        // Verify OTP
        $otp = (string) $this->postJson('/s/kashi/otp/send', ['phone' => '9833445566', 'name' => 'Roshni'])
            ->assertOk()
            ->json('demo_otp');
        $this->postJson('/s/kashi/otp/verify', ['phone' => '9833445566', 'otp' => $otp, 'name' => 'Roshni'])
            ->assertOk();

        // 1. Complex North Indian outfit: 3 angle photos of the SAME Banarasi saree (Drape + Blouse Piece + Pallu)
        $complexRes = $this->post('/s/kashi/smart-try-on', [
            'audience' => 'female',
            'garment_type' => 'saree_banarasi',
            'item_name' => 'Kadhua Gold Bridal Saree',
            'consent' => '1',
            'photo' => UploadedFile::fake()->image('selfie.jpg', 480, 640),
            'angle_photos' => [
                UploadedFile::fake()->image('front-drape.jpg', 480, 640),
                UploadedFile::fake()->image('blouse-piece.jpg', 480, 640),
                UploadedFile::fake()->image('pallu-zari.jpg', 480, 640),
            ],
        ], ['Accept' => 'application/json'])
            ->assertAccepted()
            ->assertJsonPath('mode', 'complex_single_item')
            ->assertJsonPath('items.0.angle_count', 3);

        $complexCode = (string) $complexRes->json('items.0.product.code');
        $this->assertNotEmpty($complexCode);

        // 2. Multi-item compare: 3 DIFFERENT T-shirts for Male / Teenage using saved session selfie
        $compareRes = $this->post('/s/kashi/smart-try-on', [
            'audience' => 'male',
            'garment_type' => 'tshirt',
            'reuse_session_selfie' => '1',
            'consent' => '1',
            'compare_names' => ['Polo Navy', 'Olive Crew Tee', 'Maroon Henley'],
            'compare_photos' => [
                UploadedFile::fake()->image('tee-1.jpg', 400, 500),
                UploadedFile::fake()->image('tee-2.jpg', 400, 500),
                UploadedFile::fake()->image('tee-3.jpg', 400, 500),
            ],
        ], ['Accept' => 'application/json'])
            ->assertAccepted()
            ->assertJsonPath('mode', 'multi_item_compare');

        $this->assertCount(3, $compareRes->json('items'));

        // 3. "What Will Suit With It?" pairing suggestions for Female Kurti
        $pairingRes = $this->postJson('/s/kashi/pairing-suggestions', [
            'audience' => 'female',
            'garment_type' => 'kurti',
            'product_code' => 'KUR-501',
        ])->assertOk();

        $this->assertNotEmpty($pairingRes->json('headline'));
        $this->assertNotEmpty($pairingRes->json('pairings'));
        $this->assertNotEmpty($pairingRes->json('in_stock_matches'));

        // 4. Customer confirms purchase -> decrements stock & updates Owner Dashboard AI Inventory & Future Order Insights
        $this->postJson('/s/kashi/confirm-purchase', [
            'product_codes' => ['KUR-501'],
            'audience' => 'female',
            'garment_type' => 'kurti',
            'decision' => 'confirmed',
            'notes' => 'Pack with matching palazzo',
        ])->assertCreated()->assertJsonPath('confirmed', true);

        $this->assertSame(1, $stockKurti->fresh()->stock_qty);

        $insightsJson = $this->actingAs($this->owner)
            ->getJson('/shops/kashi/owner/ai-insights')
            ->assertOk()
            ->json();

        $this->assertStringContainsString('customer-confirmed purchase', $insightsJson['headline']);
        $this->assertNotEmpty($insightsJson['bullets']);
        $this->assertSame('KUR-501', $insightsJson['restock_alerts'][0]['code']);
        $this->assertSame('KUR-501', $insightsJson['recent_confirmations'][0]['code']);

        $this->actingAs($this->owner)
            ->get('/shops/kashi/owner')
            ->assertOk()
            ->assertInertia(fn (Assert $p) => $p
                ->where('kpis.confirmed_sales', 1)
                ->where('inventoryInsights.recent_confirmations.0.code', 'KUR-501'));
    }

    public function test_customer_and_guest_votes_and_comparison_polls_appear_in_summary_with_voter_attribution(): void
    {
        config(['curate.convo.driver' => 'mock']);

        $first = $this->item($this->shop, 'SAR-801', ['name' => 'Banarasi Gold Saree', 'price_inr' => 18500]);
        $second = $this->item($this->shop, 'SAR-802', ['name' => 'Crimson Zari Saree', 'price_inr' => 21000]);

        $otp = (string) $this->postJson('/s/kashi/otp/send', ['phone' => '9811002233', 'name' => 'Ananya'])
            ->assertOk()
            ->json('demo_otp');
        $this->postJson('/s/kashi/otp/verify', ['phone' => '9811002233', 'otp' => $otp, 'name' => 'Ananya'])
            ->assertOk();

        $rooms = $this->getJson('/s/kashi/circle')->assertOk()->json('rooms');
        $groupRoom = collect($rooms)->firstWhere('room_type', 'group');
        $groupToken = basename($groupRoom['invite_url']);

        // 1. Shopper posts A-vs-B comparison poll and votes Option A herself
        $pollRes = $this->postJson("/s/kashi/circle/rooms/{$groupRoom['id']}/compare", [
            'body' => 'Option A or Option B for wedding?',
            'product_codes' => [$first->code, $second->code],
        ])->assertCreated();
        $pollMsgId = (int) $pollRes->json('rooms.0.messages.0.id');

        $this->postJson("/s/kashi/circle/messages/{$pollMsgId}/vote-option", [
            'option_index' => 0,
        ])->assertOk()
            ->assertJsonPath('rooms.0.vote_breakdown.comparison_polls.0.options.0.voters.0', 'Ananya')
            ->assertJsonPath('rooms.0.vote_breakdown.comparison_polls.0.options.0.is_leader', true);

        // 2. Shopper also casts a 1-tap quick vote (without needing body text)
        $this->postJson("/s/kashi/circle/rooms/{$groupRoom['id']}/messages", [
            'vote_value' => 'love',
            'product_code' => $first->code,
        ])->assertCreated()
            ->assertJsonPath('rooms.0.vote_breakdown.explicit_votes.love', 1)
            ->assertJsonPath('rooms.0.vote_breakdown.voters_by_vote.love.0', 'Ananya');

        // 3. Summary now includes shopper's own vote + comparison poll votes + explicit voter breakdown
        $sumBeforeGuest = $this->postJson('/s/kashi/circle/summarize', ['room_id' => $groupRoom['id']])
            ->assertOk()
            ->json('summaries.0');

        $this->assertSame(1, $sumBeforeGuest['explicit_votes']['love']);
        $this->assertSame(['Ananya'], $sumBeforeGuest['voters_by_vote']['love']);
        $this->assertSame(1, $sumBeforeGuest['comparison_polls'][0]['total_votes']);
        $this->assertSame(['Ananya'], $sumBeforeGuest['comparison_polls'][0]['options'][0]['voters']);
        $this->assertStringContainsString('Ananya', $sumBeforeGuest['summary_text']);

        // 4. Guest casts 1-tap quick vote AND votes Option A -> existing summary auto-refreshes live!
        $this->postJson("/circle/{$groupToken}/messages", [
            'sender_name' => 'Mummy',
            'vote_value' => 'love',
        ])->assertCreated()
            ->assertJsonPath('room.vote_breakdown.explicit_votes.love', 2)
            ->assertJsonPath('room.vote_breakdown.voters_by_vote.love', ['Ananya', 'Mummy']);

        $this->postJson("/circle/{$groupToken}/messages/{$pollMsgId}/vote-option", [
            'sender_name' => 'Mummy',
            'option_index' => 0,
        ])->assertOk();

        $circleAfter = $this->getJson('/s/kashi/circle')->assertOk()->json();
        $refreshedSummary = $circleAfter['summaries'][0];
        $this->assertSame(2, $refreshedSummary['explicit_votes']['love']);
        $this->assertSame(['Ananya', 'Mummy'], $refreshedSummary['voters_by_vote']['love']);
        $this->assertSame(['Ananya', 'Mummy'], $refreshedSummary['comparison_polls'][0]['options'][0]['voters']);
        $this->assertSame(100, $refreshedSummary['comparison_polls'][0]['options'][0]['percentage']);
    }

    public function test_admin_feature_controls_stock_management_and_upi_qr_payment_verification(): void
    {
        // 1. Admin creates a stock item and adjusts stock quantity & price/rack
        $createRes = $this->actingAs($this->owner)->postJson('/shops/kashi/admin/stock', [
            'code' => 'BAN-905',
            'name' => 'Royal Katan Banarasi Saree',
            'category' => 'saree',
            'audience' => 'female',
            'colour' => 'Crimson Gold',
            'rack' => 'Rack A-2',
            'price_inr' => 22500,
            'stock_qty' => 1,
        ])->assertCreated();

        $this->assertSame('BAN-905', $createRes->json('item.code'));
        $this->assertSame('low_stock', $createRes->json('item.stock_state'));

        $this->actingAs($this->owner)->patchJson('/shops/kashi/admin/stock/BAN-905', [
            'adjust_delta' => 4,
            'price_inr' => 23000,
            'rack' => 'Rack B-1',
        ])->assertOk()
            ->assertJsonPath('item.stock_qty', 5)
            ->assertJsonPath('item.price_inr', 23000)
            ->assertJsonPath('item.rack', 'Rack B-1')
            ->assertJsonPath('item.stock_state', 'in_stock');

        // 2. Admin configures UPI ID & toggles feature flags
        $this->actingAs($this->owner)->patchJson('/shops/kashi/admin/controls', [
            'upi_id' => 'kashizari@okaxis',
            'upi_payee_name' => 'Kashi Zari Emporium',
            'feature_flags' => [
                'pairing_advisor' => false,
                'upi_online_payment' => true,
                'catalogue_drawer' => true,
            ],
        ])->assertOk()
            ->assertJsonPath('upi_id', 'kashizari@okaxis')
            ->assertJsonPath('feature_flags.pairing_advisor', false)
            ->assertJsonPath('feature_flags.upi_online_payment', true);

        // Disabled feature flag blocks pairing endpoint cleanly
        $this->postJson('/s/kashi/pairing-suggestions', [
            'audience' => 'female',
            'garment_type' => 'saree_banarasi',
            'product_code' => 'BAN-905',
        ])->assertStatus(422);

        // Storefront exposes UPI ID & feature flags
        $this->get('/s/kashi')
            ->assertOk()
            ->assertInertia(fn (Assert $p) => $p
                ->where('shop.upi_id', 'kashizari@okaxis')
                ->where('shop.feature_flags.pairing_advisor', false)
                ->where('shop.feature_flags.upi_online_payment', true));

        // 3. Customer pays online via UPI QR with UTR reference -> decrements stock & records upi_submitted order
        $this->postJson('/s/kashi/confirm-purchase', [
            'product_codes' => ['BAN-905'],
            'audience' => 'female',
            'garment_type' => 'saree_banarasi',
            'decision' => 'confirmed',
            'payment_method' => 'upi_qr',
            'upi_txn_ref' => '434512987654',
            'notes' => 'Paid via Google Pay',
        ])->assertCreated()
            ->assertJsonPath('payment_method', 'upi_qr')
            ->assertJsonPath('payment_status', 'upi_submitted')
            ->assertJsonPath('upi_txn_ref', '434512987654')
            ->assertJsonPath('total_inr', 23000);

        $this->assertSame(4, $this->shop->products()->where('code', 'BAN-905')->value('stock_qty'));

        // 4. Owner verifies incoming UPI payment on Owner Dashboard
        $orderId = (int) $this->shop->purchaseConfirmations()->latest('id')->value('id');
        $this->actingAs($this->owner)->patchJson("/shops/kashi/admin/payments/{$orderId}", [
            'payment_status' => 'verified',
        ])->assertOk()
            ->assertJsonPath('order.payment_status', 'verified')
            ->assertJsonPath('order.upi_txn_ref', '434512987654');

        $this->actingAs($this->owner)
            ->get('/shops/kashi/owner')
            ->assertOk()
            ->assertInertia(fn (Assert $p) => $p
                ->where('shop.upi_id', 'kashizari@okaxis')
                ->where('upiOrders.0.payment_status', 'verified')
                ->where('stockItems.0.code', 'BAN-905'));
    }

    public function test_custom_customer_photo_uploads_are_held_for_owner_confirmation_before_catalogue_listing(): void
    {
        $this->item($this->shop, 'OFCL-101', ['name' => 'Official Pure Katan Saree', 'price_inr' => 18000]);

        $otp = (string) $this->postJson('/s/kashi/otp/send', ['phone' => '9811122233', 'name' => 'Meera'])
            ->assertOk()
            ->json('demo_otp');
        $this->postJson('/s/kashi/otp/verify', ['phone' => '9811122233', 'otp' => $otp, 'name' => 'Meera'])
            ->assertOk();

        // Customer uploads custom picture -> created on hold, NOT directly listed in public catalogue
        $this->post('/s/kashi/snap-product', [
            'code_or_barcode' => 'CUST-901',
            'name' => 'Customer Custom Zari Look',
            'category' => 'saree',
            'photo' => $this->photo(),
        ], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('created_from_snap', true)
            ->assertJsonPath('held_for_confirmation', true)
            ->assertJsonPath('product.photo_source', 'customer_pending');

        $this->post('/s/kashi/smart-try-on', [
            'audience' => 'female',
            'garment_type' => 'saree_banarasi',
            'photo' => $this->photo(),
            'item_code' => 'CUST-902',
            'item_name' => 'Customer 3-Angle Saree Hold',
            'angle_photos' => [$this->photo(), $this->photo()],
            'consent' => '1',
        ], ['Accept' => 'application/json'])
            ->assertAccepted()
            ->assertJsonPath('items.0.product.photo_source', 'customer_pending');

        // Public catalogue must list only official approved product (OFCL-101), not held customer uploads
        $this->get('/s/kashi')
            ->assertOk()
            ->assertInertia(fn (Assert $p) => $p
                ->has('products.data', 1)
                ->where('products.data.0.code', 'OFCL-101'));

        // Owner sees held uploads in pendingPhotos confirmation queue
        $this->actingAs($this->owner)
            ->get('/shops/kashi/owner')
            ->assertOk()
            ->assertInertia(fn (Assert $p) => $p
                ->has('pendingPhotos', 2));

        // Owner confirms CUST-901 -> now it gets listed in the public showroom catalogue
        $this->actingAs($this->owner)
            ->postJson('/shops/kashi/products/CUST-901/approve-photo', [
                'decision' => 'approve',
                'name' => 'Confirmed Kashi Bridal Weave',
                'price_inr' => 24500,
                'rack' => 'Shelf C-2',
            ])
            ->assertOk()
            ->assertJsonPath('approved', true)
            ->assertJsonPath('product.available', true);

        $this->get('/s/kashi')
            ->assertOk()
            ->assertInertia(fn (Assert $p) => $p
                ->has('products.data', 2));
    }

    public function test_salesman_and_owner_can_hide_unhide_and_discard_listed_products(): void
    {
        $staff = User::factory()->create();
        $this->shop->members()->attach($staff, ['role' => 'staff']);
        $outsider = User::factory()->create();

        $sar = $this->item($this->shop, 'LST-101', ['name' => 'Listed Tissue Saree', 'price_inr' => 15000]);
        $kur = $this->item($this->shop, 'LST-102', ['name' => 'Listed Silk Kurta', 'price_inr' => 6500]);

        // Outsider cannot hide or discard showroom products
        $this->actingAs($outsider)
            ->patchJson('/shops/kashi/products/LST-101/visibility', ['available' => false])
            ->assertForbidden();
        $this->actingAs($outsider)
            ->deleteJson('/shops/kashi/products/LST-101')
            ->assertForbidden();

        // Salesman hides LST-101 from customer catalogue
        $this->actingAs($staff)
            ->patchJson('/shops/kashi/products/LST-101/visibility', ['available' => false])
            ->assertOk()
            ->assertJsonPath('available', false);

        $this->assertFalse($sar->fresh()->available);
        $this->get('/s/kashi')
            ->assertOk()
            ->assertInertia(fn (Assert $p) => $p
                ->has('products.data', 1)
                ->where('products.data.0.code', 'LST-102'));

        // Owner brings LST-101 back live and sees catalogueProducts on Floor Desk
        $this->actingAs($this->owner)
            ->patchJson('/shops/kashi/products/LST-101/visibility', ['available' => true])
            ->assertOk()
            ->assertJsonPath('available', true);

        $this->actingAs($staff)
            ->get('/shops/kashi/floor')
            ->assertOk()
            ->assertInertia(fn (Assert $p) => $p
                ->has('catalogueProducts', 2));

        // Salesman discards LST-102 permanently -> removed from DB & catalogue
        $this->actingAs($staff)
            ->deleteJson('/shops/kashi/products/LST-102')
            ->assertOk()
            ->assertJsonPath('deleted', true)
            ->assertJsonPath('code', 'LST-102');

        $this->assertNull($kur->fresh());

        // Owner discards LST-101 permanently
        $this->actingAs($this->owner)
            ->deleteJson('/shops/kashi/products/LST-101')
            ->assertOk()
            ->assertJsonPath('deleted', true);

        $this->assertNull($sar->fresh());
    }
}
