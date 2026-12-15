import { Head, Link } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowUpRight,
    BarChart3,
    Boxes,
    Check,
    CheckCircle2,
    Eye,
    EyeOff,
    Heart,
    IndianRupee,
    Minus,
    Phone,
    Plus,
    QrCode,
    RefreshCw,
    Save,
    ShoppingBag,
    SlidersHorizontal,
    Sparkles,
    Trash2,
    TrendingUp,
    Users,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState, type FormEvent } from 'react';
import AppShell from '@/components/AppShell';
import ClientPitchStudio, { type IndustryPresetOption } from '@/components/ClientPitchStudio';
import ImageLightbox, { type LightboxItem } from '@/components/ImageLightbox';
import {
    buildUpiPaymentUri,
    displayPrice,
    rupees,
    shopRequest,
    type ShopFeatureFlags,
    type ShopSettings,
} from '@/lib/showroom';

interface CustomerItemDetail {
    code: string;
    name: string;
    rack: string | null;
    price_inr: number;
    salesman_status?: string;
}

interface OwnerCustomerRecord {
    id: number;
    customer_code: string;
    name: string;
    phone: string;
    budget_label: string;
    preferred_colour: string | null;
    preferred_category: string | null;
    verified_at: string | null;
    last_active_at: string | null;
    messages_count: number;
    liked_items: CustomerItemDetail[];
    cart_items: CustomerItemDetail[];
    cart_value_inr: number;
}

interface AdminStockRow {
    code: string;
    barcode: string | null;
    name: string;
    category: string;
    audience: string | null;
    garment_type: string | null;
    colour: string | null;
    rack: string | null;
    price_inr: number;
    stock_qty: number;
    low_stock_threshold: number;
    stock_state: 'in_stock' | 'low_stock' | 'out_of_stock';
    available: boolean;
    has_photo: boolean;
    photo_source?: string;
    photo_url: string;
    tryons_count: number;
}

interface PendingCustomerPhoto {
    code: string;
    barcode: string | null;
    name: string;
    category?: string;
    rack: string | null;
    price_inr: number;
    photo_url: string;
    created_at?: string | null;
}

interface AdminPaymentOrderRow {
    id: number;
    code: string;
    product_name: string;
    customer_code: string;
    customer_name: string;
    customer_phone?: string | null;
    audience: string | null;
    quantity: number;
    unit_price_inr: number;
    decision: string;
    payment_method: 'upi_qr' | 'pay_at_counter' | string;
    payment_status: 'pending' | 'upi_submitted' | 'verified' | string;
    upi_txn_ref: string | null;
    notes: string | null;
    created_at: string | null;
}

interface InventoryInsightsPayload {
    headline: string;
    bullets: string[];
    restock_alerts: Array<{
        code: string;
        name: string;
        rack: string | null;
        stock_qty: number;
        available: boolean;
    }>;
    audience_breakdown: Array<{
        audience: string;
        confirmed_count: number;
        revenue_inr: number;
    }>;
    recent_confirmations: Array<{
        id: number;
        code: string;
        name: string;
        audience: string;
        garment_type: string | null;
        quantity: number;
        unit_price_inr: number;
        decision: string;
        customer_code: string | null;
        created_at: string | null;
    }>;
}

interface Props {
    shop: ShopSettings;
    storefrontUrl: string;
    kpis: {
        verified_visits: number;
        total_cart_items: number;
        total_likes: number;
        cart_value_inr: number;
        completed_tryons: number;
        whatsapp_clicks: number;
        confirmed_enquiries: number;
        confirmed_sales: number;
        sales_revenue_inr: number;
        monthly_usage: number;
        products_count: number;
        low_stock_count?: number;
        pending_upi_count?: number;
    };
    dailyTrend: Array<{ date: string; label: string; visits: number; tryons: number; sales: number }>;
    colourDemand: Array<{ colour: string; count: number }>;
    budgetDemand: Array<{ label: string; count: number }>;
    categoryDemand: Array<{ category: string; count: number }>;
    funnel: Array<{ stage: string; count: number }>;
    customers: OwnerCustomerRecord[];
    stockItems?: AdminStockRow[];
    pendingPhotos?: PendingCustomerPhoto[];
    upiOrders?: AdminPaymentOrderRow[];
    inventoryInsights?: InventoryInsightsPayload;
    industryPresets?: IndustryPresetOption[];
}

const DEFAULT_FLAGS: ShopFeatureFlags = {
    smart_tryon_wizard: true,
    catalogue_drawer: true,
    family_circle_chat: true,
    floor_salesman_chat: true,
    pairing_advisor: true,
    upi_online_payment: true,
    customer_snap_product: true,
    otp_gate_banner: true,
};

const FEATURE_META: Array<{ key: keyof ShopFeatureFlags; title: string; desc: string }> = [
    {
        key: 'smart_tryon_wizard',
        title: 'Guided 5-Step AI Try-On Studio',
        desc: 'Main home page try-on wizard (3-angle complex outfits & 1–3 item comparison)',
    },
    {
        key: 'catalogue_drawer',
        title: 'Showroom Catalogue Button & Grid',
        desc: 'Lets shoppers open and filter your published showroom catalogue',
    },
    {
        key: 'upi_online_payment',
        title: 'Online UPI QR Payment Checkout',
        desc: 'Dynamic NPCI UPI QR + GPay / PhonePe / Paytm deep-link checkout',
    },
    {
        key: 'family_circle_chat',
        title: 'Family Group & 1-on-1 Side Chat + Voting',
        desc: 'Private invite links, comparison polls, voice notes & graphical AI summaries',
    },
    {
        key: 'floor_salesman_chat',
        title: 'Floor Salesman Chat & Cabin Alerts',
        desc: 'Zero-PII customer code messaging with floor staff & trial cabin queue',
    },
    {
        key: 'pairing_advisor',
        title: '"What Suits With It?" AI Pairing Advisor',
        desc: 'Suggests matching bottoms, dupattas, jewellery & in-stock showroom items',
    },
    {
        key: 'customer_snap_product',
        title: 'Snap Unlisted Rack Garment',
        desc: 'Allows customers to photograph floor items not yet uploaded to POS',
    },
    {
        key: 'otp_gate_banner',
        title: 'Mobile OTP Pass Banner on Home',
        desc: 'Shows compact mobile OTP verification bar for saving trays & chats',
    },
];

export default function OwnerDashboard({
    shop,
    storefrontUrl,
    kpis,
    dailyTrend,
    colourDemand,
    budgetDemand,
    funnel,
    customers,
    stockItems: initialStock = [],
    pendingPhotos: initialPendingPhotos = [],
    upiOrders: initialUpiOrders = [],
    inventoryInsights: initialInsights,
    industryPresets = [],
}: Props) {
    const base = '/shops/' + shop.slug;

    const [activeTab, setActiveTab] = useState<'overview' | 'stock' | 'upi' | 'controls'>('overview');
    const [zoomItem, setZoomItem] = useState<LightboxItem | null>(null);

    // Insights
    const [insights, setInsights] = useState<InventoryInsightsPayload | undefined>(initialInsights);
    const [refreshingInsights, setRefreshingInsights] = useState(false);

    // Pending Customer Uploads Approval Queue
    const [pendingList, setPendingList] = useState<PendingCustomerPhoto[]>(initialPendingPhotos);
    const [pendingEdits, setPendingEdits] = useState<
        Record<string, { name: string; price_inr: string; rack: string }>
    >({});
    const [pendingBusyCode, setPendingBusyCode] = useState<string | null>(null);

    // Stock Management State
    const [stockList, setStockList] = useState<AdminStockRow[]>(initialStock);
    const [stockQuery, setStockQuery] = useState('');
    const [stockFilter, setStockFilter] = useState<'all' | 'low_stock' | 'out_of_stock' | 'in_stock'>('all');
    const [stockBusyCode, setStockBusyCode] = useState<string | null>(null);
    const [stockDrafts, setStockDrafts] = useState<
        Record<string, { price_inr: string; rack: string; stock_qty: string }>
    >({});
    const [addStockOpen, setAddStockOpen] = useState(false);
    const [newStock, setNewStock] = useState({
        code: '',
        name: '',
        category: 'saree',
        audience: 'female',
        colour: '',
        rack: '',
        price_inr: '',
        stock_qty: '3',
    });
    const [newStockPhoto, setNewStockPhoto] = useState<File | null>(null);
    const [addStockBusy, setAddStockBusy] = useState(false);
    const [stockNotice, setStockNotice] = useState('');
    const [stockError, setStockError] = useState('');

    // UPI & Payment Orders State
    const [upiId, setUpiId] = useState<string>(shop.upi_id || `${shop.slug.replace(/[^a-z0-9]/gi, '')}@upi`);
    const [upiPayeeName, setUpiPayeeName] = useState<string>(shop.upi_payee_name || shop.name);
    const [orders, setOrders] = useState<AdminPaymentOrderRow[]>(initialUpiOrders);
    const [verifyingId, setVerifyingId] = useState<number | null>(null);

    // Admin Feature Controls State
    const [flags, setFlags] = useState<ShopFeatureFlags>({
        ...DEFAULT_FLAGS,
        ...(shop.feature_flags ?? {}),
    });
    const [controlsSaving, setControlsSaving] = useState(false);
    const [controlsMsg, setControlsMsg] = useState('');
    const [controlsError, setControlsError] = useState('');

    // Customer Directory Search
    const [customerSearch, setCustomerSearch] = useState('');

    const refreshAiInsights = async () => {
        setRefreshingInsights(true);
        try {
            const fresh = await shopRequest<InventoryInsightsPayload>(`${base}/owner/ai-insights`);
            setInsights(fresh);
        } finally {
            setRefreshingInsights(false);
        }
    };

    const saveControlsAndUpi = async (nextFlags?: ShopFeatureFlags) => {
        const targetFlags = nextFlags ?? flags;
        setControlsSaving(true);
        setControlsError('');
        setControlsMsg('');
        try {
            const res = await shopRequest<{
                saved: boolean;
                upi_id: string | null;
                upi_payee_name: string;
                feature_flags: ShopFeatureFlags;
            }>(`${base}/admin/controls`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    upi_id: upiId.trim() || null,
                    upi_payee_name: upiPayeeName.trim() || null,
                    feature_flags: targetFlags,
                }),
            });
            setFlags(res.feature_flags);
            if (res.upi_id) setUpiId(res.upi_id);
            setUpiPayeeName(res.upi_payee_name);
            setControlsMsg('Saved live — customer showroom updated immediately.');
        } catch (ex) {
            setControlsError((ex as Error).message);
        } finally {
            setControlsSaving(false);
        }
    };

    const toggleFeature = async (key: keyof ShopFeatureFlags) => {
        const next = { ...flags, [key]: !flags[key] };
        setFlags(next);
        await saveControlsAndUpi(next);
    };

    const patchStockRow = async (code: string, payload: Record<string, unknown>) => {
        setStockBusyCode(code);
        setStockError('');
        try {
            const res = await shopRequest<{ saved: boolean; item: AdminStockRow }>(
                `${base}/admin/stock/${encodeURIComponent(code)}`,
                {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                },
            );
            setStockList((prev) => prev.map((r) => (r.code === code ? res.item : r)));
            setStockDrafts((prev) => {
                const copy = { ...prev };
                delete copy[code];
                return copy;
            });
            setStockNotice(`Updated ${res.item.code} (${res.item.stock_qty} in stock).`);
        } catch (ex) {
            setStockError((ex as Error).message);
        } finally {
            setStockBusyCode(null);
        }
    };

    const handleCreateStock = async (e: FormEvent) => {
        e.preventDefault();
        setAddStockBusy(true);
        setStockError('');
        try {
            const fd = new FormData();
            fd.set('code', newStock.code.trim());
            fd.set('name', newStock.name.trim());
            fd.set('category', newStock.category);
            fd.set('audience', newStock.audience);
            if (newStock.colour.trim()) fd.set('colour', newStock.colour.trim());
            if (newStock.rack.trim()) fd.set('rack', newStock.rack.trim());
            fd.set('price_inr', String(Number(newStock.price_inr) || 0));
            fd.set('stock_qty', String(Number(newStock.stock_qty) || 0));
            if (newStockPhoto) fd.set('photo', newStockPhoto);

            const res = await shopRequest<{ created: boolean; item: AdminStockRow }>(`${base}/admin/stock`, {
                method: 'POST',
                body: fd,
            });
            setStockList((prev) => [res.item, ...prev]);
            setNewStock({
                code: '',
                name: '',
                category: 'saree',
                audience: 'female',
                colour: '',
                rack: '',
                price_inr: '',
                stock_qty: '3',
            });
            setNewStockPhoto(null);
            setAddStockOpen(false);
            setStockNotice(`Added ${res.item.code} (${res.item.name}) to stock.`);
        } catch (ex) {
            setStockError((ex as Error).message);
        } finally {
            setAddStockBusy(false);
        }
    };

    const handleVerifyPayment = async (orderId: number, nextStatus: 'verified' | 'pending') => {
        setVerifyingId(orderId);
        try {
            const res = await shopRequest<{ saved: boolean; order: AdminPaymentOrderRow }>(
                `${base}/admin/payments/${orderId}`,
                {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ payment_status: nextStatus }),
                },
            );
            setOrders((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
        } finally {
            setVerifyingId(null);
        }
    };

    const reviewPendingUpload = async (item: PendingCustomerPhoto, decision: 'approve' | 'reject') => {
        const draft = pendingEdits[item.code] ?? {
            name: item.name,
            price_inr: String(item.price_inr || ''),
            rack: item.rack || '',
        };
        setPendingBusyCode(item.code);
        setStockError('');
        try {
            const res = await shopRequest<{
                approved: boolean;
                code: string;
                photo_source: string;
                product?: AdminStockRow;
            }>(`${base}/products/${encodeURIComponent(item.code)}/approve-photo`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    decision,
                    name: decision === 'approve' ? draft.name : undefined,
                    price_inr: decision === 'approve' && draft.price_inr !== '' ? Number(draft.price_inr) : undefined,
                    rack: decision === 'approve' && draft.rack !== '' ? draft.rack : undefined,
                }),
            });
            setPendingList((prev) => prev.filter((p) => p.code !== item.code));
            if (decision === 'approve' && res.approved) {
                setStockList((prev) =>
                    prev.map((row) =>
                        row.code === item.code
                            ? {
                                  ...row,
                                  name: draft.name.trim() || row.name,
                                  price_inr: draft.price_inr !== '' ? Number(draft.price_inr) : row.price_inr,
                                  rack: draft.rack.trim() || row.rack,
                                  available: true,
                                  photo_source: 'customer_approved',
                              }
                            : row,
                    ),
                );
                setStockNotice(`Confirmed ${item.code} — now published in showroom catalogue.`);
            } else {
                setStockList((prev) =>
                    prev.map((row) =>
                        row.code === item.code
                            ? { ...row, available: row.has_photo && row.price_inr > 0, photo_source: 'none' }
                            : row,
                    ),
                );
                setStockNotice(`Rejected pending upload ${item.code} — kept hidden from showroom catalogue.`);
            }
        } catch (ex) {
            setStockError((ex as Error).message);
        } finally {
            setPendingBusyCode(null);
        }
    };

    const discardStockRow = async (item: AdminStockRow) => {
        if (!window.confirm(`Discard & remove ${item.code} (${item.name}) from the catalogue permanently?`)) {
            return;
        }
        setStockBusyCode(item.code);
        setStockError('');
        try {
            await shopRequest<{ deleted: boolean; code: string }>(
                `${base}/products/${encodeURIComponent(item.code)}`,
                { method: 'DELETE' },
            );
            setStockList((prev) => prev.filter((r) => r.code !== item.code));
            setPendingList((prev) => prev.filter((p) => p.code !== item.code));
            setStockNotice(`Discarded ${item.code} (${item.name}) from showroom catalogue.`);
        } catch (ex) {
            setStockError((ex as Error).message);
        } finally {
            setStockBusyCode(null);
        }
    };

    const filteredStock = stockList.filter((item) => {
        if (stockFilter !== 'all' && item.stock_state !== stockFilter) {
            return false;
        }
        const q = stockQuery.trim().toLowerCase();
        if (!q) return true;
        return (
            item.code.toLowerCase().includes(q) ||
            item.name.toLowerCase().includes(q) ||
            (item.rack || '').toLowerCase().includes(q) ||
            (item.colour || '').toLowerCase().includes(q)
        );
    });

    const filteredCustomers = customers.filter((c) => {
        const q = customerSearch.trim().toLowerCase();
        if (!q) return true;
        return (
            c.customer_code.toLowerCase().includes(q) ||
            c.name.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q)
        );
    });

    const lowStockTotal = stockList.filter((s) => s.stock_state === 'low_stock' || s.stock_state === 'out_of_stock').length;
    const pendingUpiTotal = orders.filter((o) => o.payment_method === 'upi_qr' && o.payment_status === 'upi_submitted').length;

    const maxTrend = Math.max(1, ...dailyTrend.flatMap((d) => [d.visits, d.tryons, d.sales]));
    const maxColour = Math.max(1, ...colourDemand.map((c) => c.count));
    const maxBudget = Math.max(1, ...budgetDemand.map((b) => b.count));
    const maxFunnel = Math.max(1, ...funnel.map((f) => f.count));

    const previewUpiUri = buildUpiPaymentUri({
        upiId: upiId || 'showroom@upi',
        payeeName: upiPayeeName || shop.name,
        amountInr: 0,
        note: `${shop.name} Counter Payment`,
    });

    return (
        <AppShell active="owner">
            <Head title={`${shop.name} • Admin & Stock Console`} />

            {/* Compact Header */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#141115] sm:text-3xl">
                        {shop.name} — Admin Console
                    </h1>
                    <p className="text-xs text-[#6B6168]">
                        Control live features, stock quantities, UPI QR payments &amp; AI reorder insights
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Link href={`${base}/floor`} className="nm-btn min-h-[38px] px-3.5 py-1.5 text-xs">
                        <Users className="h-3.5 w-3.5 text-[#8B1E3F]" /> Floor Desk
                    </Link>
                    <Link href={`${base}/qr-tags`} className="nm-btn min-h-[38px] px-3.5 py-1.5 text-xs">
                        <QrCode className="h-3.5 w-3.5 text-[#8B1E3F]" /> Print QR Tags
                    </Link>
                    <a
                        href={storefrontUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="nm-btn-primary min-h-[38px] px-4 py-1.5 text-xs"
                    >
                        Live Showroom <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                </div>
            </div>

            {/* Tactile Soft-UI + Material 4-Tab Switcher (Uncluttered Navigation!) */}
            <div className="nm-inset mb-5 flex gap-1.5 overflow-x-auto p-1.5">
                {(
                    [
                        { id: 'overview' as const, label: 'Overview & AI', icon: Sparkles, badge: null },
                        {
                            id: 'stock' as const,
                            label: `Stock (${stockList.length})`,
                            icon: Boxes,
                            badge:
                                pendingList.length > 0
                                    ? `${pendingList.length} hold`
                                    : lowStockTotal > 0
                                      ? `${lowStockTotal} low`
                                      : null,
                        },
                        {
                            id: 'upi' as const,
                            label: 'UPI QR & Payments',
                            icon: QrCode,
                            badge: pendingUpiTotal > 0 ? `${pendingUpiTotal} new` : null,
                        },
                        {
                            id: 'controls' as const,
                            label: 'Branding & Features',
                            icon: SlidersHorizontal,
                            badge: null,
                        },
                    ]
                ).map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id)}
                            className={`inline-flex min-h-[42px] flex-1 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                                active
                                    ? 'nm-btn-primary rounded-xl'
                                    : 'text-[#4F474C] hover:bg-white/60 hover:text-[#141115]'
                            }`}
                        >
                            <Icon className="h-3.5 w-3.5" />
                            <span>{tab.label}</span>
                            {tab.badge && (
                                <span
                                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                                        active ? 'bg-[#F7DF8D] text-[#141115]' : 'bg-[#8B1E3F] text-white'
                                    }`}
                                >
                                    {tab.badge}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            {/* TAB 1: OVERVIEW & AI INSIGHTS */}
            {activeTab === 'overview' && (
                <div className="space-y-5">
                    {pendingList.length > 0 && (
                        <div className="nm-card-sm flex flex-wrap items-center justify-between gap-3 border-amber-300 bg-amber-50/90 px-4 py-3 text-xs">
                            <div>
                                <p className="font-extrabold uppercase tracking-wider text-amber-900">
                                    Customer Uploads On Hold ({pendingList.length})
                                </p>
                                <p className="text-[#4F474C]">
                                    Customers uploaded {pendingList.length} custom outfit image(s). They stay hidden from
                                    the showroom catalogue until you confirm price and approve listing.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setActiveTab('stock')}
                                className="nm-btn-primary min-h-[36px] px-4 py-1 text-xs"
                            >
                                Review &amp; Confirm ({pendingList.length})
                            </button>
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                        {[
                            { label: 'Walk-ins', value: kpis.verified_visits, icon: Users },
                            { label: 'AI Try-Ons', value: kpis.completed_tryons, icon: Sparkles },
                            { label: 'In Trays', value: `${kpis.total_cart_items} (${rupees(kpis.cart_value_inr)})`, icon: ShoppingBag },
                            { label: 'Likes', value: kpis.total_likes, icon: Heart },
                            { label: 'Low / Sold Out', value: lowStockTotal, icon: AlertTriangle },
                            { label: 'Confirmed Sales', value: `${kpis.confirmed_sales} (${rupees(kpis.sales_revenue_inr)})`, icon: TrendingUp },
                        ].map((stat) => {
                            const Icon = stat.icon;
                            return (
                                <div key={stat.label} className="nm-card-sm p-3.5">
                                    <div className="mb-1 flex items-center justify-between text-[#8B1E3F]">
                                        <span className="text-[11px] font-semibold text-[#6B6168]">{stat.label}</span>
                                        <Icon className="h-4 w-4" />
                                    </div>
                                    <p className="text-base font-extrabold text-[#141115] sm:text-lg">{stat.value}</p>
                                </div>
                            );
                        })}
                    </div>

                    {insights && (
                        <section className="nm-card space-y-4 p-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F] px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F7DF8D]">
                                        <Sparkles className="h-3 w-3" /> AI Inventory &amp; Reorder Brief
                                    </span>
                                    <h2 className="mt-1 text-base font-bold text-[#141115]">{insights.headline}</h2>
                                </div>
                                <button
                                    type="button"
                                    disabled={refreshingInsights}
                                    onClick={() => void refreshAiInsights()}
                                    className="nm-btn min-h-[38px] px-3.5 py-1.5 text-xs"
                                >
                                    <RefreshCw className={`h-3.5 w-3.5 ${refreshingInsights ? 'animate-spin' : ''}`} />
                                    Refresh AI Brief
                                </button>
                            </div>

                            <div className="grid gap-4 lg:grid-cols-12">
                                <div className="space-y-2 lg:col-span-6">
                                    {insights.bullets.map((b, i) => (
                                        <p
                                            key={i}
                                            className="nm-card-sm flex items-start gap-2 p-3 text-xs leading-relaxed text-[#24201F]"
                                        >
                                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                                            <span>{b}</span>
                                        </p>
                                    ))}
                                </div>

                                <div className="space-y-2 lg:col-span-3">
                                    <p className="text-xs font-bold text-[#141115]">Sales by Segment</p>
                                    <div className="grid grid-cols-2 gap-2">
                                        {insights.audience_breakdown.map((ab) => (
                                            <div key={ab.audience} className="nm-card-sm p-2.5 text-xs">
                                                <p className="text-[11px] font-semibold capitalize text-[#6B6168]">
                                                    {ab.audience}
                                                </p>
                                                <p className="font-bold text-[#141115]">{ab.confirmed_count} sold</p>
                                                <p className="text-[11px] font-bold text-[#8B1E3F]">
                                                    {rupees(ab.revenue_inr)}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="space-y-2 lg:col-span-3">
                                    <div className="flex items-center justify-between">
                                        <p className="flex items-center gap-1 text-xs font-bold text-[#141115]">
                                            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                                            Restock Alerts
                                        </p>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setStockFilter('low_stock');
                                                setActiveTab('stock');
                                            }}
                                            className="text-[11px] font-bold text-[#8B1E3F] hover:underline"
                                        >
                                            Manage →
                                        </button>
                                    </div>
                                    {insights.restock_alerts.length === 0 ? (
                                        <p className="nm-card-sm p-3 text-xs font-semibold text-emerald-800">
                                            All SKUs have healthy stock.
                                        </p>
                                    ) : (
                                        <div className="max-h-40 space-y-1.5 overflow-y-auto">
                                            {insights.restock_alerts.map((r) => (
                                                <div
                                                    key={r.code}
                                                    className="nm-card-sm flex items-center justify-between px-2.5 py-2 text-[11px]"
                                                >
                                                    <span className="truncate font-semibold text-[#141115]">
                                                        <strong className="font-mono text-[#8B1E3F]">{r.code}</strong> ·{' '}
                                                        {r.name}
                                                    </span>
                                                    <span className="ml-2 shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                                        {r.stock_qty === 0 ? 'Sold Out' : `${r.stock_qty} left`}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </section>
                    )}

                    {/* Charts + Showroom Entry QR */}
                    <div className="grid gap-4 lg:grid-cols-12">
                        <div className="nm-card p-5 lg:col-span-5">
                            <div className="mb-3 flex items-center justify-between">
                                <h2 className="flex items-center gap-2 text-sm font-bold text-[#141115]">
                                    <BarChart3 className="h-4 w-4 text-[#8B1E3F]" />
                                    7-Day Activity
                                </h2>
                                <div className="flex items-center gap-2.5 text-[10px] font-semibold text-[#5B5258]">
                                    <span className="inline-flex items-center gap-1">
                                        <span className="h-2 w-2 rounded-full bg-[#8B1E3F]" /> Visits
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                        <span className="h-2 w-2 rounded-full bg-[#C89B2B]" /> Try-ons
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                        <span className="h-2 w-2 rounded-full bg-[#15803D]" /> Sales
                                    </span>
                                </div>
                            </div>
                            <svg viewBox="0 0 360 150" className="h-44 w-full" role="img" aria-label="7-Day Activity">
                                <line x1="16" y1="125" x2="344" y2="125" stroke="#D9D0C1" strokeWidth="1" />
                                {dailyTrend.map((day, i) => {
                                    const xBase = 24 + i * 46;
                                    const hVisit = Math.max(3, (day.visits / maxTrend) * 95);
                                    const hTry = Math.max(3, (day.tryons / maxTrend) * 95);
                                    const hSale = Math.max(3, (day.sales / maxTrend) * 95);
                                    return (
                                        <g key={day.date}>
                                            <rect x={xBase} y={125 - hVisit} width="9" height={hVisit} rx="3" fill="#8B1E3F" />
                                            <rect x={xBase + 11} y={125 - hTry} width="9" height={hTry} rx="3" fill="#C89B2B" />
                                            <rect x={xBase + 22} y={125 - hSale} width="9" height={hSale} rx="3" fill="#15803D" />
                                            <text x={xBase + 15} y="142" textAnchor="middle" fontSize="10" fill="#6B6168">
                                                {day.label}
                                            </text>
                                        </g>
                                    );
                                })}
                            </svg>
                        </div>

                        <div className="nm-card space-y-3 p-5 lg:col-span-4">
                            <h2 className="text-sm font-bold text-[#141115]">Funnel &amp; Popular Demand</h2>
                            <div className="space-y-2">
                                {funnel.map((step) => (
                                    <div key={step.stage} className="space-y-1">
                                        <div className="flex justify-between text-xs font-semibold">
                                            <span className="text-[#4F474C]">{step.stage}</span>
                                            <span className="text-[#141115]">{step.count}</span>
                                        </div>
                                        <div className="nm-inset h-2.5 overflow-hidden p-0">
                                            <div
                                                className="h-full rounded-full bg-gradient-to-r from-[#8B1E3F] to-[#C89B2B]"
                                                style={{
                                                    width: `${Math.max(4, Math.round((step.count / maxFunnel) * 100))}%`,
                                                }}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                            {colourDemand.length > 0 && (
                                <div className="border-t border-[#E4DDD0] pt-2 text-xs">
                                    <p className="mb-1 font-bold text-[#141115]">Top Colours</p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {colourDemand.map((c) => (
                                            <span
                                                key={c.colour}
                                                className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold shadow-2xs"
                                            >
                                                {c.colour} ({Math.round((c.count / maxColour) * 100)}%)
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {budgetDemand.some((b) => b.count > 0) && (
                                <div className="text-xs">
                                    <p className="mb-1 font-bold text-[#141115]">Budget Mix</p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {budgetDemand
                                            .filter((b) => b.count > 0)
                                            .map((b) => (
                                                <span
                                                    key={b.label}
                                                    className="rounded-full bg-[#F5EBD6] px-2.5 py-0.5 text-[11px] font-bold text-[#6F5010]"
                                                >
                                                    {b.label}: {b.count} ({Math.round((b.count / maxBudget) * 100)}%)
                                                </span>
                                            ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="nm-card flex flex-col items-center justify-between p-5 text-center lg:col-span-3">
                            <div>
                                <p className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-[#8B1E3F]">
                                    <QrCode className="h-3.5 w-3.5" /> Showroom Entry QR
                                </p>
                                <p className="mt-0.5 text-xs text-[#6B6168]">
                                    {shop.credit_balance} AI credits left ({kpis.monthly_usage}/{shop.monthly_limit} used)
                                </p>
                            </div>
                            <div className="nm-inset my-3 p-3">
                                <QRCodeSVG value={storefrontUrl} size={124} fgColor="#141115" bgColor="#EBE5DA" />
                            </div>
                            <p className="max-w-full truncate font-mono text-[10px] text-[#6B6168]">{storefrontUrl}</p>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 2: STOCK MANAGEMENT */}
            {activeTab === 'stock' && (
                <section className="nm-card space-y-4 p-4 sm:p-5">
                    {pendingList.length > 0 && (
                        <div className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50/85 p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900">
                                        Pending Owner Confirmation ({pendingList.length})
                                    </p>
                                    <h3 className="text-sm font-bold text-[#141115]">
                                        Held Customer Uploads — Approve Before Listing in Catalogue
                                    </h3>
                                </div>
                            </div>
                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                {pendingList.map((item) => {
                                    const draft = pendingEdits[item.code] ?? {
                                        name: item.name,
                                        price_inr: String(item.price_inr || ''),
                                        rack: item.rack || '',
                                    };
                                    return (
                                        <div
                                            key={item.code}
                                            className="space-y-2.5 rounded-2xl border border-amber-200 bg-white p-3"
                                        >
                                            <div className="flex items-center gap-3">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setZoomItem({
                                                            title: `${item.code} · ${item.name}`,
                                                            subtitle: 'Customer Custom Upload · On Hold',
                                                            generatedUrl: item.photo_url,
                                                        })
                                                    }
                                                    className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-[#161013]"
                                                    title="Tap to inspect photo"
                                                >
                                                    <img
                                                        src={item.photo_url}
                                                        alt={item.name}
                                                        className="h-full w-full object-cover"
                                                    />
                                                </button>
                                                <div className="min-w-0">
                                                    <p className="truncate font-mono text-[11px] font-bold text-[#8B1E3F]">
                                                        {item.code}
                                                    </p>
                                                    <p className="truncate text-xs font-bold text-[#141115]">
                                                        {item.name}
                                                    </p>
                                                    <p className="truncate text-[11px] text-[#6B6168]">
                                                        {item.price_inr > 0
                                                            ? displayPrice(item.price_inr)
                                                            : 'Price not set'}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                                                <input
                                                    type="text"
                                                    value={draft.name}
                                                    onChange={(e) =>
                                                        setPendingEdits((prev) => ({
                                                            ...prev,
                                                            [item.code]: { ...draft, name: e.target.value },
                                                        }))
                                                    }
                                                    placeholder="Outfit Name"
                                                    className="col-span-2 rounded-lg border border-[#DFD4C5] bg-[#FAF7F2] px-2 py-1"
                                                />
                                                <input
                                                    type="number"
                                                    min={0}
                                                    value={draft.price_inr}
                                                    onChange={(e) =>
                                                        setPendingEdits((prev) => ({
                                                            ...prev,
                                                            [item.code]: { ...draft, price_inr: e.target.value },
                                                        }))
                                                    }
                                                    placeholder="Price ₹"
                                                    className="rounded-lg border border-[#DFD4C5] bg-[#FAF7F2] px-2 py-1"
                                                />
                                                <input
                                                    type="text"
                                                    value={draft.rack}
                                                    onChange={(e) =>
                                                        setPendingEdits((prev) => ({
                                                            ...prev,
                                                            [item.code]: { ...draft, rack: e.target.value },
                                                        }))
                                                    }
                                                    placeholder="Rack / Shelf"
                                                    className="rounded-lg border border-[#DFD4C5] bg-[#FAF7F2] px-2 py-1"
                                                />
                                            </div>
                                            <div className="flex gap-1.5">
                                                <button
                                                    type="button"
                                                    disabled={pendingBusyCode === item.code}
                                                    onClick={() => void reviewPendingUpload(item, 'approve')}
                                                    className="flex-1 rounded-full bg-emerald-700 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                                                >
                                                    Confirm &amp; List
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={pendingBusyCode === item.code}
                                                    onClick={() => void reviewPendingUpload(item, 'reject')}
                                                    className="rounded-full border border-red-300 px-3 py-1.5 text-[11px] font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                                                >
                                                    Reject
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div>
                            <h2 className="text-base font-bold text-[#141115]">
                                Live Stock &amp; Rack Management ({filteredStock.length})
                            </h2>
                            <p className="text-xs text-[#6B6168]">
                                Adjust quantities with 1 tap, edit price/shelf inline, or restock sold-out SKUs
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setAddStockOpen((v) => !v)}
                                className="nm-btn-primary min-h-[38px] px-4 py-1.5 text-xs"
                            >
                                <Plus className="h-3.5 w-3.5" /> Add Stock Item
                            </button>
                            <Link href={base} className="nm-btn min-h-[38px] px-3.5 py-1.5 text-xs">
                                Bulk / POS Sync
                            </Link>
                        </div>
                    </div>

                    {stockNotice && (
                        <p className="nm-card-sm flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-emerald-900">
                            <Check className="h-4 w-4 text-emerald-700" /> {stockNotice}
                        </p>
                    )}
                    {stockError && (
                        <p className="rounded-2xl bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700">{stockError}</p>
                    )}

                    {/* Quick Add Stock Form */}
                    {addStockOpen && (
                        <form onSubmit={(e) => void handleCreateStock(e)} className="nm-inset grid gap-2.5 p-4 sm:grid-cols-12">
                            <input
                                type="text"
                                required
                                placeholder="Code (e.g. BAN-901)"
                                value={newStock.code}
                                onChange={(e) => setNewStock((s) => ({ ...s, code: e.target.value }))}
                                className="nm-input bg-white font-mono text-xs sm:col-span-3"
                            />
                            <input
                                type="text"
                                required
                                placeholder="Garment Name"
                                value={newStock.name}
                                onChange={(e) => setNewStock((s) => ({ ...s, name: e.target.value }))}
                                className="nm-input bg-white text-xs sm:col-span-5"
                            />
                            <select
                                value={newStock.category}
                                onChange={(e) => setNewStock((s) => ({ ...s, category: e.target.value }))}
                                className="nm-input bg-white text-xs sm:col-span-2"
                            >
                                <option value="saree">Saree</option>
                                <option value="bridal_lehenga">Bridal Lehenga</option>
                                <option value="salwar_suit">Salwar Suit</option>
                                <option value="kurti">Kurti</option>
                                <option value="western">Western / Suit</option>
                                <option value="other">Sherwani / Other</option>
                            </select>
                            <select
                                value={newStock.audience}
                                onChange={(e) => setNewStock((s) => ({ ...s, audience: e.target.value }))}
                                className="nm-input bg-white text-xs sm:col-span-2"
                            >
                                <option value="female">Female</option>
                                <option value="male">Male</option>
                                <option value="teenage">Teenage</option>
                                <option value="kids">Kids</option>
                            </select>
                            <input
                                type="text"
                                placeholder="Colour"
                                value={newStock.colour}
                                onChange={(e) => setNewStock((s) => ({ ...s, colour: e.target.value }))}
                                className="nm-input bg-white text-xs sm:col-span-3"
                            />
                            <input
                                type="text"
                                placeholder="Rack / Shelf (e.g. R-4)"
                                value={newStock.rack}
                                onChange={(e) => setNewStock((s) => ({ ...s, rack: e.target.value }))}
                                className="nm-input bg-white text-xs sm:col-span-2"
                            />
                            <input
                                type="number"
                                min={0}
                                required
                                placeholder="Price ₹"
                                value={newStock.price_inr}
                                onChange={(e) => setNewStock((s) => ({ ...s, price_inr: e.target.value }))}
                                className="nm-input bg-white text-xs sm:col-span-2"
                            />
                            <input
                                type="number"
                                min={0}
                                required
                                placeholder="Qty"
                                value={newStock.stock_qty}
                                onChange={(e) => setNewStock((s) => ({ ...s, stock_qty: e.target.value }))}
                                className="nm-input bg-white text-xs sm:col-span-2"
                            />
                            <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={(e) => setNewStockPhoto(e.target.files?.[0] ?? null)}
                                className="nm-input bg-white text-[11px] sm:col-span-3"
                            />
                            <div className="flex justify-end gap-2 sm:col-span-12">
                                <button
                                    type="button"
                                    onClick={() => setAddStockOpen(false)}
                                    className="nm-btn min-h-[38px] px-4 text-xs"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={addStockBusy}
                                    className="nm-btn-primary min-h-[38px] px-5 text-xs"
                                >
                                    {addStockBusy ? 'Adding…' : 'Save New Stock'}
                                </button>
                            </div>
                        </form>
                    )}

                    {/* Search & Filter Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <input
                            type="search"
                            value={stockQuery}
                            onChange={(e) => setStockQuery(e.target.value)}
                            placeholder="Search code, garment name, rack or colour..."
                            className="nm-input min-w-[220px] flex-1 text-xs"
                        />
                        <div className="flex flex-wrap gap-1.5">
                            {(
                                [
                                    { id: 'all' as const, label: 'All' },
                                    { id: 'low_stock' as const, label: 'Low Stock' },
                                    { id: 'out_of_stock' as const, label: 'Sold Out' },
                                    { id: 'in_stock' as const, label: 'Healthy' },
                                ]
                            ).map((f) => (
                                <button
                                    key={f.id}
                                    type="button"
                                    onClick={() => setStockFilter(f.id)}
                                    className={`min-h-[36px] rounded-full px-3 py-1 text-xs font-bold ${
                                        stockFilter === f.id ? 'nm-btn-primary min-h-[36px]' : 'nm-btn min-h-[36px]'
                                    }`}
                                >
                                    {f.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Mobile-Friendly Tactile Stock Cards */}
                    <div className="grid gap-3 md:grid-cols-2">
                        {filteredStock.map((item) => {
                            const draft = stockDrafts[item.code];
                            const busy = stockBusyCode === item.code;
                            return (
                                <div key={item.code} className="nm-card-sm flex flex-col justify-between gap-3 p-3.5">
                                    <div className="flex items-start gap-3">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setZoomItem({
                                                    title: `${item.code} · ${item.name}`,
                                                    subtitle: `${item.rack || 'Main Rack'} · ${displayPrice(item.price_inr)}`,
                                                    generatedUrl: item.photo_url,
                                                })
                                            }
                                            className="h-16 w-16 shrink-0 cursor-zoom-in overflow-hidden rounded-2xl bg-[#161013]"
                                            title="Tap to zoom garment photo"
                                        >
                                            <img
                                                src={item.photo_url}
                                                alt={item.name}
                                                className="h-full w-full object-cover"
                                            />
                                        </button>

                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                                                <span className="font-mono text-xs font-extrabold text-[#8B1E3F]">
                                                    {item.code}
                                                </span>
                                                <span
                                                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                                        item.stock_state === 'out_of_stock'
                                                            ? 'bg-red-100 text-red-900'
                                                            : item.stock_state === 'low_stock'
                                                              ? 'bg-amber-100 text-amber-900'
                                                              : 'bg-emerald-100 text-emerald-900'
                                                    }`}
                                                >
                                                    {item.stock_qty <= 0
                                                        ? 'Sold Out (0)'
                                                        : item.stock_state === 'low_stock'
                                                          ? `Low Stock (${item.stock_qty})`
                                                          : `In Stock (${item.stock_qty})`}
                                                </span>
                                            </div>
                                            <p className="truncate text-sm font-bold text-[#141115]">{item.name}</p>
                                            <p className="text-[11px] text-[#6B6168]">
                                                {item.category.replace('_', ' ')}
                                                {item.audience ? ` · ${item.audience}` : ''}
                                                {item.colour ? ` · ${item.colour}` : ''} · {item.tryons_count} try-ons
                                            </p>
                                        </div>
                                    </div>

                                    {/* Quick Quantity Stepper + Inline Price / Rack / Visibility */}
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4DDD0] pt-2.5">
                                        <div className="flex items-center gap-1">
                                            <button
                                                type="button"
                                                disabled={busy || item.stock_qty <= 0}
                                                onClick={() => void patchStockRow(item.code, { adjust_delta: -1 })}
                                                className="nm-btn h-8 min-h-0 w-8 p-0 text-xs"
                                                title="Decrease stock by 1"
                                            >
                                                <Minus className="h-3.5 w-3.5" />
                                            </button>
                                            <span className="nm-inset min-w-[42px] px-2 py-1 text-center font-mono text-xs font-extrabold">
                                                {item.stock_qty}
                                            </span>
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={() => void patchStockRow(item.code, { adjust_delta: 1 })}
                                                className="nm-btn h-8 min-h-0 w-8 p-0 text-xs"
                                                title="Increase stock by 1"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={() => void patchStockRow(item.code, { adjust_delta: 5 })}
                                                className="nm-btn min-h-[32px] px-2.5 py-1 text-[11px] text-emerald-800"
                                            >
                                                +5
                                            </button>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={() =>
                                                    void patchStockRow(item.code, { available: !item.available })
                                                }
                                                className={`inline-flex min-h-[32px] items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold ${
                                                    item.available
                                                        ? 'bg-emerald-700 text-white'
                                                        : 'bg-stone-300 text-stone-800'
                                                }`}
                                                title={
                                                    item.available
                                                        ? 'Listed — tap to hide from customer catalogue'
                                                        : 'Hidden — tap to list in customer catalogue'
                                                }
                                            >
                                                {item.available ? (
                                                    <>
                                                        <Eye className="h-3 w-3" /> Live (Hide)
                                                    </>
                                                ) : (
                                                    <>
                                                        <EyeOff className="h-3 w-3" /> Hidden (Show)
                                                    </>
                                                )}
                                            </button>

                                            <button
                                                type="button"
                                                disabled={busy}
                                                onClick={() => void discardStockRow(item)}
                                                className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-red-300 bg-white px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                                                title="Discard & delete product permanently"
                                            >
                                                <Trash2 className="h-3 w-3" /> Discard
                                            </button>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-12 gap-1.5 text-xs">
                                        <input
                                            type="number"
                                            min={0}
                                            value={draft?.price_inr ?? String(item.price_inr)}
                                            onChange={(e) =>
                                                setStockDrafts((prev) => ({
                                                    ...prev,
                                                    [item.code]: {
                                                        price_inr: e.target.value,
                                                        rack: prev[item.code]?.rack ?? (item.rack || ''),
                                                        stock_qty: prev[item.code]?.stock_qty ?? String(item.stock_qty),
                                                    },
                                                }))
                                            }
                                            placeholder="Price ₹"
                                            className="nm-input col-span-5 min-h-[36px] py-1 text-xs"
                                        />
                                        <input
                                            type="text"
                                            value={draft?.rack ?? (item.rack || '')}
                                            onChange={(e) =>
                                                setStockDrafts((prev) => ({
                                                    ...prev,
                                                    [item.code]: {
                                                        price_inr: prev[item.code]?.price_inr ?? String(item.price_inr),
                                                        rack: e.target.value,
                                                        stock_qty: prev[item.code]?.stock_qty ?? String(item.stock_qty),
                                                    },
                                                }))
                                            }
                                            placeholder="Rack / Shelf"
                                            className="nm-input col-span-4 min-h-[36px] py-1 text-xs"
                                        />
                                        <button
                                            type="button"
                                            disabled={busy || !draft}
                                            onClick={() =>
                                                draft &&
                                                void patchStockRow(item.code, {
                                                    price_inr: Number(draft.price_inr) || 0,
                                                    rack: draft.rack,
                                                })
                                            }
                                            className="nm-btn-primary col-span-3 min-h-[36px] px-2 py-1 text-[11px] disabled:opacity-45"
                                        >
                                            <Save className="h-3 w-3" /> Save
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            {/* TAB 3: ONLINE UPI QR & PAYMENT ORDERS */}
            {activeTab === 'upi' && (
                <div className="grid gap-5 lg:grid-cols-12">
                    <section className="nm-card space-y-4 p-5 lg:col-span-5">
                        <div>
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#8B1E3F]/10 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#8B1E3F]">
                                <QrCode className="h-3 w-3" /> Online UPI QR Setup
                            </span>
                            <h2 className="mt-1 text-base font-bold text-[#141115]">Shop UPI VPA &amp; Counter QR</h2>
                            <p className="text-xs text-[#6B6168]">
                                Customers automatically get an exact-amount UPI QR at checkout using this UPI ID.
                            </p>
                        </div>

                        <div className="space-y-2.5 text-xs">
                            <div>
                                <label className="mb-1 block font-bold text-[#3D3539]">
                                    Merchant UPI ID / VPA (GPay / PhonePe / Paytm / Bank)
                                </label>
                                <input
                                    type="text"
                                    value={upiId}
                                    onChange={(e) => setUpiId(e.target.value)}
                                    placeholder="e.g. yourstore@upi or merchant@okaxis"
                                    className="nm-input w-full font-mono text-xs"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block font-bold text-[#3D3539]">Payee Display Name</label>
                                <input
                                    type="text"
                                    value={upiPayeeName}
                                    onChange={(e) => setUpiPayeeName(e.target.value)}
                                    placeholder={shop.name}
                                    className="nm-input w-full text-xs"
                                />
                            </div>
                            <button
                                type="button"
                                disabled={controlsSaving}
                                onClick={() => void saveControlsAndUpi()}
                                className="nm-btn-primary w-full text-xs"
                            >
                                <Save className="h-3.5 w-3.5" />
                                {controlsSaving ? 'Saving UPI Settings…' : 'Save Shop UPI Settings'}
                            </button>
                            {controlsMsg && <p className="font-bold text-emerald-800">{controlsMsg}</p>}
                            {controlsError && <p className="font-bold text-red-700">{controlsError}</p>}
                        </div>

                        <div className="nm-inset flex flex-col items-center p-4 text-center">
                            <div className="rounded-2xl bg-white p-3 shadow-xs">
                                <QRCodeSVG value={previewUpiUri} size={156} fgColor="#141115" bgColor="#FFFFFF" />
                            </div>
                            <p className="mt-2 font-mono text-xs font-bold text-[#8B1E3F]">{upiId || 'Not set'}</p>
                            <p className="text-[11px] text-[#6B6168]">Live Counter UPI QR Preview</p>
                        </div>
                    </section>

                    <section className="nm-card space-y-3 p-5 lg:col-span-7">
                        <div className="flex items-center justify-between">
                            <div>
                                <h2 className="text-base font-bold text-[#141115]">
                                    UPI &amp; Showroom Purchase Orders ({orders.length})
                                </h2>
                                <p className="text-xs text-[#6B6168]">
                                    Verify customer UPI UTR references &amp; track confirmed purchases
                                </p>
                            </div>
                            <IndianRupee className="h-5 w-5 text-[#8B1E3F]" />
                        </div>

                        {orders.length === 0 ? (
                            <p className="nm-inset p-6 text-center text-xs text-[#6B6168]">
                                No purchase confirmations yet. Orders paid via UPI QR or confirmed at counter appear
                                here automatically.
                            </p>
                        ) : (
                            <div className="space-y-2.5">
                                {orders.map((ord) => (
                                    <div
                                        key={ord.id}
                                        className="nm-card-sm flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs"
                                    >
                                        <div className="space-y-0.5">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="font-mono font-extrabold text-[#8B1E3F]">
                                                    {ord.code}
                                                </span>
                                                <span className="font-bold text-[#141115]">{ord.product_name}</span>
                                                <span className="rounded-full bg-white px-2 py-0.5 font-bold text-[#141115]">
                                                    {displayPrice(ord.unit_price_inr)}
                                                </span>
                                            </div>
                                            <p className="text-[11px] text-[#5B5258]">
                                                Customer: <strong>{ord.customer_name}</strong> ({ord.customer_code})
                                                {ord.audience ? ` · ${ord.audience}` : ''}
                                            </p>
                                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                                <span
                                                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                                        ord.payment_method === 'upi_qr'
                                                            ? 'bg-indigo-100 text-indigo-900'
                                                            : 'bg-stone-200 text-stone-800'
                                                    }`}
                                                >
                                                    {ord.payment_method === 'upi_qr' ? 'UPI QR' : 'Counter / Hold'}
                                                </span>
                                                <span
                                                    className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                                        ord.payment_status === 'verified'
                                                            ? 'bg-emerald-100 text-emerald-900'
                                                            : ord.payment_status === 'upi_submitted'
                                                              ? 'bg-amber-100 text-amber-900'
                                                              : 'bg-stone-100 text-stone-700'
                                                    }`}
                                                >
                                                    {ord.payment_status.replace('_', ' ')}
                                                </span>
                                                {ord.upi_txn_ref && (
                                                    <span className="font-mono text-[11px] font-bold text-[#141115]">
                                                        UTR: {ord.upi_txn_ref}
                                                    </span>
                                                )}
                                            </div>
                                            {ord.notes && (
                                                <p className="text-[11px] italic text-[#6B6168]">Note: {ord.notes}</p>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-1.5">
                                            {ord.payment_status !== 'verified' ? (
                                                <button
                                                    type="button"
                                                    disabled={verifyingId === ord.id}
                                                    onClick={() => void handleVerifyPayment(ord.id, 'verified')}
                                                    className="nm-btn-primary min-h-[34px] px-3.5 py-1 text-[11px]"
                                                >
                                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                                    {verifyingId === ord.id ? 'Verifying…' : 'Verify Paid'}
                                                </button>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-3 py-1 text-[11px] font-bold text-white">
                                                    <Check className="h-3.5 w-3.5" /> Verified
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                </div>
            )}

            {/* TAB 4: ADMIN FEATURE CONTROLS & CUSTOMER DIRECTORY */}
            {activeTab === 'controls' && (
                <div className="space-y-5">
                    <ClientPitchStudio
                        shopSlug={shop.slug}
                        storefrontUrl={storefrontUrl}
                        initialName={shop.name}
                        initialColour={shop.brand_colour}
                        initialTagline={shop.brand_tagline ?? null}
                        initialWhatsapp={shop.whatsapp_number ?? null}
                        initialPreset={shop.industry_preset ?? 'ethnic_bridal'}
                        presets={industryPresets}
                        onFlagsChanged={(next) => setFlags({ ...DEFAULT_FLAGS, ...next })}
                    />
                    <section className="nm-card space-y-4 p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#8B1E3F]/10 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#8B1E3F]">
                                    <SlidersHorizontal className="h-3 w-3" /> Live Feature Toggles
                                </span>
                                <h2 className="mt-1 text-base font-bold text-[#141115]">
                                    Admin Showroom Feature Control
                                </h2>
                                <p className="text-xs text-[#6B6168]">
                                    Turn any storefront capability ON or OFF — updates customer phones instantly
                                </p>
                            </div>
                            {controlsMsg && (
                                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900">
                                    ✓ {controlsMsg}
                                </span>
                            )}
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            {FEATURE_META.map((feat) => {
                                const enabled = Boolean(flags[feat.key]);
                                return (
                                    <button
                                        key={feat.key}
                                        type="button"
                                        role="switch"
                                        aria-checked={enabled}
                                        disabled={controlsSaving}
                                        onClick={() => void toggleFeature(feat.key)}
                                        className="nm-card-sm flex items-center justify-between gap-3 p-3.5 text-left transition active:scale-[0.99]"
                                    >
                                        <div className="min-w-0">
                                            <p className="text-xs font-bold text-[#141115] sm:text-sm">{feat.title}</p>
                                            <p className="mt-0.5 text-[11px] text-[#6B6168]">{feat.desc}</p>
                                        </div>
                                        <span
                                            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition ${
                                                enabled ? 'bg-[#8B1E3F]' : 'nm-inset bg-[#D9D1C5]'
                                            }`}
                                        >
                                            <span
                                                className={`h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                                                    enabled ? 'translate-x-5' : 'translate-x-0'
                                                }`}
                                            />
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </section>

                    <section className="nm-card space-y-3 p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="text-base font-bold text-[#141115]">
                                    Verified Customer Directory ({filteredCustomers.length})
                                </h2>
                                <p className="text-xs text-[#6B6168]">
                                    Owner-only directory (hidden from floor salesmen)
                                </p>
                            </div>
                            <input
                                type="search"
                                value={customerSearch}
                                onChange={(e) => setCustomerSearch(e.target.value)}
                                placeholder="Search name, mobile or CUST code..."
                                className="nm-input w-full text-xs sm:w-64"
                            />
                        </div>

                        {filteredCustomers.length === 0 ? (
                            <p className="py-6 text-center text-xs text-[#6B6168]">
                                No matching verified customer visits yet.
                            </p>
                        ) : (
                            <div className="grid gap-3 md:grid-cols-2">
                                {filteredCustomers.map((c) => (
                                    <div key={c.id} className="nm-card-sm space-y-1.5 p-3.5 text-xs">
                                        <div className="flex items-center justify-between">
                                            <span className="font-mono font-extrabold text-[#8B1E3F]">
                                                {c.customer_code}
                                            </span>
                                            <span className="font-bold text-[#141115]">{rupees(c.cart_value_inr)}</span>
                                        </div>
                                        <p className="font-bold text-[#141115]">{c.name}</p>
                                        <p className="inline-flex items-center gap-1 font-mono text-[11px] text-[#4F474C]">
                                            <Phone className="h-3 w-3 text-emerald-700" /> {c.phone}
                                        </p>
                                        {c.cart_items.length > 0 && (
                                            <p className="text-[11px] text-[#5B5258]">
                                                Tray: {c.cart_items.map((i) => i.code).join(', ')}
                                            </p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                </div>
            )}

            <ImageLightbox
                items={zoomItem ? [zoomItem] : []}
                activeIndex={zoomItem ? 0 : null}
                onClose={() => setZoomItem(null)}
            />
        </AppShell>
    );
}
