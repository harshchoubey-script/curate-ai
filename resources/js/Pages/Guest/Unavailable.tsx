import { ShieldX } from 'lucide-react';

export default function GuestUnavailable({ reason }: { reason: string }) {
    return (
        <div className="flex min-h-screen items-center justify-center bg-[#FAF7F2] px-4">
            <div className="max-w-md rounded-3xl border border-[#E7DED1] bg-white p-8 text-center shadow-sm">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-700">
                    <ShieldX className="h-7 w-7" />
                </div>
                <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#141115]">Link Unavailable</h1>
                <p className="mt-2 text-sm text-[#6B6168]">{reason}</p>
            </div>
        </div>
    );
}
