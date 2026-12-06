import { Heart, ThumbsUp, HelpCircle, XCircle, Volume2, Sparkles, Maximize2 } from 'lucide-react';
import { useState } from 'react';
import ImageLightbox from '@/components/ImageLightbox';
import type { RoomMessageItem } from '@/types/curate';

interface ChatBubbleProps {
    message: RoomMessageItem;
    isSelf: boolean;
    onReact?: (messageId: string, emoji: string) => void;
}

const QUICK_EMOJIS = ['❤️', '✨', '👍', '🤔'];

const voteConfig: Record<string, { label: string; color: string; icon: typeof Heart }> = {
    love: { label: 'Loved It', color: 'bg-rose-100 text-rose-800 border-rose-200', icon: Heart },
    like: { label: 'Looks Good', color: 'bg-emerald-100 text-emerald-800 border-emerald-200', icon: ThumbsUp },
    maybe: { label: 'Try Another Shade', color: 'bg-amber-100 text-amber-800 border-amber-200', icon: HelpCircle },
    no: { label: 'Skip This One', color: 'bg-stone-200 text-stone-800 border-stone-300', icon: XCircle },
};

export default function ChatBubble({ message, isSelf, onReact }: ChatBubbleProps) {
    const [zoomOpen, setZoomOpen] = useState(false);
    const [lookZoomOpen, setLookZoomOpen] = useState(false);
    const reactions = Object.entries(message.reactions || {}).filter(([, list]) => list.length > 0);
    const vote = message.vote_value ? voteConfig[message.vote_value] : null;
    const VoteIcon = vote?.icon;

    return (
        <div className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}>
            <div
                className={`max-w-[86%] rounded-2xl px-4 py-3 shadow-xs sm:max-w-[74%] ${
                    isSelf
                        ? 'rounded-br-sm bg-[#8B1E3F] text-white'
                        : 'rounded-bl-sm border border-[#E7DED1] bg-white text-[#141115]'
                }`}
            >
                <div className="mb-1 flex items-center justify-between gap-4">
                    <span className={`text-xs font-bold ${isSelf ? 'text-[#F7DF8D]' : 'text-[#8B1E3F]'}`}>
                        {message.sender_name}
                    </span>
                    {message.created_at && (
                        <span className={`text-[10px] ${isSelf ? 'text-white/70' : 'text-[#7A7077]'}`}>
                            {new Date(message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                    )}
                </div>

                {message.message_type === 'vote' && vote && VoteIcon && (
                    <div className={`mb-1.5 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${vote.color}`}>
                        <VoteIcon className="h-3.5 w-3.5" />
                        {vote.label}
                    </div>
                )}

                {message.message_type === 'image' && message.attachment_url && (
                    <div
                        onClick={() => setZoomOpen(true)}
                        className="group relative mb-2 cursor-zoom-in overflow-hidden rounded-xl bg-black/10"
                    >
                        <img
                            src={message.attachment_url}
                            alt="Shared attachment"
                            className="max-h-72 w-full object-contain"
                        />
                        <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white">
                            <Maximize2 className="h-3 w-3" /> Zoom
                        </span>
                    </div>
                )}

                {message.message_type === 'voice' && (
                    <div className={`space-y-2 rounded-xl p-2.5 ${isSelf ? 'bg-white/10' : 'bg-[#FAF7F2]'}`}>
                        <div className="flex items-center gap-2 text-xs font-semibold">
                            <Volume2 className="h-4 w-4" />
                            <span>
                                Voice Note •{' '}
                                {message.audio_duration_seconds
                                    ? `0:${String(message.audio_duration_seconds).padStart(2, '0')}`
                                    : 'Audio'}
                            </span>
                        </div>
                        {message.attachment_url && (
                            <audio src={message.attachment_url} controls className="h-8 w-full max-w-[260px]" />
                        )}
                        {message.transcription_status === 'pending' && (
                            <p className="text-[11px] italic opacity-75">Transcribing Hinglish / Hindi / English…</p>
                        )}
                        {message.transcript && (
                            <div className={`rounded-lg p-2 text-xs ${isSelf ? 'bg-black/20 text-white' : 'bg-white text-[#2F292D]'}`}>
                                <div className="mb-0.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide opacity-75">
                                    <Sparkles className="h-3 w-3" /> Transcript
                                </div>
                                <p>{message.transcript}</p>
                                {message.translated_text && message.translated_text !== message.transcript && (
                                    <p className="mt-1 border-t border-current/15 pt-1 text-[11px] opacity-85">
                                        EN: {message.translated_text}
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {message.look && (
                    <button
                        type="button"
                        onClick={() => setLookZoomOpen(true)}
                        className={`mb-2 flex w-full items-center gap-2.5 rounded-xl border p-2 text-left transition ${
                            isSelf
                                ? 'border-white/20 bg-black/20 hover:bg-black/30'
                                : 'border-[#E7DED1] bg-[#FAF7F2] hover:border-[#8B1E3F]'
                        }`}
                    >
                        <img
                            src={message.look.preview_url}
                            alt={message.look.title}
                            className="h-12 w-12 shrink-0 rounded-lg bg-[#161013] object-contain"
                        />
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold">{message.look.title}</p>
                            <p className={`truncate text-[10px] ${isSelf ? 'text-white/75' : 'text-[#6B6168]'}`}>
                                {message.look.shop_name || 'Look preview'}
                                {message.look.price_inr !== null
                                    ? ` • ₹${message.look.price_inr.toLocaleString('en-IN')}`
                                    : ''}
                            </p>
                        </div>
                    </button>
                )}

                {message.body && <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.body}</p>}

                {(onReact || reactions.length > 0) && (
                    <div className="mt-2 flex flex-wrap items-center gap-1">
                        {reactions.map(([emoji, list]) => (
                            <button
                                key={emoji}
                                type="button"
                                onClick={() => onReact?.(message.id, emoji)}
                                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${
                                    isSelf
                                        ? 'bg-white/15 text-white hover:bg-white/25'
                                        : 'border border-[#E7DED1] bg-[#FAF7F2] text-[#2F292D] hover:bg-[#F1E8DB]'
                                }`}
                            >
                                <span>{emoji}</span>
                                <span className="text-[10px] font-semibold">{list.length}</span>
                            </button>
                        ))}
                        {onReact &&
                            QUICK_EMOJIS.filter((e) => !reactions.some(([existing]) => existing === e)).map((emoji) => (
                                <button
                                    key={emoji}
                                    type="button"
                                    onClick={() => onReact(message.id, emoji)}
                                    className={`rounded-full px-1.5 py-0.5 text-xs opacity-60 transition hover:opacity-100 ${
                                        isSelf ? 'hover:bg-white/15' : 'hover:bg-[#F3ECE2]'
                                    }`}
                                >
                                    {emoji}
                                </button>
                            ))}
                    </div>
                )}
            </div>

            {message.attachment_url && (
                <ImageLightbox
                    items={[{ title: `${message.sender_name}'s Photo`, generatedUrl: message.attachment_url }]}
                    activeIndex={zoomOpen ? 0 : null}
                    onClose={() => setZoomOpen(false)}
                />
            )}
            {message.look && (
                <ImageLightbox
                    items={[
                        {
                            title: message.look.title,
                            subtitle: message.look.shop_name,
                            generatedUrl: message.look.preview_url,
                        },
                    ]}
                    activeIndex={lookZoomOpen ? 0 : null}
                    onClose={() => setLookZoomOpen(false)}
                />
            )}
        </div>
    );
}
