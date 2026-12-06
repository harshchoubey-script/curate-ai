import { Link, useForm } from '@inertiajs/react';
import { ShieldCheck } from 'lucide-react';
import type { FormEvent } from 'react';
import AppShell from '@/components/AppShell';

export default function Register({ forShops = false }: { forShops?: boolean }) {
    const form = useForm({
        name: '',
        email: '',
        password: '',
        password_confirmation: '',
        preferred_locale: 'en' as 'en' | 'hi',
        ai_consent_accepted: true,
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post('/register');
    };

    return (
        <AppShell>
            <div className="mx-auto max-w-md rounded-3xl border border-[#E7DED1] bg-white p-8 shadow-sm">
                <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#141115]">
                    {forShops ? 'Create your showroom account' : 'Create Your Curate AI Account'}
                </h1>
                <p className="mt-1 text-sm text-[#6B6168]">
                    {forShops ? 'Use this account to set up your shop and manage your team.' : 'Includes 25 free virtual try-on credits and full MyTray sharing.'}
                </p>

                <form onSubmit={submit} className="mt-6 space-y-4">
                    <div>
                        <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5B5258]">
                            Full Name
                        </label>
                        <input
                            type="text"
                            value={form.data.name}
                            onChange={(e) => form.setData('name', e.target.value)}
                            className="w-full rounded-xl border border-[#DFD4C5] px-3.5 py-2.5 text-sm"
                            required
                        />
                        {form.errors.name && <p className="mt-1 text-xs text-red-600">{form.errors.name}</p>}
                    </div>

                    <div>
                        <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5B5258]">
                            Email
                        </label>
                        <input
                            type="email"
                            value={form.data.email}
                            onChange={(e) => form.setData('email', e.target.value)}
                            className="w-full rounded-xl border border-[#DFD4C5] px-3.5 py-2.5 text-sm"
                            required
                        />
                        {form.errors.email && <p className="mt-1 text-xs text-red-600">{form.errors.email}</p>}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5B5258]">
                                Password
                            </label>
                            <input
                                type="password"
                                value={form.data.password}
                                onChange={(e) => form.setData('password', e.target.value)}
                                className="w-full rounded-xl border border-[#DFD4C5] px-3.5 py-2.5 text-sm"
                                required
                            />
                        </div>
                        <div>
                            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5B5258]">
                                Confirm
                            </label>
                            <input
                                type="password"
                                value={form.data.password_confirmation}
                                onChange={(e) => form.setData('password_confirmation', e.target.value)}
                                className="w-full rounded-xl border border-[#DFD4C5] px-3.5 py-2.5 text-sm"
                                required
                            />
                        </div>
                    </div>
                    {form.errors.password && <p className="text-xs text-red-600">{form.errors.password}</p>}

                    <div>
                        <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5B5258]">
                            Preferred Language
                        </label>
                        <select
                            value={form.data.preferred_locale}
                            onChange={(e) => form.setData('preferred_locale', e.target.value as 'en' | 'hi')}
                            className="w-full rounded-xl border border-[#DFD4C5] bg-white px-3.5 py-2.5 text-sm"
                        >
                            <option value="en">English</option>
                            <option value="hi">हिंदी (Hindi)</option>
                        </select>
                    </div>

                    <label className="flex items-start gap-2.5 rounded-2xl border border-[#E7DED1] bg-[#FAF7F2] p-3 text-xs text-[#4F474C]">
                        <input
                            type="checkbox"
                            checked={form.data.ai_consent_accepted}
                            onChange={(e) => form.setData('ai_consent_accepted', e.target.checked)}
                            className="mt-0.5 rounded border-[#DFD4C5] text-[#8B1E3F]"
                            required
                        />
                        <span>
                            <ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-emerald-700" />
                            I consent to AI image generation and voice/opinion summarization for my private rooms. I
                            understand AI previews are illustrative only.
                        </span>
                    </label>
                    {form.errors.ai_consent_accepted && (
                        <p className="text-xs text-red-600">{form.errors.ai_consent_accepted}</p>
                    )}

                    <button
                        type="submit"
                        disabled={form.processing}
                        className="w-full rounded-full bg-[#8B1E3F] py-3 text-sm font-bold text-white shadow-sm hover:bg-[#6B132E] disabled:opacity-50"
                    >
                        {form.processing ? 'Creating Account…' : 'Create Account'}
                    </button>
                </form>

                <p className="mt-5 text-center text-xs text-[#6B6168]">
                    Already registered?{' '}
                    <Link href="/login" className="font-semibold text-[#8B1E3F] hover:underline">
                        Sign in
                    </Link>
                </p>
            </div>
        </AppShell>
    );
}
