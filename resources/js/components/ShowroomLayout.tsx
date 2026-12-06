import { Head, Link } from '@inertiajs/react';
import { Store } from 'lucide-react';
import type { CSSProperties, PropsWithChildren, ReactNode } from 'react';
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
    children,
}: {
    shop: ShopBrand;
    title: string;
    action?: ReactNode;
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
                    <a href={'/s/' + shop.slug} className="store-brand">
                        <span className="store-monogram">{shop.name.trim().charAt(0)}</span>
                        {shop.name}
                    </a>
                    {action ?? <a className="shop-link" href={'/s/' + shop.slug}>
                        <Store size={16} /> Catalogue
                    </a>}
                </div>
            </header>
            <main className="storefront-content">{children}</main>
            <footer className="storefront-footer flex flex-wrap items-center justify-between gap-2">
                <span>Try-on powered by Curate AI</span>
                <a href="/login" className="font-semibold text-[#8B1E3F] hover:underline">
                    Owner / Salesman Sign In
                </a>
            </footer>
        </div>
    );
}
