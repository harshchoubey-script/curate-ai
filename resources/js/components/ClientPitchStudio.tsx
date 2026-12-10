import { Briefcase, Lock, Palette, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { shopRequest, type ShopFeatureFlags } from '@/lib/showroom';

export interface IndustryPresetOption {
    key: string;
    label: string;
    tagline: string;
    brand_colour: string;
}

interface BrandingResponse {
    saved: boolean;
    name: string;
    brand_colour: string;
    brand_tagline: string | null;
    resolved_tagline: string;
    whatsapp_number: string | null;
    industry_preset: string;
    feature_flags: ShopFeatureFlags;
}

interface ClientPitchStudioProps {
    shopSlug: string;
    storefrontUrl: string;
    initialName: string;
    initialColour: string;
    initialTagline: string | null;
    initialWhatsapp: string | null;
    initialPreset: string;
    presets: IndustryPresetOption[];
    onFlagsChanged?: (flags: ShopFeatureFlags) => void;
}

const SECURITY_ITEMS = [
    'AES-256-GCM encryption for selfies, try-on results, garment photos & voice notes',
    'Encrypted chats, transcripts, AI summaries & customer phone numbers',
    'Encrypted sessions, OWASP security headers & brute-force rate limiting',
    'Zero-PII staff firewall — salesmen see only CUST-XXXX codes',
];

export default function ClientPitchStudio({
    shopSlug,
    storefrontUrl,
    initialName,
    initialColour,
    initialTagline,
    initialWhatsapp,
    initialPreset,
    presets,
    onFlagsChanged,
}: ClientPitchStudioProps) {
    const [name, setName] = useState(initialName);
    const [colour, setColour] = useState(initialColour || '#8B1E3F');
    const [tagline, setTagline] = useState(initialTagline ?? '');
    const [whatsapp, setWhatsapp] = useState(initialWhatsapp ?? '');
    const [preset, setPreset] = useState(initialPreset || 'ethnic_bridal');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    const activePreset = presets.find((p) => p.key === preset);

    const save = async (payload: Record<string, unknown>) => {
        setBusy(true);
        setError('');
        setMessage('');
        try {
            const res = await shopRequest<BrandingResponse>(`/shops/${shopSlug}/admin/branding`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            setName(res.name);
            setColour(res.brand_colour);
            setTagline(res.brand_tagline ?? '');
            setWhatsapp(res.whatsapp_number ?? '');
            setPreset(res.industry_preset);
            onFlagsChanged?.(res.feature_flags);
            setMessage('Showroom rebranded live for this client.');
        } catch (ex) {
            setError((ex as Error).message);
        } finally {
            setBusy(false);
        }
    };

    const applyPreset = (option: IndustryPresetOption) => {
        setPreset(option.key);
        setColour(option.brand_colour);
        void save({ industry_preset: option.key, apply_preset_defaults: true, brand_colour: option.brand_colour });
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        void save({
            name: name.trim(),
            brand_colour: colour,
            brand_tagline: tagline.trim() || null,
            whatsapp_number: whatsapp.trim() || null,
            industry_preset: preset,
        });
    };

    return (
        <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
            <section className="nm-card space-y-4 p-5">
                <div>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#1F3A5F]/10 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#1F3A5F]">
                        <Briefcase className="h-3 w-3" /> Client Pitch Mode
                    </span>
                    <h2 className="mt-1 text-base font-bold text-[#141115]">White-Label Branding Studio</h2>
                    <p className="text-xs text-[#6B6168]">
                        Rebrand the whole showroom for any prospective client in one tap — name, colour, tagline and
                        modules update for customers instantly.
                    </p>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {presets.map((option) => {
                        const selected = option.key === preset;
                        return (
                            <button
                                key={option.key}
                                type="button"
                                disabled={busy}
                                onClick={() => applyPreset(option)}
                                className={`nm-card-sm flex flex-col items-start gap-1.5 p-3 text-left transition active:scale-[0.98] ${
                                    selected ? 'ring-2 ring-offset-1' : ''
                                }`}
                                style={selected ? { ['--tw-ring-color' as string]: option.brand_colour } : undefined}
                            >
                                <span className="h-4 w-4 rounded-full shadow-sm" style={{ background: option.brand_colour }} />
                                <span className="text-[11px] font-bold leading-tight text-[#141115]">{option.label}</span>
                            </button>
                        );
                    })}
                </div>

                <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
                    <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5B5258]">
                        Client store name
                        <input
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            maxLength={120}
                            required
                            className="nm-inset mt-1 w-full rounded-xl px-3 py-2 text-sm normal-case tracking-normal text-[#141115] focus:outline-none"
                        />
                    </label>
                    <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5B5258]">
                        WhatsApp number
                        <input
                            value={whatsapp}
                            onChange={(e) => setWhatsapp(e.target.value)}
                            placeholder="919876543210"
                            inputMode="tel"
                            className="nm-inset mt-1 w-full rounded-xl px-3 py-2 text-sm normal-case tracking-normal text-[#141115] focus:outline-none"
                        />
                    </label>
                    <label className="text-[11px] font-semibold uppercase tracking-wide text-[#5B5258] sm:col-span-2">
                        Tagline
                        <input
                            value={tagline}
                            onChange={(e) => setTagline(e.target.value)}
                            maxLength={180}
                            placeholder={activePreset?.tagline ?? 'Your showroom tagline'}
                            className="nm-inset mt-1 w-full rounded-xl px-3 py-2 text-sm normal-case tracking-normal text-[#141115] focus:outline-none"
                        />
                    </label>
                    <label className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wide text-[#5B5258]">
                        <Palette className="h-4 w-4" /> Brand colour
                        <input
                            type="color"
                            value={colour}
                            onChange={(e) => setColour(e.target.value)}
                            className="h-9 w-14 cursor-pointer rounded-lg border-0 bg-transparent"
                        />
                        <span className="font-mono normal-case text-[#141115]">{colour}</span>
                    </label>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                        <a
                            href="/shops?manage=1"
                            className="rounded-full border border-[#DFD4C5] bg-[#FAF7F2] px-3.5 py-2 text-xs font-semibold text-[#141115]"
                        >
                            + Client Showrooms
                        </a>
                        <a
                            href={storefrontUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-full border border-[#DFD4C5] bg-white px-4 py-2 text-xs font-semibold text-[#141115]"
                        >
                            Preview storefront
                        </a>
                        <button
                            type="submit"
                            disabled={busy}
                            className="rounded-full px-5 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-50"
                            style={{ background: colour }}
                        >
                            {busy ? 'Saving…' : 'Apply branding'}
                        </button>
                    </div>
                </form>

                {message && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">✓ {message}</p>}
                {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{error}</p>}
            </section>

            <section className="nm-card space-y-3 p-5">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-900">
                    <ShieldCheck className="h-3 w-3" /> Enterprise Security
                </span>
                <h2 className="text-base font-bold text-[#141115]">Privacy &amp; Encryption Status</h2>
                <ul className="space-y-2">
                    {SECURITY_ITEMS.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-xs text-[#4F474C]">
                            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                            <span>{item}</span>
                        </li>
                    ))}
                </ul>
            </section>
        </div>
    );
}
