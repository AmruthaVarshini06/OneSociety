import { Alert, Platform } from 'react-native';
import apiClient from '../api/client';
import i18next, { normalizeLocale } from '../i18n';

export function getActivePdfLanguage() {
    return normalizeLocale(i18next.language);
}

function parseContentDispositionFilename(headerVal) {
    if (!headerVal || typeof headerVal !== 'string') return null;
    const match = headerVal.match(/filename\*?=(?:UTF-8''|")?([^";\r\n]+)"?/i);
    if (match && match[1]) {
        try {
            return decodeURIComponent(match[1].trim());
        } catch {
            return match[1].trim();
        }
    }
    return null;
}

export function withLangSuffixFilename(baseFilename, lang = getActivePdfLanguage()) {
    const cleanLang = normalizeLocale(lang);
    if (cleanLang === 'en' || !baseFilename) return baseFilename;
    if (baseFilename.endsWith(`-${cleanLang}.pdf`)) return baseFilename;
    return baseFilename.replace(/\.pdf$/i, `-${cleanLang}.pdf`);
}

export async function downloadAuthenticatedPdf({
    url,
    params = {},
    fallbackFilename = 'document.pdf',
    requestFn,
    readyTitle,
    readyMessage,
    errorTitle,
    fallbackError,
}) {
    const lang = getActivePdfLanguage();
    const t = i18next.t.bind(i18next);
    try {
        const res = requestFn
            ? await requestFn(lang)
            : await apiClient.get(url, {
                params: { ...params, lang },
                headers: { 'x-language': lang },
                responseType: Platform.OS === 'web' ? 'blob' : 'arraybuffer',
            });

        if (Platform.OS === 'web' && typeof document !== 'undefined') {
            const headerName = parseContentDispositionFilename(
                res?.headers?.['content-disposition'] || res?.headers?.['Content-Disposition']
            );
            const filename = headerName || withLangSuffixFilename(fallbackFilename, lang);
            const blob = res.data instanceof Blob
                ? res.data
                : new Blob([res.data], { type: 'application/pdf' });
            const objectUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = objectUrl;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
            return { ok: true, filename, lang };
        }

        Alert.alert(
            readyTitle || t('PDF Ready'),
            readyMessage || t('PDF generated in {{lang}}.', { lang: lang.toUpperCase() })
        );
        return { ok: true, filename: withLangSuffixFilename(fallbackFilename, lang), lang };
    } catch (err) {
        let errMsg = err?.response?.data?.error || err?.response?.data?.message || err?.message || fallbackError || t('Failed to download PDF.');
        if (Platform.OS === 'web' && err?.response?.data instanceof Blob) {
            try {
                const parsed = JSON.parse(await err.response.data.text());
                if (parsed?.error || parsed?.message) {
                    errMsg = parsed.error || parsed.message;
                }
            } catch {
            }
        }
        if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
            window.alert(errMsg);
        } else {
            Alert.alert(errorTitle || t('Download Error'), errMsg);
        }
        return { ok: false, errorMessage: errMsg };
    }
}
