export type Locale = 'en' | 'hi';

export interface AuthUser {
    id: number;
    name: string;
    email: string;
    preferred_locale: Locale;
    default_retention_days: number | null;
    ai_consent_accepted: boolean;
    tryon_credits: number;
    portal_role?: 'customer' | 'shop_owner' | 'salesman';
    shop_slug?: string | null;
    shop_name?: string | null;
}

export interface SharedPageProps {
    auth: {
        user: AuthUser | null;
    };
    locale: Locale;
    defaultShowroom?: { slug: string; name: string } | null;
    flash: {
        success: string | null;
        error: string | null;
        invite_url: string | null;
    };
    reverb: {
        enabled: boolean;
        key: string | null;
        host: string | null;
        port: number | string | null;
        scheme: string | null;
    };
    [key: string]: unknown;
}

export interface PersonalPhotoItem {
    id: string;
    label: string;
    consent_subject_type: 'self' | 'other_consenting_person';
    url: string;
    expires_at: string | null;
    created_at: string | null;
}

export interface LookItem {
    id: string;
    title: string;
    category: string;
    personal_photo_url?: string | null;
    product_image_url: string;
    generated_image_url: string | null;
    generation_status: 'pending' | 'processing' | 'completed' | 'failed';
    generation_provider: string | null;
    generation_meta?: Record<string, unknown> | null;
    shop_name: string | null;
    price_inr: number | null;
    notes: string | null;
    is_shortlisted: boolean;
    is_pinned_compare: boolean;
    share_campaigns_count?: number;
    created_at: string | null;
}

export interface ParticipantCustomerView {
    id: string;
    self_declared_name: string;
    is_identity_verified: boolean;
    customer_nickname: string | null;
    customer_relationship: string | null;
    display_name: string;
    approval_status: 'pending' | 'approved' | 'rejected' | 'revoked';
    room_id: string | null;
    last_seen_at: string | null;
}

export interface ParticipantGuestView {
    id: string;
    name: string;
    is_identity_verified: boolean;
}

export interface ActiveCampaignOption {
    id: string;
    title: string;
    sharing_mode: 'private_group' | 'individual_feedback' | 'custom_sharing';
    invite_url?: string | null;
    rooms_count: number;
    look_ids: string[];
    rooms: Array<{
        id: string;
        name: string;
    }>;
}

export interface RoomMessageItem {
    id: string;
    room_id: string | null;
    sender_type: 'customer' | 'guest' | 'system';
    sender_name: string;
    sender_participant_id: string | null;
    look_id: string | null;
    look?: {
        id: string;
        title: string;
        preview_url: string;
        shop_name: string | null;
        price_inr: number | null;
    } | null;
    message_type: 'text' | 'voice' | 'image' | 'vote';
    body: string | null;
    attachment_url: string | null;
    audio_duration_seconds: number | null;
    transcript: string | null;
    translated_text: string | null;
    transcription_status: 'none' | 'pending' | 'completed' | 'failed';
    vote_value: 'love' | 'like' | 'maybe' | 'no' | null;
    reactions: Record<string, string[]>;
    created_at: string | null;
}

export interface ShareRoomItem {
    id: string;
    room_type: 'group' | 'direct_1to1';
    name: string;
    participants: ParticipantCustomerView[];
    messages: RoomMessageItem[];
}

export interface AiSummaryItem {
    id: string;
    scope_type: 'all_opinions' | 'separate_room' | 'custom_subset';
    included_room_ids: string[];
    included_participant_ids: string[];
    locale: Locale;
    summary_text: string;
    structured_payload: {
        participant_count?: number;
        explicit_votes?: Record<string, number>;
        voters_by_vote?: Record<string, string[]>;
        voter_details?: Array<{
            voter: string;
            sender_type?: string;
            vote: string;
            look_title?: string | null;
            room_name?: string | null;
        }>;
        inferred_sentiment?: Record<string, number>;
        positives?: string[];
        concerns_and_disagreements?: string[];
        suggested_next_step?: string;
    };
    provider: string;
    is_customer_corrected: boolean;
    customer_correction_note: string | null;
    is_disregarded: boolean;
    created_at: string | null;
}
