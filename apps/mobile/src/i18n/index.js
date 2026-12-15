import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import en from './locales/en.json';
import hi from './locales/hi.json';
import te from './locales/te.json';

function flattenTranslations(obj, prefix = '') {
    const out = {};
    for (const [k, v] of Object.entries(obj || {})) {
        const key = prefix ? `${prefix}.${k}` : k;
        if (v && typeof v === 'object' && !Array.isArray(v)) {
            Object.assign(out, flattenTranslations(v, key));
        }
        else {
            out[key] = v;
        }
    }
    return out;
}

i18next.use(initReactI18next).init({
    compatibilityJSON: 'v3',
    keySeparator: false,
    nsSeparator: false,
    resources: {
        en: { translation: flattenTranslations(en) },
        hi: { translation: flattenTranslations(hi) },
        te: { translation: flattenTranslations(te) },
    },
    defaultNS: 'translation',
    lng: 'en',
    fallbackLng: 'en',
    interpolation: {
        escapeValue: false,
    },
});

AsyncStorage.getItem('preferred_language')
    .then((saved) => {
    if (saved && ['en', 'hi', 'te'].includes(saved) && saved !== i18next.language) {
        i18next.changeLanguage(saved);
    }
})
    .catch(() => {});

export default i18next;
