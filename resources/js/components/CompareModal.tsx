import { X, Store, Tag, StickyNote, Maximize2 } from 'lucide-react';
import { useState } from 'react';
import ImageLightbox, { type LightboxItem } from '@/components/ImageLightbox';
import type { LookItem } from '@/types/curate';

interface CompareModalProps {
    open: boolean;
    onClose: () => void;
    looks: LookItem[];
}

export default function CompareModal({ open, onClose, looks }: CompareModalProps) {
    const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

    if (!open) return null;

    const lightboxItems: LightboxItem[] = looks.map((look) => ({
        id: look.id,
        title: look.title,
        subtitle: [look.shop_name, look.price_inr !== null ? `₹${look.price_inr.toLocaleString('en-IN')}` : null]
            .filter(Boolean)
            .join(' • '),
        generatedUrl: look.generated_image_url || look.product_image_url,
        sourceUrl: look.product_image_url,
    }));

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <div className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-3xl border border-[#E7DED1] bg-[#FAF7F2] p-6 shadow-2xl">
                <div className="mb-5 flex items-center justify-between">
                    <div>
                        <h2 className="font-[var(--font-display)] text-2xl font-bold text-[#141115]">
                            MyTray Side-by-Side Comparison
                        </h2>
                        <p className="text-xs text-[#6B6168]">
                            Compare looks, stores, prices, and personal notes across showrooms.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-full p-2 text-[#6B6168] hover:bg-white"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {looks.length === 0 ? (
                    <p className="py-12 text-center text-sm text-[#6B6168]">
                        Pin at least two looks in MyTray to compare them side-by-side.
                    </p>
                ) : (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {looks.map((look, idx) => (
                            <div
                                key={look.id}
                                className="overflow-hidden rounded-2xl border border-[#E7DED1] bg-white shadow-xs"
                            >
                                <div
                                    onClick={() => setLightboxIndex(idx)}
                                    className="relative aspect-[3/4] cursor-zoom-in bg-[#161013]"
                                >
                                    <img
                                        src={look.generated_image_url || look.product_image_url}
                                        alt={look.title}
                                        className="h-full w-full object-contain"
                                    />
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setLightboxIndex(idx);
                                        }}
                                        className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white"
                                    >
                                        <Maximize2 className="h-3 w-3" /> Zoom
                                    </button>
                                    <img
                                        src={look.product_image_url}
                                        alt="Source product"
                                        className="absolute right-3 bottom-3 h-16 w-16 rounded-xl border-2 border-[#D4AF37] bg-white object-contain shadow-md"
                                    />
                                </div>
                                <div className="space-y-2 p-4">
                                    <div className="flex items-start justify-between gap-2">
                                        <h3 className="font-semibold text-[#141115]">{look.title}</h3>
                                        <span className="rounded-full bg-[#F3ECE2] px-2.5 py-0.5 text-[11px] font-semibold uppercase text-[#6B6168]">
                                            {look.category.replace('_', ' ')}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2 text-xs text-[#4F474C]">
                                        <Store className="h-3.5 w-3.5 text-[#8B1E3F]" />
                                        <span>{look.shop_name || 'Store not recorded'}</span>
                                    </div>
                                    <div className="flex items-center gap-2 text-sm font-bold text-[#8B1E3F]">
                                        <Tag className="h-3.5 w-3.5" />
                                        <span>
                                            {look.price_inr !== null
                                                ? `₹${look.price_inr.toLocaleString('en-IN')}`
                                                : 'Price not recorded'}
                                        </span>
                                    </div>
                                    {look.notes && (
                                        <div className="flex items-start gap-2 rounded-xl bg-[#FAF7F2] p-2.5 text-xs text-[#4F474C]">
                                            <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C89B2B]" />
                                            <span>{look.notes}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <ImageLightbox
                items={lightboxItems}
                activeIndex={lightboxIndex}
                onClose={() => setLightboxIndex(null)}
                onChangeIndex={setLightboxIndex}
            />
        </div>
    );
}
