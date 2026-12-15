import { Head, Link, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    BarChart3,
    ChevronDown,
    ChevronUp,
    DoorOpen,
    Eye,
    EyeOff,
    Grid2x2,
    Heart,
    MapPin,
    Maximize2,
    MessageSquare,
    PackageCheck,
    Search,
    Send,
    ShieldCheck,
    ShoppingBag,
    Tag,
    Trash2,
    UserCheck,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import AppShell from '@/components/AppShell';
import ChatMediaCard from '@/components/ChatMediaCard';
import ImageLightbox, { type LightboxItem } from '@/components/ImageLightbox';
import { initEcho } from '@/lib/echo';
import { displayPrice, rupees, shopRequest, type ShopBrand } from '@/lib/showroom';
import type { SharedPageProps } from '@/types/curate';

interface VisitSummary {
    id: number;
    customer_code: string;
    budget_label: string;
    preferred_colour: string | null;
    preferred_category: string | null;
    status: string;
    trial_room?: string | null;
    trial_room_status?: 'none' | 'queued' | 'ready' | 'in_room';
    cart_count: number;
    liked_count: number;
    unread_count: number;
    last_active_at: string | null;
}

interface FloorItem {
    id: number;
    product_id: number;
    code: string;
    name: string;
    category: string;
    colour: string | null;
    rack: string | null;
    price_inr: number;
    photo_url: string;
    liked: boolean;
    in_cart: boolean;
    salesman_status: 'pending' | 'fetching' | 'ready' | 'tried' | 'sold';
}

interface FloorMessage {
    id: number;
    sender_type: 'customer' | 'salesman';
    sender_label: string;
    body: string;
    created_at: string | null;
    product: {
        id: number;
        code: string;
        name: string;
        colour: string | null;
        rack: string | null;
        price_inr: number;
        photo_url: string;
    } | null;
}

interface VisitDetail {
    id: number;
    customer_code: string;
    budget_label: string;
    preferred_colour: string | null;
    preferred_category: string | null;
    status: string;
    trial_room?: string | null;
    trial_room_status?: 'none' | 'queued' | 'ready' | 'in_room';
    last_active_at: string | null;
    cart_items: FloorItem[];
    liked_items: FloorItem[];
    messages: FloorMessage[];
}

interface InventoryOption {
    id: number;
    code: string;
    name: string;
    colour: string | null;
    rack: string | null;
    price_inr: number;
}

interface PendingPhotoItem {
    code: string;
    barcode: string | null;
    name: string;
    rack: string | null;
    price_inr: number;
    photo_url: string;
}

interface CatalogueManageItem {
    id: number;
    code: string;
    name: string;
    category: string;
    colour: string | null;
    rack: string | null;
    price_inr: number;
    available: boolean;
    photo_url: string;
}

interface Props {
    shop: ShopBrand;
    shopId?: number;
    owner: boolean;
    visits: VisitSummary[];
    selectedVisit: VisitDetail | null;
    inventory: InventoryOption[];
    catalogueProducts?: CatalogueManageItem[];
    pendingPhotos?: PendingPhotoItem[];
}

const ITEM_STATUSES: Array<{ value: FloorItem['salesman_status']; label: string }> = [
    { value: 'pending', label: 'Pending' },
    { value: 'fetching', label: 'Fetching' },
    { value: 'ready', label: 'Ready' },
    { value: 'tried', label: 'Tried' },
    { value: 'sold', label: 'Sold' },
];

export default function FloorDesk({
    shop,
    shopId,
    owner,
    visits: initialVisits,
    selectedVisit: initialSelected,
    inventory: initialInventory,
    catalogueProducts: initialCatalogueProducts = [],
    pendingPhotos: initialPendingPhotos = [],
}: Props) {
    const { props: shared } = usePage<SharedPageProps>();
    const [visits, setVisits] = useState<VisitSummary[]>(initialVisits);
    const [selected, setSelected] = useState<VisitDetail | null>(initialSelected);
    const [inventory, setInventory] = useState<InventoryOption[]>(initialInventory);
    const [catalogueList, setCatalogueList] = useState<CatalogueManageItem[]>(initialCatalogueProducts);
    const [catalogueManageOpen, setCatalogueManageOpen] = useState(false);
    const [catalogueSearch, setCatalogueSearch] = useState('');
    const [catalogueBusyCode, setCatalogueBusyCode] = useState<string | null>(null);
    const [catalogueNotice, setCatalogueNotice] = useState('');
    const [pendingPhotos, setPendingPhotos] = useState<PendingPhotoItem[]>(initialPendingPhotos);
    const [photoEdits, setPhotoEdits] = useState<Record<string, { name: string; price_inr: string; rack: string }>>({});
    const [photoBusyCode, setPhotoBusyCode] = useState<string | null>(null);
    const [trialRoomName, setTrialRoomName] = useState(initialSelected?.trial_room || 'Trial Cabin 1');
    const [trialBusy, setTrialBusy] = useState(false);
    const [loadingVisit, setLoadingVisit] = useState(false);
    const [msgBody, setMsgBody] = useState('');
    const [attachCode, setAttachCode] = useState('');
    const [sending, setSending] = useState(false);
    const [updatingItemId, setUpdatingItemId] = useState<number | null>(null);
    const [lookupCode, setLookupCode] = useState('');
    const [lookupError, setLookupError] = useState('');
    const [zoomItem, setZoomItem] = useState<LightboxItem | null>(null);
    const chatEndRef = useRef<HTMLDivElement>(null);
    const prevMsgCountRef = useRef<number>(initialSelected?.messages.length ?? 0);

    useEffect(() => {
        const currentCount = selected?.messages.length ?? 0;
        if (currentCount > prevMsgCountRef.current) {
            chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
        prevMsgCountRef.current = currentCount;
    }, [selected?.messages.length]);

    const toggleCatalogueVisibility = async (item: CatalogueManageItem) => {
        setCatalogueBusyCode(item.code);
        setCatalogueNotice('');
        try {
            const res = await shopRequest<{ saved: boolean; code: string; available: boolean }>(
                `${base}/products/${encodeURIComponent(item.code)}/visibility`,
                {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ available: !item.available }),
                },
            );
            setCatalogueList((prev) =>
                prev.map((row) => (row.code === item.code ? { ...row, available: res.available } : row)),
            );
            if (res.available) {
                setInventory((prev) =>
                    prev.some((i) => i.code === item.code)
                        ? prev
                        : [
                              ...prev,
                              {
                                  id: item.id,
                                  code: item.code,
                                  name: item.name,
                                  colour: item.colour,
                                  rack: item.rack,
                                  price_inr: item.price_inr,
                              },
                          ],
                );
                setCatalogueNotice(`${item.code} is now live in customer catalogue.`);
            } else {
                setInventory((prev) => prev.filter((i) => i.code !== item.code));
                setCatalogueNotice(`${item.code} is now hidden from customer catalogue.`);
            }
        } catch (ex) {
            setLookupError((ex as Error).message);
        } finally {
            setCatalogueBusyCode(null);
        }
    };

    const discardCatalogueProduct = async (item: CatalogueManageItem) => {
        if (!window.confirm(`Discard & remove listed product ${item.code} (${item.name})?`)) {
            return;
        }
        setCatalogueBusyCode(item.code);
        setCatalogueNotice('');
        try {
            await shopRequest<{ deleted: boolean; code: string }>(
                `${base}/products/${encodeURIComponent(item.code)}`,
                { method: 'DELETE' },
            );
            setCatalogueList((prev) => prev.filter((row) => row.code !== item.code));
            setInventory((prev) => prev.filter((i) => i.code !== item.code));
            setCatalogueNotice(`Discarded ${item.code} (${item.name}) from showroom catalogue.`);
        } catch (ex) {
            setLookupError((ex as Error).message);
        } finally {
            setCatalogueBusyCode(null);
        }
    };

    const filteredCatalogueList = catalogueList.filter((item) => {
        const q = catalogueSearch.trim().toLowerCase();
        if (!q) return true;
        return (
            item.code.toLowerCase().includes(q) ||
            item.name.toLowerCase().includes(q) ||
            (item.rack ?? '').toLowerCase().includes(q)
        );
    });

    const base = '/shops/' + shop.slug;

    const handleLookupCustomer = async (e: FormEvent) => {
        e.preventDefault();
        if (!lookupCode.trim()) {
            return;
        }
        setLoadingVisit(true);
        setLookupError('');
        try {
            const res = await shopRequest<{ visits: VisitSummary[]; selectedVisit: VisitDetail }>(
                `${base}/floor/lookup?code=${encodeURIComponent(lookupCode.trim())}`,
            );
            setVisits(res.visits);
            setSelected(res.selectedVisit);
        } catch (ex) {
            setLookupError((ex as Error).message);
        } finally {
            setLoadingVisit(false);
        }
    };

    const loadVisit = async (visitId: number) => {
        setLoadingVisit(true);
        try {
            const res = await shopRequest<{ visits: VisitSummary[]; selectedVisit: VisitDetail }>(
                `${base}/floor/visits/${visitId}`,
            );
            setVisits(res.visits);
            setSelected(res.selectedVisit);
        } finally {
            setLoadingVisit(false);
        }
    };

    useEffect(() => {
        if (!selected) {
            return;
        }
        setTrialRoomName(selected.trial_room || 'Trial Cabin 1');

        const refreshVisit = () => {
            void shopRequest<{ visits: VisitSummary[]; selectedVisit: VisitDetail }>(
                `${base}/floor/visits/${selected.id}`,
            )
                .then((res) => {
                    setVisits(res.visits);
                    setSelected(res.selectedVisit);
                })
                .catch(() => undefined);
        };

        const timer = window.setInterval(refreshVisit, 4000);
        const echo = shared.reverb?.enabled ? initEcho(shared.reverb) : undefined;
        const channelName = shopId ? `shop-staff.${shopId}` : '';
        if (echo && channelName) {
            echo.private(channelName).listen('.floor.updated', refreshVisit);
        }

        return () => {
            window.clearInterval(timer);
            if (echo && channelName) {
                echo.leaveChannel(`private-${channelName}`);
            }
        };
    }, [selected?.id, base, shopId, shared.reverb]);

    const updateStatus = async (itemId: number, status: FloorItem['salesman_status']) => {
        if (!selected) {
            return;
        }
        setUpdatingItemId(itemId);
        try {
            const res = await shopRequest<{ selectedVisit: VisitDetail }>(
                `${base}/floor/visits/${selected.id}/items/${itemId}`,
                {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ salesman_status: status }),
                },
            );
            setSelected(res.selectedVisit);
        } finally {
            setUpdatingItemId(null);
        }
    };

    const sendChat = async (e?: FormEvent, quickText?: string, quickProductCode?: string) => {
        e?.preventDefault();
        if (!selected) {
            return;
        }
        const text = (quickText ?? msgBody).trim();
        const code = quickProductCode ?? attachCode;
        if (!text) {
            return;
        }
        setSending(true);
        try {
            const res = await shopRequest<{ selectedVisit: VisitDetail }>(
                `${base}/floor/visits/${selected.id}/messages`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ body: text, product_code: code || null }),
                },
            );
            setSelected(res.selectedVisit);
            if (!quickText) {
                setMsgBody('');
                setAttachCode('');
            }
        } finally {
            setSending(false);
        }
    };

    const reviewPendingPhoto = async (item: PendingPhotoItem, decision: 'approve' | 'reject') => {
        setPhotoBusyCode(item.code);
        try {
            const edit = photoEdits[item.code];
            const payload: Record<string, unknown> = { decision };
            if (decision === 'approve' && edit) {
                if (edit.name.trim()) payload.name = edit.name.trim();
                if (edit.price_inr.trim() !== '') payload.price_inr = Math.max(0, Number(edit.price_inr) || 0);
                if (edit.rack.trim()) payload.rack = edit.rack.trim();
            }
            await shopRequest(`${base}/products/${item.code}/approve-photo`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            setPendingPhotos((prev) => prev.filter((p) => p.code !== item.code));
        } finally {
            setPhotoBusyCode(null);
        }
    };

    const assignTrialRoom = async (status: 'none' | 'queued' | 'ready' | 'in_room') => {
        if (!selected) return;
        setTrialBusy(true);
        try {
            const res = await shopRequest<{ visits: VisitSummary[]; selectedVisit: VisitDetail }>(
                `${base}/floor/visits/${selected.id}/trial-room`,
                {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        trial_room: status === 'none' ? null : (trialRoomName.trim() || 'Trial Cabin 1'),
                        trial_room_status: status,
                    }),
                },
            );
            setVisits(res.visits);
            setSelected(res.selectedVisit);
        } finally {
            setTrialBusy(false);
        }
    };

    return (
        <AppShell active="floor">
            <Head title={`${shop.name} • Salesman Floor Desk`} />

            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                    {owner && (
                        <Link
                            href={`${base}/owner`}
                            className="mb-1 inline-flex items-center gap-1 text-xs font-semibold text-[#8B1E3F] hover:underline"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" /> Back to Owner Dashboard
                        </Link>
                    )}
                    <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#141115]">
                        Salesman Floor Desk
                    </h1>
                    <p className="inline-flex items-center gap-1.5 text-xs text-[#6B6168]">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                        Enter Customer ID to view Cart, Likes, Shelf &amp; Chat — customer identity stays hidden.
                    </p>
                </div>

                {owner && (
                    <Link
                        href={`${base}/owner`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#141115] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2E262B]"
                    >
                        <BarChart3 className="h-3.5 w-3.5 text-[#F7DF8D]" />
                        Owner Analytics
                    </Link>
                )}
            </div>

            {/* Primary Customer ID Entry Box */}
            <form
                onSubmit={handleLookupCustomer}
                className="mb-5 flex flex-wrap items-center gap-2.5 rounded-3xl border border-[#E7DED1] bg-white p-3.5 shadow-xs"
            >
                <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8B1E3F]" />
                    <input
                        type="text"
                        value={lookupCode}
                        onChange={(e) => setLookupCode(e.target.value)}
                        placeholder="Enter Customer ID (e.g. CUST-1042 or 1042)"
                        className="w-full rounded-full border border-[#DFD4C5] bg-[#FAF7F2] py-2 pr-4 pl-10 font-mono text-xs font-semibold focus:border-[#8B1E3F] focus:outline-none"
                    />
                </div>
                <button
                    type="submit"
                    disabled={loadingVisit || !lookupCode.trim()}
                    className="rounded-full bg-[#8B1E3F] px-5 py-2 text-xs font-bold text-white hover:bg-[#6B132E] disabled:opacity-50"
                >
                    {loadingVisit ? 'Loading…' : 'Open Customer Cart'}
                </button>
                {lookupError && <p className="w-full text-xs font-medium text-red-600">{lookupError}</p>}
            </form>

            {pendingPhotos.length > 0 && (
                <section className="mb-5 rounded-3xl border border-amber-200 bg-amber-50/80 p-4 shadow-xs">
                    <div className="mb-3 flex items-center justify-between">
                        <div>
                            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
                                Customer Photo Approvals
                            </p>
                            <h2 className="text-sm font-bold text-[#141115]">
                                {pendingPhotos.length} item(s) snapped by customers awaiting Salesman / Owner approval
                            </h2>
                        </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {pendingPhotos.map((item) => {
                            const draft = photoEdits[item.code] ?? {
                                name: item.name,
                                price_inr: String(item.price_inr || ''),
                                rack: item.rack || '',
                            };
                            return (
                                <div
                                    key={item.code}
                                    className="space-y-2.5 rounded-2xl border border-amber-200 bg-white p-3"
                                >
                                    <div className="flex items-center gap-3">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setZoomItem({
                                                    title: `${item.code} · ${item.name}`,
                                                    subtitle: `${item.rack || 'Display'} · ${displayPrice(item.price_inr)}`,
                                                    generatedUrl: item.photo_url,
                                                })
                                            }
                                            className="group relative h-14 w-14 shrink-0 cursor-zoom-in overflow-hidden rounded-xl bg-[#161013]"
                                            title="Tap to zoom garment photo"
                                        >
                                            <img
                                                src={item.photo_url}
                                                alt={item.name}
                                                className="h-full w-full object-cover transition group-hover:scale-105"
                                            />
                                            <span className="absolute inset-x-0 bottom-0 bg-black/70 py-0.5 text-center text-[8px] font-bold text-white">
                                                Zoom
                                            </span>
                                        </button>
                                        <div className="min-w-0">
                                            <p className="truncate font-mono text-[11px] font-bold text-[#8B1E3F]">
                                                {item.code}
                                            </p>
                                            <p className="truncate text-xs font-bold text-[#141115]">{item.name}</p>
                                            <p className="truncate text-[11px] text-[#6B6168]">
                                                {item.rack || 'Display'} · {displayPrice(item.price_inr)}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                                        <input
                                            type="text"
                                            value={draft.name}
                                            onChange={(e) =>
                                                setPhotoEdits((prev) => ({
                                                    ...prev,
                                                    [item.code]: { ...draft, name: e.target.value },
                                                }))
                                            }
                                            placeholder="Outfit name"
                                            className="col-span-2 rounded-lg border border-[#DFD4C5] bg-[#FAF7F2] px-2 py-1"
                                        />
                                        <input
                                            type="number"
                                            min={0}
                                            value={draft.price_inr}
                                            onChange={(e) =>
                                                setPhotoEdits((prev) => ({
                                                    ...prev,
                                                    [item.code]: { ...draft, price_inr: e.target.value },
                                                }))
                                            }
                                            placeholder="Price ₹"
                                            className="rounded-lg border border-[#DFD4C5] bg-[#FAF7F2] px-2 py-1"
                                        />
                                        <input
                                            type="text"
                                            value={draft.rack}
                                            onChange={(e) =>
                                                setPhotoEdits((prev) => ({
                                                    ...prev,
                                                    [item.code]: { ...draft, rack: e.target.value },
                                                }))
                                            }
                                            placeholder="Rack / Shelf"
                                            className="rounded-lg border border-[#DFD4C5] bg-[#FAF7F2] px-2 py-1"
                                        />
                                    </div>
                                    <div className="flex gap-1.5">
                                        <button
                                            type="button"
                                            disabled={photoBusyCode === item.code}
                                            onClick={() => void reviewPendingPhoto(item, 'approve')}
                                            className="flex-1 rounded-full bg-emerald-700 px-3 py-1 text-[11px] font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                                        >
                                            Approve &amp; Publish
                                        </button>
                                        <button
                                            type="button"
                                            disabled={photoBusyCode === item.code}
                                            onClick={() => void reviewPendingPhoto(item, 'reject')}
                                            className="rounded-full border border-red-300 bg-white px-3 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                                        >
                                            Discard
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            {/* Salesman Listed Catalogue Control: Hide / Unhide or Discard Products */}
            <section className="mb-5 rounded-3xl border border-[#E7DED1] bg-white p-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <Grid2x2 className="h-4 w-4 text-[#8B1E3F]" />
                        <div>
                            <h2 className="text-sm font-bold text-[#141115]">
                                Showroom Catalogue Products ({catalogueList.length})
                            </h2>
                            <p className="text-[11px] text-[#6B6168]">
                                Hide out-of-stock / floor pieces from customers or discard discontinued items
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setCatalogueManageOpen((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD4C5] bg-[#FAF7F2] px-3.5 py-1.5 text-xs font-bold text-[#141115] hover:border-[#8B1E3F]"
                    >
                        {catalogueManageOpen ? (
                            <>
                                Hide List <ChevronUp className="h-3.5 w-3.5" />
                            </>
                        ) : (
                            <>
                                Manage Hide / Discard <ChevronDown className="h-3.5 w-3.5" />
                            </>
                        )}
                    </button>
                </div>

                {catalogueNotice && (
                    <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                        {catalogueNotice}
                    </p>
                )}

                {catalogueManageOpen && (
                    <div className="mt-3 space-y-3 border-t border-[#EFE7DA] pt-3">
                        <input
                            type="search"
                            value={catalogueSearch}
                            onChange={(e) => setCatalogueSearch(e.target.value)}
                            placeholder="Search listed products by code, name or rack..."
                            className="w-full rounded-full border border-[#DFD4C5] bg-[#FAF7F2] px-4 py-2 text-xs focus:border-[#8B1E3F] focus:outline-none"
                        />

                        {filteredCatalogueList.length === 0 ? (
                            <p className="py-4 text-center text-xs text-[#6B6168]">No matching catalogue products.</p>
                        ) : (
                            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                                {filteredCatalogueList.map((item) => {
                                    const busy = catalogueBusyCode === item.code;
                                    return (
                                        <div
                                            key={item.code}
                                            className="flex flex-col justify-between gap-2 rounded-2xl border border-[#E7DED1] bg-[#FAF7F2] p-3"
                                        >
                                            <div className="flex items-center gap-2.5">
                                                <img
                                                    src={item.photo_url}
                                                    alt={item.name}
                                                    className="h-12 w-12 shrink-0 rounded-xl bg-white object-cover"
                                                />
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center justify-between gap-1">
                                                        <span className="truncate font-mono text-[11px] font-bold text-[#8B1E3F]">
                                                            {item.code}
                                                        </span>
                                                        <span
                                                            className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                                                                item.available
                                                                    ? 'bg-emerald-100 text-emerald-900'
                                                                    : 'bg-stone-200 text-stone-700'
                                                            }`}
                                                        >
                                                            {item.available ? 'Listed' : 'Hidden'}
                                                        </span>
                                                    </div>
                                                    <p className="truncate text-xs font-bold text-[#141115]">
                                                        {item.name}
                                                    </p>
                                                    <p className="truncate text-[11px] text-[#6B6168]">
                                                        {displayPrice(item.price_inr)}
                                                        {item.rack ? ` · ${item.rack}` : ''}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex gap-1.5">
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() => void toggleCatalogueVisibility(item)}
                                                    className={`inline-flex flex-1 items-center justify-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold ${
                                                        item.available
                                                            ? 'border border-[#D5C9B8] bg-white text-[#141115] hover:border-[#8B1E3F]'
                                                            : 'bg-emerald-700 text-white hover:bg-emerald-800'
                                                    } disabled:opacity-50`}
                                                >
                                                    {item.available ? (
                                                        <>
                                                            <EyeOff className="h-3 w-3" /> Hide
                                                        </>
                                                    ) : (
                                                        <>
                                                            <Eye className="h-3 w-3" /> Show
                                                        </>
                                                    )}
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() => void discardCatalogueProduct(item)}
                                                    className="inline-flex items-center gap-1 rounded-full border border-red-300 bg-white px-3 py-1 text-[11px] font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                                                >
                                                    <Trash2 className="h-3 w-3" /> Discard
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}
            </section>

            {visits.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-[#D8CBB9] bg-white p-12 text-center text-sm text-[#6B6168]">
                    No verified in-store customers yet. Ask a customer to scan the shop QR at{' '}
                    <span className="font-mono font-bold text-[#8B1E3F]">/s/{shop.slug}</span>.
                </div>
            ) : (
                <div className="grid gap-5 lg:grid-cols-12">
                    {/* Left Column: Customer Unique Codes Only */}
                    <aside className="space-y-2 rounded-3xl border border-[#E7DED1] bg-white p-4 shadow-xs lg:col-span-4">
                        <h2 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#5B5258]">
                            Active Customer IDs ({visits.length})
                        </h2>
                        <div className="space-y-2">
                            {visits.map((v) => {
                                const active = selected?.id === v.id;
                                return (
                                    <button
                                        key={v.id}
                                        type="button"
                                        onClick={() => void loadVisit(v.id)}
                                        className={`w-full rounded-2xl border p-3 text-left transition ${
                                            active
                                                ? 'border-[#8B1E3F] bg-[#8B1E3F] text-white shadow-xs'
                                                : 'border-[#E7DED1] bg-[#FAF7F2] text-[#141115] hover:border-[#8B1E3F]'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="inline-flex items-center gap-1.5 font-mono text-sm font-bold">
                                                <UserCheck className="h-4 w-4" />
                                                {v.customer_code}
                                            </span>
                                            {v.unread_count > 0 && (
                                                <span
                                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                                        active
                                                            ? 'bg-[#F7DF8D] text-[#141115]'
                                                            : 'bg-[#8B1E3F] text-white'
                                                    }`}
                                                >
                                                    {v.unread_count} new
                                                </span>
                                            )}
                                        </div>

                                        <p className={`mt-1 text-xs ${active ? 'text-white/90' : 'text-[#5B5258]'}`}>
                                            {v.budget_label}
                                            {v.preferred_colour ? ` · ${v.preferred_colour}` : ''}
                                        </p>

                                        <div className="mt-2 flex items-center gap-3 text-[11px] font-semibold">
                                            <span className="inline-flex items-center gap-1">
                                                <ShoppingBag className="h-3 w-3" /> {v.cart_count} cart
                                            </span>
                                            <span className="inline-flex items-center gap-1">
                                                <Heart className="h-3 w-3" /> {v.liked_count} liked
                                            </span>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </aside>

                    {/* Right Column: Selected Customer Items (Shelf + Product ID) + Interactive Chat */}
                    <div className="space-y-5 lg:col-span-8">
                        {selected && (
                            <>
                                {/* Customer Pass Preferences Bar (Zero PII) */}
                                <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#E7DED1] bg-white p-4 shadow-xs">
                                    <div>
                                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#8B1E3F]">
                                            Serving Customer Code
                                        </p>
                                        <h2 className="font-mono text-xl font-bold text-[#141115]">
                                            {selected.customer_code}
                                        </h2>
                                    </div>
                                    <div className="flex flex-wrap gap-2 text-xs font-semibold">
                                        <span className="rounded-full bg-[#FAF7F2] px-3 py-1 text-[#4F474C]">
                                            Budget: {selected.budget_label}
                                        </span>
                                        {selected.preferred_colour && (
                                            <span className="rounded-full bg-[#FAF7F2] px-3 py-1 text-[#4F474C]">
                                                Colour: {selected.preferred_colour}
                                            </span>
                                        )}
                                        {selected.preferred_category && (
                                            <span className="rounded-full bg-[#FAF7F2] px-3 py-1 capitalize text-[#4F474C]">
                                                {selected.preferred_category.replace('_', ' ')}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Trial Room Queue & Cabin Assignment */}
                                <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#E7DED1] bg-white px-4 py-3 shadow-xs">
                                    <div className="flex items-center gap-2 text-xs font-bold text-[#141115]">
                                        <DoorOpen className="h-4 w-4 text-[#8B1E3F]" />
                                        <span>Trial Cabin Assignment</span>
                                        <select
                                            value={trialRoomName}
                                            onChange={(e) => setTrialRoomName(e.target.value)}
                                            className="rounded-lg border border-[#DFD4C5] bg-[#FAF7F2] px-2.5 py-1 text-xs font-semibold"
                                        >
                                            <option value="Trial Cabin 1">Trial Cabin 1</option>
                                            <option value="Trial Cabin 2">Trial Cabin 2</option>
                                            <option value="Trial Cabin 3">Trial Cabin 3</option>
                                            <option value="Bridal Mirror Lounge">Bridal Mirror Lounge</option>
                                        </select>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {(
                                            [
                                                { id: 'queued', label: 'Queue' },
                                                { id: 'ready', label: 'Ready Now' },
                                                { id: 'in_room', label: 'Inside Cabin' },
                                                { id: 'none', label: 'Clear' },
                                            ] as const
                                        ).map((opt) => (
                                            <button
                                                key={opt.id}
                                                type="button"
                                                disabled={trialBusy}
                                                onClick={() => void assignTrialRoom(opt.id)}
                                                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                                                    (selected.trial_room_status || 'none') === opt.id
                                                        ? opt.id === 'ready'
                                                            ? 'bg-emerald-700 text-white'
                                                            : 'bg-[#141115] text-white'
                                                        : 'border border-[#DFD4C5] bg-[#FAF7F2] text-[#4F474C] hover:border-[#8B1E3F]'
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </section>

                                {loadingVisit && (
                                    <p className="text-xs text-[#6B6168]">Refreshing customer tray…</p>
                                )}

                                {/* Cart Items (Priority Shelf Pulls) */}
                                <section className="rounded-3xl border border-[#E7DED1] bg-white p-5 shadow-xs">
                                    <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#141115]">
                                        <ShoppingBag className="h-4 w-4 text-[#8B1E3F]" />
                                        In Customer Cart ({selected.cart_items.length})
                                    </h3>

                                    {selected.cart_items.length === 0 ? (
                                        <p className="text-xs text-[#6B6168]">
                                            No items added to cart yet. Suggest items below or check Liked pieces.
                                        </p>
                                    ) : (
                                        <div className="space-y-3">
                                            {selected.cart_items.map((item) => (
                                                <div
                                                    key={item.id}
                                                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7DED1] bg-[#FAF7F2] p-3"
                                                >
                                                    <div className="flex min-w-0 items-center gap-3">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setZoomItem({
                                                                    title: `${item.code} · ${item.name}`,
                                                                    subtitle: `${item.rack || 'Main Display'} · ${rupees(item.price_inr)}`,
                                                                    generatedUrl: item.photo_url,
                                                                })
                                                            }
                                                            className="group relative h-14 w-14 shrink-0 cursor-zoom-in overflow-hidden rounded-xl bg-white"
                                                            title="Tap to zoom garment photo"
                                                        >
                                                            <img
                                                                src={item.photo_url}
                                                                alt={item.name}
                                                                className="h-full w-full object-cover transition group-hover:scale-105"
                                                            />
                                                            <span className="absolute right-1 bottom-1 rounded-full bg-black/70 p-0.5 text-white">
                                                                <Maximize2 className="h-2.5 w-2.5" />
                                                            </span>
                                                        </button>
                                                        <div className="min-w-0">
                                                            <p className="text-sm font-bold text-[#141115]">
                                                                {item.name}
                                                            </p>
                                                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                                                                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 font-mono font-bold text-[#8B1E3F]">
                                                                    <Tag className="h-3 w-3" />
                                                                    ID #{item.product_id} · {item.code}
                                                                </span>
                                                                <span className="inline-flex items-center gap-1 rounded-full bg-[#141115] px-2.5 py-0.5 font-bold text-[#F7DF8D]">
                                                                    <MapPin className="h-3 w-3" />
                                                                    {item.rack || 'Main Display'}
                                                                </span>
                                                                <span className="font-semibold text-[#4F474C]">
                                                                    {rupees(item.price_inr)}
                                                                    {item.colour ? ` · ${item.colour}` : ''}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        {ITEM_STATUSES.map((s) => (
                                                            <button
                                                                key={s.value}
                                                                type="button"
                                                                disabled={updatingItemId === item.id}
                                                                onClick={() => void updateStatus(item.id, s.value)}
                                                                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                                                                    item.salesman_status === s.value
                                                                        ? 'bg-[#8B1E3F] text-white'
                                                                        : 'border border-[#DFD4C5] bg-white text-[#4F474C] hover:border-[#8B1E3F]'
                                                                }`}
                                                            >
                                                                {s.label}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </section>

                                {/* Liked Items (With Shelf & Unique Product ID) */}
                                <section className="rounded-3xl border border-[#E7DED1] bg-white p-5 shadow-xs">
                                    <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#141115]">
                                        <Heart className="h-4 w-4 text-[#8B1E3F]" />
                                        Liked by {selected.customer_code} ({selected.liked_items.length})
                                    </h3>

                                    {selected.liked_items.length === 0 ? (
                                        <p className="text-xs text-[#6B6168]">No liked items yet.</p>
                                    ) : (
                                        <div className="grid gap-3 sm:grid-cols-2">
                                            {selected.liked_items.map((item) => (
                                                <div
                                                    key={item.id}
                                                    className="flex items-center justify-between gap-3 rounded-2xl border border-[#E7DED1] bg-[#FAF7F2] p-3"
                                                >
                                                    <div className="flex min-w-0 items-center gap-2.5">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setZoomItem({
                                                                    title: `${item.code} · ${item.name}`,
                                                                    subtitle: `${item.rack || 'Main Display'} · ${rupees(item.price_inr)}`,
                                                                    generatedUrl: item.photo_url,
                                                                })
                                                            }
                                                            className="group relative h-12 w-12 shrink-0 cursor-zoom-in overflow-hidden rounded-xl bg-white"
                                                            title="Tap to zoom garment photo"
                                                        >
                                                            <img
                                                                src={item.photo_url}
                                                                alt={item.name}
                                                                className="h-full w-full object-cover transition group-hover:scale-105"
                                                            />
                                                            <span className="absolute right-1 bottom-1 rounded-full bg-black/70 p-0.5 text-white">
                                                                <Maximize2 className="h-2.5 w-2.5" />
                                                            </span>
                                                        </button>
                                                        <div className="min-w-0">
                                                            <p className="truncate text-xs font-bold text-[#141115]">
                                                                {item.name}
                                                            </p>
                                                            <p className="font-mono text-[11px] font-semibold text-[#8B1E3F]">
                                                                #{item.product_id} · {item.code}
                                                            </p>
                                                            <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#141115]">
                                                                <MapPin className="h-3 w-3 text-[#8B1E3F]" />
                                                                {item.rack || 'Main Display'}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            void sendChat(
                                                                undefined,
                                                                `Pulling ${item.code} (${item.name}) from ${item.rack || 'display'} for you!`,
                                                                item.code,
                                                            )
                                                        }
                                                        title="Send card in chat"
                                                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#8B1E3F] hover:bg-[#F7EBEF]"
                                                    >
                                                        <PackageCheck className="h-3 w-3" /> Send Card
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </section>

                                {/* Interactive Salesman <-> Customer Chat */}
                                <section className="flex h-[420px] flex-col overflow-hidden rounded-3xl border border-[#E7DED1] bg-white shadow-xs">
                                    <div className="flex items-center justify-between border-b border-[#E7DED1] bg-[#FAF7F2] px-5 py-3">
                                        <div className="flex items-center gap-2">
                                            <MessageSquare className="h-4 w-4 text-[#8B1E3F]" />
                                            <h3 className="text-sm font-bold text-[#141115]">
                                                Live Floor Chat with {selected.customer_code}
                                            </h3>
                                        </div>
                                        <span className="text-[11px] text-[#6B6168]">Auto-syncs every 4s</span>
                                    </div>

                                    <div className="flex-1 space-y-2.5 overflow-y-auto bg-[#F8F4EE] p-4">
                                        {selected.messages.length === 0 ? (
                                            <p className="py-12 text-center text-xs text-[#6B6168]">
                                                No messages yet. Say hello or share a shelf recommendation below.
                                            </p>
                                        ) : (
                                            selected.messages.map((msg) => (
                                                <div
                                                    key={msg.id}
                                                    className={`flex flex-col ${
                                                        msg.sender_type === 'salesman' ? 'items-end' : 'items-start'
                                                    }`}
                                                >
                                                    <div
                                                        className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-xs shadow-xs ${
                                                            msg.sender_type === 'salesman'
                                                                ? 'bg-[#141115] text-white'
                                                                : 'border border-[#E7DED1] bg-white text-[#141115]'
                                                        }`}
                                                    >
                                                        <div className="mb-0.5 flex items-center justify-between gap-3">
                                                            <p className="text-[10px] font-bold opacity-75">
                                                                {msg.sender_label}
                                                            </p>
                                                            {msg.created_at && (
                                                                <span className="text-[9px] opacity-65">
                                                                    {new Date(msg.created_at).toLocaleTimeString([], {
                                                                        hour: '2-digit',
                                                                        minute: '2-digit',
                                                                    })}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="whitespace-pre-wrap leading-relaxed">{msg.body}</p>
                                                        {msg.product && (
                                                            <ChatMediaCard
                                                                product={msg.product}
                                                                compact
                                                            />
                                                        )}
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                        <div ref={chatEndRef} />
                                    </div>

                                    <form
                                        onSubmit={(e) => void sendChat(e)}
                                        className="space-y-2 border-t border-[#E7DED1] bg-white p-3"
                                    >
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <select
                                                value={attachCode}
                                                onChange={(e) => setAttachCode(e.target.value)}
                                                className="max-w-[240px] rounded-xl border border-[#DFD4C5] bg-[#FAF7F2] px-2.5 py-1.5 text-xs"
                                            >
                                                <option value="">Attach piece from shelf (optional)</option>
                                                {inventory.map((item) => (
                                                    <option key={item.code} value={item.code}>
                                                        {item.code} · {item.name} ({item.rack || 'Display'})
                                                    </option>
                                                ))}
                                            </select>
                                            {[
                                                'Your selected items are ready at the trial counter!',
                                                'Pulling this piece from the rack right now.',
                                                'Similar darker & lighter shades are also available!',
                                            ].map((quickReply) => (
                                                <button
                                                    key={quickReply}
                                                    type="button"
                                                    onClick={() => void sendChat(undefined, quickReply)}
                                                    className="rounded-full bg-[#FAF7F2] px-2.5 py-1 text-[10px] font-semibold text-[#4F474C] hover:bg-[#F3ECE2]"
                                                >
                                                    {quickReply}
                                                </button>
                                            ))}
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <input
                                                type="text"
                                                value={msgBody}
                                                onChange={(e) => setMsgBody(e.target.value)}
                                                placeholder={`Reply to ${selected.customer_code}...`}
                                                className="flex-1 rounded-full border border-[#DFD4C5] bg-[#FAF7F2] px-4 py-2 text-xs focus:border-[#8B1E3F] focus:outline-none"
                                            />
                                            <button
                                                type="submit"
                                                disabled={sending || !msgBody.trim()}
                                                className="inline-flex items-center gap-1 rounded-full bg-[#8B1E3F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6B132E] disabled:opacity-50"
                                            >
                                                <Send className="h-3.5 w-3.5" /> Send
                                            </button>
                                        </div>
                                    </form>
                                </section>
                            </>
                        )}
                    </div>
                </div>
            )}

            <ImageLightbox
                items={zoomItem ? [zoomItem] : []}
                activeIndex={zoomItem ? 0 : null}
                onClose={() => setZoomItem(null)}
            />
        </AppShell>
    );
}
