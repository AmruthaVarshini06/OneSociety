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

function detectSarvamSource(text) {
    if (/[\u0C00-\u0C7F]/.test(text))
        return 'te-IN';
    if (/[\u0900-\u097F]/.test(text))
        return 'hi-IN';
    if (/[A-Za-z]/.test(text))
        return 'en-IN';
    return 'auto';
}

async function translateWithSarvam(text, lang) {
    const targetCode = SARVAM_LANG_MAP[lang] || (lang.includes('-') ? lang : `${lang}-IN`);
    const sourceCode = detectSarvamSource(text);
    if (sourceCode === targetCode) {
        return text;
    }
    const res = await fetch('https://api.sarvam.ai/translate', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'api-subscription-key': process.env.SARVAM_API_KEY,
        },
        body: JSON.stringify({
            input: text.slice(0, 1900),
            source_language_code: sourceCode,
            target_language_code: targetCode,
            model: 'mayura:v1',
        }),
    });
    if (!res.ok) {
        throw new Error(`Sarvam HTTP ${res.status}`);
    }
    const json = await res.json();
    const out = json?.translated_text || null;
    if (out && /[A-Za-z]/.test(text) && !/[\p{L}]/u.test(out)) {
        return null;
    }
    return out;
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

const publicTranslateBodySchema = z.object({
    targetLang: z.string({ required_error: 'targetLang is required' }).trim().min(2).max(15),
    text: z.string().max(160).optional(),
    texts: z.array(z.string().max(160)).max(15, 'texts array exceeds maximum of 15 items').optional(),
}).refine((d) => typeof d.text === 'string' || Array.isArray(d.texts), {
    message: 'text or texts array is required',
    path: ['text'],
});

router.post('/', auth_1.authenticate, translateLimiter, validateBody(translateBodySchema), async (req, res) => {
    const { text, texts, targetLang } = req.body;
    if (Array.isArray(texts)) {
        const results = await Promise.all(texts.map((item) => translateText(item, targetLang)));
        return res.json({ translations: results });
    }
    const translatedText = await translateText(text, targetLang);
    return res.json({ translatedText });
});

router.post('/public', translateLimiter, validateBody(publicTranslateBodySchema), async (req, res) => {
    const { text, texts, targetLang } = req.body;
    if (Array.isArray(texts)) {
        const results = await Promise.all(texts.map((item) => translateText(item, targetLang)));
        return res.json({ translations: results });
    }
    const translatedText = await translateText(text, targetLang);
    return res.json({ translatedText });
});

function splitTtsChunks(text, maxLen = 170) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    if (clean.length <= maxLen) return [clean];
    const chunks = [];
    let rest = clean;
    while (rest.length > maxLen) {
        let cut = rest.lastIndexOf(' ', maxLen);
        if (cut < 40) cut = maxLen;
        chunks.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut).trim();
    }
    if (rest) chunks.push(rest);
    return chunks;
}

router.get('/tts', async (req, res) => {
    const rawLang = String(req.query.lang || 'en').toLowerCase().split('-')[0];
    const lang = ['en', 'hi', 'te'].includes(rawLang) ? rawLang : 'en';
    const text = String(req.query.text || '').trim().slice(0, 600);
    if (!text) {
        return res.status(400).json({ error: 'text query parameter is required' });
    }
    try {
        const chunks = splitTtsChunks(text, 170);
        const buffers = [];
        for (const chunk of chunks) {
            const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(lang)}&client=tw-ob&q=${encodeURIComponent(chunk)}`;
            const upstream = await fetch(url, {
                headers: { 'User-Agent': 'Mozilla/5.0' },
            });
            if (!upstream.ok) {
                throw new Error(`TTS upstream HTTP ${upstream.status}`);
            }
            const ab = await upstream.arrayBuffer();
            buffers.push(Buffer.from(ab));
        }
        const merged = Buffer.concat(buffers);
        res.set('Content-Type', 'audio/mpeg');
        res.set('Cache-Control', 'public, max-age=3600');
        return res.send(merged);
    } catch (err) {
        return res.status(502).json({ error: err.message || 'TTS audio failed' });
    }
});

exports.translateText = translateText;
exports.default = router;
