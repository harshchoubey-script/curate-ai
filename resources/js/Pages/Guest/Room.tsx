import { router, usePage } from '@inertiajs/react';
import { Heart, ThumbsUp, HelpCircle, XCircle, Send, ImagePlus, ShieldCheck, Globe, Maximize2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import ChatBubble from '@/components/ChatBubble';
import { GraphicalVerdictChart } from '@/components/GraphicalVoteBoard';
import ImageLightbox, { type LightboxItem } from '@/components/ImageLightbox';
import VoiceRecorder from '@/components/VoiceRecorder';
import { useTranslations } from '@/i18n/translations';
import type { ParticipantGuestView, RoomMessageItem, SharedPageProps } from '@/types/curate';

interface GuestRoomProps {
    campaign: {
        id: string;
        title: string;
        shopper_name: string;
        sharing_mode: string;
        looks: Array<{
            id: string;
            title: string;
            category: string;
            shop_name: string | null;
            price_inr: number | null;
            product_image_url: string;
            generated_image_url: string | null;
        }>;
    };
    participant: ParticipantGuestView;
    room: {
        id: string;
        name: string;
        room_type: string;
        participants: ParticipantGuestView[];
        messages: RoomMessageItem[];
    };
}

export default function GuestRoom({ campaign, participant, room }: GuestRoomProps) {
    const { locale } = usePage<SharedPageProps>().props;
    const t = useTranslations(locale);

    const [messages, setMessages] = useState<RoomMessageItem[]>(room.messages);
    const [looks, setLooks] = useState(campaign.looks);
    const [selectedLookId, setSelectedLookId] = useState<string>(campaign.looks[0]?.id || '');
    const [body, setBody] = useState('');
    const [sending, setSending] = useState(false);
    const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const bottomRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        setMessages(room.messages);
    }, [room.messages]);

    useEffect(() => {
        setLooks(campaign.looks);
    }, [campaign.looks]);

    useEffect(() => {
        const timer = window.setInterval(async () => {
            try {
                const res = await fetch(`/g/${campaign.id}/poll`, { credentials: 'same-origin' });
                if (res.status === 403) {
                    router.reload();
                    return;
                }
                if (res.ok) {
                    const data = await res.json();
                    if (Array.isArray(data.messages)) {
                        setMessages(data.messages);
                    }
                    if (Array.isArray(data.looks)) {
                        setLooks(data.looks);
                    }
                }
            } catch {
                // Keep polling silently
            }
        }, 3000);

        return () => window.clearInterval(timer);
    }, [campaign.id]);

    const sendText = (e: FormEvent) => {
        e.preventDefault();
        if (!body.trim()) return;
        setSending(true);
        router.post(
            `/g/${campaign.id}/messages`,
            {
                message_type: 'text',
                body,
                look_id: selectedLookId || null,
            },
            {
                preserveScroll: true,
                onSuccess: () => setBody(''),
                onFinish: () => setSending(false),
            },
        );
    };

    const sendVote = (voteValue: 'love' | 'like' | 'maybe' | 'no') => {
        router.post(
            `/g/${campaign.id}/messages`,
            {
                message_type: 'vote',
                vote_value: voteValue,
                look_id: selectedLookId || null,
            },
            { preserveScroll: true },
        );
    };

    const sendVoice = (blob: Blob, durationSeconds: number) => {
        const file = new File([blob], 'voice-note.webm', { type: blob.type || 'audio/webm' });
        router.post(
            `/g/${campaign.id}/messages`,
            {
                message_type: 'voice',
                audio: file,
                audio_duration_seconds: durationSeconds,
                look_id: selectedLookId || null,
            },
            { forceFormData: true, preserveScroll: true },
        );
    };

    const sendImage = (file: File | undefined) => {
        if (!file) return;
        router.post(
            `/g/${campaign.id}/messages`,
            {
                message_type: 'image',
                image: file,
                look_id: selectedLookId || null,
            },
            { forceFormData: true, preserveScroll: true },
        );
    };

    const react = (messageId: string, emoji: string) => {
        router.post(`/g/${campaign.id}/messages/${messageId}/react`, { emoji }, { preserveScroll: true });
    };

    const activeLook = looks.find((l) => l.id === selectedLookId) || looks[0];
    const activeLookIndex = Math.max(0, looks.findIndex((l) => l.id === activeLook?.id));
    const roomVoteCounts: Record<string, number> = { love: 0, like: 0, maybe: 0, no: 0 };
    const roomVotersByVote: Record<string, string[]> = { love: [], like: [], maybe: [], no: [] };
    for (const m of messages) {
        if (m.vote_value && m.vote_value in roomVoteCounts) {
            roomVoteCounts[m.vote_value] += 1;
            if (!roomVotersByVote[m.vote_value].includes(m.sender_name)) {
                roomVotersByVote[m.vote_value].push(m.sender_name);
            }
        }
    }
    const totalRoomVotes = roomVoteCounts.love + roomVoteCounts.like + roomVoteCounts.maybe + roomVoteCounts.no;
    const lightboxItems: LightboxItem[] = looks.map((l) => ({
        id: l.id,
        title: l.title,
        subtitle: [l.shop_name, l.price_inr !== null ? `₹${l.price_inr.toLocaleString('en-IN')}` : null]
            .filter(Boolean)
            .join(' • '),
        generatedUrl: l.generated_image_url || l.product_image_url,
        sourceUrl: l.product_image_url,
    }));

    return (
        <div className="flex min-h-screen flex-col bg-[#FAF7F2] text-[#141115]">
            <header className="sticky top-0 z-30 border-b border-[#E7DED1] bg-white/95 px-4 py-3 backdrop-blur-md">
                <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
                    <div>
                        <p className="text-[11px] font-bold tracking-wider text-[#8B1E3F] uppercase">
                            {campaign.shopper_name} • {room.name}
                        </p>
                        <h1 className="text-sm font-bold text-[#141115]">{campaign.title}</h1>
                        <p className="text-[11px] text-[#6B6168]">
                            Joined as <strong>{participant.name}</strong> • {room.participants.length} member(s) here
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() =>
                            router.post('/locale', { locale: locale === 'en' ? 'hi' : 'en' }, { preserveScroll: true })
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-[#DFD4C5] px-3 py-1.5 text-xs font-semibold"
                    >
                        <Globe className="h-3.5 w-3.5 text-[#8B1E3F]" />
                        {locale === 'en' ? 'हिंदी' : 'EN'}
                    </button>
                </div>
            </header>

            <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4">
                {/* Look Showcase Strip */}
                {activeLook && (
                    <div className="overflow-hidden rounded-3xl border border-[#E7DED1] bg-white shadow-xs">
                        <div className="grid sm:grid-cols-12">
                            <div
                                onClick={() => setLightboxIdx(activeLookIndex)}
                                className="relative cursor-zoom-in bg-[#161013] sm:col-span-5"
                            >
                                <img
                                    src={activeLook.generated_image_url || activeLook.product_image_url}
                                    alt={activeLook.title}
                                    className="h-72 w-full object-contain sm:h-80"
                                />
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setLightboxIdx(activeLookIndex);
                                    }}
                                    className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white"
                                >
                                    <Maximize2 className="h-3 w-3" /> Full View
                                </button>
                            </div>
                            <div className="flex flex-col justify-between p-4 sm:col-span-7">
                                <div>
                                    <h2 className="font-[var(--font-display)] text-lg font-bold text-[#141115]">
                                        {activeLook.title}
                                    </h2>
                                    <p className="text-xs text-[#6B6168]">
                                        {activeLook.shop_name || 'In-store preview'}
                                        {activeLook.price_inr !== null &&
                                            ` • ₹${activeLook.price_inr.toLocaleString('en-IN')}`}
                                    </p>
                                    {looks.length > 1 && (
                                        <div className="mt-3 flex gap-2 overflow-x-auto">
                                            {looks.map((l) => (
                                                <button
                                                    key={l.id}
                                                    type="button"
                                                    onClick={() => setSelectedLookId(l.id)}
                                                    className={`shrink-0 rounded-xl border px-2.5 py-1 text-[11px] font-semibold ${
                                                        l.id === selectedLookId
                                                            ? 'border-[#8B1E3F] bg-[#8B1E3F] text-white'
                                                            : 'border-[#E7DED1] bg-[#FAF7F2]'
                                                    }`}
                                                >
                                                    {l.title}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div className="mt-4">
                                    <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-[#5B5258]">
                                        Quick Vote
                                    </p>
                                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                                        <button
                                            type="button"
                                            onClick={() => sendVote('love')}
                                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                                        >
                                            <Heart className="h-3.5 w-3.5" /> Love
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => sendVote('like')}
                                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                                        >
                                            <ThumbsUp className="h-3.5 w-3.5" /> Good
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => sendVote('maybe')}
                                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-amber-200 bg-amber-50 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                                        >
                                            <HelpCircle className="h-3.5 w-3.5" /> Shade?
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => sendVote('no')}
                                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-stone-200 bg-stone-100 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-200"
                                        >
                                            <XCircle className="h-3.5 w-3.5" /> Skip
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Chat Thread */}
                <div className="flex-1 space-y-3 rounded-3xl border border-[#E7DED1] bg-[#F6F1EA] p-4">
                    <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#6B6168]">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                        <span>
                            {room.room_type === 'direct_1to1'
                                ? `Private 1-to-1 chat between you and ${campaign.shopper_name}`
                                : `Room: ${room.name} • Only members assigned here see these messages`}
                        </span>
                    </div>

                    {totalRoomVotes > 0 && (
                        <GraphicalVerdictChart
                            title={`Live Votes in ${room.name}`}
                            explicitVotes={roomVoteCounts}
                            votersByVote={roomVotersByVote}
                            currentViewerName={participant.name}
                            compact
                        />
                    )}

                    {messages.map((msg) => (
                        <ChatBubble
                            key={msg.id}
                            message={msg}
                            isSelf={msg.sender_participant_id === participant.id}
                            onReact={react}
                        />
                    ))}
                    <div ref={bottomRef} />
                </div>

                {/* Composer Bar */}
                <div className="sticky bottom-3 space-y-2 rounded-3xl border border-[#E7DED1] bg-white p-3 shadow-lg">
                    <form onSubmit={sendText} className="flex flex-wrap items-center gap-2">
                        <input
                            type="text"
                            value={body}
                            onChange={(e) => setBody(e.target.value)}
                            placeholder={t('typeMessage')}
                            className="min-w-[180px] flex-1 rounded-full border border-[#DFD4C5] bg-[#FAF7F2] px-4 py-2 text-sm focus:border-[#8B1E3F] focus:outline-none"
                        />
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={(e) => sendImage(e.target.files?.[0])}
                        />
                        <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="rounded-xl border border-[#DFD4C5] p-2 text-[#4F474C] hover:border-[#8B1E3F] hover:text-[#8B1E3F]"
                            title="Attach photo"
                        >
                            <ImagePlus className="h-4 w-4" />
                        </button>
                        <VoiceRecorder onSendVoice={sendVoice} label={t('recordVoice')} />
                        <button
                            type="submit"
                            disabled={sending || !body.trim()}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F] px-4 py-2 text-xs font-bold text-white hover:bg-[#6B132E] disabled:opacity-50"
                        >
                            <Send className="h-3.5 w-3.5" />
                            {t('send')}
                        </button>
                    </form>
                </div>
            </div>

            <ImageLightbox
                items={lightboxItems}
                activeIndex={lightboxIdx}
                onClose={() => setLightboxIdx(null)}
                onChangeIndex={setLightboxIdx}
            />
        </div>
    );
}
