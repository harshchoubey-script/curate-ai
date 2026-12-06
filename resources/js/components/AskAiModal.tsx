import { router } from '@inertiajs/react';
import { Sparkles, Wand2, MessageCircleHeart, X, Send } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { LookItem } from '@/types/curate';

interface AskAiModalProps {
    look: LookItem | null;
    onClose: () => void;
}

function getXsrfToken(): string {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/);
    return match ? decodeURIComponent(match[1]) : '';
}

export default function AskAiModal({ look, onClose }: AskAiModalProps) {
    const [tab, setTab] = useState<'stylist' | 'restyle'>('stylist');
    const [question, setQuestion] = useState('');
    const [answer, setAnswer] = useState<string | null>(null);
    const [asking, setAsking] = useState(false);

    const [instruction, setInstruction] = useState('');
    const [refining, setRefining] = useState(false);

    if (!look) return null;

    const askStylist = async (q: string) => {
        const clean = q.trim();
        if (!clean) return;
        setQuestion(clean);
        setAsking(true);
        try {
            const res = await fetch(`/looks/${look.id}/ask-stylist`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': getXsrfToken(),
                },
                body: JSON.stringify({ question: clean }),
            });
            if (res.ok) {
                const data = await res.json();
                setAnswer(data.answer);
            }
        } finally {
            setAsking(false);
        }
    };

    const submitRestyle = (e: FormEvent) => {
        e.preventDefault();
        if (!instruction.trim()) return;
        setRefining(true);
        router.post(
            `/looks/${look.id}/refine`,
            { instruction: instruction.trim() },
            {
                onSuccess: () => {
                    setInstruction('');
                    onClose();
                },
                onFinish: () => setRefining(false),
            },
        );
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
            <div className="w-full max-w-lg rounded-3xl border border-[#E7DED1] bg-[#FAF7F2] p-6 shadow-2xl">
                <div className="mb-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <img
                            src={look.generated_image_url || look.product_image_url}
                            alt={look.title}
                            className="h-12 w-12 rounded-xl bg-[#161013] object-contain"
                        />
                        <div>
                            <h2 className="font-[var(--font-display)] text-lg font-bold text-[#141115]">
                                Ask Curate AI Stylist
                            </h2>
                            <p className="text-xs text-[#6B6168]">{look.title}</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-full p-2 text-[#6B6168] hover:bg-white"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl border border-[#E7DED1] bg-white p-1.5">
                    <button
                        type="button"
                        onClick={() => setTab('stylist')}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                            tab === 'stylist' ? 'bg-[#8B1E3F] text-white' : 'text-[#5B5258]'
                        }`}
                    >
                        <MessageCircleHeart className="h-3.5 w-3.5" /> What Goes With This?
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('restyle')}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                            tab === 'restyle' ? 'bg-[#8B1E3F] text-white' : 'text-[#5B5258]'
                        }`}
                    >
                        <Wand2 className="h-3.5 w-3.5" /> Edit / Restyle Image
                    </button>
                </div>

                {tab === 'stylist' ? (
                    <div className="space-y-3">
                        <div className="flex flex-wrap gap-1.5">
                            {['What goes with this?', 'Best jewellery & shoes?', 'Would jeans match this?'].map((q) => (
                                <button
                                    key={q}
                                    type="button"
                                    onClick={() => askStylist(q)}
                                    className="rounded-full border border-[#DFD4C5] bg-white px-3 py-1 text-[11px] font-semibold text-[#3C343A] hover:border-[#8B1E3F] hover:text-[#8B1E3F]"
                                >
                                    {q}
                                </button>
                            ))}
                        </div>

                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                askStylist(question);
                            }}
                            className="flex gap-2"
                        >
                            <input
                                type="text"
                                maxLength={140}
                                placeholder="Ask a short styling question..."
                                value={question}
                                onChange={(e) => setQuestion(e.target.value)}
                                className="flex-1 rounded-xl border border-[#DFD4C5] bg-white px-3.5 py-2 text-sm focus:border-[#8B1E3F] focus:outline-none"
                            />
                            <button
                                type="submit"
                                disabled={asking || !question.trim()}
                                className="inline-flex items-center gap-1 rounded-xl bg-[#8B1E3F] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                            >
                                <Send className="h-3.5 w-3.5" />
                                {asking ? '…' : 'Ask'}
                            </button>
                        </form>

                        {answer && (
                            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-sm font-medium text-emerald-950">
                                <div className="mb-1 flex items-center gap-1 text-[11px] font-bold uppercase text-emerald-800">
                                    <Sparkles className="h-3.5 w-3.5" /> Styling Suggestion
                                </div>
                                <p>{answer}</p>
                            </div>
                        )}
                    </div>
                ) : (
                    <form onSubmit={submitRestyle} className="space-y-3">
                        <p className="text-xs text-[#6B6168]">
                            Describe a change to generate a new variation in MyTray (uses 1 try-on credit).
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                            {[
                                'Show this look with dark blue jeans',
                                'Pair with gold heels and clutch',
                                'Try a richer maroon shade',
                            ].map((preset) => (
                                <button
                                    key={preset}
                                    type="button"
                                    onClick={() => setInstruction(preset)}
                                    className="rounded-full border border-[#DFD4C5] bg-white px-3 py-1 text-[11px] font-semibold text-[#3C343A] hover:border-[#8B1E3F]"
                                >
                                    {preset}
                                </button>
                            ))}
                        </div>
                        <input
                            type="text"
                            maxLength={180}
                            placeholder="e.g. show me this look with blue jeans"
                            value={instruction}
                            onChange={(e) => setInstruction(e.target.value)}
                            className="w-full rounded-xl border border-[#DFD4C5] bg-white px-3.5 py-2.5 text-sm focus:border-[#8B1E3F] focus:outline-none"
                            required
                        />
                        <div className="flex justify-end gap-2 pt-1">
                            <button
                                type="button"
                                onClick={onClose}
                                className="rounded-full border border-[#DFD4C5] bg-white px-4 py-2 text-xs font-semibold text-[#4F474C]"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={refining || !instruction.trim()}
                                className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F] px-5 py-2 text-xs font-bold text-white hover:bg-[#6B132E] disabled:opacity-50"
                            >
                                <Wand2 className="h-3.5 w-3.5" />
                                {refining ? 'Queueing…' : 'Generate Variation'}
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </div>
    );
}
