import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import en from './locales/en.json';
import hi from './locales/hi.json';
import te from './locales/te.json';

const LANGUAGE_STORAGE_KEY = 'preferred_language';
const SUPPORTED_LOCALES = ['en', 'hi', 'te'];

function flattenTranslations(obj, prefix = '') {
    const out = {};
    for (const [k, v] of Object.entries(obj || {})) {
        const key = prefix ? `${prefix}.${k}` : k;
        if (v && typeof v === 'object' && !Array.isArray(v)) {
            Object.assign(out, flattenTranslations(v, key));
        } else {
            out[key] = v;
        }
    }
    return out;
}

export function normalizeLocale(code) {
    const raw = String(code || 'en').toLowerCase().split(/[-_]/)[0];
    return SUPPORTED_LOCALES.includes(raw) ? raw : 'en';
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
    react: {
        useSuspense: false,
    },
});

export async function setAppLanguage(lang) {
    const normalized = normalizeLocale(lang);
    try {
        await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, normalized);
    } catch {
    }
    if (i18next.language !== normalized) {
        await i18next.changeLanguage(normalized);
    }
    return normalized;
}

export async function hydrateLanguage() {
    try {
        const saved = await AsyncStorage.getItem(LANGUAGE_STORAGE_KEY);
        if (saved && SUPPORTED_LOCALES.includes(saved) && saved !== i18next.language) {
            await i18next.changeLanguage(saved);
        }
    } catch {
    }
}

hydrateLanguage();

export function translateIfKnown(key, fallback) {
    if (!key) return fallback || '';
    if (i18next.exists(key)) return i18next.t(key);
    if (fallback && i18next.exists(fallback)) return i18next.t(fallback);
    return fallback ?? key;
}

export function translateServiceCategory(category) {
    const raw = String(category || '').trim();
    if (!raw) return '';
    const slug = raw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const catKey = `services_hub.cat_${slug}_name`;
    if (i18next.exists(catKey)) return i18next.t(catKey);
    if (i18next.exists(raw)) return i18next.t(raw);
    return raw;
}

export function translateServiceOption(option) {
    const raw = String(option || '').trim();
    if (!raw) return '';
    if (i18next.exists(raw)) return i18next.t(raw);
    return raw;
}

export function translateServerMessage(msg) {
    const raw = String(msg || '').trim();
    if (!raw) return '';
    if (i18next.exists(raw)) return i18next.t(raw);
    return raw;
}

export function formatLocaleDate(rawDate, options) {
    if (!rawDate) return '—';
    const d = new Date(rawDate);
    if (Number.isNaN(d.getTime())) return String(rawDate);
    const locale = normalizeLocale(i18next.language) === 'en' ? 'en-IN' : `${normalizeLocale(i18next.language)}-IN`;
    try {
        return d.toLocaleDateString(locale, options || { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
        return d.toLocaleDateString('en-IN', options || { day: 'numeric', month: 'short', year: 'numeric' });
    }
}

export function formatLocaleTime(rawDate, options) {
    if (!rawDate) return '';
    const d = new Date(rawDate);
    if (Number.isNaN(d.getTime())) return String(rawDate);
    const locale = normalizeLocale(i18next.language) === 'en' ? 'en-IN' : `${normalizeLocale(i18next.language)}-IN`;
    try {
        return d.toLocaleTimeString(locale, options || { hour: '2-digit', minute: '2-digit' });
    } catch {
        return d.toLocaleTimeString('en-IN', options || { hour: '2-digit', minute: '2-digit' });
    }
}

export function formatLocaleNumber(val, options) {
    const num = Number(val ?? 0);
    if (Number.isNaN(num)) return String(val ?? '');
    const locale = normalizeLocale(i18next.language) === 'en' ? 'en-IN' : `${normalizeLocale(i18next.language)}-IN`;
    try {
        return num.toLocaleString(locale, options);
    } catch {
        return num.toLocaleString('en-IN', options);
    }
}

export default i18next;
