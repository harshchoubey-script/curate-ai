<?php

namespace App\Support;

class ShowroomGarmentCatalog
{
    public const AUDIENCES = ['female', 'male', 'teenage', 'kids'];

    /**
     * Complete North Indian / Banaras showroom garment taxonomy mapping each audience
     * and garment type to either:
     * - 'complex_single_item': 3 photos of the SAME garment (different sides / components)
     * - 'multi_item_compare': 1 photo per garment, try 1 to 3 DIFFERENT items & compare
     *
     * @return array<int, array{
     *     key: string,
     *     label: string,
     *     audiences: array<int, string>,
     *     category: string,
     *     capture_mode: 'complex_single_item'|'multi_item_compare',
     *     photo_slots: array<int, string>,
     *     max_compare_items: int,
     *     pairable: bool,
     *     pairing_prompt_hint: string
     * }>
     */
    public static function all(): array
    {
        return [
            // --- FEMALE ---
            [
                'key' => 'saree_banarasi',
                'label' => 'Banarasi / Silk Saree (3 Views: Drape + Pallu + Blouse Piece)',
                'audiences' => ['female'],
                'category' => 'saree',
                'capture_mode' => 'complex_single_item',
                'photo_slots' => [
                    '1. Saree Front Body & Border',
                    '2. Blouse Piece Fabric / Design',
                    '3. Pallu / Aanchal Full Zari View',
                ],
                'max_compare_items' => 1,
                'pairable' => true,
                'pairing_prompt_hint' => 'Contrast stitched blouse style, petticoat drape, temple/kundan jewellery & clutch',
            ],
            [
                'key' => 'bridal_lehenga',
                'label' => 'Bridal / Festive Lehenga-Choli (3 Views: Skirt + Blouse + Dupatta)',
                'audiences' => ['female', 'teenage'],
                'category' => 'bridal_lehenga',
                'capture_mode' => 'complex_single_item',
                'photo_slots' => [
                    '1. Lehenga Skirt Flare & Embroidery',
                    '2. Choli / Blouse Piece',
                    '3. Dupatta Border & Drape',
                ],
                'max_compare_items' => 1,
                'pairable' => true,
                'pairing_prompt_hint' => 'Second contrast odhni/dupatta, bridal kaleere/choker, potli bag & juttis',
            ],
            [
                'key' => 'three_piece_salwar_sharara',
                'label' => '3-Piece Salwar / Sharara / Anarkali Suit (3 Views of Same Set)',
                'audiences' => ['female', 'teenage'],
                'category' => 'salwar_suit',
                'capture_mode' => 'complex_single_item',
                'photo_slots' => [
                    '1. Kameez / Anarkali Front',
                    '2. Sharara / Palazzo / Salwar Bottom',
                    '3. Banarasi / Organza Dupatta',
                ],
                'max_compare_items' => 1,
                'pairable' => true,
                'pairing_prompt_hint' => 'Chandbali earrings, embroidered juttis, and matching parandi/bangles',
            ],
            [
                'key' => 'kurti',
                'label' => 'Kurti / Short Tunic (Compare 1–3 Different Kurtis)',
                'audiences' => ['female', 'teenage'],
                'category' => 'kurti',
                'capture_mode' => 'multi_item_compare',
                'photo_slots' => ['Front Full Photo'],
                'max_compare_items' => 3,
                'pairable' => true,
                'pairing_prompt_hint' => 'Matching palazzo/cigarette pant/leggings, contrast dupatta, jhumkas & kolhapuri juttis',
            ],
            [
                'key' => 'one_piece_suit_dress',
                'label' => '1-Piece Suit / Gown / Dress (Compare 1–3 Different Pieces)',
                'audiences' => ['female', 'teenage'],
                'category' => 'western',
                'capture_mode' => 'multi_item_compare',
                'photo_slots' => ['Full Front Photo'],
                'max_compare_items' => 3,
                'pairable' => true,
                'pairing_prompt_hint' => 'Statement belt, shrug/stole, heels & minimal evening bag',
            ],

            // --- MALE ---
            [
                'key' => 'mens_three_piece_suit',
                'label' => '3-Piece Suit (3 Views: Waistcoat/Vest + Blazer Front + Full Look)',
                'audiences' => ['male', 'teenage'],
                'category' => 'western',
                'capture_mode' => 'complex_single_item',
                'photo_slots' => [
                    '1. Inner Waistcoat / Vest & Shirt View',
                    '2. Full Blazer & 3-Piece Front Look',
                    '3. Trouser & Lapel / Fabric Texture',
                ],
                'max_compare_items' => 1,
                'pairable' => true,
                'pairing_prompt_hint' => 'Crisp dress shirt shade, silk tie/bowtie, pocket square & Oxford shoes',
            ],
            [
                'key' => 'mens_sherwani_set',
                'label' => 'Sherwani / Bandhgala Jodhpuri Set (3 Views of Same Set)',
                'audiences' => ['male'],
                'category' => 'other',
                'capture_mode' => 'complex_single_item',
                'photo_slots' => [
                    '1. Sherwani Front & Zari Collar',
                    '2. Dupatta / Shawl & Brooch Detail',
                    '3. Churidar / Dhoti / Peshawari Bottom',
                ],
                'max_compare_items' => 1,
                'pairable' => true,
                'pairing_prompt_hint' => 'Banarasi safa/pagdi, pearl mala, velvet mojaris & silk stole',
            ],
            [
                'key' => 'mens_sadri_kurta_set',
                'label' => 'Banarasi Sadri / Nehru Jacket + Kurta Set (3 Views of Same Set)',
                'audiences' => ['male', 'teenage'],
                'category' => 'other',
                'capture_mode' => 'complex_single_item',
                'photo_slots' => [
                    '1. Base Kurta View',
                    '2. Banarasi Sadri / Modi Jacket',
                    '3. Combined Full Outfit View',
                ],
                'max_compare_items' => 1,
                'pairable' => true,
                'pairing_prompt_hint' => 'Aligarhi pajama/churidar, pocket square & tan leather juttis',
            ],
            [
                'key' => 'tshirt',
                'label' => 'T-Shirt / Polo (Compare 1–3 Different T-Shirts)',
                'audiences' => ['male', 'female', 'teenage', 'kids'],
                'category' => 'western',
                'capture_mode' => 'multi_item_compare',
                'photo_slots' => ['Front Photo'],
                'max_compare_items' => 3,
                'pairable' => true,
                'pairing_prompt_hint' => 'Denim/chinos fit, overshirt/jacket layer & sneakers',
            ],
            [
                'key' => 'casual_formal_shirt',
                'label' => 'Shirt / Casual Top (Compare 1–3 Different Shirts)',
                'audiences' => ['male', 'female', 'teenage', 'kids'],
                'category' => 'western',
                'capture_mode' => 'multi_item_compare',
                'photo_slots' => ['Front Photo'],
                'max_compare_items' => 3,
                'pairable' => true,
                'pairing_prompt_hint' => 'Tailored trousers/chinos, belt & loafers',
            ],
            [
                'key' => 'mens_single_kurta',
                'label' => 'Single Kurta — Silk / Chikankari / Cotton (Compare 1–3 Kurtas)',
                'audiences' => ['male', 'teenage', 'kids'],
                'category' => 'other',
                'capture_mode' => 'multi_item_compare',
                'photo_slots' => ['Front Kurta Photo'],
                'max_compare_items' => 3,
                'pairable' => true,
                'pairing_prompt_hint' => 'Matching white churidar/jeans, Banarasi Sadri jacket & kolhapuri sandals',
            ],

            // --- KIDS ---
            [
                'key' => 'kids_festive_lehenga_sherwani',
                'label' => 'Kids Festive Lehenga / Sherwani / 3-Piece Suit (3 Views of Same Set)',
                'audiences' => ['kids'],
                'category' => 'bridal_lehenga',
                'capture_mode' => 'complex_single_item',
                'photo_slots' => [
                    '1. Top / Vest / Choli View',
                    '2. Full Set Front View',
                    '3. Skirt / Bottom / Dupatta Detail',
                ],
                'max_compare_items' => 1,
                'pairable' => true,
                'pairing_prompt_hint' => 'Comfortable soft juttis, matching hairband/safa & light festive layering',
            ],
            [
                'key' => 'kids_one_piece_frock',
                'label' => 'Kids 1-Piece Frock / Party Dress / Co-ord (Compare 1–3 Items)',
                'audiences' => ['kids'],
                'category' => 'western',
                'capture_mode' => 'multi_item_compare',
                'photo_slots' => ['Full Front Photo'],
                'max_compare_items' => 3,
                'pairable' => true,
                'pairing_prompt_hint' => 'Matching cardigan, comfortable party shoes & hair accessories',
            ],
        ];
    }

    /**
     * Resolve metadata for either a predefined key or a custom user-typed garment label.
     *
     * @return array{
     *     key: string,
     *     label: string,
     *     category: string,
     *     capture_mode: 'complex_single_item'|'multi_item_compare',
     *     photo_slots: array<int, string>,
     *     max_compare_items: int,
     *     pairable: bool,
     *     pairing_prompt_hint: string
     * }
     */
    public static function resolve(string $keyOrCustomLabel): array
    {
        $needle = strtolower(trim($keyOrCustomLabel));
        foreach (self::all() as $entry) {
            if ($entry['key'] === $needle || strtolower($entry['label']) === $needle) {
                return $entry;
            }
        }

        $isComplex = (bool) preg_match('/saree|sari|lehenga|lehnga|langha|3[\s-]*piece|three[\s-]*piece|sherwani|sharara|gharara|anarkali|jodhpuri|sadri/i', $keyOrCustomLabel);

        $category = match (true) {
            (bool) preg_match('/saree|sari/i', $keyOrCustomLabel) => 'saree',
            (bool) preg_match('/lehenga|lehnga|langha/i', $keyOrCustomLabel) => 'bridal_lehenga',
            (bool) preg_match('/salwar|sharara|anarkali/i', $keyOrCustomLabel) => 'salwar_suit',
            (bool) preg_match('/kurti|tunic/i', $keyOrCustomLabel) => 'kurti',
            (bool) preg_match('/shirt|t-shirt|tshirt|suit|dress|frock|gown|jean/i', $keyOrCustomLabel) => 'western',
            default => 'other',
        };

        return [
            'key' => $needle !== '' ? substr((string) preg_replace('/[^a-z0-9_]+/', '_', $needle), 0, 56) : 'custom_outfit',
            'label' => trim($keyOrCustomLabel) !== '' ? trim($keyOrCustomLabel) : 'Custom Showroom Outfit',
            'category' => $category,
            'capture_mode' => $isComplex ? 'complex_single_item' : 'multi_item_compare',
            'photo_slots' => $isComplex
                ? ['1. Main Front View', '2. Inner / Blouse / Vest Piece', '3. Full Drape / Back / Border Detail']
                : ['Front Garment Photo'],
            'max_compare_items' => $isComplex ? 1 : 3,
            'pairable' => true,
            'pairing_prompt_hint' => 'Complementary bottomwear, layering, footwear & North Indian festive accessories',
        ];
    }
}
