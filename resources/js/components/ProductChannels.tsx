import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { Download, Printer, ExternalLink } from 'lucide-react';
import { rupees, type ShopBrand, type StockItem } from '@/lib/showroom';

function drawLines(
    ctx: CanvasRenderingContext2D,
    text: string,
    y: number,
    max: number,
    lineHeight: number,
): number {
    let line = '';
    for (const word of text.split(/\s+/)) {
        const next = line ? line + ' ' + word : word;
        if (line && ctx.measureText(next).width > max) {
            ctx.fillText(line, 48, y, max);
            y += lineHeight;
            line = word;
        } else line = next;
    }
    ctx.fillText(line, 48, y, max);
    return y + lineHeight;
}

export default function ProductChannels({ shop, product }: { shop: ShopBrand; product: StockItem }) {
    const qr = useRef<HTMLCanvasElement>(null);
    const [notice, setNotice] = useState('');
    const [busy, setBusy] = useState(false);
    const html = '<a href="' + product.url + '" target="_blank" rel="noopener">Try this on</a>';
    const liquid =
        '{% assign try_on_url = product.metafields.custom.curate_try_on_url.value %}\n{% if try_on_url != blank %}\n  <a href="{{ try_on_url | escape }}" class="button" target="_blank" rel="noopener">Try this on</a>\n{% endif %}';
    const caption =
        shop.name +
        ' · ' +
        product.name +
        ' · ' +
        product.code +
        ' · ' +
        rupees(product.price_inr) +
        '\nTry this piece: ' +
        product.url;
    const download = async () => {
        setBusy(true);
        setNotice('');
        try {
            const img = new Image();
            img.src = product.photo_url;
            await img.decode();
            const canvas = document.createElement('canvas');
            canvas.width = 1080;
            canvas.height = 1350;
            const ctx = canvas.getContext('2d');
            if (!ctx || !qr.current) throw new Error('Image export is unavailable in this browser.');
            ctx.fillStyle = '#faf7f2';
            ctx.fillRect(0, 0, 1080, 1350);
            ctx.fillStyle = shop.brand_colour;
            ctx.fillRect(0, 0, 1080, 18);
            ctx.fillStyle = '#202020';
            ctx.font = 'bold 42px Georgia';
            ctx.fillText(shop.name, 48, 90, 984);
            const scale = Math.min(984 / img.naturalWidth, 830 / img.naturalHeight);
            const w = img.naturalWidth * scale,
                h = img.naturalHeight * scale;
            ctx.drawImage(img, (1080 - w) / 2, 132 + (830 - h) / 2, w, h);
            ctx.font = 'bold 38px Georgia';
            const end = drawLines(ctx, product.name, 1030, 715, 42);
            ctx.font = '30px sans-serif';
            ctx.fillText(product.code + '  ·  ' + rupees(product.price_inr), 48, end + 8, 700);
            ctx.font = '24px sans-serif';
            ctx.fillText('Scan to view this piece and try it on', 48, 1300, 700);
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(qr.current, 812, 1040, 220, 220);
            const link = document.createElement('a');
            link.href = canvas.toDataURL('image/png');
            link.download = product.code + '-product-card.png';
            link.click();
            setNotice('Product card downloaded.');
        } catch {
            setNotice('Could not export the card. You can still share the product link.');
        } finally {
            setBusy(false);
        }
    };
    return (
        <section className="shop-panel shop-stack">
            <h2>Sell this piece</h2>
            <div className="shop-actions">
                <QRCodeCanvas
                    ref={qr}
                    value={product.url}
                    size={180}
                    level="M"
                    marginSize={4}
                    style={{ width: 112, height: 112 }}
                    title={'Try on ' + product.code}
                />
                <div>
                    <strong>{product.code}</strong>
                    <p className="shop-muted">{rupees(product.price_inr)}</p>
                    <button className="shop-link" onClick={() => window.print()}>
                        <Printer size={15} /> Print QR tag
                    </button>
                </div>
            </div>
            <label className="shop-field">
                <span>Public product link</span>
                <input readOnly value={product.url} onFocus={(e) => e.target.select()} />
            </label>
            {['localhost', '127.0.0.1', '[::1]'].includes(new URL(product.url).hostname) && (
                <p className="shop-muted">This tag points to this computer. Open the showroom at a phone-accessible address or configure CURATE_STOREFRONT_ORIGIN before printing tags for customers.</p>
            )}
            <div className="shop-actions">
                <a href={product.url} className="shop-secondary" target="_blank" rel="noopener">
                    Open product <ExternalLink size={14} />
                </a>
                <a
                    className="shop-primary"
                    href={'https://wa.me/?text=' + encodeURIComponent(caption)}
                    target="_blank"
                    rel="noopener"
                >
                    Share on WhatsApp
                </a>
                <button className="shop-secondary" disabled={busy} onClick={download}>
                    <Download size={15} /> Download product card
                </button>
            </div>
            {notice && (
                <p role="status" className="shop-muted">
                    {notice}
                </p>
            )}
            <details>
                <summary>Website button</summary>
                <p className="shop-muted">
                    Paste this link beside this product on your website. Enter its purchase URL in the
                    catalogue to bring shoppers back.
                </p>
                <textarea
                    aria-label="Website button HTML"
                    className="shop-readonly"
                    readOnly
                    value={html}
                    onFocus={(e) => e.target.select()}
                />
            </details>
            <details>
                <summary>Shopify integration</summary>
                <div className="shop-stack">
                    <p className="shop-muted">
                        Create a product metafield of type URL named <code>custom.curate_try_on_url</code>.
                        Set it to this public product link. Add this Custom Liquid block to your product
                        template once.
                    </p>
                    <textarea
                        aria-label="Shopify Custom Liquid"
                        className="shop-readonly"
                        rows={5}
                        readOnly
                        value={liquid}
                        onFocus={(e) => e.target.select()}
                    />
                    <p className="shop-muted">
                        For an existing Shopify app, extract the theme extension into the app project, deploy
                        it using Shopify CLI, then add “Curate try-on” in the theme editor.
                    </p>
                    <a className="shop-link" href={'/shops/' + shop.slug + '/shopify-extension'}>
                        Download Shopify theme app extension
                    </a>
                </div>
            </details>
            {createPortal(
                <div className="showroom-print-sheet">
                    <div className="print-stock-tag">
                        <strong>{shop.name}</strong>
                        <QRCodeSVG value={product.url} size={180} level="M" marginSize={4} />
                        <p>{product.name}</p>
                        <p>
                            {product.code} · {rupees(product.price_inr)}
                        </p>
                        <p>Scan to try on</p>
                    </div>
                </div>,
                document.body,
            )}
        </section>
    );
}
