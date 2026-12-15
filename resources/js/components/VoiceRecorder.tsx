import { Mic, Square, Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface VoiceRecorderProps {
    onSendVoice: (blob: Blob, durationSeconds: number) => void;
    disabled?: boolean;
    label?: string;
    compact?: boolean;
    accentColor?: string;
}

export default function VoiceRecorder({
    onSendVoice,
    disabled,
    label,
    compact = false,
    accentColor = '#8B1E3F',
}: VoiceRecorderProps) {
    const [recording, setRecording] = useState(false);
    const [seconds, setSeconds] = useState(0);
    const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const chunksRef = useRef<BlobPart[]>([]);
    const timerRef = useRef<number | null>(null);
    const durationRef = useRef<number>(0);

    useEffect(() => {
        return () => {
            if (timerRef.current) window.clearInterval(timerRef.current);
            if (previewUrl) URL.revokeObjectURL(previewUrl);
        };
    }, [previewUrl]);

    const startRecording = async () => {
        setError(null);
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const recorder = new MediaRecorder(stream);
            chunksRef.current = [];
            durationRef.current = 0;
            setSeconds(0);

            recorder.ondataavailable = (e) => {
                if (e.data.size > 0) chunksRef.current.push(e.data);
            };

            recorder.onstop = () => {
                const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
                setRecordedBlob(blob);
                setPreviewUrl(URL.createObjectURL(blob));
                stream.getTracks().forEach((track) => track.stop());
            };

            mediaRecorderRef.current = recorder;
            recorder.start();
            setRecording(true);
            timerRef.current = window.setInterval(() => {
                durationRef.current += 1;
                setSeconds(durationRef.current);
            }, 1000);
        } catch {
            setError('Microphone permission unavailable in this browser.');
        }
    };

    const stopRecording = () => {
        if (timerRef.current) {
            window.clearInterval(timerRef.current);
            timerRef.current = null;
        }
        mediaRecorderRef.current?.stop();
        setRecording(false);
    };

    const clearRecording = () => {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        setRecordedBlob(null);
        setPreviewUrl(null);
        setSeconds(0);
    };

    const submitVoice = () => {
        if (!recordedBlob) return;
        onSendVoice(recordedBlob, Math.max(1, seconds));
        clearRecording();
    };

    const formattedTime = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

    if (recordedBlob && previewUrl) {
        return (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#E7DED1] bg-[#FAF7F2] px-3 py-2">
                <audio src={previewUrl} controls className="h-8 max-w-[200px]" />
                <span className="text-xs font-semibold text-[#6B6168]">{formattedTime}</span>
                <button
                    type="button"
                    onClick={submitVoice}
                    disabled={disabled}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#8B1E3F] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6B132E] disabled:opacity-50"
                >
                    <Send className="h-3.5 w-3.5" />
                    Send Voice
                </button>
                <button
                    type="button"
                    onClick={clearRecording}
                    className="rounded-lg p-1.5 text-[#6B6168] hover:bg-white"
                    aria-label="Discard recording"
                >
                    <X className="h-4 w-4" />
                </button>
            </div>
        );
    }

    return (
        <div className="flex items-center gap-2">
            {!recording ? (
                <button
                    type="button"
                    onClick={startRecording}
                    disabled={disabled}
                    title={label || 'Record Voice Note'}
                    aria-label={label || 'Record Voice Note'}
                    className={
                        compact
                            ? 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white shadow-xs transition hover:opacity-90 disabled:opacity-50'
                            : 'inline-flex items-center gap-1.5 rounded-xl border border-[#DFD4C5] bg-white px-3 py-2 text-xs font-semibold text-[#3C343A] transition hover:border-[#8B1E3F] hover:text-[#8B1E3F] disabled:opacity-50'
                    }
                    style={compact ? { backgroundColor: accentColor } : undefined}
                >
                    <Mic className={compact ? 'h-4 w-4' : 'h-4 w-4 text-[#8B1E3F]'} />
                    {!compact && <span className="hidden sm:inline">Voice</span>}
                </button>
            ) : (
                <button
                    type="button"
                    onClick={stopRecording}
                    className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white animate-pulse"
                >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    Stop • {formattedTime}
                </button>
            )}
            {error && <span className="text-xs text-red-600">{error}</span>}
        </div>
    );
}
