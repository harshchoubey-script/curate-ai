import { Check, Copy, ExternalLink, MessageCircle, Share2 } from 'lucide-react';
import { useState } from 'react';

export interface SharedRoomSummary {
    name: string;
    inviteUrl: string;
    roomType: 'group' | 'direct';
}

interface CircleShareActionsProps {
    room: SharedRoomSummary;
    shopName: string;
    onOpenChat?: (roomType: 'group' | 'direct') => void;
}

/**
 * Compact inline share card shown after posting an outfit to Family/Friends
 * so mobile users can copy links or launch WhatsApp without an intrusive chat popup.
 */
export default function CircleShareActions({ room, shopName, onOpenChat }: CircleShareActionsProps) {
    const [copied, setCopied] = useState(false);

    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(room.inviteUrl);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2200);
        } catch {
            // Leave URL visible if clipboard access is denied
        }
    };

    const whatsappHref =
        'https://wa.me/?text=' +
        encodeURIComponent(
            `Help me decide on this outfit from ${shopName} in "${room.name}" (no login needed):\n${room.inviteUrl}`,
        );

    return (
        <div className="nm-card-sm space-y-2 border border-emerald-200 bg-emerald-50/75 p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-emerald-950">
                    ✓ Shared privately to “{room.name}” (hidden from shop staff)
                </p>
                {onOpenChat && (
                    <button
                        type="button"
                        onClick={() => onOpenChat(room.roomType)}
                        className="nm-btn min-h-[32px] px-3 py-1 text-[11px] font-bold text-[#8B1E3F]"
                    >
                        <MessageCircle className="h-3.5 w-3.5" />
                        Open Chat
                    </button>
                )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={() => void copyLink()}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#DFD4C5] bg-white px-3 py-1 text-[11px] font-bold text-[#141115]"
                >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5 text-[#8B1E3F]" />}
                    {copied ? 'Link Copied' : 'Copy Invite Link'}
                </button>
                <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-emerald-700 px-3.5 py-1 text-[11px] font-bold text-white"
                >
                    <Share2 className="h-3.5 w-3.5" />
                    Send on WhatsApp
                </a>
                <a
                    href={room.inviteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-full bg-[#141115] px-3 py-1 text-[11px] font-semibold text-white"
                >
                    <ExternalLink className="h-3 w-3" />
                    Guest View
                </a>
            </div>
        </div>
    );
}
