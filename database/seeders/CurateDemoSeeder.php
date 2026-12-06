<?php

namespace Database\Seeders;

use App\Enums\ApprovalStatus;
use App\Enums\GenerationStatus;
use App\Enums\MessageType;
use App\Enums\RoomType;
use App\Enums\SharingMode;
use App\Enums\SummaryScope;
use App\Models\Look;
use App\Models\PersonalPhoto;
use App\Models\Product;
use App\Models\RoomMessage;
use App\Models\ShareCampaign;
use App\Models\ShareParticipant;
use App\Models\ShareRoom;
use App\Models\Shop;
use App\Models\ShopCustomerItem;
use App\Models\ShopCustomerVisit;
use App\Models\ShopEnquiry;
use App\Models\ShopFloorMessage;
use App\Models\User;
use App\Services\AI\AiProviderFactory;
use App\Services\AI\OpinionSummaryService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class CurateDemoSeeder extends Seeder
{
    public function run(AiProviderFactory $aiFactory, OpinionSummaryService $summaryService): void
    {
        $user = User::updateOrCreate(
            ['email' => 'ananya@curateai.in'],
            [
                'name' => 'Ananya (Varanasi Bride)',
                'password' => Hash::make('password'),
                'preferred_locale' => 'en',
                'default_retention_days' => 30,
                'ai_consent_accepted_at' => now(),
                'tryon_credits' => 25,
            ],
        );

        $disk = 'local';
        $personPath = "personal-photos/{$user->id}/demo-bride.svg";
        Storage::disk($disk)->put($personPath, $this->sampleSvg('Bride Portrait', '#2B1B24', '#F7DF8D', 'Base Photo'));

        $personalPhoto = PersonalPhoto::firstOrCreate(
            ['user_id' => $user->id, 'path' => $personPath],
            [
                'label' => 'Bridal Trial Portrait',
                'disk' => $disk,
                'consent_confirmed' => true,
                'consent_subject_type' => 'self',
                'expires_at' => now()->addDays(30),
            ],
        );

        $sarees = [
            [
                'title' => 'Look 01 — Red Banarasi Silk Saree',
                'shop_name' => 'Shop A • Kashi Zari Emporium',
                'price_inr' => 18500,
                'notes' => 'Pure katan silk with rich gold kadhua zari border.',
                'color' => '#8B1E3F',
                'accent' => '#F7DF8D',
                'pinned' => true,
            ],
            [
                'title' => 'Look 02 — Maroon Bridal Silk Saree',
                'shop_name' => 'Shop B • Vishwanath Silk House',
                'price_inr' => 21000,
                'notes' => 'Deep maroon shade with heavier pallu motifs.',
                'color' => '#5C1124',
                'accent' => '#E5C158',
                'pinned' => true,
            ],
            [
                'title' => 'Look 03 — Emerald Green Banarasi Saree',
                'shop_name' => 'Shop C • Heritage Handlooms',
                'price_inr' => 17200,
                'notes' => 'Contrast mehendi/sangeet alternative.',
                'color' => '#14533D',
                'accent' => '#F2D272',
                'pinned' => false,
            ],
        ];

        $looks = [];
        foreach ($sarees as $idx => $item) {
            $slug = 'demo-saree-'.($idx + 1);
            $productPath = "looks/products/{$user->id}/{$slug}.svg";
            $generatedPath = "looks/generated/{$user->id}/{$slug}-preview.svg";

            Storage::disk($disk)->put($productPath, $this->sampleSvg($item['title'], $item['color'], $item['accent'], $item['shop_name']));
            $tryOn = $aiFactory->tryOn('mock')->generateLook(
                Storage::disk($disk)->path($personPath),
                Storage::disk($disk)->path($productPath),
                ['category' => 'saree', 'title' => $item['title']],
            );
            Storage::disk($disk)->put($generatedPath, $tryOn->imageBytes);

            $looks[] = Look::firstOrCreate(
                ['user_id' => $user->id, 'title' => $item['title']],
                [
                    'personal_photo_id' => $personalPhoto->id,
                    'category' => 'saree',
                    'disk' => $disk,
                    'product_image_path' => $productPath,
                    'generated_image_path' => $generatedPath,
                    'generation_status' => GenerationStatus::Completed,
                    'generation_provider' => $tryOn->provider,
                    'generation_meta' => ['seeded_demo' => true],
                    'shop_name' => $item['shop_name'],
                    'price_inr' => $item['price_inr'],
                    'notes' => $item['notes'],
                    'is_shortlisted' => true,
                    'is_pinned_compare' => $item['pinned'],
                    'expires_at' => now()->addDays(30),
                ],
            );
        }

        if ($user->shareCampaigns()->exists()) {
            $this->seedSampleShowroom();

            return;
        }

        $campaign = ShareCampaign::create([
            'user_id' => $user->id,
            'primary_look_id' => $looks[0]->id,
            'title' => 'Wedding Saree — Look 01 Feedback',
            'sharing_mode' => SharingMode::CustomSharing,
            'invite_token_hash' => hash('sha256', 'demo-wedding-invite-2026'),
            'require_approval' => true,
            'expires_at' => now()->addDays(30),
        ]);

        foreach ($looks as $i => $look) {
            $campaign->looks()->attach($look->id, ['sort_order' => $i]);
        }

        $familyRoom = ShareRoom::create([
            'share_campaign_id' => $campaign->id,
            'room_type' => RoomType::Group,
            'name' => 'Family room',
            'created_by_user_id' => $user->id,
        ]);

        $partnerRoom = ShareRoom::create([
            'share_campaign_id' => $campaign->id,
            'room_type' => RoomType::DirectOneToOne,
            'name' => 'Rahul (Private)',
            'created_by_user_id' => $user->id,
        ]);

        $mummy = $this->makeParticipant($campaign, $familyRoom, 'Sunita Sharma', 'Mummy', 'Mother / Family');
        $papa = $this->makeParticipant($campaign, $familyRoom, 'Rajesh Sharma', 'Papa', 'Father / Family');
        $didi = $this->makeParticipant($campaign, $familyRoom, 'Priya Sharma', 'Didi', 'Sister / Family');
        $anu = $this->makeParticipant($campaign, $familyRoom, 'Ananya Singh', 'Anu', 'Friend / Family');
        $rahul = $this->makeParticipant($campaign, $partnerRoom, 'Rahul Verma', 'Rahul', 'Partner / Private');

        RoomMessage::create([
            'share_campaign_id' => $campaign->id,
            'share_room_id' => $familyRoom->id,
            'sender_type' => 'customer',
            'sender_user_id' => $user->id,
            'look_id' => $looks[0]->id,
            'message_type' => MessageType::Text,
            'body' => 'How does Look 01 (Red Banarasi saree) look on me?',
        ]);

        RoomMessage::create([
            'share_campaign_id' => $campaign->id,
            'share_room_id' => $familyRoom->id,
            'sender_type' => 'guest',
            'sender_participant_id' => $mummy->id,
            'look_id' => $looks[0]->id,
            'message_type' => MessageType::Text,
            'body' => 'The colour and embroidery look beautiful.',
            'vote_value' => 'love',
        ]);

        RoomMessage::create([
            'share_campaign_id' => $campaign->id,
            'share_room_id' => $familyRoom->id,
            'sender_type' => 'guest',
            'sender_participant_id' => $papa->id,
            'look_id' => $looks[0]->id,
            'message_type' => MessageType::Voice,
            'audio_duration_seconds' => 18,
            'transcript' => 'Shaadi ke liye yeh Banarasi saree bilkul suitable lag rahi hai.',
            'translated_text' => 'It is suitable for the wedding.',
            'transcription_status' => 'completed',
        ]);

        RoomMessage::create([
            'share_campaign_id' => $campaign->id,
            'share_room_id' => $familyRoom->id,
            'sender_type' => 'guest',
            'sender_participant_id' => $didi->id,
            'look_id' => $looks[0]->id,
            'message_type' => MessageType::Text,
            'body' => 'I would like to see a darker shade too before deciding.',
        ]);

        RoomMessage::create([
            'share_campaign_id' => $campaign->id,
            'share_room_id' => $familyRoom->id,
            'sender_type' => 'guest',
            'sender_participant_id' => $anu->id,
            'look_id' => $looks[0]->id,
            'message_type' => MessageType::Text,
            'body' => 'This looks lovely! I prefer this one.',
            'vote_value' => 'love',
        ]);

        RoomMessage::create([
            'share_campaign_id' => $campaign->id,
            'share_room_id' => $partnerRoom->id,
            'sender_type' => 'guest',
            'sender_participant_id' => $rahul->id,
            'look_id' => $looks[0]->id,
            'message_type' => MessageType::Text,
            'body' => 'I prefer this over the previous saree — looks great on you!',
            'vote_value' => 'love',
        ]);

        $summaryService->generateForCampaign(
            customer: $user,
            campaign: $campaign,
            scope: SummaryScope::AllOpinions,
            locale: 'en',
        );

        $this->seedSampleShowroom();
    }

    private function seedSampleShowroom(): void
    {
        $owner = User::updateOrCreate(
            ['email' => 'owner@curateai.in'],
            [
                'name' => 'Rajeshwari Devi (Showroom Owner)',
                'password' => Hash::make('password'),
                'preferred_locale' => 'en',
                'default_retention_days' => 30,
                'ai_consent_accepted_at' => now(),
                'tryon_credits' => 100,
            ],
        );

        $salesman = User::updateOrCreate(
            ['email' => 'salesman@curateai.in'],
            [
                'name' => 'Vikram Singh (Floor Salesman)',
                'password' => Hash::make('password'),
                'preferred_locale' => 'en',
                'default_retention_days' => 30,
                'ai_consent_accepted_at' => now(),
                'tryon_credits' => 25,
            ],
        );

        $shop = Shop::firstOrCreate(
            ['slug' => 'kashi-zari'],
            [
                'name' => 'Kashi Zari Emporium',
                'whatsapp_number' => '919876543210',
                'brand_colour' => '#8B1E3F',
                'monthly_limit' => 200,
                'pos_api_key' => 'pos_demo_kashi_zari_2026',
            ],
        );

        if ($shop->credit_balance < 50) {
            $shop->forceFill(['credit_balance' => 50])->save();
        }
        if (! $shop->pos_api_key) {
            $shop->forceFill(['pos_api_key' => 'pos_demo_kashi_zari_2026'])->save();
        }

        DB::table('shop_members')->insertOrIgnore([
            ['shop_id' => $shop->id, 'user_id' => $owner->id, 'role' => 'owner'],
            ['shop_id' => $shop->id, 'user_id' => $salesman->id, 'role' => 'staff'],
        ]);

        $catalogue = [
            // Shangrila Kanchipuram Silk Vol-11 (9 editorial & catalog sarees)
            ['asset' => 'shangrila_A.jpg', 'barcode' => '890100020101', 'code' => 'SHG-11A', 'name' => 'Shangrila Crimson & Gold Zari Kanchipuram Silk Saree', 'category' => 'saree', 'colour' => 'Crimson Red', 'price_inr' => 23500, 'rack' => 'Shelf A-1 · Kanchipuram Wing', 'details' => 'Pure Kanchipuram silk weave in scarlet crimson with antique gold zari border and tassels.'],
            ['asset' => 'shangrila_A_seated.jpg', 'barcode' => '890100020102', 'code' => 'SHG-11A-DRP', 'name' => 'Shangrila Bridal Crimson Zari Pallu Drape', 'category' => 'saree', 'colour' => 'Crimson Red', 'price_inr' => 24800, 'rack' => 'Shelf A-1 · Kanchipuram Wing', 'details' => 'Rich bridal drape edition featuring intricate woven zari brocade pallu.'],
            ['asset' => 'shangrila_B.jpg', 'barcode' => '890100020103', 'code' => 'SHG-11B', 'name' => 'Shangrila Rani Magenta Kanchipuram Silk Saree', 'category' => 'saree', 'colour' => 'Blush Pink', 'price_inr' => 21900, 'rack' => 'Shelf A-2 · Kanchipuram Wing', 'details' => 'Vibrant rani magenta Kanchipuram silk with contrast gold korvai border.'],
            ['asset' => 'shangrila_C.jpg', 'barcode' => '890100020104', 'code' => 'SHG-11C', 'name' => 'Shangrila Seafoam Emerald & Magenta Border Silk Saree', 'category' => 'saree', 'colour' => 'Emerald Green', 'price_inr' => 14600, 'rack' => 'Shelf A-3 · Kanchipuram Wing', 'details' => 'Luminous seafoam emerald silk paired with bold magenta zari pallu.'],
            ['asset' => 'shangrila_D.jpg', 'barcode' => '890100020105', 'code' => 'SHG-11D', 'name' => 'Shangrila Champagne Gold & Rani Kanchipuram Silk Saree', 'category' => 'saree', 'colour' => 'Mustard Gold', 'price_inr' => 26400, 'rack' => 'Shelf A-4 · Kanchipuram Wing', 'details' => 'Champagne tissue silk body accented with traditional rani pink zari border.'],
            ['asset' => 'shangrila_D_closeup.jpg', 'barcode' => '890100020106', 'code' => 'SHG-11D-ZRI', 'name' => 'Shangrila Champagne Tissue Zari Close-Up Edition', 'category' => 'saree', 'colour' => 'Mustard Gold', 'price_inr' => 26900, 'rack' => 'Shelf A-4 · Kanchipuram Wing', 'details' => 'Detailed handwoven champagne gold body with ornate magenta temple pallu.'],
            ['asset' => 'shangrila_E.jpg', 'barcode' => '890100020107', 'code' => 'SHG-11E', 'name' => 'Shangrila Mustard Gold & Emerald Zari Silk Saree', 'category' => 'saree', 'colour' => 'Mustard Gold', 'price_inr' => 19800, 'rack' => 'Shelf A-5 · Kanchipuram Wing', 'details' => 'Festive mustard gold Kanchipuram silk balanced by emerald green zari borders.'],
            ['asset' => 'shangrila_E_closeup.jpg', 'barcode' => '890100020108', 'code' => 'SHG-11E-BRD', 'name' => 'Shangrila Emerald Pallu Gold Silk Showcase', 'category' => 'saree', 'colour' => 'Emerald Green', 'price_inr' => 14200, 'rack' => 'Shelf A-5 · Kanchipuram Wing', 'details' => 'Classic haldi & mehendi weave pairing golden silk with emerald woven pallu.'],
            ['asset' => 'shangrila_F.jpg', 'barcode' => '890100020109', 'code' => 'SHG-11F', 'name' => 'Shangrila Olive Leaf & Crimson Zari Kanchipuram Saree', 'category' => 'saree', 'colour' => 'Maroon', 'price_inr' => 27500, 'rack' => 'Shelf A-6 · Kanchipuram Wing', 'details' => 'Regal olive-leaf body contrasted with deep crimson maroon brocade pallu.'],

            // Deeptex Prints Vol-61 Mother India (29 catalog saree designs: 6101..6130)
            ['asset' => 'deeptex_6101.jpg', 'barcode' => '890100061010', 'code' => 'DPT-6101', 'name' => 'Deeptex 6101 Mustard & Ivory Block-Print Cotton Saree', 'category' => 'saree', 'colour' => 'Mustard Gold', 'price_inr' => 2450, 'rack' => 'Shelf B-1 · Deeptex Cotton Wing', 'details' => 'Mother India Vol-61 soft daily-wear cotton saree with mustard architectural border.'],
            ['asset' => 'deeptex_6102.jpg', 'barcode' => '890100061020', 'code' => 'DPT-6102', 'name' => 'Deeptex 6102 Indigo Blue & Cream Heritage Block Saree', 'category' => 'saree', 'colour' => 'Royal Blue', 'price_inr' => 2450, 'rack' => 'Shelf B-1 · Deeptex Cotton Wing', 'details' => 'Crisp indigo-blue floral block motifs on airy ivory cotton drape.'],
            ['asset' => 'deeptex_6103.jpg', 'barcode' => '890100061030', 'code' => 'DPT-6103', 'name' => 'Deeptex 6103 Charcoal Black Multicolour Wave Saree', 'category' => 'saree', 'colour' => 'Black', 'price_inr' => 2650, 'rack' => 'Shelf B-2 · Deeptex Cotton Wing', 'details' => 'Jet black cotton drape highlighted with jewel-toned swirl wave pallu.'],
            ['asset' => 'deeptex_6104.jpg', 'barcode' => '890100061040', 'code' => 'DPT-6104', 'name' => 'Deeptex 6104 Forest Green Swirling Wave Cotton Saree', 'category' => 'saree', 'colour' => 'Emerald Green', 'price_inr' => 2650, 'rack' => 'Shelf B-2 · Deeptex Cotton Wing', 'details' => 'Deep forest green printed cotton saree with fluid ribbon pattern.'],
            ['asset' => 'deeptex_6105.jpg', 'barcode' => '890100061050', 'code' => 'DPT-6105', 'name' => 'Deeptex 6105 Olive & Sage Botanical Cotton Saree', 'category' => 'saree', 'colour' => 'Emerald Green', 'price_inr' => 2800, 'rack' => 'Shelf B-3 · Deeptex Cotton Wing', 'details' => 'Sage green botanical print contrasted with deep forest borders.'],
            ['asset' => 'deeptex_6106.jpg', 'barcode' => '890100061060', 'code' => 'DPT-6106', 'name' => 'Deeptex 6106 Navy Blue Botanical Cover Edition Saree', 'category' => 'saree', 'colour' => 'Royal Blue', 'price_inr' => 3100, 'rack' => 'Shelf B-3 · Deeptex Cotton Wing', 'details' => 'Signature Vol-61 navy & ivory wildflower botanical cotton saree.'],
            ['asset' => 'deeptex_6107.jpg', 'barcode' => '890100061070', 'code' => 'DPT-6107', 'name' => 'Deeptex 6107 Lemon Yellow & Olive Geometric Saree', 'category' => 'saree', 'colour' => 'Mustard Gold', 'price_inr' => 2950, 'rack' => 'Shelf B-4 · Deeptex Cotton Wing', 'details' => 'Bright daytime yellow geometric lattice with striped olive pallu.'],
            ['asset' => 'deeptex_6108.jpg', 'barcode' => '890100061080', 'code' => 'DPT-6108', 'name' => 'Deeptex 6108 Rose Pink & Peach Ikat Print Saree', 'category' => 'saree', 'colour' => 'Blush Pink', 'price_inr' => 3200, 'rack' => 'Shelf B-4 · Deeptex Cotton Wing', 'details' => 'Fresh rose-pink geometric ikat body paired with coral-striped border.'],
            ['asset' => 'deeptex_6110.jpg', 'barcode' => '890100061100', 'code' => 'DPT-6110', 'name' => 'Deeptex 6110 Ochre Mustard & Maroon Patola Print Saree', 'category' => 'saree', 'colour' => 'Mustard Gold', 'price_inr' => 6400, 'rack' => 'Shelf C-1 · Festive Print Wing', 'details' => 'Festive ochre-mustard cotton-silk saree with red patola-style pallu.'],
            ['asset' => 'deeptex_6111.jpg', 'barcode' => '890100061110', 'code' => 'DPT-6111', 'name' => 'Deeptex 6111 Espresso & Turquoise Mandala Cotton Saree', 'category' => 'saree', 'colour' => 'Teal', 'price_inr' => 3400, 'rack' => 'Shelf C-1 · Festive Print Wing', 'details' => 'Rich dark brown base illuminated by bold turquoise mandala medallions.'],
            ['asset' => 'deeptex_6112.jpg', 'barcode' => '890100061120', 'code' => 'DPT-6112', 'name' => 'Deeptex 6112 Deep Wine Plum & Gold Mandala Saree', 'category' => 'saree', 'colour' => 'Purple', 'price_inr' => 6800, 'rack' => 'Shelf C-2 · Festive Print Wing', 'details' => 'Wine-plum festive drape stamped with antique-gold mandala motifs.'],
            ['asset' => 'deeptex_6113.jpg', 'barcode' => '890100061130', 'code' => 'DPT-6113', 'name' => 'Deeptex 6113 Slate Teal & Coral Floral Saree', 'category' => 'saree', 'colour' => 'Teal', 'price_inr' => 3600, 'rack' => 'Shelf C-2 · Festive Print Wing', 'details' => 'Slate-teal floral canopy paired with warm bronze-coral woven pallu.'],
            ['asset' => 'deeptex_6114.jpg', 'barcode' => '890100061140', 'code' => 'DPT-6114', 'name' => 'Deeptex 6114 Olive & Sunlit Gold Floral Border Saree', 'category' => 'saree', 'colour' => 'Emerald Green', 'price_inr' => 3450, 'rack' => 'Shelf C-3 · Festive Print Wing', 'details' => 'Olive green floral motifs framed by bright yellow-green patterned borders.'],
            ['asset' => 'deeptex_6115.jpg', 'barcode' => '890100061150', 'code' => 'DPT-6115', 'name' => 'Deeptex 6115 Sage Mint & Lilac Geometric Print Saree', 'category' => 'saree', 'colour' => 'Purple', 'price_inr' => 2900, 'rack' => 'Shelf C-3 · Festive Print Wing', 'details' => 'Mint grey base punctuated with lilac and lime modern triangle tiles.'],
            ['asset' => 'deeptex_6116.jpg', 'barcode' => '890100061160', 'code' => 'DPT-6116', 'name' => 'Deeptex 6116 Pastel Blush & Sky Mosaic Print Saree', 'category' => 'saree', 'colour' => 'Blush Pink', 'price_inr' => 2900, 'rack' => 'Shelf C-4 · Festive Print Wing', 'details' => 'Soft pastel mosaic cotton saree for comfortable summer wear.'],
            ['asset' => 'deeptex_6117.jpg', 'barcode' => '890100061170', 'code' => 'DPT-6117', 'name' => 'Deeptex 6117 Deep Maroon & Ivory Batik Floral Saree', 'category' => 'saree', 'colour' => 'Maroon', 'price_inr' => 3550, 'rack' => 'Shelf C-4 · Festive Print Wing', 'details' => 'Chocolate-maroon cotton batik print with cream floral border panels.'],
            ['asset' => 'deeptex_6118.jpg', 'barcode' => '890100061180', 'code' => 'DPT-6118', 'name' => 'Deeptex 6118 Navy & Ice Blue Batik Floral Saree', 'category' => 'saree', 'colour' => 'Royal Blue', 'price_inr' => 3550, 'rack' => 'Shelf D-1 · Deeptex Print Wing', 'details' => 'Midnight navy batik flower print with crisp ice-blue pleated contrast.'],
            ['asset' => 'deeptex_6119.jpg', 'barcode' => '890100061190', 'code' => 'DPT-6119', 'name' => 'Deeptex 6119 Purple & Forest Green Lily Garden Saree', 'category' => 'saree', 'colour' => 'Purple', 'price_inr' => 3800, 'rack' => 'Shelf D-1 · Deeptex Print Wing', 'details' => 'Violet-topped lily garden print finished with emerald piping.'],
            ['asset' => 'deeptex_6120.jpg', 'barcode' => '890100061200', 'code' => 'DPT-6120', 'name' => 'Deeptex 6120 Ivory Cream & Ochre Blossom Saree', 'category' => 'saree', 'colour' => 'Ivory', 'price_inr' => 3900, 'rack' => 'Shelf D-2 · Deeptex Print Wing', 'details' => 'Cream shaded cotton drape with warm ochre shoulder gradient and blossoms.'],
            ['asset' => 'deeptex_6121.jpg', 'barcode' => '890100061210', 'code' => 'DPT-6121', 'name' => 'Deeptex 6121 Turquoise Teal & Sand Diamond Saree', 'category' => 'saree', 'colour' => 'Teal', 'price_inr' => 3150, 'rack' => 'Shelf D-2 · Deeptex Print Wing', 'details' => 'Sea-teal geometric border print with sand-beige fine chevron body.'],
            ['asset' => 'deeptex_6122.jpg', 'barcode' => '890100061220', 'code' => 'DPT-6122', 'name' => 'Deeptex 6122 Mustard Gold & Taupe Triangle Saree', 'category' => 'saree', 'colour' => 'Mustard Gold', 'price_inr' => 3150, 'rack' => 'Shelf D-3 · Deeptex Print Wing', 'details' => 'Warm taupe base paired with bold mustard-gold architectural border.'],
            ['asset' => 'deeptex_6123.jpg', 'barcode' => '890100061230', 'code' => 'DPT-6123', 'name' => 'Deeptex 6123 Mist Grey & Turquoise Blossom Saree', 'category' => 'saree', 'colour' => 'Ivory', 'price_inr' => 3300, 'rack' => 'Shelf D-3 · Deeptex Print Wing', 'details' => 'Soft mist-grey floral drape accented by mocha and turquoise borders.'],
            ['asset' => 'deeptex_6124.jpg', 'barcode' => '890100061240', 'code' => 'DPT-6124', 'name' => 'Deeptex 6124 Peach Coral & Crimson Rose Saree', 'category' => 'saree', 'colour' => 'Crimson Red', 'price_inr' => 3750, 'rack' => 'Shelf D-4 · Deeptex Print Wing', 'details' => 'Coral-peach ombré body with crimson botanical sprays and striped border.'],
            ['asset' => 'deeptex_6125.jpg', 'barcode' => '890100061250', 'code' => 'DPT-6125', 'name' => 'Deeptex 6125 Deep Emerald Vibrant Floral Saree', 'category' => 'saree', 'colour' => 'Emerald Green', 'price_inr' => 3950, 'rack' => 'Shelf D-4 · Deeptex Print Wing', 'details' => 'Rich dark-emerald base blooming with coral, lilac, and ivory florals.'],
            ['asset' => 'deeptex_6126.jpg', 'barcode' => '890100061260', 'code' => 'DPT-6126', 'name' => 'Deeptex 6126 Midnight Navy Multicolour Floral Saree', 'category' => 'saree', 'colour' => 'Royal Blue', 'price_inr' => 6200, 'rack' => 'Shelf E-1 · Deeptex Signature Wing', 'details' => 'Signature midnight navy cotton-silk edition with colourful meadow blossoms.'],
            ['asset' => 'deeptex_6127.jpg', 'barcode' => '890100061270', 'code' => 'DPT-6127', 'name' => 'Deeptex 6127 Ochre Mustard & Plum Batik Border Saree', 'category' => 'saree', 'colour' => 'Mustard Gold', 'price_inr' => 4100, 'rack' => 'Shelf E-1 · Deeptex Signature Wing', 'details' => 'Golden ochre batik weave with vivid plum and lime horizontal borders.'],
            ['asset' => 'deeptex_6128.jpg', 'barcode' => '890100061280', 'code' => 'DPT-6128', 'name' => 'Deeptex 6128 Deep Maroon Festive Stripe Pallu Saree', 'category' => 'saree', 'colour' => 'Maroon', 'price_inr' => 7200, 'rack' => 'Shelf E-2 · Deeptex Signature Wing', 'details' => 'Deep festive maroon cotton-silk print finished with cream-black ethnic pallu.'],
            ['asset' => 'deeptex_6129.jpg', 'barcode' => '890100061290', 'code' => 'DPT-6129', 'name' => 'Deeptex 6129 Rust Copper & Forest Green Check Saree', 'category' => 'saree', 'colour' => 'Emerald Green', 'price_inr' => 4350, 'rack' => 'Shelf E-2 · Deeptex Signature Wing', 'details' => 'Warm rust-copper checks edged with crisp forest green woven border.'],
            ['asset' => 'deeptex_6130.jpg', 'barcode' => '890100061300', 'code' => 'DPT-6130', 'name' => 'Deeptex 6130 Olive & Maroon Medallion Check Saree', 'category' => 'saree', 'colour' => 'Maroon', 'price_inr' => 4400, 'rack' => 'Shelf E-3 · Deeptex Signature Wing', 'details' => 'Earth-toned olive checks balanced by maroon and cream paisley medallions.'],
        ];

        // Remove stale demo products that were replaced by the 2 catalog PDFs
        $activeCodes = array_merge(array_column($catalogue, 'code'), ['KSH-126', 'KSH-127']);
        $staleProducts = Product::where('shop_id', $shop->id)
            ->whereNotIn('code', $activeCodes)
            ->get();
        foreach ($staleProducts as $stale) {
            if ($stale->photo_path) {
                Storage::disk('local')->delete($stale->photo_path);
            }
            $stale->delete();
        }

        $productsByCode = [];
        foreach ($catalogue as $row) {
            $path = "catalogues/{$shop->id}/{$row['code']}.jpg";
            $assetPath = database_path('seeders/assets/products/' . $row['asset']);
            if (is_file($assetPath)) {
                Storage::disk('local')->put($path, file_get_contents($assetPath));
            } elseif (! Storage::disk('local')->exists($path)) {
                Storage::disk('local')->put($path, $this->samplePng('#8B1E3F', '#F7DF8D'));
            }

            $existing = Product::where('shop_id', $shop->id)->where('code', $row['code'])->first();
            if ($existing) {
                $existing->update([
                    'barcode' => $row['barcode'],
                    'name' => $row['name'],
                    'category' => $row['category'],
                    'colour' => $row['colour'],
                    'details' => $row['details'],
                    'rack' => $row['rack'],
                    'price_inr' => $row['price_inr'],
                    'photo_path' => $path,
                    'photo_source' => 'owner',
                ]);
                $productsByCode[$row['code']] = $existing->fresh();
            } else {
                $productsByCode[$row['code']] = Product::create([
                    'shop_id' => $shop->id,
                    'code' => $row['code'],
                    'barcode' => $row['barcode'],
                    'name' => $row['name'],
                    'category' => $row['category'],
                    'colour' => $row['colour'],
                    'details' => $row['details'],
                    'rack' => $row['rack'],
                    'price_inr' => $row['price_inr'],
                    'photo_path' => $path,
                    'photo_source' => 'owner',
                    'available' => true,
                ]);
            }
        }

        // Ensure PHP-FPM (www-data) can read seeded catalogue assets even when artisan seed runs as root.
        $catalogueRoot = storage_path('app/private/catalogues');
        if (is_dir($catalogueRoot)) {
            @chmod($catalogueRoot, 0755);
            @chmod("{$catalogueRoot}/{$shop->id}", 0755);
            if (function_exists('posix_geteuid') && posix_geteuid() === 0) {
                @chown($catalogueRoot, 'www-data');
                @chown("{$catalogueRoot}/{$shop->id}", 'www-data');
                foreach (glob("{$catalogueRoot}/{$shop->id}/*") ?: [] as $file) {
                    @chown($file, 'www-data');
                    @chmod($file, 0644);
                }
            }
        }

        // Sample POS-synced items WITHOUT shop photos yet (to test Snap Photo + Product ID fallback)
        $posOnlyItems = [
            ['barcode' => '890100010126', 'code' => 'KSH-126', 'name' => 'POS Bandhej Crimson Festive Saree', 'category' => 'saree', 'colour' => 'Crimson Red', 'price_inr' => 13400, 'rack' => 'Shelf F-1 · POS Rack', 'details' => 'Synced from billing software (no studio photo yet).'],
            ['barcode' => '890100010127', 'code' => 'KSH-127', 'name' => 'POS Royal Blue Zari Kurti Set', 'category' => 'kurti', 'colour' => 'Royal Blue', 'price_inr' => 5200, 'rack' => 'Shelf F-2 · POS Rack', 'details' => 'Synced from billing software (no studio photo yet).'],
        ];

        foreach ($posOnlyItems as $row) {
            Product::firstOrCreate(
                ['shop_id' => $shop->id, 'code' => $row['code']],
                [
                    'barcode' => $row['barcode'],
                    'name' => $row['name'],
                    'category' => $row['category'],
                    'colour' => $row['colour'],
                    'details' => $row['details'],
                    'rack' => $row['rack'],
                    'price_inr' => $row['price_inr'],
                    'photo_path' => null,
                    'photo_source' => 'none',
                    'available' => true,
                ],
            );
        }

        $demoVisits = [
            [
                'code' => 'CUST-1042',
                'name' => 'Meera Kapoor',
                'phone' => '+919876501122',
                'budget_min' => 15000,
                'budget_max' => 25000,
                'colour' => 'Crimson Red',
                'category' => 'saree',
                'days_ago' => 0,
                'cart' => ['SHG-11A' => 'ready', 'SHG-11A-DRP' => 'fetching'],
                'likes' => ['SHG-11A', 'SHG-11E'],
                'messages' => [
                    ['sender' => 'customer', 'body' => 'Looking for crimson Kanchipuram sarees under ₹25,000.', 'product' => 'SHG-11A'],
                    ['sender' => 'salesman', 'body' => 'Bringing SHG-11A and SHG-11A-DRP from Shelf A-1 (Kanchipuram Wing) to Counter 2!', 'product' => 'SHG-11A-DRP'],
                ],
            ],
            [
                'code' => 'CUST-2087',
                'name' => 'Rhea Verma',
                'phone' => '+919820412233',
                'budget_min' => 25000,
                'budget_max' => null,
                'colour' => 'Maroon',
                'category' => 'saree',
                'days_ago' => 1,
                'cart' => ['SHG-11F' => 'pending'],
                'likes' => ['SHG-11F', 'SHG-11D'],
                'messages' => [
                    ['sender' => 'customer', 'body' => 'Can I see the Olive Leaf & Crimson Kanchipuram saree (SHG-11F) in the bridal lounge?', 'product' => 'SHG-11F'],
                ],
            ],
            [
                'code' => 'CUST-3195',
                'name' => 'Priya Nair',
                'phone' => '+919911223344',
                'budget_min' => 6000,
                'budget_max' => 15000,
                'colour' => 'Emerald Green',
                'category' => 'saree',
                'days_ago' => 2,
                'cart' => ['SHG-11C' => 'sold'],
                'likes' => ['SHG-11C', 'DPT-6128'],
                'messages' => [
                    ['sender' => 'customer', 'body' => 'Loved the Seafoam Emerald & Magenta Border Kanchipuram saree!', 'product' => 'SHG-11C'],
                ],
            ],
        ];

        foreach ($demoVisits as $vData) {
            $visit = ShopCustomerVisit::firstOrCreate(
                ['shop_id' => $shop->id, 'customer_code' => $vData['code']],
                [
                    'phone' => $vData['phone'],
                    'name' => $vData['name'],
                    'verified_at' => now()->subDays($vData['days_ago']),
                    'budget_min' => $vData['budget_min'],
                    'budget_max' => $vData['budget_max'],
                    'preferred_colour' => $vData['colour'],
                    'preferred_category' => $vData['category'],
                    'status' => 'browsing',
                    'last_active_at' => now()->subHours($vData['days_ago'] * 6),
                ],
            );

            foreach ($vData['likes'] as $likedCode) {
                $product = $productsByCode[$likedCode] ?? null;
                if (! $product) {
                    continue;
                }
                ShopCustomerItem::firstOrCreate(
                    ['shop_customer_visit_id' => $visit->id, 'product_id' => $product->id],
                    ['liked' => true, 'in_cart' => isset($vData['cart'][$likedCode]), 'salesman_status' => $vData['cart'][$likedCode] ?? 'pending'],
                );
            }

            foreach ($vData['cart'] as $cartCode => $status) {
                $product = $productsByCode[$cartCode] ?? null;
                if (! $product) {
                    continue;
                }
                $item = ShopCustomerItem::firstOrCreate(
                    ['shop_customer_visit_id' => $visit->id, 'product_id' => $product->id],
                    ['in_cart' => true, 'salesman_status' => $status],
                );
                if (! $item->in_cart) {
                    $item->update(['in_cart' => true, 'salesman_status' => $status]);
                }
            }

            $hasStaleCodeMessage = $visit->messages()->where('body', 'like', '%KSH-10%')->exists();
            if ($visit->messages()->count() === 0 || $hasStaleCodeMessage) {
                if ($hasStaleCodeMessage) {
                    $visit->messages()->delete();
                }
                foreach ($vData['messages'] as $msg) {
                    $p = isset($msg['product']) ? ($productsByCode[$msg['product']] ?? null) : null;
                    ShopFloorMessage::create([
                        'shop_id' => $shop->id,
                        'shop_customer_visit_id' => $visit->id,
                        'sender_type' => $msg['sender'],
                        'sender_user_id' => $msg['sender'] === 'salesman' ? $salesman->id : null,
                        'product_id' => $p?->id,
                        'body' => $msg['body'],
                    ]);
                }
            }
        }

        $soldProduct = $productsByCode['SHG-11C'] ?? null;
        if ($soldProduct && $soldProduct->enquiries()->count() === 0) {
            ShopEnquiry::create([
                'product_id' => $soldProduct->id,
                'request_key' => (string) Str::uuid(),
                'name' => 'Priya Nair',
                'contact' => '+919911223344',
                'status' => 'sold',
                'handled_by' => $salesman->id,
                'confirmed_at' => now()->subDays(2),
                'sold_at' => now()->subDays(2),
            ]);
        }
    }

    private function samplePng(string $hexBg, string $hexAccent): string
    {
        if (! function_exists('imagecreatetruecolor')) {
            return base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=');
        }

        $img = imagecreatetruecolor(420, 540);
        [$r, $g, $b] = sscanf($hexBg, '#%02x%02x%02x') ?: [139, 30, 63];
        [$ar, $ag, $ab] = sscanf($hexAccent, '#%02x%02x%02x') ?: [247, 223, 141];

        $bgColor = imagecolorallocate($img, $r, $g, $b);
        $accentColor = imagecolorallocate($img, $ar, $ag, $ab);
        imagefill($img, 0, 0, $bgColor);
        imagerectangle($img, 24, 24, 396, 516, $accentColor);
        imagefilledellipse($img, 210, 230, 140, 140, $accentColor);

        ob_start();
        imagepng($img);
        $bytes = (string) ob_get_clean();
        imagedestroy($img);

        return $bytes;
    }

    private function makeParticipant(
        ShareCampaign $campaign,
        ShareRoom $room,
        string $declaredName,
        string $nickname,
        string $relationship,
    ): ShareParticipant {
        return ShareParticipant::create([
            'share_campaign_id' => $campaign->id,
            'share_room_id' => $room->id,
            'self_declared_name' => $declaredName,
            'customer_nickname' => $nickname,
            'customer_relationship' => $relationship,
            'approval_status' => ApprovalStatus::Approved,
            'session_token_hash' => hash('sha256', Str::random(32)),
            'last_seen_at' => now(),
        ]);
    }

    private function sampleSvg(string $title, string $bg, string $accent, string $subtitle): string
    {
        $t = htmlspecialchars($title, ENT_XML1, 'UTF-8');
        $s = htmlspecialchars($subtitle, ENT_XML1, 'UTF-8');

        return <<<SVG
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="750" viewBox="0 0 600 750">
  <rect width="600" height="750" fill="{$bg}"/>
  <rect x="28" y="28" width="544" height="694" rx="28" fill="none" stroke="{$accent}" stroke-width="3" stroke-opacity="0.5"/>
  <circle cx="300" cy="290" r="110" fill="{$accent}" fill-opacity="0.16"/>
  <text x="300" y="300" text-anchor="middle" fill="{$accent}" font-family="Georgia, serif" font-size="30" font-weight="bold">CURATE AI</text>
  <text x="300" y="470" text-anchor="middle" fill="#FFFFFF" font-family="Inter, sans-serif" font-size="22" font-weight="bold">{$t}</text>
  <text x="300" y="510" text-anchor="middle" fill="{$accent}" font-family="Inter, sans-serif" font-size="16">{$s}</text>
</svg>
SVG;
    }
}
