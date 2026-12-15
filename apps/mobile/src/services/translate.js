import apiClient from '../api/client';

const clientCache = new Map();
const pendingRequests = new Map();

export async function translateText(text, targetLang) {
    if (!text || typeof text !== 'string' || !text.trim() || !targetLang) {
        return text;
    }
    const clean = text.trim();
    const lang = targetLang.toLowerCase();
    const key = `${lang}:${clean}`;
    if (clientCache.has(key)) {
        return clientCache.get(key);
    }
    if (pendingRequests.has(key)) {
        return pendingRequests.get(key);
    }
    const promise = apiClient
        .post('/api/v1/translate', { text: clean, targetLang: lang })
        .then((res) => {
        const result = res.data?.translatedText || clean;
        if (lang === 'en' || result !== clean) {
            clientCache.set(key, result);
        }
        pendingRequests.delete(key);
        return result;
    })
        .catch(() => {
        pendingRequests.delete(key);
        return clean;
    });
    pendingRequests.set(key, promise);
    return promise;
}
