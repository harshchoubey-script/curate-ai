import { router, useForm, usePage } from '@inertiajs/react';
import { ShieldCheck, Trash2, History } from 'lucide-react';
import type { FormEvent } from 'react';
import AppShell from '@/components/AppShell';
import type { SharedPageProps } from '@/types/curate';

interface PrivacyProps {
    personalPhotoCount: number;
    activeCampaignCount: number;
    auditLogs: Array<{
        id: number;
        action: string;
        actor_type: string;
        subject_type: string | null;
        subject_id: string | null;
        created_at: string | null;
    }>;
}

export default function PrivacySettings({
    personalPhotoCount,
    activeCampaignCount,
    auditLogs,
}: PrivacyProps) {
    const { auth } = usePage<SharedPageProps>().props;
    const user = auth.user!;

    const form = useForm({
        default_retention_days: user.default_retention_days ?? 30,
        preferred_locale: user.preferred_locale,
        ai_consent_accepted: user.ai_consent_accepted,
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.patch('/settings/privacy');
    };

    return (
        <AppShell active="privacy">
            <div className="mb-6">
                <h1 className="font-[var(--font-display)] text-3xl font-bold text-[#141115]">
                    Privacy, Consent & Retention
                </h1>
                <p className="text-sm text-[#6B6168]">
                    Control how long personal photos are retained, manage AI consent, and inspect your privacy audit
                    trail.
                </p>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
                <form
                    onSubmit={submit}
                    className="space-y-5 rounded-3xl border border-[#E7DED1] bg-white p-6 shadow-xs lg:col-span-6"
                >
                    <div className="flex items-center gap-2 text-sm font-bold text-[#141115]">
                        <ShieldCheck className="h-5 w-5 text-emerald-700" />
                        Retention & Consent Controls
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-center">
                        <div className="rounded-2xl bg-[#FAF7F2] p-4">
                            <p className="text-2xl font-bold text-[#8B1E3F]">{personalPhotoCount}</p>
                            <p className="text-xs text-[#6B6168]">Stored Personal Photos</p>
                        </div>
                        <div className="rounded-2xl bg-[#FAF7F2] p-4">
                            <p className="text-2xl font-bold text-[#141115]">{activeCampaignCount}</p>
                            <p className="text-xs text-[#6B6168]">Active Share Links</p>
                        </div>
                    </div>

                    <div>
                        <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5B5258]">
                            Auto-Delete Personal Photos & Previews After (Days)
                        </label>
                        <select
                            value={form.data.default_retention_days ?? 30}
                            onChange={(e) => form.setData('default_retention_days', Number(e.target.value))}
                            className="w-full rounded-xl border border-[#DFD4C5] bg-white px-3.5 py-2.5 text-sm"
                        >
                            <option value={7}>7 days</option>
                            <option value={14}>14 days</option>
                            <option value={30}>30 days (Recommended)</option>
                            <option value={90}>90 days</option>
                        </select>
                    </div>

                    <label className="flex items-start gap-2.5 rounded-2xl border border-[#E7DED1] bg-[#FAF7F2] p-3.5 text-xs text-[#4F474C]">
                        <input
                            type="checkbox"
                            checked={form.data.ai_consent_accepted}
                            onChange={(e) => form.setData('ai_consent_accepted', e.target.checked)}
                            className="mt-0.5 rounded text-[#8B1E3F]"
                        />
                        <span>
                            Allow AI try-on generation, voice transcription (Hindi/English/Hinglish), and on-demand
                            opinion summarization.
                        </span>
                    </label>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                        <button
                            type="button"
                            onClick={() => {
                                if (window.confirm('Permanently delete all stored personal photos?')) {
                                    router.delete('/settings/privacy/photos');
                                }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete All Personal Photos
                        </button>
                        <button
                            type="submit"
                            disabled={form.processing}
                            className="rounded-full bg-[#8B1E3F] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#6B132E]"
                        >
                            Save Preferences
                        </button>
                    </div>
                </form>

                <div className="rounded-3xl border border-[#E7DED1] bg-white p-6 shadow-xs lg:col-span-6">
                    <div className="mb-4 flex items-center gap-2 text-sm font-bold text-[#141115]">
                        <History className="h-5 w-5 text-[#8B1E3F]" />
                        Recent Privacy Audit Trail
                    </div>
                    <div className="max-h-96 space-y-2 overflow-y-auto">
                        {auditLogs.length === 0 ? (
                            <p className="text-xs text-[#6B6168]">No privacy events recorded yet.</p>
                        ) : (
                            auditLogs.map((log) => (
                                <div
                                    key={log.id}
                                    className="flex items-center justify-between rounded-2xl border border-[#F1E8DB] bg-[#FAF7F2] px-3.5 py-2.5 text-xs"
                                >
                                    <div>
                                        <p className="font-bold text-[#141115]">{log.action.replace(/_/g, ' ')}</p>
                                        <p className="text-[11px] text-[#6B6168]">
                                            {log.subject_type} {log.subject_id ? `• ${log.subject_id.slice(0, 10)}…` : ''}
                                        </p>
                                    </div>
                                    <span className="text-[10px] text-[#7A7077]">
                                        {log.created_at ? new Date(log.created_at).toLocaleString() : ''}
                                    </span>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </AppShell>
    );
}
