import { Link, useForm, usePage } from '@inertiajs/react';
import { Sparkles } from 'lucide-react';
import type { FormEvent } from 'react';
import AppShell from '@/components/AppShell';
import type { SharedPageProps } from '@/types/curate';

export default function Login({ forShops = false }: { forShops?: boolean }) {
    const { defaultShowroom } = usePage<SharedPageProps>().props;
    const showroomHref = defaultShowroom?.slug ? `/s/${defaultShowroom.slug}` : '/';
    const form = useForm({
        email: '',
        password: '',
        remember: true,
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        form.post('/login');
    };

    const fillDemo = (email = 'owner@curateai.in') => {
        form.setData({
            email,
            password: 'password',
            remember: true,
        });
    };

    return (
        <AppShell>
            <div className="mx-auto max-w-md rounded-3xl border border-[#E7DED1] bg-white p-8 shadow-sm">
                <div className="mb-6 text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#8B1E3F]/10 text-[#8B1E3F]">
                        <Sparkles className="h-6 w-6" />
                    </div>
                    <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#141115]">
                        {forShops ? 'Sign in to your showroom' : 'Showroom Team Sign In'}
                    </h1>
                    <p className="mt-1 text-sm text-[#6B6168]">
                        Sign in as Showroom Owner or Floor Salesman. Customers browse directly via OTP on the showroom page.
                    </p>
                </div>

                <div className="mb-5 rounded-2xl border border-[#E7DED1] bg-[#FAF7F2] p-3 text-xs text-[#4F474C]">
                    <p className="mb-2 font-semibold text-[#141115]">Quick Demo Staff Sign-In:</p>
                    <div className="flex flex-wrap gap-1.5">
                        <button
                            type="button"
                            onClick={() => fillDemo('owner@curateai.in')}
                            className="rounded-full bg-[#141115] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#2E262B]"
                        >
                            Shop Owner
                        </button>
                        <button
                            type="button"
                            onClick={() => fillDemo('salesman@curateai.in')}
                            className="rounded-full border border-[#DFD4C5] bg-white px-3 py-1 text-[11px] font-semibold text-[#141115] hover:border-[#8B1E3F]"
                        >
                            Salesman
                        </button>
                    </div>
                </div>

                <form onSubmit={submit} className="space-y-4">
                    <div>
                        <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5B5258]">
                            Email
                        </label>
                        <input
                            type="email"
                            value={form.data.email}
                            onChange={(e) => form.setData('email', e.target.value)}
                            className="w-full rounded-xl border border-[#DFD4C5] px-3.5 py-2.5 text-sm focus:border-[#8B1E3F] focus:outline-none"
                            required
                        />
                        {form.errors.email && <p className="mt-1 text-xs text-red-600">{form.errors.email}</p>}
                    </div>

                    <div>
                        <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5B5258]">
                            Password
                        </label>
                        <input
                            type="password"
                            value={form.data.password}
                            onChange={(e) => form.setData('password', e.target.value)}
                            className="w-full rounded-xl border border-[#DFD4C5] px-3.5 py-2.5 text-sm focus:border-[#8B1E3F] focus:outline-none"
                            required
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={form.processing}
                        className="w-full rounded-full bg-[#8B1E3F] py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#6B132E] disabled:opacity-50"
                    >
                        {form.processing ? 'Signing in…' : 'Sign In'}
                    </button>
                </form>

                <p className="mt-5 text-center text-xs text-[#6B6168]">
                    Browsing as a customer?{' '}
                    <a href={showroomHref} className="font-semibold text-[#8B1E3F] hover:underline">
                        Enter Showroom Catalogue →
                    </a>
                </p>
            </div>
        </AppShell>
    );
}
