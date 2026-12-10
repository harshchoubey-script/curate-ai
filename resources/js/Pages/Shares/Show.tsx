import { router, useForm, usePage } from '@inertiajs/react';
import {
    Copy,
    Check,
    Ban,
    RefreshCw,
    Sparkles,
    UserPlus,
    Plus,
    Send,
    ShieldAlert,
    Lock,
    CheckCircle2,
    MessageSquare,
    MessageCircle,
    Maximize2,
    ChevronDown,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import AppShell from '@/components/AppShell';
import ChatBubble from '@/components/ChatBubble';
import { GraphicalVerdictChart, type VoteKey } from '@/components/GraphicalVoteBoard';
import ImageLightbox, { type LightboxItem } from '@/components/ImageLightbox';
import { useTranslations } from '@/i18n/translations';
import type {
    AiSummaryItem,
    ParticipantCustomerView,
    ShareRoomItem,
    SharedPageProps,
} from '@/types/curate';

interface CampaignDetail {
    id: string;
    title: string;
    sharing_mode: 'private_group' | 'individual_feedback' | 'custom_sharing';
    require_approval: boolean;
    is_revoked: boolean;
    invite_url?: string | null;
    expires_at: string | null;
    looks: Array<{
        id: string;
        title: string;
        category: string;
        shop_name: string | null;
        price_inr: number | null;
        product_image_url: string;
        generated_image_url: string | null;
    }>;
    rooms: ShareRoomItem[];
    participants: ParticipantCustomerView[];
    summaries: AiSummaryItem[];
}

interface AvailableLookOption {
    id: string;
    title: string;
    category: string;
    shop_name: string | null;
    price_inr: number | null;
    preview_url: string;
}

export default function SharesShow({
    campaign,
    availableLooks = [],
}: {
    campaign: CampaignDetail;
    availableLooks?: AvailableLookOption[];
}) {
    const { auth, flash, locale } = usePage<SharedPageProps>().props;
    const t = useTranslations(locale);

    const [activeRoomId, setActiveRoomId] = useState<string>(campaign.rooms[0]?.id || '');
    const [activePanel, setActivePanel] = useState<'chat' | 'summary'>('chat');
    const [copied, setCopied] = useState(false);
    const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
    const [addLookId, setAddLookId] = useState<string>(availableLooks[0]?.id || '');
    const [addLookBusy, setAddLookBusy] = useState(false);
    const [showAddLook, setShowAddLook] = useState(false);
    const [showAddRoom, setShowAddRoom] = useState(false);
    const [showPersonalInvite, setShowPersonalInvite] = useState(false);

    const effectiveInviteUrl = flash.invite_url || campaign.invite_url || null;

    const lightboxItems: LightboxItem[] = campaign.looks.map((look) => ({
        id: look.id,
        title: look.title,
        subtitle: [look.shop_name, look.price_inr !== null ? `₹${look.price_inr.toLocaleString('en-IN')}` : null]
            .filter(Boolean)
            .join(' • '),
        generatedUrl: look.generated_image_url || look.product_image_url,
        sourceUrl: look.product_image_url,
    }));

    const [summaryScope, setSummaryScope] = useState<'all_opinions' | 'separate_room' | 'custom_subset'>(
        'all_opinions',
    );
    const [summaryRoomIds, setSummaryRoomIds] = useState<string[]>(
        campaign.rooms[0] ? [campaign.rooms[0].id] : [],
    );
    const [summaryParticipantIds, setSummaryParticipantIds] = useState<string[]>([]);
    const [summaryBusy, setSummaryBusy] = useState(false);
    const [correctionText, setCorrectionText] = useState<Record<string, string>>({});

    const [editingParticipant, setEditingParticipant] = useState<string | null>(null);
    const [partNickname, setPartNickname] = useState('');
    const [partRelation, setPartRelation] = useState('');
    const [partRoomId, setPartRoomId] = useState('');

    const roomForm = useForm({ name: '', room_type: 'group' as 'group' | 'direct_1to1' });
    const inviteForm = useForm({
        intended_name: '',
        customer_nickname: '',
        customer_relationship: '',
        room_id: campaign.rooms[0]?.id || '',
    });
    const msgForm = useForm({
        room_id: activeRoomId,
        body: '',
    });

    const activeRoom = campaign.rooms.find((r) => r.id === activeRoomId) || campaign.rooms[0];
    const pendingParticipants = campaign.participants.filter((p) => p.approval_status === 'pending');

    const copyLink = async (url: string) => {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
    };

    const sendCustomerVote = (voteValue: VoteKey) => {
        if (!activeRoom) {
            return;
        }
        router.post(
            `/shares/${campaign.id}/messages`,
            {
                room_id: activeRoom.id,
                message_type: 'vote',
                vote_value: voteValue,
                look_id: campaign.looks[0]?.id || null,
            },
            { preserveScroll: true },
        );
    };

    const computeMessagesVoteBreakdown = (msgs: ShareRoomItem['messages']) => {
        const counts: Record<string, number> = { love: 0, like: 0, maybe: 0, no: 0 };
        const votersByVote: Record<string, string[]> = { love: [], like: [], maybe: [], no: [] };
        for (const m of msgs) {
            if (m.vote_value && m.vote_value in counts) {
                counts[m.vote_value] += 1;
                if (!votersByVote[m.vote_value].includes(m.sender_name)) {
                    votersByVote[m.vote_value].push(m.sender_name);
                }
            }
        }
        const total = counts.love + counts.like + counts.maybe + counts.no;
        return { counts, votersByVote, total };
    };

    const activeRoomVotes = activeRoom ? computeMessagesVoteBreakdown(activeRoom.messages) : null;
    const allRoomsMessages = campaign.rooms.flatMap((r) => r.messages);
    const campaignFallbackVotes = computeMessagesVoteBreakdown(allRoomsMessages);

    const sendCustomerMsg = (e: FormEvent) => {
        e.preventDefault();
        if (!activeRoom || !msgForm.data.body.trim()) {
            return;
        }
        router.post(
            `/shares/${campaign.id}/messages`,
            {
                room_id: activeRoom.id,
                body: msgForm.data.body,
            },
            {
                preserveScroll: true,
                onSuccess: () => msgForm.setData('body', ''),
            },
        );
    };

    const approveParticipant = (
        participant: ParticipantCustomerView,
        options: { roomId?: string; createPrivate?: boolean; status?: 'approved' | 'rejected' | 'revoked' },
    ) => {
        router.patch(
            `/shares/${campaign.id}/participants/${participant.id}`,
            {
                approval_status: options.status || 'approved',
                room_id: options.roomId || null,
                create_private_room: options.createPrivate || false,
                customer_nickname: editingParticipant === participant.id ? partNickname : participant.customer_nickname,
                customer_relationship:
                    editingParticipant === participant.id ? partRelation : participant.customer_relationship,
            },
            {
                preserveScroll: true,
                onSuccess: () => setEditingParticipant(null),
            },
        );
    };

    const runSummary = (overrideScope?: 'all_opinions' | 'separate_room' | 'custom_subset') => {
        const scope = overrideScope ?? summaryScope;
        setSummaryBusy(true);
        setActivePanel('summary');
        router.post(
            `/shares/${campaign.id}/summaries`,
            {
                scope_type: scope,
                room_ids:
                    scope === 'separate_room'
                        ? summaryRoomIds.slice(0, 1)
                        : scope === 'custom_subset'
                          ? summaryRoomIds
                          : [],
                participant_ids: scope === 'custom_subset' ? summaryParticipantIds : [],
                locale,
            },
            {
                preserveScroll: true,
                onFinish: () => setSummaryBusy(false),
            },
        );
    };

    return (
        <AppShell active="shares">
            {/* Compact Campaign Header + Persistent Share Bar */}
            <div className="mb-5 rounded-3xl border border-[#E7DED1] bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <div className="mb-1 flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#8B1E3F]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#8B1E3F]">
                                <Lock className="h-3 w-3" /> {campaign.sharing_mode.replace('_', ' ')}
                            </span>
                            {campaign.is_revoked && (
                                <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-800">
                                    Revoked
                                </span>
                            )}
                        </div>
                        <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#141115]">
                            {campaign.title}
                        </h1>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {effectiveInviteUrl && !campaign.is_revoked && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => void copyLink(effectiveInviteUrl)}
                                    className="inline-flex items-center gap-1.5 rounded-full bg-[#141115] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2E262B]"
                                >
                                    {copied ? (
                                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                                    ) : (
                                        <Copy className="h-3.5 w-3.5" />
                                    )}
                                    {copied ? 'Copied!' : 'Copy Invite Link'}
                                </button>
                                <a
                                    href={`https://wa.me/?text=${encodeURIComponent(
                                        `Help me choose! View ${campaign.title} on Curate AI: ${effectiveInviteUrl}`,
                                    )}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                                >
                                    <MessageCircle className="h-3.5 w-3.5" />
                                    WhatsApp
                                </a>
                            </>
                        )}
                        <button
                            type="button"
                            onClick={() => router.post(`/shares/${campaign.id}/regenerate-link`)}
                            title="Generate a fresh invite link (replaces old link)"
                            className="inline-flex items-center gap-1 rounded-full border border-[#DFD4C5] bg-white px-3 py-2 text-xs font-semibold text-[#4F474C] hover:border-[#8B1E3F]"
                        >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Reset Link
                        </button>
                        {!campaign.is_revoked && (
                            <button
                                type="button"
                                onClick={() => router.post(`/shares/${campaign.id}/revoke`)}
                                className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                            >
                                <Ban className="h-3.5 w-3.5" />
                                {t('revokeLink')}
                            </button>
                        )}
                    </div>
                </div>

                {/* Looks Strip */}
                <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-[#F1E8DB] pt-3.5">
                    {campaign.looks.map((look, idx) => (
                        <button
                            key={look.id}
                            type="button"
                            onClick={() => setLightboxIdx(idx)}
                            className="flex items-center gap-2.5 rounded-2xl border border-[#E7DED1] bg-[#FAF7F2] py-1.5 pr-3 pl-1.5 text-left transition hover:border-[#8B1E3F]"
                        >
                            <img
                                src={look.generated_image_url || look.product_image_url}
                                alt={look.title}
                                className="h-10 w-10 rounded-xl bg-[#161013] object-cover"
                            />
                            <div className="min-w-0">
                                <p className="max-w-[140px] truncate text-xs font-bold text-[#141115]">{look.title}</p>
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#8B1E3F]">
                                    <Maximize2 className="h-2.5 w-2.5" />
                                    {look.price_inr !== null ? `₹${look.price_inr.toLocaleString('en-IN')}` : 'Zoom'}
                                </span>
                            </div>
                        </button>
                    ))}
                    {availableLooks.length > 0 && (
                        <button
                            type="button"
                            onClick={() => setShowAddLook((v) => !v)}
                            className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#CBBBA6] px-3.5 py-2 text-xs font-semibold text-[#8B1E3F] hover:border-[#8B1E3F] hover:bg-[#FAF7F2]"
                        >
                            <Plus className="h-3.5 w-3.5" /> Add Look
                        </button>
                    )}
                </div>

                {showAddLook && availableLooks.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-[#FAF7F2] p-3">
                        <select
                            value={addLookId || availableLooks[0]?.id}
                            onChange={(e) => setAddLookId(e.target.value)}
                            className="min-w-[200px] flex-1 rounded-xl border border-[#DFD4C5] bg-white px-3 py-1.5 text-xs font-semibold"
                        >
                            {availableLooks.map((l) => (
                                <option key={l.id} value={l.id}>
                                    {l.title} {l.price_inr !== null ? `(₹${l.price_inr.toLocaleString('en-IN')})` : ''}
                                </option>
                            ))}
                        </select>
                        <button
                            type="button"
                            disabled={addLookBusy}
                            onClick={() => {
                                const targetId = addLookId || availableLooks[0]?.id;
                                if (!targetId) {
                                    return;
                                }
                                setAddLookBusy(true);
                                router.post(
                                    `/shares/${campaign.id}/looks`,
                                    { look_ids: [targetId], announce_in_rooms: true },
                                    {
                                        preserveScroll: true,
                                        onSuccess: () => setShowAddLook(false),
                                        onFinish: () => setAddLookBusy(false),
                                    },
                                );
                            }}
                            className="inline-flex items-center gap-1 rounded-full bg-[#8B1E3F] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#6B132E] disabled:opacity-50"
                        >
                            <Send className="h-3 w-3" />
                            {addLookBusy ? 'Sending…' : 'Send to Room'}
                        </button>
                    </div>
                )}
            </div>

            <div className="grid gap-5 lg:grid-cols-12">
                {/* Left Sidebar: Approvals + Rooms + Guests */}
                <div className="space-y-5 lg:col-span-4">
                    {pendingParticipants.length > 0 && (
                        <div className="rounded-3xl border border-amber-300 bg-amber-50 p-4">
                            <div className="mb-2.5 flex items-center gap-2 text-xs font-bold text-amber-950">
                                <ShieldAlert className="h-4 w-4" />
                                Waiting for Approval ({pendingParticipants.length})
                            </div>
                            <div className="space-y-2.5">
                                {pendingParticipants.map((p) => (
                                    <div key={p.id} className="space-y-2 rounded-2xl border border-amber-200 bg-white p-3">
                                        <p className="text-xs font-bold text-[#141115]">{p.self_declared_name}</p>
                                        <div className="flex flex-wrap gap-1.5">
                                            {campaign.rooms.map((room) => (
                                                <button
                                                    key={room.id}
                                                    type="button"
                                                    onClick={() => approveParticipant(p, { roomId: room.id })}
                                                    className="rounded-full bg-[#8B1E3F] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#6B132E]"
                                                >
                                                    Add to {room.name}
                                                </button>
                                            ))}
                                            <button
                                                type="button"
                                                onClick={() => approveParticipant(p, { createPrivate: true })}
                                                className="rounded-full bg-[#141115] px-2.5 py-1 text-[11px] font-semibold text-white"
                                            >
                                                1:1 Private
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => approveParticipant(p, { status: 'rejected' })}
                                                className="rounded-full border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-700"
                                            >
                                                Reject
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Rooms */}
                    <div className="rounded-3xl border border-[#E7DED1] bg-white p-4 shadow-xs">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-xs font-bold uppercase tracking-wide text-[#5B5258]">
                                Rooms ({campaign.rooms.length})
                            </h2>
                            {campaign.sharing_mode === 'custom_sharing' && (
                                <button
                                    type="button"
                                    onClick={() => setShowAddRoom((v) => !v)}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B1E3F]"
                                >
                                    <Plus className="h-3.5 w-3.5" /> New Room
                                </button>
                            )}
                        </div>
                        <div className="space-y-1.5">
                            {campaign.rooms.map((room) => {
                                const isActive = activeRoom?.id === room.id;
                                return (
                                    <button
                                        key={room.id}
                                        type="button"
                                        onClick={() => {
                                            setActiveRoomId(room.id);
                                            setActivePanel('chat');
                                        }}
                                        className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-left transition ${
                                            isActive
                                                ? 'bg-[#8B1E3F] text-white'
                                                : 'bg-[#FAF7F2] text-[#141115] hover:bg-[#F3ECE2]'
                                        }`}
                                    >
                                        <div className="min-w-0">
                                            <p className="truncate text-xs font-bold">{room.name}</p>
                                            <p className={`text-[10px] ${isActive ? 'text-white/80' : 'text-[#6B6168]'}`}>
                                                {room.participants.length} guest(s)
                                            </p>
                                        </div>
                                        <span
                                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                                isActive ? 'bg-white/20 text-white' : 'bg-white text-[#8B1E3F]'
                                            }`}
                                        >
                                            {room.messages.length}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        {showAddRoom && campaign.sharing_mode === 'custom_sharing' && (
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    roomForm.post(`/shares/${campaign.id}/rooms`, {
                                        preserveScroll: true,
                                        onSuccess: () => {
                                            roomForm.reset('name');
                                            setShowAddRoom(false);
                                        },
                                    });
                                }}
                                className="mt-3 flex gap-2 border-t border-[#F1E8DB] pt-3"
                            >
                                <input
                                    type="text"
                                    placeholder="Room name (e.g. Friends)"
                                    value={roomForm.data.name}
                                    onChange={(e) => roomForm.setData('name', e.target.value)}
                                    className="min-w-0 flex-1 rounded-xl border border-[#DFD4C5] px-3 py-1.5 text-xs"
                                    required
                                />
                                <button
                                    type="submit"
                                    className="rounded-xl bg-[#141115] px-3 py-1.5 text-xs font-semibold text-white"
                                >
                                    Add
                                </button>
                            </form>
                        )}
                    </div>

                    {/* Guests + Optional Personal Invite */}
                    <div className="rounded-3xl border border-[#E7DED1] bg-white p-4 shadow-xs">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-xs font-bold uppercase tracking-wide text-[#5B5258]">
                                Guests ({campaign.participants.length})
                            </h2>
                            <button
                                type="button"
                                onClick={() => setShowPersonalInvite((v) => !v)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B1E3F]"
                            >
                                <UserPlus className="h-3.5 w-3.5" /> Personal Link
                            </button>
                        </div>

                        {campaign.participants.length === 0 ? (
                            <p className="text-xs text-[#6B6168]">No guests have joined yet.</p>
                        ) : (
                            <div className="space-y-2">
                                {campaign.participants.map((p) => (
                                    <div key={p.id} className="rounded-2xl bg-[#FAF7F2] p-2.5 text-xs">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <p className="font-bold text-[#141115]">
                                                    {p.display_name}{' '}
                                                    {p.customer_nickname && (
                                                        <span className="font-normal text-[#6B6168]">
                                                            ({p.self_declared_name})
                                                        </span>
                                                    )}
                                                </p>
                                                <p className="text-[11px] text-[#6B6168] capitalize">
                                                    {p.customer_relationship || p.approval_status}
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setEditingParticipant(editingParticipant === p.id ? null : p.id);
                                                    setPartNickname(p.customer_nickname || '');
                                                    setPartRelation(p.customer_relationship || '');
                                                    setPartRoomId(p.room_id || '');
                                                }}
                                                className="font-semibold text-[#8B1E3F] hover:underline"
                                            >
                                                Edit
                                            </button>
                                        </div>

                                        {editingParticipant === p.id && (
                                            <div className="mt-2 space-y-2 border-t border-[#E7DED1] pt-2">
                                                <input
                                                    type="text"
                                                    placeholder="Private nickname"
                                                    value={partNickname}
                                                    onChange={(e) => setPartNickname(e.target.value)}
                                                    className="w-full rounded-lg border border-[#DFD4C5] bg-white px-2.5 py-1.5 text-xs"
                                                />
                                                <input
                                                    type="text"
                                                    placeholder="Relationship (e.g. Mother)"
                                                    value={partRelation}
                                                    onChange={(e) => setPartRelation(e.target.value)}
                                                    className="w-full rounded-lg border border-[#DFD4C5] bg-white px-2.5 py-1.5 text-xs"
                                                />
                                                <select
                                                    value={partRoomId}
                                                    onChange={(e) => setPartRoomId(e.target.value)}
                                                    className="w-full rounded-lg border border-[#DFD4C5] bg-white px-2.5 py-1.5 text-xs"
                                                >
                                                    <option value="">Keep current room</option>
                                                    {campaign.rooms.map((r) => (
                                                        <option key={r.id} value={r.id}>
                                                            {r.name}
                                                        </option>
                                                    ))}
                                                </select>
                                                <div className="flex justify-between gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => approveParticipant(p, { status: 'revoked' })}
                                                        className="text-red-700 hover:underline"
                                                    >
                                                        Revoke
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            approveParticipant(p, {
                                                                roomId: partRoomId || undefined,
                                                                status: 'approved',
                                                            })
                                                        }
                                                        className="rounded-full bg-[#8B1E3F] px-3 py-1 font-semibold text-white"
                                                    >
                                                        Save
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}

                        {showPersonalInvite && (
                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    inviteForm.post(`/shares/${campaign.id}/invitations`, {
                                        preserveScroll: true,
                                        onSuccess: () => {
                                            inviteForm.reset('intended_name', 'customer_nickname', 'customer_relationship');
                                            setShowPersonalInvite(false);
                                        },
                                    });
                                }}
                                className="mt-3 space-y-2 border-t border-[#F1E8DB] pt-3"
                            >
                                <input
                                    type="text"
                                    placeholder="Guest name (e.g. Rahul)"
                                    value={inviteForm.data.intended_name}
                                    onChange={(e) => inviteForm.setData('intended_name', e.target.value)}
                                    className="w-full rounded-xl border border-[#DFD4C5] px-3 py-1.5 text-xs"
                                    required
                                />
                                <div className="grid grid-cols-2 gap-2">
                                    <input
                                        type="text"
                                        placeholder="Nickname"
                                        value={inviteForm.data.customer_nickname}
                                        onChange={(e) => inviteForm.setData('customer_nickname', e.target.value)}
                                        className="rounded-xl border border-[#DFD4C5] px-3 py-1.5 text-xs"
                                    />
                                    <input
                                        type="text"
                                        placeholder="Relation"
                                        value={inviteForm.data.customer_relationship}
                                        onChange={(e) => inviteForm.setData('customer_relationship', e.target.value)}
                                        className="rounded-xl border border-[#DFD4C5] px-3 py-1.5 text-xs"
                                    />
                                </div>
                                {campaign.sharing_mode !== 'individual_feedback' && (
                                    <select
                                        value={inviteForm.data.room_id}
                                        onChange={(e) => inviteForm.setData('room_id', e.target.value)}
                                        className="w-full rounded-xl border border-[#DFD4C5] bg-white px-3 py-1.5 text-xs"
                                    >
                                        <option value="">Assign on join</option>
                                        {campaign.rooms.map((r) => (
                                            <option key={r.id} value={r.id}>
                                                {r.name}
                                            </option>
                                        ))}
                                    </select>
                                )}
                                <button
                                    type="submit"
                                    className="w-full rounded-full bg-[#141115] py-2 text-xs font-semibold text-white"
                                >
                                    Generate Personal Link
                                </button>
                            </form>
                        )}
                    </div>
                </div>

                {/* Right Main Workspace: Focused Chat / AI Summary Switcher */}
                <div className="space-y-4 lg:col-span-8">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E7DED1] bg-white p-1.5">
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => setActivePanel('chat')}
                                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                                    activePanel === 'chat'
                                        ? 'bg-[#8B1E3F] text-white'
                                        : 'text-[#5B5258] hover:bg-[#FAF7F2]'
                                }`}
                            >
                                <MessageSquare className="h-3.5 w-3.5" />
                                Room Chat
                            </button>
                            <button
                                type="button"
                                onClick={() => setActivePanel('summary')}
                                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                                    activePanel === 'summary'
                                        ? 'bg-[#8B1E3F] text-white'
                                        : 'text-[#5B5258] hover:bg-[#FAF7F2]'
                                }`}
                            >
                                <Sparkles className="h-3.5 w-3.5" />
                                AI Summary ({campaign.summaries.length})
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={() => runSummary('all_opinions')}
                            disabled={summaryBusy || campaign.rooms.length === 0}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#141115] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2E262B] disabled:opacity-50"
                        >
                            <Sparkles className="h-3.5 w-3.5 text-[#F7DF8D]" />
                            {summaryBusy ? 'Summarizing…' : 'Summarize Now'}
                        </button>
                    </div>

                    {activePanel === 'chat' ? (
                        <div className="flex h-[540px] flex-col overflow-hidden rounded-3xl border border-[#E7DED1] bg-white shadow-xs">
                            <div className="flex items-center justify-between border-b border-[#E7DED1] bg-[#FAF7F2] px-5 py-3">
                                <div>
                                    <h3 className="text-sm font-bold text-[#141115]">
                                        {activeRoom ? activeRoom.name : 'No room created yet'}
                                    </h3>
                                    {activeRoom && (
                                        <p className="text-[11px] text-[#6B6168]">
                                            {activeRoom.participants.map((p) => p.display_name).join(', ') ||
                                                'Waiting for guests to join'}
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div className="flex-1 space-y-3 overflow-y-auto bg-[#F8F4EE] p-4">
                                {!activeRoom || activeRoom.messages.length === 0 ? (
                                    <p className="py-20 text-center text-xs text-[#6B6168]">
                                        No messages yet. Copy the invite link above and share it with guests!
                                    </p>
                                ) : (
                                    <>
                                        {activeRoomVotes && activeRoomVotes.total > 0 && (
                                            <GraphicalVerdictChart
                                                title={`Live Votes in ${activeRoom.name}`}
                                                explicitVotes={activeRoomVotes.counts}
                                                votersByVote={activeRoomVotes.votersByVote}
                                                currentViewerName={auth.user?.name ?? null}
                                                compact
                                            />
                                        )}
                                        {activeRoom.messages.map((msg) => (
                                            <ChatBubble key={msg.id} message={msg} isSelf={msg.sender_type === 'customer'} />
                                        ))}
                                    </>
                                )}
                            </div>

                            {activeRoom && (
                                <div className="border-t border-[#E7DED1] bg-white p-3">
                                    <div className="mb-2 flex flex-wrap items-center gap-1.5">
                                        <span className="text-[11px] font-bold text-[#6B6168]">Cast Your Vote:</span>
                                        {(
                                            [
                                                { key: 'love' as const, label: '❤️ Love' },
                                                { key: 'like' as const, label: '👍 Good' },
                                                { key: 'maybe' as const, label: '🤔 Shade?' },
                                                { key: 'no' as const, label: '👎 Skip' },
                                            ]
                                        ).map((opt) => (
                                            <button
                                                key={opt.key}
                                                type="button"
                                                onClick={() => sendCustomerVote(opt.key)}
                                                className="rounded-full border border-[#DFD4C5] bg-[#FAF7F2] px-2.5 py-0.5 text-[11px] font-semibold text-[#141115] hover:border-[#8B1E3F] hover:bg-[#FDF7F8]"
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                    <form onSubmit={sendCustomerMsg} className="flex items-center gap-2">
                                        <input
                                            type="text"
                                            placeholder={`Message ${activeRoom.name}...`}
                                            value={msgForm.data.body}
                                            onChange={(e) => msgForm.setData('body', e.target.value)}
                                            className="flex-1 rounded-full border border-[#DFD4C5] bg-[#FAF7F2] px-4 py-2 text-sm focus:border-[#8B1E3F] focus:outline-none"
                                        />
                                        <button
                                            type="submit"
                                            className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6B132E]"
                                        >
                                            <Send className="h-3.5 w-3.5" />
                                            {t('send')}
                                        </button>
                                    </form>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="rounded-3xl border border-[#E7DED1] bg-white p-5 shadow-xs">
                            <div className="space-y-3 rounded-2xl bg-[#FAF7F2] p-4">
                                <div className="grid gap-2 sm:grid-cols-3">
                                    {[
                                        { id: 'all_opinions' as const, label: t('allOpinions') },
                                        { id: 'separate_room' as const, label: t('separateSummaries') },
                                        { id: 'custom_subset' as const, label: t('customSummary') },
                                    ].map((opt) => (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() => setSummaryScope(opt.id)}
                                            className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                                                summaryScope === opt.id
                                                    ? 'border-[#8B1E3F] bg-[#8B1E3F] text-white'
                                                    : 'border-[#DFD4C5] bg-white text-[#3C343A]'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>

                                {summaryScope === 'separate_room' && (
                                    <select
                                        value={summaryRoomIds[0] || ''}
                                        onChange={(e) => setSummaryRoomIds([e.target.value])}
                                        className="w-full rounded-xl border border-[#DFD4C5] bg-white px-3 py-2 text-xs font-semibold"
                                    >
                                        {campaign.rooms.map((r) => (
                                            <option key={r.id} value={r.id}>
                                                {r.name}
                                            </option>
                                        ))}
                                    </select>
                                )}

                                {summaryScope === 'custom_subset' && (
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <div>
                                            <p className="mb-1 text-[11px] font-bold uppercase text-[#5B5258]">Rooms</p>
                                            <div className="space-y-1">
                                                {campaign.rooms.map((r) => (
                                                    <label key={r.id} className="flex items-center gap-2 text-xs">
                                                        <input
                                                            type="checkbox"
                                                            checked={summaryRoomIds.includes(r.id)}
                                                            onChange={() =>
                                                                setSummaryRoomIds((prev) =>
                                                                    prev.includes(r.id)
                                                                        ? prev.filter((x) => x !== r.id)
                                                                        : [...prev, r.id],
                                                                )
                                                            }
                                                        />
                                                        {r.name}
                                                    </label>
                                                ))}
                                            </div>
                                        </div>
                                        <div>
                                            <p className="mb-1 text-[11px] font-bold uppercase text-[#5B5258]">
                                                People
                                            </p>
                                            <div className="space-y-1">
                                                {campaign.participants
                                                    .filter((p) => p.approval_status === 'approved')
                                                    .map((p) => (
                                                        <label key={p.id} className="flex items-center gap-2 text-xs">
                                                            <input
                                                                type="checkbox"
                                                                checked={summaryParticipantIds.includes(p.id)}
                                                                onChange={() =>
                                                                    setSummaryParticipantIds((prev) =>
                                                                        prev.includes(p.id)
                                                                            ? prev.filter((x) => x !== p.id)
                                                                            : [...prev, p.id],
                                                                    )
                                                                }
                                                            />
                                                            {p.display_name}
                                                        </label>
                                                    ))}
                                            </div>
                                        </div>
                                    </div>
                                )}

                                <button
                                    type="button"
                                    onClick={() => runSummary()}
                                    disabled={summaryBusy || campaign.rooms.length === 0}
                                    className="inline-flex items-center gap-2 rounded-full bg-[#141115] px-5 py-2 text-xs font-bold text-white hover:bg-[#2E262B] disabled:opacity-50"
                                >
                                    <Sparkles className="h-3.5 w-3.5 text-[#F7DF8D]" />
                                    {summaryBusy ? 'Summarizing…' : t('summarizeOpinions')}
                                </button>
                            </div>

                            <div className="mt-4 space-y-3">
                                {campaign.summaries.length === 0 ? (
                                    <p className="py-8 text-center text-xs text-[#6B6168]">
                                        No summaries yet. Click Summarize to get an instant decision breakdown.
                                    </p>
                                ) : (
                                    campaign.summaries.map((sum) => (
                                        <div
                                            key={sum.id}
                                            className={`rounded-2xl border p-4 ${
                                                sum.is_disregarded
                                                    ? 'border-stone-200 bg-stone-50 opacity-60'
                                                    : 'border-[#E7DED1] bg-white'
                                            }`}
                                        >
                                            <div className="mb-2 flex items-center justify-between gap-2">
                                                <span className="rounded-full bg-[#F5EBD6] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#6F5010]">
                                                    {sum.scope_type.replace('_', ' ')}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        router.patch(
                                                            `/shares/${campaign.id}/summaries/${sum.id}`,
                                                            { is_disregarded: !sum.is_disregarded },
                                                            { preserveScroll: true },
                                                        )
                                                    }
                                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#6B6168] hover:text-[#8B1E3F]"
                                                >
                                                    <ChevronDown className="h-3 w-3" />
                                                    {sum.is_disregarded ? 'Restore' : 'Hide'}
                                                </button>
                                            </div>

                                            <p className="text-sm leading-relaxed font-medium text-[#141115]">
                                                {sum.summary_text}
                                            </p>

                                            <div className="mt-3 space-y-2.5">
                                                {sum.structured_payload.explicit_votes && (
                                                    <GraphicalVerdictChart
                                                        title="Votes & Who Voted in This Summary"
                                                        explicitVotes={sum.structured_payload.explicit_votes}
                                                        votersByVote={
                                                            sum.structured_payload.voters_by_vote ??
                                                            campaignFallbackVotes.votersByVote
                                                        }
                                                        currentViewerName={auth.user?.name ?? null}
                                                    />
                                                )}
                                                {sum.structured_payload.suggested_next_step && (
                                                    <div className="rounded-xl bg-emerald-50 p-2.5 text-xs text-emerald-950">
                                                        <span className="inline-flex items-center gap-1 font-bold">
                                                            <CheckCircle2 className="h-3.5 w-3.5" /> Next:
                                                        </span>{' '}
                                                        {sum.structured_payload.suggested_next_step}
                                                    </div>
                                                )}
                                            </div>

                                            {sum.structured_payload.concerns_and_disagreements &&
                                                sum.structured_payload.concerns_and_disagreements.length > 0 && (
                                                    <div className="mt-2.5 rounded-xl bg-amber-50 p-2.5 text-xs text-amber-950">
                                                        <strong>Points raised:</strong>{' '}
                                                        {sum.structured_payload.concerns_and_disagreements.join(' • ')}
                                                    </div>
                                                )}

                                            {sum.customer_correction_note && (
                                                <p className="mt-2 rounded-xl bg-blue-50 px-3 py-1.5 text-xs text-blue-900">
                                                    <strong>Note:</strong> {sum.customer_correction_note}
                                                </p>
                                            )}

                                            <div className="mt-2.5 flex gap-2">
                                                <input
                                                    type="text"
                                                    placeholder="Add personal note..."
                                                    value={correctionText[sum.id] ?? ''}
                                                    onChange={(e) =>
                                                        setCorrectionText((prev) => ({
                                                            ...prev,
                                                            [sum.id]: e.target.value,
                                                        }))
                                                    }
                                                    className="flex-1 rounded-xl border border-[#DFD4C5] px-3 py-1.5 text-xs"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        router.patch(
                                                            `/shares/${campaign.id}/summaries/${sum.id}`,
                                                            { customer_correction_note: correctionText[sum.id] || '' },
                                                            { preserveScroll: true },
                                                        )
                                                    }
                                                    className="rounded-xl border border-[#DFD4C5] px-3 py-1.5 text-xs font-semibold hover:border-[#8B1E3F]"
                                                >
                                                    Save
                                                </button>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <ImageLightbox
                items={lightboxItems}
                activeIndex={lightboxIdx}
                onClose={() => setLightboxIdx(null)}
                onChangeIndex={setLightboxIdx}
            />
        </AppShell>
    );
}
