import { usePage } from '@inertiajs/react';
import { CornerUpLeft, Lock, Send, Sparkles, Users } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import ChatMediaCard from '@/components/ChatMediaCard';
import {
    GraphicalComparisonCards,
    GraphicalVerdictChart,
    VoterAvatarChips,
    type VoteKey,
} from '@/components/GraphicalVoteBoard';
import { StorefrontLayout } from '@/components/ShowroomLayout';
import VoiceRecorder from '@/components/VoiceRecorder';
import { initEcho } from '@/lib/echo';
import { shopRequest, type ShopBrand } from '@/lib/showroom';
import type { CircleRoomItem } from '@/components/ShowroomChatDock';
import type { SharedPageProps } from '@/types/curate';

interface Props {
    shop: ShopBrand;
    room: CircleRoomItem & { shopper_label: string };
    token: string;
}

const VOTE_OPTIONS: Array<{ value: 'love' | 'like' | 'maybe' | 'no'; label: string }> = [
    { value: 'love', label: '❤️ Love it' },
    { value: 'like', label: '👍 Like' },
    { value: 'maybe', label: '🤔 Maybe' },
    { value: 'no', label: '👎 Pass' },
];

const QUICK_EMOJIS = ['❤️', '👍', '🤔', '👎', '✨'] as const;

const GUEST_QUICK_OPINIONS = [
    '✨ Zari & border look royal on you!',
    '🎨 Try a deeper maroon/emerald shade',
    '💫 Best option so far — go for it!',
    '💰 Great look for the price',
] as const;

function formatGuestClock(iso?: string | null): string {
    if (!iso) {
        return '';
    }
    try {
        return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
        return '';
    }
}

export default function CircleGuest({ shop, room: initialRoom, token }: Props) {
    const { props: shared } = usePage<SharedPageProps>();
    const [room, setRoom] = useState(initialRoom);
    const [guestName, setGuestName] = useState(() => {
        try {
            return window.localStorage.getItem(`curate_circle_name_${token}`) || '';
        } catch {
            return '';
        }
    });
    const [body, setBody] = useState('');
    const [vote, setVote] = useState<'love' | 'like' | 'maybe' | 'no' | ''>('');
    const [voiceLocale, setVoiceLocale] = useState<'hi' | 'en' | 'ta' | 'te' | 'gu' | 'mr' | 'bn'>('hi');
    const [replyTarget, setReplyTarget] = useState<{ sender: string; snippet: string } | null>(null);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState('');
    const bottomRef = useRef<HTMLDivElement>(null);
    const prevCountRef = useRef<number>(initialRoom.messages.length);

    useEffect(() => {
        if (room.messages.length > prevCountRef.current) {
            bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
        prevCountRef.current = room.messages.length;
    }, [room.messages.length]);

    const refreshRoom = useCallback(async () => {
        try {
            const res = await shopRequest<{ room: Props['room'] }>(`/circle/${token}/poll`);
            setRoom(res.room);
        } catch {
            // Ignore poll hiccup
        }
    }, [token]);

    useEffect(() => {
        const timer = window.setInterval(() => void refreshRoom(), 3500);
        const echo = shared.reverb?.enabled ? initEcho(shared.reverb) : undefined;
        const channelName = `circle-room.${initialRoom.id}`;
        if (echo) {
            echo.channel(channelName).listen('.circle.updated', () => void refreshRoom());
        }
        return () => {
            window.clearInterval(timer);
            if (echo) {
                echo.leaveChannel(channelName);
            }
        };
    }, [refreshRoom, initialRoom.id, shared.reverb]);

    const sendVoice = async (blob: Blob, durationSeconds: number) => {
        if (!guestName.trim()) {
            setError('Enter your name above first so your family knows who sent the voice note.');
            return;
        }
        setSending(true);
        setError('');
        try {
            window.localStorage.setItem(`curate_circle_name_${token}`, guestName.trim());
        } catch {
            // Ignore storage error
        }
        try {
            const fd = new FormData();
            fd.set('sender_name', guestName.trim());
            fd.set('audio', blob, `guest-voice-${Date.now()}.webm`);
            fd.set('duration_seconds', String(durationSeconds));
            fd.set('audio_locale', voiceLocale);
            if (vote) fd.set('vote_value', vote);
            if (body.trim()) fd.set('body', body.trim());
            const res = await shopRequest<{ room: Props['room'] }>(`/circle/${token}/messages`, {
                method: 'POST',
                body: fd,
            });
            setRoom(res.room);
            setBody('');
            setVote('');
        } catch (ex) {
            setError((ex as Error).message);
        } finally {
            setSending(false);
        }
    };

    const voteOption = async (messageId: number, optionIndex: number) => {
        if (!guestName.trim()) {
            setError('Enter your name below first to cast your vote.');
            return;
        }
        try {
            window.localStorage.setItem(`curate_circle_name_${token}`, guestName.trim());
        } catch {
            // Ignore storage error
        }
        try {
            const res = await shopRequest<{ room: Props['room'] }>(
                `/circle/${token}/messages/${messageId}/vote-option`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ sender_name: guestName.trim(), option_index: optionIndex }),
                },
            );
            setRoom(res.room);
        } catch (ex) {
            setError((ex as Error).message);
        }
    };

    const send = async (e: FormEvent) => {
        e.preventDefault();
        if (!guestName.trim() || (!body.trim() && !vote)) return;
        setSending(true);
        setError('');
        try {
            window.localStorage.setItem(`curate_circle_name_${token}`, guestName.trim());
        } catch {
            // Ignore storage error
        }
        try {
            const finalText = body.trim()
                ? replyTarget
                    ? `↩ @${replyTarget.sender} ("${replyTarget.snippet}"):\n${body.trim()}`
                    : body.trim()
                : null;
            const res = await shopRequest<{ room: Props['room'] }>(`/circle/${token}/messages`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    sender_name: guestName.trim(),
                    body: finalText,
                    vote_value: vote || null,
                }),
            });
            setRoom(res.room);
            setBody('');
            setVote('');
            setReplyTarget(null);
        } catch (ex) {
            setError((ex as Error).message);
        } finally {
            setSending(false);
        }
    };

    const castQuickVote = async (voteValue: VoteKey) => {
        if (!guestName.trim()) {
            setVote(voteValue);
            setError('Enter your name below first so everyone sees your vote!');
            return;
        }
        if (body.trim()) {
            setVote((v) => (v === voteValue ? '' : voteValue));
            return;
        }
        setSending(true);
        setError('');
        try {
            window.localStorage.setItem(`curate_circle_name_${token}`, guestName.trim());
        } catch {
            // Ignore storage error
        }
        try {
            const res = await shopRequest<{ room: Props['room'] }>(`/circle/${token}/messages`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    sender_name: guestName.trim(),
                    body: null,
                    vote_value: voteValue,
                }),
            });
            setRoom(res.room);
            setVote('');
        } catch (ex) {
            setError((ex as Error).message);
        } finally {
            setSending(false);
        }
    };

    const react = async (messageId: number, emoji: string) => {
        try {
            const res = await shopRequest<{ room: Props['room'] }>(`/circle/${token}/messages/${messageId}/react`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ emoji, sender_name: guestName.trim() || undefined }),
            });
            setRoom(res.room);
        } catch {
            // Ignore reaction error
        }
    };

    return (
        <StorefrontLayout
            shop={shop}
            title={room.name}
            action={
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF7F2] px-3 py-1 text-xs font-semibold text-[#141115]">
                    {room.room_type === 'group' ? <Users size={14} /> : <Lock size={14} />}
                    {room.room_type === 'group' ? 'Group Chat' : 'Private 1-on-1 Chat'}
                </span>
            }
        >
            <div className="mx-auto mt-5 max-w-2xl overflow-hidden rounded-3xl border border-[#E7DED1] bg-white shadow-sm">
                <div className="space-y-2 border-b border-[#E7DED1] bg-[#141115] px-5 py-3.5 text-white">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-[#F7DF8D]">
                                {room.shopper_label} invited you
                            </p>
                            <h1 className="font-[var(--font-display)] text-lg font-bold">{room.name}</h1>
                        </div>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold">
                            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                            <Sparkles size={13} className="text-[#F7DF8D]" />
                            {room.room_type === 'group' ? 'Live Group Room' : 'Live 1-on-1 Side Room'}
                        </span>
                    </div>
                    {room.participants.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span className="text-[10px] font-bold text-white/75">In this room:</span>
                            <VoterAvatarChips
                                voters={room.participants}
                                currentViewerName={guestName.trim() || null}
                                compact
                            />
                        </div>
                    )}
                </div>

                <div className="h-[460px] space-y-3 overflow-y-auto bg-[#F8F4EE] p-4">
                    {room.messages.length === 0 ? (
                        <p className="py-16 text-center text-xs text-[#6B6168]">
                            Say hello and share your honest thoughts! Only people in this specific room can see your
                            messages.
                        </p>
                    ) : (
                        room.messages.map((msg) => (
                            <div
                                key={msg.id}
                                className={`flex flex-col ${
                                    msg.sender_type === 'guest' && msg.sender_name === guestName.trim()
                                        ? 'items-end'
                                        : 'items-start'
                                }`}
                            >
                                <div
                                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs shadow-xs ${
                                        msg.sender_type === 'customer'
                                            ? 'bg-[#8B1E3F] text-white'
                                            : 'border border-[#E7DED1] bg-white text-[#141115]'
                                    }`}
                                >
                                    <div className="mb-1 flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] font-bold opacity-85">{msg.sender_name}</span>
                                            {msg.vote_value && (
                                                <span className="rounded-full bg-[#F7DF8D] px-2 py-0.5 text-[9px] font-bold uppercase text-[#141115]">
                                                    {msg.vote_value}
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            {msg.created_at && (
                                                <span className="text-[9px] opacity-65">
                                                    {formatGuestClock(msg.created_at)}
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
                                            >
                                                <CornerUpLeft className="h-2.5 w-2.5" /> Reply
                                            </button>
                                        </div>
                                    </div>
                                    <p className="whitespace-pre-wrap leading-relaxed">{msg.body}</p>

                                    {msg.audio_url && (
                                        <div className="mt-2 space-y-1 rounded-xl bg-black/5 p-2 text-[11px]">
                                            <audio controls src={msg.audio_url} className="h-8 w-full max-w-[240px]" />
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
                                            currentViewerName={guestName.trim() || null}
                                            onVoteOption={(idx) => void voteOption(msg.id, idx)}
                                        />
                                    )}

                                    {(msg.preview_image_url || msg.product) && (
                                        <div className="w-full min-w-[230px] max-w-[360px]">
                                            <ChatMediaCard
                                                previewImageUrl={msg.preview_image_url}
                                                product={msg.product}
                                            />
                                        </div>
                                    )}

                                    <div className="mt-1.5 flex flex-wrap gap-1">
                                        {QUICK_EMOJIS.map((em) => {
                                            const c = msg.reactions?.[em] ?? 0;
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
                                                    onClick={() => void react(msg.id, em)}
                                                    className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                                                        msg.sender_type === 'customer'
                                                            ? 'bg-white/15 text-white hover:bg-white/25'
                                                            : 'bg-[#FAF7F2] text-[#4F474C] hover:bg-[#EFE6D8]'
                                                    }`}
                                                >
                                                    {em} {c > 0 ? c : ''}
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

                    {room.vote_breakdown &&
                        ((room.vote_breakdown.total_explicit_votes ?? 0) > 0 ||
                            (room.vote_breakdown.total_comparison_votes ?? 0) > 0) && (
                            <GraphicalVerdictChart
                                title={`Live Votes in ${room.name}`}
                                explicitVotes={room.vote_breakdown.explicit_votes}
                                votersByVote={room.vote_breakdown.voters_by_vote}
                                comparisonPolls={room.vote_breakdown.comparison_polls}
                                currentViewerName={guestName.trim() || null}
                            />
                        )}
                    <div ref={bottomRef} />
                </div>

                {/* 1-Tap Smart Opinion Chips for Family & Friends */}
                <div className="flex gap-1.5 overflow-x-auto border-t border-[#F1E8DB] bg-[#FCF9F4] px-4 py-2">
                    {GUEST_QUICK_OPINIONS.map((chip) => (
                        <button
                            key={chip}
                            type="button"
                            onClick={() => setBody(chip)}
                            className="shrink-0 rounded-full border border-[#E6DCD0] bg-white px-2.5 py-1 text-[10px] font-semibold text-[#4F474C] hover:border-[#8B1E3F] hover:text-[#8B1E3F]"
                        >
                            {chip}
                        </button>
                    ))}
                </div>

                <form onSubmit={send} className="space-y-2.5 border-t border-[#E7DED1] bg-white p-4">
                    {replyTarget && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-[#E7DED1] bg-[#FAF7F2] px-3 py-1.5 text-[11px]">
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
                    <div className="grid gap-2 sm:grid-cols-12">
                        <input
                            type="text"
                            required
                            value={guestName}
                            onChange={(e) => setGuestName(e.target.value)}
                            placeholder="Your name (e.g. Mummy, Riya)"
                            className="rounded-xl border border-[#DFD4C5] bg-[#FAF7F2] px-3 py-2 text-xs sm:col-span-5"
                        />
                        <div className="flex flex-wrap gap-1 sm:col-span-7">
                            {VOTE_OPTIONS.map((opt) => (
                                <button
                                    key={opt.value}
                                    type="button"
                                    disabled={sending}
                                    onClick={() => void castQuickVote(opt.value)}
                                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                                        vote === opt.value
                                            ? 'bg-[#8B1E3F] text-white'
                                            : 'border border-[#DFD4C5] bg-[#FAF7F2] text-[#4F474C] hover:border-[#8B1E3F]'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={voiceLocale}
                            onChange={(e) => setVoiceLocale(e.target.value as typeof voiceLocale)}
                            aria-label="Voice language"
                            className="rounded-xl border border-[#DFD4C5] bg-[#FAF7F2] px-2.5 py-1.5 text-xs font-semibold"
                        >
                            <option value="hi">Hindi Voice Note</option>
                            <option value="en">English Voice Note</option>
                            <option value="ta">Tamil Voice Note</option>
                            <option value="te">Telugu Voice Note</option>
                            <option value="gu">Gujarati Voice Note</option>
                            <option value="mr">Marathi Voice Note</option>
                            <option value="bn">Bengali Voice Note</option>
                        </select>
                        <VoiceRecorder
                            onSendVoice={(blob, secs) => void sendVoice(blob, secs)}
                            disabled={sending || !guestName.trim()}
                            label="Send Voice Opinion"
                        />
                    </div>

                    <div className="flex items-center gap-2">
                        <input
                            type="text"
                            value={body}
                            onChange={(e) => setBody(e.target.value)}
                            placeholder="Share your honest opinion (or tap a vote button above)..."
                            className="flex-1 rounded-full border border-[#DFD4C5] bg-[#FAF7F2] px-4 py-2 text-xs focus:border-[#8B1E3F] focus:outline-none"
                        />
                        <button
                            type="submit"
                            disabled={sending || !guestName.trim() || (!body.trim() && !vote)}
                            className="inline-flex items-center gap-1 rounded-full bg-[#8B1E3F] px-5 py-2 text-xs font-bold text-white hover:bg-[#6B132E] disabled:opacity-50"
                        >
                            <Send size={14} /> Send
                        </button>
                    </div>
                    {error && <p className="text-xs text-red-600">{error}</p>}
                </form>
            </div>
        </StorefrontLayout>
    );
}
