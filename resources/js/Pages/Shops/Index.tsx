import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowUpRight, Briefcase, ExternalLink, Plus, Store } from 'lucide-react';
import { useState } from 'react';
import AppShell from '@/components/AppShell';
import type { IndustryPresetOption } from '@/components/ClientPitchStudio';
import ShopSettingsFields from '@/components/ShopSettingsFields';
import { Errors, Field } from '@/components/ShowroomLayout';
import type { ShopBrand } from '@/lib/showroom';

interface ShowroomSummaryCard extends ShopBrand {
    products_count: number;
    resolved_tagline?: string;
    storefront_url?: string;
    owner_url?: string;
}

interface Props {
    shops: ShowroomSummaryCard[];
    industryPresets?: IndustryPresetOption[];
}

export default function ShopIndex({ shops, industryPresets = [] }: Props) {
    const [creating, setCreating] = useState(!shops.length);
    const form = useForm({
        name: '',
        slug: '',
        whatsapp_number: '919876543210',
        brand_colour: '#8B1E3F',
        brand_tagline: '',
        industry_preset: 'ethnic_bridal',
        monthly_limit: 50,
        seed_sample_catalogue: true,
    });

    const selectPreset = (preset: IndustryPresetOption) => {
        form.setData((prev) => ({
            ...prev,
            industry_preset: preset.key,
            brand_colour: preset.brand_colour,
            brand_tagline: preset.tagline,
        }));
    };

    const handleNameChange = (name: string) => {
        const autoSlug = name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 64);

        form.setData((prev) => ({
            ...prev,
            name,
            slug: prev.slug === '' || prev.slug === prev.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64)
                ? autoSlug
                : prev.slug,
        }));
    };

    return (
        <AppShell active="shops">
            <Head title="Client Showrooms" />
            <div className="mx-auto max-w-6xl space-y-6 py-4">
                <div className="nm-card flex flex-wrap items-center justify-between gap-4 p-6">
                    <div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#1F3A5F]/10 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#1F3A5F]">
                            <Briefcase className="h-3 w-3" /> White-Label Client Hub
                        </span>
                        <h1 className="mt-1 font-[var(--font-display)] text-2xl font-bold text-[#141115]">
                            Client Pitch &amp; Store Showrooms
                        </h1>
                        <p className="text-xs text-[#6B6168]">
                            Spin up a branded demo showroom for any retail client in seconds, or jump into an active
                            boutique workspace.
                        </p>
                    </div>
                    {shops.length > 0 && (
                        <button
                            type="button"
                            onClick={() => setCreating(!creating)}
                            className="inline-flex items-center gap-2 rounded-full bg-[#8B1E3F] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:opacity-90"
                        >
                            <Plus className="h-4 w-4" />
                            {creating ? 'Close Creator' : 'New Client Showroom'}
                        </button>
                    )}
                </div>

                {shops.length > 0 && (
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {shops.map((shop) => (
                            <div key={shop.slug} className="nm-card flex flex-col justify-between gap-4 p-5">
                                <div className="space-y-2">
                                    <div className="flex items-start justify-between gap-3">
                                        <div
                                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm"
                                            style={{ background: shop.brand_colour }}
                                        >
                                            <Store className="h-5 w-5" />
                                        </div>
                                        <span className="rounded-full bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-semibold text-[#5B5258]">
                                            {shop.products_count} items
                                        </span>
                                    </div>
                                    <div>
                                        <h2 className="text-base font-bold text-[#141115]">{shop.name}</h2>
                                        <p className="font-mono text-[11px] text-[#6B6168]">/s/{shop.slug}</p>
                                        {shop.resolved_tagline && (
                                            <p className="mt-1 line-clamp-2 text-xs text-[#4F474C]">{shop.resolved_tagline}</p>
                                        )}
                                    </div>
                                </div>

                                <div className="flex flex-wrap gap-2 pt-1">
                                    <Link
                                        href={shop.owner_url ?? `/shops/${shop.slug}/owner`}
                                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#141115] px-3.5 py-2 text-xs font-bold text-white"
                                    >
                                        Pitch &amp; Admin <ArrowUpRight className="h-3.5 w-3.5" />
                                    </Link>
                                    <a
                                        href={shop.storefront_url ?? `/s/${shop.slug}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center justify-center gap-1 rounded-full border border-[#DFD4C5] bg-white px-3.5 py-2 text-xs font-semibold text-[#141115]"
                                    >
                                        Storefront <ExternalLink className="h-3 w-3" />
                                    </a>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {creating && (
                    <form
                        className="nm-card mx-auto max-w-2xl space-y-4 p-6"
                        onSubmit={(e) => {
                            e.preventDefault();
                            form.post('/shops');
                        }}
                    >
                        <div>
                            <h2 className="text-lg font-bold text-[#141115]">Create a White-Label Client Showroom</h2>
                            <p className="text-xs text-[#6B6168]">
                                Pick an industry preset, enter the prospective client’s brand details, and launch a live
                                encrypted showroom ready for customer phones.
                            </p>
                        </div>

                        {industryPresets.length > 0 && (
                            <div className="space-y-1.5">
                                <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B5258]">
                                    1. Industry Pitch Preset
                                </p>
                                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                    {industryPresets.map((preset) => {
                                        const active = form.data.industry_preset === preset.key;
                                        return (
                                            <button
                                                key={preset.key}
                                                type="button"
                                                onClick={() => selectPreset(preset)}
                                                className={`nm-card-sm flex flex-col items-start gap-1.5 p-3 text-left transition ${
                                                    active ? 'ring-2 ring-offset-1' : ''
                                                }`}
                                                style={active ? { ['--tw-ring-color' as string]: preset.brand_colour } : undefined}
                                            >
                                                <span
                                                    className="h-4 w-4 rounded-full"
                                                    style={{ background: preset.brand_colour }}
                                                />
                                                <span className="text-[11px] font-bold leading-tight text-[#141115]">
                                                    {preset.label}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        <ShopSettingsFields
                            values={form.data}
                            change={(key, value) => {
                                if (key === 'name') {
                                    handleNameChange(String(value));
                                } else {
                                    form.setData((previous) => ({ ...previous, [key]: value }));
                                }
                            }}
                        />

                        <Field title="Client showroom tagline (optional)">
                            <input
                                maxLength={180}
                                value={form.data.brand_tagline}
                                onChange={(e) => form.setData('brand_tagline', e.target.value)}
                                placeholder="Try every look privately before you buy"
                            />
                        </Field>

                        <Field title="Permanent storefront web address">
                            <span className="shop-address">
                                <span>/s/</span>
                                <input
                                    required
                                    maxLength={64}
                                    pattern="[a-z0-9]+(-[a-z0-9]+)*"
                                    value={form.data.slug}
                                    onChange={(e) => form.setData('slug', e.target.value.toLowerCase())}
                                    placeholder="client-brand-name"
                                />
                            </span>
                        </Field>

                        <label className="nm-card-sm flex cursor-pointer items-center gap-3 p-3.5 text-xs text-[#141115]">
                            <input
                                type="checkbox"
                                checked={form.data.seed_sample_catalogue}
                                onChange={(e) => form.setData('seed_sample_catalogue', e.target.checked)}
                                className="h-4 w-4 accent-[#8B1E3F]"
                            />
                            <span>
                                <strong>Load starter sample garments &amp; 25 demo credits</strong> so the client can test
                                AI try-on, family voting &amp; UPI QR immediately.
                            </span>
                        </label>

                        <Errors errors={form.errors} />

                        <button
                            type="submit"
                            disabled={form.processing}
                            className="w-full rounded-full bg-[#8B1E3F] py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50"
                        >
                            {form.processing ? 'Creating showroom…' : 'Create Client Showroom'}
                        </button>
                    </form>
                )}
            </div>
        </AppShell>
    );
}
