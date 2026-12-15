import { usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    Check,
    Copy,
    CornerUpLeft,
    ExternalLink,
    ImagePlus,
    Lock,
    MessageCircle,
    MoreVertical,
    Plus,
    RefreshCw,
    Scale,
    Send,
    Share2,
    Sparkles,
    Store,
    Users,
    X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import ChatMediaCard from '@/components/ChatMediaCard';
import {
    GraphicalComparisonCards,
    GraphicalVerdictChart,
    VoterAvatarChips,
    type ComparisonPollSummary,
    type RoomVoteBreakdown,
    type VoteKey,
    type VoterDetailEntry,
} from '@/components/GraphicalVoteBoard';
import VoiceRecorder from '@/components/VoiceRecorder';
import { initEcho } from '@/lib/echo';
import { brandText, isShopFeatureEnabled, shopRequest, type ShopBrand } from '@/lib/showroom';
import type { SharedPageProps } from '@/types/curate';

export interface FloorMessageItem {
    id: number;
    sender_type: 'customer' | 'salesman';
    sender_label: string;
    body: string;
    created_at: string | null;
    product: {
        code: string;
        name: string;
        colour: string | null;
        price_inr: number;
        photo_url: string;
    } | null;
}

export interface CircleComparisonOption {
    label: string;
    code: string;
    name: string;
    price_inr: number;
    image_url: string;
    product_photo_url?: string | null;
    product_url: string;
}

export interface SessionPreviewOption {
    id: string;
    product_code: string;
    product_name: string;
    price_inr: number;
    image_url: string;
}

export interface CircleMessageItem {
    id: number;
    sender_type: 'customer' | 'guest';
    sender_name: string;
    body: string;
    audio_url?: string | null;
    duration_seconds?: number | null;
    transcript?: string | null;
    translated_text?: string | null;
    audio_locale?: string | null;
    vote_value: string | null;
    reactions: Record<string, number>;
    reaction_voters?: Record<string, string[]>;
    comparison_items?: CircleComparisonOption[];
    comparison_votes?: Record<string, string[]>;
    created_at: string | null;
    product: {
        code: string;
        name: string;
        colour: string | null;
        price_inr: number;
        photo_url: string;
        url: string;
    } | null;
    preview_image_url: string | null;
}

export interface CircleRoomItem {
    id: string;
    room_type: 'group' | 'direct';
    name: string;
    invite_url: string;
    participants: string[];
    vote_breakdown?: RoomVoteBreakdown;
    messages: CircleMessageItem[];
}

export interface CircleSummaryItem {
    id: number;
    scope_type: 'all_rooms' | 'single_room';
    room_id: string | null;
    room_name: string;
    summary_text: string;
    explicit_votes: { love?: number; like?: number; maybe?: number; no?: number } | null;
    voters_by_vote?: Record<string, string[]> | null;
    voter_details?: VoterDetailEntry[];
    comparison_polls?: ComparisonPollSummary[];
    inferred_sentiment: { overall_sentiment?: string; positive?: number; mixed_or_suggestions?: number; negative?: number } | null;
    highlights: string[];
    message_count: number;
    created_at: string | null;
}

export interface CircleStatePayload {
    rooms: CircleRoomItem[];
    summaries: CircleSummaryItem[];
}

export interface ShowroomVisitChatContext {
    customer_code: string;
    name?: string | null;
    liked_codes: string[];
    cart_codes: string[];
    messages?: FloorMessageItem[];
}

interface ShowroomChatDockProps {
    shop: ShopBrand;
    visit: ShowroomVisitChatContext;
    open: boolean;
    onClose: () => void;
    currentProduct?: {
        code: string;
        name: string;
        price_inr: number;
    } | null;
    currentPreviewId?: string | null;
    sessionPreviews?: SessionPreviewOption[];
    initialCircle?: CircleStatePayload | null;
    preferredTab?: 'owner' | 'circle';
    preferredRoomType?: 'group' | 'direct';
    preferredFocusKey?: number;
    onToggleProduct?: (code: string, action: 'like' | 'cart') => Promise<void> | void;
    onFloorSync?: (messages: FloorMessageItem[], visitState: unknown) => void;
}

const QUICK_EMOJIS = ['❤️', '👍', '🤔', '👎', '✨'] as const;

function formatChatClock(iso?: string | null): string {
    if (!iso) {
        return '';
    }
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) {
        return '';
    }

    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * WhatsApp-style mobile chat shell: simple Chats List -> single uncluttered Chat Screen.
 */
export default function ShowroomChatDock({
    shop,
    visit,
    open,
    onClose,
    currentProduct = null,
    currentPreviewId = null,
    sessionPreviews = [],
    initialCircle = null,
    preferredTab = 'owner',
    preferredRoomType = 'group',
    preferredFocusKey = 0,
    onToggleProduct,
    onFloorSync,
}: ShowroomChatDockProps) {
    const { props: shared } = usePage<SharedPageProps>();
    const canFloorChat = isShopFeatureEnabled(shop, 'floor_salesman_chat');
    const canCircleChat = isShopFeatureEnabled(shop, 'family_circle_chat');

    const [screen, setScreen] = useState<'list' | 'thread'>(preferredFocusKey > 0 ? 'thread' : 'list');
    const [activeTab, setActiveTab] = useState<'owner' | 'circle'>(
        preferredTab === 'owner' && !canFloorChat
            ? 'circle'
            : preferredTab === 'circle' && !canCircleChat
              ? 'owner'
              : preferredTab,
    );

    // Owner / Floor Salesman chat
    const [floorMessages, setFloorMessages] = useState<FloorMessageItem[]>(visit.messages ?? []);
    const [floorInput, setFloorInput] = useState('');
    const [floorSending, setFloorSending] = useState(false);

    // Family Circle & 1-on-1 rooms
    const [rooms, setRooms] = useState<CircleRoomItem[]>(initialCircle?.rooms ?? []);
    const [summaries, setSummaries] = useState<CircleSummaryItem[]>(initialCircle?.summaries ?? []);
    const [selectedRoomId, setSelectedRoomId] = useState<string>(initialCircle?.rooms[0]?.id ?? '');
    const [circleLoading, setCircleLoading] = useState(false);
    const [circleInput, setCircleInput] = useState('');
    const [circleSending, setCircleSending] = useState(false);
    const [voiceLocale, setVoiceLocale] = useState<'en' | 'hi' | 'ta' | 'te' | 'gu' | 'mr' | 'bn'>('hi');
    const [replyTarget, setReplyTarget] = useState<{ sender: string; snippet: string } | null>(null);
    const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);
    const [compareTitle, setCompareTitle] = useState('');
    const [newRoomName, setNewRoomName] = useState('');
    const [newRoomType, setNewRoomType] = useState<'group' | 'direct'>('direct');
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const [summarizing, setSummarizing] = useState(false);
    const [circleError, setCircleError] = useState('');

    // Sleek on-demand WhatsApp panels (never stacked simultaneously)
    const [creatingRoom, setCreatingRoom] = useState(false);
    const [inviteOpen, setInviteOpen] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    const [attachOpen, setAttachOpen] = useState(false);
    const [comparingOpen, setComparingOpen] = useState(false);
    const [shareLookOpen, setShareLookOpen] = useState(false);
    const [summaryOpen, setSummaryOpen] = useState(false);

    const inviteInputRef = useRef<HTMLInputElement>(null);
    const floorEndRef = useRef<HTMLDivElement>(null);
    const circleEndRef = useRef<HTMLDivElement>(null);
    const prevCountsRef = useRef<{ floor: number; circle: number }>({ floor: 0, circle: 0 });
    const onFloorSyncRef = useRef(onFloorSync);
    onFloorSyncRef.current = onFloorSync;
    const roomsRef = useRef(rooms);
    roomsRef.current = rooms;
    const lastFocusKeyRef = useRef<number>(preferredFocusKey);
    const pendingRoomTypeRef = useRef<'group' | 'direct' | null>(null);

    useEffect(() => {
        if (visit.messages) {
            setFloorMessages(visit.messages);
        }
    }, [visit.messages]);

    useEffect(() => {
        if (!initialCircle) return;
        setRooms(initialCircle.rooms);
        setSummaries(initialCircle.summaries);
        setSelectedRoomId((prev) => {
            if (prev && initialCircle.rooms.some((r) => r.id === prev)) return prev;
            const preferred = initialCircle.rooms.find((r) => r.room_type === preferredRoomType);
            return preferred?.id ?? initialCircle.rooms[0]?.id ?? '';
        });
    }, [initialCircle, preferredRoomType]);

    // Jump to the requested thread ONLY once when preferredFocusKey increments — never on background sync polls!
    useEffect(() => {
        if (preferredFocusKey === 0 || preferredFocusKey === lastFocusKeyRef.current) {
            return;
        }
        lastFocusKeyRef.current = preferredFocusKey;
        setActiveTab(preferredTab);
        setScreen('thread');
        setMenuOpen(false);
        setAttachOpen(false);
        setInviteOpen(false);
        if (preferredTab === 'circle') {
            pendingRoomTypeRef.current = preferredRoomType;
            const match = roomsRef.current.find((r) => r.room_type === preferredRoomType);
            if (match) {
                setSelectedRoomId(match.id);
                pendingRoomTypeRef.current = null;
            }
        } else {
            pendingRoomTypeRef.current = null;
        }
    }, [preferredFocusKey, preferredTab, preferredRoomType]);

    // If preferred room hadn't loaded yet at jump time, select it once as soon as rooms arrive.
    useEffect(() => {
        const wantedType = pendingRoomTypeRef.current;
        if (!wantedType || rooms.length === 0) return;
        const match = rooms.find((r) => r.room_type === wantedType) ?? rooms[0];
        if (match) {
            setSelectedRoomId(match.id);
        }
        pendingRoomTypeRef.current = null;
    }, [rooms]);

    const syncAll = useCallback(async () => {
        setCircleLoading(true);
        const [floorResult, circleResult] = await Promise.allSettled([
            shopRequest<{ messages: FloorMessageItem[]; customer_visit: unknown }>(`/s/${shop.slug}/chat`),
            shopRequest<CircleStatePayload>(`/s/${shop.slug}/circle`),
        ]);

        if (floorResult.status === 'fulfilled') {
            setFloorMessages(floorResult.value.messages);
            onFloorSyncRef.current?.(floorResult.value.messages, floorResult.value.customer_visit);
        } else if (floorResult.reason && canFloorChat) {
            setCircleError(
                floorResult.reason instanceof Error
                    ? floorResult.reason.message
                    : 'Could not sync showroom staff chat.',
            );
        }

        if (circleResult.status === 'fulfilled') {
            setRooms(circleResult.value.rooms);
            setSummaries(circleResult.value.summaries);
            if (floorResult.status === 'fulfilled' || !canFloorChat) {
                setCircleError('');
            }
            setSelectedRoomId((prev) =>
                prev && circleResult.value.rooms.some((r) => r.id === prev)
                    ? prev
                    : (circleResult.value.rooms[0]?.id ?? ''),
            );
        } else if (canCircleChat) {
            setCircleError(
                circleResult.reason instanceof Error
                    ? circleResult.reason.message
                    : 'Could not load family & 1-on-1 chat rooms.',
            );
        }
        setCircleLoading(false);
    }, [shop.slug, canFloorChat, canCircleChat]);

    useEffect(() => {
        if (!open) return;

        const onKeyDown = (ev: KeyboardEvent) => {
            if (ev.key === 'Escape') {
                if (menuOpen) {
                    setMenuOpen(false);
                } else if (attachOpen) {
                    setAttachOpen(false);
                } else if (screen === 'thread') {
                    setScreen('list');
                } else {
                    onClose();
                }
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, menuOpen, attachOpen, screen, onClose]);

    useEffect(() => {
        if (!open) return;

        void syncAll();
        const timer = window.setInterval(() => {
            void syncAll();
        }, 4000);

        const echo = shared.reverb?.enabled ? initEcho(shared.reverb) : undefined;
        const floorChannel = `shop-visit.${shop.slug}.${visit.customer_code}`;
        const roomChannel = selectedRoomId ? `circle-room.${selectedRoomId}` : '';

        if (echo) {
            echo.channel(floorChannel).listen('.floor.updated', () => void syncAll());
            if (roomChannel) {
                echo.channel(roomChannel).listen('.circle.updated', () => void syncAll());
            }
        }

        return () => {
            window.clearInterval(timer);
            if (echo) {
                echo.leaveChannel(floorChannel);
                if (roomChannel) {
                    echo.leaveChannel(roomChannel);
                }
            }
        };
    }, [open, syncAll, shop.slug, visit.customer_code, selectedRoomId, shared.reverb]);

    const activeRoomForScroll = rooms.find((r) => r.id === selectedRoomId) ?? rooms[0] ?? null;
    const activeCircleMsgCount = activeRoomForScroll?.messages.length ?? 0;

    useEffect(() => {
        if (!open || screen !== 'thread') return;
        if (floorMessages.length > prevCountsRef.current.floor) {
            floorEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
        prevCountsRef.current.floor = floorMessages.length;
    }, [open, screen, floorMessages.length]);

    useEffect(() => {
        if (!open || screen !== 'thread') return;
        if (activeCircleMsgCount > prevCountsRef.current.circle) {
            circleEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
        prevCountsRef.current.circle = activeCircleMsgCount;
    }, [open, screen, activeCircleMsgCount, selectedRoomId]);

    if (!open) {
        return null;
    }

    const activeRoom = rooms.find((r) => r.id === selectedRoomId) ?? rooms[0] ?? null;
    const viewerName = visit.name?.trim() || visit.customer_code;

    const effectiveTab: 'owner' | 'circle' =
        activeTab === 'owner' && !canFloorChat
            ? 'circle'
            : activeTab === 'circle' && !canCircleChat
              ? 'owner'
              : activeTab;

    const openFloorThread = () => {
        setActiveTab('owner');
        setScreen('thread');
        setMenuOpen(false);
        setAttachOpen(false);
        setInviteOpen(false);
    };

    const openCircleThread = (roomId: string) => {
        setSelectedRoomId(roomId);
        setActiveTab('circle');
        setScreen('thread');
        setMenuOpen(false);
        setAttachOpen(false);
        setInviteOpen(false);
    };

    const sendCircleQuickVote = async (voteValue: VoteKey) => {
        if (!activeRoom) return;
        setCircleSending(true);
        setCircleError('');
        try {
            const res = await shopRequest<CircleStatePayload>(
                `/s/${shop.slug}/circle/rooms/${activeRoom.id}/messages`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        vote_value: voteValue,
                        body: circleInput.trim() || null,
                        product_code: currentProduct?.code ?? null,
                        preview_id: currentPreviewId ?? null,
                    }),
                },
            );
            setRooms(res.rooms);
            setSummaries(res.summaries);
            setCircleInput('');
            setAttachOpen(false);
        } catch (ex) {
            setCircleError((ex as Error).message);
        } finally {
            setCircleSending(false);
        }
    };

    const sendCircleVoice = async (blob: Blob, durationSeconds: number) => {
        if (!activeRoom) return;
        setCircleSending(true);
        setCircleError('');
        try {
            const body = new FormData();
            body.set('audio', blob, `voice-${Date.now()}.webm`);
            body.set('duration_seconds', String(durationSeconds));
            body.set('audio_locale', voiceLocale);
            if (circleInput.trim()) body.set('body', circleInput.trim());
            const res = await shopRequest<CircleStatePayload>(
                `/s/${shop.slug}/circle/rooms/${activeRoom.id}/messages`,
                { method: 'POST', body },
            );
            setRooms(res.rooms);
            setSummaries(res.summaries);
            setCircleInput('');
        } catch (ex) {
            setCircleError((ex as Error).message);
        } finally {
            setCircleSending(false);
        }
    };

    const sendComparisonPoll = async (e: FormEvent) => {
        e.preventDefault();
        if (!activeRoom || selectedCompareIds.length < 2) {
            setCircleError('Pick at least 2 looks to compare side-by-side.');
            return;
        }
        setCircleSending(true);
        setCircleError('');
        try {
            const res = await shopRequest<CircleStatePayload>(
                `/s/${shop.slug}/circle/rooms/${activeRoom.id}/compare`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        body: compareTitle.trim() || 'Which outfit looks best on me? Vote below!',
                        preview_ids: selectedCompareIds,
                    }),
                },
            );
            setRooms(res.rooms);
            setSummaries(res.summaries);
            setComparingOpen(false);
            setSelectedCompareIds([]);
            setCompareTitle('');
        } catch (ex) {
            setCircleError((ex as Error).message);
        } finally {
            setCircleSending(false);
        }
    };

    const voteComparisonOption = async (messageId: number, optionIndex: number) => {
        setCircleError('');
        try {
            const res = await shopRequest<CircleStatePayload>(
                `/s/${shop.slug}/circle/messages/${messageId}/vote-option`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ option_index: optionIndex }),
                },
            );
            setRooms(res.rooms);
            setSummaries(res.summaries);
        } catch (ex) {
            setCircleError(ex instanceof Error ? ex.message : 'Could not save vote.');
        }
    };

    const sendFloorMessage = async (text: string, productCode?: string) => {
        const trimmed = text.trim();
        if (!trimmed) return;
        setFloorSending(true);
        setCircleError('');
        try {
            const res = await shopRequest<{ messages: FloorMessageItem[] }>(`/s/${shop.slug}/chat`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    body: trimmed,
                    product_code: productCode ?? currentProduct?.code ?? null,
                }),
            });
            setFloorMessages(res.messages);
            setFloorInput('');
            setAttachOpen(false);
        } catch (ex) {
            setCircleError(ex instanceof Error ? ex.message : 'Could not send message to showroom desk.');
        } finally {
            setFloorSending(false);
        }
    };

    const sendCircleMessage = async (
        text: string,
        attachCurrentOutfit = false,
        explicitOutfit?: { productCode: string | null; previewId: string | null },
    ) => {
        if (!activeRoom) return;
        const trimmed = text.trim();
        if (!trimmed) return;
        const finalBody = replyTarget
            ? `↩ @${replyTarget.sender} ("${replyTarget.snippet}"):\n${trimmed}`
            : trimmed;
        setCircleSending(true);
        setCircleError('');
        try {
            const res = await shopRequest<{ rooms: CircleRoomItem[]; summaries: CircleSummaryItem[] }>(
                `/s/${shop.slug}/circle/rooms/${activeRoom.id}/messages`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        body: finalBody,
                        product_code: explicitOutfit
                            ? explicitOutfit.productCode
                            : attachCurrentOutfit
                              ? (currentProduct?.code ?? null)
                              : null,
                        preview_id: explicitOutfit
                            ? explicitOutfit.previewId
                            : attachCurrentOutfit
                              ? (currentPreviewId ?? null)
                              : null,
                    }),
                },
            );
            setRooms(res.rooms);
            setSummaries(res.summaries);
            setCircleInput('');
            setReplyTarget(null);
            setShareLookOpen(false);
            setAttachOpen(false);
        } catch (ex) {
            setCircleError((ex as Error).message);
        } finally {
            setCircleSending(false);
        }
    };

    const handleCreateRoom = async (e: FormEvent) => {
        e.preventDefault();
        if (!newRoomName.trim()) return;
        setCircleError('');
        try {
            const res = await shopRequest<{
                rooms: CircleRoomItem[];
                summaries: CircleSummaryItem[];
                created_room_id: string;
            }>(`/s/${shop.slug}/circle/rooms`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: newRoomName.trim(), room_type: newRoomType }),
            });
            setRooms(res.rooms);
            setSummaries(res.summaries);
            setNewRoomName('');
            setCreatingRoom(false);
            openCircleThread(res.created_room_id);
        } catch (ex) {
            setCircleError((ex as Error).message);
        }
    };

    const handleReact = async (messageId: number, emoji: string) => {
        try {
            const res = await shopRequest<{ rooms: CircleRoomItem[]; summaries: CircleSummaryItem[] }>(
                `/s/${shop.slug}/circle/messages/${messageId}/react`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ emoji }),
                },
            );
            setRooms(res.rooms);
        } catch (ex) {
            setCircleError(ex instanceof Error ? ex.message : 'Could not update reaction.');
        }
    };

    const handleSummarize = async (roomId?: string) => {
        setSummarizing(true);
        setCircleError('');
        setMenuOpen(false);
        setAttachOpen(false);
        try {
            const res = await shopRequest<{ rooms: CircleRoomItem[]; summaries: CircleSummaryItem[] }>(
                `/s/${shop.slug}/circle/summarize`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ room_id: roomId ?? null }),
                },
            );
            setRooms(res.rooms);
            setSummaries(res.summaries);
            setSummaryOpen(true);
        } catch (ex) {
            setCircleError((ex as Error).message);
        } finally {
            setSummarizing(false);
        }
    };

    const copyInvite = async (room: CircleRoomItem) => {
        let copied = false;
        try {
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(room.invite_url);
                copied = true;
            }
        } catch {
            copied = false;
        }

        if (!copied && inviteInputRef.current) {
            inviteInputRef.current.focus();
            inviteInputRef.current.select();
            try {
                copied = document.execCommand('copy');
            } catch {
                copied = false;
            }
        }

        if (copied) {
            setCopiedId(room.id);
            window.setTimeout(() => setCopiedId(null), 2000);
        } else {
            inviteInputRef.current?.focus();
            inviteInputRef.current?.select();
            setCircleError('Tap and copy the invite link below.');
        }
    };

    const lastFloorMsg = floorMessages[floorMessages.length - 1] ?? null;
    const accent = shop.brand_colour || '#8B1E3F';
    const accentContrast = brandText(accent);

    const renderChatsList = () => (
        <>
            {/* Chats List Header matched to Showroom Theme */}
            <div
                className="flex items-center justify-between px-2 py-3 sm:px-3"
                style={{ backgroundColor: accent, color: accentContrast }}
            >
                <div className="flex min-w-0 items-center gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-black/15"
                        aria-label="Back to showroom"
                        title="Back to showroom"
                    >
                        <ArrowLeft className="h-5 w-5" />
                    </button>
                    <div className="min-w-0">
                        <h2 className="text-base font-bold tracking-tight">Chats</h2>
                        <p className="truncate text-[11px] opacity-80">
                            {shop.name} · Pass {visit.customer_code}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-1">
                    {canCircleChat && (
                        <button
                            type="button"
                            onClick={() => setCreatingRoom((v) => !v)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/15"
                            title="New family or friend chat"
                            aria-label="New chat room"
                        >
                            <Plus className="h-5 w-5" />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onClose}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/15"
                        aria-label="Close chats"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>
            </div>

            {circleError && (
                <div className="flex items-center justify-between gap-2 bg-red-50 px-3 py-1.5 text-[11px] text-red-700">
                    <span className="truncate">{circleError}</span>
                    <button
                        type="button"
                        onClick={() => void syncAll()}
                        className="inline-flex shrink-0 items-center gap-1 font-bold"
                    >
                        <RefreshCw className="h-3 w-3" /> Retry
                    </button>
                </div>
            )}

            {creatingRoom && (
                <form
                    onSubmit={handleCreateRoom}
                    className="flex flex-wrap gap-2 border-b border-[#E7DED1] bg-[#FAF7F2] p-3"
                >
                    <input
                        type="text"
                        required
                        value={newRoomName}
                        onChange={(e) => setNewRoomName(e.target.value)}
                        placeholder="Chat name (e.g. Didi Private)"
                        className="min-w-[140px] flex-1 rounded-full border border-[#DFD4C5] bg-white px-3.5 py-2 text-xs text-[#141115] focus:outline-none"
                    />
                    <select
                        value={newRoomType}
                        onChange={(e) => setNewRoomType(e.target.value as 'group' | 'direct')}
                        className="rounded-full border border-[#DFD4C5] bg-white px-3 py-2 text-xs text-[#141115]"
                    >
                        <option value="group">Group</option>
                        <option value="direct">1-on-1</option>
                    </select>
                    <button
                        type="submit"
                        className="rounded-full px-4 py-2 text-xs font-bold"
                        style={{ backgroundColor: accent, color: accentContrast }}
                    >
                        Create
                    </button>
                </form>
            )}

            {/* Simple Showroom Conversation List */}
            <div className="flex-1 divide-y divide-[#E7DED1] overflow-y-auto bg-[#F8F4EE]">
                {canFloorChat && (
                    <button
                        type="button"
                        onClick={openFloorThread}
                        className="flex w-full items-center gap-3 bg-white/75 px-4 py-3.5 text-left transition hover:bg-white active:bg-[#EFE8DC]"
                    >
                        <div
                            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full shadow-xs"
                            style={{ backgroundColor: accent, color: accentContrast }}
                        >
                            <Store className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-sm font-bold text-[#141115]">
                                    Showroom Owner / Staff
                                </span>
                                <span className="shrink-0 text-[11px] text-[#6B6168]">
                                    {lastFloorMsg?.created_at ? formatChatClock(lastFloorMsg.created_at) : 'Live'}
                                </span>
                            </div>
                            <p className="mt-0.5 truncate text-xs text-[#6B6168]">
                                {lastFloorMsg
                                    ? `${lastFloorMsg.sender_label}: ${lastFloorMsg.body}`
                                    : 'Ask for trial cabin, shades, or rack pieces'}
                            </p>
                        </div>
                    </button>
                )}

                {canCircleChat &&
                    rooms.map((room) => {
                        const lastMsg = room.messages[room.messages.length - 1] ?? null;
                        return (
                            <button
                                key={room.id}
                                type="button"
                                onClick={() => openCircleThread(room.id)}
                                className="flex w-full items-center gap-3 bg-white/75 px-4 py-3.5 text-left transition hover:bg-white active:bg-[#EFE8DC]"
                            >
                                <div
                                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full shadow-xs ${
                                        room.room_type === 'group'
                                            ? 'bg-[#C89B2B] text-[#141115]'
                                            : 'bg-[#141115] text-[#F7DF8D]'
                                    }`}
                                >
                                    {room.room_type === 'group' ? (
                                        <Users className="h-5 w-5" />
                                    ) : (
                                        <Lock className="h-5 w-5" />
                                    )}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="truncate text-sm font-bold text-[#141115]">{room.name}</span>
                                        <span className="shrink-0 text-[11px] text-[#6B6168]">
                                            {lastMsg?.created_at ? formatChatClock(lastMsg.created_at) : ''}
                                        </span>
                                    </div>
                                    <div className="mt-0.5 flex items-center justify-between gap-2">
                                        <p className="truncate text-xs text-[#6B6168]">
                                            {lastMsg
                                                ? `${lastMsg.sender_name}: ${lastMsg.body}`
                                                : 'Tap to chat or send WhatsApp invite link'}
                                        </p>
                                        {room.participants.length > 0 && (
                                            <span className="shrink-0 rounded-full bg-[#F5EBD6] px-2 py-0.5 text-[10px] font-bold text-[#6F5010]">
                                                {room.participants.length}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </button>
                        );
                    })}

                {circleLoading && rooms.length === 0 && (
                    <p className="px-4 py-6 text-center text-xs text-[#6B6168]">Loading chats…</p>
                )}
            </div>
        </>
    );

    const renderThreadView = () => {
        const isOwnerThread = effectiveTab === 'owner';
        const threadTitle = isOwnerThread
            ? 'Showroom Owner / Staff'
            : activeRoom?.name || 'Family & Friends';
        const threadSub = isOwnerThread
            ? `Live · Selfies hidden from staff (${visit.customer_code})`
            : activeRoom
              ? activeRoom.participants.length > 0
                  ? `${activeRoom.participants.length} joined · Private`
                  : 'Private · Tap share to invite'
              : '';

        return (
            <>
                {/* ONE Single Clean Showroom Header */}
                <div
                    className="relative flex items-center justify-between gap-2 px-2 py-2.5 sm:px-3"
                    style={{ backgroundColor: accent, color: accentContrast }}
                >
                    <div className="flex min-w-0 items-center gap-2">
                        <button
                            type="button"
                            onClick={() => {
                                setScreen('list');
                                setMenuOpen(false);
                                setInviteOpen(false);
                                setAttachOpen(false);
                            }}
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-black/15"
                            aria-label="Back to chats list"
                        >
                            <ArrowLeft className="h-5 w-5" />
                        </button>
                        <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                                isOwnerThread
                                    ? 'bg-white/20'
                                    : activeRoom?.room_type === 'group'
                                      ? 'bg-[#C89B2B] text-[#141115]'
                                      : 'bg-[#141115] text-[#F7DF8D]'
                            }`}
                        >
                            {isOwnerThread ? (
                                <Store className="h-4 w-4" />
                            ) : activeRoom?.room_type === 'group' ? (
                                <Users className="h-4 w-4" />
                            ) : (
                                <Lock className="h-4 w-4" />
                            )}
                        </div>
                        <div className="min-w-0">
                            <p className="truncate text-sm font-bold leading-tight">{threadTitle}</p>
                            <p className="truncate text-[11px] opacity-80">{threadSub}</p>
                        </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-0.5">
                        {!isOwnerThread && activeRoom && (
                            <button
                                type="button"
                                onClick={() => {
                                    setInviteOpen((v) => !v);
                                    setMenuOpen(false);
                                }}
                                className={`inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/15 ${
                                    inviteOpen ? 'bg-black/20' : ''
                                }`}
                                title="Invite via WhatsApp or Link"
                                aria-label="Invite via WhatsApp or Link"
                            >
                                <Share2 className="h-4 w-4" />
                            </button>
                        )}
                        {!isOwnerThread && activeRoom && (
                            <button
                                type="button"
                                onClick={() => {
                                    setMenuOpen((v) => !v);
                                    setInviteOpen(false);
                                }}
                                className={`inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/15 ${
                                    menuOpen ? 'bg-black/20' : ''
                                }`}
                                title="Summary, Compare & Voice Language"
                                aria-label="Chat options"
                            >
                                <MoreVertical className="h-4 w-4" />
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/15"
                            aria-label="Close chat"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>

                    {/* Clean Showroom 3-Dot Dropdown */}
                    {menuOpen && !isOwnerThread && activeRoom && (
                        <div className="absolute top-13 right-2 z-20 w-56 rounded-2xl border border-[#E7DED1] bg-[#FAF7F2] py-1.5 text-xs text-[#141115] shadow-xl">
                            <button
                                type="button"
                                disabled={summarizing}
                                onClick={() => void handleSummarize(activeRoom.id)}
                                className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left font-semibold hover:bg-white"
                            >
                                <Sparkles className="h-4 w-4 text-[#8B1E3F]" />
                                {summarizing ? 'Summarizing…' : 'AI Summary (This Room)'}
                            </button>
                            <button
                                type="button"
                                disabled={summarizing}
                                onClick={() => void handleSummarize(undefined)}
                                className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left font-semibold hover:bg-white"
                            >
                                <Sparkles className="h-4 w-4 text-[#C89B2B]" />
                                AI Summary (All Rooms)
                            </button>
                            {sessionPreviews.length >= 2 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setComparingOpen(true);
                                        setShareLookOpen(false);
                                        setMenuOpen(false);
                                    }}
                                    className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left font-semibold hover:bg-white"
                                >
                                    <Scale className="h-4 w-4 text-[#8B1E3F]" />
                                    Compare A vs B Poll
                                </button>
                            )}
                            <div className="my-1 border-t border-[#E7DED1] px-4 py-2">
                                <label className="block text-[10px] font-bold uppercase text-[#6B6168]">
                                    Voice Language
                                    <select
                                        value={voiceLocale}
                                        onChange={(e) => setVoiceLocale(e.target.value as typeof voiceLocale)}
                                        className="mt-1 w-full rounded-lg border border-[#DFD4C5] bg-white px-2 py-1 text-xs font-semibold text-[#141115]"
                                    >
                                        <option value="hi">Hindi</option>
                                        <option value="en">English</option>
                                        <option value="ta">Tamil</option>
                                        <option value="te">Telugu</option>
                                        <option value="gu">Gujarati</option>
                                        <option value="mr">Marathi</option>
                                        <option value="bn">Bengali</option>
                                    </select>
                                </label>
                            </div>
                        </div>
                    )}
                </div>

                {/* Invite Bar (Only shown when Share icon tapped) */}
                {!isOwnerThread && activeRoom && inviteOpen && (
                    <div className="space-y-2 border-b border-[#E7DED1] bg-[#FAF7F2] px-3.5 py-2.5 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => void copyInvite(activeRoom)}
                                className="inline-flex items-center gap-1 rounded-full border border-[#DFD4C5] bg-white px-3 py-1 text-[11px] font-bold text-[#141115]"
                            >
                                {copiedId === activeRoom.id ? (
                                    <Check className="h-3.5 w-3.5 text-emerald-700" />
                                ) : (
                                    <Copy className="h-3.5 w-3.5 text-[#8B1E3F]" />
                                )}
                                {copiedId === activeRoom.id ? 'Copied' : 'Copy Link'}
                            </button>
                            <a
                                target="_blank"
                                rel="noopener noreferrer"
                                href={
                                    'https://wa.me/?text=' +
                                    encodeURIComponent(
                                        `Join my "${activeRoom.name}" chat for ${shop.name}:\n${activeRoom.invite_url}`,
                                    )
                                }
                                className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-3 py-1 text-[11px] font-bold text-white"
                            >
                                <Share2 className="h-3.5 w-3.5" /> WhatsApp
                            </a>
                            <a
                                target="_blank"
                                rel="noopener noreferrer"
                                href={activeRoom.invite_url}
                                className="inline-flex items-center gap-1 rounded-full bg-[#141115] px-3 py-1 text-[11px] font-semibold text-white"
                            >
                                <ExternalLink className="h-3 w-3" /> Guest Link
                            </a>
                        </div>
                        <input
                            ref={inviteInputRef}
                            type="text"
                            readOnly
                            value={activeRoom.invite_url}
                            onFocus={(e) => e.target.select()}
                            onClick={(e) => e.currentTarget.select()}
                            aria-label="Private room invite URL"
                            className="w-full rounded-lg border border-[#E7DED1] bg-white px-2.5 py-1 font-mono text-[10px] text-[#4F474C] focus:outline-none"
                        />
                        {activeRoom.participants.length > 0 && (
                            <VoterAvatarChips
                                voters={activeRoom.participants}
                                currentViewerName={viewerName}
                                compact
                            />
                        )}
                    </div>
                )}

                {circleError && (
                    <div className="flex items-center justify-between gap-2 bg-red-50 px-3 py-1.5 text-[11px] text-red-700">
                        <span>{circleError}</span>
                        <button
                            type="button"
                            onClick={() => void syncAll()}
                            className="inline-flex items-center gap-1 font-bold"
                        >
                            <RefreshCw className="h-3 w-3" /> Retry
                        </button>
                    </div>
                )}

                {/* Spacious Showroom Message Feed */}
                <div className="flex-1 space-y-2.5 overflow-y-auto bg-[#F1ECE3] px-3 py-3">
                    {isOwnerThread ? (
                        floorMessages.length === 0 ? (
                            <p className="py-12 text-center text-xs text-[#6B6168]">
                                Message the showroom owner or salesman for help pulling outfits or shades.
                            </p>
                        ) : (
                            floorMessages.map((msg) => (
                                <div
                                    key={msg.id}
                                    className={`flex flex-col ${
                                        msg.sender_type === 'customer' ? 'items-end' : 'items-start'
                                    }`}
                                >
                                    <div
                                        className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs shadow-2xs ${
                                            msg.sender_type === 'customer'
                                                ? 'rounded-tr-xs'
                                                : 'rounded-tl-xs border border-[#E7DED1] bg-white text-[#141115]'
                                        }`}
                                        style={
                                            msg.sender_type === 'customer'
                                                ? { backgroundColor: accent, color: accentContrast }
                                                : undefined
                                        }
                                    >
                                        <div className="mb-0.5 flex items-center justify-between gap-3">
                                            <span className="text-[10px] font-bold opacity-85">
                                                {msg.sender_label}
                                            </span>
                                            {msg.created_at && (
                                                <span className="text-[9px] opacity-65">
                                                    {formatChatClock(msg.created_at)}
                                                </span>
                                            )}
                                        </div>
                                        <p className="whitespace-pre-wrap leading-relaxed">{msg.body}</p>
                                        {msg.product && (
                                            <ChatMediaCard
                                                product={msg.product}
                                                compact
                                                actions={
                                                    onToggleProduct ? (
                                                        <div className="flex gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    void onToggleProduct(msg.product!.code, 'like')
                                                                }
                                                                className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#8B1E3F] shadow-2xs"
                                                            >
                                                                {visit.liked_codes.includes(msg.product.code)
                                                                    ? '♥ Liked'
                                                                    : '♡ Like'}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    void onToggleProduct(msg.product!.code, 'cart')
                                                                }
                                                                className="rounded-full bg-[#111B21] px-2.5 py-0.5 text-[10px] font-semibold text-white"
                                                            >
                                                                {visit.cart_codes.includes(msg.product.code)
                                                                    ? '✓ In Cart'
                                                                    : '+ Cart'}
                                                            </button>
                                                        </div>
                                                    ) : null
                                                }
                                            />
                                        )}
                                    </div>
                                </div>
                            ))
                        )
                    ) : !activeRoom || activeRoom.messages.length === 0 ? (
                        <div className="mx-auto my-8 max-w-xs rounded-2xl border border-[#E7DED1] bg-[#FAF7F2] p-4 text-center text-xs text-[#6B6168] shadow-2xs">
                            <p className="font-bold text-[#141115]">Say hi in {activeRoom?.name || 'your chat'}!</p>
                            <p className="mt-1">
                                Tap the share icon at the top to send your private WhatsApp invite link.
                            </p>
                        </div>
                    ) : (
                        activeRoom.messages.map((msg) => (
                            <div
                                key={msg.id}
                                className={`flex flex-col ${
                                    msg.sender_type === 'customer' ? 'items-end' : 'items-start'
                                }`}
                            >
                                <div
                                    className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs shadow-2xs ${
                                        msg.sender_type === 'customer'
                                            ? 'rounded-tr-xs'
                                            : 'rounded-tl-xs border border-[#E7DED1] bg-white text-[#141115]'
                                    }`}
                                    style={
                                        msg.sender_type === 'customer'
                                            ? { backgroundColor: accent, color: accentContrast }
                                            : undefined
                                    }
                                >
                                    <div className="mb-0.5 flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-[10px] font-bold opacity-90">
                                                {msg.sender_name}
                                            </span>
                                            {msg.vote_value && (
                                                <span className="rounded-full bg-[#F7DF8D] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#141115]">
                                                    {msg.vote_value}
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            {msg.created_at && (
                                                <span className="text-[9px] opacity-65">
                                                    {formatChatClock(msg.created_at)}
                                                </span>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setReplyTarget({
                                                        sender: msg.sender_name,
                                                        snippet: (msg.body || 'Shared look').slice(0, 48),
                                                    })
                                                }
                                                className="inline-flex items-center gap-0.5 rounded-full px-1 text-[9px] font-semibold opacity-75 hover:opacity-100"
                                            >
                                                <CornerUpLeft className="h-2.5 w-2.5" />
                                            </button>
                                        </div>
                                    </div>
                                    <p className="whitespace-pre-wrap leading-relaxed">{msg.body}</p>

                                    {msg.audio_url && (
                                        <div className="mt-2 space-y-1 rounded-xl bg-black/5 p-2 text-[11px]">
                                            <audio controls src={msg.audio_url} className="h-8 w-full max-w-[230px]" />
                                            {msg.transcript && (
                                                <p>
                                                    <strong>Transcript:</strong> {msg.transcript}
                                                </p>
                                            )}
                                        </div>
                                    )}

                                    {msg.comparison_items && msg.comparison_items.length > 0 && (
                                        <GraphicalComparisonCards
                                            options={msg.comparison_items}
                                            votesMap={msg.comparison_votes}
                                            currentViewerName={viewerName}
                                            onVoteOption={(idx) => void voteComparisonOption(msg.id, idx)}
                                            compact
                                        />
                                    )}

                                    {(msg.preview_image_url || msg.product) && (
                                        <ChatMediaCard
                                            previewImageUrl={msg.preview_image_url}
                                            product={msg.product}
                                            compact
                                        />
                                    )}

                                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                                        {QUICK_EMOJIS.map((em) => {
                                            const count = msg.reactions?.[em] ?? 0;
                                            const reactors = msg.reaction_voters?.[em] ?? [];
                                            return (
                                                <button
                                                    key={em}
                                                    type="button"
                                                    onClick={() => void handleReact(msg.id, em)}
                                                    className={`rounded-full px-1.5 py-0.5 text-[10px] transition ${
                                                        msg.sender_type === 'customer'
                                                            ? 'bg-black/15 hover:bg-black/25'
                                                            : 'bg-[#FAF7F2] text-[#4F474C] hover:bg-[#EFE6D8]'
                                                    }`}
                                                >
                                                    {em} {count > 0 ? count : ''}
                                                    {reactors.length > 0 && (
                                                        <span className="ml-0.5 text-[9px] opacity-80">
                                                            ({reactors.slice(0, 2).join(', ')})
                                                        </span>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>
                        ))
                    )}

                    {/* Live Votes Card when room has votes */}
                    {!isOwnerThread &&
                        activeRoom?.vote_breakdown &&
                        ((activeRoom.vote_breakdown.total_explicit_votes ?? 0) > 0 ||
                            (activeRoom.vote_breakdown.total_comparison_votes ?? 0) > 0) && (
                            <GraphicalVerdictChart
                                title={`Live Votes in ${activeRoom.name}`}
                                explicitVotes={activeRoom.vote_breakdown.explicit_votes}
                                votersByVote={activeRoom.vote_breakdown.voters_by_vote}
                                comparisonPolls={activeRoom.vote_breakdown.comparison_polls}
                                currentViewerName={viewerName}
                                compact
                            />
                        )}

                    {/* Latest AI Summary (Compact dismissible card when triggered) */}
                    {!isOwnerThread && summaryOpen && summaries.length > 0 && (
                        <div className="space-y-2 rounded-2xl border border-[#D4AF37]/50 bg-[#FFFDF7] p-3 text-xs shadow-xs">
                            <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 font-bold text-[#8B1E3F]">
                                    <Sparkles className="h-3.5 w-3.5" /> AI Summary · {summaries[0].room_name}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setSummaryOpen(false)}
                                    className="text-[11px] font-bold text-[#54656F]"
                                >
                                    Close
                                </button>
                            </div>
                            <p className="leading-relaxed text-[#111B21]">{summaries[0].summary_text}</p>
                            <GraphicalVerdictChart
                                title="Summary Votes & Who Voted"
                                explicitVotes={summaries[0].explicit_votes}
                                votersByVote={summaries[0].voters_by_vote}
                                comparisonPolls={summaries[0].comparison_polls}
                                currentViewerName={viewerName}
                            />
                        </div>
                    )}

                    {isOwnerThread ? <div ref={floorEndRef} /> : <div ref={circleEndRef} />}
                </div>

                {/* On-demand Attachment / Tools Tray (+ button above composer) */}
                {!isOwnerThread && shareLookOpen && (
                    <div className="space-y-2 border-t border-[#E7DED1] bg-[#FAF7F2] p-2.5 text-xs">
                        <div className="flex items-center justify-between">
                            <span className="font-bold text-[#8B1E3F]">Tap Look to Send</span>
                            <button
                                type="button"
                                onClick={() => setShareLookOpen(false)}
                                className="text-[11px] font-semibold text-[#6B6168]"
                            >
                                Close
                            </button>
                        </div>
                        <div className="flex gap-2 overflow-x-auto pb-1">
                            {sessionPreviews.map((sp) => (
                                <button
                                    key={sp.id}
                                    type="button"
                                    disabled={circleSending}
                                    onClick={() =>
                                        void sendCircleMessage(
                                            `How does ${sp.product_name} (${sp.product_code}) look on me?`,
                                            false,
                                            { productCode: sp.product_code, previewId: sp.id },
                                        )
                                    }
                                    className="w-20 shrink-0 overflow-hidden rounded-xl border border-[#DFD4C5] bg-white p-1 text-left"
                                >
                                    <img
                                        src={sp.image_url}
                                        alt={sp.product_name}
                                        className="h-14 w-full rounded-lg bg-[#141115] object-contain"
                                    />
                                    <p className="mt-1 truncate text-[10px] font-bold">{sp.product_code}</p>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {!isOwnerThread && comparingOpen && (
                    <form
                        onSubmit={sendComparisonPoll}
                        className="space-y-2 border-t border-[#E7DED1] bg-[#FAF7F2] p-2.5 text-xs"
                    >
                        <div className="flex items-center justify-between">
                            <span className="font-bold text-[#8B1E3F]">Pick 2–4 Looks to Compare</span>
                            <button
                                type="button"
                                onClick={() => setComparingOpen(false)}
                                className="text-[11px] font-semibold text-[#6B6168]"
                            >
                                Close
                            </button>
                        </div>
                        <div className="flex gap-2 overflow-x-auto pb-1">
                            {sessionPreviews.map((sp) => {
                                const checked = selectedCompareIds.includes(sp.id);
                                return (
                                    <button
                                        key={sp.id}
                                        type="button"
                                        onClick={() =>
                                            setSelectedCompareIds((prev) =>
                                                prev.includes(sp.id)
                                                    ? prev.filter((x) => x !== sp.id)
                                                    : prev.length < 4
                                                      ? [...prev, sp.id]
                                                      : prev,
                                            )
                                        }
                                        className={`w-20 shrink-0 overflow-hidden rounded-xl border bg-white p-1 text-left ${
                                            checked ? 'border-[#8B1E3F] ring-2 ring-[#8B1E3F]' : 'border-[#DFD4C5]'
                                        }`}
                                    >
                                        <img
                                            src={sp.image_url}
                                            alt={sp.product_name}
                                            className="h-14 w-full rounded-lg bg-[#141115] object-contain"
                                        />
                                        <p className="mt-1 truncate text-[10px] font-bold">{sp.product_code}</p>
                                    </button>
                                );
                            })}
                        </div>
                        <div className="flex gap-2">
                            <input
                                type="text"
                                value={compareTitle}
                                onChange={(e) => setCompareTitle(e.target.value)}
                                placeholder="Poll question (e.g. Option A or B?)"
                                className="flex-1 rounded-full border border-[#DFD4C5] bg-white px-3 py-1 text-[11px]"
                            />
                            <button
                                type="submit"
                                disabled={circleSending || selectedCompareIds.length < 2}
                                className="rounded-full px-3 py-1 text-[11px] font-bold disabled:opacity-50"
                                style={{ backgroundColor: accent, color: accentContrast }}
                            >
                                Send ({selectedCompareIds.length})
                            </button>
                        </div>
                    </form>
                )}

                {attachOpen && (
                    <div className="space-y-2 border-t border-[#E7DED1] bg-[#FAF7F2] px-3 py-2.5 text-xs">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-[#6B6168]">Quick Actions</span>
                            <button
                                type="button"
                                onClick={() => setAttachOpen(false)}
                                className="text-[11px] font-semibold text-[#6B6168]"
                            >
                                Close
                            </button>
                        </div>
                        {isOwnerThread ? (
                            <div className="flex flex-wrap gap-1.5">
                                {(currentProduct
                                    ? [
                                          `Please bring ${currentProduct.code} to trial room`,
                                          'Can you approve the uploaded photo?',
                                          'Any similar shades in stock?',
                                      ]
                                    : ['Please bring my cart items', 'Any darker shades?', 'Ready for trial room']
                                ).map((chip) => (
                                    <button
                                        key={chip}
                                        type="button"
                                        onClick={() => void sendFloorMessage(chip)}
                                        className="rounded-full border border-[#DFD4C5] bg-white px-3 py-1 text-[11px] font-semibold text-[#141115]"
                                    >
                                        {chip}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <div className="space-y-2">
                                <div className="flex flex-wrap gap-1.5">
                                    {(
                                        [
                                            { key: 'love' as const, label: '❤️ Love' },
                                            { key: 'like' as const, label: '👍 Like' },
                                            { key: 'maybe' as const, label: '🤔 Maybe' },
                                            { key: 'no' as const, label: '👎 Pass' },
                                        ]
                                    ).map((v) => (
                                        <button
                                            key={v.key}
                                            type="button"
                                            disabled={circleSending}
                                            onClick={() => void sendCircleQuickVote(v.key)}
                                            className="rounded-full border border-[#DFD4C5] bg-white px-3 py-1 text-[11px] font-semibold text-[#141115]"
                                        >
                                            {v.label}
                                        </button>
                                    ))}
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {sessionPreviews.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setShareLookOpen(true);
                                                setComparingOpen(false);
                                                setAttachOpen(false);
                                            }}
                                            className="inline-flex items-center gap-1 rounded-full bg-[#F5EBD6] px-3 py-1 text-[11px] font-bold text-[#6F5010]"
                                        >
                                            <ImagePlus className="h-3.5 w-3.5" /> Share Look ({sessionPreviews.length})
                                        </button>
                                    )}
                                    {sessionPreviews.length >= 2 && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setComparingOpen(true);
                                                setShareLookOpen(false);
                                                setAttachOpen(false);
                                            }}
                                            className="inline-flex items-center gap-1 rounded-full border border-[#DFD4C5] bg-white px-3 py-1 text-[11px] font-bold text-[#141115]"
                                        >
                                            <Scale className="h-3.5 w-3.5" /> Compare Looks
                                        </button>
                                    )}
                                    {currentProduct && (
                                        <button
                                            type="button"
                                            disabled={circleSending}
                                            onClick={() =>
                                                void sendCircleMessage(
                                                    `What do you think of ${currentProduct.name} (${currentProduct.code})?`,
                                                    true,
                                                )
                                            }
                                            className="inline-flex items-center gap-1 rounded-full border border-[#DFD4C5] bg-white px-3 py-1 text-[11px] font-bold text-[#141115]"
                                        >
                                            <Share2 className="h-3.5 w-3.5" /> Drop Current Outfit
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {replyTarget && !isOwnerThread && (
                    <div className="flex items-center justify-between gap-2 border-t border-[#E7DED1] bg-[#FAF7F2] px-3 py-1.5 text-[11px]">
                        <span className="truncate text-[#4F474C]">
                            <strong className="text-[#8B1E3F]">Replying to {replyTarget.sender}:</strong>{' '}
                            {replyTarget.snippet}
                        </span>
                        <button
                            type="button"
                            onClick={() => setReplyTarget(null)}
                            className="font-bold text-[#6B6168]"
                        >
                            ✕
                        </button>
                    </div>
                )}

                {/* ONE Single Clean Showroom Composer Bar */}
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (isOwnerThread) {
                            void sendFloorMessage(floorInput);
                        } else {
                            void sendCircleMessage(circleInput, false);
                        }
                    }}
                    className="flex flex-wrap items-center gap-2 border-t border-[#E7DED1] bg-[#FAF7F2] px-2.5 py-2"
                >
                    <button
                        type="button"
                        onClick={() => setAttachOpen((v) => !v)}
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#DFD4C5] bg-white text-[#4F474C] transition hover:text-[#141115]"
                        style={attachOpen ? { backgroundColor: accent, color: accentContrast, borderColor: accent } : undefined}
                        title="More chat actions (looks, votes, compare)"
                        aria-label="Chat attachments and quick actions"
                    >
                        <Plus className="h-5 w-5" />
                    </button>

                    <input
                        type="text"
                        value={isOwnerThread ? floorInput : circleInput}
                        onChange={(e) =>
                            isOwnerThread ? setFloorInput(e.target.value) : setCircleInput(e.target.value)
                        }
                        placeholder="Message"
                        className="min-w-[140px] flex-1 rounded-full border border-[#DFD4C5] bg-white px-4 py-2 text-sm text-[#141115] shadow-2xs focus:outline-none"
                    />

                    {isOwnerThread ? (
                        <button
                            type="submit"
                            disabled={floorSending || !floorInput.trim()}
                            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-xs disabled:opacity-45"
                            style={{ backgroundColor: accent, color: accentContrast }}
                            aria-label="Send message"
                        >
                            <Send className="h-4 w-4" />
                        </button>
                    ) : circleInput.trim() !== '' ? (
                        <button
                            type="submit"
                            disabled={circleSending || !activeRoom}
                            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full shadow-xs disabled:opacity-45"
                            style={{ backgroundColor: accent, color: accentContrast }}
                            aria-label="Send message"
                        >
                            <Send className="h-4 w-4" />
                        </button>
                    ) : (
                        <VoiceRecorder
                            compact
                            accentColor={accent}
                            onSendVoice={(blob, secs) => void sendCircleVoice(blob, secs)}
                            disabled={circleSending || !activeRoom}
                            label="Record voice note"
                        />
                    )}
                </form>
            </>
        );
    };

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label="Showroom chats"
            onClick={onClose}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4"
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#F1ECE3] shadow-2xl sm:h-[86dvh] sm:max-h-[780px] sm:max-w-[440px] sm:rounded-3xl sm:border sm:border-white/75"
            >
                {screen === 'list' ? renderChatsList() : renderThreadView()}
            </div>
        </div>
    );
}
