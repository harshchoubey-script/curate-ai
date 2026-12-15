import {
    Camera,
    CheckCircle2,
    Clock,
    Layers,
    Lock,
    QrCode,
    ScanBarcode,
    ShoppingBag,
    Sparkles,
    Users,
    Wand2,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import BarcodeScannerModal from '@/components/BarcodeScannerModal';
import CameraCaptureModal, { type CameraTarget } from '@/components/CameraCaptureModal';
import CircleShareActions, { type SharedRoomSummary } from '@/components/CircleShareActions';
import type { CircleStatePayload, SessionPreviewOption } from '@/components/ShowroomChatDock';
import TryOnComparisonPanel, { ZoomableImageFrame } from '@/components/TryOnComparisonPanel';
import UpiPaymentModal from '@/components/UpiPaymentModal';
import {
    displayPrice,
    isShopFeatureEnabled,
    shopRequest,
    type Preview,
    type ShopBrand,
    type StockItem,
} from '@/lib/showroom';

export type AudienceKey = 'kids' | 'teenage' | 'female' | 'male';

export interface GarmentCatalogEntry {
    key: string;
    label: string;
    audiences: AudienceKey[];
    category: string;
    capture_mode: 'complex_single_item' | 'multi_item_compare';
    photo_slots: string[];
    max_compare_items: number;
    pairable: boolean;
    pairing_prompt_hint: string;
}

interface PairingResponse {
    headline: string;
    pairings: Array<{ slot: string; suggestion: string; why: string }>;
    in_stock_matches: Array<{
        code: string;
        name: string;
        colour: string | null;
        rack: string | null;
        price_inr: number;
        photo_url: string;
        url: string;
    }>;
}

interface GeneratedBatchItem {
    product: StockItem;
    preview: Preview;
    angle_count: number;
}

interface SmartShowroomWizardProps {
    shop: ShopBrand;
    garmentCatalog: GarmentCatalogEntry[];
    catalogueProducts: StockItem[];
    isVerified: boolean;
    hasSessionSelfie?: boolean;
    sessionSelfieUrl?: string | null;
    circleState?: CircleStatePayload | null;
    preferredAudience?: AudienceKey;
    onAudienceChange?: (next: AudienceKey) => void;
    onCircleUpdated?: (next: CircleStatePayload, roomType: 'group' | 'direct') => void;
    onOpenChat?: (roomType: 'group' | 'direct') => void;
    onSessionPreviewsAdded?: (items: SessionPreviewOption[]) => void;
    onToggleCart?: (code: string) => Promise<void> | void;
    onVisitUpdated?: (visit: unknown) => void;
    onRequireOtp?: () => void;
}

const AUDIENCE_CARDS: Array<{ key: AudienceKey; label: string; sub: string }> = [
    { key: 'kids', label: 'Kids', sub: 'Festive & daily kids wear' },
    { key: 'teenage', label: 'Teenage', sub: 'Fusion, ethnic & casual' },
    { key: 'female', label: 'Female', sub: 'Saree, Lehenga, Kurti & Suits' },
    { key: 'male', label: 'Male', sub: '3-Piece Suit, Sherwani, Kurta & Tees' },
];

export default function SmartShowroomWizard({
    shop,
    garmentCatalog,
    catalogueProducts,
    isVerified,
    hasSessionSelfie = false,
    sessionSelfieUrl = null,
    circleState = null,
    preferredAudience,
    onAudienceChange,
    onCircleUpdated,
    onOpenChat,
    onSessionPreviewsAdded,
    onToggleCart,
    onVisitUpdated,
    onRequireOtp,
}: SmartShowroomWizardProps) {
    // Step 1: Code Scan / Lookup
    const [scannedCode, setScannedCode] = useState('');
    const [scannedProduct, setScannedProduct] = useState<StockItem | null>(null);
    const [scanNote, setScanNote] = useState('');
    const [scannerOpen, setScannerOpen] = useState(false);
    const [scannerTargetSlot, setScannerTargetSlot] = useState<'main' | 0 | 1 | 2>('main');

    // Step 2: Audience
    const [audience, setAudience] = useState<AudienceKey>(preferredAudience ?? 'female');

    useEffect(() => {
        if (preferredAudience && preferredAudience !== audience) {
            setAudience(preferredAudience);
        }
    }, [preferredAudience]);

    // Step 3: Dropdown or Custom Type Garment + Smart Capture Mode
    const matchingGarments = garmentCatalog.filter((g) => g.audiences.includes(audience));
    const [selectedKey, setSelectedKey] = useState<string>(matchingGarments[0]?.key ?? 'saree_banarasi');
    const [customGarmentText, setCustomGarmentText] = useState('');
    const [customModeOverride, setCustomModeOverride] = useState<'auto' | 'complex_single_item' | 'multi_item_compare'>(
        'auto',
    );

    // Complex single-item 3 angle slots
    const [complexItemName, setComplexItemName] = useState('');
    const [angleFiles, setAngleFiles] = useState<Array<File | null>>([null, null, null]);
    const [anglePreviews, setAnglePreviews] = useState<Array<string | null>>([null, null, null]);

    // Multi-item compare (1 to 3 different products)
    const [compareCount, setCompareCount] = useState<1 | 2 | 3>(2);
    const [compareCodes, setCompareCodes] = useState<string[]>(['', '', '']);
    const [compareNames, setCompareNames] = useState<string[]>(['', '', '']);
    const [compareFiles, setCompareFiles] = useState<Array<File | null>>([null, null, null]);
    const [comparePreviews, setComparePreviews] = useState<Array<string | null>>([null, null, null]);

    // Shopper selfie
    const [useSavedSelfie, setUseSavedSelfie] = useState<boolean>(hasSessionSelfie);
    const [selfieFile, setSelfieFile] = useState<File | null>(null);
    const [selfiePreview, setSelfiePreview] = useState<string | null>(null);

    // Camera capture state
    const [cameraOpen, setCameraOpen] = useState(false);
    const [cameraTarget, setCameraTarget] = useState<CameraTarget>('self');
    const [activePhotoSlot, setActivePhotoSlot] = useState<{ kind: 'selfie' | 'angle' | 'compare'; index: number }>({
        kind: 'selfie',
        index: 0,
    });

    // Pairing suggestions ("What will suit with it?")
    const [pairingBusy, setPairingBusy] = useState(false);
    const [pairingResult, setPairingResult] = useState<PairingResponse | null>(null);

    // Generation + Polling + Family Share + Purchase Confirmation
    const [generating, setGenerating] = useState(false);
    const [genError, setGenError] = useState('');
    const [generatedItems, setGeneratedItems] = useState<GeneratedBatchItem[]>([]);
    const [shareBusy, setShareBusy] = useState('');
    const [shareMsg, setShareMsg] = useState('');
    const [sharedRoomCard, setSharedRoomCard] = useState<SharedRoomSummary | null>(null);

    // Step 5: Purchase Confirmation + UPI QR Modal
    const [selectedBuyCodes, setSelectedBuyCodes] = useState<string[]>([]);
    const [buyNotes, setBuyNotes] = useState('');
    const [buyBusy, setBuyBusy] = useState(false);
    const [buyResultMsg, setBuyResultMsg] = useState('');
    const [upiModalOpen, setUpiModalOpen] = useState(false);

    const canPairing = isShopFeatureEnabled(shop, 'pairing_advisor');
    const canFamilyChat = isShopFeatureEnabled(shop, 'family_circle_chat');
    const canUpiPay = isShopFeatureEnabled(shop, 'upi_online_payment');

    useEffect(() => {
        if (hasSessionSelfie && !selfieFile) {
            setUseSavedSelfie(true);
        }
    }, [hasSessionSelfie, selfieFile]);

    useEffect(() => {
        const list = garmentCatalog.filter((g) => g.audiences.includes(audience));
        if (list.length > 0 && !list.some((g) => g.key === selectedKey) && selectedKey !== '__custom__') {
            setSelectedKey(list[0].key);
        }
        setPairingResult(null);
    }, [audience, garmentCatalog, selectedKey]);

    const activeCatalogEntry =
        selectedKey !== '__custom__' ? garmentCatalog.find((g) => g.key === selectedKey) ?? null : null;

    const inferredCustomComplex =
        /saree|sari|lehenga|lehnga|langha|3[\s-]*piece|three[\s-]*piece|sherwani|sharara|anarkali|sadri/i.test(
            customGarmentText,
        );

    const effectiveMode: 'complex_single_item' | 'multi_item_compare' = activeCatalogEntry
        ? activeCatalogEntry.capture_mode
        : customModeOverride !== 'auto'
          ? customModeOverride
          : inferredCustomComplex
            ? 'complex_single_item'
            : 'multi_item_compare';

    const effectiveGarmentValue =
        selectedKey === '__custom__' ? customGarmentText.trim() || 'Custom Showroom Outfit' : selectedKey;

    const effectiveSlots = activeCatalogEntry?.photo_slots ?? [
        '1. Main Front View',
        '2. Blouse / Vest / Inner Piece',
        '3. Pallu / Dupatta / Detail View',
    ];

    // Poll any pending/processing previews in generatedItems
    const hasPendingPreviews = generatedItems.some(
        (it) => it.preview.status === 'pending' || it.preview.status === 'processing',
    );

    useEffect(() => {
        if (!hasPendingPreviews) return;
        let cancelled = false;
        const timer = window.setInterval(async () => {
            const updated = await Promise.all(
                generatedItems.map(async (item) => {
                    if (item.preview.status === 'completed' || item.preview.status === 'failed') {
                        return item;
                    }
                    try {
                        const next = await shopRequest<Preview>(`/showroom-previews/${item.preview.id}`);
                        return { ...item, preview: next };
                    } catch {
                        return item;
                    }
                }),
            );
            if (cancelled) return;
            setGeneratedItems(updated);

            const newlyDone = updated
                .filter((u) => u.preview.status === 'completed' && u.preview.image_url)
                .map((u) => ({
                    id: u.preview.id,
                    product_code: u.product.code,
                    product_name: u.product.name,
                    price_inr: u.product.price_inr,
                    image_url: u.preview.image_url!,
                }));
            if (newlyDone.length > 0) {
                onSessionPreviewsAdded?.(newlyDone);
            }
        }, 2200);

        return () => {
            cancelled = true;
            window.clearInterval(timer);
        };
    }, [hasPendingPreviews, generatedItems, onSessionPreviewsAdded]);

    const lookupCode = async (rawCode: string) => {
        const clean = rawCode.trim();
        setScannedCode(clean);
        if (!clean) {
            setScannedProduct(null);
            setScanNote('');
            return;
        }
        try {
            const res = await shopRequest<{ product: StockItem }>(
                `/s/${shop.slug}/lookup?code=${encodeURIComponent(clean)}`,
            );
            setScannedProduct(res.product);
            setScanNote(
                res.product.has_photo
                    ? `Matched ${res.product.code} (${res.product.name}) from showroom catalogue!`
                    : `Matched POS code ${res.product.code} (${res.product.name}) — no shop image yet, snap photo(s) in Step 3 below.`,
            );
            setCompareCodes((prev) => [res.product.code, prev[1], prev[2]]);
            if (res.product.category === 'saree') setSelectedKey('saree_banarasi');
            else if (res.product.category === 'bridal_lehenga') setSelectedKey('bridal_lehenga');
            else if (res.product.category === 'salwar_suit') setSelectedKey('three_piece_salwar_sharara');
            else if (res.product.category === 'kurti') setSelectedKey('kurti');
        } catch {
            setScannedProduct(null);
            setCompareCodes((prev) => [clean, prev[1], prev[2]]);
            setScanNote(
                `Tag "${clean}" is not in the online catalogue yet — select garment type & snap photo(s) in Step 3 to try AI immediately!`,
            );
        }
    };

    const setSlotFile = (kind: 'selfie' | 'angle' | 'compare', index: number, file: File | null) => {
        if (kind === 'selfie') {
            setSelfieFile(file);
            if (file) setUseSavedSelfie(false);
            setSelfiePreview((prev) => {
                if (prev) URL.revokeObjectURL(prev);
                return file ? URL.createObjectURL(file) : null;
            });
            return;
        }
        if (kind === 'angle') {
            setAngleFiles((prev) => {
                const next = [...prev];
                next[index] = file;
                return next;
            });
            setAnglePreviews((prev) => {
                if (prev[index]) URL.revokeObjectURL(prev[index]!);
                const next = [...prev];
                next[index] = file ? URL.createObjectURL(file) : null;
                return next;
            });
            return;
        }
        setCompareFiles((prev) => {
            const next = [...prev];
            next[index] = file;
            return next;
        });
        setComparePreviews((prev) => {
            if (prev[index]) URL.revokeObjectURL(prev[index]!);
            const next = [...prev];
            next[index] = file ? URL.createObjectURL(file) : null;
            return next;
        });
    };

    const askWhatSuitsWithIt = async () => {
        setPairingBusy(true);
        try {
            const codeHint =
                effectiveMode === 'complex_single_item'
                    ? scannedCode.trim()
                    : compareCodes[0]?.trim() || scannedCode.trim();
            const res = await shopRequest<PairingResponse>(`/s/${shop.slug}/pairing-suggestions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    audience,
                    garment_type: effectiveGarmentValue,
                    product_code: codeHint || null,
                    colour: scannedProduct?.colour || null,
                }),
            });
            setPairingResult(res);
        } catch (ex) {
            setGenError((ex as Error).message);
        } finally {
            setPairingBusy(false);
        }
    };

    const triggerSmartTryOn = async () => {
        setGenError('');
        setBuyResultMsg('');
        setShareMsg('');

        if (!useSavedSelfie && !selfieFile) {
            setGenError('Please take/select your photo (or use your saved session selfie) to generate the look.');
            return;
        }

        const fd = new FormData();
        fd.set('audience', audience);
        fd.set('garment_type', effectiveGarmentValue);
        fd.set('capture_mode', effectiveMode);
        fd.set('consent', '1');

        if (useSavedSelfie && hasSessionSelfie && !selfieFile) {
            fd.set('reuse_session_selfie', '1');
        } else if (selfieFile) {
            fd.set('photo', selfieFile);
        }

        if (effectiveMode === 'complex_single_item') {
            if (scannedCode.trim()) {
                fd.set('code_or_barcode', scannedCode.trim());
            }
            if (complexItemName.trim()) {
                fd.set('item_name', complexItemName.trim());
            }
            let attachedAngles = 0;
            angleFiles.forEach((f) => {
                if (f) {
                    fd.append('angle_photos[]', f);
                    attachedAngles++;
                }
            });
            if (attachedAngles === 0 && !scannedProduct?.has_photo) {
                setGenError(
                    'Please capture or upload at least 1–3 photos of this outfit (e.g. front, blouse/vest, pallu) first.',
                );
                return;
            }
        } else {
            let validSlots = 0;
            for (let i = 0; i < compareCount; i++) {
                const c = compareCodes[i]?.trim() || '';
                const n = compareNames[i]?.trim() || '';
                const f = compareFiles[i];
                if (c || f) {
                    fd.append(`compare_codes[${i}]`, c);
                    fd.append(`compare_names[${i}]`, n);
                    if (f) {
                        fd.append(`compare_photos[${i}]`, f);
                    }
                    validSlots++;
                }
            }
            if (validSlots === 0) {
                setGenError('Add at least 1 product photo or code to generate your look(s).');
                return;
            }
        }

        setGenerating(true);
        try {
            const res = await shopRequest<{
                mode: string;
                items: GeneratedBatchItem[];
            }>(`/s/${shop.slug}/smart-try-on`, {
                method: 'POST',
                body: fd,
            });
            setGeneratedItems(res.items);
            setSelectedBuyCodes(res.items.map((it) => it.product.code));
        } catch (ex) {
            setGenError((ex as Error).message);
        } finally {
            setGenerating(false);
        }
    };

    const handleGenerateSmartTryOn = (e: FormEvent) => {
        e.preventDefault();
        void triggerSmartTryOn();
    };

    const shareBatchWithFamily = async (roomType: 'group' | 'direct') => {
        if (!isVerified) {
            onRequireOtp?.();
            return;
        }
        const completed = generatedItems.filter((it) => it.preview.status === 'completed' && it.preview.image_url);
        if (completed.length === 0) return;

        setShareBusy(roomType);
        setShareMsg('');
        setSharedRoomCard(null);
        try {
            let rooms = circleState?.rooms ?? [];
            if (rooms.length === 0) {
                const fetched = await shopRequest<CircleStatePayload>(`/s/${shop.slug}/circle`);
                rooms = fetched.rooms;
            }
            const targetRoom = rooms.find((r) => r.room_type === roomType) ?? rooms[0];
            if (!targetRoom) return;

            let updated: CircleStatePayload;
            if (completed.length >= 2) {
                updated = await shopRequest<CircleStatePayload>(
                    `/s/${shop.slug}/circle/rooms/${targetRoom.id}/compare`,
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            body: `Compare my ${completed.length} ${audience} looks — which one suits me best?`,
                            preview_ids: completed.map((c) => c.preview.id),
                        }),
                    },
                );
            } else {
                const single = completed[0];
                updated = await shopRequest<CircleStatePayload>(
                    `/s/${shop.slug}/circle/rooms/${targetRoom.id}/messages`,
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            body: `How does ${single.product.name} (${single.product.code}) look on me?`,
                            product_code: single.product.code,
                            preview_id: single.preview.id,
                        }),
                    },
                );
            }
            const updatedTarget = updated.rooms.find((r) => r.id === targetRoom.id) ?? targetRoom;
            setShareMsg('');
            setSharedRoomCard({
                name: updatedTarget.name,
                inviteUrl: updatedTarget.invite_url,
                roomType,
            });
            onCircleUpdated?.(updated, roomType);
        } catch (ex) {
            setGenError((ex as Error).message);
        } finally {
            setShareBusy('');
        }
    };

    const submitPurchaseDecision = async (
        decision: 'confirmed' | 'hold_review',
        paymentOpts?: { paymentMethod?: 'upi_qr' | 'pay_at_counter'; upiTxnRef?: string; extraNotes?: string },
    ) => {
        if (selectedBuyCodes.length === 0) {
            setGenError('Select at least one tried item below to confirm.');
            return;
        }
        setBuyBusy(true);
        setGenError('');
        try {
            const combinedNotes = [buyNotes.trim(), paymentOpts?.extraNotes?.trim()].filter(Boolean).join(' · ');
            const res = await shopRequest<{
                confirmed: boolean;
                message: string;
                customer_visit: unknown;
            }>(`/s/${shop.slug}/confirm-purchase`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    product_codes: selectedBuyCodes,
                    audience,
                    garment_type: effectiveGarmentValue,
                    decision,
                    payment_method: paymentOpts?.paymentMethod ?? 'pay_at_counter',
                    upi_txn_ref: paymentOpts?.upiTxnRef || null,
                    notes: combinedNotes || null,
                }),
            });
            setBuyResultMsg(res.message);
            setUpiModalOpen(false);
            if (res.customer_visit) {
                onVisitUpdated?.(res.customer_visit);
            }
        } catch (ex) {
            setGenError((ex as Error).message);
        } finally {
            setBuyBusy(false);
        }
    };

    const selectedCheckoutItems = generatedItems
        .filter((it) => selectedBuyCodes.includes(it.product.code))
        .map((it) => ({
            code: it.product.code,
            name: it.product.name,
            price_inr: it.product.price_inr,
        }));

    const activeUserPhotoUrl = selfiePreview || (useSavedSelfie ? sessionSelfieUrl : null) || null;

    return (
        <section id="tryon-studio" className="nm-card space-y-4 p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F]/10 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#8B1E3F]">
                        <Sparkles className="h-3.5 w-3.5" /> Smart AI Try-On Studio
                    </span>
                    <h2 className="mt-1 font-[var(--font-display)] text-lg font-bold text-[#141115] sm:text-xl">
                        Try On Any Garment in Seconds
                    </h2>
                </div>
            </div>

            <form onSubmit={handleGenerateSmartTryOn} className="space-y-4">
                {/* STEP 1: Code Scan */}
                <div className="nm-card-sm p-3.5">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#141115]">
                            <span className="mr-1.5 rounded-full bg-[#8B1E3F] px-2 py-0.5 text-[10px] text-white">
                                1
                            </span>
                            Tag Code or QR (Optional)
                        </span>
                        <button
                            type="button"
                            onClick={() => {
                                setScannerTargetSlot('main');
                                setScannerOpen(true);
                            }}
                            className="nm-btn min-h-[38px] px-3.5 py-1.5 text-xs"
                        >
                            <ScanBarcode className="h-3.5 w-3.5 text-[#8B1E3F]" /> Scan Tag
                        </button>
                    </div>

                    <div className="flex gap-2">
                        <input
                            type="text"
                            value={scannedCode}
                            onChange={(e) => setScannedCode(e.target.value)}
                            placeholder="Enter code (e.g. DPT-6102) or skip..."
                            className="nm-input min-w-0 flex-1 font-mono text-xs"
                        />
                        <button
                            type="button"
                            onClick={() => void lookupCode(scannedCode)}
                            className="nm-btn shrink-0 px-3.5 text-xs text-[#8B1E3F]"
                        >
                            <QrCode className="h-3.5 w-3.5" /> Check
                        </button>
                    </div>
                    {scanNote && <p className="mt-2 text-xs font-semibold text-[#8B1E3F]">{scanNote}</p>}
                </div>

                {/* STEP 2: Audience (Kids, Teenage, Female, Male) */}
                <div className="space-y-2">
                    <span className="block text-xs font-bold text-[#141115]">
                        <span className="mr-1.5 rounded-full bg-[#8B1E3F] px-2 py-0.5 text-[10px] text-white">
                            2
                        </span>
                        Who Is Trying It On?
                    </span>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        {AUDIENCE_CARDS.map((card) => {
                            const active = audience === card.key;
                            return (
                                <button
                                    key={card.key}
                                    type="button"
                                    onClick={() => {
                                        setAudience(card.key);
                                        onAudienceChange?.(card.key);
                                    }}
                                    className={`rounded-2xl p-3 text-left transition active:scale-[0.98] ${
                                        active
                                            ? 'nm-btn-primary flex-col items-start justify-start rounded-2xl'
                                            : 'nm-card-sm text-[#141115] hover:border-[#8B1E3F]/40'
                                    }`}
                                >
                                    <p className="text-sm font-bold">{card.label}</p>
                                    <p className={`text-[11px] ${active ? 'text-white/85' : 'text-[#6B6168]'}`}>
                                        {card.sub}
                                    </p>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* STEP 3: Dropdown or Type Garment + Smart 3-Photo Logic */}
                <div className="nm-card-sm space-y-3 p-3.5 sm:p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#141115]">
                            <span className="mr-1.5 rounded-full bg-[#8B1E3F] px-2 py-0.5 text-[10px] text-white">
                                3
                            </span>
                            Select Outfit &amp; Snap Photos
                        </span>

                        {canPairing && (
                            <button
                                type="button"
                                disabled={pairingBusy}
                                onClick={() => void askWhatSuitsWithIt()}
                                className="nm-btn min-h-[38px] px-3.5 py-1 text-xs text-[#6F5010]"
                            >
                                <Wand2 className="h-3.5 w-3.5 text-[#8B1E3F]" />
                                {pairingBusy ? 'Styling…' : 'What Suits With It?'}
                            </button>
                        )}
                    </div>

                    <div className="grid gap-2.5 sm:grid-cols-12">
                        <select
                            value={selectedKey}
                            onChange={(e) => setSelectedKey(e.target.value)}
                            aria-label="Select garment type"
                            className="nm-input text-xs font-semibold sm:col-span-7"
                        >
                            {matchingGarments.map((g) => (
                                <option key={g.key} value={g.key}>
                                    {g.label}
                                </option>
                            ))}
                            <option value="__custom__">✍️ Type custom outfit name…</option>
                        </select>

                        <input
                            type="text"
                            value={selectedKey === '__custom__' ? customGarmentText : complexItemName}
                            onChange={(e) => {
                                if (selectedKey === '__custom__') {
                                    setCustomGarmentText(e.target.value);
                                } else {
                                    setComplexItemName(e.target.value);
                                }
                            }}
                            placeholder={
                                selectedKey === '__custom__'
                                    ? 'Type outfit (e.g. Banarasi Dupatta, Jodhpuri, Tee)'
                                    : 'Optional shade / note (e.g. Crimson Zari)'
                            }
                            className="nm-input text-xs sm:col-span-5"
                        />
                    </div>

                    {selectedKey === '__custom__' && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="font-semibold text-[#4F474C]">Photo mode for custom item:</span>
                            {(
                                [
                                    { id: 'auto', label: 'Auto-Detect' },
                                    { id: 'complex_single_item', label: '3 Views of Same Complex Item' },
                                    { id: 'multi_item_compare', label: 'Compare 1–3 Different Items' },
                                ] as const
                            ).map((m) => (
                                <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => setCustomModeOverride(m.id)}
                                    className={`rounded-full px-3 py-1 font-semibold ${
                                        customModeOverride === m.id
                                            ? 'bg-[#141115] text-white'
                                            : 'border border-[#DFD4C5] bg-white text-[#4F474C]'
                                    }`}
                                >
                                    {m.label}
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Pairing Advisor Drawer ("What will suit with it?") */}
                    {pairingResult && (
                        <div className="space-y-2.5 rounded-2xl border border-[#D4AF37]/50 bg-[#FFFDF7] p-3.5 text-xs">
                            <p className="font-bold text-[#8B1E3F]">
                                <Sparkles className="mr-1 inline h-3.5 w-3.5" />
                                {pairingResult.headline}
                            </p>
                            <div className="grid gap-2 sm:grid-cols-3">
                                {pairingResult.pairings.map((p, idx) => (
                                    <div key={idx} className="rounded-xl border border-[#EFE6D5] bg-white p-2.5">
                                        <p className="text-[10px] font-bold uppercase text-[#8B1E3F]">{p.slot}</p>
                                        <p className="mt-0.5 font-bold text-[#141115]">{p.suggestion}</p>
                                        <p className="mt-0.5 text-[11px] text-[#6B6168]">{p.why}</p>
                                    </div>
                                ))}
                            </div>
                            {pairingResult.in_stock_matches.length > 0 && (
                                <div className="space-y-1.5 pt-1">
                                    <p className="text-[11px] font-bold text-[#4F474C]">
                                        Available in {shop.name} right now:
                                    </p>
                                    <div className="grid gap-2 sm:grid-cols-3">
                                        {pairingResult.in_stock_matches.map((m) => (
                                            <div
                                                key={m.code}
                                                className="flex items-center justify-between gap-2 rounded-xl border border-[#E7DED1] bg-white p-2"
                                            >
                                                <div className="flex min-w-0 items-center gap-2">
                                                    <img
                                                        src={m.photo_url}
                                                        alt={m.name}
                                                        className="h-10 w-10 rounded-lg object-cover"
                                                    />
                                                    <div className="min-w-0">
                                                        <p className="truncate text-[11px] font-bold">{m.name}</p>
                                                        <p className="text-[10px] text-[#6B6168]">
                                                            {m.code} · {displayPrice(m.price_inr)}
                                                        </p>
                                                    </div>
                                                </div>
                                                {onToggleCart ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => void onToggleCart(m.code)}
                                                        className="shrink-0 rounded-full bg-[#8B1E3F] px-2.5 py-1 text-[10px] font-bold text-white"
                                                    >
                                                        + Cart
                                                    </button>
                                                ) : (
                                                    <a
                                                        href={m.url}
                                                        className="shrink-0 rounded-full bg-[#8B1E3F] px-2.5 py-1 text-[10px] font-bold text-white"
                                                    >
                                                        View
                                                    </a>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* MODE A: Complex Multi-Side Garment -> 3 Photos of SAME 1 Item */}
                    {effectiveMode === 'complex_single_item' ? (
                        <div className="space-y-2.5 rounded-2xl border border-[#DFD4C5] bg-white p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-bold text-[#8B1E3F]">
                                    <Layers className="mr-1 inline h-3.5 w-3.5" />
                                    Complex Outfit Mode — Snap up to 3 Views of This SAME Item for Full Accuracy
                                </p>
                                <span className="text-[11px] text-[#6B6168]">
                                    Combines front, blouse/vest &amp; pallu/detail into 1 accurate look
                                </span>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-3">
                                {effectiveSlots.slice(0, 3).map((slotTitle, idx) => (
                                    <div
                                        key={slotTitle}
                                        className="space-y-2 rounded-xl border border-dashed border-[#CBBBA6] bg-[#FAF7F2] p-2.5 text-xs"
                                    >
                                        <div className="flex items-center justify-between gap-1">
                                            <span className="font-bold text-[#141115]">{slotTitle}</span>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setActivePhotoSlot({ kind: 'angle', index: idx });
                                                    setCameraTarget('clothing');
                                                    setCameraOpen(true);
                                                }}
                                                className="inline-flex items-center gap-1 rounded-full bg-[#F7EBEF] px-2 py-0.5 text-[10px] font-bold text-[#8B1E3F]"
                                            >
                                                <Camera className="h-3 w-3" /> Snap
                                            </button>
                                        </div>

                                        {anglePreviews[idx] ? (
                                            <div className="relative">
                                                <img
                                                    src={anglePreviews[idx]!}
                                                    alt={slotTitle}
                                                    className="h-28 w-full rounded-lg bg-[#161013] object-contain"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setSlotFile('angle', idx, null)}
                                                    className="mt-1 text-[10px] font-semibold text-red-700 hover:underline"
                                                >
                                                    Remove photo
                                                </button>
                                            </div>
                                        ) : (
                                            <input
                                                type="file"
                                                accept="image/jpeg,image/png,image/webp"
                                                capture="environment"
                                                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                                                    setSlotFile('angle', idx, e.target.files?.[0] ?? null)
                                                }
                                                className="block w-full text-[11px] file:mr-2 file:rounded-full file:border-0 file:bg-[#141115] file:px-2.5 file:py-1 file:text-[10px] file:font-semibold file:text-white"
                                            />
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : (
                        /* MODE B: Single-Photo Garments -> Click 1, 2, or max 3 DIFFERENT items & Compare */
                        <div className="space-y-2.5 rounded-2xl border border-[#DFD4C5] bg-white p-3.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-bold text-[#141115]">
                                    1 Photo Enough per Piece — Choose 1, 2, or Max 3 Different Items to Compare:
                                </p>
                                <div className="inline-flex rounded-full bg-[#FAF7F2] p-0.5 text-xs font-bold">
                                    {([1, 2, 3] as const).map((n) => (
                                        <button
                                            key={n}
                                            type="button"
                                            onClick={() => setCompareCount(n)}
                                            className={`rounded-full px-3 py-1 transition ${
                                                compareCount === n
                                                    ? 'bg-[#8B1E3F] text-white'
                                                    : 'text-[#4F474C] hover:text-[#141115]'
                                            }`}
                                        >
                                            {n === 1 ? '1 Item' : `Compare ${n} Items`}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className={`grid gap-3 ${compareCount === 1 ? 'sm:grid-cols-1' : compareCount === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
                                {Array.from({ length: compareCount }).map((_, idx) => (
                                    <div
                                        key={idx}
                                        className="space-y-2 rounded-xl border border-dashed border-[#CBBBA6] bg-[#FAF7F2] p-3 text-xs"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="font-bold text-[#8B1E3F]">Item #{idx + 1}</span>
                                            <div className="flex gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setScannerTargetSlot(idx as 0 | 1 | 2);
                                                        setScannerOpen(true);
                                                    }}
                                                    className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#141115] shadow-2xs"
                                                >
                                                    Scan Code
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setActivePhotoSlot({ kind: 'compare', index: idx });
                                                        setCameraTarget('clothing');
                                                        setCameraOpen(true);
                                                    }}
                                                    className="inline-flex items-center gap-1 rounded-full bg-[#F7EBEF] px-2 py-0.5 text-[10px] font-bold text-[#8B1E3F]"
                                                >
                                                    <Camera className="h-3 w-3" /> Snap
                                                </button>
                                            </div>
                                        </div>

                                        <input
                                            type="text"
                                            list={`stock-codes-${shop.slug}`}
                                            value={compareCodes[idx] ?? ''}
                                            onChange={(e) =>
                                                setCompareCodes((prev) => {
                                                    const next = [...prev];
                                                    next[idx] = e.target.value;
                                                    return next;
                                                })
                                            }
                                            placeholder="Code (optional, or pick stock)"
                                            className="w-full rounded-lg border border-[#DFD4C5] bg-white px-2.5 py-1.5 font-mono text-[11px]"
                                        />

                                        <input
                                            type="text"
                                            value={compareNames[idx] ?? ''}
                                            onChange={(e) =>
                                                setCompareNames((prev) => {
                                                    const next = [...prev];
                                                    next[idx] = e.target.value;
                                                    return next;
                                                })
                                            }
                                            placeholder={`Label (e.g. Option ${idx + 1})`}
                                            className="w-full rounded-lg border border-[#DFD4C5] bg-white px-2.5 py-1.5 text-[11px]"
                                        />

                                        {comparePreviews[idx] ? (
                                            <div>
                                                <img
                                                    src={comparePreviews[idx]!}
                                                    alt={`Item ${idx + 1}`}
                                                    className="h-28 w-full rounded-lg bg-[#161013] object-contain"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setSlotFile('compare', idx, null)}
                                                    className="mt-1 text-[10px] font-semibold text-red-700 hover:underline"
                                                >
                                                    Remove photo
                                                </button>
                                            </div>
                                        ) : (
                                            <input
                                                type="file"
                                                accept="image/jpeg,image/png,image/webp"
                                                capture="environment"
                                                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                                                    setSlotFile('compare', idx, e.target.files?.[0] ?? null)
                                                }
                                                className="block w-full text-[11px] file:mr-2 file:rounded-full file:border-0 file:bg-[#8B1E3F] file:px-2.5 file:py-1 file:text-[10px] file:font-semibold file:text-white"
                                            />
                                        )}
                                    </div>
                                ))}
                            </div>

                            <datalist id={`stock-codes-${shop.slug}`}>
                                {catalogueProducts.map((p) => (
                                    <option key={p.code} value={p.code}>
                                        {p.name} ({displayPrice(p.price_inr)})
                                    </option>
                                ))}
                            </datalist>
                        </div>
                    )}

                    {/* Shopper Photo / Saved Selfie Bar */}
                    <div className="nm-inset flex flex-wrap items-center justify-between gap-3 p-3 text-xs">
                        <div className="flex items-center gap-3">
                            {(selfiePreview || (useSavedSelfie && sessionSelfieUrl)) && (
                                <img
                                    src={selfiePreview || sessionSelfieUrl!}
                                    alt="Your try-on photo"
                                    className="h-12 w-12 rounded-xl object-cover shadow-xs"
                                />
                            )}
                            <div>
                                <p className="font-bold text-[#141115]">Your Photo (Private 24h)</p>
                                {hasSessionSelfie && !selfieFile ? (
                                    <label className="mt-0.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800">
                                        <input
                                            type="checkbox"
                                            checked={useSavedSelfie}
                                            onChange={(e) => setUseSavedSelfie(e.target.checked)}
                                        />
                                        Reusing saved session photo
                                    </label>
                                ) : (
                                    <p className="text-[11px] text-[#6B6168]">
                                        Never visible to salesman or owner
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setActivePhotoSlot({ kind: 'selfie', index: 0 });
                                    setCameraTarget('self');
                                    setCameraOpen(true);
                                }}
                                className="nm-btn min-h-[40px] px-3.5 py-1.5 text-xs text-[#8B1E3F]"
                            >
                                <Camera className="h-3.5 w-3.5" /> Selfie
                            </button>
                            <label className="nm-btn min-h-[40px] cursor-pointer px-3.5 py-1.5 text-xs">
                                Upload
                                <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={(e) => setSlotFile('selfie', 0, e.target.files?.[0] ?? null)}
                                    className="hidden"
                                />
                            </label>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <span className="text-[11px] text-[#6B6168]">Private 24h AI processing</span>
                        <button
                            type="submit"
                            disabled={generating}
                            className="nm-btn-primary w-full px-6 py-3 text-xs sm:w-auto"
                        >
                            <Sparkles className="h-4 w-4" />
                            {generating
                                ? 'Generating AI Look(s)…'
                                : effectiveMode === 'complex_single_item'
                                  ? 'Generate Multi-Angle Look'
                                  : `Generate ${compareCount > 1 ? `& Compare ${compareCount} Looks` : 'Look'}`}
                        </button>
                    </div>
                </div>
            </form>

            {genError && <p className="rounded-xl bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700">{genError}</p>}

            {/* STEP 4: Generated Result(s), Side-by-Side Comparison & Family Share */}
            {generatedItems.length > 0 && (
                <div className="space-y-4 rounded-2xl border border-[#DFD4C5] bg-[#FAF7F2] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#141115]">
                            <span className="mr-1.5 rounded-full bg-[#8B1E3F] px-2 py-0.5 text-[10px] text-white">
                                Step 4
                            </span>
                            {generatedItems.length > 1
                                ? `Compare Your ${generatedItems.length} Generated Looks Side-by-Side & Share`
                                : 'Inspect Your Full Multi-Angle AI Look & Share'}
                        </span>

                        {canFamilyChat && (
                            <div className="flex flex-wrap gap-2">
                                <button
                                    type="button"
                                    disabled={shareBusy !== '' || hasPendingPreviews}
                                    onClick={() => void shareBatchWithFamily('group')}
                                    className="nm-btn-primary min-h-[38px] px-3.5 py-1.5 text-xs disabled:opacity-50"
                                >
                                    <Users className="h-3.5 w-3.5" />
                                    {shareBusy === 'group'
                                        ? 'Sharing…'
                                        : generatedItems.length > 1
                                          ? 'Poll Family Group'
                                          : 'Share with Family'}
                                </button>
                                <button
                                    type="button"
                                    disabled={shareBusy !== '' || hasPendingPreviews}
                                    onClick={() => void shareBatchWithFamily('direct')}
                                    className="nm-btn min-h-[38px] px-3.5 py-1.5 text-xs disabled:opacity-50"
                                >
                                    <Lock className="h-3.5 w-3.5 text-[#8B1E3F]" />
                                    1-on-1 Side Chat
                                </button>
                            </div>
                        )}
                    </div>

                    {sharedRoomCard ? (
                        <CircleShareActions
                            room={sharedRoomCard}
                            shopName={shop.name}
                            onOpenChat={onOpenChat}
                        />
                    ) : shareMsg ? (
                        <p className="text-xs font-bold text-emerald-800">{shareMsg}</p>
                    ) : null}

                    {hasPendingPreviews && (
                        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                            Generating your AI look(s)… previews appear automatically below as they complete.
                        </p>
                    )}

                    {generatedItems.length === 1 ? (
                        generatedItems[0].preview.image_url ? (
                            <TryOnComparisonPanel
                                title={generatedItems[0].product.name}
                                subtitle={`${generatedItems[0].product.code} · ${displayPrice(generatedItems[0].product.price_inr)} · ${generatedItems[0].angle_count} reference view(s)`}
                                generatedUrl={generatedItems[0].preview.image_url}
                                userPhotoUrl={activeUserPhotoUrl}
                                productPhotoUrl={generatedItems[0].product.photo_url}
                            />
                        ) : (
                            <div className="nm-card-sm flex aspect-[4/3] flex-col items-center justify-center gap-3 bg-[#161013] p-6 text-center text-white">
                                <p className="text-sm font-bold">
                                    {generatedItems[0].preview.status === 'failed'
                                        ? 'Image generation could not complete — your credit was refunded.'
                                        : 'Preparing your encrypted virtual try-on look…'}
                                </p>
                                {generatedItems[0].preview.status === 'failed' && (
                                    <button
                                        type="button"
                                        disabled={generating}
                                        onClick={() => void triggerSmartTryOn()}
                                        className="rounded-full bg-[#8B1E3F] px-5 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-50"
                                    >
                                        {generating ? 'Retrying…' : 'Retry Image Generation'}
                                    </button>
                                )}
                            </div>
                        )
                    ) : (
                        <div className={`grid gap-4 ${generatedItems.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
                            {generatedItems.map((item, idx) => (
                                <div key={item.preview.id} className="space-y-2 rounded-2xl border border-[#E7DED1] bg-white p-3">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-bold text-[#8B1E3F]">
                                            Option {String.fromCharCode(65 + idx)} · {item.product.code}
                                        </span>
                                        <span className="font-semibold text-[#141115]">
                                            {displayPrice(item.product.price_inr)}
                                        </span>
                                    </div>
                                    {item.preview.image_url ? (
                                        <ZoomableImageFrame
                                            src={item.preview.image_url}
                                            alt={item.product.name}
                                            title={item.product.name}
                                            subtitle={`${item.product.code} · ${displayPrice(item.product.price_inr)}`}
                                            userPhotoUrl={activeUserPhotoUrl}
                                            sourceUrl={item.product.photo_url}
                                        />
                                    ) : (
                                        <div className="flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-xl bg-[#161013] p-3 text-center text-xs text-white/80">
                                            <span>
                                                {item.preview.status === 'failed'
                                                    ? 'Generation failed — credit refunded'
                                                    : 'Generating…'}
                                            </span>
                                            {item.preview.status === 'failed' && (
                                                <button
                                                    type="button"
                                                    disabled={generating}
                                                    onClick={() => void triggerSmartTryOn()}
                                                    className="rounded-full bg-[#8B1E3F] px-3.5 py-1 text-[11px] font-bold text-white"
                                                >
                                                    Retry
                                                </button>
                                            )}
                                        </div>
                                    )}
                                    <p className="truncate text-xs font-bold text-[#141115]">{item.product.name}</p>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* STEP 5: Ask for Confirmation of Purchase -> Feeds Shop Owner AI Inventory & Future Order Insights */}
                    <div className="space-y-3 rounded-2xl border-2 border-emerald-700/25 bg-white p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <span className="text-xs font-bold text-[#141115]">
                                    <span className="mr-1.5 rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] text-white">
                                        Step 5
                                    </span>
                                    Confirm Purchase Decision
                                </span>
                                <p className="mt-0.5 text-[11px] text-[#6B6168]">
                                    Confirming updates live showroom stock, alerts the billing counter, and feeds the
                                    Shop Owner’s AI future-order insights.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            {generatedItems.map((it) => {
                                const checked = selectedBuyCodes.includes(it.product.code);
                                return (
                                    <label
                                        key={it.product.code}
                                        className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                                            checked
                                                ? 'border-emerald-700 bg-emerald-50 text-emerald-950'
                                                : 'border-[#DFD4C5] bg-[#FAF7F2] text-[#4F474C]'
                                        }`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() =>
                                                setSelectedBuyCodes((prev) =>
                                                    prev.includes(it.product.code)
                                                        ? prev.filter((c) => c !== it.product.code)
                                                        : [...prev, it.product.code],
                                                )
                                            }
                                        />
                                        {it.product.code} · {it.product.name} ({displayPrice(it.product.price_inr)})
                                    </label>
                                );
                            })}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <input
                                type="text"
                                value={buyNotes}
                                onChange={(e) => setBuyNotes(e.target.value)}
                                placeholder="Optional alteration / blouse / billing note..."
                                className="nm-input min-w-[200px] flex-1 text-xs"
                            />
                            {canUpiPay && (
                                <button
                                    type="button"
                                    disabled={buyBusy || selectedBuyCodes.length === 0}
                                    onClick={() => setUpiModalOpen(true)}
                                    className="nm-btn-primary px-4 py-2 text-xs disabled:opacity-50"
                                >
                                    <QrCode className="h-3.5 w-3.5" />
                                    Pay Online via UPI QR
                                </button>
                            )}
                            <button
                                type="button"
                                disabled={buyBusy || selectedBuyCodes.length === 0}
                                onClick={() => void submitPurchaseDecision('confirmed')}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
                            >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                {buyBusy ? 'Confirming…' : 'Confirm at Counter'}
                            </button>
                            <button
                                type="button"
                                disabled={buyBusy || selectedBuyCodes.length === 0}
                                onClick={() => void submitPurchaseDecision('hold_review')}
                                className="nm-btn px-3.5 py-2 text-xs disabled:opacity-50"
                            >
                                <Clock className="h-3.5 w-3.5 text-[#8B1E3F]" />
                                Hold for Trial
                            </button>
                        </div>

                        {buyResultMsg && (
                            <p className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
                                <ShoppingBag className="h-3.5 w-3.5" />
                                {buyResultMsg}
                            </p>
                        )}
                    </div>
                </div>
            )}

            <BarcodeScannerModal
                open={scannerOpen}
                onClose={() => setScannerOpen(false)}
                onDetected={(code) => {
                    if (scannerTargetSlot === 'main') {
                        void lookupCode(code);
                    } else {
                        setCompareCodes((prev) => {
                            const next = [...prev];
                            next[scannerTargetSlot] = code;
                            return next;
                        });
                    }
                }}
            />

            <CameraCaptureModal
                open={cameraOpen}
                initialTarget={cameraTarget}
                onClose={() => setCameraOpen(false)}
                onCaptureSelf={(file) => {
                    setSlotFile('selfie', 0, file);
                    setCameraOpen(false);
                }}
                onCaptureClothing={(file) => {
                    if (activePhotoSlot.kind === 'angle') {
                        setSlotFile('angle', activePhotoSlot.index, file);
                    } else if (activePhotoSlot.kind === 'compare') {
                        setSlotFile('compare', activePhotoSlot.index, file);
                    }
                    setCameraOpen(false);
                }}
            />
            <UpiPaymentModal
                open={upiModalOpen}
                onClose={() => setUpiModalOpen(false)}
                shop={shop}
                items={selectedCheckoutItems}
                busy={buyBusy}
                onSubmitUpiPayment={({ upiTxnRef, notes }) =>
                    submitPurchaseDecision('confirmed', {
                        paymentMethod: 'upi_qr',
                        upiTxnRef,
                        extraNotes: notes,
                    })
                }
            />
        </section>
    );
}
