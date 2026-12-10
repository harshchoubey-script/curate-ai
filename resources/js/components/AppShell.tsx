import { Link, router, usePage } from '@inertiajs/react';
import { Sparkles, LogOut, Globe, Store, BarChart3, Users } from 'lucide-react';
import type { PropsWithChildren } from 'react';
import type { Locale, SharedPageProps } from '@/types/curate';
import { useTranslations } from '@/i18n/translations';

interface AppShellProps extends PropsWithChildren {
    active?: 'studio' | 'mytray' | 'shares' | 'privacy' | 'shops' | 'owner' | 'floor';
}

export default function AppShell({ active, children }: AppShellProps) {
    const { auth, locale, flash, defaultShowroom } = usePage<SharedPageProps>().props;
    const showroomHref = defaultShowroom?.slug ? `/s/${defaultShowroom.slug}` : '/';
    const t = useTranslations(locale);

    const switchLocale = (next: Locale) => {
        router.post('/locale', { locale: next }, { preserveScroll: true });
    };

    const portalRole = auth.user?.portal_role ?? 'customer';
    const shopSlug = auth.user?.shop_slug;

    const navItems =
        portalRole === 'shop_owner' && shopSlug
            ? [
                  { key: 'owner' as const, label: 'Owner Dashboard', href: `/shops/${shopSlug}/owner`, icon: BarChart3 },
                  { key: 'shops' as const, label: 'Inventory & POS', href: `/shops/${shopSlug}`, icon: Store },
                  { key: 'floor' as const, label: 'Salesman Desk', href: `/shops/${shopSlug}/floor`, icon: Users },
                  { key: 'studio' as const, label: 'All Clients', href: '/shops?manage=1', icon: Sparkles },
              ]
            : portalRole === 'salesman' && shopSlug
              ? [{ key: 'floor' as const, label: 'Salesman Floor Desk', href: `/shops/${shopSlug}/floor`, icon: Users }]
              : [{ key: 'shops' as const, label: 'Showroom', href: showroomHref, icon: Store }];

    const brandHome = !auth.user
        ? showroomHref
        : portalRole === 'shop_owner' && shopSlug
          ? `/shops/${shopSlug}/owner`
          : portalRole === 'salesman' && shopSlug
            ? `/shops/${shopSlug}/floor`
            : showroomHref;

    return (
        <div className="min-h-screen bg-[#F1ECE3] text-[#141115] pb-20 md:pb-8">
            <header className="sticky top-0 z-40 border-b border-white/80 bg-[#F5F0E8]/92 shadow-2xs backdrop-blur-md">
                <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
                    <Link href={brandHome} className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#8B1E3F] to-[#5B1028] text-[#F7DF8D] shadow-sm">
                            <Sparkles className="h-5 w-5" />
                        </div>
                        <div>
                            <span className="font-[var(--font-display)] text-lg font-bold tracking-tight text-[#141115]">
                                CURATE <span className="text-[#8B1E3F]">AI</span>
                            </span>
                            <p className="hidden text-[11px] font-medium text-[#6B6168] sm:block">
                                {auth.user?.shop_name ? auth.user.shop_name : t('brandTagline')}
                            </p>
                        </div>
                    </Link>

                    {auth.user && (
                        <nav className="hidden items-center gap-1 rounded-full border border-[#E7DED1] bg-white/80 p-1 md:flex">
                            {navItems.map((item) => {
                                const Icon = item.icon;
                                const isActive = active === item.key;
                                return (
                                    <Link
                                        key={item.key}
                                        href={item.href}
                                        className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                                            isActive
                                                ? 'bg-[#8B1E3F] text-white shadow-sm'
                                                : 'text-[#4F474C] hover:bg-[#F3ECE2]'
                                        }`}
                                    >
                                        <Icon className="h-4 w-4" />
                                        {item.label}
                                    </Link>
                                );
                            })}
                        </nav>
                    )}

                    <div className="flex items-center gap-2.5">
                        <button
                            type="button"
                            onClick={() => switchLocale(locale === 'en' ? 'hi' : 'en')}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD4C5] bg-white px-3 py-1.5 text-xs font-semibold text-[#3C343A] transition hover:border-[#8B1E3F]/40"
                        >
                            <Globe className="h-3.5 w-3.5 text-[#8B1E3F]" />
                            {locale === 'en' ? 'हिंदी' : 'EN'}
                        </button>

                        {auth.user ? (
                            <>
                                <button
                                    type="button"
                                    onClick={() => router.post('/logout')}
                                    className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD4C5] bg-white px-3 py-1.5 text-xs font-semibold text-[#4F474C] transition hover:border-red-300 hover:text-red-700"
                                >
                                    <LogOut className="h-3.5 w-3.5" />
                                    <span className="hidden sm:inline">{t('signOut')}</span>
                                </button>
                            </>
                        ) : (
                            <div className="flex items-center gap-2">
                                <Link
                                    href="/login"
                                    className="rounded-full px-3.5 py-1.5 text-sm font-semibold text-[#4F474C] hover:text-[#141115]"
                                >
                                    {t('signIn')}
                                </Link>
                                <Link
                                    href="/register"
                                    className="rounded-full bg-[#8B1E3F] px-4 py-1.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#6B132E]"
                                >
                                    {t('getStarted')}
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            </header>

            {(flash.success || flash.error) && (
                <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6">
                    {flash.success && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
                            {flash.success}
                        </div>
                    )}
                    {flash.error && (
                        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900">
                            {flash.error}
                        </div>
                    )}
                </div>
            )}

            <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>

            {auth.user && (
                <nav
                    className={`fixed inset-x-0 bottom-0 z-40 grid border-t border-[#E7DED1] bg-white/95 backdrop-blur-md md:hidden ${
                        navItems.length === 1
                            ? 'grid-cols-1'
                            : navItems.length === 3
                              ? 'grid-cols-3'
                              : 'grid-cols-4'
                    }`}
                >
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = active === item.key;
                        return (
                            <Link
                                key={item.key}
                                href={item.href}
                                className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold ${
                                    isActive ? 'text-[#8B1E3F]' : 'text-[#6B6168]'
                                }`}
                            >
                                <Icon className="h-5 w-5" />
                                {item.label}
                            </Link>
                        );
                    })}
                </nav>
            )}
        </div>
    );
}
