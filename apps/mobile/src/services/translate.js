import AsyncStorage from '@react-native-async-storage/async-storage';
import apiClient from '../api/client';
import { useAuthStore } from '../store/auth';

const STORAGE_KEY = 'onesociety_dyn_i18n_v2';
const clientCache = new Map();
const pendingRequests = new Map();
const batchQueues = new Map();
let storageLoaded = false;
let saveTimer = null;

async function ensureStorageLoaded() {
    if (storageLoaded) return;
    storageLoaded = true;
    try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
                for (const [k, v] of Object.entries(parsed)) {
                    if (typeof v === 'string' && !clientCache.has(k)) {
                        clientCache.set(k, v);
                    }
                }
            }
        }
    } catch {
    }
}

function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => {
        saveTimer = null;
        try {
            const entries = Array.from(clientCache.entries()).slice(-500);
            AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(entries))).catch(() => {});
        } catch {
        }
    }, 600);
}

function flushBatch(lang) {
    const queue = batchQueues.get(lang);
    if (!queue) return;
    batchQueues.delete(lang);

    const hasToken = Boolean(useAuthStore.getState()?.accessToken);
    const endpoint = hasToken ? '/api/v1/translate' : '/api/v1/translate/public';
    const chunkSize = hasToken ? 45 : 15;
    const maxLen = hasToken ? 2000 : 160;
    const items = queue.items;
    for (let i = 0; i < items.length; i += chunkSize) {
        const slice = items.slice(i, i + chunkSize);
        const texts = slice.map((x) => x.clean.slice(0, maxLen));
        apiClient
            .post(endpoint, { texts, targetLang: lang })
            .then((res) => {
                const translated = Array.isArray(res.data?.translations) ? res.data.translations : [];
                let anyNew = false;
                slice.forEach((item, idx) => {
                    const out = translated[idx] || item.clean;
                    const key = `${lang}:${item.clean}`;
                    if (lang === 'en' || out !== item.clean) {
                        clientCache.set(key, out);
                        anyNew = true;
                    }
                    pendingRequests.delete(key);
                    item.resolve(out);
                });
                if (anyNew) scheduleSave();
            })
            .catch(() => {
                slice.forEach((item) => {
                    const key = `${lang}:${item.clean}`;
                    pendingRequests.delete(key);
                    item.resolve(item.clean);
                });
            });
    }
}

export function getCachedTranslationSync(text, targetLang) {
    if (!text || typeof text !== 'string' || !text.trim() || !targetLang) {
        return text;
    }
    const clean = text.trim();
    const lang = targetLang.toLowerCase().split('-')[0];
    return clientCache.get(`${lang}:${clean}`);
}

export async function translateText(text, targetLang) {
    if (!text || typeof text !== 'string' || !text.trim() || !targetLang) {
        return text;
    }
    const clean = text.trim();
    const lang = targetLang.toLowerCase().split('-')[0];
    if (!/[A-Za-z\u0900-\u097F\u0C00-\u0C7F]/.test(clean)) {
        return text;
    }
    if (/^(REC|TXN|EXP|DUE|PASS|EVT|CLU|HIST\d*)-[A-Za-z0-9-]+$/i.test(clean)) {
        return text;
    }

    await ensureStorageLoaded();
    const key = `${lang}:${clean}`;
    if (clientCache.has(key)) {
        return clientCache.get(key);
    }
    if (pendingRequests.has(key)) {
        return pendingRequests.get(key);
    }

    const promise = new Promise((resolve) => {
        let queue = batchQueues.get(lang);
        if (!queue) {
            queue = {
                items: [],
                timer: setTimeout(() => flushBatch(lang), 35),
            };
            batchQueues.set(lang, queue);
        }
        queue.items.push({ clean, resolve });
    });

    pendingRequests.set(key, promise);
    return promise;
}
