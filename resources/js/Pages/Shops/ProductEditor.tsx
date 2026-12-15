import { Head, Link, router, useForm } from '@inertiajs/react';
import AppShell from '@/components/AppShell';
import ProductChannels from '@/components/ProductChannels';
import ShopStockFinder from '@/components/ShopStockFinder';
import { Errors, Field } from '@/components/ShowroomLayout';
import { requestKey, type ShopBrand, type StockItem } from '@/lib/showroom';

export default function ProductEditor({
    shop,
    product,
    categories,
}: {
    shop: ShopBrand;
    product: StockItem | null;
    categories: string[];
}) {
    const base = '/shops/' + shop.slug;
    const form = useForm({
        code: product?.code ?? '',
        name: product?.name ?? '',
        category: product?.category ?? 'saree',
        price_inr: String(product?.price_inr ?? ''),
        available: product?.available ?? true,
        colour: product?.colour ?? '',
        rack: product?.rack ?? '',
        details: product?.details ?? '',
        purchase_url: product?.purchase_url ?? '',
        photo: null as File | null,
    });
    const outcome = useForm({ name: '', status: 'confirmed', request_key: requestKey() });
    return (
        <AppShell active="shops">
            <Head title={product?.name || 'Add product'} />
            <div className="showroom">
                <Link className="shop-link" href={base}>
                    {shop.name} / Catalogue
                </Link>
                <header className="shop-heading">
                    <div>
                        <h1>{product?.name ?? 'Add a product'}</h1>
                        {product && (
                            <p>
                                {product.code} · {product.available ? 'Available' : 'Unavailable'}
                            </p>
                        )}
                    </div>
                </header>
                <div className="shop-columns">
                    <form
                        className="shop-panel shop-form"
                        onSubmit={(e) => {
                            e.preventDefault();
                            form.transform(({ code, ...rest }) =>
                                product ? { ...rest, _method: 'patch' } : { code, ...rest },
                            );
                            form.post(base + '/products' + (product ? '/' + product.code : ''), {
                                forceFormData: true,
                                preserveState: false,
                            });
                        }}
                    >
                        <h2>Catalogue details</h2>
                        <Field title="Product name">
                            <input
                                required
                                maxLength={160}
                                value={form.data.name}
                                onChange={(e) => form.setData('name', e.target.value)}
                                placeholder="Maroon Banarasi silk saree"
                            />
                        </Field>
                        <div className="shop-pair">
                            <Field title="Permanent stock code">
                                <input
                                    required
                                    disabled={!!product}
                                    pattern="[A-Za-z0-9][A-Za-z0-9_\-]*"
                                    maxLength={64}
                                    value={form.data.code}
                                    onChange={(e) => form.setData('code', e.target.value)}
                                    placeholder="BS-104"
                                />
                            </Field>
                            <Field title="Price in rupees">
                                <input
                                    type="number"
                                    required
                                    min={0}
                                    max={10000000}
                                    value={form.data.price_inr}
                                    onChange={(e) => form.setData('price_inr', e.target.value)}
                                />
                            </Field>
                        </div>
                        <Field title="Original garment photo">
                            <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                required={!product}
                                onChange={(e) => form.setData('photo', e.target.files?.[0] ?? null)}
                            />
                        </Field>
                        {product && (
                            <img
                                className="shop-gallery-photo"
                                style={{ maxHeight: 230, aspectRatio: 'auto' }}
                                src={product.photo_url}
                                alt={product.name}
                            />
                        )}
                        <div className="shop-pair">
                            <Field title="Category">
                                <select
                                    value={form.data.category}
                                    onChange={(e) => form.setData('category', e.target.value)}
                                >
                                    {categories.map((c) => (
                                        <option key={c} value={c}>
                                            {c.replaceAll('_', ' ')}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <Field title="Colour">
                                <input
                                    maxLength={80}
                                    value={form.data.colour}
                                    onChange={(e) => form.setData('colour', e.target.value)}
                                    placeholder="Dark green"
                                />
                            </Field>
                        </div>
                        <Field title="Fabric, border and other details">
                            <textarea
                                maxLength={500}
                                value={form.data.details}
                                onChange={(e) => form.setData('details', e.target.value)}
                            />
                        </Field>
                        <Field title="Rack location (staff only)">
                            <input
                                maxLength={80}
                                value={form.data.rack}
                                onChange={(e) => form.setData('rack', e.target.value)}
                            />
                        </Field>
                        <Field title="Purchase URL on your website (optional)">
                            <input
                                type="url"
                                maxLength={2048}
                                value={form.data.purchase_url}
                                placeholder="https://"
                                onChange={(e) => form.setData('purchase_url', e.target.value)}
                            />
                        </Field>
                        <label className="shop-check">
                            <input
                                type="checkbox"
                                checked={form.data.available}
                                onChange={(e) => form.setData('available', e.target.checked)}
                            />{' '}
                            Available for try-ons and holds
                        </label>
                        <Errors errors={form.errors} />
                        <button className="shop-primary" disabled={form.processing}>
                            {product ? 'Save product' : 'Publish product'}
                        </button>
                        {product && (
                            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[#EAE2D6] pt-3">
                                <button
                                    type="button"
                                    onClick={() =>
                                        router.patch(
                                            `${base}/products/${product.code}/visibility`,
                                            { available: !product.available },
                                            { preserveScroll: true },
                                        )
                                    }
                                    className="shop-secondary"
                                >
                                    {product.available ? 'Hide from Showroom Catalogue' : 'Show in Showroom Catalogue'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (
                                            window.confirm(
                                                `Discard & remove ${product.code} (${product.name}) permanently?`,
                                            )
                                        ) {
                                            router.delete(`${base}/products/${product.code}`);
                                        }
                                    }}
                                    className="rounded-full border border-red-300 bg-white px-4 py-2 text-xs font-bold text-red-700 hover:bg-red-50"
                                >
                                    Discard Product
                                </button>
                            </div>
                        )}
                    </form>
                    {product && (
                        <div className="shop-stack">
                            <ProductChannels shop={shop} product={product} />
                            <ShopStockFinder slug={shop.slug} reference={product} />
                            <form
                                className="shop-panel shop-form"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    outcome.post(base + '/products/' + product.code + '/outcomes', {
                                        preserveScroll: true,
                                        onSuccess: () => {
                                            outcome.reset();
                                            outcome.setData('request_key', requestKey());
                                        },
                                    });
                                }}
                            >
                                <h2>Record a showroom outcome</h2>
                                <p className="shop-muted">
                                    Use this for a new phone, WhatsApp, or counter enquiry. Update an existing
                                    hold in Customer requests.
                                </p>
                                <Field title="Customer name (optional)">
                                    <input
                                        maxLength={120}
                                        value={outcome.data.name}
                                        onChange={(e) => outcome.setData('name', e.target.value)}
                                    />
                                </Field>
                                <Field title="Outcome">
                                    <select
                                        value={outcome.data.status}
                                        onChange={(e) => outcome.setData('status', e.target.value)}
                                    >
                                        <option value="confirmed">Confirmed enquiry</option>
                                        <option value="sold">Confirmed sale</option>
                                    </select>
                                </Field>
                                <Errors errors={outcome.errors} />
                                <button className="shop-secondary" disabled={outcome.processing}>
                                    Record outcome
                                </button>
                            </form>
                        </div>
                    )}
                </div>
            </div>
        </AppShell>
    );
}
