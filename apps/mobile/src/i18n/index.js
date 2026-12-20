import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { I18nManager } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import en from './locales/en.json';
import hi from './locales/hi.json';
import te from './locales/te.json';

export const SUPPORTED_LANGUAGES = ['en', 'hi', 'te'];
export const LANGUAGE_STORAGE_KEY = 'preferred_language';

const LOCALE_ALIASES = {
    en: 'en',
    english: 'en',
    eng: 'en',
    hi: 'hi',
    hindi: 'hi',
    hin: 'hi',
    te: 'te',
    telugu: 'te',
    tel: 'te',
};

const INTL_LOCALES = {
    en: 'en-IN',
    hi: 'hi-IN',
    te: 'te-IN',
};

export function parseSupportedLocale(code) {
    if (!code || typeof code !== 'string') {
        return null;
    }
    const cleaned = code.trim().toLowerCase().replace(/_/g, '-');
    if (LOCALE_ALIASES[cleaned]) {
        return LOCALE_ALIASES[cleaned];
    }
    const base = cleaned.split('-')[0];
    return LOCALE_ALIASES[base] || null;
}

export function normalizeLocale(code) {
    return parseSupportedLocale(code) || 'en';
}

export function getIntlLocale(lang) {
    return INTL_LOCALES[normalizeLocale(lang || i18next.language)] || 'en-IN';
}

function localizeMeridiem(formatted, locale) {
    if (typeof formatted !== 'string' || !formatted) {
        return formatted;
    }
    if (String(locale).startsWith('te')) {
        return formatted.replace(/\b(am|pm)\b/gi, (m) => (m.toLowerCase() === 'am' ? 'ఉదయం' : 'సాయంత్రం'));
    }
    if (String(locale).startsWith('hi')) {
        return formatted.replace(/\b(am|pm)\b/gi, (m) => (m.toLowerCase() === 'am' ? 'सुबह' : 'शाम'));
    }
    return formatted;
}
function formatDateWithMethod(method, value, options, lang) {
    if (!value) {
        return '';
    }
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) {
        return String(value);
    }
    const locale = getIntlLocale(lang);
    try {
        return localizeMeridiem(d[method](locale, options), locale);
    }
    catch {
        return localizeMeridiem(d[method]('en-IN', options), locale);
    }
}

export function formatLocaleDate(value, options = { month: 'short', day: 'numeric', year: 'numeric' }, lang) {
    return formatDateWithMethod('toLocaleDateString', value, options, lang);
}

export function formatLocaleTime(value, options = { hour: '2-digit', minute: '2-digit' }, lang) {
    return formatDateWithMethod('toLocaleTimeString', value, options, lang);
}

export function formatLocaleDateTime(value, options = { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }, lang) {
    return formatDateWithMethod('toLocaleString', value, options, lang);
}

export function formatLocaleNumber(value, lang, options) {
    const num = Number(value);
    if (!Number.isFinite(num)) {
        return String(value ?? '');
    }
    const locale = getIntlLocale(lang);
    try {
        return num.toLocaleString(locale, options);
    }
    catch {
        return num.toLocaleString('en-IN', options);
    }
}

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

const enTranslations = flattenTranslations(en);
const hiTranslations = flattenTranslations(hi);
const teTranslations = flattenTranslations(te);
const normalizedEnglishLabels = new Map();

for (const key of Object.keys(enTranslations)) {
    if (key.includes('.')) {
        continue;
    }
    const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normalized && !normalizedEnglishLabels.has(normalized)) {
        normalizedEnglishLabels.set(normalized, key);
    }
}

if (I18nManager?.isRTL) {
    I18nManager.allowRTL(false);
    I18nManager.forceRTL(false);
}

i18next.use(initReactI18next).init({
    compatibilityJSON: 'v3',
    keySeparator: false,
    nsSeparator: false,
    supportedLngs: SUPPORTED_LANGUAGES,
    nonExplicitSupportedLngs: true,
    load: 'languageOnly',
    resources: {
        en: { translation: enTranslations },
        hi: { translation: hiTranslations },
        te: { translation: teTranslations },
    },
    defaultNS: 'translation',
    lng: 'en',
    fallbackLng: 'en',
    returnEmptyString: false,
    returnNull: false,
    interpolation: {
        escapeValue: false,
    },
    react: {
        useSuspense: false,
    },
});

let hydrationPromise = null;

export function hydrateLanguage() {
    if (!hydrationPromise) {
        hydrationPromise = AsyncStorage.getItem(LANGUAGE_STORAGE_KEY)
            .then(async (saved) => {
                const parsed = parseSupportedLocale(saved);
                if (parsed) {
                    if (normalizeLocale(i18next.language) !== parsed || i18next.language !== parsed) {
                        await i18next.changeLanguage(parsed);
                    }
                    if (saved !== parsed) {
                        await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, parsed).catch(() => {});
                    }
                }
                return normalizeLocale(i18next.language);
            })
            .catch(() => normalizeLocale(i18next.language));
    }
    return hydrationPromise;
}

export async function setAppLanguage(lang) {
    const next = normalizeLocale(lang);
    hydrationPromise = Promise.resolve(next);
    await i18next.changeLanguage(next);
    if (typeof document !== 'undefined' && document.documentElement) {
        document.documentElement.lang = next;
    }
    await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, next).catch(() => undefined);
    return next;
}

export async function resetLanguageToDefault() {
    return setAppLanguage('en');
}

export function hasTranslationKey(key) {
    if (typeof key !== 'string' || !key) {
        return false;
    }
    return i18next.exists(key) || Object.prototype.hasOwnProperty.call(enTranslations, key);
}

export function translateIfKnown(key, fallbackOrOptions, maybeOptions) {
    const options = typeof fallbackOrOptions === 'object' && fallbackOrOptions !== null
        ? fallbackOrOptions
        : maybeOptions;
    const fallback = typeof fallbackOrOptions === 'string' ? fallbackOrOptions : undefined;
    if (hasTranslationKey(key)) {
        return options ? i18next.t(key, options) : i18next.t(key);
    }
    if (typeof fallback === 'string') {
        return fallback;
    }
    return typeof key === 'string' ? key : '';
}

export function translateServiceCategory(category) {
    if (typeof category !== 'string' || !category.trim() || category.trim() === '-') {
        return '';
    }
    const value = category.trim();
    const slug = value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const key = `services_hub.cat_${slug}_name`;
    if (hasTranslationKey(key)) {
        return i18next.t(key);
    }
    return translateIfKnown(value, value.replace(/[-_]+/g, ' '));
}

export function translateServiceOption(option) {
    if (typeof option !== 'string' || !option.trim() || option.trim() === '-') {
        return '';
    }
    const value = option.trim();
    if (hasTranslationKey(value)) {
        return i18next.t(value);
    }
    const key = normalizedEnglishLabels.get(value.toLowerCase().replace(/[^a-z0-9]/g, ''));
    if (key) {
        return i18next.t(key);
    }
    return value.replace(/[-_]+/g, ' ');
}

export function translateServerMessage(message, fallbackKey = 'common.error') {
    if (typeof message === 'string' && message.trim()) {
        const trimmed = message.trim();
        const serverKey = `serverMessage.${trimmed}`;
        if (hasTranslationKey(serverKey)) {
            return i18next.t(serverKey);
        }
        if (hasTranslationKey(trimmed)) {
            return i18next.t(trimmed);
        }
        return normalizeLocale(i18next.language) === 'en' ? trimmed : i18next.t(fallbackKey);
    }
    return i18next.t(fallbackKey);
}

hydrateLanguage();

export default i18next;
