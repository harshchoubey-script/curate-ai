import { Columns2, ExternalLink, Maximize2, Shirt, Sparkles, ZoomIn } from 'lucide-react';
import { useState } from 'react';
import ImageLightbox, { type LightboxViewMode } from '@/components/ImageLightbox';
import { displayPrice } from '@/lib/showroom';

export interface ChatProductAttachment {
    code: string;
    name: string;
    colour?: string | null;
    rack?: string | null;
    price_inr: number;
    photo_url: string;
    url?: string | null;
}

interface ChatMediaCardProps {
    previewImageUrl?: string | null;
    product?: ChatProductAttachment | null;
    compact?: boolean;
    actions?: React.ReactNode;
}

export default function ChatMediaCard({
    previewImageUrl = null,
    product = null,
    compact = false,
    actions,
}: ChatMediaCardProps) {
    const hasBoth = Boolean(previewImageUrl && product?.photo_url);
    const [tab, setTab] = useState<'generated' | 'source' | 'split'>('generated');
    const [lightboxMode, setLightboxMode] = useState<LightboxViewMode | null>(null);

    if (!previewImageUrl && !product) {
        return null;
    }

    const title = product ? `${product.code} · ${product.name}` : 'Shared Try-On Look';
    const subtitleParts = [
        product?.colour || null,
        product?.rack ? `Rack: ${product.rack}` : null,
        product ? displayPrice(product.price_inr) : 'Private Family Preview',
    ].filter(Boolean);
    const subtitle = subtitleParts.join(' · ');

    const primaryUrl = previewImageUrl || product?.photo_url || '';
    const secondarySourceUrl = hasBoth ? (product?.photo_url ?? null) : null;

    return (
        <div className="mt-2 overflow-hidden rounded-2xl border border-black/10 bg-[#FAF7F2] p-2 text-[#141115] shadow-2xs">
            {/* Separate View Mode Bar (Matches Customer Try-On Side) */}
            {hasBoth ? (
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
                    <div className="inline-flex items-center gap-0.5 rounded-full border border-[#DFD4C5] bg-white p-0.5 text-[10px] font-bold">
                        <button
                            type="button"
                            onClick={() => setTab('generated')}
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 transition ${
                                tab === 'generated'
                                    ? 'bg-[#8B1E3F] text-white'
                                    : 'text-[#4F474C] hover:text-[#141115]'
                            }`}
                        >
                            <Sparkles className="h-2.5 w-2.5" /> Try-On
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('source')}
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 transition ${
                                tab === 'source'
                                    ? 'bg-[#8B1E3F] text-white'
                                    : 'text-[#4F474C] hover:text-[#141115]'
                            }`}
                        >
                            <Shirt className="h-2.5 w-2.5" /> Product
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('split')}
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 transition ${
                                tab === 'split'
                                    ? 'bg-[#8B1E3F] text-white'
                                    : 'text-[#4F474C] hover:text-[#141115]'
                            }`}
                        >
                            <Columns2 className="h-2.5 w-2.5" /> Split
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={() => setLightboxMode(tab)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#141115] px-2 py-0.5 text-[10px] font-bold text-white hover:bg-[#8B1E3F]"
                        title="Open fullscreen zoom & separate comparison"
                    >
                        <Maximize2 className="h-2.5 w-2.5" /> Zoom
                    </button>
                </div>
            ) : null}

            {/* Media Viewport */}
            {hasBoth && tab === 'split' ? (
                <div className="grid grid-cols-2 gap-1.5">
                    <button
                        type="button"
                        onClick={() => setLightboxMode('generated')}
                        className="group relative overflow-hidden rounded-xl border border-[#E1D9CD] bg-[#161013] p-1 text-left"
                        title="Tap to zoom Try-On separately"
                    >
                        <span className="mb-1 inline-block rounded-full bg-[#8B1E3F] px-2 py-0.5 text-[9px] font-bold text-white">
                            Try-On
                        </span>
                        <img
                            src={previewImageUrl!}
                            alt={`${title} Try-On`}
                            className={`w-full rounded-lg object-contain transition group-hover:scale-[1.03] ${
                                compact ? 'h-32' : 'h-44'
                            }`}
                        />
                    </button>
                    <button
                        type="button"
                        onClick={() => setLightboxMode('source')}
                        className="group relative overflow-hidden rounded-xl border border-[#E1D9CD] bg-[#161013] p-1 text-left"
                        title="Tap to zoom Product separately"
                    >
                        <span className="mb-1 inline-block rounded-full bg-[#C89B2B] px-2 py-0.5 text-[9px] font-bold text-black">
                            Product
                        </span>
                        <img
                            src={product!.photo_url}
                            alt={`${title} Product`}
                            className={`w-full rounded-lg object-contain transition group-hover:scale-[1.03] ${
                                compact ? 'h-32' : 'h-44'
                            }`}
                        />
                    </button>
                </div>
            ) : previewImageUrl ? (
                <button
                    type="button"
                    onClick={() => setLightboxMode(hasBoth ? tab : 'generated')}
                    className="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl bg-[#161013]"
                    title="Click to open fullscreen zoom & separate views"
                >
                    <img
                        src={hasBoth && tab === 'source' ? product!.photo_url : previewImageUrl}
                        alt={title}
                        className={`w-full object-contain transition duration-200 group-hover:scale-[1.02] ${
                            compact ? 'max-h-52' : 'max-h-72'
                        }`}
                    />
                    <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-[10px] font-bold text-white shadow-xs backdrop-blur-xs transition group-hover:bg-[#8B1E3F]">
                        <ZoomIn className="h-3 w-3" />
                        {hasBoth ? 'Tap to Zoom / Compare' : 'Tap to Zoom'}
                    </span>
                </button>
            ) : null}

            {/* Product Info & Garment Photo Thumbnail (When No Try-On or Footer Metadata) */}
            {product && (
                <div className={`${previewImageUrl ? 'mt-2 border-t border-[#EAE0D2] pt-1.5' : ''} flex items-center gap-2.5`}>
                    {!previewImageUrl && (
                        <button
                            type="button"
                            onClick={() => setLightboxMode('generated')}
                            className="group relative h-14 w-14 shrink-0 cursor-zoom-in overflow-hidden rounded-xl border border-[#DFD4C5] bg-[#161013]"
                            title="Tap to zoom garment photo"
                        >
                            <img
                                src={product.photo_url}
                                alt={product.name}
                                className="h-full w-full object-cover transition group-hover:scale-105"
                            />
                            <span className="absolute inset-x-0 bottom-0 bg-black/70 py-0.5 text-center text-[8px] font-bold text-white">
                                Zoom
                            </span>
                        </button>
                    )}

                    <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                            <p className="truncate text-[11px] font-bold text-[#141115]">
                                {product.code} · {product.name}
                            </p>
                            {!previewImageUrl && (
                                <button
                                    type="button"
                                    onClick={() => setLightboxMode('generated')}
                                    className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-white px-2 py-0.5 text-[9px] font-bold text-[#8B1E3F] shadow-2xs hover:bg-[#FDF2F5]"
                                >
                                    <Maximize2 className="h-2.5 w-2.5" /> Zoom
                                </button>
                            )}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1">
                            <p className="text-[10px] font-medium text-[#6B6168]">{subtitle}</p>
                            {product.url && (
                                <a
                                    href={product.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#8B1E3F] hover:underline"
                                >
                                    Open Item <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                            )}
                        </div>
                        {actions && <div className="mt-1.5">{actions}</div>}
                    </div>
                </div>
            )}

            <ImageLightbox
                items={[
                    {
                        title,
                        subtitle,
                        generatedUrl: primaryUrl,
                        sourceUrl: secondarySourceUrl,
                        initialMode: lightboxMode ?? 'generated',
                    },
                ]}
                activeIndex={lightboxMode ? 0 : null}
                onClose={() => setLightboxMode(null)}
            />
        </div>
    );
}
