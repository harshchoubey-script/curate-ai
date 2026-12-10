export interface ShopFeatureFlags {
    smart_tryon_wizard: boolean;
    catalogue_drawer: boolean;
    family_circle_chat: boolean;
    floor_salesman_chat: boolean;
    pairing_advisor: boolean;
    upi_online_payment: boolean;
    customer_snap_product: boolean;
    otp_gate_banner: boolean;
}

export interface ShopBrand {
    name: string;
    slug: string;
    brand_colour: string;
    brand_tagline?: string | null;
    industry_preset?: string | null;
    upi_id?: string | null;
    upi_payee_name?: string | null;
    feature_flags?: Partial<ShopFeatureFlags>;
}

export interface ShopSettings extends ShopBrand {
    whatsapp_number: string;
    monthly_limit: number;
    credit_balance: number;
    pos_api_key?: string | null;
    pos_sync_url?: string | null;
    pos_billed_url?: string | null;
}

export interface StockItem {
    code: string;
    barcode?: string | null;
    name: string;
    category: string;
    audience?: string | null;
    garment_type?: string | null;
    colour: string | null;
    details: string | null;
    price_inr: number;
    stock_qty?: number;
    low_stock_threshold?: number;
    available: boolean;
    has_photo?: boolean;
    photo_source?: 'owner' | 'customer_pending' | 'customer_approved' | 'none';
    photo_url: string;
    purchase_url: string | null;
    url: string;
    rack?: string | null;
}

export function isShopFeatureEnabled(shop: ShopBrand | null | undefined, key: keyof ShopFeatureFlags): boolean {
    if (!shop?.feature_flags) {
        return true;
    }
    const val = shop.feature_flags[key];
    return val === undefined ? true : Boolean(val);
}

export function buildUpiPaymentUri(params: {
    upiId: string;
    payeeName: string;
    amountInr: number;
    note?: string;
}): string {
    const cleanVpa = params.upiId.trim();
    const q = new URLSearchParams();
    q.set('pa', cleanVpa);
    q.set('pn', params.payeeName.trim() || 'Showroom');
    if (params.amountInr > 0) {
        q.set('am', params.amountInr.toFixed(2));
    }
    q.set('cu', 'INR');
    if (params.note?.trim()) {
        q.set('tn', params.note.trim().slice(0, 64));
    }
    return `upi://pay?${q.toString()}`;
}

export interface CatalogueRow extends StockItem {
    tryons: number;
    whatsapp_clicks: number;
    confirmed: number;
    sales: number;
}

export interface ShopPage<T> {
    data: T[];
    total: number;
    prev_page_url: string | null;
    next_page_url: string | null;
}

export interface Preview {
    id: string;
    status: 'pending' | 'processing' | 'completed' | 'failed';
    demo: boolean;
    image_url: string | null;
    expires_at: string;
}

export const rupees = (amount: number) =>
    new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0,
    }).format(amount);

export const displayPrice = (amount: number) => (amount > 0 ? rupees(amount) : 'Price at counter');

export function requestKey(): string {
    if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

export async function shopRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
    const cookie = document.cookie.split('; ').find((value) => value.startsWith('XSRF-TOKEN='));
    const headers = new Headers(options.headers);
    headers.set('Accept', 'application/json');
    if (cookie) headers.set('X-XSRF-TOKEN', decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)));
    const response = await fetch(url, { ...options, headers, credentials: 'same-origin' });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
        const errors = data?.errors as Record<string, string[]> | undefined;
        const first = errors && Object.values(errors).flat()[0];
        const fallback =
            response.status === 419
                ? 'Your session expired. Refresh this page and try again.'
                : 'This request could not be completed. Please try again.';
        throw new Error(first || data?.message || fallback);
    }
    return data as T;
}

export function brandText(colour: string): string {
    const [r, g, b] = [1, 3, 5].map((index) => {
        const v = parseInt(colour.slice(index, index + 2), 16) / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000000' : '#ffffff';
}
