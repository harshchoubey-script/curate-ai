import { router } from '@inertiajs/react';
import {
    Camera,
    CheckCircle2,
    DoorOpen,
    Heart,
    MessageCircle,
    QrCode,
    ScanBarcode,
    Search,
    Send,
    ShieldCheck,
    ShoppingBag,
    SlidersHorizontal,
    Sparkles,
    Tag,
    X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState, type FormEvent } from 'react';
import BarcodeScannerModal from '@/components/BarcodeScannerModal';
import ShowroomChatDock, {
    type CircleStatePayload,
    type FloorMessageItem,
    type SessionPreviewOption,
    type ShowroomVisitChatContext,
} from '@/components/ShowroomChatDock';
import SmartShowroomWizard, { type GarmentCatalogEntry } from '@/components/SmartShowroomWizard';
import { Pages, StorefrontLayout } from '@/components/ShowroomLayout';
import { displayPrice, rupees, shopRequest, type ShopBrand, type ShopPage, type StockItem } from '@/lib/showroom';

interface ChatProductCard {
    code: string;
    name: string;
    colour: string | null;
    price_inr: number;
    photo_url: string;
}

interface FloorMessage {
    id: number;
    sender_type: 'customer' | 'salesman';
    sender_label: string;
    body: string;
    created_at: string | null;
    product: ChatProductCard | null;
}

interface CustomerCartItem {
    code: string;
    name: string;
    colour: string | null;
    price_inr: number;
    photo_url: string;
    salesman_status: string;
}

interface CustomerVisitState {
    customer_code: string;
    name: string | null;
    masked_phone: string;
    budget_min: number | null;
    budget_max: number | null;
    preferred_colour: string | null;
    preferred_category: string | null;
    trial_room?: string | null;
    trial_room_status?: 'none' | 'queued' | 'ready' | 'in_room';
    has_session_selfie?: boolean;
    session_selfie_url?: string | null;
    liked_codes: string[];
    cart_codes: string[];
    cart_items: CustomerCartItem[];
    messages: FloorMessage[];
    unread_from_salesman: number;
}

interface CatalogueProps {
    shop: ShopBrand;
    products: ShopPage<StockItem>;
    filterOptions?: {
        colours: string[];
        categories: string[];
        min_price: number;
        max_price: number;
    };
    activeFilters?: {
        min_price: number | null;
        max_price: number | null;
        colour: string | null;
        category: string | null;
    };
    customerVisit?: CustomerVisitState | null;
    initialCircle?: CircleStatePayload | null;
    sessionPreviews?: SessionPreviewOption[];
    garmentCatalog?: GarmentCatalogEntry[];
    otpDemoMode?: boolean;
    otpResendCooldown?: number;
}

const BUDGET_RANGES: Array<{ label: string; min: number | null; max: number | null }> = [
    { label: 'All Budgets', min: null, max: null },
    { label: 'Under ₹6,000', min: null, max: 6000 },
    { label: '₹6,000 – ₹15,000', min: 6000, max: 15000 },
    { label: '₹15,000 – ₹25,000', min: 15000, max: 25000 },
    { label: '₹25,000+', min: 25000, max: null },
];

const COLOUR_DOTS: Record<string, string> = {
    red: '#B91C1C',
    crimson: '#991B1B',
    maroon: '#6B1226',
    green: '#15803D',
    emerald: '#047857',
    blue: '#1D4ED8',
    royal: '#1E3A8A',
    gold: '#CA8A04',
    mustard: '#D97706',
    pink: '#DB2777',
    blush: '#F472B6',
    ivory: '#E7E5E4',
    white: '#F5F5F4',
    teal: '#0F766E',
    black: '#18181B',
    purple: '#7E22CE',
};

function colourDotHex(colour: string): string {
    const lower = colour.toLowerCase();
    for (const [key, hex] of Object.entries(COLOUR_DOTS)) {
        if (lower.includes(key)) {
            return hex;
        }
    }
    return '#8B1E3F';
}

export default function Catalogue({
    shop,
    products,
    filterOptions = { colours: [], categories: [], min_price: 0, max_price: 50000 },
    activeFilters = { min_price: null, max_price: null, colour: null, category: null },
    customerVisit: initialVisit = null,
    initialCircle = null,
    sessionPreviews: initialSessionPreviews = [],
    garmentCatalog = [],
    otpDemoMode = true,
    otpResendCooldown = 45,
}: CatalogueProps) {
    const [visit, setVisit] = useState<CustomerVisitState | null>(initialVisit);
    const [circleState, setCircleState] = useState<CircleStatePayload | null>(initialCircle);
    const [sessionPreviewsState, setSessionPreviewsState] = useState<SessionPreviewOption[]>(initialSessionPreviews);
    const [preferredChatTab, setPreferredChatTab] = useState<'owner' | 'circle'>('owner');
    const [preferredRoomType, setPreferredRoomType] = useState<'group' | 'direct'>('group');
    const [chatFocusKey, setChatFocusKey] = useState(0);
    const [phone, setPhone] = useState('');
    const [customerName, setCustomerName] = useState('');
    const [otpSent, setOtpSent] = useState(false);
    const [otp, setOtp] = useState('');
    const [demoOtp, setDemoOtp] = useState<string | null>(null);
    const [otpChannel, setOtpChannel] = useState<string>('demo');
    const [otpCooldown, setOtpCooldown] = useState(0);
    const [otpBusy, setOtpBusy] = useState(false);
    const [otpError, setOtpError] = useState('');
    const [scannerOpen, setScannerOpen] = useState(false);
    const [counterPassOpen, setCounterPassOpen] = useState(false);

    const [minPrice, setMinPrice] = useState<number | null>(activeFilters.min_price);
    const [maxPrice, setMaxPrice] = useState<number | null>(activeFilters.max_price);
    const [selectedColour, setSelectedColour] = useState<string>(activeFilters.colour || 'all');
    const [selectedCategory, setSelectedCategory] = useState<string>(activeFilters.category || 'all');

    const [chatOpen, setChatOpen] = useState(false);
    const [cartOpen, setCartOpen] = useState(false);
    const [togglingCode, setTogglingCode] = useState<string | null>(null);
    const [snapOpen, setSnapOpen] = useState(false);
    const [snapCode, setSnapCode] = useState('');
    const [snapName, setSnapName] = useState('');
    const [snapCategory, setSnapCategory] = useState('saree');
    const [snapFile, setSnapFile] = useState<File | null>(null);
    const [snapBusy, setSnapBusy] = useState(false);
    const [snapError, setSnapError] = useState('');
    const [snappedResult, setSnappedResult] = useState<{
        product: StockItem;
        fallbackSaved: boolean;
        createdFromSnap: boolean;
    } | null>(null);

    useEffect(() => {
        setVisit(initialVisit);
    }, [initialVisit]);

    useEffect(() => {
        if (initialCircle) {
            setCircleState(initialCircle);
        }
    }, [initialCircle]);

    useEffect(() => {
        if (otpCooldown <= 0) return;
        const t = window.setTimeout(() => setOtpCooldown((c) => Math.max(0, c - 1)), 1000);
        return () => window.clearTimeout(t);
    }, [otpCooldown]);

    const requestOtpCode = async () => {
        setOtpBusy(true);
        setOtpError('');
        try {
            const res = await shopRequest<{
                sent: boolean;
                demo_otp: string | null;
                resend_in?: number;
                channel?: string;
            }>(`/s/${shop.slug}/otp/send`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phone, name: customerName || null }),
            });
            setOtpSent(true);
            setDemoOtp(res.demo_otp);
            setOtpChannel(res.channel || 'demo');
            setOtpCooldown(res.resend_in ?? otpResendCooldown);
            if (res.demo_otp) {
                setOtp(res.demo_otp);
            }
        } catch (ex) {
            setOtpError((ex as Error).message);
        } finally {
            setOtpBusy(false);
        }
    };

    const handleSendOtp = async (e: FormEvent) => {
        e.preventDefault();
        await requestOtpCode();
    };

    const handleVerifyOtp = async (e: FormEvent) => {
        e.preventDefault();
        setOtpBusy(true);
        setOtpError('');
        try {
            const res = await shopRequest<{
                verified: boolean;
                customer_visit: CustomerVisitState;
                circle?: CircleStatePayload;
            }>(
                `/s/${shop.slug}/otp/verify`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ phone, otp, name: customerName || null }),
                },
            );
            setVisit(res.customer_visit);
            if (res.circle) {
                setCircleState(res.circle);
            }
            setOtpSent(false);
        } catch (ex) {
            setOtpError((ex as Error).message);
        } finally {
            setOtpBusy(false);
        }
    };

    const applyFilters = (nextMin: number | null, nextMax: number | null, nextColour: string, nextCat: string) => {
        setMinPrice(nextMin);
        setMaxPrice(nextMax);
        setSelectedColour(nextColour);
        setSelectedCategory(nextCat);

        if (visit) {
            void shopRequest<{ customer_visit: CustomerVisitState }>(`/s/${shop.slug}/preferences`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    budget_min: nextMin,
                    budget_max: nextMax,
                    preferred_colour: nextColour === 'all' ? null : nextColour,
                    preferred_category: nextCat === 'all' ? null : nextCat,
                }),
            })
                .then((res) => setVisit(res.customer_visit))
                .catch(() => undefined);
        }

        const params: Record<string, string> = {};
        if (nextMin !== null) params.min_price = String(nextMin);
        if (nextMax !== null) params.max_price = String(nextMax);
        if (nextColour !== 'all') params.colour = nextColour;
        if (nextCat !== 'all') params.category = nextCat;
        if (Object.keys(params).length === 0) params.reset = '1';

        router.get(`/s/${shop.slug}`, params, { preserveState: true, preserveScroll: true });
    };

    const toggleProductAction = async (code: string, action: 'like' | 'cart') => {
        if (!visit) {
            setOtpError('Verify your mobile number via OTP above to save likes and add items to cart.');
            return;
        }
        setTogglingCode(`${code}:${action}`);
        try {
            const res = await shopRequest<{ customer_visit: CustomerVisitState }>(
                `/s/${shop.slug}/p/${code}/toggle`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action }),
                },
            );
            setVisit(res.customer_visit);
        } finally {
            setTogglingCode(null);
        }
    };

    const handleSnapLookup = async (e: FormEvent) => {
        e.preventDefault();
        if (!visit) {
            setOtpError('Verify your mobile number via OTP above first.');
            return;
        }
        setSnapBusy(true);
        setSnapError('');
        try {
            const body = new FormData();
            body.set('code_or_barcode', snapCode.trim());
            if (snapName.trim()) {
                body.set('name', snapName.trim());
            }
            body.set('category', snapCategory);
            if (snapFile) {
                body.set('photo', snapFile);
            }
            const res = await shopRequest<{
                product: StockItem;
                fallback_saved: boolean;
                created_from_snap?: boolean;
            }>(`/s/${shop.slug}/snap-product`, { method: 'POST', body });
            setSnappedResult({
                product: res.product,
                fallbackSaved: res.fallback_saved,
                createdFromSnap: Boolean(res.created_from_snap),
            });
            if (res.fallback_saved || res.created_from_snap) {
                router.reload({ only: ['products'] });
            }
        } catch (ex) {
            setSnapError((ex as Error).message);
        } finally {
            setSnapBusy(false);
        }
    };

    return (
        <StorefrontLayout shop={shop} title="Catalogue">
            <div className="space-y-5">
                {/* Header & Customer Pass */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#141115]">
                            In the showroom
                        </h1>
                        <p className="text-xs text-[#6B6168]">
                            {products.total} available {products.total === 1 ? 'piece' : 'pieces'}
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setScannerOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD4C5] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#141115] hover:border-[#8B1E3F]"
                        >
                            <ScanBarcode className="h-3.5 w-3.5 text-[#8B1E3F]" />
                            Scan Barcode / QR
                        </button>
                        <button
                            type="button"
                            onClick={() => setSnapOpen((v) => !v)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#8B1E3F]/35 bg-[#FDF7F8] px-3.5 py-1.5 text-xs font-semibold text-[#8B1E3F] hover:bg-[#F7EBEF]"
                        >
                            <Camera className="h-3.5 w-3.5" />
                            Upload Code + Photo (Not in Catalogue)
                        </button>

                        {visit && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => setCounterPassOpen(true)}
                                    className="inline-flex items-center gap-1.5 rounded-full bg-[#141115] px-3.5 py-1.5 text-xs font-bold text-[#F7DF8D] hover:bg-[#2A2428]"
                                    title="Show scannable Counter Pass QR for salesmen & billing"
                                >
                                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                                    ID: {visit.customer_code}
                                    <QrCode className="h-3.5 w-3.5 text-[#F7DF8D]" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setCartOpen((v) => !v)}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD4C5] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#141115] hover:border-[#8B1E3F]"
                                >
                                    <ShoppingBag className="h-3.5 w-3.5 text-[#8B1E3F]" />
                                    Cart ({visit.cart_codes.length})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setChatOpen((v) => !v)}
                                    className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#6B132E]"
                                >
                                    <MessageCircle className="h-3.5 w-3.5" />
                                    Chats (Owner + Family)
                                    {visit.unread_from_salesman > 0 && (
                                        <span className="rounded-full bg-[#F7DF8D] px-1.5 py-0.5 text-[10px] font-bold text-[#141115]">
                                            {visit.unread_from_salesman}
                                        </span>
                                    )}
                                </button>
                            </>
                        )}
                    </div>
                </div>

                {/* Live Trial Room Assignment Banner */}
                {visit && visit.trial_room_status && visit.trial_room_status !== 'none' && (
                    <div
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2.5 text-xs font-semibold ${
                            visit.trial_room_status === 'ready'
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                                : 'border-amber-200 bg-amber-50 text-amber-950'
                        }`}
                    >
                        <span className="inline-flex items-center gap-2">
                            <DoorOpen className="h-4 w-4 text-[#8B1E3F]" />
                            {visit.trial_room_status === 'ready'
                                ? `${visit.trial_room || 'Trial Cabin'} is READY for you! Your ${visit.cart_codes.length} shortlisted piece(s) are waiting.`
                                : visit.trial_room_status === 'in_room'
                                  ? `Currently inside ${visit.trial_room || 'Trial Cabin'} (${visit.customer_code}).`
                                  : `Queued for ${visit.trial_room || 'Trial Cabin'} — floor staff are pulling your sarees.`}
                        </span>
                        <button
                            type="button"
                            onClick={() => setCounterPassOpen(true)}
                            className="rounded-full bg-[#141115] px-3 py-1 text-[11px] font-bold text-[#F7DF8D]"
                        >
                            Show Counter Pass QR
                        </button>
                    </div>
                )}

                {/* Step 1: Mobile + OTP Verification Gate */}
                {!visit && (
                    <section id="otp-gate" className="rounded-3xl border border-[#E7DED1] bg-white p-5 shadow-xs">
                        <div className="mb-3 flex items-start justify-between gap-3">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-[#8B1E3F]">
                                    Welcome to {shop.name}
                                </p>
                                <h2 className="text-base font-bold text-[#141115]">
                                    Verify mobile number via OTP to start
                                </h2>
                                <p className="text-xs text-[#6B6168]">
                                    You’ll get a private Customer ID (e.g. CUST-4821). Floor salesmen only see your ID,
                                    range, colour &amp; cart — never your mobile number.
                                </p>
                            </div>
                            <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-700" />
                        </div>

                        {!otpSent ? (
                            <form onSubmit={handleSendOtp} className="grid gap-3 sm:grid-cols-12">
                                <input
                                    type="text"
                                    placeholder="Your name (optional)"
                                    value={customerName}
                                    onChange={(e) => setCustomerName(e.target.value)}
                                    className="rounded-xl border border-[#DFD4C5] px-3.5 py-2.5 text-sm sm:col-span-4"
                                />
                                <input
                                    type="tel"
                                    required
                                    placeholder="Mobile number (e.g. 9876543210)"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    className="rounded-xl border border-[#DFD4C5] px-3.5 py-2.5 text-sm sm:col-span-5"
                                />
                                <button
                                    type="submit"
                                    disabled={otpBusy}
                                    className="rounded-full bg-[#8B1E3F] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#6B132E] disabled:opacity-50 sm:col-span-3"
                                >
                                    {otpBusy ? 'Sending…' : 'Send OTP'}
                                </button>
                            </form>
                        ) : (
                            <form onSubmit={handleVerifyOtp} className="space-y-3">
                                {demoOtp && otpDemoMode && (
                                    <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900">
                                        Demo OTP ({otpChannel}):{' '}
                                        <span className="font-mono text-sm font-bold">{demoOtp}</span>
                                    </div>
                                )}
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        maxLength={6}
                                        required
                                        placeholder="Enter 6-digit OTP"
                                        value={otp}
                                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                        className="w-48 rounded-xl border border-[#DFD4C5] px-3.5 py-2 text-center font-mono text-base font-bold tracking-widest"
                                    />
                                    <button
                                        type="submit"
                                        disabled={otpBusy || otp.length !== 6}
                                        className="rounded-full bg-[#8B1E3F] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#6B132E] disabled:opacity-50"
                                    >
                                        {otpBusy ? 'Verifying…' : 'Verify & Enter'}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={otpBusy || otpCooldown > 0}
                                        onClick={() => void requestOtpCode()}
                                        className="rounded-full border border-[#DFD4C5] bg-white px-3.5 py-2 text-xs font-semibold text-[#141115] disabled:opacity-50"
                                    >
                                        {otpCooldown > 0 ? `Resend in ${otpCooldown}s` : 'Resend OTP'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setOtpSent(false);
                                            setOtp('');
                                        }}
                                        className="text-xs font-semibold text-[#6B6168] hover:text-[#141115]"
                                    >
                                        Change number
                                    </button>
                                </div>
                            </form>
                        )}
                        {otpError && <p className="mt-2 text-xs font-medium text-red-600">{otpError}</p>}
                    </section>
                )}

                {/* Guided 5-Step Smart Showroom Flow: 1. Code Scan -> 2. Kids/Teen/Female/Male -> 3. Garment & 3-Photo/Compare -> 4. Pairing -> 5. Confirm Purchase */}
                {garmentCatalog.length > 0 && (
                    <SmartShowroomWizard
                        shop={shop}
                        garmentCatalog={garmentCatalog}
                        catalogueProducts={products.data}
                        isVerified={Boolean(visit)}
                        hasSessionSelfie={Boolean(visit?.has_session_selfie)}
                        sessionSelfieUrl={visit?.session_selfie_url ?? null}
                        circleState={circleState}
                        onCircleUpdated={(nextCircle, roomType) => {
                            setCircleState(nextCircle);
                            setPreferredChatTab('circle');
                            setPreferredRoomType(roomType);
                            setChatFocusKey((k) => k + 1);
                            setChatOpen(true);
                        }}
                        onSessionPreviewsAdded={(newOnes) => {
                            setSessionPreviewsState((prev) => {
                                const map = new Map(prev.map((p) => [p.id, p]));
                                newOnes.forEach((n) => map.set(n.id, n));
                                return Array.from(map.values());
                            });
                        }}
                        onToggleCart={visit ? (code) => toggleProductAction(code, 'cart') : undefined}
                        onVisitUpdated={(nextVisit) => {
                            if (nextVisit && typeof nextVisit === 'object') {
                                setVisit(nextVisit as CustomerVisitState);
                            }
                        }}
                        onRequireOtp={() => {
                            document.getElementById('otp-gate')?.scrollIntoView({ behavior: 'smooth' });
                            setOtpError('Verify your mobile number via OTP above to share looks in your Family & 1-on-1 rooms.');
                        }}
                    />
                )}

                {/* Snap Garment Photo + Enter Product ID / Barcode (POS missing-photo OR not yet in catalogue) */}
                {snapOpen && (
                    <section className="space-y-3 rounded-3xl border border-[#8B1E3F]/25 bg-white p-5 shadow-xs">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <p className="text-[11px] font-bold uppercase tracking-wider text-[#8B1E3F]">
                                    Item not updated in POS / Catalogue yet?
                                </p>
                                <h2 className="text-sm font-bold text-[#141115]">
                                    Upload Product Code &amp; Outfit Photo to Try AI Immediately
                                </h2>
                                <p className="text-xs text-[#6B6168]">
                                    Works both for POS items missing an image (e.g. KSH-126) and floor pieces not yet
                                    added to the online catalogue. Staff / Owner approve it cleanly later.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSnapOpen(false)}
                                className="rounded-full p-1 text-[#6B6168] hover:bg-[#FAF7F2]"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {!visit && (
                            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                                Verify your mobile number via OTP above first so we can link this outfit to your private
                                Customer ID and AI Try-On session.
                            </p>
                        )}

                        <form onSubmit={handleSnapLookup} className="grid gap-3 sm:grid-cols-12">
                            <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                capture="environment"
                                onChange={(e) => setSnapFile(e.target.files?.[0] || null)}
                                className="rounded-xl border border-dashed border-[#CBBBA6] bg-[#FAF7F2] p-2 text-xs file:mr-2.5 file:rounded-full file:border-0 file:bg-[#8B1E3F] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white sm:col-span-6"
                            />
                            <input
                                type="text"
                                required
                                value={snapCode}
                                onChange={(e) => setSnapCode(e.target.value)}
                                placeholder="Product ID or Barcode (e.g. KSH-126 or new tag code)"
                                className="rounded-xl border border-[#DFD4C5] px-3.5 py-2 text-sm font-mono sm:col-span-6"
                            />
                            <input
                                type="text"
                                value={snapName}
                                onChange={(e) => setSnapName(e.target.value)}
                                placeholder="Outfit name (optional, if not in catalogue yet)"
                                className="rounded-xl border border-[#DFD4C5] px-3.5 py-2 text-xs sm:col-span-5"
                            />
                            <select
                                value={snapCategory}
                                onChange={(e) => setSnapCategory(e.target.value)}
                                className="rounded-xl border border-[#DFD4C5] px-3 py-2 text-xs sm:col-span-4"
                            >
                                <option value="saree">Saree</option>
                                <option value="bridal_lehenga">Bridal Lehenga</option>
                                <option value="salwar_suit">Salwar Suit</option>
                                <option value="kurti">Kurti</option>
                                <option value="western">Western</option>
                                <option value="other">Other</option>
                            </select>
                            <button
                                type="submit"
                                disabled={snapBusy || !snapCode.trim() || !visit}
                                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#8B1E3F] px-4 py-2 text-xs font-bold text-white hover:bg-[#6B132E] disabled:opacity-50 sm:col-span-3"
                            >
                                <Search className="h-3.5 w-3.5" />
                                {snapBusy ? 'Saving…' : 'Upload & Try AI'}
                            </button>
                        </form>

                        {snapError && <p className="text-xs font-medium text-red-600">{snapError}</p>}

                        {snappedResult && visit && (
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7DED1] bg-[#FAF7F2] p-3">
                                <div className="flex items-center gap-3">
                                    <img
                                        src={snappedResult.product.photo_url}
                                        alt={snappedResult.product.name}
                                        className="h-16 w-16 rounded-xl bg-white object-cover"
                                    />
                                    <div>
                                        <p className="font-mono text-xs font-bold text-[#8B1E3F]">
                                            <Tag className="mr-1 inline h-3 w-3" />
                                            {snappedResult.product.code}
                                            {snappedResult.product.barcode
                                                ? ` · ${snappedResult.product.barcode}`
                                                : ''}
                                        </p>
                                        <p className="text-sm font-bold text-[#141115]">{snappedResult.product.name}</p>
                                        <p className="text-xs text-[#4F474C]">
                                            {displayPrice(snappedResult.product.price_inr)}
                                            {snappedResult.product.colour ? ` · ${snappedResult.product.colour}` : ''}
                                            {snappedResult.createdFromSnap
                                                ? ' · Added from your photo (Pending Staff Approval)'
                                                : snappedResult.fallbackSaved
                                                  ? ' · Customer preview saved (Pending Approval)'
                                                  : ''}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => void toggleProductAction(snappedResult.product.code, 'like')}
                                        className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                                            visit.liked_codes.includes(snappedResult.product.code)
                                                ? 'border-[#8B1E3F] bg-[#FDF7F8] text-[#8B1E3F]'
                                                : 'border-[#DFD4C5] bg-white text-[#4F474C]'
                                        }`}
                                    >
                                        <Heart
                                            className={`h-3.5 w-3.5 ${
                                                visit.liked_codes.includes(snappedResult.product.code)
                                                    ? 'fill-[#8B1E3F]'
                                                    : ''
                                            }`}
                                        />
                                        {visit.liked_codes.includes(snappedResult.product.code) ? 'Liked' : 'Like'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => void toggleProductAction(snappedResult.product.code, 'cart')}
                                        className="inline-flex items-center gap-1 rounded-full bg-[#141115] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#332C28]"
                                    >
                                        <ShoppingBag className="h-3.5 w-3.5" />
                                        {visit.cart_codes.includes(snappedResult.product.code)
                                            ? 'In Cart'
                                            : 'Add to Cart'}
                                    </button>
                                    <a
                                        href={`${snappedResult.product.url}#try-on`}
                                        className="inline-flex items-center gap-1 rounded-full bg-[#8B1E3F] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#6B132E]"
                                    >
                                        <Sparkles className="h-3.5 w-3.5" /> Try AI Now
                                    </a>
                                </div>
                            </div>
                        )}
                    </section>
                )}

                {/* Step 2: Select Price Range & Colour */}
                <section className="space-y-3 rounded-3xl border border-[#E7DED1] bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#8B1E3F]">
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            Select Budget Range &amp; Colour
                        </span>
                        {(minPrice !== null || maxPrice !== null || selectedColour !== 'all' || selectedCategory !== 'all') && (
                            <button
                                type="button"
                                onClick={() => applyFilters(null, null, 'all', 'all')}
                                className="text-xs font-semibold text-[#6B6168] hover:text-[#8B1E3F]"
                            >
                                Reset filters
                            </button>
                        )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                        {BUDGET_RANGES.map((range) => {
                            const active = minPrice === range.min && maxPrice === range.max;
                            return (
                                <button
                                    key={range.label}
                                    type="button"
                                    onClick={() => applyFilters(range.min, range.max, selectedColour, selectedCategory)}
                                    className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                                        active
                                            ? 'bg-[#8B1E3F] text-white'
                                            : 'border border-[#E7DED1] bg-[#FAF7F2] text-[#4F474C] hover:border-[#8B1E3F]'
                                    }`}
                                >
                                    {range.label}
                                </button>
                            );
                        })}
                    </div>

                    {filterOptions.colours.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => applyFilters(minPrice, maxPrice, 'all', selectedCategory)}
                                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                                    selectedColour === 'all'
                                        ? 'bg-[#141115] text-white'
                                        : 'border border-[#E7DED1] bg-white text-[#4F474C]'
                                }`}
                            >
                                All Colours
                            </button>
                            {filterOptions.colours.map((col) => {
                                const active = selectedColour.toLowerCase() === col.toLowerCase();
                                return (
                                    <button
                                        key={col}
                                        type="button"
                                        onClick={() => applyFilters(minPrice, maxPrice, col, selectedCategory)}
                                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                                            active
                                                ? 'bg-[#141115] text-white'
                                                : 'border border-[#E7DED1] bg-white text-[#4F474C] hover:border-[#141115]'
                                        }`}
                                    >
                                        <span
                                            className="h-2.5 w-2.5 rounded-full border border-black/15"
                                            style={{ backgroundColor: colourDotHex(col) }}
                                        />
                                        {col}
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {filterOptions.categories.length > 1 && (
                        <div className="flex flex-wrap gap-1.5">
                            <button
                                type="button"
                                onClick={() => applyFilters(minPrice, maxPrice, selectedColour, 'all')}
                                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                                    selectedCategory === 'all'
                                        ? 'bg-[#F5EBD6] text-[#6F5010]'
                                        : 'text-[#6B6168] hover:bg-[#FAF7F2]'
                                }`}
                            >
                                All Types
                            </button>
                            {filterOptions.categories.map((cat) => (
                                <button
                                    key={cat}
                                    type="button"
                                    onClick={() => applyFilters(minPrice, maxPrice, selectedColour, cat)}
                                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ${
                                        selectedCategory === cat
                                            ? 'bg-[#F5EBD6] text-[#6F5010]'
                                            : 'text-[#6B6168] hover:bg-[#FAF7F2]'
                                    }`}
                                >
                                    {cat.replace('_', ' ')}
                                </button>
                            ))}
                        </div>
                    )}
                </section>

                {/* Expandable In-Store Cart Drawer */}
                {visit && cartOpen && (
                    <section className="rounded-3xl border border-[#D4AF37]/40 bg-white p-4 shadow-sm">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-sm font-bold text-[#141115]">
                                Your Showroom Cart ({visit.cart_items.length})
                            </h2>
                            <button
                                type="button"
                                onClick={() => setCartOpen(false)}
                                className="rounded-full p-1 text-[#6B6168] hover:bg-[#FAF7F2]"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        {visit.cart_items.length === 0 ? (
                            <p className="text-xs text-[#6B6168]">
                                Tap <strong>Add to Cart</strong> on any piece below and our floor team will bring it from
                                the shelf for you.
                            </p>
                        ) : (
                            <div className="grid gap-2.5 sm:grid-cols-2">
                                {visit.cart_items.map((item) => (
                                    <div
                                        key={item.code}
                                        className="flex items-center justify-between gap-3 rounded-2xl border border-[#E7DED1] bg-[#FAF7F2] p-2.5"
                                    >
                                        <div className="flex min-w-0 items-center gap-2.5">
                                            <img
                                                src={item.photo_url}
                                                alt={item.name}
                                                className="h-12 w-12 rounded-xl bg-white object-cover"
                                            />
                                            <div className="min-w-0">
                                                <p className="truncate text-xs font-bold text-[#141115]">{item.name}</p>
                                                <p className="text-[11px] text-[#6B6168]">
                                                    {item.code} · {displayPrice(item.price_inr)}
                                                </p>
                                                <span className="inline-block rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold capitalize text-[#8B1E3F]">
                                                    Status: {item.salesman_status}
                                                </span>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => void toggleProductAction(item.code, 'cart')}
                                            className="text-xs font-semibold text-[#6B6168] hover:text-red-700"
                                        >
                                            Remove
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                )}

                {/* Product Inventory Grid */}
                {!products.total ? (
                    <p className="shop-panel">No available pieces match your selected range and colour right now.</p>
                ) : (
                    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {products.data.map((p) => {
                            const isLiked = visit?.liked_codes.includes(p.code) ?? false;
                            const inCart = visit?.cart_codes.includes(p.code) ?? false;

                            return (
                                <div
                                    key={p.code}
                                    className="overflow-hidden rounded-3xl border border-[#E7DED1] bg-white shadow-xs transition hover:shadow-md"
                                >
                                    <a href={p.url} className="block bg-[#161013]">
                                        <img
                                            className="h-64 w-full object-contain"
                                            src={p.photo_url}
                                            loading="lazy"
                                            alt={p.name}
                                        />
                                    </a>
                                    <div className="space-y-2.5 p-4">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <p className="font-mono text-[11px] font-bold text-[#8B1E3F]">
                                                    {p.code}
                                                </p>
                                                <a href={p.url} className="font-bold text-[#141115] hover:text-[#8B1E3F]">
                                                    {p.name}
                                                </a>
                                            </div>
                                            <strong className="shrink-0 text-sm font-bold text-[#141115]">
                                                {displayPrice(p.price_inr)}
                                            </strong>
                                        </div>

                                        {p.colour && (
                                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF7F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#4F474C]">
                                                <span
                                                    className="h-2 w-2 rounded-full"
                                                    style={{ backgroundColor: colourDotHex(p.colour) }}
                                                />
                                                {p.colour}
                                            </span>
                                        )}

                                        <div className="flex items-center gap-2 pt-1">
                                            <button
                                                type="button"
                                                disabled={togglingCode === `${p.code}:like`}
                                                onClick={() => void toggleProductAction(p.code, 'like')}
                                                aria-label={`Like ${p.name}`}
                                                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                                                    isLiked
                                                        ? 'border-[#8B1E3F] bg-[#FDF7F8] text-[#8B1E3F]'
                                                        : 'border-[#DFD4C5] bg-white text-[#4F474C] hover:border-[#8B1E3F]'
                                                }`}
                                            >
                                                <Heart className={`h-3.5 w-3.5 ${isLiked ? 'fill-[#8B1E3F]' : ''}`} />
                                                {isLiked ? 'Liked' : 'Like'}
                                            </button>

                                            <button
                                                type="button"
                                                disabled={togglingCode === `${p.code}:cart`}
                                                onClick={() => void toggleProductAction(p.code, 'cart')}
                                                className={`inline-flex flex-1 items-center justify-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                                                    inCart
                                                        ? 'bg-[#141115] text-white'
                                                        : 'bg-[#8B1E3F] text-white hover:bg-[#6B132E]'
                                                }`}
                                            >
                                                <ShoppingBag className="h-3.5 w-3.5" />
                                                {inCart ? 'In Cart' : 'Add to Cart'}
                                            </button>

                                            <a
                                                href={p.url}
                                                className="inline-flex items-center gap-1 rounded-full border border-[#DFD4C5] px-3 py-1.5 text-xs font-semibold text-[#141115] hover:border-[#8B1E3F]"
                                            >
                                                <Sparkles className="h-3.5 w-3.5 text-[#8B1E3F]" />
                                                Try On
                                            </a>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                <Pages page={products} />
            </div>

            {visit && counterPassOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
                    <div className="w-full max-w-sm rounded-3xl border border-[#E7DED1] bg-white p-6 text-center shadow-2xl">
                        <div className="mb-3 flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider text-[#8B1E3F]">
                                Counter &amp; Billing Pass
                            </span>
                            <button
                                type="button"
                                onClick={() => setCounterPassOpen(false)}
                                className="rounded-full p-1 text-[#6B6168] hover:bg-[#FAF7F2]"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        <p className="font-mono text-2xl font-bold text-[#141115]">{visit.customer_code}</p>
                        <p className="mt-1 text-xs text-[#6B6168]">
                            Show at trial room or billing counter · {visit.cart_codes.length} item(s) in tray
                        </p>
                        <div className="my-4 inline-flex rounded-2xl border border-[#E7DED1] bg-[#FAF7F2] p-4">
                            <QRCodeSVG value={visit.customer_code} size={156} fgColor="#141115" bgColor="#FAF7F2" />
                        </div>
                        {visit.cart_codes.length > 0 && (
                            <p className="font-mono text-[11px] font-semibold text-[#4F474C]">
                                Tray: {visit.cart_codes.join(', ')}
                            </p>
                        )}
                    </div>
                </div>
            )}

            <BarcodeScannerModal
                open={scannerOpen}
                onClose={() => setScannerOpen(false)}
                onDetected={(code) => {
                    setSnapCode(code);
                    setSnapOpen(true);
                }}
            />

            {visit && (
                <ShowroomChatDock
                    shop={shop}
                    visit={visit as ShowroomVisitChatContext}
                    initialCircle={circleState}
                    sessionPreviews={sessionPreviewsState}
                    preferredTab={preferredChatTab}
                    preferredRoomType={preferredRoomType}
                    preferredFocusKey={chatFocusKey}
                    open={chatOpen}
                    onClose={() => setChatOpen(false)}
                    onToggleProduct={(code, action) => toggleProductAction(code, action)}
                    onFloorSync={(_messages: FloorMessageItem[], nextVisit) => {
                        if (nextVisit && typeof nextVisit === 'object') {
                            setVisit(nextVisit as CustomerVisitState);
                        }
                    }}
                />
            )}
        </StorefrontLayout>
    );
}
