import { usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    Check,
    Columns2,
    Copy,
    CornerUpLeft,
    ExternalLink,
    ImagePlus,
    Lock,
    Maximize2,
    MessageCircle,
    Minimize2,
    Plus,
    RefreshCw,
    Scale,
    Send,
    Share2,
    Sparkles,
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
import { isShopFeatureEnabled, shopRequest, type ShopBrand } from '@/lib/showroom';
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
    try {
        return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
        return '';
    }
}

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
    const [activeTab, setActiveTab] = useState<'owner' | 'circle'>(
        preferredTab === 'owner' && !canFloorChat
            ? 'circle'
            : preferredTab === 'circle' && !canCircleChat
              ? 'owner'
              : preferredTab,
    );
    const [dualView, setDualView] = useState(false);
    const [expandedView, setExpandedView] = useState(false);

    // Chat 1: Owner & Salesman Floor Staff
    const [floorMessages, setFloorMessages] = useState<FloorMessageItem[]>(visit.messages ?? []);
    const [floorInput, setFloorInput] = useState('');
    const [floorSending, setFloorSending] = useState(false);

    // Chat 2: Family Group + 1-on-1 Side Chat
    const [rooms, setRooms] = useState<CircleRoomItem[]>(initialCircle?.rooms ?? []);
    const [summaries, setSummaries] = useState<CircleSummaryItem[]>(initialCircle?.summaries ?? []);
    const [selectedRoomId, setSelectedRoomId] = useState<string>(initialCircle?.rooms[0]?.id ?? '');
    const [circleLoading, setCircleLoading] = useState(false);
    const [circleInput, setCircleInput] = useState('');
    const [circleSending, setCircleSending] = useState(false);
    const [voiceLocale, setVoiceLocale] = useState<'en' | 'hi' | 'ta' | 'te' | 'gu' | 'mr' | 'bn'>('hi');
    const [comparingOpen, setComparingOpen] = useState(false);
    const [shareLookOpen, setShareLookOpen] = useState(false);
    const [replyTarget, setReplyTarget] = useState<{ sender: string; snippet: string } | null>(null);
    const [selectedCompareIds, setSelectedCompareIds] = useState<string[]>([]);
    const [compareTitle, setCompareTitle] = useState('');
    const [creatingRoom, setCreatingRoom] = useState(false);
    const [inviteOpen, setInviteOpen] = useState(false);
    const [newRoomName, setNewRoomName] = useState('');
    const [newRoomType, setNewRoomType] = useState<'group' | 'direct'>('direct');
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const [summarizing, setSummarizing] = useState(false);
    const [circleError, setCircleError] = useState('');
    const inviteInputRef = useRef<HTMLInputElement>(null);
    const floorEndRef = useRef<HTMLDivElement>(null);
    const circleEndRef = useRef<HTMLDivElement>(null);
    const prevCountsRef = useRef<{ floor: number; circle: number }>({ floor: 0, circle: 0 });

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

    useEffect(() => {
        if (preferredFocusKey === 0) return;
        setActiveTab(preferredTab);
        if (preferredTab === 'circle') {
            setSelectedRoomId((prev) => {
                const match = rooms.find((r) => r.room_type === preferredRoomType);
                return match?.id ?? prev ?? rooms[0]?.id ?? '';
            });
        }
    }, [preferredFocusKey, preferredTab, preferredRoomType, rooms]);

    const syncAll = useCallback(async () => {
        setCircleLoading(true);
        const [floorResult, circleResult] = await Promise.allSettled([
            shopRequest<{ messages: FloorMessageItem[]; customer_visit: unknown }>(`/s/${shop.slug}/chat`),
            shopRequest<CircleStatePayload>(`/s/${shop.slug}/circle`),
        ]);

        if (floorResult.status === 'fulfilled') {
            setFloorMessages(floorResult.value.messages);
            onFloorSync?.(floorResult.value.messages, floorResult.value.customer_visit);
        }

        if (circleResult.status === 'fulfilled') {
            setRooms(circleResult.value.rooms);
            setSummaries(circleResult.value.summaries);
            setCircleError('');
            setSelectedRoomId((prev) =>
                prev && circleResult.value.rooms.some((r) => r.id === prev)
                    ? prev
                    : (circleResult.value.rooms[0]?.id ?? ''),
            );
        } else {
            setCircleError(
                circleResult.reason instanceof Error
                    ? circleResult.reason.message
                    : 'Could not load family & 1-on-1 chat rooms.',
            );
        }
        setCircleLoading(false);
    }, [shop.slug, onFloorSync]);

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
        if (!open) return;
        if (floorMessages.length > prevCountsRef.current.floor) {
            floorEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
        prevCountsRef.current.floor = floorMessages.length;
    }, [open, floorMessages.length]);

    useEffect(() => {
        if (!open) return;
        if (activeCircleMsgCount > prevCountsRef.current.circle) {
            circleEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
        prevCountsRef.current.circle = activeCircleMsgCount;
    }, [open, activeCircleMsgCount, selectedRoomId]);

    if (!open) {
        return null;
    }

    const activeRoom = rooms.find((r) => r.id === selectedRoomId) ?? rooms[0] ?? null;
    const viewerName = visit.name?.trim() || visit.customer_code;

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
        } catch {
            // Ignore poll vote error
        }
    };

    const sendFloorMessage = async (text: string, productCode?: string) => {
        const trimmed = text.trim();
        if (!trimmed) return;
        setFloorSending(true);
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
            setSelectedRoomId(res.created_room_id);
            setNewRoomName('');
            setCreatingRoom(false);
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
        } catch {
            // Ignore reaction error
        }
    };

    const handleSummarize = async (roomId?: string) => {
        setSummarizing(true);
        setCircleError('');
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
            setCircleError('Link highlighted above — press Ctrl+C or click "Open Guest View".');
        }
    };

    const renderOwnerPane = () => (
        <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center justify-between border-b border-[#E7DED1] bg-[#FAF7F2] px-3.5 py-2">
                <div>
                    <p className="text-xs font-bold text-[#141115]">Chat 1 · Owner &amp; Floor Salesman</p>
                    <p className="text-[11px] text-[#6B6168]">
                        Item photos only — your selfie &amp; try-on never go to staff (Pass: {visit.customer_code})
                    </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600" /> Live
                </span>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto bg-[#F8F4EE] p-3">
                {floorMessages.length === 0 ? (
                    <p className="py-10 text-center text-xs text-[#6B6168]">
                        Message the showroom owner or salesman for help pulling sarees or approving photos.
                    </p>
                ) : (
                    floorMessages.map((msg) => (
                        <div
                            key={msg.id}
                            className={`flex flex-col ${msg.sender_type === 'customer' ? 'items-end' : 'items-start'}`}
                        >
                            <div
                                className={`max-w-[88%] rounded-2xl px-3 py-2 text-xs shadow-xs ${
                                    msg.sender_type === 'customer'
                                        ? 'bg-[#8B1E3F] text-white'
                                        : 'border border-[#E7DED1] bg-white text-[#141115]'
                                }`}
                            >
                                <div className="mb-0.5 flex items-center justify-between gap-3">
                                    <p className="text-[10px] font-bold opacity-80">{msg.sender_label}</p>
                                    {msg.created_at && (
                                        <span className="text-[9px] opacity-65">{formatChatClock(msg.created_at)}</span>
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
                                                        onClick={() => void onToggleProduct(msg.product!.code, 'like')}
                                                        className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#8B1E3F] shadow-2xs"
                                                    >
                                                        {visit.liked_codes.includes(msg.product.code)
                                                            ? '♥ Liked'
                                                            : '♡ Like'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => void onToggleProduct(msg.product!.code, 'cart')}
                                                        className="rounded-full bg-[#141115] px-2.5 py-0.5 text-[10px] font-semibold text-white"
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
                )}
                <div ref={floorEndRef} />
            </div>

            <div className="flex gap-1.5 overflow-x-auto border-t border-[#F1E8DB] bg-white px-3 py-1.5">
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
                        className="shrink-0 rounded-full bg-[#FAF7F2] px-2.5 py-1 text-[10px] font-semibold text-[#4F474C] hover:bg-[#F3ECE2]"
                    >
                        {chip}
                    </button>
                ))}
            </div>

            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    void sendFloorMessage(floorInput);
                }}
                className="flex items-center gap-2 border-t border-[#E7DED1] bg-white p-2.5"
            >
                <input
                    type="text"
                    value={floorInput}
                    onChange={(e) => setFloorInput(e.target.value)}
                    placeholder="Message owner or salesman..."
                    className="flex-1 rounded-full border border-[#DFD4C5] bg-[#FAF7F2] px-3.5 py-1.5 text-xs focus:border-[#8B1E3F] focus:outline-none"
                />
                <button
                    type="submit"
                    disabled={floorSending || !floorInput.trim()}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#8B1E3F] text-white disabled:opacity-50"
                >
                    <Send className="h-3.5 w-3.5" />
                </button>
            </form>
        </div>
    );

    const renderCirclePane = () => (
        <div className="flex min-h-0 flex-1 flex-col">
            {/* Rooms Switcher: Group (3+ people) + 1-on-1 Side Chat */}
            <div className="space-y-2 border-b border-[#E7DED1] bg-[#FAF7F2] px-3.5 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#141115]">
                        Family Group &amp; 1-on-1 Side Chat
                    </p>
                    <div className="flex items-center gap-1.5">
                        {activeRoom && (
                            <button
                                type="button"
                                onClick={() => setInviteOpen((v) => !v)}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold shadow-2xs transition ${
                                    inviteOpen
                                        ? 'bg-[#8B1E3F] text-white'
                                        : 'bg-white text-[#141115] hover:bg-[#FDF7F8]'
                                }`}
                            >
                                <Share2 className="h-3 w-3" /> {inviteOpen ? 'Hide Invite' : 'Invite / WhatsApp'}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setCreatingRoom((v) => !v)}
                            className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-[#8B1E3F] shadow-2xs hover:bg-[#FDF7F8]"
                        >
                            <Plus className="h-3 w-3" /> New Room
                        </button>
                    </div>
                </div>

                {creatingRoom && (
                    <form onSubmit={handleCreateRoom} className="flex flex-wrap gap-1.5 rounded-2xl bg-white p-2">
                        <input
                            type="text"
                            required
                            value={newRoomName}
                            onChange={(e) => setNewRoomName(e.target.value)}
                            placeholder="e.g. Didi Private or Cousins Group"
                            className="min-w-[140px] flex-1 rounded-lg border border-[#DFD4C5] px-2.5 py-1 text-xs"
                        />
                        <select
                            value={newRoomType}
                            onChange={(e) => setNewRoomType(e.target.value as 'group' | 'direct')}
                            className="rounded-lg border border-[#DFD4C5] px-2 py-1 text-xs"
                        >
                            <option value="group">Group (3+)</option>
                            <option value="direct">1-on-1 Side</option>
                        </select>
                        <button
                            type="submit"
                            className="rounded-full bg-[#8B1E3F] px-3 py-1 text-xs font-bold text-white"
                        >
                            Add
                        </button>
                    </form>
                )}

                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                    {rooms.map((room) => {
                        const active = activeRoom?.id === room.id;
                        return (
                            <button
                                key={room.id}
                                type="button"
                                onClick={() => setSelectedRoomId(room.id)}
                                className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                                    active
                                        ? 'bg-[#141115] text-white'
                                        : 'border border-[#DFD4C5] bg-white text-[#4F474C] hover:border-[#8B1E3F]'
                                }`}
                            >
                                {room.room_type === 'group' ? (
                                    <Users className="h-3 w-3" />
                                ) : (
                                    <Lock className="h-3 w-3" />
                                )}
                                {room.name}
                            </button>
                        );
                    })}
                </div>

                {activeRoom && inviteOpen && (
                    <div className="space-y-1.5 rounded-2xl border border-[#E7DED1] bg-white p-2 text-[10px]">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="font-semibold text-[#6B6168]">
                                {activeRoom.room_type === 'group'
                                    ? `Group room (${activeRoom.participants.length} guest(s))`
                                    : 'Private 1-on-1 side room (isolated from group)'}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => void copyInvite(activeRoom)}
                                    className="inline-flex items-center gap-1 rounded-full border border-[#DFD4C5] bg-[#FAF7F2] px-2.5 py-0.5 font-semibold text-[#141115] hover:border-[#8B1E3F]"
                                >
                                    {copiedId === activeRoom.id ? (
                                        <>
                                            <Check className="h-3 w-3 text-emerald-700" /> Copied Link
                                        </>
                                    ) : (
                                        <>
                                            <Copy className="h-3 w-3 text-[#8B1E3F]" /> Copy Invite Link
                                        </>
                                    )}
                                </button>
                                <a
                                    target="_blank"
                                    rel="noopener"
                                    href={activeRoom.invite_url}
                                    className="inline-flex items-center gap-1 rounded-full bg-[#141115] px-2.5 py-0.5 font-semibold text-white hover:bg-[#332C28]"
                                    title="Open this link in a new tab to see what the other person sees"
                                >
                                    <ExternalLink className="h-3 w-3" /> Open Guest View
                                </a>
                                <a
                                    target="_blank"
                                    rel="noopener"
                                    href={
                                        'https://wa.me/?text=' +
                                        encodeURIComponent(
                                            `Join my ${activeRoom.name} chat for ${shop.name}:\n${activeRoom.invite_url}`,
                                        )
                                    }
                                    className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 font-semibold text-white"
                                >
                                    <Share2 className="h-3 w-3" /> WhatsApp
                                </a>
                            </div>
                        </div>
                        <input
                            ref={inviteInputRef}
                            type="text"
                            readOnly
                            value={activeRoom.invite_url}
                            onFocus={(e) => e.target.select()}
                            onClick={(e) => e.currentTarget.select()}
                            aria-label="Private room invite URL"
                            className="w-full rounded-lg border border-[#E7DED1] bg-[#FAF7F2] px-2 py-1 font-mono text-[10px] text-[#4F474C] focus:border-[#8B1E3F] focus:outline-none"
                        />
                        {activeRoom.participants.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-800">
                                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600" /> Active:
                                </span>
                                <VoterAvatarChips
                                    voters={activeRoom.participants}
                                    currentViewerName={viewerName}
                                    compact
                                />
                            </div>
                        )}
                    </div>
                )}

                {circleLoading && rooms.length === 0 && (
                    <p className="text-[11px] text-[#6B6168]">Loading your family &amp; 1-on-1 rooms…</p>
                )}

                {circleError && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] text-red-700">
                        <span>{circleError}</span>
                        <button
                            type="button"
                            onClick={() => void syncAll()}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2 py-0.5 font-semibold text-red-700 shadow-2xs"
                        >
                            <RefreshCw className="h-3 w-3" /> Retry
                        </button>
                    </div>
                )}
            </div>

            {/* Circle Chat Messages */}
            <div className="flex-1 space-y-2.5 overflow-y-auto bg-[#F8F4EE] p-3">
                {!activeRoom || activeRoom.messages.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#D8CBB9] bg-white/80 p-4 text-center text-xs text-[#6B6168]">
                        <p className="font-semibold text-[#141115]">No messages in {activeRoom?.name || 'this room'} yet</p>
                        <p className="mt-1">
                            Copy the invite link above for 3 family members (Group) or 1 friend (Side Chat) — they join in
                            one tap with zero login.
                        </p>
                    </div>
                ) : (
                    activeRoom.messages.map((msg) => (
                        <div
                            key={msg.id}
                            className={`flex flex-col ${msg.sender_type === 'customer' ? 'items-end' : 'items-start'}`}
                        >
                            <div
                                className={`max-w-[88%] rounded-2xl px-3 py-2 text-xs shadow-xs ${
                                    msg.sender_type === 'customer'
                                        ? 'bg-[#8B1E3F] text-white'
                                        : 'border border-[#E7DED1] bg-white text-[#141115]'
                                }`}
                            >
                                <div className="mb-0.5 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <span className="text-[10px] font-bold opacity-85">{msg.sender_name}</span>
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
                                            className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-semibold opacity-75 hover:bg-black/10 hover:opacity-100"
                                            title={`Reply to ${msg.sender_name}`}
                                        >
                                            <CornerUpLeft className="h-2.5 w-2.5" /> Reply
                                        </button>
                                    </div>
                                </div>
                                <p className="whitespace-pre-wrap leading-relaxed">{msg.body}</p>

                                {msg.audio_url && (
                                    <div className="mt-2 space-y-1 rounded-xl bg-black/5 p-2 text-[11px]">
                                        <audio controls src={msg.audio_url} className="h-8 w-full max-w-[230px]" />
                                        {msg.transcript && (
                                            <p className="opacity-85">
                                                <strong>Transcript ({msg.audio_locale || 'auto'}):</strong>{' '}
                                                {msg.transcript}
                                            </p>
                                        )}
                                        {msg.translated_text && msg.translated_text !== msg.transcript && (
                                            <p className="opacity-85">
                                                <strong>Translated:</strong> {msg.translated_text}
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
                                        compact={!expandedView}
                                    />
                                )}

                                {/* Interactive Reactions */}
                                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                                    {QUICK_EMOJIS.map((em) => {
                                        const count = msg.reactions?.[em] ?? 0;
                                        const reactors = msg.reaction_voters?.[em] ?? [];
                                        return (
                                            <button
                                                key={em}
                                                type="button"
                                                title={
                                                    reactors.length > 0
                                                        ? `${em} by ${reactors.join(', ')}`
                                                        : `React with ${em}`
                                                }
                                                onClick={() => void handleReact(msg.id, em)}
                                                className={`rounded-full px-1.5 py-0.5 text-[10px] transition ${
                                                    msg.sender_type === 'customer'
                                                        ? 'bg-white/15 text-white hover:bg-white/25'
                                                        : 'bg-[#FAF7F2] text-[#4F474C] hover:bg-[#EFE6D8]'
                                                }`}
                                            >
                                                {em} {count > 0 ? count : ''}
                                                {reactors.length > 0 && (
                                                    <span className="ml-1 text-[9px] opacity-80">
                                                        ({reactors.slice(0, 2).join(', ')}
                                                        {reactors.length > 2 ? ` +${reactors.length - 2}` : ''})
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

                {/* Live Graphical Room Vote Tally (Instant Real-Time Scoreboard) */}
                {activeRoom?.vote_breakdown &&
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

                {/* Latest AI Summary Card with Graphical Vote & Voter Breakdown */}
                {summaries.length > 0 && (
                    <div className="space-y-2 rounded-2xl border border-[#D4AF37]/45 bg-[#FFFDF7] p-3 text-xs shadow-2xs">
                        <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 font-bold text-[#8B1E3F]">
                                <Sparkles className="h-3.5 w-3.5" /> AI Summary · {summaries[0].room_name}
                            </span>
                            <button
                                type="button"
                                disabled={summarizing}
                                onClick={() =>
                                    void handleSummarize(
                                        summaries[0].scope_type === 'single_room'
                                            ? (summaries[0].room_id ?? activeRoom?.id)
                                            : undefined,
                                    )
                                }
                                className="inline-flex items-center gap-1 rounded-full bg-[#F5EBD6] px-2 py-0.5 text-[10px] font-bold text-[#6F5010] hover:bg-[#EAD8B1]"
                            >
                                <RefreshCw className="h-2.5 w-2.5" /> Refresh
                            </button>
                        </div>
                        <p className="leading-relaxed text-[#24201F]">{summaries[0].summary_text}</p>

                        <GraphicalVerdictChart
                            title="Summary Votes & Who Voted"
                            explicitVotes={summaries[0].explicit_votes}
                            votersByVote={summaries[0].voters_by_vote}
                            comparisonPolls={summaries[0].comparison_polls}
                            currentViewerName={viewerName}
                        />

                        {summaries[0].highlights && summaries[0].highlights.length > 0 && (
                            <div className="space-y-1 rounded-xl border border-[#EFE5D2] bg-white p-2 text-[11px] text-[#3F383C]">
                                <p className="text-[10px] font-bold uppercase text-[#8B1E3F]">Key Highlights</p>
                                {summaries[0].highlights.slice(0, 4).map((hl, idx) => (
                                    <p key={idx} className="leading-snug">
                                        • {hl}
                                    </p>
                                ))}
                            </div>
                        )}
                    </div>
                )}
                <div ref={circleEndRef} />
            </div>

            {/* 1-Tap Share Any Session Try-On Look Drawer */}
            {shareLookOpen && (
                <div className="space-y-2 border-t border-[#E7DED1] bg-[#FAF7F2] p-2.5 text-xs">
                    <div className="flex items-center justify-between">
                        <span className="font-bold text-[#8B1E3F]">
                            Tap a Generated Try-On Look to Share in {activeRoom?.name}
                        </span>
                        <button
                            type="button"
                            onClick={() => setShareLookOpen(false)}
                            className="text-[11px] font-semibold text-[#6B6168]"
                        >
                            Close
                        </button>
                    </div>
                    {sessionPreviews.length === 0 ? (
                        <p className="text-[11px] text-[#6B6168]">
                            Generate an AI try-on look first — it will appear here for 1-tap sharing into any room.
                        </p>
                    ) : (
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
                                    className="w-24 shrink-0 overflow-hidden rounded-xl border border-[#E7DED1] bg-white p-1 text-left transition hover:border-[#8B1E3F]"
                                >
                                    <img
                                        src={sp.image_url}
                                        alt={sp.product_name}
                                        className="h-16 w-full rounded-lg bg-[#161013] object-contain"
                                    />
                                    <p className="mt-1 truncate text-[10px] font-bold text-[#141115]">
                                        {sp.product_code}
                                    </p>
                                    <p className="truncate text-[9px] text-[#8B1E3F]">Tap to send</p>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* AI Summarize + Compare Looks Action Bar */}
            {comparingOpen && (
                <form
                    onSubmit={sendComparisonPoll}
                    className="space-y-2 border-t border-[#E7DED1] bg-[#FAF7F2] p-2.5 text-xs"
                >
                    <div className="flex items-center justify-between">
                        <span className="font-bold text-[#8B1E3F]">
                            Pick 2–4 Completed AI Try-On Looks to Compare
                        </span>
                        <button
                            type="button"
                            onClick={() => setComparingOpen(false)}
                            className="text-[11px] font-semibold text-[#6B6168]"
                        >
                            Close
                        </button>
                    </div>
                    {sessionPreviews.length < 2 ? (
                        <p className="text-[11px] text-[#6B6168]">
                            Generate at least 2 AI try-on looks in this session first to send an A-vs-B comparison poll.
                        </p>
                    ) : (
                        <>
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
                                            className={`w-24 shrink-0 overflow-hidden rounded-xl border p-1 text-left ${
                                                checked
                                                    ? 'border-[#8B1E3F] bg-[#FDF7F8] ring-2 ring-[#8B1E3F]'
                                                    : 'border-[#E7DED1] bg-white'
                                            }`}
                                        >
                                            <img
                                                src={sp.image_url}
                                                alt={sp.product_name}
                                                className="h-16 w-full rounded-lg bg-[#161013] object-contain"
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
                                    placeholder="Poll question (e.g. Haldi look A or B?)"
                                    className="flex-1 rounded-lg border border-[#DFD4C5] bg-white px-2.5 py-1 text-[11px]"
                                />
                                <button
                                    type="submit"
                                    disabled={circleSending || selectedCompareIds.length < 2}
                                    className="rounded-full bg-[#8B1E3F] px-3 py-1 text-[11px] font-bold text-white disabled:opacity-50"
                                >
                                    Send Poll ({selectedCompareIds.length})
                                </button>
                            </div>
                        </>
                    )}
                </form>
            )}

            <div className="flex flex-wrap items-center gap-1.5 border-t border-[#F1E8DB] bg-white px-3 py-1.5">
                {activeRoom && (
                    <button
                        type="button"
                        disabled={summarizing}
                        onClick={() => void handleSummarize(activeRoom.id)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#F5EBD6] px-2.5 py-1 text-[10px] font-bold text-[#6F5010] hover:bg-[#EAD8B1] disabled:opacity-50"
                    >
                        <Sparkles className="h-3 w-3" />
                        {summarizing ? 'Summarizing…' : `Summarize ${activeRoom.name}`}
                    </button>
                )}
                <button
                    type="button"
                    disabled={summarizing}
                    onClick={() => void handleSummarize(undefined)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#DFD4C5] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#141115] hover:border-[#8B1E3F] disabled:opacity-50"
                >
                    <Sparkles className="h-3 w-3 text-[#8B1E3F]" />
                    All Opinions
                </button>
                {activeRoom && (
                    <button
                        type="button"
                        onClick={() => {
                            setComparingOpen((v) => !v);
                            setShareLookOpen(false);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[#DFD4C5] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#141115] hover:border-[#8B1E3F]"
                    >
                        <Scale className="h-3 w-3 text-[#8B1E3F]" />
                        Compare A vs B
                    </button>
                )}
                {activeRoom && sessionPreviews.length > 0 && (
                    <button
                        type="button"
                        onClick={() => {
                            setShareLookOpen((v) => !v);
                            setComparingOpen(false);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[#DFD4C5] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#8B1E3F] hover:border-[#8B1E3F]"
                    >
                        <ImagePlus className="h-3 w-3" />
                        Share Look ({sessionPreviews.length})
                    </button>
                )}
                {currentProduct && activeRoom && (
                    <button
                        type="button"
                        disabled={circleSending}
                        onClick={() =>
                            void sendCircleMessage(
                                `What do you think of ${currentProduct.name} (${currentProduct.code})?`,
                                true,
                            )
                        }
                        className="ml-auto inline-flex items-center gap-1 rounded-full bg-[#FDF7F8] px-2.5 py-1 text-[10px] font-semibold text-[#8B1E3F] hover:bg-[#F7EBEF]"
                    >
                        <Share2 className="h-3 w-3" /> Drop Outfit Here
                    </button>
                )}
            </div>

            {/* Quick Interactive Conversation Starters */}
            {activeRoom && (
                <div className="hidden gap-1.5 overflow-x-auto border-t border-[#F4EDE2] bg-[#FCF9F4] px-3 py-1.5 sm:flex">
                    {[
                        '👀 Which shade suits me better?',
                        '💍 Good for wedding / reception?',
                        '💰 Is this worth the price?',
                        '✨ Check the zari border & zoom in!',
                    ].map((prompt) => (
                        <button
                            key={prompt}
                            type="button"
                            disabled={circleSending}
                            onClick={() => void sendCircleMessage(prompt, false)}
                            className="shrink-0 rounded-full border border-[#E6DCD0] bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#4F474C] hover:border-[#8B1E3F] hover:text-[#8B1E3F]"
                        >
                            {prompt}
                        </button>
                    ))}
                </div>
            )}

            <div className="space-y-1.5 border-t border-[#E7DED1] bg-white p-2 sm:p-2.5">
                {replyTarget && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E7DED1] bg-[#FAF7F2] px-2.5 py-1 text-[10px]">
                        <span className="truncate text-[#4F474C]">
                            <strong className="text-[#8B1E3F]">Replying to {replyTarget.sender}:</strong>{' '}
                            {replyTarget.snippet}
                        </span>
                        <button
                            type="button"
                            onClick={() => setReplyTarget(null)}
                            className="font-bold text-[#6B6168] hover:text-[#141115]"
                        >
                            ✕
                        </button>
                    </div>
                )}
                {/* 1-Tap Quick Vote Strip (Single Compact Row on Mobile) */}
                {activeRoom && (
                    <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                        <span className="shrink-0 text-[10px] font-bold text-[#6B6168]">Vote:</span>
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
                                className="shrink-0 rounded-full border border-[#DFD4C5] bg-[#FAF7F2] px-2 py-0.5 text-[10px] font-semibold text-[#141115] hover:border-[#8B1E3F] hover:bg-[#FDF7F8] disabled:opacity-50"
                            >
                                {v.label}
                            </button>
                        ))}
                    </div>
                )}
                <div className="flex items-center gap-1.5 overflow-x-auto">
                    <select
                        value={voiceLocale}
                        onChange={(e) => setVoiceLocale(e.target.value as typeof voiceLocale)}
                        aria-label="Voice note language"
                        className="rounded-lg border border-[#DFD4C5] bg-[#FAF7F2] px-2 py-1 text-[10px] font-semibold"
                    >
                        <option value="hi">Hindi Voice</option>
                        <option value="en">English Voice</option>
                        <option value="ta">Tamil Voice</option>
                        <option value="te">Telugu Voice</option>
                        <option value="gu">Gujarati Voice</option>
                        <option value="mr">Marathi Voice</option>
                        <option value="bn">Bengali Voice</option>
                    </select>
                    <VoiceRecorder
                        onSendVoice={(blob, secs) => void sendCircleVoice(blob, secs)}
                        disabled={circleSending || !activeRoom}
                        label="Record Voice"
                    />
                </div>
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        void sendCircleMessage(circleInput, false);
                    }}
                    className="flex items-center gap-2"
                >
                    <input
                        type="text"
                        value={circleInput}
                        onChange={(e) => setCircleInput(e.target.value)}
                        placeholder={`Message ${activeRoom?.name || 'family & friends'}...`}
                        className="flex-1 rounded-full border border-[#DFD4C5] bg-[#FAF7F2] px-3.5 py-1.5 text-xs focus:border-[#8B1E3F] focus:outline-none"
                    />
                    <button
                        type="submit"
                        disabled={circleSending || !circleInput.trim() || !activeRoom}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#8B1E3F] text-white disabled:opacity-50"
                    >
                        <Send className="h-3.5 w-3.5" />
                    </button>
                </form>
            </div>
        </div>
    );

    const effectiveTab: 'owner' | 'circle' =
        activeTab === 'owner' && !canFloorChat
            ? 'circle'
            : activeTab === 'circle' && !canCircleChat
              ? 'owner'
              : activeTab;
    const allowDual = canFloorChat && canCircleChat;

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-label="Showroom chats"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs sm:p-4"
        >
            <div
                className={`flex h-[100dvh] w-full flex-col overflow-hidden bg-[#F7F3EC] shadow-2xl transition-all sm:h-[88dvh] sm:max-h-[820px] sm:rounded-3xl sm:border sm:border-white/85 ${
                    allowDual && dualView
                        ? expandedView
                            ? 'sm:max-w-6xl'
                            : 'sm:max-w-5xl'
                        : expandedView
                          ? 'sm:max-w-3xl'
                          : 'sm:max-w-2xl'
                }`}
            >
                {/* Unified Full-Screen / Spacious Chat Header */}
                <div className="flex items-center justify-between gap-2 border-b border-[#E7DED1] bg-[#141115] px-3 py-2.5 text-white sm:px-4">
                    <div className="flex min-w-0 items-center gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20 sm:hidden"
                            aria-label="Back to showroom"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" /> Back
                        </button>
                        {!(allowDual && dualView) ? (
                            <div className="inline-flex rounded-full bg-white/10 p-0.5 text-[11px] font-semibold">
                                {canFloorChat && (
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('owner')}
                                        className={`rounded-full px-2.5 py-1 transition sm:px-3 ${
                                            effectiveTab === 'owner'
                                                ? 'bg-[#8B1E3F] text-white'
                                                : 'text-white/75 hover:text-white'
                                        }`}
                                    >
                                        Staff
                                    </button>
                                )}
                                {canCircleChat && (
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('circle')}
                                        className={`rounded-full px-2.5 py-1 transition sm:px-3 ${
                                            effectiveTab === 'circle'
                                                ? 'bg-[#C89B2B] text-black'
                                                : 'text-white/75 hover:text-white'
                                        }`}
                                    >
                                        Family &amp; Circle
                                    </button>
                                )}
                            </div>
                        ) : (
                            <span className="inline-flex items-center gap-1.5 truncate text-xs font-bold text-[#F7DF8D]">
                                <MessageCircle className="h-4 w-4 shrink-0" />
                                Dual Chat · {visit.customer_code}
                            </span>
                        )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                        <button
                            type="button"
                            onClick={() => setExpandedView((v) => !v)}
                            className={`hidden items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold sm:inline-flex ${
                                expandedView ? 'bg-[#8B1E3F] text-white' : 'bg-white/10 text-white hover:bg-white/20'
                            }`}
                            title={expandedView ? 'Standard width' : 'Wider chat window'}
                        >
                            {expandedView ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                            <span>{expandedView ? 'Compact' : 'Wider'}</span>
                        </button>
                        {allowDual && (
                            <button
                                type="button"
                                onClick={() => setDualView((v) => !v)}
                                className={`hidden items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold md:inline-flex ${
                                    dualView ? 'bg-[#F7DF8D] text-[#141115]' : 'bg-white/10 text-white hover:bg-white/20'
                                }`}
                                title="Show both chats simultaneously side-by-side"
                            >
                                <Columns2 className="h-3.5 w-3.5" />
                                {dualView ? 'Single Tab' : 'Side-by-Side'}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-full p-1.5 text-white/80 hover:bg-white/10 hover:text-white"
                            aria-label="Close chat"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                {/* Chat Body: Full-Height Spacious Stream */}
                {allowDual && dualView ? (
                    <div className="grid min-h-0 flex-1 divide-x divide-[#E7DED1] md:grid-cols-2">
                        {renderOwnerPane()}
                        {renderCirclePane()}
                    </div>
                ) : effectiveTab === 'owner' ? (
                    renderOwnerPane()
                ) : (
                    renderCirclePane()
                )}
            </div>
        </div>
    );
}
