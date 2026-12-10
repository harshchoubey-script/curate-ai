import { Check, CheckCircle2, Copy, ExternalLink, IndianRupee, QrCode, ShieldCheck, Smartphone, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { buildUpiPaymentUri, displayPrice, type ShopBrand } from '@/lib/showroom';

export interface UpiCheckoutItem {
    code: string;
    name: string;
    price_inr: number;
}

interface UpiPaymentModalProps {
    open: boolean;
    onClose: () => void;
    shop: ShopBrand;
    items: UpiCheckoutItem[];
    busy?: boolean;
    onSubmitUpiPayment: (payload: { upiTxnRef: string; notes: string }) => Promise<void> | void;
}

export default function UpiPaymentModal({
    open,
    onClose,
    shop,
    items,
    busy = false,
    onSubmitUpiPayment,
}: UpiPaymentModalProps) {
    const [upiTxnRef, setUpiTxnRef] = useState('');
    const [notes, setNotes] = useState('');
    const [copied, setCopied] = useState(false);

    if (!open) {
        return null;
    }

    const upiId = shop.upi_id?.trim() || `${shop.slug.replace(/[^a-z0-9]/gi, '')}@upi`;
    const payeeName = shop.upi_payee_name?.trim() || shop.name;
    const totalInr = items.reduce((sum, item) => sum + Math.max(0, item.price_inr), 0);
    const itemCodes = items.map((i) => i.code).join(',');
    const upiUri = buildUpiPaymentUri({
        upiId,
        payeeName,
        amountInr: totalInr,
        note: `${shop.name} Order ${itemCodes}`,
    });

    const copyVpa = async () => {
        try {
            await navigator.clipboard.writeText(upiId);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        } catch {
            setCopied(false);
        }
    };

    const handleConfirm = async (e: FormEvent) => {
        e.preventDefault();
        await onSubmitUpiPayment({ upiTxnRef: upiTxnRef.trim(), notes: notes.trim() });
    };

    const modal = (
        <div
            className="fixed inset-0 z-[95] flex items-end justify-center bg-black/65 p-0 backdrop-blur-xs sm:items-center sm:p-4"
            onClick={onClose}
        >
            <div
                className="nm-card max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl rounded-b-none p-5 sm:rounded-3xl"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <span className="inline-flex h-9 w-9 items-center justify-center rounded-2xl bg-[#8B1E3F] text-white shadow-sm">
                            <QrCode className="h-4 w-4" />
                        </span>
                        <div>
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#8B1E3F]">
                                Instant UPI QR Checkout
                            </p>
                            <h3 className="text-sm font-bold text-[#141115]">{payeeName}</h3>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="nm-btn h-9 min-h-0 w-9 p-0"
                        aria-label="Close UPI modal"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Order Items & Amount Summary */}
                <div className="nm-inset mb-4 space-y-1.5 p-3 text-xs">
                    {items.map((it) => (
                        <div key={it.code} className="flex items-center justify-between gap-2">
                            <span className="truncate font-semibold text-[#141115]">
                                <span className="font-mono text-[#8B1E3F]">{it.code}</span> · {it.name}
                            </span>
                            <span className="shrink-0 font-bold text-[#141115]">{displayPrice(it.price_inr)}</span>
                        </div>
                    ))}
                    <div className="flex items-center justify-between border-t border-[#D8CEBF] pt-2 text-sm font-extrabold text-[#141115]">
                        <span>Payable Amount</span>
                        <span className="inline-flex items-center text-base text-[#8B1E3F]">
                            {totalInr > 0 ? (
                                <>
                                    <IndianRupee className="h-4 w-4" />
                                    {totalInr.toLocaleString('en-IN')}
                                </>
                            ) : (
                                'Enter amount in UPI app'
                            )}
                        </span>
                    </div>
                </div>

                {/* Dynamic Scannable NPCI UPI QR */}
                <div className="flex flex-col items-center">
                    <div className="nm-card-sm inline-flex flex-col items-center p-4">
                        <div className="rounded-2xl bg-white p-3 shadow-inner">
                            <QRCodeSVG value={upiUri} size={184} fgColor="#141115" bgColor="#FFFFFF" level="M" />
                        </div>
                        <p className="mt-2 text-[11px] font-bold text-[#141115]">
                            Scan with GPay · PhonePe · Paytm · BHIM
                        </p>
                    </div>

                    {/* UPI ID Copy Pill + Direct Mobile UPI App Deep Link */}
                    <div className="mt-3 flex w-full flex-wrap items-center justify-center gap-2">
                        <button
                            type="button"
                            onClick={() => void copyVpa()}
                            className="nm-btn min-h-[38px] px-3.5 py-1.5 text-xs"
                        >
                            {copied ? (
                                <>
                                    <Check className="h-3.5 w-3.5 text-emerald-700" /> Copied {upiId}
                                </>
                            ) : (
                                <>
                                    <Copy className="h-3.5 w-3.5 text-[#8B1E3F]" /> UPI ID: {upiId}
                                </>
                            )}
                        </button>

                        <a
                            href={upiUri}
                            className="nm-btn-primary min-h-[38px] px-4 py-1.5 text-xs"
                        >
                            <Smartphone className="h-3.5 w-3.5" /> Open UPI App <ExternalLink className="h-3 w-3" />
                        </a>
                    </div>
                </div>

                {/* Confirm Paid & Submit UTR */}
                <form onSubmit={(e) => void handleConfirm(e)} className="mt-4 space-y-2.5 border-t border-[#E2D9CB] pt-3.5">
                    <div>
                        <label className="mb-1 block text-[11px] font-bold text-[#3E373B]">
                            UPI Ref / UTR Number (Optional — helps counter verify instantly)
                        </label>
                        <input
                            type="text"
                            value={upiTxnRef}
                            onChange={(e) => setUpiTxnRef(e.target.value)}
                            placeholder="e.g. 434512987654 or last 4 digits"
                            className="nm-input w-full font-mono text-xs"
                        />
                    </div>
                    <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Optional billing / blouse / alteration note..."
                        className="nm-input w-full text-xs"
                    />

                    <button
                        type="submit"
                        disabled={busy}
                        className="nm-btn-primary w-full py-3 text-xs"
                    >
                        <CheckCircle2 className="h-4 w-4" />
                        {busy ? 'Recording Payment…' : 'I Have Paid via UPI — Confirm Order'}
                    </button>
                    <p className="flex items-center justify-center gap-1 text-center text-[10px] text-[#6B6168]">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                        Updates showroom stock &amp; alerts billing desk immediately
                    </p>
                </form>
            </div>
        </div>
    );

    return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
