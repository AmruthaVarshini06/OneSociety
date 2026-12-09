"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.idempotencyCheck = idempotencyCheck;
const cache = new Map();
function getTtlMs() {
    const ttlSeconds = parseInt(process.env.IDEMPOTENCY_KEY_TTL_SECONDS ?? '86400', 10);
    return ttlSeconds * 1000;
}
setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of cache.entries()) {
        if (entry.expiresAt <= now) {
            cache.delete(key);
        }
    }
}, 60_000);
function idempotencyCheck(req, res, next) {
    const idempotencyKey = req.headers['idempotency-key'];
    if (!idempotencyKey) {
        next();
        return;
    }
    const cacheEntry = cache.get(idempotencyKey);
    if (cacheEntry && cacheEntry.expiresAt > Date.now()) {
        res.status(cacheEntry.statusCode).json(cacheEntry.body);
        return;
    }
    const originalJson = res.json.bind(res);
    res.json = (body) => {
        cache.set(idempotencyKey, {
            statusCode: res.statusCode,
            body,
            expiresAt: Date.now() + getTtlMs(),
        });
        return originalJson(body);
    };
    next();
}
