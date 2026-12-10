import {
    X,
    ZoomIn,
    ZoomOut,
    RotateCcw,
    Download,
    ExternalLink,
    ChevronLeft,
    ChevronRight,
    Columns2,
    Sparkles,
    Shirt,
    UserRound,
} from 'lucide-react';
import { useEffect, useRef, useState, type MouseEvent, type TouchEvent, type WheelEvent } from 'react';
import { createPortal } from 'react-dom';

export type LightboxViewMode = 'generated' | 'user' | 'source' | 'split';

export interface LightboxItem {
    id?: string;
    title: string;
    subtitle?: string | null;
    generatedUrl: string;
    userPhotoUrl?: string | null;
    sourceUrl?: string | null;
    initialMode?: LightboxViewMode;
}

interface ImageLightboxProps {
    items: LightboxItem[];
    activeIndex: number | null;
    onClose: () => void;
    onChangeIndex?: (index: number) => void;
}

export default function ImageLightbox({
    items,
    activeIndex,
    onClose,
    onChangeIndex,
}: ImageLightboxProps) {
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [dragging, setDragging] = useState(false);
    const [viewMode, setViewMode] = useState<LightboxViewMode>('generated');
    const dragStartRef = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

    const isOpen = activeIndex !== null && items[activeIndex] !== undefined;
    const item = isOpen ? items[activeIndex] : null;

    const resetTransform = () => {
        setZoom(1);
        setPan({ x: 0, y: 0 });
    };

    useEffect(() => {
        resetTransform();
        setViewMode(item?.initialMode ?? 'generated');
    }, [activeIndex, item?.initialMode]);

    useEffect(() => {
        if (!isOpen) return;

        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onClose();
            } else if (e.key === '+' || e.key === '=') {
                setZoom((z) => Math.min(4, Number((z + 0.5).toFixed(2))));
            } else if (e.key === '-') {
                setZoom((z) => {
                    const next = Math.max(1, Number((z - 0.5).toFixed(2)));
                    if (next === 1) setPan({ x: 0, y: 0 });
                    return next;
                });
            } else if (e.key === 'ArrowLeft' && onChangeIndex && activeIndex !== null && activeIndex > 0) {
                onChangeIndex(activeIndex - 1);
            } else if (
                e.key === 'ArrowRight' &&
                onChangeIndex &&
                activeIndex !== null &&
                activeIndex < items.length - 1
            ) {
                onChangeIndex(activeIndex + 1);
            }
        };

        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, activeIndex, items.length, onClose, onChangeIndex]);

    if (!isOpen || !item) return null;

    const activeUrl =
        viewMode === 'user' && item.userPhotoUrl
            ? item.userPhotoUrl
            : viewMode === 'source' && item.sourceUrl
              ? item.sourceUrl
              : item.generatedUrl;

    const hasComparisonSources = Boolean(item.sourceUrl || item.userPhotoUrl);

    const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.25 : -0.25;
        setZoom((prev) => {
            const next = Math.min(4, Math.max(1, Number((prev + delta).toFixed(2))));
            if (next === 1) setPan({ x: 0, y: 0 });
            return next;
        });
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

    const handleMouseUp = () => setDragging(false);

    const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
        if (zoom <= 1 || e.touches.length !== 1) return;
        const touch = e.touches[0];
        setDragging(true);
        dragStartRef.current = { x: touch.clientX, y: touch.clientY, panX: pan.x, panY: pan.y };
    };

    const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
        if (!dragging || zoom <= 1 || e.touches.length !== 1) return;
        const touch = e.touches[0];
        setPan({
            x: dragStartRef.current.panX + (touch.clientX - dragStartRef.current.x),
            y: dragStartRef.current.panY + (touch.clientY - dragStartRef.current.y),
        });
    };

    const handleTouchEnd = () => setDragging(false);

    const toggleDoubleClick = () => {
        if (zoom > 1) {
            resetTransform();
        } else {
            setZoom(2.25);
        }
    };

    const modal = (
        <div
            className="fixed inset-0 z-[100] flex flex-col bg-black/94 text-white backdrop-blur-sm"
            onClick={onClose}
        >
            {/* Top Toolbar */}
            <div
                className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black/60 px-4 py-3 sm:px-6"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="min-w-0">
                    <h3 className="truncate text-sm font-bold text-white sm:text-base">{item.title}</h3>
                    {item.subtitle && <p className="truncate text-xs text-white/70">{item.subtitle}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {hasComparisonSources && (
                        <div className="flex flex-wrap items-center rounded-full border border-white/15 bg-white/5 p-0.5 text-xs">
                            <button
                                type="button"
                                onClick={() => {
                                    resetTransform();
                                    setViewMode('generated');
                                }}
                                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold transition ${
                                    viewMode === 'generated' ? 'bg-[#8B1E3F] text-white' : 'text-white/75 hover:text-white'
                                }`}
                            >
                                <Sparkles className="h-3 w-3" /> Try-On
                            </button>
                            {item.userPhotoUrl && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        resetTransform();
                                        setViewMode('user');
                                    }}
                                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold transition ${
                                        viewMode === 'user'
                                            ? 'bg-[#8B1E3F] text-white'
                                            : 'text-white/75 hover:text-white'
                                    }`}
                                >
                                    <UserRound className="h-3 w-3" /> Your Photo
                                </button>
                            )}
                            {item.sourceUrl && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        resetTransform();
                                        setViewMode('source');
                                    }}
                                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold transition ${
                                        viewMode === 'source'
                                            ? 'bg-[#8B1E3F] text-white'
                                            : 'text-white/75 hover:text-white'
                                    }`}
                                >
                                    <Shirt className="h-3 w-3" /> Product
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => {
                                    resetTransform();
                                    setViewMode('split');
                                }}
                                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold transition ${
                                    viewMode === 'split' ? 'bg-[#8B1E3F] text-white' : 'text-white/75 hover:text-white'
                                }`}
                            >
                                <Columns2 className="h-3 w-3" /> Side-by-Side
                            </button>
                        </div>
                    )}

                    {viewMode !== 'split' && (
                        <div className="flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2 py-1 text-xs">
                            <button
                                type="button"
                                onClick={() =>
                                    setZoom((z) => {
                                        const next = Math.max(1, Number((z - 0.5).toFixed(2)));
                                        if (next === 1) setPan({ x: 0, y: 0 });
                                        return next;
                                    })
                                }
                                className="rounded-full p-1 hover:bg-white/15"
                                title="Zoom out"
                            >
                                <ZoomOut className="h-4 w-4" />
                            </button>
                            <span className="w-11 text-center font-mono text-[11px] font-bold">
                                {Math.round(zoom * 100)}%
                            </span>
                            <button
                                type="button"
                                onClick={() => setZoom((z) => Math.min(4, Number((z + 0.5).toFixed(2))))}
                                className="rounded-full p-1 hover:bg-white/15"
                                title="Zoom in"
                            >
                                <ZoomIn className="h-4 w-4" />
                            </button>
                            {zoom > 1 && (
                                <button
                                    type="button"
                                    onClick={resetTransform}
                                    className="rounded-full p-1 hover:bg-white/15"
                                    title="Reset zoom"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                    )}

                    <a
                        href={activeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
                        title="Open this image separately in a new tab"
                    >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Open Separate</span>
                    </a>

                    <a
                        href={activeUrl}
                        download={`${item.title.replace(/[^a-z0-9_-]+/gi, '_')}.png`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20"
                    >
                        <Download className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Download</span>
                    </a>

                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-full bg-white/10 p-2 hover:bg-white/20"
                        aria-label="Close lightbox"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
            </div>

            {/* Viewport */}
            <div
                className="relative flex flex-1 items-center justify-center overflow-hidden p-4 select-none"
                onClick={(e) => e.stopPropagation()}
                onWheel={viewMode !== 'split' ? handleWheel : undefined}
                onMouseDown={viewMode !== 'split' ? handleMouseDown : undefined}
                onMouseMove={viewMode !== 'split' ? handleMouseMove : undefined}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                onTouchStart={viewMode !== 'split' ? handleTouchStart : undefined}
                onTouchMove={viewMode !== 'split' ? handleTouchMove : undefined}
                onTouchEnd={handleTouchEnd}
            >
                {onChangeIndex && activeIndex !== null && activeIndex > 0 && (
                    <button
                        type="button"
                        onClick={() => onChangeIndex(activeIndex - 1)}
                        className="absolute left-3 z-10 rounded-full bg-black/65 p-2.5 text-white hover:bg-black/90"
                        aria-label="Previous look"
                    >
                        <ChevronLeft className="h-5 w-5" />
                    </button>
                )}

                {viewMode === 'split' && hasComparisonSources ? (
                    <div
                        className={`grid h-full max-h-[82vh] w-full max-w-6xl gap-4 ${
                            item.userPhotoUrl && item.sourceUrl ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                        }`}
                    >
                        {item.userPhotoUrl && (
                            <button
                                type="button"
                                onClick={() => setViewMode('user')}
                                className="flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#140E11] p-3 text-left transition hover:border-white/30"
                                title="Click to zoom Your Photo"
                            >
                                <span className="mb-2 rounded-full bg-white/15 px-3 py-0.5 text-[11px] font-bold text-white">
                                    Your Photo
                                </span>
                                <img
                                    src={item.userPhotoUrl}
                                    alt="Your uploaded photo"
                                    className="max-h-[68vh] w-full object-contain"
                                />
                            </button>
                        )}
                        {item.sourceUrl && (
                            <button
                                type="button"
                                onClick={() => setViewMode('source')}
                                className="flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#140E11] p-3 text-left transition hover:border-white/30"
                                title="Click to zoom Product Photo"
                            >
                                <span className="mb-2 rounded-full bg-[#C89B2B] px-3 py-0.5 text-[11px] font-bold text-black">
                                    Product Photo
                                </span>
                                <img
                                    src={item.sourceUrl}
                                    alt="Original Product"
                                    className="max-h-[68vh] w-full object-contain"
                                />
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setViewMode('generated')}
                            className="flex flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#140E11] p-3 text-left transition hover:border-white/30"
                            title="Click to zoom Try-On Result"
                        >
                            <span className="mb-2 rounded-full bg-[#8B1E3F] px-3 py-0.5 text-[11px] font-bold text-white">
                                Try-On Result
                            </span>
                            <img
                                src={item.generatedUrl}
                                alt={item.title}
                                className="max-h-[68vh] w-full object-contain"
                            />
                        </button>
                    </div>
                ) : (
                    <img
                        src={activeUrl}
                        alt={item.title}
                        onDoubleClick={toggleDoubleClick}
                        draggable={false}
                        style={{
                            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                            cursor: zoom > 1 ? (dragging ? 'grabbing' : 'grab') : 'zoom-in',
                        }}
                        className="max-h-[82vh] max-w-[92vw] object-contain transition-transform duration-150 ease-out"
                    />
                )}

                {onChangeIndex && activeIndex !== null && activeIndex < items.length - 1 && (
                    <button
                        type="button"
                        onClick={() => onChangeIndex(activeIndex + 1)}
                        className="absolute right-3 z-10 rounded-full bg-black/65 p-2.5 text-white hover:bg-black/90"
                        aria-label="Next look"
                    >
                        <ChevronRight className="h-5 w-5" />
                    </button>
                )}
            </div>

            {/* Footer hint */}
            <div
                className="border-t border-white/10 bg-black/60 px-4 py-2 text-center text-[11px] text-white/65"
                onClick={(e) => e.stopPropagation()}
            >
                Scroll or double-tap image to zoom up to 400% • Drag to pan • Switch Try-On / Product / Side-by-Side above
            </div>
        </div>
    );

    return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
