import { router, usePage } from '@inertiajs/react';
import { Clock, ShieldCheck } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslations } from '@/i18n/translations';
import type { ParticipantGuestView, SharedPageProps } from '@/types/curate';

interface WaitingProps {
    campaign: {
        id: string;
        title: string;
        shopper_name: string;
    };
    participant: ParticipantGuestView;
}

export default function GuestWaiting({ campaign, participant }: WaitingProps) {
    const { locale } = usePage<SharedPageProps>().props;
    const t = useTranslations(locale);

    useEffect(() => {
        const timer = window.setInterval(async () => {
            try {
                const res = await fetch(`/g/${campaign.id}/poll`, { credentials: 'same-origin' });
                if (res.ok) {
                    const data = await res.json();
                    if (data.status === 'approved') {
                        router.reload();
                    }
                }
            } catch {
                // Retry on next interval
            }
        }, 3000);

        return () => window.clearInterval(timer);
    }, [campaign.id]);

    return (
        <div className="flex min-h-screen items-center justify-center bg-[#FAF7F2] px-4">
            <div className="max-w-md rounded-3xl border border-[#E7DED1] bg-white p-8 text-center shadow-sm">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-800 animate-pulse">
                    <Clock className="h-7 w-7" />
                </div>
                <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#141115]">
                    {t('pendingApprovalTitle')}
                </h1>
                <p className="mt-2 text-sm text-[#6B6168]">
                    Hi <strong>{participant.name}</strong> — {t('pendingApprovalBody')}
                </p>
                <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-[#FAF7F2] px-4 py-2 text-xs font-semibold text-[#5B5258]">
                    <ShieldCheck className="h-4 w-4 text-emerald-700" />
                    {campaign.title} • {campaign.shopper_name}
                </div>
                <p className="mt-4 text-[11px] text-[#8A8087]">This screen refreshes automatically once approved.</p>
            </div>
        </div>
    );
}
