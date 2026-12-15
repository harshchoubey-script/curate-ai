import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
    ArrowLeft,
    Camera,
    CheckCircle2,
    Clock,
    Heart,
    Lock,
    MessageCircle,
    QrCode,
    Share2,
    ShoppingBag,
    Sparkles,
    Trash2,
    Upload,
    Users,
    Wand2,
} from 'lucide-react';
import CameraCaptureModal, { type CameraTarget } from '@/components/CameraCaptureModal';
import CircleShareActions, { type SharedRoomSummary } from '@/components/CircleShareActions';
import { KashiZariDivider } from '@/components/KashiMotifs';
import { Field, StorefrontLayout } from '@/components/ShowroomLayout';
import ShowroomChatDock, {
    type CircleStatePayload,
    type SessionPreviewOption,
    type ShowroomVisitChatContext,
} from '@/components/ShowroomChatDock';
import TryOnComparisonPanel, { ZoomableImageFrame } from '@/components/TryOnComparisonPanel';
import UpiPaymentModal from '@/components/UpiPaymentModal';
import {
    brandText,
    displayPrice,
    isShopFeatureEnabled,
    requestKey,
    shopRequest,
    type Preview,
    type ShopBrand,
    type StockItem,
} from '@/lib/showroom';

interface VisitContextWithSelfie extends ShowroomVisitChatContext {
    has_session_selfie?: boolean;
    session_selfie_url?: string | null;
}

interface Props {
    shop: ShopBrand;
    product: StockItem;
    initialPreview: Preview | null;
    allowanceAvailable: boolean;
    customerVisit?: VisitContextWithSelfie | null;
    initialCircle?: CircleStatePayload | null;
    sessionPreviews?: SessionPreviewOption[];
    otpDemoMode?: boolean;
    otpResendCooldown?: number;
    customerItemState?: {
        verified: boolean;
        customer_code: string;
        liked: boolean;
        in_cart: boolean;
    } | null;
}

const USER_PHOTO_STORAGE_PREFIX = 'curate_user_photo_';

async function fileToCompactDataUrl(file: File, maxDim = 960): Promise<string> {
    return new Promise((resolve) => {
        const timer = window.setTimeout(() => resolve(''), 2500);
        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            window.clearTimeout(timer);
            try {
                const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.round(img.width * scale));
                canvas.height = Math.max(1, Math.round(img.height * scale));
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    URL.revokeObjectURL(objectUrl);
                    resolve('');
                    return;
                }
                ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
                URL.revokeObjectURL(objectUrl);
                resolve(dataUrl);
            } catch {
                URL.revokeObjectURL(objectUrl);
                resolve('');
            }
        };
        img.onerror = () => {
            window.clearTimeout(timer);
            URL.revokeObjectURL(objectUrl);
            resolve('');
        };
        img.src = objectUrl;
    });
}

function HoldForm({ url }: { url: string }) {
    const [key] = useState(requestKey);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    return message ? (
        <p className="shop-notice" role="status">
            {message}
        </p>
    ) : (
        <form
            className="shop-form"
            onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                setError('');
                const body = new FormData(e.currentTarget);
                body.set('request_key', key);
                try {
                    setMessage(
                        (
                            await shopRequest<{ message: string }>(url + '/hold', {
                                method: 'POST',
                                body,
                            })
                        ).message,
                    );
                } catch (ex) {
                    setError((ex as Error).message);
                } finally {
                    setBusy(false);
                }
            }}
        >
            <Field title="Your name">
                <input name="name" required maxLength={120} autoComplete="name" />
            </Field>
            <Field title="Mobile or email">
                <input name="contact" required maxLength={120} placeholder="Phone number or email" />
            </Field>
            <label className="shop-check">
                <input type="checkbox" name="consent" value="1" required /> Share my contact details with this showroom
                to hold this item.
            </label>
            {error && (
                <p className="shop-error" role="alert">
                    {error}
                </p>
            )}
            <button className="shop-secondary" disabled={busy}>
                Send hold request
            </button>
        </form>
    );
}

export default function Product({
    shop,
    product: initialProduct,
    initialPreview,
    allowanceAvailable,
    customerVisit = null,
    initialCircle = null,
    sessionPreviews: initialSessionPreviews = [],
    otpDemoMode = true,
    otpResendCooldown = 45,
    customerItemState = null,
}: Props) {
    const [product, setProduct] = useState(initialProduct);
    const [productPhotoVersion, setProductPhotoVersion] = useState(0);
    const [visitState, setVisitState] = useState<VisitContextWithSelfie | null>(customerVisit);
    const [circleState, setCircleState] = useState<CircleStatePayload | null>(initialCircle);
    const [sessionPreviews, setSessionPreviews] = useState<SessionPreviewOption[]>(initialSessionPreviews);
    const [chatOpen, setChatOpen] = useState(false);
    const [chatTab, setChatTab] = useState<'owner' | 'circle'>('owner');
    const [chatRoomType, setChatRoomType] = useState<'group' | 'direct'>('group');
    const [chatFocusKey, setChatFocusKey] = useState(0);
    const [circleShareBusy, setCircleShareBusy] = useState<string>('');
    const [circleShareNote, setCircleShareNote] = useState('');
    const [sharedCircleRoom, setSharedCircleRoom] = useState<SharedRoomSummary | null>(null);
    const [otpPromptOpen, setOtpPromptOpen] = useState(false);
    const [otpPhone, setOtpPhone] = useState('');
    const [otpName, setOtpName] = useState('');
    const [otpSent, setOtpSent] = useState(false);
    const [otpCode, setOtpCode] = useState('');
    const [demoOtp, setDemoOtp] = useState<string | null>(null);
    const [otpCooldown, setOtpCooldown] = useState(0);
    const [otpBusy, setOtpBusy] = useState(false);
    const [otpError, setOtpError] = useState('');
    const [pairingBusy, setPairingBusy] = useState(false);
    const [pairingData, setPairingData] = useState<{
        headline: string;
        pairings: Array<{ slot: string; suggestion: string; why: string }>;
        in_stock_matches: Array<{
            code: string;
            name: string;
            colour: string | null;
            price_inr: number;
            photo_url: string;
            url: string;
        }>;
    } | null>(null);
    const [purchaseBusy, setPurchaseBusy] = useState(false);
    const [purchaseMsg, setPurchaseMsg] = useState('');
    const [upiOpen, setUpiOpen] = useState(false);

    const canPairing = isShopFeatureEnabled(shop, 'pairing_advisor');
    const canFamilyChat = isShopFeatureEnabled(shop, 'family_circle_chat');
    const canFloorChat = isShopFeatureEnabled(shop, 'floor_salesman_chat');
    const canAnyChat = canFamilyChat || canFloorChat;
    const canUpiPay = isShopFeatureEnabled(shop, 'upi_online_payment');
    const [missingPhotoBusy, setMissingPhotoBusy] = useState(false);
    const [missingPhotoMsg, setMissingPhotoMsg] = useState('');
    const [missingPhotoError, setMissingPhotoError] = useState('');
    const [preview, setPreview] = useState(initialPreview);
    const [itemState, setItemState] = useState(customerItemState);
    const [action, setAction] = useState('');
    const [error, setError] = useState('');
    const [contactError, setContactError] = useState('');
    const [sharedUrl, setSharedUrl] = useState('');
    const [cleared, setCleared] = useState(false);
    const [pollError, setPollError] = useState('');

    const [selfFile, setSelfFile] = useState<File | null>(null);
    const [selfFilePreview, setSelfFilePreview] = useState<string | null>(null);
    const [garmentFile, setGarmentFile] = useState<File | null>(null);
    const [garmentFilePreview, setGarmentFilePreview] = useState<string | null>(null);
    const [savedUserPhotoUrl, setSavedUserPhotoUrl] = useState<string | null>(null);

    const [cameraOpen, setCameraOpen] = useState(false);
    const [cameraTarget, setCameraTarget] = useState<CameraTarget>('self');

    const key = useRef(requestKey());
    const form = useRef<HTMLFormElement>(null);
    const selfInputRef = useRef<HTMLInputElement>(null);
    const garmentInputRef = useRef<HTMLInputElement>(null);

    const pending = preview?.status === 'pending' || preview?.status === 'processing';
    const statusUrl = preview ? '/showroom-previews/' + preview.id : '';
    const actionPath = new URL(product.url).pathname;

    useEffect(() => {
        if (preview?.id && preview.status === 'completed' && preview.image_url) {
            setSessionPreviews((prev) =>
                prev.some((p) => p.id === preview.id)
                    ? prev
                    : [
                          {
                              id: preview.id,
                              product_code: product.code,
                              product_name: product.name,
                              price_inr: product.price_inr,
                              image_url: preview.image_url!,
                          },
                          ...prev,
                      ],
            );
        }
    }, [preview?.id, preview?.status, preview?.image_url, product.code, product.name, product.price_inr]);

    useEffect(() => {
        if (otpCooldown <= 0) return;
        const t = window.setTimeout(() => setOtpCooldown((c) => Math.max(0, c - 1)), 1000);
        return () => window.clearTimeout(t);
    }, [otpCooldown]);

    useEffect(() => {
        if (!preview?.id) {
            setSavedUserPhotoUrl(null);
            return;
        }
        try {
            const cached = window.sessionStorage.getItem(`${USER_PHOTO_STORAGE_PREFIX}${preview.id}`);
            setSavedUserPhotoUrl(cached);
        } catch {
            setSavedUserPhotoUrl(null);
        }
    }, [preview?.id]);

    useEffect(() => {
        return () => {
            if (selfFilePreview) URL.revokeObjectURL(selfFilePreview);
        };
    }, [selfFilePreview]);

    useEffect(() => {
        return () => {
            if (garmentFilePreview) URL.revokeObjectURL(garmentFilePreview);
        };
    }, [garmentFilePreview]);

    useEffect(() => {
        if (!pending || !statusUrl) return;
        const controller = new AbortController();
        let timer = 0;
        const poll = async () => {
            try {
                const state = await shopRequest<Preview>(statusUrl, { signal: controller.signal });
                if (controller.signal.aborted) return;
                setPreview(state);
                setPollError('');
                if (state.status === 'completed' || state.status === 'failed') return;
            } catch {
                if (controller.signal.aborted) return;
                if (Date.now() >= Date.parse(preview!.expires_at)) {
                    setPreview(null);
                    setPollError('This preview has expired.');
                    return;
                }
                setPollError('Reconnecting to your preview…');
            }
            timer = window.setTimeout(poll, 3000);
        };
        timer = window.setTimeout(poll, 1500);
        return () => {
            controller.abort();
            window.clearTimeout(timer);
        };
    }, [pending, statusUrl, preview?.expires_at]);

    const selectSelfFile = (file: File | null) => {
        setSelfFile(file);
        key.current = requestKey();
        setSelfFilePreview((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return file ? URL.createObjectURL(file) : null;
        });
    };

    const selectGarmentFile = (file: File | null) => {
        setGarmentFile(file);
        setGarmentFilePreview((prev) => {
            if (prev) URL.revokeObjectURL(prev);
            return file ? URL.createObjectURL(file) : null;
        });
    };

    const generate = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!selfFile) {
            setError('Please select or capture your photo first.');
            return;
        }

        // Capture FormData synchronously before any await so React never clears event.currentTarget.
        const body = new FormData(event.currentTarget);
        body.set('photo', selfFile);
        if (garmentFile) {
            body.set('garment_photo', garmentFile);
        }
        body.set('request_key', key.current);

        setAction('generate');
        setError('');
        setCleared(false);
        setSharedUrl('');
        setPollError('');

        try {
            const compactUserDataUrl = await fileToCompactDataUrl(selfFile);
            const result = await shopRequest<Preview>(actionPath + '/try-on', { method: 'POST', body });
            if (compactUserDataUrl) {
                try {
                    window.sessionStorage.setItem(`${USER_PHOTO_STORAGE_PREFIX}${result.id}`, compactUserDataUrl);
                    setSavedUserPhotoUrl(compactUserDataUrl);
                } catch {
                    // Ignore sessionStorage quota limits cleanly
                }
            }
            setPreview(result);
            if (visitState) {
                setVisitState((prev) =>
                    prev
                        ? {
                              ...prev,
                              has_session_selfie: true,
                              session_selfie_url: `/s/${shop.slug}/selfie?t=${Date.now()}`,
                          }
                        : prev,
                );
            }
            key.current = requestKey();
            selectSelfFile(null);
            selectGarmentFile(null);
            form.current?.reset();
        } catch (ex) {
            setError((ex as Error).message);
        } finally {
            setAction('');
        }
    };

    const generateWithSavedSelfie = async () => {
        if (!visitState?.has_session_selfie) return;
        const body = new FormData();
        body.set('reuse_session_selfie', '1');
        body.set('consent', '1');
        if (garmentFile) {
            body.set('garment_photo', garmentFile);
        }
        body.set('request_key', key.current);

        setAction('generate');
        setError('');
        setCleared(false);
        setSharedUrl('');
        setPollError('');

        try {
            const result = await shopRequest<Preview>(actionPath + '/try-on', { method: 'POST', body });
            if (visitState.session_selfie_url) {
                try {
                    window.sessionStorage.setItem(
                        `${USER_PHOTO_STORAGE_PREFIX}${result.id}`,
                        visitState.session_selfie_url,
                    );
                    setSavedUserPhotoUrl(visitState.session_selfie_url);
                } catch {
                    // Ignore storage error
                }
            }
            setPreview(result);
            key.current = requestKey();
        } catch (ex) {
            setError((ex as Error).message);
        } finally {
            setAction('');
        }
    };

    const end = async () => {
        setAction('end');
        setError('');
        try {
            await shopRequest('/showroom-session', { method: 'DELETE' });
            try {
                for (let i = window.sessionStorage.length - 1; i >= 0; i--) {
                    const k = window.sessionStorage.key(i);
                    if (k && k.startsWith(USER_PHOTO_STORAGE_PREFIX)) {
                        window.sessionStorage.removeItem(k);
                    }
                }
            } catch {
                // Ignore storage error
            }
            setSavedUserPhotoUrl(null);
            setSessionPreviews([]);
            if (visitState) {
                setVisitState((prev) =>
                    prev ? { ...prev, has_session_selfie: false, session_selfie_url: null } : prev,
                );
            }
            setSharedUrl('');
            setPreview(null);
            setCleared(true);
            setPollError('');
            selectSelfFile(null);
            selectGarmentFile(null);
            form.current?.reset();
            key.current = requestKey();
        } catch (ex) {
            setError((ex as Error).message);
        } finally {
            setAction('');
        }
    };

    const contact = async () => {
        setAction('whatsapp');
        setContactError('');
        try {
            const data = await shopRequest<{ url: string }>(actionPath + '/whatsapp', { method: 'POST' });
            window.location.assign(data.url);
        } catch (ex) {
            setContactError((ex as Error).message);
        } finally {
            setAction('');
        }
    };

    const share = async () => {
        setAction('share');
        setError('');
        try {
            setSharedUrl((await shopRequest<{ url: string }>(statusUrl + '/share', { method: 'POST' })).url);
        } catch (ex) {
            setError((ex as Error).message);
        } finally {
            setAction('');
        }
    };

    const productPhotoSrc =
        productPhotoVersion > 0 ? `${product.photo_url}?v=${productPhotoVersion}` : product.photo_url;

    const openChatPanel = (tab: 'owner' | 'circle' = 'circle', roomType: 'group' | 'direct' = 'group') => {
        if (!visitState) {
            setChatTab(tab);
            setChatRoomType(roomType);
            setOtpPromptOpen(true);
            return;
        }
        setChatTab(tab);
        setChatRoomType(roomType);
        setChatFocusKey((k) => k + 1);
        setChatOpen(true);
    };

    const sendOtpFromProduct = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setOtpBusy(true);
        setOtpError('');
        try {
            const res = await shopRequest<{ sent: boolean; demo_otp: string | null; resend_in?: number }>(
                `/s/${shop.slug}/otp/send`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ phone: otpPhone, name: otpName || null }),
                },
            );
            setOtpSent(true);
            setDemoOtp(res.demo_otp);
            setOtpCooldown(res.resend_in ?? otpResendCooldown);
            if (res.demo_otp) setOtpCode(res.demo_otp);
        } catch (ex) {
            setOtpError((ex as Error).message);
        } finally {
            setOtpBusy(false);
        }
    };

    const verifyOtpFromProduct = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setOtpBusy(true);
        setOtpError('');
        try {
            const res = await shopRequest<{
                verified: boolean;
                customer_visit: ShowroomVisitChatContext;
                circle?: CircleStatePayload;
            }>(`/s/${shop.slug}/otp/verify`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ phone: otpPhone, otp: otpCode, name: otpName || null }),
            });
            setVisitState(res.customer_visit);
            if (res.circle) {
                setCircleState(res.circle);
            }
            setItemState({
                verified: true,
                customer_code: res.customer_visit.customer_code,
                liked: res.customer_visit.liked_codes.includes(product.code),
                in_cart: res.customer_visit.cart_codes.includes(product.code),
            });
            setOtpPromptOpen(false);
            setOtpSent(false);
            setChatFocusKey((k) => k + 1);
            setChatOpen(true);
        } catch (ex) {
            setOtpError((ex as Error).message);
        } finally {
            setOtpBusy(false);
        }
    };

    const sendPreviewToCircleRoom = async (roomType: 'group' | 'direct') => {
        if (!preview?.image_url) return;
        if (!visitState) {
            openChatPanel('circle', roomType);
            return;
        }
        setCircleShareBusy(roomType);
        setCircleShareNote('');
        setSharedCircleRoom(null);
        try {
            let currentRooms = circleState?.rooms ?? [];
            if (currentRooms.length === 0) {
                const fetched = await shopRequest<CircleStatePayload>(`/s/${shop.slug}/circle`);
                setCircleState(fetched);
                currentRooms = fetched.rooms;
            }
            const targetRoom = currentRooms.find((r) => r.room_type === roomType) ?? currentRooms[0];
            if (!targetRoom) {
                openChatPanel('circle', roomType);
                return;
            }
            const updated = await shopRequest<CircleStatePayload>(
                `/s/${shop.slug}/circle/rooms/${targetRoom.id}/messages`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        body: `How does ${product.name} (${product.code}) look on me?`,
                        product_code: product.code,
                        preview_id: preview.id,
                    }),
                },
            );
            const updatedTarget = updated.rooms.find((r) => r.id === targetRoom.id) ?? targetRoom;
            setCircleState(updated);
            setCircleShareNote('');
            setSharedCircleRoom({
                name: updatedTarget.name,
                inviteUrl: updatedTarget.invite_url,
                roomType,
            });
            setChatTab('circle');
            setChatRoomType(roomType);
            setChatFocusKey((k) => k + 1);
        } catch (ex) {
            setError((ex as Error).message);
        } finally {
            setCircleShareBusy('');
        }
    };

    const askProductPairings = async () => {
        setPairingBusy(true);
        try {
            const res = await shopRequest<{
                headline: string;
                pairings: Array<{ slot: string; suggestion: string; why: string }>;
                in_stock_matches: Array<{
                    code: string;
                    name: string;
                    colour: string | null;
                    price_inr: number;
                    photo_url: string;
                    url: string;
                }>;
            }>(`/s/${shop.slug}/pairing-suggestions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    audience: 'female',
                    garment_type: product.category,
                    product_code: product.code,
                    colour: product.colour,
                }),
            });
            setPairingData(res);
        } catch (ex) {
            setError((ex as Error).message);
        } finally {
            setPairingBusy(false);
        }
    };

    const confirmProductPurchase = async (
        decision: 'confirmed' | 'hold_review',
        paymentOpts?: { paymentMethod?: 'upi_qr' | 'pay_at_counter'; upiTxnRef?: string; notes?: string },
    ) => {
        setPurchaseBusy(true);
        setError('');
        try {
            const res = await shopRequest<{ message: string; customer_visit: unknown }>(
                `/s/${shop.slug}/confirm-purchase`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        product_codes: [product.code],
                        audience: product.audience || 'female',
                        garment_type: product.garment_type || product.category,
                        decision,
                        payment_method: paymentOpts?.paymentMethod ?? 'pay_at_counter',
                        upi_txn_ref: paymentOpts?.upiTxnRef || null,
                        notes: paymentOpts?.notes || null,
                    }),
                },
            );
            setPurchaseMsg(res.message);
            setUpiOpen(false);
            if (res.customer_visit && typeof res.customer_visit === 'object') {
                setVisitState(res.customer_visit as VisitContextWithSelfie);
            }
        } catch (ex) {
            setError((ex as Error).message);
        } finally {
            setPurchaseBusy(false);
        }
    };

    const uploadMissingProductPhoto = async (file: File) => {
        setMissingPhotoBusy(true);
        setMissingPhotoMsg('');
        setMissingPhotoError('');
        try {
            const body = new FormData();
            body.set('code_or_barcode', product.code);
            body.set('photo', file);
            const res = await shopRequest<{ product: StockItem; fallback_saved: boolean }>(
                `/s/${shop.slug}/snap-product`,
                { method: 'POST', body },
            );
            setProduct(res.product);
            setProductPhotoVersion((v) => v + 1);
            setMissingPhotoMsg(
                'Photo uploaded! It is now visible as a temporary preview and queued for Salesman / Owner approval.',
            );
        } catch (ex) {
            setMissingPhotoError((ex as Error).message);
        } finally {
            setMissingPhotoBusy(false);
        }
    };

    const accentContrast = brandText(shop.brand_colour);

    const toggleItemReaction = async (reaction: 'like' | 'cart') => {
        if (!itemState?.verified) {
            setOtpPromptOpen(true);
            return;
        }
        const res = await shopRequest<{
            customer_visit: { liked_codes: string[]; cart_codes: string[] };
        }>(actionPath + '/toggle', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: reaction }),
        });
        setItemState((prev) =>
            prev
                ? {
                      ...prev,
                      liked: res.customer_visit.liked_codes.includes(product.code),
                      in_cart: res.customer_visit.cart_codes.includes(product.code),
                  }
                : prev,
        );
    };

    return (
        <StorefrontLayout
            shop={shop}
            title={product.name}
            action={
                <div className="flex items-center gap-2">
                    <a
                        className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-[#E6DFD2] bg-white px-3 text-xs font-bold text-[#151817] shadow-xs"
                        href={'/s/' + shop.slug}
                    >
                        <ArrowLeft size={15} />
                        <span className="hidden sm:inline">Catalogue</span>
                    </a>
                    {itemState?.verified && (
                        <button
                            type="button"
                            onClick={() => void toggleItemReaction('like')}
                            aria-label="Toggle wishlist"
                            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[#E6DFD2] bg-white text-[#151817] shadow-xs"
                        >
                            <Heart className={`h-4 w-4 ${itemState.liked ? 'fill-rose-600 text-rose-600' : ''}`} />
                        </button>
                    )}
                    {canAnyChat && (
                        <button
                            type="button"
                            onClick={() => {
                                if (visitState) {
                                    setChatOpen((v) => !v);
                                } else {
                                    openChatPanel(canFamilyChat ? 'circle' : 'owner', 'group');
                                }
                            }}
                            aria-label="Share & Chats"
                            className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[#E6DFD2] bg-white text-[#151817] shadow-xs"
                        >
                            <Share2 className="h-4 w-4" style={{ color: shop.brand_colour }} />
                        </button>
                    )}
                </div>
            }
        >
            {/* Screen 3 Editorial Back + Title Sub-Header */}
            <div className="mb-3 flex items-center justify-between px-0.5">
                <a
                    href={'/s/' + shop.slug}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3D3731] hover:underline"
                >
                    <ArrowLeft className="h-3.5 w-3.5" /> Back to Showroom
                </a>
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#6D655C]">
                    Product Details · {product.code}
                </span>
            </div>

            <div className="grid gap-5 md:grid-cols-12 md:items-start">
                {/* Left Column: Tall Screen 3 Editorial Garment Frame */}
                <div className="space-y-3 md:col-span-5">
                    <div className="overflow-hidden rounded-[1.75rem] border border-[#E5DFD2] bg-[#EEF2EF] p-2 shadow-xs">
                        <ZoomableImageFrame
                            src={productPhotoSrc}
                            alt={product.name + ' · original garment'}
                            title={product.name}
                            subtitle={`${product.code} · ${displayPrice(product.price_inr)}`}
                            lightboxGeneratedUrl={preview?.image_url || productPhotoSrc}
                            userPhotoUrl={savedUserPhotoUrl}
                            sourceUrl={productPhotoSrc}
                            initialLightboxMode={preview?.image_url ? 'source' : 'generated'}
                        />
                    </div>
                    <p className="px-1 text-[11px] font-medium text-[#6C645C]">
                        Code: <strong className="font-mono text-[#151817]">{product.code}</strong> · Scroll, double-tap,
                        or pinch to inspect weave texture
                    </p>

                    {(product.photo_source === 'none' || product.photo_source === 'customer_pending') && (
                        <div className="nm-card-sm space-y-2.5 p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span
                                    className="text-xs font-bold uppercase tracking-wide"
                                    style={{ color: shop.brand_colour }}
                                >
                                    {product.photo_source === 'customer_pending'
                                        ? 'Pending Salesman / Owner Approval'
                                        : 'Shop Photo Not Uploaded Yet'}
                                </span>
                                {product.photo_source === 'customer_pending' && (
                                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                                        Awaiting Approval
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-[#6B6168]">
                                Snap or upload this outfit’s photo from the showroom rack — once the salesman or owner
                                approves it, it publishes to the catalogue.
                            </p>
                            {itemState?.verified ? (
                                <div className="flex flex-wrap items-center gap-2">
                                    <label
                                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-xs"
                                        style={{ backgroundColor: shop.brand_colour, color: accentContrast }}
                                    >
                                        <Upload size={13} />
                                        {missingPhotoBusy ? 'Uploading…' : 'Upload Outfit Photo'}
                                        <input
                                            type="file"
                                            className="hidden"
                                            accept="image/jpeg,image/png,image/webp"
                                            capture="environment"
                                            disabled={missingPhotoBusy}
                                            onChange={(e) => {
                                                const f = e.target.files?.[0];
                                                if (f) void uploadMissingProductPhoto(f);
                                            }}
                                        />
                                    </label>
                                    <button
                                        type="button"
                                        disabled={missingPhotoBusy}
                                        onClick={() => {
                                            setCameraTarget('clothing');
                                            setCameraOpen(true);
                                        }}
                                        className="nm-btn min-h-[34px] px-3 py-1 text-xs"
                                    >
                                        <Camera size={13} /> Use Camera
                                    </button>
                                </div>
                            ) : (
                                <button
                                    type="button"
                                    className="nm-btn text-xs"
                                    onClick={() => setOtpPromptOpen(true)}
                                >
                                    Verify OTP to Upload Outfit Photo
                                </button>
                            )}
                            {missingPhotoMsg && <p className="text-xs font-medium text-emerald-700">{missingPhotoMsg}</p>}
                            {missingPhotoError && <p className="text-xs font-medium text-red-600">{missingPhotoError}</p>}
                        </div>
                    )}
                </div>

                {/* Right Column: Overlapping Curved Screen 3 Details Sheet + Try-On */}
                <div className="space-y-4 md:col-span-7">
                    <div className="relative z-10 -mt-5 space-y-4 rounded-t-[2rem] border border-[#EAE4D8] bg-white p-5 shadow-[0_-10px_28px_rgba(20,24,22,0.06)] sm:mt-0 sm:rounded-[1.75rem] sm:p-6">
                        {/* Top row: Kashi Handloom Badge & Availability */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF2EF] px-3 py-1 text-[11px] font-bold text-[#14332A]">
                                {product.available ? 'Kashi Handloom · In Stock' : 'Currently Unavailable'}
                            </span>
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#5E5238]">
                                <Sparkles className="h-3.5 w-3.5 text-[#C89B2B]" />
                                <span className="capitalize">
                                    {product.category ? product.category.replace('_', ' ') : 'Zari Edition'}
                                </span>
                            </span>
                        </div>

                        {/* Screen 3 Title Left + Bold Price Right */}
                        <div className="flex items-start justify-between gap-4">
                            <h1 className="font-[var(--font-display)] text-xl leading-tight font-extrabold text-[#151817] sm:text-2xl">
                                {product.name}
                            </h1>
                            <div className="shrink-0 text-right">
                                <strong className="block text-xl font-extrabold text-[#151817] sm:text-2xl">
                                    {displayPrice(product.price_inr)}
                                </strong>
                                <span className="font-mono text-[10px] font-semibold text-[#7A7167]">
                                    {product.code}
                                </span>
                            </div>
                        </div>

                        {/* Clean Attribute & Action Pills (Like Screen 3 XS S M L XL strip) */}
                        <div className="flex flex-wrap items-center gap-2">
                            {product.colour && (
                                <span className="rounded-full border border-[#E5DFD2] bg-[#FAF8F4] px-3.5 py-1.5 text-xs font-bold text-[#221F1D]">
                                    Shade: {product.colour}
                                </span>
                            )}
                            {canPairing && (
                                <button
                                    type="button"
                                    className="rounded-full border border-[#E5DFD2] bg-white px-3.5 py-1.5 text-xs font-bold text-[#151817] shadow-2xs transition hover:border-[#C89B2B]"
                                    disabled={pairingBusy}
                                    onClick={() => void askProductPairings()}
                                >
                                    <Wand2
                                        size={13}
                                        className="mr-1 inline"
                                        style={{ color: shop.brand_colour }}
                                    />
                                    {pairingBusy ? 'Styling…' : 'What Suits With It?'}
                                </button>
                            )}
                            {canAnyChat && (
                                <button
                                    type="button"
                                    className="rounded-full border border-[#E5DFD2] bg-white px-3.5 py-1.5 text-xs font-bold text-[#151817] shadow-2xs transition hover:border-[#C89B2B]"
                                    onClick={() => {
                                        if (visitState) {
                                            setChatOpen((v) => !v);
                                        } else {
                                            openChatPanel(canFamilyChat ? 'circle' : 'owner', 'group');
                                        }
                                    }}
                                >
                                    <MessageCircle
                                        size={13}
                                        className="mr-1 inline"
                                        style={{ color: shop.brand_colour }}
                                    />
                                    Chats &amp; Share
                                </button>
                            )}
                        </div>

                        <KashiZariDivider className="h-3 w-full" />

                        {/* Screen 3 Clean Description Block */}
                        <div className="space-y-1">
                            <p className="text-xs font-extrabold uppercase tracking-wider text-[#151817]">
                                Craft &amp; Description:
                            </p>
                            <p className="text-sm leading-relaxed text-[#524C46]">
                                {product.details ||
                                    'Handwoven heritage craftsmanship curated in our Kashi showroom. Drape it using the AI Try-On Studio below and share directly with your family & salesman.'}
                            </p>
                        </div>

                        {/* Primary Dual Pill Action Bar */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            {itemState?.verified ? (
                                <>
                                    <button
                                        type="button"
                                        className="nm-btn text-xs"
                                        onClick={() => void toggleItemReaction('like')}
                                    >
                                        <Heart
                                            size={15}
                                            className={itemState.liked ? 'fill-rose-600 text-rose-600' : ''}
                                        />
                                        {itemState.liked ? 'Liked' : 'Save'}
                                    </button>
                                    <button
                                        type="button"
                                        className="nm-btn-primary flex-1 text-xs sm:text-sm"
                                        onClick={() => void toggleItemReaction('cart')}
                                    >
                                        <ShoppingBag size={16} />
                                        {itemState.in_cart ? 'In Tray · Shortlisted' : 'Add to Tray'}
                                    </button>
                                </>
                            ) : (
                                <a className="nm-btn text-xs" href={'/s/' + shop.slug}>
                                    Verify OTP on Home to Shortlist
                                </a>
                            )}

                            {product.available && product.purchase_url && (
                                <a className="nm-btn-primary text-xs" href={product.purchase_url}>
                                    <ShoppingBag size={15} /> Buy Online
                                </a>
                            )}

                            {product.available && canUpiPay && (
                                <button
                                    type="button"
                                    className="nm-btn text-xs font-extrabold"
                                    onClick={() => setUpiOpen(true)}
                                >
                                    <QrCode size={15} style={{ color: shop.brand_colour }} /> UPI QR
                                </button>
                            )}
                        </div>

                        {pairingData && (
                            <div className="mt-3 space-y-2 rounded-2xl border border-[#D4AF37]/50 bg-[#FFFDF7] p-3.5 text-xs">
                                <p className="font-bold text-[#8B1E3F]">
                                    <Sparkles className="mr-1 inline h-3.5 w-3.5" />
                                    {pairingData.headline}
                                </p>
                                <div className="grid gap-2 sm:grid-cols-3">
                                    {pairingData.pairings.map((p, idx) => (
                                        <div key={idx} className="rounded-xl border border-[#EFE6D5] bg-white p-2">
                                            <p className="text-[10px] font-bold uppercase text-[#8B1E3F]">{p.slot}</p>
                                            <p className="mt-0.5 font-bold text-[#141115]">{p.suggestion}</p>
                                            <p className="mt-0.5 text-[11px] text-[#6B6168]">{p.why}</p>
                                        </div>
                                    ))}
                                </div>
                                {pairingData.in_stock_matches.length > 0 && (
                                    <div className="flex flex-wrap gap-2 pt-1">
                                        {pairingData.in_stock_matches.map((m) => (
                                            <a
                                                key={m.code}
                                                href={m.url}
                                                className="inline-flex items-center gap-2 rounded-xl border border-[#E7DED1] bg-white px-2.5 py-1.5 hover:border-[#8B1E3F]"
                                            >
                                                <img
                                                    src={m.photo_url}
                                                    alt={m.name}
                                                    className="h-8 w-8 rounded-md object-cover"
                                                />
                                                <span>
                                                    <strong className="block text-[11px] text-[#141115]">
                                                        {m.code} · {m.name}
                                                    </strong>
                                                    <span className="text-[10px] text-[#6B6168]">
                                                        {displayPrice(m.price_inr)}
                                                    </span>
                                                </span>
                                            </a>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {otpPromptOpen && !visitState && (
                            <div className="mt-3 rounded-2xl border border-[#DFD4C5] bg-[#FAF7F2] p-3.5 text-xs">
                                <div className="mb-2 flex items-center justify-between">
                                    <span className="font-bold text-[#8B1E3F]">
                                        Quick OTP Verification for Personal &amp; Family Chats
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setOtpPromptOpen(false)}
                                        className="font-semibold text-[#6B6168] hover:text-[#141115]"
                                    >
                                        Close
                                    </button>
                                </div>
                                {!otpSent ? (
                                    <form onSubmit={sendOtpFromProduct} className="flex flex-wrap gap-2">
                                        <input
                                            type="text"
                                            placeholder="Your name (optional)"
                                            value={otpName}
                                            onChange={(e) => setOtpName(e.target.value)}
                                            className="rounded-lg border border-[#DFD4C5] bg-white px-2.5 py-1.5 text-xs"
                                        />
                                        <input
                                            type="tel"
                                            required
                                            placeholder="10-digit mobile number"
                                            value={otpPhone}
                                            onChange={(e) => setOtpPhone(e.target.value)}
                                            className="min-w-[160px] flex-1 rounded-lg border border-[#DFD4C5] bg-white px-2.5 py-1.5 text-xs"
                                        />
                                        <button
                                            type="submit"
                                            disabled={otpBusy}
                                            className="rounded-full bg-[#8B1E3F] px-3.5 py-1.5 text-xs font-semibold text-white"
                                        >
                                            {otpBusy ? 'Sending…' : 'Send OTP'}
                                        </button>
                                    </form>
                                ) : (
                                    <form onSubmit={verifyOtpFromProduct} className="flex flex-wrap items-center gap-2">
                                        <input
                                            type="text"
                                            required
                                            maxLength={6}
                                            placeholder="6-digit OTP"
                                            value={otpCode}
                                            onChange={(e) => setOtpCode(e.target.value)}
                                            className="w-32 rounded-lg border border-[#DFD4C5] bg-white px-2.5 py-1.5 text-xs font-bold tracking-widest"
                                        />
                                        <button
                                            type="submit"
                                            disabled={otpBusy}
                                            className="rounded-full bg-[#8B1E3F] px-3.5 py-1.5 text-xs font-semibold text-white"
                                        >
                                            {otpBusy ? 'Verifying…' : 'Verify & Open Chat'}
                                        </button>
                                        {otpDemoMode && demoOtp && (
                                            <span className="text-[11px] font-semibold text-emerald-800">
                                                Demo OTP: {demoOtp}
                                            </span>
                                        )}
                                    </form>
                                )}
                                {otpError && <p className="mt-1.5 text-xs font-medium text-red-600">{otpError}</p>}
                            </div>
                        )}
                    </div>

                    {/* Clean Virtual Try-On & Zoom Comparison Section */}
                    <section id="try-on" className="shop-panel shop-stack">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2>Virtual Try-On</h2>
                            {preview && (
                                <button
                                    type="button"
                                    disabled={!!action}
                                    onClick={end}
                                    className="inline-flex items-center gap-1 rounded-full border border-[#DFD4C5] px-3 py-1 text-xs font-semibold text-[#6B6168] hover:border-red-300 hover:text-red-700"
                                >
                                    <Trash2 size={13} /> End Session
                                </button>
                            )}
                        </div>

                        {preview?.image_url && (
                            <div className="shop-stack">
                                <TryOnComparisonPanel
                                    title={product.name}
                                    subtitle={`${product.code} · ${displayPrice(product.price_inr)}`}
                                    generatedUrl={preview.image_url}
                                    userPhotoUrl={savedUserPhotoUrl}
                                    productPhotoUrl={productPhotoSrc}
                                />

                                <div className="space-y-2 rounded-2xl border border-[#DFD4C5] bg-[#FAF7F2] p-3 text-xs">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-[#4F474C]">
                                            Private to <strong>Family &amp; 1-on-1 Friends</strong> — your try-on photo is{' '}
                                            <strong>never sent</strong> to the shop owner or salesman.
                                        </span>
                                        {!sharedUrl && (
                                            <button
                                                type="button"
                                                disabled={!!action}
                                                onClick={share}
                                                className="inline-flex items-center gap-1 font-semibold text-[#8B1E3F] hover:underline"
                                            >
                                                <Share2 size={13} /> Share 24h link
                                            </button>
                                        )}
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <button
                                            type="button"
                                            disabled={circleShareBusy !== ''}
                                            onClick={() => void sendPreviewToCircleRoom('group')}
                                            className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#6B132E] disabled:opacity-60"
                                        >
                                            <Users size={13} />
                                            {circleShareBusy === 'group'
                                                ? 'Sending…'
                                                : 'Send Try-On to Family Group'}
                                        </button>
                                        <button
                                            type="button"
                                            disabled={circleShareBusy !== ''}
                                            onClick={() => void sendPreviewToCircleRoom('direct')}
                                            className="inline-flex items-center gap-1.5 rounded-full border border-[#141115] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#141115] hover:bg-[#F3ECE2] disabled:opacity-60"
                                        >
                                            <Lock size={13} />
                                            {circleShareBusy === 'direct'
                                                ? 'Sending…'
                                                : 'Send to 1-on-1 Side Chat'}
                                        </button>
                                    </div>
                                    {sharedCircleRoom ? (
                                        <CircleShareActions
                                            room={sharedCircleRoom}
                                            shopName={shop.name}
                                            onOpenChat={(rt) => openChatPanel('circle', rt)}
                                        />
                                    ) : circleShareNote ? (
                                        <p className="font-semibold text-emerald-700">{circleShareNote}</p>
                                    ) : null}
                                </div>

                                <div className="nm-card-sm space-y-2 p-3 text-xs">
                                    <p className="font-bold text-[#141115]">
                                        Purchase {product.name} ({product.code})
                                    </p>
                                    <div className="flex flex-wrap gap-2">
                                        {canUpiPay && (
                                            <button
                                                type="button"
                                                disabled={purchaseBusy}
                                                onClick={() => setUpiOpen(true)}
                                                className="nm-btn-primary min-h-[38px] px-4 py-1.5 text-xs disabled:opacity-50"
                                            >
                                                <QrCode size={13} /> Pay via UPI QR
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            disabled={purchaseBusy}
                                            onClick={() => void confirmProductPurchase('confirmed')}
                                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                                        >
                                            <CheckCircle2 size={13} />
                                            {purchaseBusy ? 'Confirming…' : 'Confirm at Counter'}
                                        </button>
                                        <button
                                            type="button"
                                            disabled={purchaseBusy}
                                            onClick={() => void confirmProductPurchase('hold_review')}
                                            className="nm-btn min-h-[38px] px-3.5 py-1.5 text-xs"
                                        >
                                            <Clock size={13} /> Hold for Trial
                                        </button>
                                    </div>
                                    {purchaseMsg && <p className="font-bold text-emerald-800">{purchaseMsg}</p>}
                                </div>

                                {sharedUrl && (
                                    <div className="shop-stack rounded-xl border border-[#E1D9CD] bg-[#FAF7F2] p-3">
                                        <Field title="Private 24h sharing link">
                                            <input
                                                readOnly
                                                value={sharedUrl}
                                                onFocus={(e) => e.target.select()}
                                            />
                                        </Field>
                                        <a
                                            className="shop-link"
                                            target="_blank"
                                            rel="noopener"
                                            href={
                                                'https://wa.me/?text=' +
                                                encodeURIComponent('My try-on of ' + product.name + '\n' + sharedUrl)
                                            }
                                        >
                                            Send preview on WhatsApp
                                        </a>
                                    </div>
                                )}
                            </div>
                        )}

                        {pending && (
                            <p role="status" className="shop-notice">
                                {pollError ||
                                    'Generating your try-on preview… This usually takes 15–30 seconds.'}
                            </p>
                        )}

                        {preview?.status === 'failed' && (
                            <p className="shop-error" role="status">
                                The preview could not be generated. The showroom credit was returned.
                            </p>
                        )}

                        {!pending && product.available && (allowanceAvailable || preview?.status === 'failed') && (
                            <div className="space-y-3">
                                {visitState?.has_session_selfie && visitState.session_selfie_url && (
                                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D4AF37]/50 bg-[#FFFDF7] p-3">
                                        <div className="flex items-center gap-3">
                                            <img
                                                src={visitState.session_selfie_url}
                                                alt="Saved session selfie"
                                                className="h-12 w-12 rounded-xl object-cover"
                                            />
                                            <div className="text-xs">
                                                <p className="font-bold text-[#141115]">
                                                    1-Tap Try On with Your Session Selfie
                                                </p>
                                                <p className="text-[#6B6168]">
                                                    Reuse your private photo automatically across all sarees (auto-purged
                                                    in 24h)
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={!!action}
                                            onClick={() => void generateWithSavedSelfie()}
                                            className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F] px-4 py-2 text-xs font-bold text-white hover:bg-[#6B132E] disabled:opacity-50"
                                        >
                                            <Sparkles size={14} />
                                            {action === 'generate' ? 'Generating…' : '1-Tap Try On Now'}
                                        </button>
                                    </div>
                                )}

                                <form ref={form} className="shop-form" onSubmit={generate}>
                                <div className="space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-sm font-semibold text-[#292320]">
                                            {preview?.image_url ? 'Try with another photo' : 'Your Photo'}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setCameraTarget('self');
                                                setCameraOpen(true);
                                            }}
                                            className="inline-flex items-center gap-1.5 rounded-full bg-[#F7EBEF] px-3 py-1.5 text-xs font-semibold text-[#8B1E3F] hover:bg-[#EFDCE3]"
                                        >
                                            <Camera size={14} /> Take Selfie / Use Camera
                                        </button>
                                    </div>

                                    <input
                                        ref={selfInputRef}
                                        type="file"
                                        name="photo"
                                        required={!selfFile}
                                        accept="image/jpeg,image/png,image/webp"
                                        onChange={(e: ChangeEvent<HTMLInputElement>) =>
                                            selectSelfFile(e.target.files?.[0] ?? null)
                                        }
                                        className="block w-full rounded-xl border border-dashed border-[#BFB6AB] bg-[#FAF7F2] p-2.5 text-xs file:mr-3 file:rounded-full file:border-0 file:bg-[#8B1E3F] file:px-3.5 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                                    />

                                    {selfFilePreview && selfFile && (
                                        <div className="flex items-center justify-between rounded-xl border border-[#E1D9CD] bg-[#FAF7F2] p-2">
                                            <div className="flex items-center gap-2.5">
                                                <img
                                                    src={selfFilePreview}
                                                    alt="Your selected photo"
                                                    className="h-12 w-12 rounded-lg object-cover"
                                                />
                                                <div className="text-xs">
                                                    <p className="font-semibold text-[#141115]">Your photo ready</p>
                                                    <p className="max-w-[200px] truncate text-[#6B6168]">
                                                        {selfFile.name}
                                                    </p>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    selectSelfFile(null);
                                                    if (selfInputRef.current) selfInputRef.current.value = '';
                                                }}
                                                className="text-xs font-semibold text-[#6B6168] hover:text-[#141115]"
                                            >
                                                Clear
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {product.has_photo === false && (
                                    <div className="space-y-2">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="text-sm font-semibold text-[#292320]">
                                                Outfit Photo (no shop photo yet)
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setCameraTarget('clothing');
                                                    setCameraOpen(true);
                                                }}
                                                className="inline-flex items-center gap-1.5 rounded-full bg-[#F7EBEF] px-3 py-1.5 text-xs font-semibold text-[#8B1E3F] hover:bg-[#EFDCE3]"
                                            >
                                                <Camera size={14} /> Snap Outfit
                                            </button>
                                        </div>
                                        <input
                                            ref={garmentInputRef}
                                            type="file"
                                            name="garment_photo"
                                            required={!garmentFile}
                                            accept="image/jpeg,image/png,image/webp"
                                            onChange={(e: ChangeEvent<HTMLInputElement>) =>
                                                selectGarmentFile(e.target.files?.[0] ?? null)
                                            }
                                            className="block w-full rounded-xl border border-dashed border-[#BFB6AB] bg-[#FAF7F2] p-2.5 text-xs file:mr-3 file:rounded-full file:border-0 file:bg-[#141115] file:px-3.5 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                                        />
                                        {garmentFilePreview && garmentFile && (
                                            <div className="flex items-center gap-2.5 rounded-xl border border-[#E1D9CD] bg-[#FAF7F2] p-2 text-xs">
                                                <img
                                                    src={garmentFilePreview}
                                                    alt="Outfit preview"
                                                    className="h-12 w-12 rounded-lg object-cover"
                                                />
                                                <span className="font-semibold text-[#141115]">Outfit photo ready</span>
                                            </div>
                                        )}
                                    </div>
                                )}

                                <label className="shop-check">
                                    <input type="checkbox" name="consent" value="1" defaultChecked required /> I consent to
                                    process this photo to generate a private 24-hour AI try-on preview.
                                </label>

                                <button className="shop-primary" disabled={!!action || !selfFile}>
                                    <Sparkles size={16} />
                                    {action === 'generate' ? 'Uploading…' : 'Generate Try-On'}
                                </button>
                            </form>
                            </div>
                        )}

                        {!pending && !allowanceAvailable && preview?.status !== 'failed' && (
                            <p className="shop-muted">
                                The showroom’s preview allowance is currently exhausted.
                            </p>
                        )}

                        {!product.available && (
                            <p className="shop-muted">
                                Try-on is paused for this piece. You can ask the showroom about availability.
                            </p>
                        )}

                        {cleared && (
                            <p className="shop-notice" role="status">
                                Your private showroom previews and sharing links have been cleared.
                            </p>
                        )}

                        {error && (
                            <p className="shop-error" role="alert">
                                {error}
                            </p>
                        )}
                    </section>

                    {/* Optional Enquiry / Hold Actions tucked neatly out of the primary flow */}
                    {product.available && (
                        <details className="nm-card-sm p-4">
                            <summary className="cursor-pointer text-xs font-bold text-[#4F474C]">
                                Need a hold or WhatsApp enquiry?
                            </summary>
                            <div className="shop-stack mt-3">
                                <button
                                    type="button"
                                    className="nm-btn w-fit text-xs"
                                    onClick={contact}
                                    disabled={!!action}
                                >
                                    Ask on WhatsApp
                                </button>
                                {contactError && (
                                    <p className="shop-error" role="alert">
                                        {contactError}
                                    </p>
                                )}
                                <HoldForm url={actionPath} />
                            </div>
                        </details>
                    )}
                </div>
            </div>

            {/* Screen 3 Mobile Sticky Dual CTA Bar */}
            <div className="nm-bottom-bar mx-auto flex max-w-md items-center gap-2 p-2 md:hidden">
                <a
                    href="#try-on"
                    className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-[#E5DEC9] bg-[#FAF8F4] px-3 text-xs font-bold text-[#151817]"
                >
                    <Sparkles className="h-4 w-4" style={{ color: shop.brand_colour }} />
                    <span>Try AI</span>
                </a>
                {itemState?.verified ? (
                    <button
                        type="button"
                        onClick={() => void toggleItemReaction('cart')}
                        className="inline-flex h-11 flex-[1.6] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-bold shadow-xs"
                        style={{ backgroundColor: shop.brand_colour, color: accentContrast }}
                    >
                        <ShoppingBag className="h-4 w-4" />
                        <span>{itemState.in_cart ? '✓ In Tray' : 'Add to Bag'}</span>
                    </button>
                ) : product.available && canUpiPay ? (
                    <button
                        type="button"
                        onClick={() => setUpiOpen(true)}
                        className="inline-flex h-11 flex-[1.6] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-bold shadow-xs"
                        style={{ backgroundColor: shop.brand_colour, color: accentContrast }}
                    >
                        <QrCode className="h-4 w-4" />
                        <span>Pay UPI QR</span>
                    </button>
                ) : (
                    <a
                        href="#try-on"
                        className="inline-flex h-11 flex-[1.6] items-center justify-center gap-1.5 rounded-full px-4 text-xs font-bold shadow-xs"
                        style={{ backgroundColor: shop.brand_colour, color: accentContrast }}
                    >
                        <Camera className="h-4 w-4" />
                        <span>Preview Look</span>
                    </a>
                )}
            </div>

            <CameraCaptureModal
                open={cameraOpen}
                initialTarget={cameraTarget}
                onClose={() => setCameraOpen(false)}
                onCaptureSelf={(file, _label, keepOpenForClothing) => {
                    selectSelfFile(file);
                    if (!keepOpenForClothing) setCameraOpen(false);
                }}
                onCaptureClothing={(file, keepOpenForSelf) => {
                    selectGarmentFile(file);
                    if (
                        itemState?.verified &&
                        (product.photo_source === 'none' || product.photo_source === 'customer_pending')
                    ) {
                        void uploadMissingProductPhoto(file);
                    }
                    if (!keepOpenForSelf) setCameraOpen(false);
                }}
            />

            <UpiPaymentModal
                open={upiOpen}
                onClose={() => setUpiOpen(false)}
                shop={shop}
                items={[{ code: product.code, name: product.name, price_inr: product.price_inr }]}
                busy={purchaseBusy}
                onSubmitUpiPayment={({ upiTxnRef, notes }) =>
                    confirmProductPurchase('confirmed', {
                        paymentMethod: 'upi_qr',
                        upiTxnRef,
                        notes,
                    })
                }
            />

            {visitState && canAnyChat && (
                <ShowroomChatDock
                    shop={shop}
                    visit={visitState}
                    initialCircle={circleState}
                    sessionPreviews={sessionPreviews}
                    preferredTab={chatTab}
                    preferredRoomType={chatRoomType}
                    preferredFocusKey={chatFocusKey}
                    open={chatOpen}
                    onClose={() => setChatOpen(false)}
                    currentProduct={{ code: product.code, name: product.name, price_inr: product.price_inr }}
                    currentPreviewId={preview?.image_url ? preview.id : null}
                    onFloorSync={(_messages, nextVisit) => {
                        if (nextVisit && typeof nextVisit === 'object') {
                            setVisitState(nextVisit as VisitContextWithSelfie);
                        }
                    }}
                />
            )}
        </StorefrontLayout>
    );
}
