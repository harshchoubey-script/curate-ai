import { Link, router, usePage } from '@inertiajs/react';
import { Columns2, Share2, Trash2, Store, CheckSquare, Square, Plus, Maximize2, Wand2 } from 'lucide-react';
import { useState } from 'react';
import AppShell from '@/components/AppShell';
import AskAiModal from '@/components/AskAiModal';
import CompareModal from '@/components/CompareModal';
import ImageLightbox, { type LightboxItem } from '@/components/ImageLightbox';
import ShareModal from '@/components/ShareModal';
import { useTranslations } from '@/i18n/translations';
import type { ActiveCampaignOption, LookItem, SharedPageProps } from '@/types/curate';

interface MyTrayProps {
    looks: LookItem[];
    activeCampaigns: ActiveCampaignOption[];
}

export default function MyTrayIndex({ looks, activeCampaigns }: MyTrayProps) {
    const { locale } = usePage<SharedPageProps>().props;
    const t = useTranslations(locale);

    const [categoryFilter, setCategoryFilter] = useState<string>('all');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [shareOpen, setShareOpen] = useState(false);
    const [compareOpen, setCompareOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [editValues, setEditValues] = useState({ shop_name: '', price_inr: '', notes: '' });
    const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
    const [askAiLook, setAskAiLook] = useState<LookItem | null>(null);

    const filteredLooks = looks.filter((l) => categoryFilter === 'all' || l.category === categoryFilter);
    const lightboxItems: LightboxItem[] = filteredLooks.map((look) => ({
        id: look.id,
        title: look.title,
        subtitle: [look.shop_name, look.price_inr !== null ? `₹${look.price_inr.toLocaleString('en-IN')}` : null]
            .filter(Boolean)
            .join(' • '),
        generatedUrl: look.generated_image_url || look.product_image_url,
        userPhotoUrl: look.personal_photo_url ?? null,
        sourceUrl: look.product_image_url,
    }));
    const pinnedLooks = looks.filter((l) => l.is_pinned_compare);
    const compareLooks =
        selectedIds.length >= 2
            ? looks.filter((l) => selectedIds.includes(l.id))
            : pinnedLooks.length > 0
              ? pinnedLooks
              : looks.slice(0, 3);

    const toggleSelect = (id: string) => {
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
    };

    const startEdit = (look: LookItem) => {
        setEditingId(look.id);
        setEditValues({
            shop_name: look.shop_name || '',
            price_inr: look.price_inr !== null ? String(look.price_inr) : '',
            notes: look.notes || '',
        });
    };

    const saveEdit = (lookId: string) => {
        router.patch(
            `/looks/${lookId}`,
            {
                shop_name: editValues.shop_name || null,
                price_inr: editValues.price_inr ? Number(editValues.price_inr) : null,
                notes: editValues.notes || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => setEditingId(null),
            },
        );
    };

    return (
        <AppShell active="mytray">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#141115] sm:text-3xl">
                        MyTray
                    </h1>
                    <p className="text-xs text-[#6B6168] sm:text-sm">
                        Compare looks side-by-side or share your shortlist.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    <button
                        type="button"
                        onClick={() => setCompareOpen(true)}
                        disabled={looks.length === 0}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD4C5] bg-white px-4 py-2 text-xs font-semibold text-[#141115] hover:border-[#8B1E3F] disabled:opacity-50"
                    >
                        <Columns2 className="h-4 w-4 text-[#8B1E3F]" />
                        {t('compareSelected')}
                    </button>
                    <button
                        type="button"
                        onClick={() => setShareOpen(true)}
                        disabled={looks.length === 0}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#6B132E] disabled:opacity-50"
                    >
                        <Share2 className="h-4 w-4" />
                        {t('shareLooks')} {selectedIds.length > 0 ? `(${selectedIds.length})` : ''}
                    </button>
                    <Link
                        href="/studio"
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#141115] px-4 py-2 text-xs font-semibold text-white"
                    >
                        <Plus className="h-4 w-4" /> New Look
                    </Link>
                </div>
            </div>

            <div className="mb-5 flex flex-wrap items-center gap-2">
                {['all', 'saree', 'bridal_lehenga', 'salwar_suit', 'kurti', 'western'].map((cat) => (
                    <button
                        key={cat}
                        type="button"
                        onClick={() => setCategoryFilter(cat)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                            categoryFilter === cat
                                ? 'bg-[#8B1E3F] text-white'
                                : 'border border-[#E7DED1] bg-white text-[#4F474C] hover:bg-[#F3ECE2]'
                        }`}
                    >
                        {cat.replace('_', ' ')}
                    </button>
                ))}
            </div>

            {filteredLooks.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-[#D8CBB9] bg-white/80 p-12 text-center">
                    <p className="text-sm text-[#6B6168]">No looks in MyTray for this category yet.</p>
                    <Link
                        href="/studio"
                        className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#8B1E3F] px-5 py-2.5 text-xs font-semibold text-white"
                    >
                        Create Your First Look
                    </Link>
                </div>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredLooks.map((look, idx) => {
                        const selected = selectedIds.includes(look.id);
                        const isEditing = editingId === look.id;

                        return (
                            <div
                                key={look.id}
                                className={`overflow-hidden rounded-3xl border bg-white shadow-xs transition ${
                                    selected ? 'border-[#8B1E3F] ring-2 ring-[#8B1E3F]/20' : 'border-[#E7DED1]'
                                }`}
                            >
                                <div
                                    onClick={() => setLightboxIndex(idx)}
                                    className="group relative aspect-[3/4] cursor-zoom-in bg-[#161013]"
                                >
                                    <img
                                        src={look.generated_image_url || look.product_image_url}
                                        alt={look.title}
                                        className="h-full w-full object-contain transition duration-200 group-hover:scale-[1.02]"
                                    />
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            toggleSelect(look.id);
                                        }}
                                        className={`absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs transition ${
                                            selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                                        }`}
                                    >
                                        {selected ? (
                                            <CheckSquare className="h-3.5 w-3.5 text-[#F7DF8D]" />
                                        ) : (
                                            <Square className="h-3.5 w-3.5" />
                                        )}
                                        {selected ? 'Selected' : 'Select'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setLightboxIndex(idx);
                                        }}
                                        className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 backdrop-blur-xs transition group-hover:opacity-100 hover:bg-black/90"
                                        title="Full view, zoom & compare"
                                    >
                                        <Maximize2 className="h-3.5 w-3.5" /> Zoom
                                    </button>
                                </div>

                                <div className="space-y-2.5 p-4">
                                    <div className="flex items-start justify-between gap-2">
                                        <h3 className="truncate font-bold text-[#141115]">{look.title}</h3>
                                        {look.price_inr !== null && (
                                            <span className="shrink-0 text-xs font-bold text-[#8B1E3F]">
                                                ₹{look.price_inr.toLocaleString('en-IN')}
                                            </span>
                                        )}
                                    </div>

                                    {isEditing ? (
                                        <div className="space-y-2 rounded-2xl bg-[#FAF7F2] p-3">
                                            <input
                                                type="text"
                                                placeholder="Shop name"
                                                value={editValues.shop_name}
                                                onChange={(e) =>
                                                    setEditValues((v) => ({ ...v, shop_name: e.target.value }))
                                                }
                                                className="w-full rounded-lg border border-[#DFD4C5] bg-white px-2.5 py-1.5 text-xs"
                                            />
                                            <input
                                                type="number"
                                                placeholder="Price INR"
                                                value={editValues.price_inr}
                                                onChange={(e) =>
                                                    setEditValues((v) => ({ ...v, price_inr: e.target.value }))
                                                }
                                                className="w-full rounded-lg border border-[#DFD4C5] bg-white px-2.5 py-1.5 text-xs"
                                            />
                                            <textarea
                                                rows={2}
                                                placeholder="Notes"
                                                value={editValues.notes}
                                                onChange={(e) =>
                                                    setEditValues((v) => ({ ...v, notes: e.target.value }))
                                                }
                                                className="w-full rounded-lg border border-[#DFD4C5] bg-white px-2.5 py-1.5 text-xs"
                                            />
                                            <div className="flex justify-end gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setEditingId(null)}
                                                    className="text-xs font-semibold text-[#6B6168]"
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => saveEdit(look.id)}
                                                    className="rounded-full bg-[#8B1E3F] px-3 py-1 text-xs font-semibold text-white"
                                                >
                                                    Save
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        (look.shop_name || look.notes) && (
                                            <div className="space-y-1 text-xs text-[#5B5258]">
                                                {look.shop_name && (
                                                    <p className="inline-flex items-center gap-1.5 truncate">
                                                        <Store className="h-3.5 w-3.5 text-[#8B1E3F]" />
                                                        {look.shop_name}
                                                    </p>
                                                )}
                                                {look.notes && (
                                                    <p className="line-clamp-1 text-[11px] text-[#7A7077]">{look.notes}</p>
                                                )}
                                            </div>
                                        )
                                    )}

                                    <div className="flex items-center justify-between border-t border-[#F1E8DB] pt-2.5 text-xs">
                                        <button
                                            type="button"
                                            onClick={() => startEdit(look)}
                                            className="font-semibold text-[#4F474C] hover:text-[#8B1E3F]"
                                        >
                                            Edit Notes / Price
                                        </button>
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setAskAiLook(look)}
                                                className="inline-flex items-center gap-1 rounded-full border border-[#8B1E3F]/30 bg-[#FDF7F8] px-3 py-1 font-semibold text-[#8B1E3F] hover:bg-[#F7EBEF]"
                                            >
                                                <Wand2 className="h-3 w-3" />
                                                Ask AI
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSelectedIds([look.id]);
                                                    setShareOpen(true);
                                                }}
                                                className="rounded-full bg-[#F5EBD6] px-3 py-1 font-semibold text-[#6F5010]"
                                            >
                                                Share
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => router.delete(`/looks/${look.id}`)}
                                                className="rounded-full p-1.5 text-[#7A7077] hover:bg-red-50 hover:text-red-700"
                                                title="Remove from MyTray"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            <ShareModal
                open={shareOpen}
                onClose={() => setShareOpen(false)}
                looks={looks}
                initialSelectedLookIds={selectedIds.length > 0 ? selectedIds : looks.slice(0, 1).map((l) => l.id)}
                activeCampaigns={activeCampaigns}
            />

            <CompareModal open={compareOpen} onClose={() => setCompareOpen(false)} looks={compareLooks} />

            <ImageLightbox
                items={lightboxItems}
                activeIndex={lightboxIndex}
                onClose={() => setLightboxIndex(null)}
                onChangeIndex={setLightboxIndex}
            />

            <AskAiModal look={askAiLook} onClose={() => setAskAiLook(null)} />
        </AppShell>
    );
}
