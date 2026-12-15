import React from 'react';

interface MotifProps {
    className?: string;
    colour?: string;
}

/**
 * Refined Varanasi Jharokha arch emblem with lotus finial — used as a crisp
 * brand crest inside the storefront header and editorial badges.
 */
export function KashiArchCrest({ className = 'h-5 w-5', colour = 'currentColor' }: MotifProps) {
    return (
        <svg
            viewBox="0 0 32 32"
            fill="none"
            className={className}
            aria-hidden="true"
        >
            {/* Outer scalloped Kashi jharokha arch */}
            <path
                d="M16 3.5C15.2 5.1 13.7 6 12.1 6.7C9.4 7.9 7.5 10.6 7.5 13.8V26.5H24.5V13.8C24.5 10.6 22.6 7.9 19.9 6.7C18.3 6 16.8 5.1 16 3.5Z"
                stroke={colour}
                strokeWidth="1.6"
                strokeLinejoin="round"
            />
            {/* Inner cusped arch */}
            <path
                d="M16 7.5C14.8 9.2 12.6 10.1 11.4 11.7C10.5 12.8 10.3 14.3 10.3 15.8V26.5H21.7V15.8C21.7 14.3 21.5 12.8 20.6 11.7C19.4 10.1 17.2 9.2 16 7.5Z"
                stroke={colour}
                strokeWidth="1.15"
                strokeOpacity="0.65"
                strokeLinejoin="round"
            />
            {/* Sacred Kashi lotus centre + Ganga ghat base steps */}
            <path
                d="M16 12.5C17.2 14.2 17.9 15.8 17.9 17.2C17.9 18.4 17 19.3 16 19.3C15 19.3 14.1 18.4 14.1 17.2C14.1 15.8 14.8 14.2 16 12.5Z"
                fill={colour}
                fillOpacity="0.22"
                stroke={colour}
                strokeWidth="1.15"
            />
            <path d="M6 26.5H26M8.5 29H23.5" stroke={colour} strokeWidth="1.4" strokeLinecap="round" />
        </svg>
    );
}

/**
 * Delicate architectural silhouette inspired by Dashashwamedh Ghat pavilions,
 * temple shikharas, arched riverside colonnades, and Banarasi kadwa lotus motifs.
 */
export function KashiGhatWatermark({ className = '', colour = '#1F3A30' }: MotifProps) {
    return (
        <svg
            viewBox="0 0 420 200"
            fill="none"
            preserveAspectRatio="xMidYMax slice"
            className={className}
            aria-hidden="true"
        >
            {/* Distant Kashi Shikhara & Chhatri dome silhouettes */}
            <path
                d="M18 164V112L30 74L42 112V164M30 58V74M25 65H35"
                stroke={colour}
                strokeOpacity="0.16"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <path
                d="M42 164V126C42 118 48 112 56 112C64 112 70 118 70 126V164"
                stroke={colour}
                strokeOpacity="0.14"
                strokeWidth="1.2"
            />
            {/* Riverside pavilion arches */}
            <path
                d="M70 164V104H178V164M86 164V128C86 119 95 114 103 119C111 114 120 119 120 128V164M128 164V128C128 119 137 114 145 119C153 114 162 119 162 128V164"
                stroke={colour}
                strokeOpacity="0.15"
                strokeWidth="1.25"
                strokeLinecap="round"
            />
            {/* Chhatri dome over pavilion */}
            <path
                d="M104 104C108 88 120 82 124 72C128 82 140 88 144 104H104ZM124 62V72"
                stroke={colour}
                strokeOpacity="0.18"
                strokeWidth="1.3"
                strokeLinejoin="round"
            />
            {/* Grand Kashi temple spire cluster */}
            <path
                d="M186 164V92C194 64 203 44 210 26C217 44 226 64 234 92V164M210 14V26M204 20H216"
                stroke={colour}
                strokeOpacity="0.17"
                strokeWidth="1.35"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <path
                d="M196 108H224M194 128H226M190 146H230"
                stroke={colour}
                strokeOpacity="0.12"
                strokeWidth="1.1"
            />
            {/* Tiered Ghat steps & calm Ganga ripples */}
            <path
                d="M0 164H420M12 172H390M28 180H352"
                stroke={colour}
                strokeOpacity="0.16"
                strokeWidth="1.2"
                strokeLinecap="round"
            />
            <path
                d="M14 189C34 185 52 193 72 189C92 185 110 193 130 189C150 185 168 193 188 189C208 185 226 193 246 189C266 185 284 193 304 189"
                stroke={colour}
                strokeOpacity="0.14"
                strokeWidth="1.1"
                strokeLinecap="round"
            />
            {/* Banarasi Zari Buti accent */}
            <circle cx="272" cy="54" r="14" stroke="#C89B2B" strokeOpacity="0.22" strokeWidth="1" strokeDasharray="3 3" />
            <path
                d="M272 44L276 54L272 64L268 54Z"
                stroke="#C89B2B"
                strokeOpacity="0.28"
                strokeWidth="1"
            />
        </svg>
    );
}

/**
 * Minimal antique Banarasi zari geometric diamond weave border.
 */
export function KashiZariDivider({ className = 'w-full h-3', colour = '#C89B2B' }: MotifProps) {
    return (
        <div className={`flex items-center gap-2 ${className}`} aria-hidden="true">
            <span className="h-px flex-1" style={{ backgroundColor: `${colour}38` }} />
            <svg viewBox="0 0 36 12" className="h-3 w-9 shrink-0" fill="none">
                <path
                    d="M2 6L7 2L12 6L7 10Z M18 1.5L23.5 6L18 10.5L12.5 6Z M24 6L29 2L34 6L29 10Z"
                    stroke={colour}
                    strokeOpacity="0.65"
                    strokeWidth="1.1"
                    strokeLinejoin="round"
                />
            </svg>
            <span className="h-px flex-1" style={{ backgroundColor: `${colour}38` }} />
        </div>
    );
}
