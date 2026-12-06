import { Camera, Check, CheckCircle2, RefreshCw, Shirt, Upload, User, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';

export type CameraTarget = 'self' | 'clothing';

interface CameraCaptureModalProps {
    open: boolean;
    initialTarget?: CameraTarget;
    savingSelf?: boolean;
    onClose: () => void;
    onCaptureSelf: (file: File, label: string, keepOpenForClothing: boolean) => void;
    onCaptureClothing: (file: File, keepOpenForSelf: boolean) => void;
}

export default function CameraCaptureModal({
    open,
    initialTarget = 'self',
    savingSelf = false,
    onClose,
    onCaptureSelf,
    onCaptureClothing,
}: CameraCaptureModalProps) {
    const [activeTarget, setActiveTarget] = useState<CameraTarget>(initialTarget);
    const [facingMode, setFacingMode] = useState<'user' | 'environment'>(
        initialTarget === 'self' ? 'user' : 'environment',
    );
    const [capturedFile, setCapturedFile] = useState<File | null>(null);
    const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(null);
    const [selfLabel, setSelfLabel] = useState<string>('My Camera Photo');
    const [selfSavedCount, setSelfSavedCount] = useState<number>(0);
    const [clothingCaptured, setClothingCaptured] = useState<boolean>(false);
    const [cameraError, setCameraError] = useState<string | null>(null);
    const [startingCamera, setStartingCamera] = useState<boolean>(false);

    const videoRef = useRef<HTMLVideoElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const fallbackFileRef = useRef<HTMLInputElement | null>(null);

    const stopStream = () => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((track) => track.stop());
            streamRef.current = null;
        }
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
    };

    const clearPreview = () => {
        if (capturedPreviewUrl) {
            URL.revokeObjectURL(capturedPreviewUrl);
        }
        setCapturedPreviewUrl(null);
        setCapturedFile(null);
    };

    useEffect(() => {
        if (!open) {
            stopStream();
            clearPreview();
            setCameraError(null);
            setSelfSavedCount(0);
            setClothingCaptured(false);
            return;
        }

        setActiveTarget(initialTarget);
        setFacingMode(initialTarget === 'self' ? 'user' : 'environment');
        clearPreview();
        setCameraError(null);
    }, [open, initialTarget]);

    useEffect(() => {
        if (!open || capturedPreviewUrl) {
            stopStream();
            return;
        }

        let cancelled = false;

        const startCamera = async () => {
            if (!navigator.mediaDevices?.getUserMedia) {
                setCameraError('Live camera preview is unavailable in this browser. Upload or take a photo below.');
                return;
            }

            setStartingCamera(true);
            setCameraError(null);
            stopStream();

            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: {
                        facingMode: { ideal: facingMode },
                        width: { ideal: 1280 },
                        height: { ideal: 1600 },
                    },
                    audio: false,
                });

                if (cancelled) {
                    stream.getTracks().forEach((track) => track.stop());
                    return;
                }

                streamRef.current = stream;
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                    await videoRef.current.play().catch(() => undefined);
                }
            } catch (err) {
                if (!cancelled) {
                    const msg = err instanceof Error ? err.message : '';
                    setCameraError(
                        msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied')
                            ? 'Camera permission was blocked. Allow camera access or choose a photo below.'
                            : 'No camera stream detected on this device. Choose or upload a photo below.',
                    );
                }
            } finally {
                if (!cancelled) {
                    setStartingCamera(false);
                }
            }
        };

        void startCamera();

        return () => {
            cancelled = true;
            stopStream();
        };
    }, [open, activeTarget, facingMode, capturedPreviewUrl]);

    if (!open) {
        return null;
    }

    const switchTarget = (next: CameraTarget) => {
        clearPreview();
        setActiveTarget(next);
        setFacingMode(next === 'self' ? 'user' : 'environment');
        setCameraError(null);
    };

    const handleSnap = () => {
        const video = videoRef.current;
        if (!video || !video.videoWidth || !video.videoHeight) {
            return;
        }

        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            return;
        }

        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        canvas.toBlob(
            (blob) => {
                if (!blob) {
                    return;
                }
                const prefix = activeTarget === 'self' ? 'self-camera' : 'clothing-camera';
                const file = new File([blob], `${prefix}-${Date.now()}.jpg`, { type: 'image/jpeg' });
                const previewUrl = URL.createObjectURL(blob);
                clearPreview();
                setCapturedFile(file);
                setCapturedPreviewUrl(previewUrl);
                stopStream();
            },
            'image/jpeg',
            0.92,
        );
    };

    const handleFallbackFile = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) {
            return;
        }
        clearPreview();
        setCapturedFile(file);
        setCapturedPreviewUrl(URL.createObjectURL(file));
        stopStream();
        e.target.value = '';
    };

    const confirmSelf = (goToClothing: boolean) => {
        if (!capturedFile) {
            return;
        }
        const label = selfLabel.trim() || 'My Camera Photo';
        onCaptureSelf(capturedFile, label, goToClothing);
        setSelfSavedCount((c) => c + 1);
        if (goToClothing) {
            clearPreview();
            switchTarget('clothing');
        }
    };

    const confirmClothing = (goToSelf: boolean) => {
        if (!capturedFile) {
            return;
        }
        onCaptureClothing(capturedFile, goToSelf);
        setClothingCaptured(true);
        if (goToSelf) {
            clearPreview();
            switchTarget('self');
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
            <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-[#E7DED1] bg-white shadow-2xl">
                <div className="flex items-center justify-between border-b border-[#EFE6DA] px-5 py-3.5">
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#8B1E3F]/10 text-[#8B1E3F]">
                            <Camera className="h-4 w-4" />
                        </div>
                        <div>
                            <h3 className="text-sm font-bold text-[#141115]">Studio Camera</h3>
                            <p className="text-[11px] text-[#6B6168]">
                                Snap your own photo and the clothing picture for instant try-on
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close camera"
                        className="rounded-full p-1.5 text-[#6B6168] hover:bg-[#FAF7F2] hover:text-[#141115]"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                {/* Target switcher: Both Yourself and Clothing */}
                <div className="grid grid-cols-2 gap-2 bg-[#FAF7F2] p-3">
                    <button
                        type="button"
                        onClick={() => switchTarget('self')}
                        className={`flex items-center justify-center gap-2 rounded-2xl px-3 py-2 text-xs font-semibold transition ${
                            activeTarget === 'self'
                                ? 'bg-[#8B1E3F] text-white shadow-xs'
                                : 'border border-[#E7DED1] bg-white text-[#4F474C] hover:border-[#8B1E3F]'
                        }`}
                    >
                        <User className="h-3.5 w-3.5" />
                        <span>1. Pic of Yourself</span>
                        {selfSavedCount > 0 && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />}
                    </button>
                    <button
                        type="button"
                        onClick={() => switchTarget('clothing')}
                        className={`flex items-center justify-center gap-2 rounded-2xl px-3 py-2 text-xs font-semibold transition ${
                            activeTarget === 'clothing'
                                ? 'bg-[#8B1E3F] text-white shadow-xs'
                                : 'border border-[#E7DED1] bg-white text-[#4F474C] hover:border-[#8B1E3F]'
                        }`}
                    >
                        <Shirt className="h-3.5 w-3.5" />
                        <span>2. Pic of Clothing</span>
                        {clothingCaptured && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />}
                    </button>
                </div>

                <div className="space-y-4 p-5">
                    {activeTarget === 'self' && (
                        <div>
                            <label className="mb-1 block text-[11px] font-semibold text-[#4F474C]">
                                Name for Your Photo
                            </label>
                            <input
                                type="text"
                                value={selfLabel}
                                onChange={(e) => setSelfLabel(e.target.value)}
                                placeholder="e.g. My Camera Photo"
                                className="w-full rounded-xl border border-[#DFD4C5] px-3 py-2 text-xs"
                            />
                        </div>
                    )}

                    {/* Viewfinder / Captured Preview */}
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#161013]">
                        {capturedPreviewUrl ? (
                            <img
                                src={capturedPreviewUrl}
                                alt={activeTarget === 'self' ? 'Captured person preview' : 'Captured clothing preview'}
                                className="h-full w-full object-contain"
                            />
                        ) : cameraError ? (
                            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-white">
                                <Camera className="h-8 w-8 text-[#DFD4C5]" />
                                <p className="max-w-xs text-xs text-[#E7DED1]">{cameraError}</p>
                                <button
                                    type="button"
                                    onClick={() => fallbackFileRef.current?.click()}
                                    className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6B132E]"
                                >
                                    <Upload className="h-3.5 w-3.5" />
                                    Choose / Capture Photo
                                </button>
                            </div>
                        ) : (
                            <>
                                <video
                                    ref={videoRef}
                                    autoPlay
                                    playsInline
                                    muted
                                    className={`h-full w-full object-cover ${
                                        facingMode === 'user' ? 'scale-x-[-1]' : ''
                                    }`}
                                />
                                {startingCamera && (
                                    <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-xs font-medium text-white">
                                        Starting camera…
                                    </div>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))}
                                    title="Switch Front / Rear Camera"
                                    className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-black/80"
                                >
                                    <RefreshCw className="h-3.5 w-3.5" />
                                    Flip Camera
                                </button>
                                <div className="absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-[11px] font-medium text-white">
                                    {activeTarget === 'self'
                                        ? 'Frame yourself clearly'
                                        : 'Frame the outfit / saree clearly'}
                                </div>
                            </>
                        )}
                    </div>

                    <input
                        ref={fallbackFileRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        capture={facingMode}
                        onChange={handleFallbackFile}
                        className="hidden"
                    />

                    {/* Controls */}
                    {capturedPreviewUrl ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                                type="button"
                                onClick={clearPreview}
                                disabled={savingSelf}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD4C5] px-4 py-2 text-xs font-semibold text-[#4F474C] hover:border-[#8B1E3F]"
                            >
                                <RefreshCw className="h-3.5 w-3.5" />
                                Retake
                            </button>

                            {activeTarget === 'self' ? (
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        disabled={savingSelf}
                                        onClick={() => confirmSelf(false)}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-[#141115] px-4 py-2 text-xs font-semibold text-[#141115] hover:bg-[#FAF7F2] disabled:opacity-50"
                                    >
                                        <Check className="h-3.5 w-3.5" />
                                        {savingSelf ? 'Saving…' : 'Save & Done'}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={savingSelf}
                                        onClick={() => confirmSelf(true)}
                                        className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6B132E] disabled:opacity-50"
                                    >
                                        <Shirt className="h-3.5 w-3.5" />
                                        {savingSelf ? 'Saving…' : 'Save & Snap Clothing →'}
                                    </button>
                                </div>
                            ) : (
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => confirmClothing(true)}
                                        className="inline-flex items-center gap-1.5 rounded-full border border-[#141115] px-4 py-2 text-xs font-semibold text-[#141115] hover:bg-[#FAF7F2]"
                                    >
                                        <User className="h-3.5 w-3.5" />
                                        Use & Snap Yourself
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => confirmClothing(false)}
                                        className="inline-flex items-center gap-1.5 rounded-full bg-[#8B1E3F] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6B132E]"
                                    >
                                        <Check className="h-3.5 w-3.5" />
                                        Use Clothing Photo
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                                type="button"
                                onClick={() => fallbackFileRef.current?.click()}
                                className="inline-flex items-center gap-1.5 rounded-full border border-[#DFD4C5] px-3.5 py-2 text-xs font-semibold text-[#4F474C] hover:border-[#8B1E3F]"
                            >
                                <Upload className="h-3.5 w-3.5" />
                                Upload File
                            </button>

                            <button
                                type="button"
                                onClick={handleSnap}
                                disabled={startingCamera || Boolean(cameraError)}
                                className="inline-flex items-center gap-2 rounded-full bg-[#8B1E3F] px-6 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#6B132E] disabled:opacity-50"
                            >
                                <Camera className="h-4 w-4" />
                                {activeTarget === 'self' ? 'Click Pic of Yourself' : 'Click Pic of Clothing'}
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
