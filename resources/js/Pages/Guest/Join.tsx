import { useForm } from '@inertiajs/react';
import { Sparkles, ShieldCheck, Maximize2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import ImageLightbox from '@/components/ImageLightbox';

interface JoinProps {
    token: string;
    campaign: {
        id: string;
        title: string;
        shopper_name: string;
        sharing_mode: string;
        require_approval: boolean;
        prefilled_name: string | null;
        looks: Array<{
            id: string;
            title: string;
            category: string;
            shop_name: string | null;
            price_inr: number | null;
            preview_url: string;
        }>;
    };
}

export default function GuestJoin({ token, campaign }: JoinProps) {
    const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
    const form = useForm({
        self_declared_name: campaign.prefilled_name || '',
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post(`/invite/${token}/join`);
    };

    return (
        <div className="min-h-screen bg-[#FAF7F2] px-4 py-8 text-[#141115]">
            <div className="mx-auto max-w-lg space-y-6">
                <div className="text-center">
                    <div className="mx-auto mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#8B1E3F] text-[#F7DF8D]">
                        <Sparkles className="h-5 w-5" />
                    </div>
                    <p className="text-xs font-bold tracking-widest text-[#8B1E3F] uppercase">CURATE AI INVITATION</p>
                    <h1 className="mt-1 font-[var(--font-display)] text-2xl font-bold">{campaign.title}</h1>
                    <p className="mt-1 text-sm text-[#6B6168]">
                        <strong>{campaign.shopper_name}</strong> invited you to share your honest opinion — no app
                        download needed.
                    </p>
                </div>

                {campaign.looks[0] && (
                    <div className="overflow-hidden rounded-3xl border border-[#E7DED1] bg-white shadow-sm">
                        <div
                            onClick={() => setLightboxIdx(0)}
                            className="relative cursor-zoom-in bg-[#161013]"
                        >
                            <img
                                src={campaign.looks[0].preview_url}
                                alt={campaign.looks[0].title}
                                className="max-h-[420px] w-full object-contain"
                            />
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setLightboxIdx(0);
                                }}
                                className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-black/70 px-3 py-1 text-xs font-semibold text-white"
                            >
                                <Maximize2 className="h-3.5 w-3.5" /> Full View & Zoom
                            </button>
                        </div>
                        <div className="p-4">
                            <p className="font-bold text-[#141115]">{campaign.looks[0].title}</p>
                            <p className="text-xs text-[#6B6168]">
                                {campaign.looks.length > 1
                                    ? `+ ${campaign.looks.length - 1} more look(s) inside`
                                    : campaign.looks[0].shop_name || 'AI Virtual Try-On Preview'}
                            </p>
                        </div>
                    </div>
                )}

                <form onSubmit={submit} className="space-y-4 rounded-3xl border border-[#E7DED1] bg-white p-6 shadow-xs">
                    <div>
                        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5B5258]">
                            Enter Your Name to Join
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. Sunita Sharma / Rahul"
                            value={form.data.self_declared_name}
                            onChange={(e) => form.setData('self_declared_name', e.target.value)}
                            className="w-full rounded-xl border border-[#DFD4C5] px-4 py-3 text-sm focus:border-[#8B1E3F] focus:outline-none"
                            required
                        />
                        {form.errors.self_declared_name && (
                            <p className="mt-1 text-xs text-red-600">{form.errors.self_declared_name}</p>
                        )}
                    </div>

                    <div className="flex items-start gap-2 rounded-2xl bg-[#FAF7F2] p-3 text-xs text-[#5B5258]">
                        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                        <span>
                            {campaign.require_approval
                                ? 'For privacy, the shopper approves guests and assigns your room before messages are shown.'
                                : 'Your browser session stays isolated to your assigned room. Voice notes & messages may be transcribed/summarized by AI for the shopper.'}
                        </span>
                    </div>

                    <button
                        type="submit"
                        disabled={form.processing}
                        className="w-full rounded-full bg-[#8B1E3F] py-3 text-sm font-bold text-white shadow-sm hover:bg-[#6B132E] disabled:opacity-50"
                    >
                        {form.processing ? 'Joining…' : 'Continue to Feedback Room'}
                    </button>
                </form>
            </div>

            <ImageLightbox
                items={campaign.looks.map((l) => ({
                    id: l.id,
                    title: l.title,
                    subtitle: l.shop_name,
                    generatedUrl: l.preview_url,
                }))}
                activeIndex={lightboxIdx}
                onClose={() => setLightboxIdx(null)}
                onChangeIndex={setLightboxIdx}
            />
        </div>
    );
}
