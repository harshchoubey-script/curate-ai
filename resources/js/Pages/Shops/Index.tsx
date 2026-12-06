import { useState } from 'react';
import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowUpRight, Store } from 'lucide-react';
import AppShell from '@/components/AppShell';
import ShopSettingsFields from '@/components/ShopSettingsFields';
import { Errors, Field } from '@/components/ShowroomLayout';
import type { ShopBrand } from '@/lib/showroom';

export default function ShopIndex({ shops }: { shops: (ShopBrand & { products_count: number })[] }) {
    const [creating, setCreating] = useState(!shops.length);
    const form = useForm({
        name: '',
        slug: '',
        whatsapp_number: '',
        brand_colour: '#70273d',
        monthly_limit: 25,
    });
    return (
        <AppShell active="shops">
            <Head title="Showrooms" />
            <div className="showroom">
                <div className="shop-heading">
                    <div>
                        <h1>Your showrooms</h1>
                        <p>Manage the catalogues and customer requests your team works with.</p>
                    </div>
                    {shops.length > 0 && (
                        <button className="shop-primary" onClick={() => setCreating(!creating)}>
                            {creating ? 'Close form' : 'Create showroom'}
                        </button>
                    )}
                </div>
                {shops.length > 0 && (
                    <div className="shop-card-grid">
                        {shops.map((shop) => (
                            <Link
                                className="shop-panel shop-tile"
                                key={shop.slug}
                                href={'/shops/' + shop.slug}
                            >
                                <Store style={{ color: shop.brand_colour }} />
                                <div>
                                    <h2>{shop.name}</h2>
                                    <p>{shop.products_count} products</p>
                                </div>
                                <ArrowUpRight />
                            </Link>
                        ))}
                    </div>
                )}
                {creating && (
                    <form
                        className="shop-panel shop-form shop-narrow"
                        onSubmit={(e) => {
                            e.preventDefault();
                            form.post('/shops');
                        }}
                    >
                        <h2>Create a showroom</h2>
                        <ShopSettingsFields
                            values={form.data}
                            change={(key, value) =>
                                form.setData((previous) => ({ ...previous, [key]: value }))
                            }
                        />
                        <Field title="Permanent shop address">
                            <span className="shop-address">
                                <span>/s/</span>
                                <input
                                    required
                                    maxLength={64}
                                    pattern="[a-z0-9]+(-[a-z0-9]+)*"
                                    value={form.data.slug}
                                    onChange={(e) => form.setData('slug', e.target.value.toLowerCase())}
                                    placeholder="kashi-silks"
                                />
                            </span>
                        </Field>
                        <Errors errors={form.errors} />
                        <button className="shop-primary" disabled={form.processing}>
                            Create showroom
                        </button>
                    </form>
                )}
            </div>
        </AppShell>
    );
}
