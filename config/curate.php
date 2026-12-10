<?php

return [
    'default_showroom_slug' => env('CURATE_DEFAULT_SHOWROOM_SLUG'),
    'storefront_origin' => env('CURATE_STOREFRONT_ORIGIN'),
    'otp_driver' => env('CURATE_OTP_DRIVER', 'demo'), // demo | whatsapp_cloud | twilio | msg91 | log
    'otp_resend_cooldown_seconds' => (int) env('CURATE_OTP_RESEND_COOLDOWN', 45),
    'otp' => [
        'whatsapp_token' => env('WHATSAPP_CLOUD_TOKEN'),
        'whatsapp_phone_number_id' => env('WHATSAPP_PHONE_NUMBER_ID'),
        'whatsapp_template' => env('WHATSAPP_OTP_TEMPLATE', 'curate_showroom_otp'),
        'twilio_sid' => env('TWILIO_SID'),
        'twilio_token' => env('TWILIO_AUTH_TOKEN'),
        'twilio_from' => env('TWILIO_FROM_NUMBER'),
        'msg91_auth_key' => env('MSG91_AUTH_KEY'),
        'msg91_template_id' => env('MSG91_TEMPLATE_ID'),
    ],
    'tryon' => [
        'showroom_driver' => env('CURATE_SHOWROOM_TRYON_DRIVER'),
        'driver' => env('CURATE_TRYON_DRIVER', 'auto'), // auto | openai | gemini | fashn | hf_idm_vton | weshop_vton | mock
        'provider_failover' => (bool) env('CURATE_AI_FAILOVER', true),
        'allow_illustrative_fallback' => (bool) env('CURATE_TRYON_ALLOW_FALLBACK', true),
        'openai_api_key' => env('OPENAI_API_KEY'),
        'openai_image_model' => env('OPENAI_IMAGE_MODEL', 'gpt-image-2.5-sunburst'),
        'gemini_api_key' => env('GEMINI_API_KEY'),
        'gemini_image_model' => env('GEMINI_IMAGE_MODEL', 'gemini-2.5-flash-image'),
        'fashn_api_key' => env('FASHN_API_KEY'),
        'fashn_base_url' => env('FASHN_BASE_URL', 'https://api.fashn.ai/v1'),
        'hf_spaces' => env('HF_IDM_VTON_SPACES', 'WeShopAI/WeShopAI-Virtual-Try-On,yisol/IDM-VTON,Nymbo/Virtual-Try-On'),
        'hf_token' => env('HUGGINGFACE_TOKEN'),
    ],

    'convo' => [
        'driver' => env('CURATE_CONVO_DRIVER', 'auto'), // auto | openai | gemini | mock
        'openai_api_key' => env('OPENAI_API_KEY'),
        'openai_text_model' => env('OPENAI_TEXT_MODEL', 'gpt-4.1-mini'),
        'gemini_api_key' => env('GEMINI_API_KEY'),
        'gemini_text_model' => env('GEMINI_TEXT_MODEL', 'gemini-3.5-flash-lite'),
    ],

    'stt' => [
        'driver' => env('CURATE_STT_DRIVER', 'auto'), // auto | openai | sarvam | gemini | mock
        'openai_api_key' => env('OPENAI_API_KEY'),
        'openai_stt_model' => env('OPENAI_STT_MODEL', 'gpt-4o-mini-transcribe'),
        'openai_text_model' => env('OPENAI_TEXT_MODEL', 'gpt-4.1-mini'),
        'sarvam_api_key' => env('SARVAM_API_KEY'),
        'gemini_api_key' => env('GEMINI_API_KEY'),
        'gemini_text_model' => env('GEMINI_TEXT_MODEL', 'gemini-3.5-flash-lite'),
    ],

    'privacy' => [
        'default_retention_days' => (int) env('CURATE_DEFAULT_RETENTION_DAYS', 30),
        'signed_url_ttl_minutes' => 30,
    ],

    'credits' => [
        'starter_credits' => 25,
    ],
];
