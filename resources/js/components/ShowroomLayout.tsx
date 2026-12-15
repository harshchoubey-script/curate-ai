import { Head, Link } from '@inertiajs/react';
import { Lock, Store } from 'lucide-react';
import type { CSSProperties, PropsWithChildren, ReactNode } from 'react';
import { KashiArchCrest, KashiZariDivider } from '@/components/KashiMotifs';
import { brandText, type ShopBrand, type ShopPage } from '@/lib/showroom';

export function Field({ title, children }: PropsWithChildren<{ title: string }>) {
    return (
        <label className="shop-field">
            <span>{title}</span>
            {children}
        </label>
    );
}

export function Errors({ errors }: { errors: Record<string, string | undefined> }) {
    const list = Object.values(errors).filter(Boolean);
    return list.length > 0 ? (
        <div role="alert" className="shop-error">
            {list.map((error, i) => (
                <p key={i}>{error}</p>
            ))}
        </div>
    ) : null;
}

export function Pages({ page }: { page: Pick<ShopPage<unknown>, 'prev_page_url' | 'next_page_url'> }) {
    if (!page.prev_page_url && !page.next_page_url) return null;
    return (
        <nav aria-label="Pagination" className="shop-actions shop-pagination">
            {page.prev_page_url && (
                <Link preserveState preserveScroll className="shop-secondary" href={page.prev_page_url}>
                    Previous
                </Link>
            )}
            {page.next_page_url && (
                <Link preserveState preserveScroll className="shop-secondary" href={page.next_page_url}>
                    Next
                </Link>
            )}
        </nav>
    );
}

export function StorefrontLayout({
    shop,
    title,
    action,
    hideDefaultNav = false,
    children,
}: {
    shop: ShopBrand;
    title: string;
    action?: ReactNode;
    hideDefaultNav?: boolean;
    children: ReactNode;
}) {
    const palette = {
        '--shop-accent': shop.brand_colour,
        '--shop-contrast': brandText(shop.brand_colour),
    } as CSSProperties;
    return (
        <div className="showroom storefront" style={palette}>
            <Head title={title + ' · ' + shop.name} />
            <header className="storefront-header">
                <div>
                    <a href={'/s/' + shop.slug} className="store-brand text-base sm:text-xl">
                        <span className="store-monogram h-9 w-9 shrink-0 shadow-sm">
                            <KashiArchCrest className="h-5 w-5" />
                        </span>
                        <span className="flex min-w-0 flex-col leading-tight">
                            <span className="truncate font-bold text-[#141716]">{shop.name}</span>
                            <span className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-[#7D6E5D]">
                                {shop.brand_tagline || 'Varanasi Craft · Smart Showroom'}
                            </span>
                        </span>
                    </a>
                    {action ??
                        (!hideDefaultNav ? (
                            <a className="nm-btn px-3 py-1.5 text-xs" href={'/s/' + shop.slug}>
                                <Store size={15} /> Showroom Home
                            </a>
                        ) : null)}
                </div>
            </header>
            <main className="storefront-content">{children}</main>
            <footer className="storefront-footer pb-24 sm:pb-8">
                <KashiZariDivider className="mb-4 h-3 w-full" />
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">Smart Showroom powered by Curate AI · Kashi Edition</span>
                    <span
                        className="nm-card-sm inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold text-emerald-800"
                        title="Your photos, try-on looks, chats and phone number are encrypted with AES-256 and never shown to floor staff."
                    >
                        <Lock size={11} /> AES-256 Encrypted · Private
                    </span>
                    <a href="/login" className="font-semibold hover:underline" style={{ color: shop.brand_colour }}>
                        Admin / Staff Login
                    </a>
                </div>
            </footer>
        </div>
    );
}
