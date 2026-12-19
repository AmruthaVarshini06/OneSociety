"use strict";
const { rateLimit, ipKeyGenerator, MemoryStore } = require("express-rate-limit");

const stores = [];

function createLimiter({ name, windowMs = 60 * 1000, max, keyType = "user", message }) {
    const store = new MemoryStore();
    stores.push(store);

    const limiter = rateLimit({
        windowMs,
        limit: max,
        standardHeaders: "draft-7",
        legacyHeaders: false,
        store,
        skip: () => process.env.DISABLE_RATE_LIMIT === "true",
        keyGenerator: (req) => {
            if (keyType === "user" && req.user?.userId) {
                return `user:${req.user.userId}`;
            }
            const clientIp = req.ip || req.socket?.remoteAddress || "127.0.0.1";
            return `ip:${ipKeyGenerator(clientIp)}`;
        },
        handler: (req, res, _next, options) => {
            const resetTime = req.rateLimit?.resetTime;
            const retryAfterSeconds = resetTime instanceof Date
                ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000))
                : Math.ceil(options.windowMs / 1000);
            res.status(429).json({
                error: "Too many requests",
                message: message || `Rate limit exceeded for ${name}. Please wait ${retryAfterSeconds} seconds and try again.`,
                limiter: name,
                retryAfterSeconds,
            });
        },
    });

    if (store.interval && typeof store.interval.unref === "function") {
        store.interval.unref();
    }

    return limiter;
}

// Per-IP auth & public discovery rate limiters
const loginLimiter = createLimiter({
    name: "login",
    max: 5,
    keyType: "ip",
    message: "Too many login attempts from this IP. Please try again in a minute.",
});

const registerLimiter = createLimiter({
    name: "registration",
    max: 5,
    keyType: "ip",
    message: "Too many registration attempts from this IP. Please try again in a minute.",
});

const passwordResetLimiter = createLimiter({
    name: "password-reset",
    max: 3,
    keyType: "user",
    message: "Too many password change attempts. Please wait a minute before trying again.",
});

const tokenRefreshLimiter = createLimiter({
    name: "token-refresh",
    max: 20,
    keyType: "ip",
    message: "Too many token refresh requests. Please slow down.",
});

const publicReadLimiter = createLimiter({
    name: "public-directory",
    max: 60,
    keyType: "ip",
    message: "Too many directory requests from this IP. Please wait a moment.",
});

// Per-authenticated-user rate limiters
const complaintLimiter = createLimiter({
    name: "complaint-submission",
    max: 10,
    keyType: "user",
    message: "Complaint submission limit reached (10 per minute). Please wait before submitting another complaint.",
});

const paymentLimiter = createLimiter({
    name: "payment-creation",
    max: 5,
    keyType: "user",
    message: "Payment request limit reached (5 per minute). Please wait before initiating another payment.",
});

const visitorEntryLimiter = createLimiter({
    name: "visitor-entry",
    max: 20,
    keyType: "user",
    message: "Visitor entry limit reached (20 per minute). Please wait a moment before recording more entries.",
});

const emergencyLimiter = createLimiter({
    name: "emergency-alert",
    max: 5,
    keyType: "user",
    message: "Emergency alert limit reached. Please wait before triggering another alert.",
});

const uploadLimiter = createLimiter({
    name: "media-upload",
    max: 20,
    keyType: "user",
    message: "Upload limit reached (20 per minute). Please wait before uploading more files.",
});

const translateLimiter = createLimiter({
    name: "translation",
    max: 60,
    keyType: "user",
    message: "Translation request limit reached. Please try again shortly.",
});

const qrLimiter = createLimiter({
    name: "qr-service",
    max: 30,
    keyType: "user",
    message: "QR request limit reached. Please wait a moment.",
});

const writeApiLimiter = createLimiter({
    name: "write-operations",
    max: 40,
    keyType: "user",
    message: "Too many write actions in a short time. Please slow down.",
});

async function resetAllRateLimiters() {
    await Promise.all(stores.map((s) => (typeof s.resetAll === "function" ? s.resetAll() : Promise.resolve())));
}

function shutdownRateLimiters() {
    for (const s of stores) {
        if (typeof s.shutdown === "function") {
            s.shutdown();
        }
    }
}

module.exports = {
    createLimiter,
    loginLimiter,
    registerLimiter,
    passwordResetLimiter,
    tokenRefreshLimiter,
    publicReadLimiter,
    complaintLimiter,
    paymentLimiter,
    visitorEntryLimiter,
    emergencyLimiter,
    uploadLimiter,
    translateLimiter,
    qrLimiter,
    writeApiLimiter,
    resetAllRateLimiters,
    shutdownRateLimiters,
};
