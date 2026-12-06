import { Camera, QrCode, ScanBarcode, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface BarcodeScannerModalProps {
    open: boolean;
    onClose: () => void;
    onDetected: (rawCode: string) => void;
    title?: string;
}

interface BarcodeDetectorResult {
    rawValue?: string;
}

interface NativeBarcodeDetector {
    detect(source: ImageBitmapSource): Promise<BarcodeDetectorResult[]>;
}

interface NativeBarcodeDetectorConstructor {
    new (options?: { formats?: string[] }): NativeBarcodeDetector;
}

function extractProductCode(rawValue: string): string {
    const trimmed = rawValue.trim();
    try {
        const parsed = new URL(trimmed);
        const match = parsed.pathname.match(/\/s\/[^/]+\/p\/([^/]+)/i);
        if (match && match[1]) {
            return decodeURIComponent(match[1]);
        }
    } catch {
        // Plain numeric barcode or SKU tag
    }
    return trimmed;
}

export default function BarcodeScannerModal({
    open,
    onClose,
    onDetected,
    title = 'Scan Garment Barcode or QR Tag',
}: BarcodeScannerModalProps) {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const [error, setError] = useState('');
    const [manualCode, setManualCode] = useState('');
    const [detectorSupported, setDetectorSupported] = useState(true);

    useEffect(() => {
        if (!open) {
            return;
        }

        let cancelled = false;
        let timer = 0;

        const stopStream = () => {
            if (streamRef.current) {
                streamRef.current.getTracks().forEach((t) => t.stop());
                streamRef.current = null;
            }
        };

        const startCamera = async () => {
            setError('');
            try {
                const stream = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: { ideal: 'environment' } },
                    audio: false,
                });
                if (cancelled) {
                    stream.getTracks().forEach((t) => t.stop());
                    return;
                }
                streamRef.current = stream;
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                    await videoRef.current.play();
                }

                const Detector = (window as unknown as { BarcodeDetector?: NativeBarcodeDetectorConstructor })
                    .BarcodeDetector;

                if (!Detector) {
                    setDetectorSupported(false);
                    return;
                }

                setDetectorSupported(true);
                const detector = new Detector({
                    formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e'],
                });

                const tick = async () => {
                    if (cancelled || !videoRef.current || videoRef.current.readyState < 2) {
                        timer = window.setTimeout(() => void tick(), 250);
                        return;
                    }
                    try {
                        const codes = await detector.detect(videoRef.current);
                        const found = codes.find((c) => c.rawValue && c.rawValue.trim() !== '');
                        if (found?.rawValue) {
                            const extracted = extractProductCode(found.rawValue);
                            stopStream();
                            onDetected(extracted);
                            onClose();
                            return;
                        }
                    } catch {
                        // Retry next frame
                    }
                    timer = window.setTimeout(() => void tick(), 250);
                };

                timer = window.setTimeout(() => void tick(), 300);
            } catch {
                setError('Camera access blocked or unavailable. Enter the tag code below manually.');
            }
        };

        void startCamera();

        return () => {
            cancelled = true;
            if (timer) window.clearTimeout(timer);
            stopStream();
        };
    }, [open, onClose, onDetected]);

    if (!open) {
        return null;
    }

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md overflow-hidden rounded-3xl border border-[#E7DED1] bg-white shadow-2xl">
                <div className="flex items-center justify-between border-b border-[#E7DED1] bg-[#141115] px-4 py-3 text-white">
                    <span className="inline-flex items-center gap-2 text-xs font-bold">
                        <ScanBarcode className="h-4 w-4 text-[#F7DF8D]" />
                        {title}
                    </span>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-full p-1 text-white/75 hover:bg-white/10 hover:text-white"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="space-y-3 p-4">
                    <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-[#161013]">
                        <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
                        <div className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-dashed border-[#F7DF8D]/75" />
                        <span className="absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-full bg-black/65 px-3 py-1 text-[10px] font-semibold text-white">
                            <Camera className="mr-1 inline h-3 w-3 text-[#F7DF8D]" />
                            Align hangtag barcode or QR inside frame
                        </span>
                    </div>

                    {!detectorSupported && (
                        <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-900">
                            Auto-scan isn’t enabled in this browser engine — read the tag code through the viewfinder and
                            enter it below.
                        </p>
                    )}

                    {error && <p className="text-xs font-medium text-red-600">{error}</p>}

                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (!manualCode.trim()) return;
                            onDetected(extractProductCode(manualCode));
                            onClose();
                        }}
                        className="flex gap-2"
                    >
                        <input
                            type="text"
                            value={manualCode}
                            onChange={(e) => setManualCode(e.target.value)}
                            placeholder="Or type / paste scanned code (e.g. KSH-126)"
                            className="flex-1 rounded-xl border border-[#DFD4C5] bg-[#FAF7F2] px-3 py-2 font-mono text-xs"
                        />
                        <button
                            type="submit"
                            className="inline-flex items-center gap-1 rounded-xl bg-[#8B1E3F] px-3.5 py-2 text-xs font-bold text-white"
                        >
                            <QrCode className="h-3.5 w-3.5" /> Use Code
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
}
