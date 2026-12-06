import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, Printer, QrCode, Sparkles } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState } from 'react';
import AppShell from '@/components/AppShell';
import { displayPrice, type ShopBrand } from '@/lib/showroom';

interface QrTagProduct {
    code: string;
    barcode: string | null;
    name: string;
    category: string;
    colour: string | null;
    rack: string | null;
    price_inr: number;
    url: string;
}

interface Props {
    shop: ShopBrand;
    storefrontUrl: string;
    products: QrTagProduct[];
}

export default function QrTags({ shop, storefrontUrl, products }: Props) {
    const [search, setSearch] = useState('');
    const filtered = products.filter((p) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
            p.code.toLowerCase().includes(q) ||
            p.name.toLowerCase().includes(q) ||
            (p.rack || '').toLowerCase().includes(q) ||
            (p.barcode || '').toLowerCase().includes(q)
        );
    });

    return (
        <AppShell active="shops">
            <Head title={`${shop.name} • Printable QR Hangtags & Posters`} />

            <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
                <div>
                    <Link
                        href={`/shops/${shop.slug}`}
                        className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-[#8B1E3F] hover:underline"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" /> Back to Showroom Catalogue
                    </Link>
                    <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#141115]">
                        Printable QR Hangtags &amp; Trial Room Posters
                    </h1>
                    <p className="text-xs text-[#6B6168]">
                        Print onto A4 sticker sheets for garment tags, shelf dividers, and trial room mirrors.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Filter by code, name or rack..."
                        className="rounded-full border border-[#DFD4C5] bg-white px-4 py-2 text-xs"
                    />
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F] px-4 py-2 text-xs font-bold text-white hover:bg-[#6B132E]"
                    >
                        <Printer className="h-3.5 w-3.5" /> Print / Save as PDF
                    </button>
                </div>
            </div>

            {/* Entrance & Trial Room Welcome QR Poster */}
            <section className="mb-6 break-inside-avoid rounded-3xl border-2 border-[#8B1E3F]/30 bg-white p-6 shadow-xs print:border-[#8B1E3F]">
                <div className="flex flex-col items-center justify-between gap-5 sm:flex-row">
                    <div className="space-y-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F7EBEF] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#8B1E3F]">
                            <Sparkles className="h-3.5 w-3.5" /> {shop.name} · Smart Showroom Standee
                        </span>
                        <h2 className="font-[var(--font-display)] text-2xl font-bold text-[#141115]">
                            Scan to Try On Virtually &amp; Share Privately with Family
                        </h2>
                        <ul className="space-y-1 text-xs text-[#4F474C]">
                            <li>1. Verify mobile OTP once — get your private Customer Pass (`CUST-XXXX`).</li>
                            <li>2. Browse sarees or scan any rack tag for instant AI Try-On.</li>
                            <li>3. Vote with Family Group &amp; 1-on-1 Friends (private — staff never sees selfies).</li>
                        </ul>
                        <p className="font-mono text-[11px] text-[#8B1E3F]">{storefrontUrl}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-center rounded-2xl border border-[#E7DED1] bg-[#FAF7F2] p-4">
                        <QRCodeSVG value={storefrontUrl} size={136} fgColor="#141115" bgColor="#FAF7F2" />
                        <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold uppercase text-[#8B1E3F]">
                            <QrCode className="h-3 w-3" /> Showroom Entry QR
                        </span>
                    </div>
                </div>
            </section>

            {/* Garment Hangtag Grid */}
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 print:grid-cols-3">
                {filtered.map((p) => (
                    <div
                        key={p.code}
                        className="break-inside-avoid rounded-2xl border border-[#DFD4C5] bg-white p-4 shadow-2xs"
                    >
                        <div className="flex items-start justify-between gap-2 border-b border-[#F0E7DA] pb-2">
                            <div className="min-w-0">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-[#8B1E3F]">
                                    {shop.name}
                                </p>
                                <p className="truncate font-mono text-sm font-bold text-[#141115]">{p.code}</p>
                            </div>
                            <span className="shrink-0 rounded-full bg-[#FAF7F2] px-2.5 py-0.5 text-xs font-bold text-[#141115]">
                                {displayPrice(p.price_inr)}
                            </span>
                        </div>

                        <div className="my-3 flex items-center justify-center rounded-xl bg-[#FAF7F2] p-3">
                            <QRCodeSVG value={p.url} size={112} fgColor="#141115" bgColor="#FAF7F2" />
                        </div>

                        <p className="truncate text-xs font-bold text-[#141115]">{p.name}</p>
                        <p className="mt-0.5 truncate text-[11px] text-[#6B6168]">
                            {[p.colour, p.rack].filter(Boolean).join(' · ') || 'Showroom Rack'}
                        </p>
                        {p.barcode && (
                            <p className="mt-1 font-mono text-[10px] text-[#4F474C]">Barcode: {p.barcode}</p>
                        )}
                    </div>
                ))}
            </div>
        </AppShell>
    );
}
