"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../../middleware/auth");
const { translateLimiter } = require("../../middleware/rateLimiter");
const { validateBody, z } = require("../../middleware/validate");
const translateBodySchema = z.object({
    targetLang: z.string({ required_error: 'targetLang is required' }).trim().min(2).max(15),
    text: z.string().max(2000).optional(),
    texts: z.array(z.string().max(2000)).max(50, 'texts array exceeds maximum of 50 items').optional(),
}).refine((d) => typeof d.text === 'string' || Array.isArray(d.texts), {
    message: 'text or texts array is required',
    path: ['text'],
});

const router = (0, express_1.Router)();
const translationCache = new Map();
const MAX_CACHE_ENTRIES = 500;
const MAX_BATCH_TEXTS = 50;
function setCache(key, value) {
    if (translationCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = translationCache.keys().next().value;
        if (oldestKey !== undefined) {
            translationCache.delete(oldestKey);
        }
    }
    translationCache.set(key, value);
}

const SARVAM_LANG_MAP = {
    en: 'en-IN',
    hi: 'hi-IN',
    te: 'te-IN',
};

async function translateWithSarvam(text, lang) {
    const targetCode = SARVAM_LANG_MAP[lang] || (lang.includes('-') ? lang : `${lang}-IN`);
    const res = await fetch('https://api.sarvam.ai/translate', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'api-subscription-key': process.env.SARVAM_API_KEY,
        },
        body: JSON.stringify({
            input: text.slice(0, 1900),
            source_language_code: 'auto',
            target_language_code: targetCode,
            model: 'mayura:v1',
        }),
    });
    if (!res.ok) {
        throw new Error(`Sarvam HTTP ${res.status}`);
    }
    const json = await res.json();
    return json?.translated_text || null;
}

async function translateText(text, targetLang) {
    if (!text || !text.trim() || !targetLang)
        return text;
    const cleanText = String(text).trim();
    const lang = String(targetLang).trim().toLowerCase();
    const cacheKey = `${lang}:${cleanText}`;
    if (translationCache.has(cacheKey)) {
        return translationCache.get(cacheKey);
    }
    try {
        let translated = cleanText;
        let resolved = false;
        if (process.env.SARVAM_API_KEY) {
            try {
                const sarvamText = await translateWithSarvam(cleanText, lang);
                if (sarvamText) {
                    translated = sarvamText;
                    resolved = true;
                }
            }
            catch {
            }
        }
        if (!resolved && process.env.GOOGLE_TRANSLATE_API_KEY) {
            const url = `https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(process.env.GOOGLE_TRANSLATE_API_KEY)}`;
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ q: cleanText, target: lang, format: 'text' }),
            });
            const json = await res.json();
            const officialText = json?.data?.translations?.[0]?.translatedText;
            if (officialText) {
                translated = officialText;
                resolved = true;
            }
        }
        if (!resolved) {
            const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(lang)}&dt=t&q=${encodeURIComponent(cleanText)}`;
            const res = await fetch(url);
            const json = await res.json();
            if (Array.isArray(json) && Array.isArray(json[0])) {
                translated = json[0].map((part) => (Array.isArray(part) ? part[0] : '')).join('') || cleanText;
            }
        }
        setCache(cacheKey, translated);
        return translated;
    }
    catch {
        return cleanText;
    }
}

router.post('/', auth_1.authenticate, translateLimiter, validateBody(translateBodySchema), async (req, res) => {
    const { text, texts, targetLang } = req.body;
    if (Array.isArray(texts)) {
        const results = await Promise.all(texts.map((item) => translateText(item, targetLang)));
        return res.json({ translations: results });
    }
    const translatedText = await translateText(text, targetLang);
    return res.json({ translatedText });
});

exports.default = router;
