import { router } from '@inertiajs/react';
import {
    ArrowRight,
    Camera,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Compass,
    Crown,
    DoorOpen,
    Gem,
    Grid2x2,
    Heart,
    Home,
    MessageCircle,
    QrCode,
    Search,
    ShieldCheck,
    Shirt,
    ShoppingBag,
    SlidersHorizontal,
    Sparkles,
    Tag,
    X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState, type FormEvent } from 'react';
import BarcodeScannerModal from '@/components/BarcodeScannerModal';
import { KashiGhatWatermark } from '@/components/KashiMotifs';
import ShowroomChatDock, {
    type CircleStatePayload,
    type FloorMessageItem,
    type SessionPreviewOption,
    type ShowroomVisitChatContext,
} from '@/components/ShowroomChatDock';
import SmartShowroomWizard, { type AudienceKey, type GarmentCatalogEntry } from '@/components/SmartShowroomWizard';
import { Pages, StorefrontLayout } from '@/components/ShowroomLayout';
import UpiPaymentModal from '@/components/UpiPaymentModal';
import {
    brandText,
    displayPrice,
    isShopFeatureEnabled,
    shopRequest,
    type ShopBrand,
    type ShopPage,
    type StockItem,
} from '@/lib/showroom';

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
    { label: 'Under ₹6k', min: null, max: 6000 },
    { label: '₹6k – ₹15k', min: 6000, max: 15000 },
    { label: '₹15k – ₹25k', min: 15000, max: 25000 },
    { label: '₹25k+', min: 25000, max: null },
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
    const wizardEnabled = isShopFeatureEnabled(shop, 'smart_tryon_wizard') && garmentCatalog.length > 0;
    const catalogueEnabled = isShopFeatureEnabled(shop, 'catalogue_drawer');
    const familyChatEnabled = isShopFeatureEnabled(shop, 'family_circle_chat');
    const floorChatEnabled = isShopFeatureEnabled(shop, 'floor_salesman_chat');
    const anyChatEnabled = familyChatEnabled || floorChatEnabled;
    const upiEnabled = isShopFeatureEnabled(shop, 'upi_online_payment');
    const snapEnabled = isShopFeatureEnabled(shop, 'customer_snap_product');
    const otpGateEnabled = isShopFeatureEnabled(shop, 'otp_gate_banner');

    const hasUrlFilterQuery =
        typeof window !== 'undefined' &&
        /([?&])(min_price|max_price|colour|category|catalogue_page)=/.test(window.location.search);

    // Catalogue is tucked behind a button by default on Home, unless URL filters are active or wizard is disabled
    const [catalogueOpen, setCatalogueOpen] = useState<boolean>(() => !wizardEnabled || hasUrlFilterQuery);
    const [filtersOpen, setFiltersOpen] = useState<boolean>(hasUrlFilterQuery);
    const [otpExpanded, setOtpExpanded] = useState<boolean>(false);

    const [visit, setVisit] = useState<CustomerVisitState | null>(initialVisit);
    const [circleState, setCircleState] = useState<CircleStatePayload | null>(initialCircle);
    const [sessionPreviewsState, setSessionPreviewsState] = useState<SessionPreviewOption[]>(initialSessionPreviews);
    const [preferredChatTab, setPreferredChatTab] = useState<'owner' | 'circle'>(
        floorChatEnabled ? 'owner' : 'circle',
    );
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
    const [homeAudience, setHomeAudience] = useState<AudienceKey>('female');
    const [searchQuery, setSearchQuery] = useState('');

    const [chatOpen, setChatOpen] = useState(false);
    const [cartOpen, setCartOpen] = useState(false);
    const [cartUpiOpen, setCartUpiOpen] = useState(false);
    const [cartPayBusy, setCartPayBusy] = useState(false);
    const [cartPayNotice, setCartPayNotice] = useState('');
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

    const requireOtpFocus = (msg: string) => {
        setOtpExpanded(true);
        setOtpError(msg);
        window.setTimeout(() => {
            document.getElementById('otp-gate')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 60);
    };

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
            }>(`/s/${shop.slug}/otp/verify`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phone, otp, name: customerName || null }),
            });
            setVisit(res.customer_visit);
            if (res.circle) {
                setCircleState(res.circle);
            }
            setOtpSent(false);
            setOtpExpanded(false);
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
        setCatalogueOpen(true);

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
            requireOtpFocus('Verify your mobile number via OTP to save likes and add items to your tray.');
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

    const submitCartUpiOrder = async ({ upiTxnRef, notes }: { upiTxnRef: string; notes: string }) => {
        if (!visit || visit.cart_items.length === 0) return;
        setCartPayBusy(true);
        setCartPayNotice('');
        try {
            const res = await shopRequest<{
                message: string;
                customer_visit: CustomerVisitState | null;
            }>(`/s/${shop.slug}/confirm-purchase`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    product_codes: visit.cart_items.slice(0, 5).map((i) => i.code),
                    decision: 'confirmed',
                    payment_method: 'upi_qr',
                    upi_txn_ref: upiTxnRef || null,
                    notes: notes || null,
                }),
            });
            setCartPayNotice(res.message);
            if (res.customer_visit) {
                setVisit(res.customer_visit);
            }
            setCartUpiOpen(false);
            router.reload({ only: ['products'] });
        } finally {
            setCartPayBusy(false);
        }
    };

    const handleSnapLookup = async (e: FormEvent) => {
        e.preventDefault();
        if (!visit) {
            requireOtpFocus('Verify your mobile number via OTP first.');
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

    const accentContrast = brandText(shop.brand_colour);
    const filteredVisibleProducts = searchQuery.trim()
        ? products.data.filter((item) => {
              const q = searchQuery.trim().toLowerCase();
              return (
                  item.name.toLowerCase().includes(q) ||
                  item.code.toLowerCase().includes(q) ||
                  (item.colour ?? '').toLowerCase().includes(q) ||
                  (item.category ?? '').toLowerCase().includes(q)
              );
          })
        : products.data;

    const categoryCircleList: Array<{ key: string; label: string; badge: string }> = [
        { key: 'all', label: 'All Craft', badge: '✦' },
        { key: 'saree', label: 'Banarasi Saree', badge: 'साड़ी' },
        { key: 'bridal_lehenga', label: 'Bridal Lehenga', badge: 'लहंगा' },
        { key: 'salwar_suit', label: 'Salwar Suit', badge: 'सूट' },
        { key: 'kurti', label: 'Kurti', badge: 'कुर्ती' },
        { key: 'western', label: 'Suit & Indo', badge: 'शेरवानी' },
        { key: 'other', label: 'Zari Other', badge: 'ज़री' },
    ];

    const heroFeatureProduct =
        products.data.find((p) => p.has_photo !== false && Boolean(p.photo_url)) ?? products.data[0] ?? null;

    const openCatalogueSection = (withFilters = false) => {
        if (!catalogueEnabled) return;
        setCatalogueOpen(true);
        if (withFilters) {
            setFiltersOpen(true);
        }
        window.setTimeout(() => {
            document.getElementById('catalogue-drawer')?.scrollIntoView({ behavior: 'smooth' });
        }, 80);
    };

    const headerAction = (
        <div className="flex items-center gap-2">
            {visit ? (
                <>
                    <button
                        type="button"
                        onClick={() => openCatalogueSection(false)}
                        title="Liked Pieces"
                        className="relative inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[#E6DFD2] bg-white text-[#1A1718] shadow-xs transition hover:border-[#C89B2B]"
                    >
                        <Heart
                            className={`h-4 w-4 ${visit.liked_codes.length > 0 ? 'fill-current text-rose-600' : ''}`}
                        />
                        {visit.liked_codes.length > 0 && (
                            <span className="absolute -top-1 -right-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[9px] font-extrabold text-white">
                                {visit.liked_codes.length}
                            </span>
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={() => setCartOpen((v) => !v)}
                        title="Showroom Tray"
                        className="relative inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[#E6DFD2] bg-white text-[#1A1718] shadow-xs transition hover:border-[#C89B2B]"
                    >
                        <ShoppingBag className="h-4 w-4" />
                        {visit.cart_codes.length > 0 && (
                            <span
                                className="absolute -top-1 -right-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-extrabold"
                                style={{ backgroundColor: shop.brand_colour, color: accentContrast }}
                            >
                                {visit.cart_codes.length}
                            </span>
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={() => setCounterPassOpen(true)}
                        className="nm-btn min-h-[38px] px-2.5 py-1 text-xs"
                        title="Show Counter Pass QR"
                    >
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                        <span className="hidden font-mono sm:inline">{visit.customer_code}</span>
                        <QrCode className="h-3.5 w-3.5" style={{ color: shop.brand_colour }} />
                    </button>
                </>
            ) : (
                <>
                    {catalogueEnabled && (
                        <button
                            type="button"
                            onClick={() => openCatalogueSection(false)}
                            title="Browse Showroom"
                            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[#E6DFD2] bg-white text-[#1A1718] shadow-xs"
                        >
                            <ShoppingBag className="h-4 w-4" />
                        </button>
                    )}
                    {otpGateEnabled && (
                        <button
                            type="button"
                            onClick={() => setOtpExpanded((v) => !v)}
                            className="nm-btn-primary min-h-[38px] px-3.5 py-1 text-xs"
                        >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Get Pass
                        </button>
                    )}
                </>
            )}
        </div>
    );

    return (
        <StorefrontLayout shop={shop} title="Smart Showroom" hideDefaultNav action={headerAction}>
            <div className="space-y-4 sm:space-y-5">
                {/* Screen 1 Editorial Search + Filter Launcher */}
                <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#77716B]" />
                        <input
                            type="search"
                            value={searchQuery}
                            onChange={(e) => {
                                const val = e.target.value;
                                setSearchQuery(val);
                                if (val.trim() && catalogueEnabled && !catalogueOpen) {
                                    setCatalogueOpen(true);
                                }
                            }}
                            placeholder="Search Banarasi sarees, shades, codes…"
                            className="w-full rounded-2xl border border-[#E6DFD2] bg-white py-2.5 pr-9 pl-10 text-xs font-medium text-[#151817] placeholder-[#8A837B] shadow-xs focus:border-[#C89B2B] focus:outline-none sm:text-sm"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                aria-label="Clear search"
                                className="absolute top-1/2 right-3 -translate-y-1/2 text-[#8A837B] hover:text-[#151817]"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        )}
                    </div>
                    {catalogueEnabled && (
                        <button
                            type="button"
                            onClick={() => openCatalogueSection(true)}
                            aria-label="Open showroom filters"
                            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-sm transition active:scale-95"
                            style={{ backgroundColor: shop.brand_colour, color: accentContrast }}
                        >
                            <SlidersHorizontal className="h-4 w-4" />
                        </button>
                    )}
                </div>

                {/* Screen 1 Segmented Audience Pills (Women | Men | Teen | Kids) */}
                <div className="grid grid-cols-4 gap-2">
                    {(
                        [
                            { key: 'female', label: 'Women' },
                            { key: 'male', label: 'Men' },
                            { key: 'teenage', label: 'Teen' },
                            { key: 'kids', label: 'Kids' },
                        ] as Array<{ key: AudienceKey; label: string }>
                    ).map((pill) => {
                        const active = homeAudience === pill.key;
                        return (
                            <button
                                key={pill.key}
                                type="button"
                                onClick={() => {
                                    setHomeAudience(pill.key);
                                    document.getElementById('tryon-studio')?.scrollIntoView({ behavior: 'smooth' });
                                }}
                                className={`rounded-2xl py-2.5 text-center text-xs font-bold transition sm:text-sm ${
                                    active
                                        ? 'shadow-sm'
                                        : 'border border-[#EAE3D5] bg-white text-[#23201E] hover:border-[#C89B2B]/50'
                                }`}
                                style={active ? { backgroundColor: shop.brand_colour, color: accentContrast } : undefined}
                            >
                                {pill.label}
                            </button>
                        );
                    })}
                </div>

                {/* Screen 1 Editorial Hero Card with Varanasi / Kashi Ghat Heritage Motifs */}
                <section className="relative overflow-hidden rounded-[1.75rem] border border-[#E2DCCE] bg-gradient-to-br from-[#E8EFEA] via-[#F7F4EB] to-[#EFE6D6] p-4 shadow-sm sm:p-6">
                    <KashiGhatWatermark
                        className="pointer-events-none absolute inset-0 h-full w-full opacity-95"
                        colour={shop.brand_colour}
                    />
                    <div className="relative z-10 flex items-center justify-between gap-4">
                        <div className="min-w-0 flex-1 space-y-2.5">
                            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C89B2B]/35 bg-white/90 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#5A4722] shadow-2xs">
                                <Compass className="h-3 w-3 text-[#C89B2B]" />
                                Kashi Craft · Dashashwamedh Edit
                            </span>
                            <h1 className="font-[var(--font-display)] text-xl leading-tight font-extrabold text-[#122620] sm:text-3xl">
                                Kashi Heritage &amp; AI Drape Studio
                            </h1>
                            <p className="max-w-md text-xs leading-relaxed text-[#42504A] sm:text-sm">
                                Discover handloom kadwa weaves, preview sarees or 3-piece suits in AI, and share privately
                                with family.
                            </p>
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={() =>
                                        document.getElementById('tryon-studio')?.scrollIntoView({ behavior: 'smooth' })
                                    }
                                    className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold shadow-sm transition active:scale-95 sm:px-5 sm:py-2.5 sm:text-sm"
                                    style={{ backgroundColor: shop.brand_colour, color: accentContrast }}
                                >
                                    <Sparkles className="h-3.5 w-3.5" />
                                    Try AI Studio
                                </button>
                                {catalogueEnabled && (
                                    <button
                                        type="button"
                                        onClick={() => openCatalogueSection(false)}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-[#D8D0BE] bg-white/95 px-4 py-2 text-xs font-bold text-[#141716] shadow-2xs transition hover:border-[#C89B2B] sm:text-sm"
                                    >
                                        Browse All ({products.total})
                                        <ArrowRight className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                        </div>

                        {heroFeatureProduct && (
                            <a
                                href={heroFeatureProduct.url}
                                className="group relative hidden h-36 w-28 shrink-0 overflow-hidden rounded-t-full rounded-b-2xl border-2 border-white bg-[#E3EAE5] shadow-md min-[380px]:block sm:h-48 sm:w-36"
                            >
                                <img
                                    src={heroFeatureProduct.photo_url}
                                    alt={heroFeatureProduct.name}
                                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                                />
                                <span className="absolute right-1.5 bottom-1.5 rounded-full bg-white/90 px-2 py-0.5 text-[9px] font-bold text-[#122620] shadow-xs">
                                    {displayPrice(heroFeatureProduct.price_inr)}
                                </span>
                            </a>
                        )}
                    </div>
                </section>

                {/* Screen 1 Horizontal Category Circles Strip */}
                {catalogueEnabled && (
                    <section className="space-y-2.5">
                        <div className="flex items-center justify-between px-0.5">
                            <h2 className="text-sm font-extrabold text-[#151817] sm:text-base">
                                Kashi Weaves &amp; Categories
                            </h2>
                            <button
                                type="button"
                                onClick={() => openCatalogueSection(false)}
                                className="inline-flex items-center gap-1 text-xs font-bold hover:underline"
                                style={{ color: shop.brand_colour }}
                            >
                                See all <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                        </div>

                        <div className="flex gap-3 overflow-x-auto pb-1.5">
                            {categoryCircleList.map((cat) => {
                                const isActive = selectedCategory === cat.key && catalogueOpen;
                                return (
                                    <button
                                        key={cat.key}
                                        type="button"
                                        onClick={() => {
                                            setCatalogueOpen(true);
                                            applyFilters(minPrice, maxPrice, selectedColour, cat.key);
                                        }}
                                        className="flex w-16 shrink-0 flex-col items-center gap-1.5 text-center sm:w-20"
                                    >
                                        <span
                                            className={`flex h-14 w-14 items-center justify-center rounded-full border text-sm font-bold transition sm:h-16 sm:w-16 ${
                                                isActive
                                                    ? 'shadow-sm ring-2 ring-[#C89B2B]/50'
                                                    : 'border-[#E6E0D4] bg-[#EEF2EF] text-[#1A2D26] hover:border-[#C89B2B]'
                                            }`}
                                            style={
                                                isActive
                                                    ? { backgroundColor: shop.brand_colour, color: accentContrast }
                                                    : undefined
                                            }
                                        >
                                            {cat.key === 'all' ? (
                                                <Sparkles className="h-5 w-5" />
                                            ) : cat.key === 'bridal_lehenga' ? (
                                                <Crown className="h-5 w-5" />
                                            ) : cat.key === 'saree' ? (
                                                <Gem className="h-5 w-5" />
                                            ) : (
                                                <Shirt className="h-5 w-5" />
                                            )}
                                        </span>
                                        <span className="line-clamp-1 text-[11px] font-semibold text-[#2A2623]">
                                            {cat.label}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </section>
                )}

                {/* Live Trial Room Assignment Banner */}
                {visit && visit.trial_room_status && visit.trial_room_status !== 'none' && (
                    <div
                        className={`nm-card-sm flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs font-semibold ${
                            visit.trial_room_status === 'ready' ? 'text-emerald-950' : 'text-amber-950'
                        }`}
                    >
                        <span className="inline-flex items-center gap-2">
                            <DoorOpen className="h-4 w-4" style={{ color: shop.brand_colour }} />
                            {visit.trial_room_status === 'ready'
                                ? `${visit.trial_room || 'Trial Cabin'} is READY! Your ${visit.cart_codes.length} shortlisted piece(s) are waiting.`
                                : visit.trial_room_status === 'in_room'
                                  ? `Inside ${visit.trial_room || 'Trial Cabin'} (${visit.customer_code}).`
                                  : `Queued for ${visit.trial_room || 'Trial Cabin'} — staff pulling your outfits.`}
                        </span>
                        <button
                            type="button"
                            onClick={() => setCounterPassOpen(true)}
                            className="nm-btn-primary min-h-[34px] px-3 py-1 text-[11px]"
                        >
                            Counter Pass QR
                        </button>
                    </div>
                )}

                {/* Compact Collapsible Mobile OTP Pass Bar (Uncluttered!) */}
                {!visit && otpGateEnabled && (
                    <section id="otp-gate" className="nm-card-sm p-3.5 sm:p-4">
                        <button
                            type="button"
                            onClick={() => setOtpExpanded((v) => !v)}
                            className="flex w-full items-center justify-between gap-2 text-left"
                        >
                            <div className="flex items-center gap-2.5">
                                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#8B1E3F]/10 text-[#8B1E3F]">
                                    <ShieldCheck className="h-4 w-4 text-emerald-700" />
                                </span>
                                <div>
                                    <p className="text-xs font-bold text-[#141115]">
                                        Unlock Private Pass &amp; Family Chat (OTP)
                                    </p>
                                    <p className="text-[11px] text-[#6B6168]">
                                        Salesmen see only your ID code — never your mobile number
                                    </p>
                                </div>
                            </div>
                            <span className="nm-btn min-h-[34px] px-2.5 py-1 text-[11px]">
                                {otpExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : 'Verify'}
                            </span>
                        </button>

                        {(otpExpanded || otpSent || otpError !== '') && (
                            <div className="mt-3 border-t border-[#E4DDD1] pt-3">
                                {!otpSent ? (
                                    <form onSubmit={handleSendOtp} className="grid gap-2.5 sm:grid-cols-12">
                                        <input
                                            type="text"
                                            placeholder="Name (optional)"
                                            value={customerName}
                                            onChange={(e) => setCustomerName(e.target.value)}
                                            className="nm-input text-xs sm:col-span-4"
                                        />
                                        <input
                                            type="tel"
                                            required
                                            placeholder="Mobile number (e.g. 9876543210)"
                                            value={phone}
                                            onChange={(e) => setPhone(e.target.value)}
                                            className="nm-input text-xs sm:col-span-5"
                                        />
                                        <button
                                            type="submit"
                                            disabled={otpBusy}
                                            className="nm-btn-primary text-xs sm:col-span-3"
                                        >
                                            {otpBusy ? 'Sending…' : 'Send OTP'}
                                        </button>
                                    </form>
                                ) : (
                                    <form onSubmit={handleVerifyOtp} className="space-y-2.5">
                                        {demoOtp && otpDemoMode && (
                                            <div className="nm-inset inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-emerald-900">
                                                Demo OTP ({otpChannel}):{' '}
                                                <span className="font-mono text-sm font-extrabold">{demoOtp}</span>
                                            </div>
                                        )}
                                        <div className="flex flex-wrap items-center gap-2">
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                maxLength={6}
                                                required
                                                placeholder="6-digit OTP"
                                                value={otp}
                                                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                                className="nm-input w-40 text-center font-mono text-sm font-bold tracking-widest"
                                            />
                                            <button
                                                type="submit"
                                                disabled={otpBusy || otp.length !== 6}
                                                className="nm-btn-primary text-xs"
                                            >
                                                {otpBusy ? 'Verifying…' : 'Verify Pass'}
                                            </button>
                                            <button
                                                type="button"
                                                disabled={otpBusy || otpCooldown > 0}
                                                onClick={() => void requestOtpCode()}
                                                className="nm-btn text-xs"
                                            >
                                                {otpCooldown > 0 ? `Resend (${otpCooldown}s)` : 'Resend'}
                                            </button>
                                        </div>
                                    </form>
                                )}
                                {otpError && <p className="mt-2 text-xs font-semibold text-red-700">{otpError}</p>}
                            </div>
                        )}
                    </section>
                )}

                {/* MAIN FEATURE ON HOME PAGE: Guided Smart AI Try-On Studio */}
                {wizardEnabled && (
                    <SmartShowroomWizard
                        shop={shop}
                        garmentCatalog={garmentCatalog}
                        catalogueProducts={products.data}
                        isVerified={Boolean(visit)}
                        hasSessionSelfie={Boolean(visit?.has_session_selfie)}
                        sessionSelfieUrl={visit?.session_selfie_url ?? null}
                        circleState={circleState}
                        preferredAudience={homeAudience}
                        onAudienceChange={setHomeAudience}
                        onCircleUpdated={(nextCircle, roomType) => {
                            setCircleState(nextCircle);
                            if (familyChatEnabled) {
                                setPreferredChatTab('circle');
                                setPreferredRoomType(roomType);
                                setChatFocusKey((k) => k + 1);
                            }
                        }}
                        onOpenChat={(roomType) => {
                            if (familyChatEnabled) {
                                setPreferredChatTab('circle');
                                setPreferredRoomType(roomType);
                                setChatFocusKey((k) => k + 1);
                                setChatOpen(true);
                            }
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
                        onRequireOtp={() =>
                            requireOtpFocus(
                                'Verify your mobile number via OTP above to share looks in your Family & 1-on-1 rooms.',
                            )
                        }
                    />
                )}

                {/* Simple Action Launcher Bar: Catalogue Behind Button + Secondary Tools */}
                <div className="nm-card-sm flex flex-wrap items-center justify-between gap-2.5 p-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                        {catalogueEnabled && (
                            <button
                                type="button"
                                aria-pressed={catalogueOpen}
                                onClick={() => setCatalogueOpen((v) => !v)}
                                className={catalogueOpen ? 'nm-btn-primary text-xs' : 'nm-btn text-xs'}
                            >
                                <Grid2x2 className="h-4 w-4" />
                                {catalogueOpen
                                    ? 'Hide Showroom Catalogue'
                                    : `Open Showroom Catalogue (${products.total})`}
                                {catalogueOpen ? (
                                    <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                    <ChevronDown className="h-3.5 w-3.5" />
                                )}
                            </button>
                        )}

                        {snapEnabled && (
                            <button
                                type="button"
                                aria-pressed={snapOpen}
                                onClick={() => setSnapOpen((v) => !v)}
                                className="nm-btn text-xs"
                            >
                                <Camera className="h-3.5 w-3.5 text-[#8B1E3F]" />
                                {snapOpen ? 'Close Rack Upload' : 'Try Unlisted Rack Piece'}
                            </button>
                        )}

                        {anyChatEnabled && (
                            <button
                                type="button"
                                aria-pressed={chatOpen}
                                onClick={() => {
                                    if (!visit) {
                                        requireOtpFocus(
                                            'Verify your mobile number via OTP above to open Family & Staff chats.',
                                        );
                                        return;
                                    }
                                    setChatOpen((v) => !v);
                                }}
                                className={chatOpen ? 'nm-btn-primary text-xs' : 'nm-btn text-xs'}
                            >
                                <MessageCircle className="h-3.5 w-3.5 text-[#8B1E3F]" />
                                {chatOpen ? 'Close Chats' : 'Open Chats (Family & Staff)'}
                                {visit && visit.unread_from_salesman > 0 && (
                                    <span className="rounded-full bg-[#F7DF8D] px-1.5 py-0.2 text-[10px] font-extrabold text-[#141115]">
                                        {visit.unread_from_salesman}
                                    </span>
                                )}
                            </button>
                        )}
                    </div>

                    {visit && (
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setCartOpen((v) => !v)}
                                className="nm-btn text-xs"
                            >
                                <ShoppingBag className="h-3.5 w-3.5 text-[#8B1E3F]" />
                                Tray ({visit.cart_codes.length})
                            </button>
                            {upiEnabled && visit.cart_items.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setCartUpiOpen(true)}
                                    className="nm-btn-primary text-xs"
                                >
                                    <QrCode className="h-3.5 w-3.5" />
                                    Pay UPI QR
                                </button>
                            )}
                        </div>
                    )}
                </div>

                {cartPayNotice && (
                    <div className="nm-card-sm flex items-center gap-2 px-4 py-3 text-xs font-bold text-emerald-900">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                        <span>{cartPayNotice}</span>
                    </div>
                )}

                {/* Unlisted Rack Garment Upload Sheet (Only when tapped) */}
                {snapEnabled && snapOpen && (
                    <section className="nm-card space-y-3 p-4 sm:p-5">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#8B1E3F]">
                                    Not in Catalogue Yet?
                                </p>
                                <h2 className="text-sm font-bold text-[#141115]">
                                    Snap Tag Code &amp; Outfit Photo to Try AI Immediately
                                </h2>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSnapOpen(false)}
                                className="nm-btn h-8 min-h-0 w-8 p-0"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={handleSnapLookup} className="grid gap-2.5 sm:grid-cols-12">
                            <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                capture="environment"
                                onChange={(e) => setSnapFile(e.target.files?.[0] || null)}
                                className="nm-input text-xs file:mr-2 file:rounded-full file:border-0 file:bg-[#8B1E3F] file:px-3 file:py-1 file:text-xs file:font-bold file:text-white sm:col-span-6"
                            />
                            <input
                                type="text"
                                required
                                value={snapCode}
                                onChange={(e) => setSnapCode(e.target.value)}
                                placeholder="Product Code or Barcode (e.g. KSH-126)"
                                className="nm-input font-mono text-xs sm:col-span-6"
                            />
                            <input
                                type="text"
                                value={snapName}
                                onChange={(e) => setSnapName(e.target.value)}
                                placeholder="Outfit name (optional)"
                                className="nm-input text-xs sm:col-span-5"
                            />
                            <select
                                value={snapCategory}
                                onChange={(e) => setSnapCategory(e.target.value)}
                                className="nm-input text-xs sm:col-span-4"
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
                                disabled={snapBusy || !snapCode.trim()}
                                className="nm-btn-primary text-xs sm:col-span-3"
                            >
                                <Search className="h-3.5 w-3.5" />
                                {snapBusy ? 'Saving…' : 'Upload & Try'}
                            </button>
                        </form>

                        {snapError && <p className="text-xs font-semibold text-red-700">{snapError}</p>}

                        {snappedResult && visit && (
                            <div className="nm-inset flex flex-wrap items-center justify-between gap-3 p-3">
                                <div className="flex items-center gap-3">
                                    <img
                                        src={snappedResult.product.photo_url}
                                        alt={snappedResult.product.name}
                                        className="h-14 w-14 rounded-xl bg-white object-cover"
                                    />
                                    <div>
                                        <p className="font-mono text-xs font-bold text-[#8B1E3F]">
                                            <Tag className="mr-1 inline h-3 w-3" />
                                            {snappedResult.product.code}
                                        </p>
                                        <p className="text-sm font-bold text-[#141115]">{snappedResult.product.name}</p>
                                        <p className="text-xs text-[#4F474C]">
                                            {displayPrice(snappedResult.product.price_inr)}
                                        </p>
                                    </div>
                                </div>
                                <a href={`${snappedResult.product.url}#try-on`} className="nm-btn-primary text-xs">
                                    <Sparkles className="h-3.5 w-3.5" /> Try AI Now
                                </a>
                            </div>
                        )}
                    </section>
                )}

                {/* Expandable Showroom Cart / Tray + UPI QR Checkout */}
                {visit && cartOpen && (
                    <section className="nm-card space-y-3 p-4 sm:p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="text-sm font-bold text-[#141115]">
                                Your Showroom Tray ({visit.cart_items.length})
                            </h2>
                            <div className="flex items-center gap-2">
                                {upiEnabled && visit.cart_items.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setCartUpiOpen(true)}
                                        className="nm-btn-primary min-h-[36px] px-3.5 py-1 text-xs"
                                    >
                                        <QrCode className="h-3.5 w-3.5" /> Pay Tray via UPI QR
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setCartOpen(false)}
                                    className="nm-btn h-8 min-h-0 w-8 p-0"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        </div>

                        {visit.cart_items.length === 0 ? (
                            <p className="text-xs text-[#6B6168]">
                                Your tray is empty. Open the catalogue or try-on studio to shortlist pieces.
                            </p>
                        ) : (
                            <div className="grid gap-2.5 sm:grid-cols-2">
                                {visit.cart_items.map((item) => (
                                    <div
                                        key={item.code}
                                        className="nm-card-sm flex items-center justify-between gap-3 p-2.5"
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
                                                <span className="inline-block rounded-full bg-white px-2 py-0.5 text-[10px] font-bold capitalize text-[#8B1E3F]">
                                                    {item.salesman_status}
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

                {/* Screen 1 Concise "Trending Now" Spotlight (2 cards; Full Catalogue stays behind the button) */}
                {catalogueEnabled && !catalogueOpen && products.data.length > 0 && (
                    <section className="space-y-3">
                        <div className="flex items-center justify-between px-0.5">
                            <div>
                                <h2 className="text-sm font-extrabold text-[#151817] sm:text-base">
                                    Trending in Varanasi
                                </h2>
                                <p className="text-[11px] text-[#6E6760]">
                                    Tap any piece to view details or try in AI
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => openCatalogueSection(false)}
                                className="inline-flex items-center gap-1 text-xs font-bold hover:underline"
                                style={{ color: shop.brand_colour }}
                            >
                                See all ({products.total}) <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                            {products.data.slice(0, 3).map((p) => {
                                const isLiked = visit?.liked_codes.includes(p.code) ?? false;
                                return (
                                    <div
                                        key={p.code}
                                        className="group overflow-hidden rounded-[1.35rem] border border-[#EAE4D8] bg-white p-2 shadow-xs transition hover:shadow-md"
                                    >
                                        <div className="relative overflow-hidden rounded-[1rem] bg-[#F2EFE8]">
                                            <a href={p.url} className="block aspect-[3/4]">
                                                <img
                                                    src={p.photo_url}
                                                    alt={p.name}
                                                    loading="lazy"
                                                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                                                />
                                            </a>
                                            <button
                                                type="button"
                                                disabled={togglingCode === `${p.code}:like`}
                                                onClick={() => void toggleProductAction(p.code, 'like')}
                                                aria-label={`Like ${p.name}`}
                                                className="absolute top-2 right-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[#1A1718] shadow-xs"
                                            >
                                                <Heart
                                                    className={`h-3.5 w-3.5 ${
                                                        isLiked ? 'fill-rose-600 text-rose-600' : ''
                                                    }`}
                                                />
                                            </button>
                                            <span className="absolute bottom-2 left-2 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold text-[#141716] shadow-xs">
                                                {p.category ? p.category.replace('_', ' ') : 'Kashi Weave'}
                                            </span>
                                        </div>
                                        <div className="mt-2 px-1 pb-1">
                                            <a
                                                href={p.url}
                                                className="line-clamp-1 block text-xs font-bold text-[#151817] hover:underline sm:text-sm"
                                            >
                                                {p.name}
                                            </a>
                                            <div className="mt-0.5 flex items-center justify-between gap-1">
                                                <strong className="text-xs font-extrabold text-[#151817] sm:text-sm">
                                                    {displayPrice(p.price_inr)}
                                                </strong>
                                                <span className="font-mono text-[10px] text-[#787067]">{p.code}</span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                )}

                {/* SHOWROOM CATALOGUE (Opened Behind the Button!) */}
                {catalogueEnabled && catalogueOpen && (
                    <section id="catalogue-drawer" className="nm-card space-y-4 p-4 sm:p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h2 className="font-[var(--font-display)] text-lg font-extrabold text-[#151817]">
                                    Showroom Catalogue ({filteredVisibleProducts.length}
                                    {filteredVisibleProducts.length !== products.total ? ` of ${products.total}` : ''})
                                </h2>
                                <p className="text-xs text-[#6B645E]">
                                    Tap any garment to inspect craft details, shortlist, or drape in AI
                                </p>
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    aria-pressed={filtersOpen}
                                    onClick={() => setFiltersOpen((v) => !v)}
                                    className="nm-btn min-h-[38px] px-3 py-1 text-xs"
                                >
                                    <SlidersHorizontal className="h-3.5 w-3.5" style={{ color: shop.brand_colour }} />
                                    Filters
                                </button>
                                {wizardEnabled && (
                                    <button
                                        type="button"
                                        onClick={() => setCatalogueOpen(false)}
                                        className="nm-btn h-9 min-h-0 w-9 p-0"
                                        aria-label="Close catalogue"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Screen 2 Horizontal Category Pill Row (All | Saree | Lehenga | ...) */}
                        {filterOptions.categories.length > 0 && (
                            <div className="flex gap-2 overflow-x-auto pb-1">
                                <button
                                    type="button"
                                    onClick={() => applyFilters(minPrice, maxPrice, selectedColour, 'all')}
                                    className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition ${
                                        selectedCategory === 'all'
                                            ? 'shadow-xs'
                                            : 'border border-[#E6DFD2] bg-white text-[#4A4540]'
                                    }`}
                                    style={
                                        selectedCategory === 'all'
                                            ? { backgroundColor: shop.brand_colour, color: accentContrast }
                                            : undefined
                                    }
                                >
                                    All
                                </button>
                                {filterOptions.categories.map((cat) => {
                                    const active = selectedCategory === cat;
                                    return (
                                        <button
                                            key={cat}
                                            type="button"
                                            onClick={() => applyFilters(minPrice, maxPrice, selectedColour, cat)}
                                            className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold capitalize transition ${
                                                active
                                                    ? 'shadow-xs'
                                                    : 'border border-[#E6DFD2] bg-white text-[#4A4540]'
                                            }`}
                                            style={
                                                active
                                                    ? { backgroundColor: shop.brand_colour, color: accentContrast }
                                                    : undefined
                                            }
                                        >
                                            {cat.replace('_', ' ')}
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {/* Collapsible Clean Filters */}
                        {filtersOpen && (
                            <div className="nm-inset space-y-2.5 p-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold uppercase tracking-wide text-[#8B1E3F]">
                                        Budget, Colour &amp; Category
                                    </span>
                                    {(minPrice !== null ||
                                        maxPrice !== null ||
                                        selectedColour !== 'all' ||
                                        selectedCategory !== 'all') && (
                                        <button
                                            type="button"
                                            onClick={() => applyFilters(null, null, 'all', 'all')}
                                            className="text-xs font-bold text-[#8B1E3F] hover:underline"
                                        >
                                            Reset All
                                        </button>
                                    )}
                                </div>

                                <div className="flex gap-1.5 overflow-x-auto pb-1">
                                    {BUDGET_RANGES.map((range) => {
                                        const active = minPrice === range.min && maxPrice === range.max;
                                        return (
                                            <button
                                                key={range.label}
                                                type="button"
                                                onClick={() =>
                                                    applyFilters(range.min, range.max, selectedColour, selectedCategory)
                                                }
                                                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                                                    active
                                                        ? 'bg-[#8B1E3F] text-white shadow-xs'
                                                        : 'bg-white text-[#4F474C] hover:text-[#8B1E3F]'
                                                }`}
                                            >
                                                {range.label}
                                            </button>
                                        );
                                    })}
                                </div>

                                {filterOptions.colours.length > 0 && (
                                    <div className="flex gap-1.5 overflow-x-auto pb-1">
                                        <button
                                            type="button"
                                            onClick={() => applyFilters(minPrice, maxPrice, 'all', selectedCategory)}
                                            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                                                selectedColour === 'all'
                                                    ? 'bg-[#141115] text-white'
                                                    : 'bg-white text-[#4F474C]'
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
                                                    onClick={() =>
                                                        applyFilters(minPrice, maxPrice, col, selectedCategory)
                                                    }
                                                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                                                        active
                                                            ? 'bg-[#141115] text-white'
                                                            : 'bg-white text-[#4F474C]'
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
                                    <div className="flex gap-1.5 overflow-x-auto">
                                        <button
                                            type="button"
                                            onClick={() => applyFilters(minPrice, maxPrice, selectedColour, 'all')}
                                            className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                                                selectedCategory === 'all'
                                                    ? 'bg-[#F5EBD6] text-[#6F5010]'
                                                    : 'bg-white text-[#6B6168]'
                                            }`}
                                        >
                                            All Types
                                        </button>
                                        {filterOptions.categories.map((cat) => (
                                            <button
                                                key={cat}
                                                type="button"
                                                onClick={() => applyFilters(minPrice, maxPrice, selectedColour, cat)}
                                                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold capitalize ${
                                                    selectedCategory === cat
                                                        ? 'bg-[#F5EBD6] text-[#6F5010]'
                                                        : 'bg-white text-[#6B6168]'
                                                }`}
                                            >
                                                {cat.replace('_', ' ')}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Screen 2 Clean Editorial 2-Col / 3-Col Product Grid */}
                        {filteredVisibleProducts.length === 0 ? (
                            <p className="nm-inset p-6 text-center text-xs text-[#6B6168]">
                                No available pieces match your selected search or filters right now.
                            </p>
                        ) : (
                            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
                                {filteredVisibleProducts.map((p) => {
                                    const isLiked = visit?.liked_codes.includes(p.code) ?? false;
                                    const inCart = visit?.cart_codes.includes(p.code) ?? false;
                                    const lowStock =
                                        typeof p.stock_qty === 'number' &&
                                        p.stock_qty > 0 &&
                                        p.stock_qty <= (p.low_stock_threshold ?? 2);

                                    return (
                                        <div
                                            key={p.code}
                                            className="group flex flex-col justify-between overflow-hidden rounded-[1.35rem] border border-[#EAE4D8] bg-white p-2 shadow-xs transition hover:shadow-md sm:p-2.5"
                                        >
                                            <div>
                                                <div className="relative overflow-hidden rounded-[1rem] bg-[#F2EFE8]">
                                                    <a href={p.url} className="block aspect-[3/4]">
                                                        <img
                                                            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                                                            src={p.photo_url}
                                                            loading="lazy"
                                                            alt={p.name}
                                                        />
                                                    </a>
                                                    <button
                                                        type="button"
                                                        disabled={togglingCode === `${p.code}:like`}
                                                        onClick={() => void toggleProductAction(p.code, 'like')}
                                                        aria-label={`Like ${p.name}`}
                                                        className="absolute top-2 right-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/95 text-[#1A1718] shadow-xs transition active:scale-95"
                                                    >
                                                        <Heart
                                                            className={`h-3.5 w-3.5 ${
                                                                isLiked ? 'fill-rose-600 text-rose-600' : ''
                                                            }`}
                                                        />
                                                    </button>
                                                    <span
                                                        className={`absolute bottom-2 left-2 rounded-full px-2.5 py-0.5 text-[10px] font-bold shadow-xs ${
                                                            lowStock
                                                                ? 'bg-amber-400 text-[#151817]'
                                                                : 'bg-white/95 text-[#151817]'
                                                        }`}
                                                    >
                                                        {lowStock
                                                            ? `Only ${p.stock_qty} left`
                                                            : p.colour || p.category?.replace('_', ' ') || 'Kashi Weave'}
                                                    </span>
                                                </div>

                                                <div className="mt-2.5 space-y-0.5 px-1">
                                                    <a
                                                        href={p.url}
                                                        className="line-clamp-1 block text-xs font-bold text-[#151817] hover:underline sm:text-sm"
                                                    >
                                                        {p.name}
                                                    </a>
                                                    <div className="flex items-center justify-between gap-1.5">
                                                        <strong className="text-xs font-extrabold text-[#151817] sm:text-sm">
                                                            {displayPrice(p.price_inr)}
                                                        </strong>
                                                        <span className="font-mono text-[10px] font-semibold text-[#7A7167]">
                                                            {p.code}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="mt-2.5 flex items-center gap-1.5 px-0.5 pb-0.5">
                                                <button
                                                    type="button"
                                                    disabled={togglingCode === `${p.code}:cart`}
                                                    onClick={() => void toggleProductAction(p.code, 'cart')}
                                                    className={`min-h-[34px] flex-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                                                        inCart ? 'bg-[#141716] text-white' : 'shadow-xs'
                                                    }`}
                                                    style={
                                                        !inCart
                                                            ? { backgroundColor: shop.brand_colour, color: accentContrast }
                                                            : undefined
                                                    }
                                                >
                                                    {inCart ? '✓ In Tray' : '+ Add Tray'}
                                                </button>

                                                <a
                                                    href={`${p.url}#try-on`}
                                                    className="inline-flex h-[34px] items-center justify-center gap-1 rounded-full border border-[#E5DEC9] bg-[#FAF8F4] px-2.5 text-[11px] font-bold text-[#151817] hover:border-[#C89B2B]"
                                                    title="Open AI Try-On Page"
                                                >
                                                    <Sparkles className="h-3.5 w-3.5" style={{ color: shop.brand_colour }} />
                                                    <span className="hidden sm:inline">Try AI</span>
                                                </a>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        <Pages page={products} />
                    </section>
                )}
            </div>

            {/* Screen 1 & 2 Floating White Pill Bottom Navigation Dock */}
            <nav aria-label="Quick showroom actions" className="nm-bottom-bar mx-auto max-w-md px-2 py-1.5">
                <div className="flex items-center justify-around gap-1">
                    <button
                        type="button"
                        onClick={() => {
                            setCartOpen(false);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] font-bold transition ${
                            !catalogueOpen && !cartOpen && !chatOpen ? 'shadow-xs' : 'text-[#2C2824]'
                        }`}
                        style={
                            !catalogueOpen && !cartOpen && !chatOpen
                                ? { backgroundColor: shop.brand_colour, color: accentContrast }
                                : undefined
                        }
                    >
                        <Home className="h-4 w-4" />
                        <span>Home</span>
                    </button>

                    {catalogueEnabled && (
                        <button
                            type="button"
                            onClick={() => {
                                setCatalogueOpen((prev) => {
                                    const next = !prev;
                                    if (next) {
                                        window.setTimeout(() => {
                                            document
                                                .getElementById('catalogue-drawer')
                                                ?.scrollIntoView({ behavior: 'smooth' });
                                        }, 80);
                                    }
                                    return next;
                                });
                            }}
                            className={`flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] font-bold transition ${
                                catalogueOpen && !cartOpen && !chatOpen ? 'shadow-xs' : 'text-[#2C2824]'
                            }`}
                            style={
                                catalogueOpen && !cartOpen && !chatOpen
                                    ? { backgroundColor: shop.brand_colour, color: accentContrast }
                                    : undefined
                            }
                        >
                            <Grid2x2 className="h-4 w-4" />
                            <span>Catalogue</span>
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={() => {
                            if (!visit) {
                                requireOtpFocus('Verify your mobile number via OTP to manage your tray & pay via UPI.');
                                return;
                            }
                            setCartOpen((v) => !v);
                        }}
                        className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] font-bold transition ${
                            cartOpen ? 'shadow-xs' : 'text-[#2C2824]'
                        }`}
                        style={cartOpen ? { backgroundColor: shop.brand_colour, color: accentContrast } : undefined}
                    >
                        <ShoppingBag className="h-4 w-4" />
                        <span>Tray {visit ? `(${visit.cart_codes.length})` : ''}</span>
                    </button>

                    {anyChatEnabled && (
                        <button
                            type="button"
                            onClick={() => {
                                if (!visit) {
                                    requireOtpFocus('Verify your mobile number via OTP to chat with staff & family.');
                                    return;
                                }
                                setChatOpen((v) => !v);
                            }}
                            className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] font-bold transition ${
                                chatOpen ? 'shadow-xs' : 'text-[#2C2824]'
                            }`}
                            style={chatOpen ? { backgroundColor: shop.brand_colour, color: accentContrast } : undefined}
                        >
                            <MessageCircle className="h-4 w-4" />
                            <span>Chats</span>
                            {visit && visit.unread_from_salesman > 0 && (
                                <span className="absolute top-1 right-3 rounded-full bg-[#F7DF8D] px-1.5 text-[9px] font-extrabold text-[#141115]">
                                    {visit.unread_from_salesman}
                                </span>
                            )}
                        </button>
                    )}
                </div>
            </nav>

            {visit && counterPassOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
                    <div className="nm-card w-full max-w-sm p-6 text-center">
                        <div className="mb-3 flex items-center justify-between">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-[#8B1E3F]">
                                Counter &amp; Billing Pass
                            </span>
                            <button
                                type="button"
                                onClick={() => setCounterPassOpen(false)}
                                className="nm-btn h-8 min-h-0 w-8 p-0"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        <p className="font-mono text-2xl font-bold text-[#141115]">{visit.customer_code}</p>
                        <p className="mt-1 text-xs text-[#6B6168]">
                            Show at trial room or billing counter · {visit.cart_codes.length} item(s) in tray
                        </p>
                        <div className="nm-inset my-4 inline-flex p-4">
                            <QRCodeSVG value={visit.customer_code} size={156} fgColor="#141115" bgColor="#EBE5DA" />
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

            {visit && upiEnabled && (
                <UpiPaymentModal
                    open={cartUpiOpen}
                    onClose={() => setCartUpiOpen(false)}
                    shop={shop}
                    items={visit.cart_items.slice(0, 5).map((c) => ({
                        code: c.code,
                        name: c.name,
                        price_inr: c.price_inr,
                    }))}
                    busy={cartPayBusy}
                    onSubmitUpiPayment={(payload) => submitCartUpiOrder(payload)}
                />
            )}

            {visit && anyChatEnabled && (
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
