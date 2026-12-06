import type { Locale } from '@/types/curate';

const dictionaries = {
    en: {
        brandTagline: 'Try it. Share it. Decide together.',
        navStudio: 'Try-On Studio',
        navMyTray: 'MyTray',
        navShares: 'Share Rooms',
        navPrivacy: 'Privacy',
        credits: 'Credits',
        signIn: 'Sign In',
        getStarted: 'Start Curating',
        signOut: 'Sign Out',
        illustrativeBadge: 'Illustrative AI Preview — exact fit, fabric drape, and shade may vary in person.',
        uploadPersonalPhoto: 'Add Personal Photo',
        generateLook: 'Generate Virtual Look',
        saveToMyTray: 'Save & Generate Look',
        compareSelected: 'Compare Side-by-Side',
        shareLooks: 'Share Selected',
        summarizeOpinions: 'Summarize Opinions',
        allOpinions: 'All Opinions (Customer-Only)',
        separateSummaries: 'Separate Room Summary',
        customSummary: 'Custom People / Rooms',
        pendingApprovalTitle: 'Waiting for Shopper Approval',
        pendingApprovalBody: 'The shopper will approve your name and assign you to a private or family room shortly.',
        recordVoice: 'Record Voice Note (Hindi / English / Hinglish)',
        typeMessage: 'Type your feedback or question...',
        send: 'Send',
        revokeLink: 'Revoke Link',
        privacyPromise: 'Your personal photos are private, EXIF-stripped, and governed by your retention policy.',
    },
    hi: {
        brandTagline: 'पहन कर देखें। साझा करें। साथ मिलकर चुनें।',
        navStudio: 'ट्राई-ऑन स्टूडियो',
        navMyTray: 'माई-ट्रे (MyTray)',
        navShares: 'शेयर रूम्स',
        navPrivacy: 'प्राइवेसी',
        credits: 'क्रेडिट्स',
        signIn: 'लॉगिन',
        getStarted: 'शुरू करें',
        signOut: 'लॉगआउट',
        illustrativeBadge: 'यह एक AI प्रीव्यू है — वास्तविक फिट, ड्रेप और रंग थोड़ा भिन्न हो सकता है।',
        uploadPersonalPhoto: 'अपनी फ़ोटो जोड़ें',
        generateLook: 'वर्चुअल लुक बनाएँ',
        saveToMyTray: 'सेव करें और लुक बनाएँ',
        compareSelected: 'तुलना करें',
        shareLooks: 'चुने हुए साझा करें',
        summarizeOpinions: 'राय का सारांश बनाएँ',
        allOpinions: 'सभी की राय (केवल आपके लिए)',
        separateSummaries: 'अलग रूम का सारांश',
        customSummary: 'चुने हुए लोग / रूम',
        pendingApprovalTitle: 'शॉपर की मंज़ूरी की प्रतीक्षा है',
        pendingApprovalBody: 'शॉपर जल्द ही आपका नाम स्वीकार कर आपको सही रूम में जोड़ेंगे।',
        recordVoice: 'वॉइस नोट रिकॉर्ड करें (हिंदी / इंग्लिश / हिंग्लिश)',
        typeMessage: 'अपनी राय या सुझाव लिखें...',
        send: 'भेजें',
        revokeLink: 'लिंक रद्द करें',
        privacyPromise: 'आपकी व्यक्तिगत फ़ोटो निजी हैं, EXIF डेटा हटाया जाता है और आपकी नीति के अनुसार सुरक्षित रहती हैं।',
    },
} as const;

export type TranslationKey = keyof typeof dictionaries.en;

export function useTranslations(locale: Locale) {
    const dict = dictionaries[locale] ?? dictionaries.en;
    return (key: TranslationKey): string => dict[key] ?? dictionaries.en[key];
}
