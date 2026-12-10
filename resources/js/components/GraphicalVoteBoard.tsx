import { Award, Check, Heart, HelpCircle, Maximize2, ThumbsUp, Users, XCircle } from 'lucide-react';
import { useState } from 'react';
import ImageLightbox, { type LightboxItem } from '@/components/ImageLightbox';
import { displayPrice } from '@/lib/showroom';

export type VoteKey = 'love' | 'like' | 'maybe' | 'no';

export interface VoterDetailEntry {
    voter: string;
    sender_type?: string;
    vote: string;
    look_title?: string | null;
    room_name?: string | null;
}

export interface ComparisonPollOptionSummary {
    index?: number;
    label: string;
    code: string;
    name: string;
    price_inr?: number;
    image_url?: string;
    product_photo_url?: string | null;
    product_url?: string;
    vote_count: number;
    percentage: number;
    voters: string[];
    is_leader: boolean;
}

export interface ComparisonPollSummary {
    message_id: number;
    question: string;
    room_name?: string | null;
    total_votes: number;
    options: ComparisonPollOptionSummary[];
}

export interface RoomVoteBreakdown {
    explicit_votes: Record<string, number>;
    total_explicit_votes: number;
    voters_by_vote: Record<string, string[]>;
    voter_details?: VoterDetailEntry[];
    comparison_polls?: ComparisonPollSummary[];
    total_comparison_votes?: number;
}

const AVATAR_PALETTES = [
    'bg-[#8B1E3F] text-white',
    'bg-emerald-700 text-white',
    'bg-amber-600 text-white',
    'bg-indigo-700 text-white',
    'bg-teal-700 text-white',
    'bg-rose-600 text-white',
] as const;

function avatarToneForName(name: string): string {
    let hash = 0;
    for (let i = 0; i < name.length; i += 1) {
        hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
    }
    return AVATAR_PALETTES[hash % AVATAR_PALETTES.length];
}

function initialsForName(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) {
        return '?';
    }
    if (parts.length === 1) {
        return parts[0].slice(0, 2).toUpperCase();
    }
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function isSameVoter(a: string, b?: string | null): boolean {
    if (!b) {
        return false;
    }
    return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function VoterAvatarChips({
    voters,
    currentViewerName,
    emptyLabel = 'No votes yet',
    compact = false,
}: {
    voters: string[];
    currentViewerName?: string | null;
    emptyLabel?: string;
    compact?: boolean;
}) {
    if (!voters || voters.length === 0) {
        return <span className="text-[10px] italic text-[#8A7F86]">{emptyLabel}</span>;
    }

    return (
        <div className="flex flex-wrap items-center gap-1">
            {voters.map((voter) => {
                const isMe = isSameVoter(voter, currentViewerName);
                return (
                    <span
                        key={voter}
                        title={isMe ? `${voter} (You)` : voter}
                        className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 font-semibold shadow-2xs ${
                            compact ? 'text-[9px]' : 'text-[10px]'
                        } ${
                            isMe
                                ? 'border-[#8B1E3F]/40 bg-[#FDF3F6] text-[#8B1E3F]'
                                : 'border-[#E6DDD0] bg-white text-[#1D181B]'
                        }`}
                    >
                        <span
                            className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px] font-bold ${avatarToneForName(
                                voter,
                            )}`}
                        >
                            {initialsForName(voter)}
                        </span>
                        <span className="max-w-[96px] truncate">{voter}</span>
                        {isMe && <span className="text-[8px] font-extrabold uppercase opacity-80">(You)</span>}
                    </span>
                );
            })}
        </div>
    );
}

const VERDICT_META: Array<{
    key: VoteKey;
    emoji: string;
    label: string;
    barClass: string;
    trackClass: string;
    badgeClass: string;
    Icon: typeof Heart;
}> = [
    {
        key: 'love',
        emoji: '❤️',
        label: 'Love it',
        barClass: 'bg-gradient-to-r from-[#8B1E3F] to-rose-500',
        trackClass: 'bg-rose-100/80',
        badgeClass: 'text-rose-900',
        Icon: Heart,
    },
    {
        key: 'like',
        emoji: '👍',
        label: 'Looks Good',
        barClass: 'bg-gradient-to-r from-emerald-700 to-emerald-500',
        trackClass: 'bg-emerald-100/80',
        badgeClass: 'text-emerald-900',
        Icon: ThumbsUp,
    },
    {
        key: 'maybe',
        emoji: '🤔',
        label: 'Maybe / Shade?',
        barClass: 'bg-gradient-to-r from-amber-600 to-amber-400',
        trackClass: 'bg-amber-100/80',
        badgeClass: 'text-amber-900',
        Icon: HelpCircle,
    },
    {
        key: 'no',
        emoji: '👎',
        label: 'Pass',
        barClass: 'bg-gradient-to-r from-stone-600 to-stone-400',
        trackClass: 'bg-stone-200/80',
        badgeClass: 'text-stone-800',
        Icon: XCircle,
    },
];

export function GraphicalVerdictChart({
    explicitVotes,
    votersByVote,
    comparisonPolls = [],
    currentViewerName,
    title = 'Graphical Vote & Voter Breakdown',
    compact = false,
}: {
    explicitVotes?: Record<string, number> | null;
    votersByVote?: Record<string, string[]> | null;
    comparisonPolls?: ComparisonPollSummary[];
    currentViewerName?: string | null;
    title?: string;
    compact?: boolean;
}) {
    const counts: Record<VoteKey, number> = {
        love: Number(explicitVotes?.love ?? 0),
        like: Number(explicitVotes?.like ?? 0),
        maybe: Number(explicitVotes?.maybe ?? 0),
        no: Number(explicitVotes?.no ?? 0),
    };
    const totalVerdictVotes = counts.love + counts.like + counts.maybe + counts.no;
    const activePolls = comparisonPolls.filter((p) => p.options && p.options.length > 0);
    const totalPollVotes = activePolls.reduce((acc, p) => acc + (p.total_votes ?? 0), 0);

    if (totalVerdictVotes === 0 && totalPollVotes === 0) {
        return (
            <div className="rounded-xl border border-dashed border-[#DFD4C5] bg-[#FAF7F2] px-3 py-2 text-[11px] text-[#6B6168]">
                No explicit votes cast yet — tap a quick vote pill or vote on an Option A vs B card to see the live
                graphical voter chart.
            </div>
        );
    }

    const allUniqueVoters = Array.from(
        new Set([
            ...Object.values(votersByVote ?? {}).flat(),
            ...activePolls.flatMap((p) => p.options.flatMap((o) => o.voters)),
        ]),
    );

    return (
        <div className="space-y-2.5 rounded-2xl border border-[#E7DED1] bg-[#FAF7F2] p-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#141115]">
                    <Users className="h-3.5 w-3.5 text-[#8B1E3F]" />
                    {title}
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#8B1E3F] shadow-2xs">
                    {totalVerdictVotes + totalPollVotes} vote(s) · {allUniqueVoters.length} voter(s)
                </span>
            </div>

            {totalVerdictVotes > 0 && (
                <div className="space-y-2">
                    {VERDICT_META.map((row) => {
                        const count = counts[row.key];
                        const pct = totalVerdictVotes > 0 ? Math.round((count / totalVerdictVotes) * 100) : 0;
                        const voters = votersByVote?.[row.key] ?? [];
                        if (compact && count === 0) {
                            return null;
                        }

                        return (
                            <div
                                key={row.key}
                                className="space-y-1 rounded-xl border border-[#ECE3D6] bg-white p-2"
                            >
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                    <span className={`inline-flex items-center gap-1 font-bold ${row.badgeClass}`}>
                                        <span>{row.emoji}</span>
                                        <span>{row.label}</span>
                                    </span>
                                    <span className="font-bold text-[#141115]">
                                        {count} {count === 1 ? 'vote' : 'votes'} ({pct}%)
                                    </span>
                                </div>

                                <div className={`h-2 w-full overflow-hidden rounded-full ${row.trackClass}`}>
                                    <div
                                        className={`h-full rounded-full transition-all duration-300 ${row.barClass}`}
                                        style={{ width: `${count > 0 ? Math.max(pct, 8) : 0}%` }}
                                    />
                                </div>

                                <VoterAvatarChips
                                    voters={voters}
                                    currentViewerName={currentViewerName}
                                    emptyLabel="Nobody picked this option"
                                    compact={compact}
                                />
                            </div>
                        );
                    })}
                </div>
            )}

            {activePolls.map((poll) => (
                <div
                    key={poll.message_id}
                    className="space-y-1.5 rounded-xl border border-[#E5DACB] bg-white p-2"
                >
                    <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-[11px] font-bold text-[#8B1E3F]">
                            Poll: {poll.question || 'Side-by-Side Outfit Poll'}
                        </p>
                        <span className="shrink-0 text-[10px] font-semibold text-[#6B6168]">
                            {poll.total_votes} vote(s)
                        </span>
                    </div>

                    <div className="space-y-1.5">
                        {poll.options.map((opt, idx) => {
                            const leaderCount = poll.options.filter((o) => o.is_leader).length;
                            return (
                                <div
                                    key={`${poll.message_id}-${opt.code}-${idx}`}
                                    className={`space-y-1 rounded-lg border p-1.5 ${
                                        opt.is_leader
                                            ? 'border-emerald-300 bg-emerald-50/45'
                                            : 'border-[#F0E8DC] bg-[#FAF7F2]/60'
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-1.5 text-[11px]">
                                        <span className="inline-flex min-w-0 items-center gap-1 font-bold text-[#141115]">
                                            <span className="text-[#8B1E3F]">{opt.label}</span>
                                            {opt.name && <span className="truncate font-medium">· {opt.name}</span>}
                                            {opt.is_leader && (
                                                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-700 px-1.5 py-0.5 text-[9px] font-bold text-white">
                                                    <Award className="h-2.5 w-2.5" />
                                                    {leaderCount > 1 ? 'Tied' : 'Leading'}
                                                </span>
                                            )}
                                        </span>
                                        <span className="shrink-0 font-bold text-[#141115]">
                                            {opt.vote_count} ({opt.percentage}%)
                                        </span>
                                    </div>

                                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#ECE3D5]">
                                        <div
                                            className={`h-full rounded-full transition-all duration-300 ${
                                                opt.is_leader
                                                    ? 'bg-gradient-to-r from-emerald-700 to-emerald-500'
                                                    : 'bg-gradient-to-r from-[#8B1E3F] to-[#B63B60]'
                                            }`}
                                            style={{
                                                width: `${opt.vote_count > 0 ? Math.max(opt.percentage, 8) : 0}%`,
                                            }}
                                        />
                                    </div>

                                    <VoterAvatarChips
                                        voters={opt.voters}
                                        currentViewerName={currentViewerName}
                                        emptyLabel="0 votes"
                                        compact
                                    />
                                </div>
                            );
                        })}
                    </div>
                </div>
            ))}
        </div>
    );
}

export function GraphicalComparisonCards({
    options,
    votesMap,
    currentViewerName,
    onVoteOption,
    compact = false,
}: {
    options: Array<{
        label: string;
        code: string;
        name: string;
        price_inr: number;
        image_url: string;
        product_photo_url?: string | null;
        product_url: string;
    }>;
    votesMap?: Record<string, string[]>;
    currentViewerName?: string | null;
    onVoteOption: (optionIndex: number) => void;
    compact?: boolean;
}) {
    const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
    const [showSourceMap, setShowSourceMap] = useState<Record<number, boolean>>({});
    const votersPerIdx = options.map((_, idx) => (votesMap?.[String(idx)] ?? []) as string[]);
    const totalVotes = votersPerIdx.reduce((sum, list) => sum + list.length, 0);
    const maxVotes = votersPerIdx.reduce((max, list) => Math.max(max, list.length), 0);
    const leadersCount = maxVotes > 0 ? votersPerIdx.filter((l) => l.length === maxVotes).length : 0;

    const lightboxItems: LightboxItem[] = options.map((opt) => ({
        title: `${opt.label} · ${opt.name}`,
        subtitle: `${opt.code} · ${displayPrice(opt.price_inr)}`,
        generatedUrl: opt.image_url,
        sourceUrl:
            opt.product_photo_url && opt.product_photo_url !== opt.image_url ? opt.product_photo_url : null,
    }));

    return (
        <div className="mt-2 space-y-2 rounded-2xl bg-[#FAF7F2] p-2.5 text-[#141115]">
            <div className="flex items-center justify-between px-0.5 text-[10px] font-bold text-[#5B5258]">
                <span>Side-by-Side Poll (Tap any image to zoom)</span>
                <span className="rounded-full bg-white px-2 py-0.5 text-[#8B1E3F]">
                    {totalVotes} total {totalVotes === 1 ? 'vote' : 'votes'}
                </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
                {options.map((opt, idx) => {
                    const voters = votersPerIdx[idx] ?? [];
                    const count = voters.length;
                    const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                    const isLeader = maxVotes > 0 && count === maxVotes;
                    const viewerPicked = voters.some((v) => isSameVoter(v, currentViewerName));
                    const hasSeparateSource = Boolean(
                        opt.product_photo_url && opt.product_photo_url !== opt.image_url,
                    );
                    const showingSource = Boolean(hasSeparateSource && showSourceMap[idx]);
                    const displaySrc = showingSource ? opt.product_photo_url! : opt.image_url;

                    return (
                        <div
                            key={`${opt.code}-${idx}`}
                            className={`flex flex-col justify-between overflow-hidden rounded-xl border bg-white p-2 transition ${
                                isLeader
                                    ? 'border-emerald-500 ring-1 ring-emerald-500/40'
                                    : viewerPicked
                                      ? 'border-[#8B1E3F]'
                                      : 'border-[#E7DED1]'
                            }`}
                        >
                            <div>
                                <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold">
                                    <span className="text-[#8B1E3F]">{opt.label}</span>
                                    {isLeader ? (
                                        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-700 px-1.5 py-0.5 text-[9px] text-white">
                                            <Award className="h-2.5 w-2.5" />
                                            {leadersCount > 1 ? 'Tied' : 'Leading'} · {pct}%
                                        </span>
                                    ) : (
                                        <span className="text-[#6B6168]">
                                            {count} ({pct}%)
                                        </span>
                                    )}
                                </div>

                                {hasSeparateSource && (
                                    <div className="mt-1 inline-flex rounded-full border border-[#E7DED1] bg-[#FAF7F2] p-0.5 text-[9px] font-bold">
                                        <button
                                            type="button"
                                            onClick={() => setShowSourceMap((m) => ({ ...m, [idx]: false }))}
                                            className={`rounded-full px-1.5 py-0.5 ${
                                                !showingSource ? 'bg-[#8B1E3F] text-white' : 'text-[#5B5258]'
                                            }`}
                                        >
                                            Try-On
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setShowSourceMap((m) => ({ ...m, [idx]: true }))}
                                            className={`rounded-full px-1.5 py-0.5 ${
                                                showingSource ? 'bg-[#8B1E3F] text-white' : 'text-[#5B5258]'
                                            }`}
                                        >
                                            Product
                                        </button>
                                    </div>
                                )}

                                {displaySrc && (
                                    <button
                                        type="button"
                                        onClick={() => setLightboxIdx(idx)}
                                        className="group relative my-1.5 block w-full cursor-zoom-in overflow-hidden rounded-lg bg-[#161013]"
                                        title={`Tap to fullscreen zoom ${opt.label}`}
                                    >
                                        <img
                                            src={displaySrc}
                                            alt={opt.name}
                                            className={`w-full object-contain transition group-hover:scale-[1.03] ${
                                                compact ? 'h-28' : 'h-36'
                                            }`}
                                        />
                                        <span className="absolute right-1.5 bottom-1.5 inline-flex items-center gap-0.5 rounded-full bg-black/75 px-1.5 py-0.5 text-[9px] font-bold text-white transition group-hover:bg-[#8B1E3F]">
                                            <Maximize2 className="h-2.5 w-2.5" /> Zoom
                                        </span>
                                    </button>
                                )}

                                <p className="truncate text-[11px] font-bold text-[#141115]">{opt.name}</p>
                                <p className="text-[10px] text-[#6B6168]">{displayPrice(opt.price_inr)}</p>

                                {/* Graphical Vote Share Bar */}
                                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#EFE7DA]">
                                    <div
                                        className={`h-full rounded-full transition-all duration-300 ${
                                            isLeader
                                                ? 'bg-gradient-to-r from-emerald-700 to-emerald-500'
                                                : 'bg-gradient-to-r from-[#8B1E3F] to-rose-500'
                                        }`}
                                        style={{ width: `${count > 0 ? Math.max(pct, 10) : 0}%` }}
                                    />
                                </div>

                                {/* Explicit Voter Avatars + Names */}
                                <div className="mt-1.5 min-h-[22px]">
                                    <VoterAvatarChips
                                        voters={voters}
                                        currentViewerName={currentViewerName}
                                        emptyLabel="No votes yet"
                                        compact
                                    />
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => onVoteOption(idx)}
                                className={`mt-2 inline-flex w-full items-center justify-center gap-1 rounded-full py-1.5 text-[10px] font-bold transition ${
                                    viewerPicked
                                        ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                                        : 'bg-[#141115] text-white hover:bg-[#8B1E3F]'
                                }`}
                            >
                                {viewerPicked ? (
                                    <>
                                        <Check className="h-3 w-3" /> Voted {opt.label}
                                    </>
                                ) : (
                                    `Vote ${opt.label}`
                                )}
                            </button>
                        </div>
                    );
                })}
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
