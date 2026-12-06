import { Link } from '@inertiajs/react';
import { Users, Lock, ArrowRight, Ban, CheckCircle2, Copy, Check } from 'lucide-react';
import { useState } from 'react';
import AppShell from '@/components/AppShell';

interface CampaignSummary {
    id: string;
    title: string;
    sharing_mode: string;
    is_revoked: boolean;
    invite_url?: string | null;
    expires_at: string | null;
    primary_look: {
        id: string;
        title: string;
        generated_image_url: string;
    } | null;
    rooms_count: number;
    approved_count: number;
    pending_count: number;
    created_at: string | null;
}

export default function SharesIndex({ campaigns }: { campaigns: CampaignSummary[] }) {
    const [copiedId, setCopiedId] = useState<string | null>(null);

    const copyLink = async (id: string, url: string) => {
        await navigator.clipboard.writeText(url);
        setCopiedId(id);
        window.setTimeout(() => setCopiedId(null), 2000);
    };

    return (
        <AppShell active="shares">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#141115] sm:text-3xl">
                        Share Rooms
                    </h1>
                    <p className="text-xs text-[#6B6168] sm:text-sm">
                        Copy invite links, chat with guests, and summarize opinions.
                    </p>
                </div>
                <Link
                    href="/mytray"
                    className="rounded-full bg-[#8B1E3F] px-5 py-2 text-xs font-semibold text-white hover:bg-[#6B132E]"
                >
                    + Share from MyTray
                </Link>
            </div>

            {campaigns.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-[#D8CBB9] bg-white/80 p-12 text-center text-sm text-[#6B6168]">
                    You haven’t shared any looks yet. Go to MyTray to share a look.
                </div>
            ) : (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {campaigns.map((c) => (
                        <div
                            key={c.id}
                            className="group overflow-hidden rounded-3xl border border-[#E7DED1] bg-white shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
                        >
                            <Link href={`/shares/${c.id}`} className="block">
                                {c.primary_look && (
                                    <div className="relative h-44 bg-[#1E1418]">
                                        <img
                                            src={c.primary_look.generated_image_url}
                                            alt={c.primary_look.title}
                                            className="h-full w-full object-cover"
                                        />
                                        <div className="absolute top-3 right-3">
                                            {c.is_revoked ? (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-red-950/85 px-2.5 py-1 text-[11px] font-semibold text-red-200">
                                                    <Ban className="h-3 w-3" /> Revoked
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-950/80 px-2.5 py-1 text-[11px] font-semibold text-emerald-200">
                                                    <CheckCircle2 className="h-3 w-3" /> Active
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </Link>
                            <div className="space-y-3 p-4">
                                <Link href={`/shares/${c.id}`} className="flex items-start justify-between gap-2">
                                    <h2 className="font-bold text-[#141115] group-hover:text-[#8B1E3F]">{c.title}</h2>
                                    <ArrowRight className="h-4 w-4 shrink-0 text-[#8B1E3F]" />
                                </Link>
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold">
                                    <div className="flex flex-wrap gap-1.5">
                                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF7F2] px-2.5 py-1 text-[#5B5258]">
                                            <Lock className="h-3 w-3 text-[#8B1E3F]" />
                                            {c.sharing_mode.replace('_', ' ')}
                                        </span>
                                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FAF7F2] px-2.5 py-1 text-[#5B5258]">
                                            <Users className="h-3 w-3" />
                                            {c.rooms_count} room(s) • {c.approved_count}
                                        </span>
                                        {c.pending_count > 0 && (
                                            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-900">
                                                {c.pending_count} pending
                                            </span>
                                        )}
                                    </div>
                                    {c.invite_url && !c.is_revoked && (
                                        <button
                                            type="button"
                                            onClick={() => void copyLink(c.id, c.invite_url!)}
                                            className="inline-flex items-center gap-1 rounded-full border border-[#DFD4C5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141115] hover:border-[#8B1E3F]"
                                        >
                                            {copiedId === c.id ? (
                                                <Check className="h-3 w-3 text-emerald-600" />
                                            ) : (
                                                <Copy className="h-3 w-3" />
                                            )}
                                            {copiedId === c.id ? 'Copied' : 'Copy Link'}
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </AppShell>
    );
}
