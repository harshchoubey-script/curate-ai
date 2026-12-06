import {
    Columns2,
    Maximize2,
    RotateCcw,
    Shirt,
    Sparkles,
    UserRound,
    ZoomIn,
    ZoomOut,
} from 'lucide-react';
import { useRef, useState, type MouseEvent, type WheelEvent } from 'react';
import ImageLightbox, { type LightboxViewMode } from '@/components/ImageLightbox';

interface ZoomableImageFrameProps {
    src: string;
    alt: string;
    title: string;
    subtitle?: string | null;
    userPhotoUrl?: string | null;
    sourceUrl?: string | null;
    lightboxGeneratedUrl?: string;
    initialLightboxMode?: LightboxViewMode;
    aspectClass?: string;
}

export function ZoomableImageFrame({
    src,
    alt,
    title,
    subtitle,
    userPhotoUrl,
    sourceUrl,
    lightboxGeneratedUrl,
    initialLightboxMode = 'generated',
    aspectClass = 'aspect-[3/4]',
}: ZoomableImageFrameProps) {
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [dragging, setDragging] = useState(false);
    const [lightboxOpen, setLightboxOpen] = useState(false);
    const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

    const reset = () => {
        setZoom(1);
        setPan({ x: 0, y: 0 });
    };

    const zoomBy = (delta: number) => {
        setZoom((prev) => {
            const next = Math.min(4, Math.max(1, Number((prev + delta).toFixed(2))));
            if (next === 1) setPan({ x: 0, y: 0 });
            return next;
        });
    };

    const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
        if (!e.ctrlKey && zoom === 1 && e.deltaY > 0) {
            return;
        }
        e.preventDefault();
        zoomBy(e.deltaY < 0 ? 0.25 : -0.25);
    };

    const handleMouseDown = (e: MouseEvent<HTMLDivElement>) => {
        if (zoom <= 1) return;
        setDragging(true);
        dragStartRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    };

    const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
        if (!dragging || zoom <= 1) return;
        setPan({
            x: dragStartRef.current.panX + (e.clientX - dragStartRef.current.x),
            y: dragStartRef.current.panY + (e.clientY - dragStartRef.current.y),
        });
    };

    return (
        <div className="space-y-2">
            <div
                className={`relative overflow-hidden rounded-2xl border border-[#E1D9CD] bg-[#161013] select-none ${aspectClass}`}
                onWheel={handleWheel}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={() => setDragging(false)}
                onMouseLeave={() => setDragging(false)}
            >
                <img
                    src={src}
                    alt={alt}
                    draggable={false}
                    onDoubleClick={() => (zoom > 1 ? reset() : setZoom(2))}
                    style={{
                        transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                        cursor: zoom > 1 ? (dragging ? 'grabbing' : 'grab') : 'zoom-in',
                    }}
                    className="h-full w-full object-contain transition-transform duration-150 ease-out"
                />

                {/* Top-right Zoom & Fullscreen Controls */}
                <div className="absolute top-2.5 right-2.5 flex items-center gap-1 rounded-full bg-black/75 p-1 text-white shadow-sm backdrop-blur-xs">
                    <button
                        type="button"
                        onClick={() => zoomBy(-0.5)}
                        disabled={zoom <= 1}
                        className="rounded-full p-1.5 hover:bg-white/15 disabled:opacity-40"
                        title="Zoom out"
                        aria-label="Zoom out"
                    >
                        <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <span className="min-w-[2.6rem] text-center font-mono text-[11px] font-bold">
                        {Math.round(zoom * 100)}%
                    </span>
                    <button
                        type="button"
                        onClick={() => zoomBy(0.5)}
                        disabled={zoom >= 4}
                        className="rounded-full p-1.5 hover:bg-white/15 disabled:opacity-40"
                        title="Zoom in"
                        aria-label="Zoom in"
                    >
                        <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                    {zoom > 1 && (
                        <button
                            type="button"
                            onClick={reset}
                            className="rounded-full p-1.5 hover:bg-white/15"
                            title="Reset zoom"
                            aria-label="Reset zoom"
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setLightboxOpen(true)}
                        className="rounded-full bg-[#8B1E3F] p-1.5 text-white hover:bg-[#6B132E]"
                        title="Fullscreen zoom"
                        aria-label="Fullscreen zoom"
                    >
                        <Maximize2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            </div>

            <ImageLightbox
                items={[
                    {
                        title,
                        subtitle,
                        generatedUrl: lightboxGeneratedUrl ?? src,
                        userPhotoUrl,
                        sourceUrl,
                        initialMode: initialLightboxMode,
                    },
                ]}
                activeIndex={lightboxOpen ? 0 : null}
                onClose={() => setLightboxOpen(false)}
            />
        </div>
    );
}

interface TryOnComparisonPanelProps {
    title: string;
    subtitle?: string | null;
    generatedUrl: string;
    userPhotoUrl?: string | null;
    productPhotoUrl: string;
}

export default function TryOnComparisonPanel({
    title,
    subtitle,
    generatedUrl,
    userPhotoUrl,
    productPhotoUrl,
}: TryOnComparisonPanelProps) {
    const [tab, setTab] = useState<'generated' | 'user' | 'source' | 'split'>('generated');
    const [lightboxMode, setLightboxMode] = useState<LightboxViewMode | null>(null);

    const activeSrc =
        tab === 'user' && userPhotoUrl
            ? userPhotoUrl
            : tab === 'source'
              ? productPhotoUrl
              : generatedUrl;

    const activeAlt =
        tab === 'user'
            ? 'Your uploaded photo'
            : tab === 'source'
              ? `${title} · Product Photo`
              : `${title} · Try-On Result`;

    return (
        <div className="space-y-3">
            {/* Separate View Mode Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-[#DFD4C5] bg-[#FAF7F2] p-1">
                    <button
                        type="button"
                        onClick={() => setTab('generated')}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                            tab === 'generated' ? 'bg-[#8B1E3F] text-white' : 'text-[#4F474C] hover:text-[#141115]'
                        }`}
                    >
                        <Sparkles className="h-3.5 w-3.5" />
                        Try-On
                    </button>
                    {userPhotoUrl && (
                        <button
                            type="button"
                            onClick={() => setTab('user')}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                                tab === 'user' ? 'bg-[#8B1E3F] text-white' : 'text-[#4F474C] hover:text-[#141115]'
                            }`}
                        >
                            <UserRound className="h-3.5 w-3.5" />
                            Your Photo
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setTab('source')}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                            tab === 'source' ? 'bg-[#8B1E3F] text-white' : 'text-[#4F474C] hover:text-[#141115]'
                        }`}
                    >
                        <Shirt className="h-3.5 w-3.5" />
                        Product
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('split')}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
                            tab === 'split' ? 'bg-[#8B1E3F] text-white' : 'text-[#4F474C] hover:text-[#141115]'
                        }`}
                    >
                        <Columns2 className="h-3.5 w-3.5" />
                        Side-by-Side
                    </button>
                </div>

                <button
                    type="button"
                    onClick={() => setLightboxMode(tab)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#DFD4C5] bg-white px-3 py-1 text-xs font-semibold text-[#141115] hover:border-[#8B1E3F]"
                >
                    <Maximize2 className="h-3.5 w-3.5 text-[#8B1E3F]" /> Fullscreen Zoom
                </button>
            </div>

            {tab === 'split' ? (
                <div className={`grid gap-2.5 ${userPhotoUrl ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                    {userPhotoUrl && (
                        <button
                            type="button"
                            onClick={() => setLightboxMode('user')}
                            className="group overflow-hidden rounded-2xl border border-[#E1D9CD] bg-[#161013] p-2 text-left transition hover:border-[#8B1E3F]"
                        >
                            <span className="mb-1.5 inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold text-white">
                                Your Photo (tap to zoom)
                            </span>
                            <img
                                src={userPhotoUrl}
                                alt="Your photo"
                                className="aspect-[3/4] w-full rounded-xl object-contain transition group-hover:scale-[1.02]"
                            />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => setLightboxMode('source')}
                        className="group overflow-hidden rounded-2xl border border-[#E1D9CD] bg-[#161013] p-2 text-left transition hover:border-[#8B1E3F]"
                    >
                        <span className="mb-1.5 inline-block rounded-full bg-[#C89B2B] px-2.5 py-0.5 text-[10px] font-bold text-black">
                            Product Photo (tap to zoom)
                        </span>
                        <img
                            src={productPhotoUrl}
                            alt={title}
                            className="aspect-[3/4] w-full rounded-xl object-contain transition group-hover:scale-[1.02]"
                        />
                    </button>
                    <button
                        type="button"
                        onClick={() => setLightboxMode('generated')}
                        className="group overflow-hidden rounded-2xl border border-[#E1D9CD] bg-[#161013] p-2 text-left transition hover:border-[#8B1E3F]"
                    >
                        <span className="mb-1.5 inline-block rounded-full bg-[#8B1E3F] px-2.5 py-0.5 text-[10px] font-bold text-white">
                            Try-On Result (tap to zoom)
                        </span>
                        <img
                            src={generatedUrl}
                            alt="Try-on result"
                            className="aspect-[3/4] w-full rounded-xl object-contain transition group-hover:scale-[1.02]"
                        />
                    </button>
                </div>
            ) : (
                <ZoomableImageFrame
                    key={tab}
                    src={activeSrc}
                    alt={activeAlt}
                    title={title}
                    subtitle={subtitle}
                    userPhotoUrl={userPhotoUrl}
                    sourceUrl={productPhotoUrl}
                    initialLightboxMode={tab}
                />
            )}

            <ImageLightbox
                items={[
                    {
                        title,
                        subtitle,
                        generatedUrl,
                        userPhotoUrl,
                        sourceUrl: productPhotoUrl,
                        initialMode: lightboxMode ?? 'generated',
                    },
                ]}
                activeIndex={lightboxMode ? 0 : null}
                onClose={() => setLightboxMode(null)}
            />
        </div>
    );
}
