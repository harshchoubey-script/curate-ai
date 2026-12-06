import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import type { SharedPageProps } from '@/types/curate';

declare global {
    interface Window {
        Pusher: typeof Pusher;
        Echo?: Echo<'reverb'>;
    }
}

export function initEcho(reverb: SharedPageProps['reverb']): Echo<'reverb'> | undefined {
    if (!reverb.enabled || !reverb.key) {
        return undefined;
    }

    if (window.Echo) {
        return window.Echo;
    }

    window.Pusher = Pusher;
    window.Echo = new Echo({
        broadcaster: 'reverb',
        key: reverb.key,
        wsHost: reverb.host || window.location.hostname,
        wsPort: Number(reverb.port || 8080),
        wssPort: Number(reverb.port || 443),
        forceTLS: reverb.scheme === 'https',
        enabledTransports: ['ws', 'wss'],
    });

    return window.Echo;
}
