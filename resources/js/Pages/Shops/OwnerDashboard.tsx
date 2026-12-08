import { Head, Link } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowLeft,
    ArrowUpRight,
    BarChart3,
    CheckCircle2,
    Heart,
    IndianRupee,
    Phone,
    QrCode,
    RefreshCw,
    ShoppingBag,
    Sparkles,
    TrendingUp,
    Users,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import AppShell from '@/components/AppShell';
import { displayPrice, rupees, shopRequest, type ShopSettings } from '@/lib/showroom';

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
    };
    dailyTrend: Array<{ date: string; label: string; visits: number; tryons: number; sales: number }>;
    colourDemand: Array<{ colour: string; count: number }>;
    budgetDemand: Array<{ label: string; count: number }>;
    categoryDemand: Array<{ category: string; count: number }>;
    funnel: Array<{ stage: string; count: number }>;
    customers: OwnerCustomerRecord[];
    inventoryInsights?: InventoryInsightsPayload;
}

export default function OwnerDashboard({
    shop,
    storefrontUrl,
    kpis,
    dailyTrend,
    colourDemand,
    budgetDemand,
    categoryDemand,
    funnel,
    customers,
    inventoryInsights: initialInsights,
}: Props) {
    const [search, setSearch] = useState('');
    const [insights, setInsights] = useState<InventoryInsightsPayload | undefined>(initialInsights);
    const [refreshingInsights, setRefreshingInsights] = useState(false);
    const base = '/shops/' + shop.slug;

    const refreshAiInsights = async () => {
        setRefreshingInsights(true);
        try {
            const fresh = await shopRequest<InventoryInsightsPayload>(`${base}/owner/ai-insights`);
            setInsights(fresh);
        } finally {
            setRefreshingInsights(false);
        }
    };

    const filteredCustomers = customers.filter((c) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
            c.customer_code.toLowerCase().includes(q) ||
            c.name.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q) ||
            (c.preferred_colour || '').toLowerCase().includes(q)
        );
    });

    const maxTrend = Math.max(
        1,
        ...dailyTrend.flatMap((d) => [d.visits, d.tryons, d.sales]),
    );
    const maxColour = Math.max(1, ...colourDemand.map((c) => c.count));
    const maxBudget = Math.max(1, ...budgetDemand.map((b) => b.count));
    const maxFunnel = Math.max(1, ...funnel.map((f) => f.count));

    return (
        <AppShell active="owner">
            <Head title={`${shop.name} • Owner Analytics`} />

            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <Link
                        href={base}
                        className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-[#8B1E3F] hover:underline"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" /> Catalogue &amp; Settings
                    </Link>
                    <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#141115] sm:text-3xl">
                        {shop.name} — Owner Insights
                    </h1>
                    <p className="text-xs text-[#6B6168]">
                        Full customer directory (names &amp; verified mobile numbers), live demand charts &amp; entry QR.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href={`${base}/floor`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD4C5] bg-white px-4 py-2 text-xs font-semibold text-[#141115] hover:border-[#8B1E3F]"
                    >
                        <Users className="h-3.5 w-3.5 text-[#8B1E3F]" /> Salesman Desk
                    </Link>
                    <Link
                        href={`${base}/qr-tags`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD4C5] bg-white px-4 py-2 text-xs font-semibold text-[#141115] hover:border-[#8B1E3F]"
                    >
                        <QrCode className="h-3.5 w-3.5 text-[#8B1E3F]" /> Print QR Hangtags
                    </Link>
                    <a
                        href={storefrontUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6B132E]"
                    >
                        Storefront QR Link <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                </div>
            </div>

            {/* KPI Strip */}
            {insights && (
                <section className="mb-6 rounded-3xl border-2 border-[#D4AF37]/50 bg-gradient-to-br from-[#FFFDF7] to-[#FAF5EA] p-5 shadow-xs">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F] px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F7DF8D]">
                                <Sparkles className="h-3 w-3" /> AI Inventory &amp; Future Order Insights
                            </span>
                            <h2 className="mt-1 text-base font-bold text-[#141115]">{insights.headline}</h2>
                        </div>
                        <button
                            type="button"
                            disabled={refreshingInsights}
                            onClick={() => void refreshAiInsights()}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD4C5] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#141115] hover:border-[#8B1E3F]"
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
                                    className="flex items-start gap-2 rounded-2xl border border-[#EFE6D5] bg-white p-3 text-xs leading-relaxed text-[#24201F]"
                                >
                                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                                    <span>{b}</span>
                                </p>
                            ))}
                        </div>

                        <div className="space-y-3 lg:col-span-3">
                            <p className="text-xs font-bold text-[#141115]">Sales by Shopper Segment</p>
                            <div className="grid grid-cols-2 gap-2">
                                {insights.audience_breakdown.map((ab) => (
                                    <div
                                        key={ab.audience}
                                        className="rounded-2xl border border-[#EFE6D5] bg-white p-2.5 text-xs"
                                    >
                                        <p className="text-[11px] font-semibold text-[#6B6168]">{ab.audience}</p>
                                        <p className="font-bold text-[#141115]">{ab.confirmed_count} sold</p>
                                        <p className="text-[11px] font-semibold text-[#8B1E3F]">
                                            {rupees(ab.revenue_inr)}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="space-y-2 lg:col-span-3">
                            <p className="flex items-center gap-1.5 text-xs font-bold text-[#141115]">
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                                Restock &amp; Low-Stock Alerts
                            </p>
                            {insights.restock_alerts.length === 0 ? (
                                <p className="rounded-2xl border border-[#EFE6D5] bg-white p-3 text-xs text-emerald-800">
                                    All SKUs have healthy multi-unit stock.
                                </p>
                            ) : (
                                <div className="max-h-40 space-y-1.5 overflow-y-auto">
                                    {insights.restock_alerts.map((r) => (
                                        <div
                                            key={r.code}
                                            className="flex items-center justify-between rounded-xl border border-amber-200 bg-white px-2.5 py-1.5 text-[11px]"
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

                    {insights.recent_confirmations.length > 0 && (
                        <div className="mt-4 border-t border-[#E8DEC8] pt-3">
                            <p className="mb-2 text-xs font-bold text-[#141115]">
                                Recent Customer Try-On Purchase Confirmations &amp; Trial Holds
                            </p>
                            <div className="flex flex-wrap gap-2">
                                {insights.recent_confirmations.map((rc) => (
                                    <span
                                        key={rc.id}
                                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
                                            rc.decision === 'confirmed'
                                                ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                                                : 'border-amber-200 bg-amber-50 text-amber-950'
                                        }`}
                                    >
                                        <strong>{rc.decision === 'confirmed' ? 'SOLD' : 'HOLD'}</strong> ·{' '}
                                        {rc.customer_code || 'Walk-in'} · {rc.audience} · {rc.code} (
                                        {displayPrice(rc.unit_price_inr)})
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                </section>
            )}
            <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[
                    { label: 'Verified Walk-ins', value: kpis.verified_visits, icon: Users },
                    { label: 'Items in Carts', value: kpis.total_cart_items, icon: ShoppingBag },
                    { label: 'Active Cart Value', value: rupees(kpis.cart_value_inr), icon: IndianRupee },
                    { label: 'Customer Likes', value: kpis.total_likes, icon: Heart },
                    { label: 'AI Try-Ons', value: kpis.completed_tryons, icon: Sparkles },
                    { label: 'Confirmed Sales', value: `${kpis.confirmed_sales} (${rupees(kpis.sales_revenue_inr)})`, icon: TrendingUp },
                ].map((stat) => {
                    const Icon = stat.icon;
                    return (
                        <div key={stat.label} className="rounded-3xl border border-[#E7DED1] bg-white p-4 shadow-xs">
                            <div className="mb-1.5 flex items-center justify-between text-[#8B1E3F]">
                                <span className="text-[11px] font-semibold text-[#6B6168]">{stat.label}</span>
                                <Icon className="h-4 w-4" />
                            </div>
                            <p className="text-lg font-bold text-[#141115]">{stat.value}</p>
                        </div>
                    );
                })}
            </div>

            {/* Graphical Charts Grid */}
            <div className="mb-6 grid gap-5 lg:grid-cols-12">
                {/* 7-Day Activity SVG Chart */}
                <div className="rounded-3xl border border-[#E7DED1] bg-white p-5 shadow-xs lg:col-span-5">
                    <div className="mb-3 flex items-center justify-between">
                        <h2 className="flex items-center gap-2 text-sm font-bold text-[#141115]">
                            <BarChart3 className="h-4 w-4 text-[#8B1E3F]" />
                            7-Day Showroom Activity
                        </h2>
                        <div className="flex items-center gap-3 text-[10px] font-semibold text-[#5B5258]">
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

                    <svg viewBox="0 0 360 150" className="h-44 w-full" role="img" aria-label="7-Day Activity Chart">
                        <line x1="16" y1="125" x2="344" y2="125" stroke="#E7DED1" strokeWidth="1" />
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

                {/* Conversion Funnel + Colour & Budget Demand */}
                <div className="space-y-4 rounded-3xl border border-[#E7DED1] bg-white p-5 shadow-xs lg:col-span-4">
                    <h2 className="text-sm font-bold text-[#141115]">Customer Journey Funnel</h2>
                    <div className="space-y-2.5">
                        {funnel.map((step) => (
                            <div key={step.stage} className="space-y-1">
                                <div className="flex justify-between text-xs font-semibold">
                                    <span className="text-[#4F474C]">{step.stage}</span>
                                    <span className="text-[#141115]">{step.count}</span>
                                </div>
                                <div className="h-2.5 overflow-hidden rounded-full bg-[#FAF7F2]">
                                    <div
                                        className="h-full rounded-full bg-gradient-to-r from-[#8B1E3F] to-[#C89B2B]"
                                        style={{ width: `${Math.max(4, Math.round((step.count / maxFunnel) * 100))}%` }}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Showroom Entry QR Poster */}
                <div className="flex flex-col items-center justify-between rounded-3xl border border-[#E7DED1] bg-white p-5 text-center shadow-xs lg:col-span-3">
                    <div>
                        <p className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#8B1E3F]">
                            <QrCode className="h-3.5 w-3.5" /> Showroom Entry QR
                        </p>
                        <p className="mt-0.5 text-xs text-[#6B6168]">
                            Customer scans to verify mobile via OTP &amp; choose range/colour
                        </p>
                    </div>
                    <div className="my-3 rounded-2xl border border-[#E7DED1] bg-white p-3">
                        <QRCodeSVG value={storefrontUrl} size={120} fgColor="#141115" />
                    </div>
                    <p className="max-w-full truncate font-mono text-[10px] text-[#6B6168]">{storefrontUrl}</p>
                </div>
            </div>

            {/* Demand Breakdown Row: Colours, Budget & Categories */}
            <div className="mb-6 grid gap-5 md:grid-cols-3">
                <div className="rounded-3xl border border-[#E7DED1] bg-white p-5 shadow-xs">
                    <h3 className="mb-3 text-sm font-bold text-[#141115]">Popular Colours</h3>
                    {colourDemand.length === 0 ? (
                        <p className="text-xs text-[#6B6168]">No colour preferences recorded yet.</p>
                    ) : (
                        <div className="space-y-2.5">
                            {colourDemand.map((item) => (
                                <div key={item.colour} className="space-y-1">
                                    <div className="flex justify-between text-xs font-semibold">
                                        <span>{item.colour}</span>
                                        <span>{item.count}</span>
                                    </div>
                                    <div className="h-2 overflow-hidden rounded-full bg-[#FAF7F2]">
                                        <div
                                            className="h-full rounded-full bg-[#8B1E3F]"
                                            style={{ width: `${Math.round((item.count / maxColour) * 100)}%` }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="rounded-3xl border border-[#E7DED1] bg-white p-5 shadow-xs">
                    <h3 className="mb-3 text-sm font-bold text-[#141115]">Budget Range Demand</h3>
                    <div className="space-y-2.5">
                        {budgetDemand.map((b) => (
                            <div key={b.label} className="space-y-1">
                                <div className="flex justify-between text-xs font-semibold">
                                    <span>{b.label}</span>
                                    <span>{b.count}</span>
                                </div>
                                <div className="h-2 overflow-hidden rounded-full bg-[#FAF7F2]">
                                    <div
                                        className="h-full rounded-full bg-[#C89B2B]"
                                        style={{ width: `${Math.max(b.count ? 8 : 0, Math.round((b.count / maxBudget) * 100))}%` }}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="rounded-3xl border border-[#E7DED1] bg-white p-5 shadow-xs">
                    <h3 className="mb-3 text-sm font-bold text-[#141115]">Category Interest &amp; Credits</h3>
                    <div className="mb-3 rounded-2xl bg-[#FAF7F2] p-3 text-xs">
                        <p className="font-bold text-[#141115]">
                            {shop.credit_balance} Credits Left · {kpis.monthly_usage}/{shop.monthly_limit} monthly try-ons
                        </p>
                        <p className="text-[11px] text-[#6B6168]">
                            {kpis.products_count} items · {kpis.whatsapp_clicks} WhatsApp clicks ·{' '}
                            {kpis.confirmed_enquiries} confirmed holds
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {categoryDemand.length === 0 ? (
                            <span className="text-xs text-[#6B6168]">No category data yet.</span>
                        ) : (
                            categoryDemand.map((c) => (
                                <span
                                    key={c.category}
                                    className="rounded-full bg-[#F5EBD6] px-3 py-1 text-xs font-semibold capitalize text-[#6F5010]"
                                >
                                    {c.category.replace('_', ' ')} ({c.count})
                                </span>
                            ))
                        )}
                    </div>
                </div>
            </div>

            {/* Full Customer Details Table (Owner-Only PII) */}
            <section className="rounded-3xl border border-[#E7DED1] bg-white p-5 shadow-xs">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="text-base font-bold text-[#141115]">
                            Verified Customer Directory ({filteredCustomers.length})
                        </h2>
                        <p className="text-xs text-[#6B6168]">
                            Full names and OTP-verified mobile numbers are visible only to the showroom owner.
                        </p>
                    </div>
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search by name, mobile or CUST code..."
                        className="w-64 rounded-full border border-[#DFD4C5] bg-[#FAF7F2] px-4 py-1.5 text-xs focus:border-[#8B1E3F] focus:outline-none"
                    />
                </div>

                {filteredCustomers.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#6B6168]">No matching verified customer visits yet.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead>
                                <tr className="border-b border-[#EFE6DA] text-[11px] font-bold uppercase text-[#5B5258]">
                                    <th className="py-2.5 pr-4">Customer ID</th>
                                    <th className="py-2.5 pr-4">Name &amp; Mobile No.</th>
                                    <th className="py-2.5 pr-4">Preferences</th>
                                    <th className="py-2.5 pr-4">Cart Items (Code &amp; Shelf)</th>
                                    <th className="py-2.5 pr-4">Liked Items</th>
                                    <th className="py-2.5 text-right">Cart Value</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F5EFE6]">
                                {filteredCustomers.map((c) => (
                                    <tr key={c.id} className="align-top">
                                        <td className="py-3 pr-4 font-mono font-bold text-[#8B1E3F]">
                                            {c.customer_code}
                                        </td>
                                        <td className="py-3 pr-4">
                                            <p className="font-bold text-[#141115]">{c.name}</p>
                                            <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] text-[#4F474C]">
                                                <Phone className="h-3 w-3 text-emerald-700" />
                                                {c.phone}
                                            </p>
                                        </td>
                                        <td className="py-3 pr-4 text-[#4F474C]">
                                            <p className="font-semibold">{c.budget_label}</p>
                                            {c.preferred_colour && <p>Colour: {c.preferred_colour}</p>}
                                            {c.preferred_category && (
                                                <p className="capitalize">{c.preferred_category.replace('_', ' ')}</p>
                                            )}
                                        </td>
                                        <td className="py-3 pr-4">
                                            {c.cart_items.length === 0 ? (
                                                <span className="text-[#8E848A]">—</span>
                                            ) : (
                                                <div className="space-y-1">
                                                    {c.cart_items.map((item) => (
                                                        <div key={item.code} className="text-[11px]">
                                                            <span className="font-mono font-bold">{item.code}</span> ·{' '}
                                                            {item.name}{' '}
                                                            <span className="text-[#6B6168]">
                                                                ({item.rack || 'Display'} · {item.salesman_status})
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </td>
                                        <td className="py-3 pr-4">
                                            {c.liked_items.length === 0 ? (
                                                <span className="text-[#8E848A]">—</span>
                                            ) : (
                                                <div className="flex flex-wrap gap-1">
                                                    {c.liked_items.map((item) => (
                                                        <span
                                                            key={item.code}
                                                            className="rounded-full bg-[#FAF7F2] px-2 py-0.5 font-mono text-[10px] font-semibold"
                                                        >
                                                            {item.code}
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </td>
                                        <td className="py-3 text-right font-bold text-[#141115]">
                                            {rupees(c.cart_value_inr)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </AppShell>
    );
}
