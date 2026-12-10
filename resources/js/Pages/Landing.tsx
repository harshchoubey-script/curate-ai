import { Link, usePage } from '@inertiajs/react';
import { ArrowRight, QrCode, Sparkles, Store, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import AppShell from '@/components/AppShell';
import type { SharedPageProps } from '@/types/curate';

interface LandingProps {
    isAuthenticated: boolean;
}

export default function Landing({ isAuthenticated }: LandingProps) {
    const { auth, defaultShowroom } = usePage<SharedPageProps>().props;
    const showroomHref = defaultShowroom?.slug ? `/s/${defaultShowroom.slug}` : '/login';
    const [shopSlug, setShopSlug] = useState('');

    const portalRole = auth.user?.portal_role ?? 'customer';
    const userShopSlug = auth.user?.shop_slug;
    const workspaceHref = !isAuthenticated
        ? '/login'
        : portalRole === 'shop_owner' && userShopSlug
          ? `/shops/${userShopSlug}/owner`
          : portalRole === 'salesman' && userShopSlug
            ? `/shops/${userShopSlug}/floor`
            : showroomHref;

    const workspaceLabel = !isAuthenticated
        ? 'Sign In (Owner / Salesman)'
        : portalRole === 'shop_owner'
          ? 'Open Owner Dashboard'
          : portalRole === 'salesman'
            ? 'Open Salesman Desk'
            : 'Enter Showroom';

    const handleOpenSlug = (e: FormEvent) => {
        e.preventDefault();
        const cleaned = shopSlug.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
        if (!cleaned) return;
        window.location.assign(`/s/${encodeURIComponent(cleaned)}`);
    };

    return (
        <AppShell>
            <div className="mx-auto max-w-4xl py-6 sm:py-12">
                <div className="mb-8 text-center">
                    <h1 className="font-[var(--font-display)] text-3xl font-bold tracking-tight text-[#141115] sm:text-4xl">
                        Choose how you want to start
                    </h1>
                    <p className="mt-2 text-sm text-[#6B6168]">
                        Browse the live showroom collection as a customer, or sign in to your studio or staff desk.
                    </p>
                </div>

                <div className="grid gap-6 md:grid-cols-2">
                    {/* Option 1: Customer Showroom Experience */}
                    <section className="flex flex-col justify-between rounded-3xl border border-[#E7DED1] bg-white p-7 shadow-sm">
                        <div className="space-y-4">
                            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#8B1E3F] text-[#F7DF8D]">
                                <QrCode className="h-6 w-6" />
                            </div>
                            <div>
                                <p className="text-xs font-bold uppercase tracking-wider text-[#8B1E3F]">
                                    For Shoppers
                                </p>
                                <h2 className="mt-1 font-[var(--font-display)] text-2xl font-bold text-[#141115]">
                                    In-Store Showroom
                                </h2>
                                <p className="mt-2 text-sm leading-relaxed text-[#6B6168]">
                                    Enter with your mobile OTP, filter by budget &amp; colour, add items to cart, chat
                                    with floor staff, and preview outfits with zoom.
                                </p>
                            </div>
                        </div>

                        <div className="mt-6 space-y-3">
                            <a
                                href={showroomHref}
                                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#8B1E3F] px-6 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#6B132E]"
                            >
                                <Store className="h-4 w-4" />
                                Enter {defaultShowroom?.name ?? 'Demo Showroom'}
                                <ArrowRight className="h-4 w-4" />
                            </a>

                            <form onSubmit={handleOpenSlug} className="flex gap-2">
                                <input
                                    type="text"
                                    value={shopSlug}
                                    onChange={(e) => setShopSlug(e.target.value)}
                                    placeholder="Other showroom code (e.g. your-boutique)"
                                    className="w-full rounded-full border border-[#DFD4C5] bg-[#FAF7F2] px-4 py-2 text-xs text-[#141115] focus:border-[#8B1E3F] focus:outline-none"
                                />
                                <button
                                    type="submit"
                                    disabled={!shopSlug.trim()}
                                    className="shrink-0 rounded-full border border-[#DFD4C5] bg-white px-4 py-2 text-xs font-semibold text-[#141115] hover:border-[#8B1E3F] disabled:opacity-40"
                                >
                                    Go
                                </button>
                            </form>
                        </div>
                    </section>

                    {/* Option 2: Showroom Team Portal */}
                    <section className="flex flex-col justify-between rounded-3xl border border-[#E7DED1] bg-white p-7 shadow-sm">
                        <div className="space-y-4">
                            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#141115] text-[#F7DF8D]">
                                <Sparkles className="h-6 w-6" />
                            </div>
                            <div>
                                <p className="text-xs font-bold uppercase tracking-wider text-[#6F5010]">
                                    Showroom Team
                                </p>
                                <h2 className="mt-1 font-[var(--font-display)] text-2xl font-bold text-[#141115]">
                                    Owner &amp; Salesman Portal
                                </h2>
                                <p className="mt-2 text-sm leading-relaxed text-[#6B6168]">
                                    Showroom Owners manage inventory, POS sync &amp; analytics. Salesmen look up Customer
                                    IDs, approve item photos &amp; manage live floor chats.
                                </p>
                            </div>
                        </div>

                        <div className="mt-6 space-y-2.5">
                            <Link
                                href={workspaceHref}
                                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#141115] px-6 py-3 text-sm font-bold text-white shadow-xs transition hover:bg-[#2B2429]"
                            >
                                <Users className="h-4 w-4" />
                                {workspaceLabel}
                                <ArrowRight className="h-4 w-4" />
                            </Link>

                            {!isAuthenticated && (
                                <Link
                                    href="/register"
                                    className="inline-flex w-full items-center justify-center rounded-full border border-[#DFD4C5] bg-[#FAF7F2] px-6 py-2.5 text-xs font-semibold text-[#4F474C] hover:border-[#8B1E3F] hover:text-[#141115]"
                                >
                                    Open a New Showroom Account
                                </Link>
                            )}
                        </div>
                    </section>
                </div>
            </div>
        </AppShell>
    );
}
