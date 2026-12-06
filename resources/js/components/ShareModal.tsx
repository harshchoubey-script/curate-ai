import { router, useForm } from '@inertiajs/react';
import {
    Check,
    ChevronDown,
    Copy,
    Link2,
    Lock,
    MessageCircle,
    Plus,
    Send,
    SlidersHorizontal,
    Users,
    X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { ActiveCampaignOption, LookItem } from '@/types/curate';

interface ShareModalProps {
    open: boolean;
    onClose: () => void;
    looks: LookItem[];
    initialSelectedLookIds: string[];
    activeCampaigns?: ActiveCampaignOption[];
}

export default function ShareModal({
    open,
    onClose,
    looks,
    initialSelectedLookIds,
    activeCampaigns = [],
}: ShareModalProps) {
    const [tab, setTab] = useState<'existing' | 'new'>(activeCampaigns.length > 0 ? 'existing' : 'new');
    const [targetCampaignId, setTargetCampaignId] = useState<string>(activeCampaigns[0]?.id || '');
    const [existingMessage, setExistingMessage] = useState('');
    const [existingBusy, setExistingBusy] = useState(false);
    const [showMoreLooks, setShowMoreLooks] = useState(false);
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [copiedId, setCopiedId] = useState<string | null>(null);

    const form = useForm({
        title: looks.find((l) => initialSelectedLookIds.includes(l.id))?.title || 'Wedding Shortlist',
        look_ids: initialSelectedLookIds,
        sharing_mode: 'custom_sharing' as 'private_group' | 'individual_feedback' | 'custom_sharing',
        require_approval: true,
        initial_room_name: 'Family room',
        expires_in_days: 14,
    });

    useEffect(() => {
        if (!open) {
            return;
        }
        setTab(activeCampaigns.length > 0 ? 'existing' : 'new');
        setShowMoreLooks(false);
        setShowAdvanced(false);
        form.setData('look_ids', initialSelectedLookIds);
        const firstLook = looks.find((l) => initialSelectedLookIds.includes(l.id));
        if (firstLook) {
            form.setData('title', firstLook.title);
        }
        if (activeCampaigns.length > 0 && !activeCampaigns.some((c) => c.id === targetCampaignId)) {
            setTargetCampaignId(activeCampaigns[0].id);
        }
    }, [open, initialSelectedLookIds]);

    if (!open) {
        return null;
    }

    const selectedLooks = looks.filter((l) => form.data.look_ids.includes(l.id));
    const selectedCampaign = activeCampaigns.find((c) => c.id === targetCampaignId) || activeCampaigns[0];

    const toggleLook = (id: string) => {
        const exists = form.data.look_ids.includes(id);
        if (exists && form.data.look_ids.length === 1) {
            return;
        }
        form.setData(
            'look_ids',
            exists ? form.data.look_ids.filter((item) => item !== id) : [...form.data.look_ids, id],
        );
    };

    const copyCampaignLink = async (id: string, url?: string | null) => {
        if (!url) {
            return;
        }
        await navigator.clipboard.writeText(url);
        setCopiedId(id);
        window.setTimeout(() => setCopiedId(null), 2000);
    };

    const submitNew = (e: FormEvent) => {
        e.preventDefault();
        form.post('/shares', {
            onSuccess: () => onClose(),
        });
    };

    const submitExisting = (e: FormEvent) => {
        e.preventDefault();
        if (!selectedCampaign || form.data.look_ids.length === 0) {
            return;
        }
        setExistingBusy(true);
        router.post(
            `/shares/${selectedCampaign.id}/looks`,
            {
                look_ids: form.data.look_ids,
                announce_in_rooms: true,
                message: existingMessage,
            },
            {
                onSuccess: () => {
                    setExistingMessage('');
                    onClose();
                },
                onFinish: () => setExistingBusy(false),
            },
        );
    };

    const modes = [
        {
            id: 'private_group' as const,
            label: 'Group Room',
            hint: 'Everyone approved sees replies & votes together.',
            icon: Users,
        },
        {
            id: 'individual_feedback' as const,
            label: '1-to-1 Private',
            hint: 'Each guest chats privately with you only.',
            icon: Lock,
        },
        {
            id: 'custom_sharing' as const,
            label: 'Hybrid',
            hint: 'Mix group rooms & 1:1 chats under one link.',
            icon: SlidersHorizontal,
        },
    ];

    const activeModeInfo = modes.find((m) => m.id === form.data.sharing_mode) ?? modes[2];

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
            <div className="max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#E7DED1] bg-[#FAF7F2] p-5 shadow-2xl">
                {/* Header */}
                <div className="mb-4 flex items-center justify-between">
                    <h2 className="font-[var(--font-display)] text-xl font-bold text-[#141115]">Share Look</h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close share dialog"
                        className="rounded-full p-1.5 text-[#6B6168] hover:bg-white"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Selected looks summary pill bar */}
                <div className="mb-4 rounded-2xl border border-[#E7DED1] bg-white p-3">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                            {selectedLooks.map((look) => (
                                <div
                                    key={look.id}
                                    className="inline-flex max-w-[200px] items-center gap-2 rounded-full border border-[#E7DED1] bg-[#FAF7F2] py-1 pr-2.5 pl-1"
                                >
                                    <img
                                        src={look.generated_image_url || look.product_image_url}
                                        alt={look.title}
                                        className="h-6 w-6 shrink-0 rounded-full object-cover"
                                    />
                                    <span className="truncate text-xs font-semibold text-[#141115]">{look.title}</span>
                                </div>
                            ))}
                        </div>
                        {looks.length > 1 && (
                            <button
                                type="button"
                                onClick={() => setShowMoreLooks((v) => !v)}
                                className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold text-[#8B1E3F] hover:bg-[#FAF7F2]"
                            >
                                <Plus className="h-3 w-3" />
                                {showMoreLooks ? 'Done' : 'More'}
                            </button>
                        )}
                    </div>

                    {showMoreLooks && (
                        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[#F1E8DB] pt-3">
                            {looks.map((look) => {
                                const checked = form.data.look_ids.includes(look.id);
                                return (
                                    <button
                                        key={look.id}
                                        type="button"
                                        onClick={() => toggleLook(look.id)}
                                        className={`overflow-hidden rounded-xl border text-left transition ${
                                            checked
                                                ? 'border-[#8B1E3F] ring-2 ring-[#8B1E3F]/20'
                                                : 'border-[#E7DED1] opacity-70 hover:opacity-100'
                                        }`}
                                    >
                                        <img
                                            src={look.generated_image_url || look.product_image_url}
                                            alt={look.title}
                                            className="h-16 w-full bg-[#161013] object-contain"
                                        />
                                        <p className="truncate px-1.5 py-1 text-[10px] font-semibold text-[#141115]">
                                            {look.title}
                                        </p>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Mode Switcher if active rooms exist */}
                {activeCampaigns.length > 0 && (
                    <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-2xl border border-[#E7DED1] bg-white p-1">
                        <button
                            type="button"
                            onClick={() => setTab('existing')}
                            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                                tab === 'existing' ? 'bg-[#8B1E3F] text-white' : 'text-[#5B5258]'
                            }`}
                        >
                            <Send className="h-3.5 w-3.5" /> Existing Room
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('new')}
                            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                                tab === 'new' ? 'bg-[#8B1E3F] text-white' : 'text-[#5B5258]'
                            }`}
                        >
                            <Link2 className="h-3.5 w-3.5" /> New Link
                        </button>
                    </div>
                )}

                <form
                    onSubmit={tab === 'existing' && activeCampaigns.length > 0 ? submitExisting : submitNew}
                    className="space-y-4"
                >
                    {tab === 'existing' && activeCampaigns.length > 0 ? (
                        <div className="space-y-3 rounded-2xl border border-[#E7DED1] bg-white p-4">
                            <div className="space-y-2">
                                {activeCampaigns.map((c) => {
                                    const active = selectedCampaign?.id === c.id;
                                    return (
                                        <div
                                            key={c.id}
                                            onClick={() => setTargetCampaignId(c.id)}
                                            className={`flex cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 transition ${
                                                active
                                                    ? 'border-[#8B1E3F] bg-[#FDF7F8] ring-1 ring-[#8B1E3F]/25'
                                                    : 'border-[#E7DED1] bg-[#FAF7F2] hover:bg-white'
                                            }`}
                                        >
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-xs font-bold text-[#141115]">{c.title}</p>
                                                <p className="truncate text-[11px] text-[#6B6168]">
                                                    {c.rooms.map((r) => r.name).join(', ') || `${c.rooms_count} room(s)`}
                                                </p>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-1.5">
                                                {c.invite_url && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                void copyCampaignLink(c.id, c.invite_url);
                                                            }}
                                                            title="Copy existing link"
                                                            className="inline-flex items-center gap-1 rounded-full border border-[#DFD4C5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141115] hover:border-[#8B1E3F]"
                                                        >
                                                            {copiedId === c.id ? (
                                                                <Check className="h-3 w-3 text-emerald-600" />
                                                            ) : (
                                                                <Copy className="h-3 w-3" />
                                                            )}
                                                            {copiedId === c.id ? 'Copied' : 'Copy'}
                                                        </button>
                                                        <a
                                                            href={`https://wa.me/?text=${encodeURIComponent(
                                                                `Check out ${form.data.title} on Curate AI: ${c.invite_url}`,
                                                            )}`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            onClick={(e) => e.stopPropagation()}
                                                            title="Share on WhatsApp"
                                                            className="inline-flex items-center justify-center rounded-full bg-emerald-600 p-1.5 text-white hover:bg-emerald-700"
                                                        >
                                                            <MessageCircle className="h-3 w-3" />
                                                        </a>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <input
                                type="text"
                                placeholder="Add a quick note (optional)..."
                                value={existingMessage}
                                onChange={(e) => setExistingMessage(e.target.value)}
                                className="w-full rounded-xl border border-[#DFD4C5] px-3.5 py-2 text-xs"
                            />

                            <div className="flex items-center justify-end gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="rounded-full px-4 py-2 text-xs font-semibold text-[#6B6168] hover:bg-[#FAF7F2]"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={existingBusy || !selectedCampaign}
                                    className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F] px-5 py-2 text-xs font-semibold text-white hover:bg-[#6B132E] disabled:opacity-50"
                                >
                                    <Send className="h-3.5 w-3.5" />
                                    {existingBusy ? 'Sending…' : 'Send to Room'}
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-4 rounded-2xl border border-[#E7DED1] bg-white p-4">
                            <div>
                                <label className="mb-1 block text-xs font-semibold text-[#4F474C]">Title</label>
                                <input
                                    type="text"
                                    value={form.data.title}
                                    onChange={(e) => form.setData('title', e.target.value)}
                                    className="w-full rounded-xl border border-[#DFD4C5] px-3.5 py-2 text-sm focus:border-[#8B1E3F] focus:outline-none"
                                    required
                                />
                            </div>

                            <div>
                                <div className="grid grid-cols-3 gap-2">
                                    {modes.map((mode) => {
                                        const Icon = mode.icon;
                                        const active = form.data.sharing_mode === mode.id;
                                        return (
                                            <button
                                                key={mode.id}
                                                type="button"
                                                onClick={() => form.setData('sharing_mode', mode.id)}
                                                className={`flex flex-col items-center gap-1 rounded-2xl border px-2 py-2.5 text-center transition ${
                                                    active
                                                        ? 'border-[#8B1E3F] bg-[#FDF7F8] text-[#8B1E3F] ring-1 ring-[#8B1E3F]/25'
                                                        : 'border-[#E7DED1] bg-[#FAF7F2] text-[#4F474C] hover:bg-white'
                                                }`}
                                            >
                                                <Icon className="h-4 w-4" />
                                                <span className="text-[11px] font-bold">{mode.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                                <p className="mt-1.5 text-[11px] text-[#6B6168]">{activeModeInfo.hint}</p>
                            </div>

                            <button
                                type="button"
                                onClick={() => setShowAdvanced((v) => !v)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#6B6168] hover:text-[#141115]"
                            >
                                <ChevronDown className={`h-3.5 w-3.5 transition ${showAdvanced ? 'rotate-180' : ''}`} />
                                Room & link options
                            </button>

                            {showAdvanced && (
                                <div className="space-y-3 rounded-xl bg-[#FAF7F2] p-3">
                                    {form.data.sharing_mode !== 'individual_feedback' && (
                                        <div>
                                            <label className="mb-1 block text-[11px] font-semibold text-[#4F474C]">
                                                Initial Group Room Name
                                            </label>
                                            <input
                                                type="text"
                                                value={form.data.initial_room_name}
                                                onChange={(e) => form.setData('initial_room_name', e.target.value)}
                                                className="w-full rounded-xl border border-[#DFD4C5] bg-white px-3 py-1.5 text-xs"
                                            />
                                        </div>
                                    )}
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                        {form.data.sharing_mode !== 'individual_feedback' && (
                                            <label className="flex items-center gap-2 font-medium text-[#3C343A]">
                                                <input
                                                    type="checkbox"
                                                    checked={
                                                        form.data.sharing_mode === 'custom_sharing'
                                                            ? true
                                                            : form.data.require_approval
                                                    }
                                                    disabled={form.data.sharing_mode === 'custom_sharing'}
                                                    onChange={(e) => form.setData('require_approval', e.target.checked)}
                                                    className="rounded border-[#DFD4C5] text-[#8B1E3F]"
                                                />
                                                Approve guests first
                                            </label>
                                        )}
                                        <select
                                            value={form.data.expires_in_days}
                                            onChange={(e) => form.setData('expires_in_days', Number(e.target.value))}
                                            className="rounded-lg border border-[#DFD4C5] bg-white px-2.5 py-1 text-xs font-semibold"
                                        >
                                            <option value={7}>7 days</option>
                                            <option value={14}>14 days</option>
                                            <option value={30}>30 days</option>
                                        </select>
                                    </div>
                                </div>
                            )}

                            <div className="flex items-center justify-end gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="rounded-full px-4 py-2 text-xs font-semibold text-[#6B6168] hover:bg-[#FAF7F2]"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={form.processing || form.data.look_ids.length === 0}
                                    className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F] px-5 py-2 text-xs font-semibold text-white hover:bg-[#6B132E] disabled:opacity-50"
                                >
                                    <Link2 className="h-3.5 w-3.5" />
                                    {form.processing ? 'Creating…' : 'Create Share Link'}
                                </button>
                            </div>
                        </div>
                    )}
                </form>
            </div>
        </div>
    );
}
