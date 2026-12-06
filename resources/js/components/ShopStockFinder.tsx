import { useState } from 'react';
import { Link } from '@inertiajs/react';
import { Field } from '@/components/ShowroomLayout';
import { rupees, shopRequest, type StockItem } from '@/lib/showroom';

export default function ShopStockFinder({ slug, reference }: { slug: string; reference?: StockItem }) {
    const [q, setQ] = useState('');
    const [matches, setMatches] = useState<StockItem[] | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const base = '/shops/' + slug;
    return (
        <section className="shop-panel shop-stack">
            <h2>Find similar stock</h2>
            <form
                className="shop-form"
                onSubmit={async (e) => {
                    e.preventDefault();
                    setBusy(true);
                    setError('');
                    const params = new URLSearchParams({ q });
                    if (reference) params.set('reference', reference.code);
                    try {
                        setMatches(
                            (await shopRequest<{ matches: StockItem[] }>(base + '/stock-search?' + params))
                                .matches,
                        );
                    } catch (ex) {
                        setError((ex as Error).message);
                    } finally {
                        setBusy(false);
                    }
                }}
            >
                <Field
                    title={
                        reference
                            ? 'Find alternatives to ' + reference.code
                            : 'Describe what the shopper wants'
                    }
                >
                    <input
                        value={q}
                        maxLength={240}
                        required={!reference}
                        placeholder="Darker green with a zari border under ₹8,000"
                        onChange={(e) => setQ(e.target.value)}
                    />
                </Field>
                <div>
                    <button disabled={busy} className="shop-secondary">
                        {busy ? 'Searching…' : 'Find available pieces'}
                    </button>
                </div>
            </form>
            {error && (
                <p role="alert" className="shop-error">
                    {error}
                </p>
            )}
            {matches && (
                <div aria-live="polite">
                    {matches.length === 0 && (
                        <p className="shop-muted">
                            No in-stock matches. Try a different colour, detail, or budget.
                        </p>
                    )}
                    {matches.map((item) => (
                        <Link
                            key={item.code}
                            className="shop-list-row"
                            href={base + '/products/' + item.code}
                        >
                            <span className="shop-product-link">
                                <img className="shop-thumb" src={item.photo_url} alt="" />
                                <span>
                                    <strong>{item.name}</strong>
                                    <small>
                                        {item.code} · {item.rack ? 'Rack ' + item.rack : 'No rack assigned'}
                                    </small>
                                </span>
                            </span>
                            <span>{rupees(item.price_inr)}</span>
                        </Link>
                    ))}
                </div>
            )}
        </section>
    );
}
