import { Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Camera,
    Sparkles,
    Trash2,
    ShieldCheck,
    Share2,
    Clock,
    AlertTriangle,
    ArrowRight,
    Maximize2,
    Wand2,
    Plus,
    ChevronDown,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import AppShell from '@/components/AppShell';
import AskAiModal from '@/components/AskAiModal';
import CameraCaptureModal, { type CameraTarget } from '@/components/CameraCaptureModal';
import ImageLightbox, { type LightboxItem } from '@/components/ImageLightbox';
import ShareModal from '@/components/ShareModal';
import { useTranslations } from '@/i18n/translations';
import type { ActiveCampaignOption, LookItem, PersonalPhotoItem, SharedPageProps } from '@/types/curate';

interface StudioProps {
    personalPhotos: PersonalPhotoItem[];
    looks: LookItem[];
    activeCampaigns: ActiveCampaignOption[];
}

export default function StudioIndex({ personalPhotos, looks, activeCampaigns }: StudioProps) {
    const { locale } = usePage<SharedPageProps>().props;
    const t = useTranslations(locale);

    const [shareLookIds, setShareLookIds] = useState<string[]>([]);
    const [shareOpen, setShareOpen] = useState(false);
    const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
    const [lightboxItems, setLightboxItems] = useState<LightboxItem[]>([]);
    const [askAiLook, setAskAiLook] = useState<LookItem | null>(null);
    const [cameraOpen, setCameraOpen] = useState(false);
    const [cameraTarget, setCameraTarget] = useState<CameraTarget>('self');
    const [savingCameraSelf, setSavingCameraSelf] = useState(false);
    const [productPreviewUrl, setProductPreviewUrl] = useState<string | null>(null);
    const [showUploadPhoto, setShowUploadPhoto] = useState(personalPhotos.length === 0);
    const [showOptionalDetails, setShowOptionalDetails] = useState(false);
    const productFileRef = useRef<HTMLInputElement | null>(null);

    const lookLightboxItems: LightboxItem[] = looks.slice(0, 6).map((look) => ({
        id: look.id,
        title: look.title,
        subtitle: [look.shop_name, look.price_inr !== null ? `₹${look.price_inr.toLocaleString('en-IN')}` : null]
            .filter(Boolean)
            .join(' • '),
        generatedUrl: look.generated_image_url || look.product_image_url,
        userPhotoUrl: look.personal_photo_url ?? null,
        sourceUrl: look.product_image_url,
    }));

    const photoForm = useForm<{
        photo: File | null;
        label: string;
        consent_confirmed: boolean;
        consent_subject_type: 'self' | 'other_consenting_person';
    }>({
        photo: null,
        label: 'My Bridal Trial Photo',
        consent_confirmed: true,
        consent_subject_type: 'self',
    });

    const lookForm = useForm<{
        personal_photo_id: string;
        product_photo: File | null;
        title: string;
        category: string;
        shop_name: string;
        price_inr: string;
        notes: string;
    }>({
        personal_photo_id: personalPhotos[0]?.id || '',
        product_photo: null,
        title: '',
        category: 'auto',
        shop_name: '',
        price_inr: '',
        notes: '',
    });

    useEffect(() => {
        const stillExists = personalPhotos.some((p) => p.id === lookForm.data.personal_photo_id);
        if (!stillExists) {
            lookForm.setData('personal_photo_id', personalPhotos[0]?.id || '');
        }
    }, [personalPhotos]);

    // Poll any pending/processing looks cleanly
    useEffect(() => {
        const hasPending = looks.some(
            (l) => l.generation_status === 'pending' || l.generation_status === 'processing',
        );
        if (!hasPending) return;

        const timer = window.setInterval(() => {
            router.reload({ only: ['looks'] });
        }, 2500);

        return () => window.clearInterval(timer);
    }, [looks]);

    useEffect(() => {
        return () => {
            if (productPreviewUrl) {
                URL.revokeObjectURL(productPreviewUrl);
            }
        };
    }, [productPreviewUrl]);

    const updateProductPreview = (file: File | null) => {
        setProductPreviewUrl((prev) => {
            if (prev) {
                URL.revokeObjectURL(prev);
            }
            return file ? URL.createObjectURL(file) : null;
        });
    };

    const handleCaptureSelf = (file: File, label: string, keepOpenForClothing: boolean) => {
        setSavingCameraSelf(true);
        router.post(
            '/personal-photos',
            {
                photo: file,
                label,
                consent_confirmed: true,
                consent_subject_type: 'self',
            },
            {
                forceFormData: true,
                preserveScroll: true,
                preserveState: true,
                onSuccess: (page) => {
                    const updated = (page.props as unknown as StudioProps).personalPhotos;
                    if (updated?.[0]) {
                        lookForm.setData('personal_photo_id', updated[0].id);
                    }
                    if (!keepOpenForClothing) {
                        setCameraOpen(false);
                    }
                },
                onFinish: () => setSavingCameraSelf(false),
            },
        );
    };

    const handleCaptureClothing = (file: File, keepOpenForSelf: boolean) => {
        lookForm.setData((prev) => ({
            ...prev,
            product_photo: file,
            title: prev.title.trim() ? prev.title : `Camera Look ${looks.length + 1}`,
        }));
        updateProductPreview(file);
        if (productFileRef.current) {
            try {
                const dt = new DataTransfer();
                dt.items.add(file);
                productFileRef.current.files = dt.files;
            } catch {
                // Browser blocks programmatic FileList assignment; form still submits File object.
            }
        }
        if (!keepOpenForSelf) {
            setCameraOpen(false);
        }
    };

    const submitPhoto = (e: FormEvent) => {
        e.preventDefault();
        photoForm.post('/personal-photos', {
            forceFormData: true,
            onSuccess: (page) => {
                photoForm.reset('photo');
                const updated = (page.props as unknown as StudioProps).personalPhotos;
                if (updated?.[0]) {
                    lookForm.setData('personal_photo_id', updated[0].id);
                }
                setShowUploadPhoto(false);
            },
        });
    };

    const submitLook = (e: FormEvent) => {
        e.preventDefault();
        lookForm.post('/looks', {
            forceFormData: true,
            onSuccess: () => {
                lookForm.reset('product_photo', 'title', 'shop_name', 'price_inr', 'notes');
                updateProductPreview(null);
                if (productFileRef.current) {
                    productFileRef.current.value = '';
                }
            },
        });
    };

    return (
        <AppShell active="studio">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#141115] sm:text-3xl">
                        Virtual Try-On Studio
                    </h1>
                    <p className="text-xs text-[#6B6168] sm:text-sm">
                        Pick your model photo, add any outfit, and preview your look.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            setCameraTarget('self');
                            setCameraOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#6B132E]"
                    >
                        <Camera className="h-3.5 w-3.5" />
                        Camera (Self & Clothing)
                    </button>
                    <Link
                        href="/mytray"
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD4C5] bg-white px-4 py-2 text-xs font-semibold text-[#141115] hover:border-[#8B1E3F]"
                    >
                        MyTray ({looks.length})
                        <ArrowRight className="h-3.5 w-3.5 text-[#8B1E3F]" />
                    </Link>
                </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-12">
                {/* Step 1: Personal Photo Vault */}
                <section className="space-y-4 rounded-3xl border border-[#E7DED1] bg-white p-5 shadow-xs lg:col-span-5">
                    <div className="flex items-center justify-between gap-2">
                        <div>
                            <span className="text-[11px] font-bold tracking-wider text-[#8B1E3F] uppercase">
                                Step 1 • Your Photo
                            </span>
                            <h2 className="text-base font-bold text-[#141115]">
                                {personalPhotos.length > 0 ? 'Choose Model Photo' : t('uploadPersonalPhoto')}
                            </h2>
                        </div>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => {
                                    setCameraTarget('self');
                                    setCameraOpen(true);
                                }}
                                className="inline-flex items-center gap-1 rounded-full bg-[#F7EBEF] px-2.5 py-1 text-[11px] font-semibold text-[#8B1E3F] hover:bg-[#EFDCE3]"
                            >
                                <Camera className="h-3 w-3" /> Camera
                            </button>
                            {personalPhotos.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setShowUploadPhoto((v) => !v)}
                                    className="inline-flex items-center gap-1 rounded-full border border-[#DFD4C5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141115] hover:border-[#8B1E3F]"
                                >
                                    <Plus className="h-3 w-3" /> {showUploadPhoto ? 'Hide' : 'Upload'}
                                </button>
                            )}
                        </div>
                    </div>

                    {personalPhotos.length > 0 && (
                        <div className="grid grid-cols-3 gap-2">
                            {personalPhotos.map((photo, pIdx) => {
                                const selected = lookForm.data.personal_photo_id === photo.id;
                                const photoLightboxItems: LightboxItem[] = personalPhotos.map((p) => ({
                                    id: p.id,
                                    title: p.label,
                                    subtitle: 'Personal Base Photo',
                                    generatedUrl: p.url,
                                }));
                                return (
                                    <div
                                        key={photo.id}
                                        className={`group relative overflow-hidden rounded-2xl border transition ${
                                            selected
                                                ? 'border-[#8B1E3F] ring-2 ring-[#8B1E3F]/20'
                                                : 'border-[#E7DED1] hover:border-[#CBBBA6]'
                                        }`}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => lookForm.setData('personal_photo_id', photo.id)}
                                            className="block w-full text-left"
                                        >
                                            <div className="h-28 w-full bg-[#161013]">
                                                <img
                                                    src={photo.url}
                                                    alt={photo.label}
                                                    className="h-full w-full object-contain"
                                                />
                                            </div>
                                            <div className="flex items-center justify-between bg-white px-2 py-1.5">
                                                <p className="truncate text-[11px] font-semibold text-[#141115]">
                                                    {photo.label}
                                                </p>
                                                {selected && (
                                                    <span className="h-2 w-2 shrink-0 rounded-full bg-[#8B1E3F]" />
                                                )}
                                            </div>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setLightboxItems(photoLightboxItems);
                                                setLightboxIndex(pIdx);
                                            }}
                                            title="Zoom photo"
                                            className="absolute top-1.5 left-1.5 rounded-full bg-black/65 p-1 text-white opacity-0 transition group-hover:opacity-100"
                                        >
                                            <Maximize2 className="h-3 w-3" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => router.delete(`/personal-photos/${photo.id}`)}
                                            title="Delete permanently"
                                            className="absolute top-1.5 right-1.5 rounded-full bg-black/65 p-1 text-white opacity-0 transition group-hover:opacity-100"
                                        >
                                            <Trash2 className="h-3 w-3" />
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {showUploadPhoto && (
                        <form onSubmit={submitPhoto} className="space-y-3 rounded-2xl border border-[#E7DED1] bg-[#FAF7F2] p-3.5">
                            <p className="flex items-center gap-1.5 text-[11px] text-[#5B5258]">
                                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                                {t('privacyPromise')}
                            </p>
                            <input
                                type="text"
                                placeholder="Photo label (e.g. Model 1)"
                                value={photoForm.data.label}
                                onChange={(e) => photoForm.setData('label', e.target.value)}
                                className="w-full rounded-xl border border-[#DFD4C5] bg-white px-3 py-2 text-xs"
                                required
                            />
                            <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={(e) => photoForm.setData('photo', e.target.files?.[0] || null)}
                                className="block w-full rounded-xl border border-dashed border-[#CBBBA6] bg-white p-2 text-xs file:mr-3 file:rounded-full file:border-0 file:bg-[#8B1E3F] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-white"
                                required
                            />
                            {photoForm.errors.photo && (
                                <p className="text-xs text-red-600">{photoForm.errors.photo}</p>
                            )}
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <select
                                    value={photoForm.data.consent_subject_type}
                                    onChange={(e) =>
                                        photoForm.setData(
                                            'consent_subject_type',
                                            e.target.value as 'self' | 'other_consenting_person',
                                        )
                                    }
                                    className="rounded-xl border border-[#DFD4C5] bg-white px-2.5 py-1.5 text-xs"
                                >
                                    <option value="self">Photo of myself</option>
                                    <option value="other_consenting_person">Consenting person</option>
                                </select>
                                <label className="flex items-center gap-1.5 text-[11px] font-medium text-[#4F474C]">
                                    <input
                                        type="checkbox"
                                        checked={photoForm.data.consent_confirmed}
                                        onChange={(e) => photoForm.setData('consent_confirmed', e.target.checked)}
                                        className="rounded text-[#8B1E3F]"
                                        required
                                    />
                                    Consent confirmed
                                </label>
                            </div>
                            <button
                                type="submit"
                                disabled={photoForm.processing}
                                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#141115] py-2 text-xs font-semibold text-white transition hover:bg-[#2E262B] disabled:opacity-50"
                            >
                                <Camera className="h-3.5 w-3.5" />
                                {photoForm.processing ? 'Saving…' : 'Save Photo'}
                            </button>
                        </form>
                    )}
                </section>

                {/* Step 2: Capture Product & Generate Look */}
                <section className="space-y-5 rounded-3xl border border-[#E7DED1] bg-white p-6 shadow-xs lg:col-span-7">
                    <div>
                        <span className="text-[11px] font-bold tracking-wider text-[#8B1E3F] uppercase">
                            Step 2 • Capture Product & Generate Look
                        </span>
                        <h2 className="text-lg font-bold text-[#141115]">{t('generateLook')}</h2>
                    </div>

                    <form onSubmit={submitLook} className="space-y-4">
                        {(() => {
                            const selectedModel =
                                personalPhotos.find((photo) => photo.id === lookForm.data.personal_photo_id) ??
                                personalPhotos[0] ??
                                null;

                            return (
                                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E7DED1] bg-[#FAF7F2] px-3.5 py-2.5">
                                    <div className="flex items-center gap-3">
                                        {selectedModel ? (
                                            <img
                                                src={selectedModel.url}
                                                alt={selectedModel.label}
                                                className="h-10 w-10 rounded-xl border border-[#DFD4C5] object-cover"
                                            />
                                        ) : (
                                            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-dashed border-[#CBBBA6] text-[10px] text-[#7A7077]">
                                                None
                                            </div>
                                        )}
                                        <div>
                                            <p className="text-[11px] font-bold tracking-wide text-[#8B1E3F] uppercase">
                                                Using Person / Model Photo
                                            </p>
                                            <p className="text-xs text-[#4F474C]">
                                                {selectedModel
                                                    ? selectedModel.label
                                                    : 'Upload a base photo in Step 1 first'}
                                            </p>
                                        </div>
                                    </div>
                                    {personalPhotos.length > 0 && (
                                        <select
                                            aria-label="Using Person / Model Photo"
                                            value={lookForm.data.personal_photo_id || selectedModel?.id || ''}
                                            onChange={(e) => lookForm.setData('personal_photo_id', e.target.value)}
                                            className="rounded-xl border border-[#DFD4C5] bg-white px-3 py-1.5 text-xs font-semibold text-[#141115]"
                                        >
                                            {personalPhotos.map((photo) => (
                                                <option key={photo.id} value={photo.id}>
                                                    {photo.label}
                                                </option>
                                            ))}
                                        </select>
                                    )}
                                </div>
                            );
                        })()}

                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <label className="mb-1 block text-xs font-semibold text-[#4F474C]">Look Name</label>
                                <input
                                    type="text"
                                    placeholder="e.g. Look 01 — Red Banarasi Silk Saree"
                                    value={lookForm.data.title}
                                    onChange={(e) => lookForm.setData('title', e.target.value)}
                                    className="w-full rounded-xl border border-[#DFD4C5] px-3.5 py-2.5 text-sm"
                                    required
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-semibold text-[#4F474C]">Category</label>
                                <select
                                    value={lookForm.data.category}
                                    onChange={(e) => lookForm.setData('category', e.target.value)}
                                    className="w-full rounded-xl border border-[#DFD4C5] bg-white px-3.5 py-2.5 text-sm"
                                >
                                    <option value="auto">Auto-detect from Garment Photo</option>
                                    <option value="saree">Saree (Initial Focus)</option>
                                    <option value="bridal_lehenga">Bridal Lehenga</option>
                                    <option value="salwar_suit">Salwar Suit</option>
                                    <option value="kurti">Kurti</option>
                                    <option value="western">Western Wear</option>
                                    <option value="other">Other Fashion</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <div className="mb-1 flex items-center justify-between">
                                <label className="block text-xs font-semibold text-[#4F474C]">
                                    Product Photo (from Showroom, Catalogue, or Gallery)
                                </label>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCameraTarget('clothing');
                                        setCameraOpen(true);
                                    }}
                                    className="inline-flex items-center gap-1 rounded-full bg-[#F7EBEF] px-2.5 py-1 text-[11px] font-semibold text-[#8B1E3F] hover:bg-[#EFDCE3]"
                                >
                                    <Camera className="h-3 w-3" />
                                    Use Camera
                                </button>
                            </div>
                            <input
                                ref={productFileRef}
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={(e) => {
                                    const file = e.target.files?.[0] || null;
                                    lookForm.setData('product_photo', file);
                                    updateProductPreview(file);
                                }}
                                className="block w-full rounded-xl border border-dashed border-[#CBBBA6] bg-[#FAF7F2] p-3 text-xs file:mr-3 file:rounded-full file:border-0 file:bg-[#8B1E3F] file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white"
                                required={!lookForm.data.product_photo}
                            />
                            {productPreviewUrl && lookForm.data.product_photo && (
                                <div className="mt-2 flex items-center justify-between rounded-xl border border-[#E7DED1] bg-[#FAF7F2] p-2">
                                    <div className="flex items-center gap-2.5">
                                        <img
                                            src={productPreviewUrl}
                                            alt="Selected clothing preview"
                                            className="h-11 w-11 rounded-lg border border-[#DFD4C5] object-cover"
                                        />
                                        <div className="text-xs">
                                            <p className="font-semibold text-[#141115]">Clothing photo ready</p>
                                            <p className="max-w-[200px] truncate text-[11px] text-[#6B6168]">
                                                {lookForm.data.product_photo.name}
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            lookForm.setData('product_photo', null);
                                            updateProductPreview(null);
                                            if (productFileRef.current) {
                                                productFileRef.current.value = '';
                                            }
                                        }}
                                        className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-[#6B6168] hover:bg-white hover:text-[#141115]"
                                    >
                                        Clear
                                    </button>
                                </div>
                            )}
                            {lookForm.errors.product_photo && (
                                <p className="mt-1 text-xs text-red-600">{lookForm.errors.product_photo}</p>
                            )}
                        </div>

                        <div>
                            <button
                                type="button"
                                onClick={() => setShowOptionalDetails((v) => !v)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#6B6168] hover:text-[#141115]"
                            >
                                <ChevronDown
                                    className={`h-3.5 w-3.5 transition ${showOptionalDetails ? 'rotate-180' : ''}`}
                                />
                                Add shop, price or notes (optional)
                            </button>

                            {showOptionalDetails && (
                                <div className="mt-3 space-y-3 rounded-2xl bg-[#FAF7F2] p-3.5">
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <input
                                            type="text"
                                            placeholder="Shop / Showroom (optional)"
                                            value={lookForm.data.shop_name}
                                            onChange={(e) => lookForm.setData('shop_name', e.target.value)}
                                            className="w-full rounded-xl border border-[#DFD4C5] bg-white px-3 py-2 text-xs"
                                        />
                                        <input
                                            type="number"
                                            placeholder="Price ₹ (optional)"
                                            value={lookForm.data.price_inr}
                                            onChange={(e) => lookForm.setData('price_inr', e.target.value)}
                                            className="w-full rounded-xl border border-[#DFD4C5] bg-white px-3 py-2 text-xs"
                                        />
                                    </div>
                                    <textarea
                                        rows={2}
                                        placeholder="Notes (e.g. Pure silk, gold zari border...)"
                                        value={lookForm.data.notes}
                                        onChange={(e) => lookForm.setData('notes', e.target.value)}
                                        className="w-full rounded-xl border border-[#DFD4C5] bg-white px-3 py-2 text-xs"
                                    />
                                </div>
                            )}
                        </div>

                        {lookForm.errors.personal_photo_id && (
                            <p className="text-xs text-red-600">{lookForm.errors.personal_photo_id}</p>
                        )}
                        {(lookForm.errors as Record<string, string>).credits && (
                            <p className="text-xs text-red-600">{(lookForm.errors as Record<string, string>).credits}</p>
                        )}

                        <button
                            type="submit"
                            disabled={lookForm.processing || !lookForm.data.personal_photo_id}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#8B1E3F] py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#6B132E] disabled:opacity-50"
                        >
                            <Sparkles className="h-4 w-4" />
                            {lookForm.processing ? 'Queueing Virtual Try-On…' : t('saveToMyTray')}
                        </button>
                        <p className="text-center text-[11px] text-[#7A7077]">{t('illustrativeBadge')}</p>
                        {!lookForm.data.personal_photo_id && (
                            <p className="text-center text-xs text-[#6B6168]">
                                Upload and select a personal photo in Step 1 first.
                            </p>
                        )}
                    </form>
                </section>
            </div>

            {/* Recent Generated Looks */}
            <section className="mt-10">
                <div className="mb-4 flex items-center justify-between">
                    <h2 className="font-[var(--font-display)] text-2xl font-bold text-[#141115]">
                        Recent Generated Looks
                    </h2>
                    <Link href="/mytray" className="text-sm font-semibold text-[#8B1E3F] hover:underline">
                        View all in MyTray →
                    </Link>
                </div>

                {looks.length === 0 ? (
                    <div className="rounded-3xl border border-dashed border-[#D8CBB9] bg-white/70 p-10 text-center text-sm text-[#6B6168]">
                        No looks generated yet. Upload your personal photo and a product image above to preview your
                        first look!
                    </div>
                ) : (
                    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {looks.slice(0, 6).map((look, idx) => (
                            <div
                                key={look.id}
                                className="overflow-hidden rounded-3xl border border-[#E7DED1] bg-white shadow-xs"
                            >
                                <div
                                    onClick={() => {
                                        setLightboxItems(lookLightboxItems);
                                        setLightboxIndex(idx);
                                    }}
                                    className="group relative aspect-[3/4] cursor-zoom-in bg-[#161013]"
                                >
                                    <img
                                        src={look.generated_image_url || look.product_image_url}
                                        alt={look.title}
                                        className="h-full w-full object-contain transition duration-200 group-hover:scale-[1.02]"
                                    />
                                    {look.generation_status !== 'completed' && (
                                        <div className="absolute top-3 left-3">
                                            {look.generation_status === 'failed' ? (
                                                <span className="inline-flex items-center gap-1 rounded-full bg-red-950/85 px-2.5 py-1 text-[11px] font-semibold text-red-200">
                                                    <AlertTriangle className="h-3 w-3" /> Failed
                                                </span>
                                            ) : (
                                                <span className="inline-flex animate-pulse items-center gap-1 rounded-full bg-amber-950/85 px-2.5 py-1 text-[11px] font-semibold text-amber-200">
                                                    <Clock className="h-3 w-3" /> Generating…
                                                </span>
                                            )}
                                        </div>
                                    )}
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setLightboxItems(lookLightboxItems);
                                            setLightboxIndex(idx);
                                        }}
                                        className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 backdrop-blur-xs transition group-hover:opacity-100 hover:bg-black/90"
                                        title="Open full view & zoom"
                                    >
                                        <Maximize2 className="h-3 w-3" /> Zoom
                                    </button>
                                </div>
                                <div className="space-y-2 p-4">
                                    <div className="flex items-start justify-between gap-2">
                                        <h3 className="font-bold text-[#141115]">{look.title}</h3>
                                        {look.price_inr !== null && (
                                            <span className="shrink-0 text-sm font-bold text-[#8B1E3F]">
                                                ₹{look.price_inr.toLocaleString('en-IN')}
                                            </span>
                                        )}
                                    </div>
                                    {look.shop_name && <p className="text-xs text-[#6B6168]">{look.shop_name}</p>}
                                    {look.generation_status === 'failed' &&
                                        typeof look.generation_meta?.error === 'string' && (
                                            <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-[11px] text-red-900">
                                                {look.generation_meta.error.includes('limit: 0')
                                                    ? 'Gemini Free Tier image quota is 0. Enable billing in Google AI Studio, add a FASHN_API_KEY, or set CURATE_TRYON_DRIVER=mock in .env.'
                                                    : look.generation_meta.error.slice(0, 180)}
                                            </div>
                                        )}
                                    <div className="flex items-center gap-2 pt-2">
                                        <button
                                            type="button"
                                            onClick={() => setAskAiLook(look)}
                                            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#8B1E3F]/30 bg-[#FDF7F8] px-3.5 py-2 text-xs font-semibold text-[#8B1E3F] hover:bg-[#F7EBEF]"
                                        >
                                            <Wand2 className="h-3.5 w-3.5" />
                                            Ask AI
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setShareLookIds([look.id]);
                                                setShareOpen(true);
                                            }}
                                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#8B1E3F] py-2 text-xs font-semibold text-white hover:bg-[#6B132E]"
                                        >
                                            <Share2 className="h-3.5 w-3.5" />
                                            Share Look
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            <ShareModal
                open={shareOpen}
                onClose={() => setShareOpen(false)}
                looks={looks}
                initialSelectedLookIds={shareLookIds}
                activeCampaigns={activeCampaigns}
            />

            <ImageLightbox
                items={lightboxItems}
                activeIndex={lightboxIndex}
                onClose={() => setLightboxIndex(null)}
                onChangeIndex={setLightboxIndex}
            />

            <AskAiModal look={askAiLook} onClose={() => setAskAiLook(null)} />

            <CameraCaptureModal
                open={cameraOpen}
                initialTarget={cameraTarget}
                savingSelf={savingCameraSelf}
                onClose={() => setCameraOpen(false)}
                onCaptureSelf={handleCaptureSelf}
                onCaptureClothing={handleCaptureClothing}
            />
        </AppShell>
    );
}
