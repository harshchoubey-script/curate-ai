import { useState, type ChangeEvent } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import { ArrowUpRight, BarChart3, Plus, QrCode, Upload, Users } from 'lucide-react';
import AppShell from '@/components/AppShell';
import { Pages } from '@/components/ShowroomLayout';
import ShopStockFinder from '@/components/ShopStockFinder';
import ShopTeamSettings, { type TeamMember } from '@/components/ShopTeamSettings';
import { displayPrice, shopRequest, type ShopPage, type CatalogueRow, type ShopSettings } from '@/lib/showroom';

interface Enquiry {
    id: number;
    name: string | null;
    contact: string | null;
    status: string;
    created_at: string;
    product: { name: string; code: string };
    handler: string | null;
}
interface Props {
    shop: ShopSettings;
    owner: boolean;
    usage: number;
    totals: { tryons: number; clicks: number; confirmed: number; sales: number };
    products: ShopPage<CatalogueRow>;
    enquiries: ShopPage<Enquiry>;
    members: TeamMember[];
}

export default function Dashboard({ shop, owner, usage, totals, products, enquiries, members }: Props) {
    const [tab, setTab] = useState('Catalogue');
    const [error, setError] = useState('');
    const [saving, setSaving] = useState<number | null>(null);
    const [posCsv, setPosCsv] = useState(
        'barcode,code,name,category,colour,price_inr,rack,available\n890100010128,KSH-128,POS Silk Zari Saree,saree,Royal Blue,14200,Shelf E-3 · POS Import,true',
    );
    const [posBusy, setPosBusy] = useState(false);
    const [bulkBusy, setBulkBusy] = useState(false);
    const [bulkResult, setBulkResult] = useState<{
        matched: Array<{ file: string; code: string; name: string }>;
        unmatched: string[];
    } | null>(null);
    const [bulkError, setBulkError] = useState('');
    const base = '/shops/' + shop.slug;

    const handleBulkPhotos = async (e: ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files ?? []);
        if (files.length === 0) return;
        setBulkBusy(true);
        setBulkError('');
        try {
            const body = new FormData();
            files.forEach((f) => body.append('photos[]', f));
            const res = await shopRequest<{
                matched: Array<{ file: string; code: string; name: string }>;
                unmatched: string[];
            }>(`${base}/products/bulk-photos`, { method: 'POST', body });
            setBulkResult(res);
            router.reload({ only: ['products'] });
        } catch (ex) {
            setBulkError((ex as Error).message);
        } finally {
            setBulkBusy(false);
            e.target.value = '';
        }
    };
    const stages: Record<string, string[]> = {
        requested: ['confirmed', 'visited', 'sold', 'closed'],
        confirmed: ['visited', 'sold', 'closed'],
        visited: ['sold', 'closed'],
    };
    return (
        <AppShell active="shops">
            <Head title={shop.name + ' showroom'} />
            <div className="showroom">
                <header className="shop-heading">
                    <div>
                        <h1>{shop.name}</h1>
                        <p>
                            {shop.credit_balance} credits available · {usage} / {shop.monthly_limit} this
                            month
                        </p>
                    </div>
                    <div className="shop-actions">
                        <Link className="shop-secondary" href={base + '/floor'}>
                            <Users size={15} /> Salesman Desk
                        </Link>
                        {owner && (
                            <Link className="shop-secondary" href={base + '/owner'}>
                                <BarChart3 size={15} /> Owner Analytics
                            </Link>
                        )}
                        <Link className="shop-secondary" href={base + '/qr-tags'}>
                            <QrCode size={15} /> Print QR Tags
                        </Link>
                        <a className="shop-secondary" href={'/s/' + shop.slug}>
                            View storefront <ArrowUpRight size={15} />
                        </a>
                        <Link className="shop-primary" href={base + '/new-product'}>
                            <Plus size={16} /> Add product
                        </Link>
                    </div>
                </header>
                {owner && !shop.credit_balance && (
                    <div className="shop-notice">
                        Add showroom credits to enable guest previews.{' '}
                        <button className="shop-link" onClick={() => setTab('Settings')}>
                            Manage credits
                        </button>
                    </div>
                )}
                <dl className="shop-stats">
                    {Object.entries({
                        'Completed try-ons': totals.tryons,
                        'WhatsApp clicks': totals.clicks,
                        'Confirmed enquiries': totals.confirmed,
                        'Confirmed sales': totals.sales,
                    }).map(([label, count]) => (
                        <div key={label}>
                            <dt>{label}</dt>
                            <dd>{count}</dd>
                        </div>
                    ))}
                </dl>
                <nav className="shop-tabs" aria-label="Showroom sections">
                    {[
                        'Catalogue',
                        'POS / Barcode Sync',
                        'Customer requests',
                        'Stock finder',
                        ...(owner ? ['Settings'] : []),
                    ].map((t) => (
                        <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
                            {t}
                        </button>
                    ))}
                </nav>
                {tab === 'Catalogue' && (
                    <section className="shop-panel shop-stack">
                        <h2>
                            Product catalogue <small className="shop-muted">({products.total})</small>
                        </h2>
                        {products.total === 0 ? (
                            <p className="shop-muted">
                                Add your first garment to publish its try-on link, printable tag, and WhatsApp
                                card.
                            </p>
                        ) : (
                            <div className="shop-table-wrap">
                                <table className="shop-table">
                                    <thead>
                                        <tr>
                                            {[
                                                'Product',
                                                'Price',
                                                'Stock',
                                                'Try-ons',
                                                'WhatsApp clicks',
                                                'Confirmed enquiries',
                                                'Sales',
                                                'Actions',
                                            ].map((h) => (
                                                <th key={h}>{h}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {products.data.map((p) => (
                                            <tr key={p.code}>
                                                <td>
                                                    <Link
                                                        className="shop-product-link"
                                                        href={base + '/products/' + p.code}
                                                    >
                                                        <img
                                                            className="shop-thumb"
                                                            src={p.photo_url}
                                                            alt=""
                                                        />
                                                        <span>
                                                            <strong>{p.name}</strong>
                                                            <small>
                                                                {p.code}
                                                                {p.barcode ? ` · Barcode ${p.barcode}` : ''}
                                                                {p.rack ? ' · Rack ' + p.rack : ''}
                                                            </small>
                                                            {p.photo_source === 'customer_pending' && (
                                                                <span className="mt-1 flex flex-wrap items-center gap-1.5">
                                                                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                                                        Customer snap pending
                                                                    </span>
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.preventDefault();
                                                                            router.post(
                                                                                `${base}/products/${p.code}/approve-photo`,
                                                                                { decision: 'approve' },
                                                                                { preserveScroll: true },
                                                                            );
                                                                        }}
                                                                        className="rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] font-semibold text-white"
                                                                    >
                                                                        Approve
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.preventDefault();
                                                                            router.post(
                                                                                `${base}/products/${p.code}/approve-photo`,
                                                                                { decision: 'reject' },
                                                                                { preserveScroll: true },
                                                                            );
                                                                        }}
                                                                        className="rounded-full border border-red-300 px-2 py-0.5 text-[10px] font-semibold text-red-700"
                                                                    >
                                                                        Discard
                                                                    </button>
                                                                </span>
                                                            )}
                                                        </span>
                                                    </Link>
                                                </td>
                                                <td>{displayPrice(p.price_inr)}</td>
                                                <td>{p.available ? 'Available' : 'Unavailable'}</td>
                                                <td>{p.tryons}</td>
                                                <td>{p.whatsapp_clicks}</td>
                                                <td>{p.confirmed}</td>
                                                <td>{p.sales}</td>
                                                <td>
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                router.patch(
                                                                    `${base}/products/${p.code}/visibility`,
                                                                    { available: !p.available },
                                                                    { preserveScroll: true },
                                                                )
                                                            }
                                                            className="rounded-full border border-[#DFD4C5] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#141115] hover:border-[#8B1E3F]"
                                                        >
                                                            {p.available ? 'Hide' : 'Show'}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                if (
                                                                    window.confirm(
                                                                        `Discard & remove listed product ${p.code} (${p.name})?`,
                                                                    )
                                                                ) {
                                                                    router.delete(`${base}/products/${p.code}`, {
                                                                        preserveScroll: true,
                                                                    });
                                                                }
                                                            }}
                                                            className="rounded-full border border-red-300 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                                                        >
                                                            Discard
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                        <Pages page={products} />
                    </section>
                )}
                {tab === 'POS / Barcode Sync' && (
                    <section className="shop-panel shop-stack">
                        <h2>POS / Billing Barcode Sync</h2>
                        <p className="shop-muted">
                            Import garments from Tally, Marg, Vyapar, or Shopify POS by Barcode &amp; Product ID — even
                            before taking photos. When a customer clicks a photo and enters the Product ID, it fetches
                            these details automatically and uses their photo as a fallback preview.
                        </p>

                        {owner && (
                            <div className="rounded-2xl border border-[#E7DED1] bg-[#FAF7F2] p-4 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <p className="font-bold text-[#141115]">POS Billing &amp; Sync API Endpoints</p>
                                        <p className="font-mono text-[11px] text-[#5B5258]">
                                            Sync: POST {shop.pos_sync_url} · Billed: POST {shop.pos_billed_url}
                                        </p>
                                        <p className="mt-1 font-mono text-[11px] text-[#8B1E3F]">
                                            Header X-Shop-Pos-Key: {shop.pos_api_key || 'Not generated yet'}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => router.post(`${base}/pos/key`, {}, { preserveScroll: true })}
                                        className="rounded-full border border-[#DFD4C5] bg-white px-3 py-1.5 text-xs font-semibold text-[#141115]"
                                    >
                                        {shop.pos_api_key ? 'Rotate POS Key' : 'Generate POS Key'}
                                    </button>
                                </div>
                            </div>
                        )}

                        <form
                            className="shop-form"
                            onSubmit={(e) => {
                                e.preventDefault();
                                setPosBusy(true);
                                router.post(
                                    `${base}/pos/sync`,
                                    { csv: posCsv },
                                    {
                                        preserveScroll: true,
                                        onFinish: () => setPosBusy(false),
                                    },
                                );
                            }}
                        >
                            <label className="shop-field">
                                <span>CSV Import (barcode,code,name,category,colour,price_inr,rack,available)</span>
                                <textarea
                                    rows={4}
                                    value={posCsv}
                                    onChange={(e) => setPosCsv(e.target.value)}
                                    className="font-mono text-xs"
                                />
                            </label>
                            <div className="flex flex-wrap gap-2">
                                <button className="shop-primary" disabled={posBusy}>
                                    {posBusy ? 'Syncing…' : 'Sync CSV Inventory'}
                                </button>
                                <button
                                    type="button"
                                    disabled={posBusy}
                                    onClick={() => {
                                        setPosBusy(true);
                                        router.post(
                                            `${base}/pos/sync`,
                                            { demo_pos: true },
                                            {
                                                preserveScroll: true,
                                                onFinish: () => setPosBusy(false),
                                            },
                                        );
                                    }}
                                    className="shop-secondary"
                                >
                                    Import Sample Tally/Marg Batch (No Photos)
                                </button>
                            </div>
                        </form>

                        {/* Bulk Upload Photos by Product Code / Barcode Filename */}
                        <div className="space-y-3 rounded-2xl border border-[#DFD4C5] bg-[#FAF7F2] p-4">
                            <div>
                                <h3 className="text-sm font-bold text-[#141115]">
                                    Bulk Upload Photos by Product Code / Barcode
                                </h3>
                                <p className="text-xs text-[#5B5258]">
                                    Select multiple saree images named after their Product ID or Barcode (e.g.{' '}
                                    <code>KSH-126.jpg</code>, <code>DPT-6101.png</code>) — matched items publish to the
                                    catalogue automatically.
                                </p>
                            </div>
                            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#141115] px-4 py-2 text-xs font-bold text-white hover:bg-[#332C28]">
                                <Upload size={14} />
                                {bulkBusy ? 'Uploading & Matching…' : 'Select Product Photos (Multi-File)'}
                                <input
                                    type="file"
                                    multiple
                                    disabled={bulkBusy}
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={(e) => void handleBulkPhotos(e)}
                                    className="hidden"
                                />
                            </label>
                            {bulkError && <p className="text-xs font-medium text-red-600">{bulkError}</p>}
                            {bulkResult && (
                                <div className="space-y-1 text-xs">
                                    <p className="font-semibold text-emerald-800">
                                        Matched &amp; updated {bulkResult.matched.length} product(s):{' '}
                                        {bulkResult.matched.map((m) => m.code).join(', ') || 'None'}
                                    </p>
                                    {bulkResult.unmatched.length > 0 && (
                                        <p className="text-amber-800">
                                            Unmatched filenames (no code/barcode match):{' '}
                                            {bulkResult.unmatched.join(', ')}
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>
                    </section>
                )}
                {tab === 'Stock finder' && <ShopStockFinder slug={shop.slug} />}
                {tab === 'Customer requests' && (
                    <section className="shop-panel shop-stack">
                        <h2>Customer requests</h2>
                        {!enquiries.total && (
                            <p className="shop-muted">
                                Hold requests appear here. You can record an enquiry received by phone or
                                WhatsApp from its product page.
                            </p>
                        )}
                        {error && (
                            <p role="alert" className="shop-error">
                                {error}
                            </p>
                        )}
                        {enquiries.data.map((item) => (
                            <article className="shop-list-row" key={item.id}>
                                <div>
                                    <strong>
                                        {item.name || 'In-store customer'} · {item.product.name}
                                    </strong>
                                    <p className="shop-muted">
                                        {item.product.code} · {new Date(item.created_at).toLocaleDateString()}{' '}
                                        · {item.status}
                                        {item.handler ? ' · ' + item.handler : ''}
                                    </p>
                                    {item.contact && <p>{item.contact}</p>}
                                </div>
                                {stages[item.status] && (
                                    <label className="shop-field">
                                        <span>Update request</span>
                                        <select
                                            value=""
                                            disabled={saving === item.id}
                                            onChange={(e) => {
                                                if (!e.target.value) return;
                                                setSaving(item.id);
                                                setError('');
                                                router.patch(
                                                    base + '/enquiries/' + item.id,
                                                    { status: e.target.value },
                                                    {
                                                        preserveScroll: true,
                                                        onError: (errors) =>
                                                            setError(Object.values(errors)[0]),
                                                        onFinish: () => setSaving(null),
                                                    },
                                                );
                                            }}
                                        >
                                            <option value="">Choose stage…</option>
                                            {stages[item.status].map((s) => (
                                                <option key={s} value={s}>
                                                    {s}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                )}
                            </article>
                        ))}
                        <Pages page={enquiries} />
                    </section>
                )}
                {tab === 'Settings' && owner && (
                    <ShopTeamSettings shop={shop} usage={usage} members={members} />
                )}
            </div>
        </AppShell>
    );
}
